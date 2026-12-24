"""Pengambil berita makro/emas/USD dari RSS publik gratis dengan deduplikasi & sanitasi.

Menggunakan `requests.get(..., timeout=...)` sebelum `feedparser.parse(...)`
agar koneksi RSS tidak pernah menggantung tanpa batas di Windows.
"""

from __future__ import annotations

import hashlib
import html
import logging
import re
from typing import Sequence

import feedparser
import requests

from database import TradingDatabase

logger = logging.getLogger(__name__)

DEFAULT_RSS_FEEDS: tuple[str, ...] = (
    "https://www.cnbc.com/id/20910258/device/rss/rss.html",  # CNBC Economy
    "https://www.cnbc.com/id/10000664/device/rss/rss.html",  # CNBC Finance / Markets
    "https://www.federalreserve.gov/feeds/press_all.xml",  # Federal Reserve Press
    "https://feeds.bbci.co.uk/news/business/rss.xml",  # BBC Business
)

_HTML_TAG_RE = re.compile(r"<[^>]+>")
_MULTI_WS_RE = re.compile(r"\s+")
_PROMPT_INJECTION_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(r"ignore\s+(all\s+|previous\s+|above\s+)*instructions?", re.IGNORECASE),
    re.compile(r"disregard\s+(all\s+|previous\s+)*instructions?", re.IGNORECASE),
    re.compile(r"forget\s+(everything|all\s+instructions?)", re.IGNORECASE),
    re.compile(r"</?\s*untrusted_news_data\s*>", re.IGNORECASE),
    re.compile(r"</?\s*berita\s*>", re.IGNORECASE),
    re.compile(r"\b(system|assistant|developer)\s*:", re.IGNORECASE),
    re.compile(r"```+"),
)


def sanitize_text(raw: str, max_len: int = 300) -> str:
    """Membersihkan tag HTML, whitespace berlebih, dan pola prompt injection."""
    if not raw:
        return ""
    text = html.unescape(str(raw))
    text = _HTML_TAG_RE.sub(" ", text)
    for pattern in _PROMPT_INJECTION_PATTERNS:
        text = pattern.sub("[filtered]", text)
    text = _MULTI_WS_RE.sub(" ", text).strip()
    if len(text) > max_len:
        text = text[: max_len - 3].rstrip() + "..."
    return text


def compute_url_hash(link: str, title: str) -> str:
    """Membuat hash SHA-256 deterministik dari URL (atau judul jika URL kosong)."""
    seed = (link or title).strip().lower()
    return hashlib.sha256(seed.encode("utf-8")).hexdigest()


def fetch_and_cache_news(
    db: TradingDatabase,
    feeds: Sequence[str] | None = None,
    timeout: int = 8,
    max_entries_per_feed: int = 10,
) -> int:
    """Mengunduh berita dari daftar RSS cadangan dan menyimpannya ke `news_cache`.

    Bersifat fail-safe: kegagalan satu atau semua URL RSS hanya dicatat ke log
    dan tidak pernah menghentikan bot.
    """
    urls = feeds if feeds is not None else DEFAULT_RSS_FEEDS
    inserted_count = 0
    headers = {"User-Agent": "HybridQuantAI/1.0 (MarketNewsReader)"}

    for url in urls:
        try:
            response = requests.get(url, timeout=timeout, headers=headers)
            response.raise_for_status()
            parsed = feedparser.parse(response.content)
        except Exception as exc:
            logger.warning("RSS feed gagal dimuat (%s): %s", url, exc)
            continue

        entries = getattr(parsed, "entries", []) or []
        for entry in entries[:max_entries_per_feed]:
            raw_title = str(entry.get("title", "")).strip()
            raw_link = str(entry.get("link", "")).strip()
            raw_summary = str(entry.get("summary", entry.get("description", ""))).strip()
            published_at = sanitize_text(str(entry.get("published", entry.get("updated", ""))), max_len=80)

            title = sanitize_text(raw_title, max_len=200)
            if not title:
                continue
            summary = sanitize_text(raw_summary, max_len=280)
            url_hash = compute_url_hash(raw_link, title)

            try:
                if db.insert_news_if_new(url_hash, title, summary, published_at):
                    inserted_count += 1
            except Exception as exc:
                logger.warning("Gagal menyimpan berita ke cache SQLite: %s", exc)

    return inserted_count


def get_recent_news(db: TradingDatabase, limit: int = 5) -> str:
    """Mengembalikan ringkasan berita terbaru dari cache lokal siap kirim ke AI."""
    try:
        rows = db.get_recent_news_rows(limit=limit)
    except Exception as exc:
        logger.warning("Gagal membaca cache berita dari SQLite: %s", exc)
        return ""

    if not rows:
        return ""

    lines: list[str] = []
    for row in rows:
        title = sanitize_text(row.get("title", ""), max_len=180)
        summary = sanitize_text(row.get("summary", ""), max_len=200)
        published_at = sanitize_text(row.get("published_at", ""), max_len=60)
        prefix = f"[{published_at}] " if published_at else ""
        if summary:
            lines.append(f"- {prefix}{title}: {summary}")
        else:
            lines.append(f"- {prefix}{title}")
    return "\n".join(lines)
