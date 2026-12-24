"""Lapis 1: Quant Engine (0 Token Trigger).

Menganalisis HANYA closed candle (`iloc[-2]`, bukan candle berjalan `iloc[-1]`)
menggunakan EMA 9, EMA 21, RSI 14 (Wilder smoothing), dan arah body candle.
Jika hasilnya `WAIT`, pipeline berhenti di sini (0 token terpakai).
"""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Any

import pandas as pd

from config import Settings
from mt5_client import (
    enforce_demo_account,
    ensure_symbol_selected,
    load_mt5_module,
    resolve_timeframe,
)

logger = logging.getLogger(__name__)

MIN_BARS_REQUIRED = 30
EMA_FAST_SPAN = 9
EMA_SLOW_SPAN = 21
RSI_PERIOD = 14


def _wait_result(reason: str, candle_time: str = "") -> dict[str, Any]:
    return {
        "signal": "WAIT",
        "candle_time": candle_time,
        "close_price": 0.0,
        "ema_fast": 0.0,
        "ema_slow": 0.0,
        "rsi": 50.0,
        "reason": reason,
    }


def _format_candle_time(value: Any) -> str:
    if isinstance(value, (int, float)):
        return datetime.fromtimestamp(float(value), tz=timezone.utc).isoformat()
    if isinstance(value, pd.Timestamp):
        ts = value.tz_localize("UTC") if value.tzinfo is None else value.tz_convert("UTC")
        return ts.isoformat()
    return str(value)


def compute_indicators(df: pd.DataFrame) -> pd.DataFrame:
    """Menghitung EMA 9, EMA 21, dan RSI 14 dengan Wilder smoothing."""
    data = df.copy()
    close = data["close"].astype(float)

    data["ema_fast"] = close.ewm(span=EMA_FAST_SPAN, adjust=False).mean()
    data["ema_slow"] = close.ewm(span=EMA_SLOW_SPAN, adjust=False).mean()

    delta = close.diff()
    gain = delta.clip(lower=0.0)
    loss = (-delta).clip(lower=0.0)

    avg_gain = gain.ewm(alpha=1.0 / RSI_PERIOD, adjust=False).mean()
    avg_loss = loss.ewm(alpha=1.0 / RSI_PERIOD, adjust=False).mean()

    rs = avg_gain / avg_loss.replace(0.0, float("nan"))
    rsi = 100.0 - (100.0 / (1.0 + rs))
    # Tangani kondisi tanpa loss / flat secara aman tanpa NaN
    rsi = rsi.where(avg_loss != 0.0, 100.0)
    rsi = rsi.where(~((avg_loss == 0.0) & (avg_gain == 0.0)), 50.0)
    data["rsi"] = rsi.fillna(50.0)
    return data


def evaluate_closed_candle(df: pd.DataFrame) -> dict[str, Any]:
    """Mengevaluasi sinyal momentum murni dari closed candle (`iloc[-2]`)."""
    if df is None or len(df) < MIN_BARS_REQUIRED:
        count = 0 if df is None else len(df)
        return _wait_result(f"Data candle tidak cukup ({count} < {MIN_BARS_REQUIRED}).")

    required_cols = {"open", "close", "ema_fast", "ema_slow", "rsi"}
    if not required_cols.issubset(df.columns):
        df = compute_indicators(df)

    # WAJIB indeks -2 (closed candle terakhir), bukan -1 (candle berjalan)
    closed = df.iloc[-2]

    close_price = float(closed["close"])
    open_price = float(closed["open"])
    ema_fast = float(closed["ema_fast"])
    ema_slow = float(closed["ema_slow"])
    rsi = float(closed["rsi"])
    raw_time = closed["time"] if "time" in df.columns else df.index[-2]
    candle_time = _format_candle_time(raw_time)

    if any(pd.isna(v) for v in (close_price, open_price, ema_fast, ema_slow, rsi)):
        return _wait_result("Indikator bernilai NaN pada closed candle.", candle_time=candle_time)

    is_bullish_body = close_price > open_price
    is_bearish_body = close_price < open_price

    if ema_fast > ema_slow and is_bullish_body and 50.0 <= rsi <= 70.0:
        signal = "BUY"
        reason = (
            f"Momentum naik terkonfirmasi: EMA{EMA_FAST_SPAN} ({ema_fast:.2f}) > "
            f"EMA{EMA_SLOW_SPAN} ({ema_slow:.2f}), body bullish, RSI {rsi:.1f}."
        )
    elif ema_fast < ema_slow and is_bearish_body and 30.0 <= rsi <= 50.0:
        signal = "SELL"
        reason = (
            f"Momentum turun terkonfirmasi: EMA{EMA_FAST_SPAN} ({ema_fast:.2f}) < "
            f"EMA{EMA_SLOW_SPAN} ({ema_slow:.2f}), body bearish, RSI {rsi:.1f}."
        )
    else:
        signal = "WAIT"
        reason = (
            f"Belum ada setup bersih (EMA{EMA_FAST_SPAN}={ema_fast:.2f}, "
            f"EMA{EMA_SLOW_SPAN}={ema_slow:.2f}, RSI={rsi:.1f}, "
            f"body={'bullish' if is_bullish_body else 'bearish' if is_bearish_body else 'doji'})."
        )

    return {
        "signal": signal,
        "candle_time": candle_time,
        "close_price": round(close_price, 6),
        "ema_fast": round(ema_fast, 6),
        "ema_slow": round(ema_slow, 6),
        "rsi": round(rsi, 2),
        "reason": reason,
    }


def analyze_market(settings: Settings, mt5_mod: Any = None, bars: int = 120) -> dict[str, Any]:
    """Mengambil candle historis dari MT5 (DEMO only) dan menghasilkan sinyal Quant."""
    mt5 = load_mt5_module(mt5_mod)

    demo_ok, demo_msg = enforce_demo_account(mt5)
    if not demo_ok:
        logger.warning("Quant engine skip: %s", demo_msg)
        return _wait_result(demo_msg)

    sym_ok, _suggestions, sym_msg = ensure_symbol_selected(settings.symbol, mt5)
    if not sym_ok:
        return _wait_result(sym_msg)

    try:
        tf_const = resolve_timeframe(settings.timeframe, mt5)
        rates = mt5.copy_rates_from_pos(settings.symbol, tf_const, 0, max(bars, MIN_BARS_REQUIRED))
    except Exception as exc:
        logger.error("Gagal mengambil data candle MT5 untuk %s: %s", settings.symbol, exc)
        return _wait_result(f"Error mengambil candle MT5: {exc}")

    if rates is None or len(rates) == 0:
        return _wait_result(f"Data historis MT5 kosong untuk {settings.symbol} ({settings.timeframe}).")

    df = pd.DataFrame(rates)
    if "time" not in df.columns or "open" not in df.columns or "close" not in df.columns:
        return _wait_result("Format data candle MT5 tidak valid (kolom wajib hilang).")

    enriched = compute_indicators(df)
    return evaluate_closed_candle(enriched)
