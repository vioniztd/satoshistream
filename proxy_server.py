"""
SatoshiStream CORS Proxy Server
================================
Local reverse proxy that forwards requests to Binance API/WebSocket,
adding CORS headers to bypass browser restrictions in blocked regions.

Usage:
    python proxy_server.py              # Default port 8080
    python proxy_server.py --port 9090  # Custom port

Endpoints:
    REST:      http://localhost:8080/api/v3/klines?symbol=BTCUSDT&interval=1m&limit=500
    WebSocket: ws://localhost:8080/ws/stream?streams=btcusdt@ticker/btcusdt@trade
"""

import asyncio
import argparse
import json
import os
import sys
import signal
import time
import xml.etree.ElementTree as ET
from datetime import datetime
from urllib.parse import urlparse

try:
    import aiohttp
    from aiohttp import web, WSMsgType
except ImportError:
    print("\033[91m[ERROR] aiohttp is required. Install it with:\033[0m")
    print("\033[93m  pip install aiohttp\033[0m")
    sys.exit(1)

# ── Configuration ──────────────────────────────────────────────
BINANCE_REST = "https://api.binance.com"
BINANCE_WS   = "wss://stream.binance.com"

# ANSI colors
CYAN   = "\033[96m"
GREEN  = "\033[92m"
YELLOW = "\033[93m"
RED    = "\033[91m"
DIM    = "\033[2m"
RESET  = "\033[0m"
BOLD   = "\033[1m"

if os.name == 'nt':
    os.system('color')

# ── CORS Middleware ────────────────────────────────────────────
@web.middleware
async def cors_middleware(request, handler):
    # Handle preflight OPTIONS requests
    if request.method == 'OPTIONS':
        response = web.Response(status=204)
    else:
        try:
            response = await handler(request)
        except web.HTTPException as ex:
            response = ex

    response.headers['Access-Control-Allow-Origin'] = '*'
    response.headers['Access-Control-Allow-Methods'] = 'GET, POST, PUT, DELETE, OPTIONS'
    response.headers['Access-Control-Allow-Headers'] = '*'
    response.headers['Access-Control-Max-Age'] = '86400'
    return response


# ── REST Proxy Handler ────────────────────────────────────────
async def proxy_rest(request):
    """Forward REST API requests to Binance."""
    # Reconstruct the target URL
    path = request.match_info.get('path', '')
    query = request.query_string
    target = f"{BINANCE_REST}/{path}"
    if query:
        target += f"?{query}"

    timestamp = datetime.now().strftime('%H:%M:%S')
    print(f"  {DIM}{timestamp}{RESET}  {GREEN}REST{RESET}  -> {path}{'?' + query if query else ''}")

    try:
        async with aiohttp.ClientSession() as session:
            async with session.request(
                method=request.method,
                url=target,
                headers={
                    'User-Agent': 'SatoshiStream-Proxy/1.0',
                    'Accept': 'application/json',
                },
                timeout=aiohttp.ClientTimeout(total=15),
            ) as upstream:
                body = await upstream.read()
                return web.Response(
                    body=body,
                    status=upstream.status,
                    content_type=upstream.content_type or 'application/json',
                )
    except asyncio.TimeoutError:
        print(f"  {DIM}{timestamp}{RESET}  {RED}TIMEOUT{RESET}  x {target}")
        return web.json_response({"error": "Upstream timeout"}, status=504)
    except Exception as e:
        print(f"  {DIM}{timestamp}{RESET}  {RED}ERROR{RESET}  x {e}")
        return web.json_response({"error": str(e)}, status=502)


