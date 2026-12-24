"""Orkestrator utama Hybrid Quant-AI Trading System (MetaTrader 5 DEMO).

Alur eksekusi:
  1. Startup guard akun DEMO (sys.exit(1) jika bukan DEMO)
  2. Lapis 1: Quant Engine (0 token, closed candle -2)
  3. Stop jika sinyal WAIT atau candle_time sudah diproses
  4. Ambil berita RSS (fail-safe) & baca cache terbaru
  5. Lapis 2: AI Critic (Devil's Advocate + Token Manager)
  6. Lapis 3A: Risk Guard (kode kaku)
  7. Lapis 3B: Executor (DRY_RUN default / DEMO live)
"""

from __future__ import annotations

import argparse
import dataclasses
import logging
import sys
import time
from pathlib import Path
from typing import Any, Callable

from ai_critic import AICritic
from config import Settings, load_settings, mask_secret
from database import TradingDatabase, init_db
from executor import TradeExecutor
from mt5_client import initialize_mt5, load_mt5_module
from news_fetcher import fetch_and_cache_news, get_recent_news
from quant_engine import analyze_market
from risk_guard import RiskGuard
from token_manager import TokenManager

logger = logging.getLogger("hybrid_quant_ai")


def configure_logging(db_path: str) -> None:
    """Mengatur logging ke console dan file lokal tanpa membocorkan kredensial."""
    log_dir = Path(db_path).parent
    log_dir.mkdir(parents=True, exist_ok=True)
    log_file = log_dir / "trading.log"

    formatter = logging.Formatter(
        fmt="%(asctime)s | %(levelname)-8s | %(name)s | %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S",
    )

    root = logging.getLogger()
    root.setLevel(logging.INFO)
    root.handlers.clear()

    console_handler = logging.StreamHandler(sys.stdout)
    console_handler.setFormatter(formatter)
    root.addHandler(console_handler)

    file_handler = logging.FileHandler(log_file, encoding="utf-8")
    file_handler.setFormatter(formatter)
    root.addHandler(file_handler)


def run_once(
    settings: Settings,
    db: TradingDatabase,
    quant_analyze_fn: Callable[[], dict[str, Any]],
    news_fetch_fn: Callable[[], int],
    news_get_fn: Callable[[], str],
    ai_critic: AICritic,
    risk_guard: RiskGuard,
    executor: TradeExecutor,
) -> dict[str, Any]:
    """Menjalankan tepat satu siklus pipeline Hybrid Quant-AI secara fail-safe."""
    try:
        quant_result = quant_analyze_fn()
    except Exception as exc:
        logger.error("Error tak terduga pada Quant Engine: %s", exc)
        return {"final_status": "QUANT_ERROR", "reason": str(exc)}

    signal = str(quant_result.get("signal", "WAIT")).upper()
    candle_time = str(quant_result.get("candle_time", ""))

    # 0 token: langsung berhenti bila WAIT
    if signal not in {"BUY", "SELL"}:
        logger.info("[QUANT] WAIT | %s", quant_result.get("reason", ""))
        return {"final_status": "QUANT_WAIT", "quant": quant_result}

    # Cegah duplikasi candle
    if candle_time and db.is_candle_processed(settings.symbol, settings.timeframe, candle_time):
        logger.info(
            "[SKIP] Candle %s (%s %s) sudah pernah diproses.",
            candle_time,
            settings.symbol,
            settings.timeframe,
        )
        return {"final_status": "DUPLICATE_CANDLE", "quant": quant_result}

    # Ambil berita RSS (fail-safe) & susun ringkasan cache
    try:
        new_count = news_fetch_fn()
        logger.info("[NEWS] %d berita baru disimpan ke cache.", new_count)
    except Exception as exc:
        logger.warning("[NEWS] Gagal memuat RSS (lanjut dengan cache lokal): %s", exc)

    try:
        news_text = news_get_fn()
    except Exception as exc:
        logger.warning("[NEWS] Gagal membaca cache berita: %s", exc)
        news_text = ""

    # Lapis 2: AI Critic
    quant_with_symbol = dict(quant_result)
    quant_with_symbol["symbol"] = settings.symbol
    ai_verdict = ai_critic.evaluate_signal(quant_with_symbol, news_text)
    ai_decision = str(ai_verdict.get("keputusan", "TUNDA")).upper()
    risk_score = int(ai_verdict.get("skor_risiko", 10))
    ai_reason = str(ai_verdict.get("alasan_singkat", ""))

    logger.info(
        "[AI_CRITIC] %s | skor_risiko=%d | %s",
        ai_decision,
        risk_score,
        ai_reason,
    )

    if ai_decision != "SETUJU":
        final_status = f"AI_{ai_decision}"
        db.log_signal(
            settings.symbol,
            settings.timeframe,
            candle_time,
            signal,
            ai_decision,
            risk_score,
            ai_reason,
            final_status,
        )
        return {"final_status": final_status, "quant": quant_result, "ai": ai_verdict}

    if risk_score > settings.max_ai_risk_score:
        final_status = "AI_HIGH_RISK"
        db.log_signal(
            settings.symbol,
            settings.timeframe,
            candle_time,
            signal,
            ai_decision,
            risk_score,
            ai_reason,
            final_status,
        )
        return {"final_status": final_status, "quant": quant_result, "ai": ai_verdict}

    # Lapis 3A: Risk Guard (kode kaku)
    risk_ok, risk_reason = risk_guard.validate_trade(quant_result)
    if not risk_ok:
        logger.warning("[RISK_GUARD] DITOLAK: %s", risk_reason)
        db.log_signal(
            settings.symbol,
            settings.timeframe,
            candle_time,
            signal,
            ai_decision,
            risk_score,
            f"{ai_reason} | RiskGuard: {risk_reason}",
            "BLOCKED_RISK_GUARD",
        )
        return {"final_status": "BLOCKED_RISK_GUARD", "reason": risk_reason, "quant": quant_result, "ai": ai_verdict}

    order_params = risk_guard.calculate_order_params(quant_result)
    if order_params is None:
        logger.warning("[RISK_GUARD] Parameter order gagal dihitung.")
        db.log_signal(
            settings.symbol,
            settings.timeframe,
            candle_time,
            signal,
            ai_decision,
            risk_score,
            f"{ai_reason} | Parameter order gagal dihitung.",
            "BLOCKED_RISK_GUARD",
        )
        return {"final_status": "BLOCKED_RISK_GUARD", "reason": "Parameter order None."}

    # Lapis 3B: Executor
    exec_result = executor.execute(order_params)
    if exec_result.get("dry_run"):
        final_status = "EXECUTED_DRY_RUN" if exec_result.get("success") else "ORDER_FAILED"
    else:
        final_status = "EXECUTED_DEMO" if exec_result.get("success") else "ORDER_FAILED"

    db.log_signal(
        settings.symbol,
        settings.timeframe,
        candle_time,
        signal,
        ai_decision,
        risk_score,
        ai_reason,
        final_status,
    )
    return {
        "final_status": final_status,
        "quant": quant_result,
        "ai": ai_verdict,
        "order": order_params,
        "execution": exec_result,
    }


