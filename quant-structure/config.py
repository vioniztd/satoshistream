"""Konfigurasi terpusat Hybrid Quant-AI Trading System.

Semua nilai dibaca dari file `.env` menggunakan python-dotenv dengan
default aman dan validasi tipe agar kesalahan input tidak membuat sistem crash.
"""

from __future__ import annotations

import logging
import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

logger = logging.getLogger(__name__)

VALID_PROVIDERS = {"openai_compatible", "gemini"}
VALID_TIMEFRAMES = {"M1", "M5", "M15", "M30", "H1", "H4", "D1"}


def _parse_int(key: str, default: int, min_value: int | None = None) -> int:
    raw = os.getenv(key)
    if raw is None or raw.strip() == "":
        value = default
    else:
        try:
            value = int(raw.strip())
        except ValueError:
            logger.warning("Nilai env %s='%s' bukan integer; memakai default %s.", key, raw, default)
            value = default
    if min_value is not None and value < min_value:
        logger.warning("Nilai env %s=%s di bawah batas minimum %s; disesuaikan.", key, value, min_value)
        return min_value
    return value


def _parse_float(key: str, default: float, min_value: float | None = None) -> float:
    raw = os.getenv(key)
    if raw is None or raw.strip() == "":
        value = default
    else:
        try:
            value = float(raw.strip())
        except ValueError:
            logger.warning("Nilai env %s='%s' bukan float; memakai default %s.", key, raw, default)
            value = default
    if min_value is not None and value < min_value:
        logger.warning("Nilai env %s=%s di bawah batas minimum %s; disesuaikan.", key, value, min_value)
        return min_value
    return value


def _parse_bool(key: str, default: bool) -> bool:
    raw = os.getenv(key)
    if raw is None or raw.strip() == "":
        return default
    normalized = raw.strip().lower()
    if normalized in {"1", "true", "yes", "ya", "on"}:
        return True
    if normalized in {"0", "false", "no", "tidak", "off"}:
        return False
    logger.warning("Nilai env %s='%s' bukan boolean; memakai default %s.", key, raw, default)
    return default


def _parse_optional_int(key: str) -> int | None:
    raw = os.getenv(key)
    if raw is None or raw.strip() == "":
        return None
    try:
        return int(raw.strip())
    except ValueError:
        logger.warning("Nilai env %s='%s' bukan integer valid; diabaikan.", key, raw)
        return None


def mask_secret(value: str) -> str:
    """Menyamarkan API key atau password agar aman ditampilkan di log."""
    if not value:
        return "(kosong)"
    if len(value) <= 6:
        return "***"
    return f"{value[:3]}***{value[-3:]}"


@dataclass(frozen=True)
class Settings:
    """Konfigurasi immutable untuk seluruh modul trading."""

    # Trading — Preset Scalping (dikunci di risk_guard.py — AI dilarang mengubah)
    symbol: str = "XAUUSD"
    timeframe: str = "M5"
    lot_size: float = 0.01
    sl_points: int = 120
    tp_points: int = 240
    max_open_positions: int = 1
    max_daily_loss_pct: float = 3.0
    magic_number: int = 202701
    max_spread_points: int = 30
    max_ai_risk_score: int = 6
    dry_run: bool = True
    poll_interval_seconds: int = 15

    # LLM Provider (default: openai_compatible)
    llm_provider: str = "openai_compatible"
    llm_api_key: str = ""
    llm_base_url: str = "https://api.openai.com/v1"
    llm_model: str = "gpt-4o-mini"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash"

    # Kontrol Kuota Token AI
    max_daily_tokens: int = 50000
    max_daily_calls: int = 40
    cooldown_minutes: int = 5
    max_input_news: int = 5
    max_news_chars: int = 1200
    max_output_tokens: int = 200
    ai_timeout_seconds: int = 15

    # Koneksi MT5 (opsional)
    mt5_path: str = ""
    mt5_login: int | None = None
    mt5_password: str = ""
    mt5_server: str = ""

    # Penyimpanan lokal
    db_path: str = "data/trading_log.db"