# ── WebSocket Proxy Handler ───────────────────────────────────
async def proxy_ws(request):
    """Relay WebSocket connections to Binance streaming API."""
    path = request.match_info.get('path', '')
    query = request.query_string
    target = f"{BINANCE_WS}/{path}"
    if query:
        target += f"?{query}"

    timestamp = datetime.now().strftime('%H:%M:%S')
    print(f"  {DIM}{timestamp}{RESET}  {CYAN}WS  {RESET}  <-> {path}{'?' + query if query else ''}")

    # Accept the client WebSocket connection
    client_ws = web.WebSocketResponse()
    await client_ws.prepare(request)

    try:
        async with aiohttp.ClientSession() as session:
            async with session.ws_connect(target) as upstream_ws:
                # Relay messages in both directions concurrently

                async def client_to_upstream():
                    """Forward messages from browser client to Binance."""
                    async for msg in client_ws:
                        if msg.type == WSMsgType.TEXT:
                            await upstream_ws.send_str(msg.data)
                        elif msg.type == WSMsgType.BINARY:
                            await upstream_ws.send_bytes(msg.data)
                        elif msg.type in (WSMsgType.CLOSE, WSMsgType.CLOSING, WSMsgType.CLOSED):
                            await upstream_ws.close()
                            break
                        elif msg.type == WSMsgType.ERROR:
                            break

                async def upstream_to_client():
                    """Forward messages from Binance to browser client."""
                    async for msg in upstream_ws:
                        if msg.type == WSMsgType.TEXT:
                            await client_ws.send_str(msg.data)
                        elif msg.type == WSMsgType.BINARY:
                            await client_ws.send_bytes(msg.data)
                        elif msg.type in (WSMsgType.CLOSE, WSMsgType.CLOSING, WSMsgType.CLOSED):
                            await client_ws.close()
                            break
                        elif msg.type == WSMsgType.ERROR:
                            break

                # Run both relay loops concurrently
                await asyncio.gather(
                    client_to_upstream(),
                    upstream_to_client(),
                    return_exceptions=True,
                )

    except Exception as e:
        timestamp = datetime.now().strftime('%H:%M:%S')
        print(f"  {DIM}{timestamp}{RESET}  {RED}WS ERR{RESET}  x {e}")
    finally:
        if not client_ws.closed:
            await client_ws.close()

    return client_ws


# ── Trusted Institutional RSS Proxy (/api/news) ───────────────
ALLOWED_NEWS_HOSTS = {
    'www.federalreserve.gov',
    'www.ecb.europa.eu',
    'www.boj.or.jp',
    'www.bankofengland.co.uk',
    'search.cnbc.com',
    'feeds.content.dowjones.io',
    'www.scmp.com',
    'www.ft.com',
    'feeds.bbci.co.uk',
    'www.coindesk.com',
    'www.theblock.co',
    'decrypt.co',
    'news.google.com',
}
NEWS_CACHE = {}  # { url: (timestamp, items_list) }
NEWS_CACHE_TTL = 300  # 5 minutes


def parse_rss_xml(xml_text):
    """Parse RSS 2.0 / Atom / RDF XML into normalized items matching rss2json format."""
    items = []
    root = ET.fromstring(xml_text)

    def strip_ns(tag):
        return tag.split('}', 1)[-1].lower() if '}' in tag else tag.lower()

    def child_text(elem, *names):
        for child in elem:
            if strip_ns(child.tag) in names:
                if child.text and child.text.strip():
                    return child.text.strip()
                href = child.attrib.get('href')
                if href:
                    return href.strip()
        return ''

    for elem in root.iter():
        tag = strip_ns(elem.tag)
        if tag in ('item', 'entry'):
            title = child_text(elem, 'title')
            link = child_text(elem, 'link')
            pub_date = child_text(elem, 'pubdate', 'date', 'updated', 'published')
            desc = child_text(elem, 'description', 'summary', 'content')
            author = child_text(elem, 'author', 'creator', 'source')
            if title and link:
                items.append({
                    'title': title,
                    'link': link,
                    'pubDate': pub_date,
                    'description': desc,
                    'author': author,
                })
            if len(items) >= 20:
                break
    return items


