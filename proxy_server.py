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
from datetime import datetime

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
