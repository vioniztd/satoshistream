"""Wrapper tipis & aman untuk MetaTrader 5 (MT5).

Menegakkan aturan keamanan utama: KHUSUS AKUN DEMO.
Jika terdeteksi akun REAL atau non-DEMO, program langsung dihentikan (sys.exit(1)).
"""

from __future__ import annotations

import logging
import sys
from typing import Any

from config import Settings

logger = logging.getLogger(__name__)


def load_mt5_module(mt5_mod: Any = None) -> Any:
    """Mengembalikan modul MT5 yang disuntikkan atau melakukan lazy import."""
    if mt5_mod is not None:
        return mt5_mod
    import MetaTrader5 as mt5  # type: ignore[import-untyped]

    return mt5


def enforce_demo_account(mt5_mod: Any = None) -> tuple[bool, str]:
    """Memverifikasi akun MT5 wajib bertipe DEMO.

    - Jika account_info() None (terputus/belum login): fail-safe (False, alasan).
    - Jika trade_mode != ACCOUNT_TRADE_MODE_DEMO: cetak peringatan keras dan sys.exit(1).
    """
    mt5 = load_mt5_module(mt5_mod)
    try:
        account_info = mt5.account_info()
    except Exception as exc:  # pragma: no cover - defensive
        return False, f"Gagal membaca account_info MT5: {exc}"

    if account_info is None:
        return False, "Akun MT5 tidak terdeteksi / koneksi terminal terputus."

    trade_mode = getattr(account_info, "trade_mode", None)
    demo_mode = getattr(mt5, "ACCOUNT_TRADE_MODE_DEMO", 0)

    if trade_mode != demo_mode:
        login = getattr(account_info, "login", "unknown")
        server = getattr(account_info, "server", "unknown")
        warning = (
            "\n"
            "=================================================================\n"
            "[CRITICAL SECURITY STOP] AKUN MT5 BUKAN AKUN DEMO!\n"
            f"Login: {login} | Server: {server} | trade_mode={trade_mode}\n"
            "Sistem Hybrid Quant-AI DIHENTIKAN demi keamanan dana Anda.\n"
            "Gunakan HANYA akun DEMO (ACCOUNT_TRADE_MODE_DEMO).\n"
            "=================================================================\n"
        )
        print(warning, file=sys.stderr, flush=True)
        logger.critical("Penghentian paksa: akun MT5 bukan DEMO (login=%s, server=%s, mode=%s).", login, server, trade_mode)
        try:
            mt5.shutdown()
        except Exception:
            pass
        sys.exit(1)

    login = getattr(account_info, "login", "unknown")
    server = getattr(account_info, "server", "unknown")
    return True, f"Akun DEMO terverifikasi (login={login}, server={server})."


def initialize_mt5(settings: Settings, mt5_mod: Any = None) -> tuple[bool, str]:
    """Inisialisasi koneksi MT5 dan langsung menegakkan penjagaan akun DEMO."""
    mt5 = load_mt5_module(mt5_mod)
    kwargs: dict[str, Any] = {}
    if settings.mt5_path:
        kwargs["path"] = settings.mt5_path
    if settings.mt5_login is not None:
        kwargs["login"] = settings.mt5_login
    if settings.mt5_password:
        kwargs["password"] = settings.mt5_password
    if settings.mt5_server:
        kwargs["server"] = settings.mt5_server

    try:
        initialized = mt5.initialize(**kwargs) if kwargs else mt5.initialize()
    except Exception as exc:
        return False, f"Exception saat initialize MT5: {exc}"

    if not initialized:
        err = mt5.last_error() if hasattr(mt5, "last_error") else "unknown"
        return False, f"Gagal terhubung ke terminal MT5: {err}"

    return enforce_demo_account(mt5)


def _find_similar_symbols(symbol: str, mt5: Any, limit: int = 10) -> list[str]:
    """Mencari simbol mirip di Market Watch / broker jika simbol utama tidak ditemukan."""
    try:
        all_symbols = mt5.symbols_get() or ()
    except Exception:
        return []

    target = symbol.upper().strip()
    base_tokens = {target[:3], target[:4]} if len(target) >= 4 else {target}
    if target.startswith("XAU"):
        base_tokens.add("GOLD")
    if target.startswith("XAG"):
        base_tokens.add("SILVER")

    suggestions: list[str] = []
    for sym in all_symbols:
        name = str(getattr(sym, "name", "")).strip()
        upper = name.upper()
        if not name:
            continue
        if target in upper or any(token and token in upper for token in base_tokens):
            if name not in suggestions:
                suggestions.append(name)
        if len(suggestions) >= limit:
            break
    return suggestions


def ensure_symbol_selected(symbol: str, mt5_mod: Any = None) -> tuple[bool, list[str], str]:
    """Memastikan simbol aktif di Market Watch; beri saran jika tidak ditemukan."""
    mt5 = load_mt5_module(mt5_mod)
    try:
        selected = mt5.symbol_select(symbol, True)
        info = mt5.symbol_info(symbol)
    except Exception as exc:
        return False, [], f"Error saat memilih simbol '{symbol}': {exc}"

    if selected and info is not None:
        return True, [], f"Simbol '{symbol}' aktif."

    suggestions = _find_similar_symbols(symbol, mt5)
    if suggestions:
        hint = f"Saran simbol mirip: {', '.join(suggestions)}"
    else:
        hint = "Tidak ditemukan simbol mirip di server broker."
    logger.warning("Simbol '%s' tidak tersedia. %s", symbol, hint)
    return False, suggestions, f"Simbol '{symbol}' tidak ditemukan. {hint}"


def resolve_timeframe(timeframe_str: str, mt5_mod: Any = None) -> int:
    """Memetakan string timeframe (M1..D1) ke konstanta MT5."""
    mt5 = load_mt5_module(mt5_mod)
    mapping = {
        "M1": getattr(mt5, "TIMEFRAME_M1", 1),
        "M5": getattr(mt5, "TIMEFRAME_M5", 5),
        "M15": getattr(mt5, "TIMEFRAME_M15", 15),
        "M30": getattr(mt5, "TIMEFRAME_M30", 30),
        "H1": getattr(mt5, "TIMEFRAME_H1", 16385),
        "H4": getattr(mt5, "TIMEFRAME_H4", 16388),
        "D1": getattr(mt5, "TIMEFRAME_D1", 16408),
    }
    key = timeframe_str.strip().upper()
    if key not in mapping:
        raise ValueError(f"Timeframe tidak didukung: '{timeframe_str}'. Pilihan: {', '.join(mapping)}.")
    return mapping[key]