async def proxy_news(request):
    """Fetch and parse strictly allowlisted institutional RSS feeds."""
    rss_url = request.query.get('rss_url', '').strip()
    if not rss_url:
        return web.json_response({"status": "error", "message": "Missing rss_url"}, status=400)

    parsed = urlparse(rss_url)
    if parsed.scheme not in ('http', 'https') or parsed.hostname not in ALLOWED_NEWS_HOSTS:
        return web.json_response({"status": "error", "message": "Host not in trusted whitelist"}, status=403)

    now = time.time()
    cached = NEWS_CACHE.get(rss_url)
    if cached and (now - cached[0]) < NEWS_CACHE_TTL:
        return web.json_response({"status": "ok", "items": cached[1], "cached": True})

    timestamp = datetime.now().strftime('%H:%M:%S')
    print(f"  {DIM}{timestamp}{RESET}  {CYAN}NEWS{RESET}  -> {parsed.hostname}")

    try:
        async with aiohttp.ClientSession() as session:
            async with session.get(
                rss_url,
                headers={
                    'User-Agent': 'SatoshiStream-NewsAggregator/1.0 (+https://localhost)',
                    'Accept': 'application/rss+xml, application/xml, text/xml, */*',
                },
                timeout=aiohttp.ClientTimeout(total=12),
            ) as upstream:
                if upstream.status != 200:
                    return web.json_response({"status": "error", "message": f"Upstream {upstream.status}"}, status=502)
                xml_text = await upstream.text(errors='replace')
                items = parse_rss_xml(xml_text)
                NEWS_CACHE[rss_url] = (now, items)
                return web.json_response({"status": "ok", "items": items})
    except Exception as e:
        print(f"  {DIM}{timestamp}{RESET}  {RED}NEWS ERR{RESET}  x {e}")
        return web.json_response({"status": "error", "message": str(e)}, status=502)


# ── Health Check ──────────────────────────────────────────────
async def health_check(request):
    return web.json_response({
        "status": "ok",
        "service": "SatoshiStream CORS Proxy",
        "upstream_rest": BINANCE_REST,
        "upstream_ws": BINANCE_WS,
    })


# ── Server Entry Point ───────────────────────────────────────
def main():
    parser = argparse.ArgumentParser(description='SatoshiStream CORS Proxy Server')
    parser.add_argument('--port', type=int, default=8080, help='Port to listen on (default: 8080)')
    parser.add_argument('--host', default='0.0.0.0', help='Host to bind to (default: 0.0.0.0)')
    args = parser.parse_args()

    app = web.Application(middlewares=[cors_middleware])

    # Route registration
    app.router.add_get('/health', health_check)
    app.router.add_get('/api/news', proxy_news)
    app.router.add_route('*', '/ws/{path:.*}', proxy_ws)        # WebSocket proxy
    app.router.add_route('*', '/{path:.*}', proxy_rest)          # REST proxy (catch-all)

    print(f"\n{BOLD}{CYAN}{'=' * 50}{RESET}")
    print(f"{BOLD}{CYAN}   SatoshiStream CORS Proxy Server{RESET}")
    print(f"{BOLD}{CYAN}{'=' * 50}{RESET}")
    print(f"  {GREEN}>{RESET} REST endpoint:  http://localhost:{args.port}/api/v3/...")
    print(f"  {GREEN}>{RESET} WS endpoint:    ws://localhost:{args.port}/ws/stream?...")
    print(f"  {GREEN}>{RESET} Health check:   http://localhost:{args.port}/health")
    print(f"  {DIM}  Upstream REST:  {BINANCE_REST}{RESET}")
    print(f"  {DIM}  Upstream WS:    {BINANCE_WS}{RESET}")
    print(f"  {YELLOW}  Press Ctrl+C to stop{RESET}\n")

    web.run_app(app, host=args.host, port=args.port, print=None)


if __name__ == '__main__':
    main()
