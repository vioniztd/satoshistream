"""Lapis 3A: Pengaman Risiko Kode Kaku (`risk_guard.py`).

Satu-satunya otoritas untuk lot size, SL, TP, batas spread, jumlah posisi terbuka,
dan batas rugi harian. AI DILARANG KERAS mengubah angka risiko apa pun.
"""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Any

from config import Settings
from mt5_client import enforce_demo_account, load_mt5_module

logger = logging.getLogger(__name__)


def _clamp_volume_to_broker(desired_lot: float, symbol_info: Any) -> float:
    """Memastikan lot tetap sesuai batas min/max/step broker tanpa pernah memperbesar lot."""
    vol_min = float(getattr(symbol_info, "volume_min", 0.01) or 0.01)
    vol_max = float(getattr(symbol_info, "volume_max", 100.0) or 100.0)
    vol_step = float(getattr(symbol_info, "volume_step", 0.01) or 0.01)

    lot = min(max(desired_lot, vol_min), vol_max)
    if vol_step > 0:
        steps = round((lot - vol_min) / vol_step)
        lot = vol_min + (steps * vol_step)
    return round(lot, 4)


class RiskGuard:
    """Validator risiko berurutan dan kalkulator parameter order terkunci."""

    def __init__(self, settings: Settings, mt5_mod: Any = None) -> None:
        self.settings = settings
        self.mt5 = load_mt5_module(mt5_mod)

    def _compute_today_pnl(self, account_info: Any) -> float:
        """Menghitung PnL harian (realized hari ini + floating saat ini)."""
        now_utc = datetime.now(timezone.utc)
        day_start_utc = datetime(now_utc.year, now_utc.month, now_utc.day, tzinfo=timezone.utc)

        realized_pnl = 0.0
        balance_deal_type = getattr(self.mt5, "DEAL_TYPE_BALANCE", 2)
        deals = self.mt5.history_deals_get(day_start_utc, now_utc) or ()
        for deal in deals:
            deal_type = getattr(deal, "type", -1)
            if deal_type == balance_deal_type:
                continue
            realized_pnl += float(getattr(deal, "profit", 0.0) or 0.0)
            realized_pnl += float(getattr(deal, "commission", 0.0) or 0.0)
            realized_pnl += float(getattr(deal, "swap", 0.0) or 0.0)

        floating_pnl = 0.0
        positions = self.mt5.positions_get() or ()
        for pos in positions:
            floating_pnl += float(getattr(pos, "profit", 0.0) or 0.0)
            floating_pnl += float(getattr(pos, "swap", 0.0) or 0.0)

        total_daily_pnl = realized_pnl + floating_pnl
        balance = float(getattr(account_info, "balance", 0.0) or 0.0)
        start_day_balance = max(balance - realized_pnl, 1e-9)
        if total_daily_pnl >= 0:
            return 0.0
        return (-total_daily_pnl / start_day_balance) * 100.0

    def validate_trade(self, signal_data: dict[str, Any]) -> tuple[bool, str]:
        """Memvalidasi semua pengaman risiko secara berurutan."""
        # 1. Terminal MT5 terhubung & akun WAJIB DEMO (hard exit jika non-DEMO)
        terminal_info = self.mt5.terminal_info()
        if terminal_info is None:
            return False, "Terminal MT5 tidak terhubung."

        demo_ok, demo_msg = enforce_demo_account(self.mt5)
        if not demo_ok:
            return False, demo_msg

        account_info = self.mt5.account_info()
        if account_info is None:
            return False, "account_info MT5 tidak tersedia."

        # 2. Algo Trading aktif di terminal dan akun
        if not bool(getattr(terminal_info, "trade_allowed", False)):
            return False, "Algo Trading di terminal MT5 tidak aktif (trade_allowed=False)."
        if not bool(getattr(account_info, "trade_expert", False)):
            return False, "Trading otomatis (Expert Advisor) tidak diizinkan oleh akun."

        # 3. Spread saat ini <= MAX_SPREAD_POINTS
        symbol = self.settings.symbol
        symbol_info = self.mt5.symbol_info(symbol)
        tick = self.mt5.symbol_info_tick(symbol)
        if symbol_info is None or tick is None:
            return False, f"Info harga/tick untuk simbol '{symbol}' tidak tersedia."

        point = float(getattr(symbol_info, "point", 0.0) or 0.0)
        if point <= 0:
            return False, f"Nilai point broker untuk '{symbol}' tidak valid ({point})."

        raw_spread = int(getattr(symbol_info, "spread", 0) or 0)
        if raw_spread > 0:
            spread_points = raw_spread
        else:
            spread_points = round((float(tick.ask) - float(tick.bid)) / point)

        if spread_points > self.settings.max_spread_points:
            return (
                False,
                f"Spread terlalu lebar ({spread_points} > {self.settings.max_spread_points} points).",
            )

        # 4. Jumlah posisi terbuka (filter by MAGIC_NUMBER) < MAX_OPEN_POSITIONS
        positions = self.mt5.positions_get() or ()
        magic_positions = [
            pos for pos in positions if int(getattr(pos, "magic", -1)) == self.settings.magic_number
        ]
        if len(magic_positions) >= self.settings.max_open_positions:
            return (
                False,
                f"Batas posisi terbuka tercapai ({len(magic_positions)}/{self.settings.max_open_positions} untuk magic {self.settings.magic_number}).",
            )

        # 5. Batas rugi harian (%)
        try:
            daily_loss_pct = self._compute_today_pnl(account_info)
        except Exception as exc:
            logger.error("Gagal menghitung PnL harian: %s", exc)
            return False, f"Fail-safe: gagal menghitung rugi harian ({exc})."

        if daily_loss_pct >= self.settings.max_daily_loss_pct:
            return (
                False,
                f"Batas rugi harian tercapai ({daily_loss_pct:.2f}% >= {self.settings.max_daily_loss_pct:.2f}%).",
            )

        # 6. Arah sinyal valid
        direction = str(signal_data.get("signal", "")).upper()
        if direction not in {"BUY", "SELL"}:
            return False, f"Arah sinyal tidak valid untuk eksekusi: {direction!r}."

        return True, f"Risk guard lolos (spread={spread_points} pts, open={len(magic_positions)}, daily_loss={daily_loss_pct:.2f}%)."

    def calculate_order_params(self, signal_data: dict[str, Any]) -> dict[str, Any] | None:
        """Menghitung lot, SL, dan TP terkunci dari `config.py` (nol pengaruh AI)."""
        direction = str(signal_data.get("signal", "")).upper()
        if direction not in {"BUY", "SELL"}:
            return None

        symbol = self.settings.symbol
        symbol_info = self.mt5.symbol_info(symbol)
        tick = self.mt5.symbol_info_tick(symbol)
        if symbol_info is None or tick is None:
            return None

        point = float(getattr(symbol_info, "point", 0.0) or 0.0)
        digits = int(getattr(symbol_info, "digits", 2) or 2)
        if point <= 0:
            return None

        min_stop_points = int(getattr(symbol_info, "trade_stops_level", 0) or 0)
        effective_sl_points = max(self.settings.sl_points, min_stop_points)
        effective_tp_points = max(self.settings.tp_points, effective_sl_points * 2)
        sl_distance = effective_sl_points * point
        tp_distance = effective_tp_points * point

        # Sengaja HANYA membaca dari self.settings — mengabaikan field risiko apa pun di signal_data
        lot = _clamp_volume_to_broker(self.settings.lot_size, symbol_info)

        if direction == "BUY":
            entry_price = round(float(tick.ask), digits)
            sl_price = round(entry_price - sl_distance, digits)
            tp_price = round(entry_price + tp_distance, digits)
        else:
            entry_price = round(float(tick.bid), digits)
            sl_price = round(entry_price + sl_distance, digits)
            tp_price = round(entry_price - tp_distance, digits)

        return {
            "symbol": symbol,
            "order_type": direction,
            "lot": lot,
            "entry_price": entry_price,
            "sl": sl_price,
            "tp": tp_price,
            "magic": self.settings.magic_number,
        }