def _parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Hybrid Quant-AI Trading System (MetaTrader 5 DEMO ONLY)",
    )
    parser.add_argument("--once", action="store_true", help="Jalankan satu siklus analisis lalu keluar.")
    mode_group = parser.add_mutually_exclusive_group()
    mode_group.add_argument("--dry-run", action="store_true", help="Paksa mode simulasi tanpa kirim order ke MT5.")
    mode_group.add_argument(
        "--live-demo",
        action="store_true",
        help="Aktifkan eksekusi order nyata pada akun DEMO MT5.",
    )
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    """Entry point CLI aplikasi."""
    args = _parse_args(argv)
    settings = load_settings()

    if args.dry_run:
        settings = dataclasses.replace(settings, dry_run=True)
    elif args.live_demo:
        settings = dataclasses.replace(settings, dry_run=False)

    configure_logging(settings.db_path)

    active_key = settings.gemini_api_key if settings.llm_provider == "gemini" else settings.llm_api_key
    active_model = settings.gemini_model if settings.llm_provider == "gemini" else settings.llm_model
    logger.info(
        "Memulai Hybrid Quant-AI | Symbol=%s TF=%s | DRY_RUN=%s | Provider=%s Model=%s Key=%s",
        settings.symbol,
        settings.timeframe,
        settings.dry_run,
        settings.llm_provider,
        active_model,
        mask_secret(active_key),
    )

    mt5 = load_mt5_module()
    connected, msg = initialize_mt5(settings, mt5)
    if not connected:
        logger.error("Inisialisasi MT5 gagal (fail-safe): %s", msg)
        return 1
    logger.info("%s", msg)

    db = init_db(settings.db_path)
    token_manager = TokenManager(db=db, settings=settings)
    ai_critic = AICritic(settings=settings, token_manager=token_manager)
    risk_guard = RiskGuard(settings=settings, mt5_mod=mt5)
    executor = TradeExecutor(settings=settings, db=db, mt5_mod=mt5)

    def _run_cycle() -> dict[str, Any]:
        return run_once(
            settings=settings,
            db=db,
            quant_analyze_fn=lambda: analyze_market(settings, mt5_mod=mt5),
            news_fetch_fn=lambda: fetch_and_cache_news(db=db),
            news_get_fn=lambda: get_recent_news(db=db, limit=settings.max_input_news),
            ai_critic=ai_critic,
            risk_guard=risk_guard,
            executor=executor,
        )

    try:
        if args.once:
            result = _run_cycle()
            logger.info("Siklus selesai: %s", result.get("final_status"))
            return 0

        logger.info("Berjalan dalam mode loop (interval=%ds). Tekan Ctrl+C untuk berhenti.", settings.poll_interval_seconds)
        while True:
            _run_cycle()
            time.sleep(settings.poll_interval_seconds)
    except KeyboardInterrupt:
        logger.info("Dihentikan oleh pengguna (Ctrl+C).")
        return 0
    finally:
        try:
            mt5.shutdown()
            logger.info("Koneksi MT5 ditutup dengan aman.")
        except Exception:
            pass


if __name__ == "__main__":
    raise SystemExit(main())
