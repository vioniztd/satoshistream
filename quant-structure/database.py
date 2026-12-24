"""Pengelola SQLite lokal untuk caching berita, kuota token, sinyal, dan eksekusi trade.

Semua query menggunakan parameter binding (`?`) untuk mencegah SQL injection
dan seluruh timestamp disimpan dalam format UTC ISO-8601.
"""

from __future__ import annotations

import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterator


def utc_now_iso() -> str:
    """Mengembalikan timestamp UTC saat ini dalam format ISO-8601."""
    return datetime.now(timezone.utc).isoformat()


def utc_today_prefix() -> str:
    """Mengembalikan prefix tanggal UTC hari ini (`YYYY-MM-DD`)."""
    return datetime.now(timezone.utc).strftime("%Y-%m-%d")


class TradingDatabase:
    """Abstraksi penyimpanan SQLite lokal (`data/trading_log.db`)."""

    def __init__(self, db_path: str | Path = "data/trading_log.db") -> None:
        self.db_path = Path(db_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self.init_db()

    @contextmanager
    def _connect(self) -> Iterator[sqlite3.Connection]:
        conn = sqlite3.connect(str(self.db_path), timeout=10.0)
        conn.row_factory = sqlite3.Row
        try:
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()

    def init_db(self) -> None:
        """Membuat 4 tabel wajib beserta index deduplikasi candle."""
        with self._connect() as conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS news_cache (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    url_hash TEXT UNIQUE NOT NULL,
                    title TEXT NOT NULL,
                    summary TEXT NOT NULL,
                    published_at TEXT,
                    created_at TEXT NOT NULL
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS token_usage_log (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    timestamp TEXT NOT NULL,
                    model TEXT NOT NULL,
                    prompt_tokens INTEGER NOT NULL,
                    completion_tokens INTEGER NOT NULL,
                    total_tokens INTEGER NOT NULL,
                    status TEXT NOT NULL,
                    symbol TEXT NOT NULL DEFAULT ''
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS signals_log (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    timestamp TEXT NOT NULL,
                    symbol TEXT NOT NULL,
                    timeframe TEXT NOT NULL,
                    candle_time TEXT NOT NULL,
                    quant_signal TEXT NOT NULL,
                    ai_decision TEXT,
                    risk_score INTEGER,
                    ai_reason TEXT,
                    final_status TEXT NOT NULL
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS trades_log (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    timestamp TEXT NOT NULL,
                    symbol TEXT NOT NULL,
                    order_type TEXT NOT NULL,
                    lot REAL NOT NULL,
                    entry_price REAL NOT NULL,
                    sl REAL NOT NULL,
                    tp REAL NOT NULL,
                    retcode INTEGER NOT NULL,
                    mt5_comment TEXT,
                    ticket INTEGER
                )
                """
            )
            conn.execute(
                """
                CREATE INDEX IF NOT EXISTS idx_signals_dedup
                ON signals_log (symbol, timeframe, candle_time)
                """
            )

    def is_candle_processed(self, symbol: str, timeframe: str, candle_time: str) -> bool:
        """Mencegah satu candle dieksekusi atau dianalisis AI berkali-kali."""
        with self._connect() as conn:
            row = conn.execute(
                """
                SELECT 1 FROM signals_log
                WHERE symbol = ? AND timeframe = ? AND candle_time = ?
                LIMIT 1
                """,
                (symbol, timeframe, candle_time),
            ).fetchone()
            return row is not None

    def insert_news_if_new(
        self,
        url_hash: str,
        title: str,
        summary: str,
        published_at: str | None = None,
    ) -> bool:
        """Menyimpan berita baru dengan deduplikasi berdasarkan `url_hash`."""
        with self._connect() as conn:
            cursor = conn.execute(
                """
                INSERT OR IGNORE INTO news_cache (url_hash, title, summary, published_at, created_at)
                VALUES (?, ?, ?, ?, ?)
                """,
                (url_hash, title, summary, published_at or "", utc_now_iso()),
            )
            return cursor.rowcount > 0

    def get_recent_news_rows(self, limit: int = 5) -> list[dict[str, Any]]:
        """Mengambil berita terbaru dari cache SQLite."""
        safe_limit = max(0, int(limit))
        if safe_limit == 0:
            return []
        with self._connect() as conn:
            rows = conn.execute(
                """
                SELECT title, summary, published_at, created_at
                FROM news_cache
                ORDER BY id DESC
                LIMIT ?
                """,
                (safe_limit,),
            ).fetchall()
            return [dict(row) for row in rows]

    def record_token_usage(
        self,
        model: str,
        prompt_tokens: int,
        completion_tokens: int,
        status: str,
        symbol: str = "",
    ) -> int:
        """Mencatat pemakaian token aktual dari panggilan LLM."""
        safe_prompt = max(0, int(prompt_tokens))
        safe_completion = max(0, int(completion_tokens))
        total_tokens = safe_prompt + safe_completion
        with self._connect() as conn:
            cursor = conn.execute(
                """
                INSERT INTO token_usage_log
                    (timestamp, model, prompt_tokens, completion_tokens, total_tokens, status, symbol)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (utc_now_iso(), model, safe_prompt, safe_completion, total_tokens, status, symbol),
            )
            return int(cursor.lastrowid or 0)

    def get_today_token_usage(self, utc_date_prefix: str | None = None) -> tuple[int, int]:
        """Mengembalikan `(total_tokens_hari_ini, jumlah_panggilan_sukses_hari_ini)`."""
        prefix = f"{utc_date_prefix or utc_today_prefix()}%"
        with self._connect() as conn:
            total_row = conn.execute(
                """
                SELECT COALESCE(SUM(total_tokens), 0) AS total_tokens
                FROM token_usage_log
                WHERE timestamp LIKE ?
                """,
                (prefix,),
            ).fetchone()
            calls_row = conn.execute(
                """
                SELECT COUNT(*) AS success_calls
                FROM token_usage_log
                WHERE timestamp LIKE ? AND UPPER(status) = 'SUCCESS'
                """,
                (prefix,),
            ).fetchone()
            return int(total_row["total_tokens"]), int(calls_row["success_calls"])

    def get_last_successful_ai_call(self, symbol: str) -> str | None:
        """Mengembalikan timestamp ISO panggilan AI sukses terakhir untuk simbol tertentu."""
        with self._connect() as conn:
            row = conn.execute(
                """
                SELECT timestamp FROM token_usage_log
                WHERE symbol = ? AND UPPER(status) = 'SUCCESS'
                ORDER BY id DESC
                LIMIT 1
                """,
                (symbol,),
            ).fetchone()
            return str(row["timestamp"]) if row is not None else None

    def log_signal(
        self,
        symbol: str,
        timeframe: str,
        candle_time: str,
        quant_signal: str,
        ai_decision: str | None,
        risk_score: int | None,
        ai_reason: str | None,
        final_status: str,
    ) -> int:
        """Mencatat hasil analisis Quant + keputusan AI + status akhir ke `signals_log`."""
        with self._connect() as conn:
            cursor = conn.execute(
                """
                INSERT INTO signals_log
                    (timestamp, symbol, timeframe, candle_time, quant_signal,
                     ai_decision, risk_score, ai_reason, final_status)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    utc_now_iso(),
                    symbol,
                    timeframe,
                    candle_time,
                    quant_signal,
                    ai_decision,
                    risk_score,
                    ai_reason,
                    final_status,
                ),
            )
            return int(cursor.lastrowid or 0)

    def log_trade(
        self,
        symbol: str,
        order_type: str,
        lot: float,
        entry_price: float,
        sl: float,
        tp: float,
        retcode: int,
        mt5_comment: str = "",
        ticket: int = 0,
    ) -> int:
        """Mencatat setiap percobaan atau eksekusi order ke `trades_log`."""
        with self._connect() as conn:
            cursor = conn.execute(
                """
                INSERT INTO trades_log
                    (timestamp, symbol, order_type, lot, entry_price, sl, tp, retcode, mt5_comment, ticket)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    utc_now_iso(),
                    symbol,
                    order_type,
                    float(lot),
                    float(entry_price),
                    float(sl),
                    float(tp),
                    int(retcode),
                    mt5_comment,
                    int(ticket),
                ),
            )
            return int(cursor.lastrowid or 0)


def init_db(db_path: str | Path = "data/trading_log.db") -> TradingDatabase:
    """Inisialisasi cepat SQLite database sesuai kontrak modul."""
    return TradingDatabase(db_path=db_path)
