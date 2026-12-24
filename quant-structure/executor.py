"""Lapis 3B: Eksekutor Order MetaTrader 5 (`executor.py`).

Mendukung mode `DRY_RUN=True` (default aman, tidak mengirim order ke MT5) dan
eksekusi akun DEMO dengan deteksi otomatis `filling_mode` serta pencatatan ke `trades_log`.
"""

from __future__ import annotations

import logging
from typing import Any

from config import Settings
from database import TradingDatabase
from mt5_client import enforce_demo_account, load_mt5_module

logger = logging.getLogger(__name__)


def detect_filling_mode(symbol_info: Any, mt5: Any) -> int:
    """Mendeteksi `type_filling` yang didukung broker dari bitmask `filling_mode`."""
    bitmask = int(getattr(symbol_info, "filling_mode", 0) or 0)
    fok = getattr(mt5, "ORDER_FILLING_FOK", 0)
    ioc = getattr(mt5, "ORDER_FILLING_IOC", 1)
    ret = getattr(mt5, "ORDER_FILLING_RETURN", 2)

    if bitmask & 1:
        return fok
    if bitmask & 2:
        return ioc
    return ret


class TradeExecutor:
    """Eksekutor order MT5 yang selalu menjaga guard akun DEMO & pencatatan SQLite."""

    def __init__(self, settings: Settings, db: TradingDatabase, mt5_mod: Any = None) -> None:
        self.settings = settings
        self.db = db
        self.mt5 = load_mt5_module(mt5_mod)

    def execute(self, order_params: dict[str, Any]) -> dict[str, Any]:
        """Menjalankan order (atau simulasi DRY_RUN) dan menyimpan log ke `trades_log`."""
        symbol = str(order_params["symbol"])
        order_type = str(order_params["order_type"]).upper()
        lot = float(order_params["lot"])
        entry_price = float(order_params["entry_price"])
        sl = float(order_params["sl"])
        tp = float(order_params["tp"])
        magic = int(order_params.get("magic", self.settings.magic_number))

        demo_ok, demo_msg = enforce_demo_account(self.mt5)
        if not demo_ok:
            self.db.log_trade(symbol, order_type, lot, entry_price, sl, tp, -1, demo_msg, 0)
            return {
                "success": False,
                "dry_run": self.settings.dry_run,
                "retcode": -1,
                "comment": demo_msg,
                "ticket": 0,
            }

        if self.settings.dry_run:
            comment = "DRY_RUN_SIMULATED"
            logger.info(
                "[DRY_RUN] Simulasi %s %s lot=%.2f price=%.5f sl=%.5f tp=%.5f magic=%d",
                order_type,
                symbol,
                lot,
                entry_price,
                sl,
                tp,
                magic,
            )
            self.db.log_trade(symbol, order_type, lot, entry_price, sl, tp, 0, comment, 0)
            return {
                "success": True,
                "dry_run": True,
                "retcode": 0,
                "comment": comment,
                "ticket": 0,
            }

        try:
            symbol_info = self.mt5.symbol_info(symbol)
            if symbol_info is None:
                comment = f"symbol_info '{symbol}' tidak tersedia saat eksekusi."
                self.db.log_trade(symbol, order_type, lot, entry_price, sl, tp, -1, comment, 0)
                return {
                    "success": False,
                    "dry_run": False,
                    "retcode": -1,
                    "comment": comment,
                    "ticket": 0,
                }

            mt5_order_type = (
                getattr(self.mt5, "ORDER_TYPE_BUY", 0)
                if order_type == "BUY"
                else getattr(self.mt5, "ORDER_TYPE_SELL", 1)
            )
            request = {
                "action": getattr(self.mt5, "TRADE_ACTION_DEAL", 1),
                "symbol": symbol,
                "volume": lot,
                "type": mt5_order_type,
                "price": entry_price,
                "sl": sl,
                "tp": tp,
                "deviation": 20,
                "magic": magic,
                "comment": "HybridQuantAI",
                "type_time": getattr(self.mt5, "ORDER_TIME_GTC", 0),
                "type_filling": detect_filling_mode(symbol_info, self.mt5),
            }

            result = self.mt5.order_send(request)
            if result is None:
                last_err = self.mt5.last_error() if hasattr(self.mt5, "last_error") else "None"
                comment = f"order_send mengembalikan None ({last_err})."
                self.db.log_trade(symbol, order_type, lot, entry_price, sl, tp, -1, comment, 0)
                return {
                    "success": False,
                    "dry_run": False,
                    "retcode": -1,
                    "comment": comment,
                    "ticket": 0,
                }

            retcode = int(getattr(result, "retcode", -1))
            comment = str(getattr(result, "comment", ""))
            ticket = int(getattr(result, "order", 0) or getattr(result, "deal", 0) or 0)
            done_code = int(getattr(self.mt5, "TRADE_RETCODE_DONE", 10009))
            success = retcode == done_code

            self.db.log_trade(symbol, order_type, lot, entry_price, sl, tp, retcode, comment, ticket)
            logger.info(
                "[ORDER_DEMO] %s %s lot=%.2f retcode=%d ticket=%d comment=%s",
                order_type,
                symbol,
                lot,
                retcode,
                ticket,
                comment,
            )
            return {
                "success": success,
                "dry_run": False,
                "retcode": retcode,
                "comment": comment,
                "ticket": ticket,
            }
        except Exception as exc:
            comment = f"Exception saat order_send: {exc}"
            logger.error("%s", comment)
            self.db.log_trade(symbol, order_type, lot, entry_price, sl, tp, -1, comment, 0)
            return {
                "success": False,
                "dry_run": False,
                "retcode": -1,
                "comment": comment,
                "ticket": 0,
            }