def load_settings(env_path: str | Path | None = None) -> Settings:
    """Memuat konfigurasi dari `.env` dan mengembalikan instance Settings."""
    if env_path is not None:
        load_dotenv(dotenv_path=env_path, override=True)
    else:
        default_env = Path(__file__).resolve().parent / ".env"
        if default_env.exists():
            load_dotenv(dotenv_path=default_env, override=False)
        else:
            load_dotenv(override=False)

    symbol = os.getenv("SYMBOL", "XAUUSD").strip() or "XAUUSD"

    timeframe = os.getenv("TIMEFRAME", "M5").strip().upper() or "M5"
    if timeframe not in VALID_TIMEFRAMES:
        logger.warning("TIMEFRAME '%s' tidak didukung; memakai default M5.", timeframe)
        timeframe = "M5"

    llm_provider = os.getenv("LLM_PROVIDER", "openai_compatible").strip().lower() or "openai_compatible"
    if llm_provider not in VALID_PROVIDERS:
        logger.warning(
            "LLM_PROVIDER '%s' tidak dikenal; memakai default openai_compatible.",
            llm_provider,
        )
        llm_provider = "openai_compatible"

    lot_size = _parse_float("LOT_SIZE", 0.01, min_value=0.001)
    max_daily_loss_pct = _parse_float("MAX_DAILY_LOSS_PCT", 3.0, min_value=0.1)
    max_ai_risk_score = min(10, _parse_int("MAX_AI_RISK_SCORE", 6, min_value=1))

    return Settings(
        symbol=symbol,
        timeframe=timeframe,
        lot_size=lot_size,
        sl_points=_parse_int("SL_POINTS", 120, min_value=1),
        tp_points=_parse_int("TP_POINTS", 240, min_value=1),
        max_open_positions=_parse_int("MAX_OPEN_POSITIONS", 1, min_value=1),
        max_daily_loss_pct=max_daily_loss_pct,
        magic_number=_parse_int("MAGIC_NUMBER", 202701, min_value=1),
        max_spread_points=_parse_int("MAX_SPREAD_POINTS", 30, min_value=1),
        max_ai_risk_score=max_ai_risk_score,
        dry_run=_parse_bool("DRY_RUN", True),
        poll_interval_seconds=_parse_int("POLL_INTERVAL_SECONDS", 15, min_value=5),
        llm_provider=llm_provider,
        llm_api_key=os.getenv("LLM_API_KEY", "").strip(),
        llm_base_url=(os.getenv("LLM_BASE_URL", "https://api.openai.com/v1").strip() or "https://api.openai.com/v1"),
        llm_model=os.getenv("LLM_MODEL", "gpt-4o-mini").strip() or "gpt-4o-mini",
        gemini_api_key=os.getenv("GEMINI_API_KEY", "").strip(),
        gemini_model=os.getenv("GEMINI_MODEL", "gemini-2.5-flash").strip() or "gemini-2.5-flash",
        max_daily_tokens=_parse_int("MAX_DAILY_TOKENS", 50000, min_value=0),
        max_daily_calls=_parse_int("MAX_DAILY_CALLS", 40, min_value=0),
        cooldown_minutes=_parse_int("COOLDOWN_MINUTES", 5, min_value=0),
        max_input_news=_parse_int("MAX_INPUT_NEWS", 5, min_value=0),
        max_news_chars=_parse_int("MAX_NEWS_CHARS", 1200, min_value=100),
        max_output_tokens=_parse_int("MAX_OUTPUT_TOKENS", 200, min_value=50),
        ai_timeout_seconds=_parse_int("AI_TIMEOUT_SECONDS", 15, min_value=1),
        mt5_path=os.getenv("MT5_PATH", "").strip(),
        mt5_login=_parse_optional_int("MT5_LOGIN"),
        mt5_password=os.getenv("MT5_PASSWORD", ""),
        mt5_server=os.getenv("MT5_SERVER", "").strip(),
        db_path=os.getenv("DB_PATH", "data/trading_log.db").strip() or "data/trading_log.db",
    )
