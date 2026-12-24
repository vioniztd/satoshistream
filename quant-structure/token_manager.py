"""Lapisan Kontrol Manajemen Token AI.

Mengendalikan biaya & kuota panggilan LLM melalui:
1. Batas token harian (`MAX_DAILY_TOKENS`)
2. Batas jumlah panggilan sukses harian (`MAX_DAILY_CALLS`)
3. Jeda cooldown per simbol (`COOLDOWN_MINUTES`)
4. Pemotongan konteks berita yang aman (`trim_context`)
"""

from __future__ import annotations

import logging
from datetime import datetime, timezone

from config import Settings
from database import TradingDatabase

logger = logging.getLogger(__name__)


class TokenManager:
    """Pengawas kuota dan pencatat pemakaian token berbasis SQLite."""

    def __init__(self, db: TradingDatabase, settings: Settings) -> None:
        self.db = db
        self.settings = settings

    def can_call_ai(self, symbol: str) -> tuple[bool, str]:
        """Memeriksa apakah panggilan AI diizinkan saat ini."""
        try:
            total_tokens_today, success_calls_today = self.db.get_today_token_usage()
        except Exception as exc:
            logger.error("Gagal membaca statistik token harian: %s", exc)
            return False, f"Gagal membaca database token_usage_log: {exc}"

        if total_tokens_today >= self.settings.max_daily_tokens:
            return (
                False,
                f"Kuota token harian habis ({total_tokens_today}/{self.settings.max_daily_tokens}).",
            )

        if success_calls_today >= self.settings.max_daily_calls:
            return (
                False,
                f"Batas panggilan harian tercapai ({success_calls_today}/{self.settings.max_daily_calls}).",
            )

        if self.settings.cooldown_minutes > 0:
            try:
                last_call_iso = self.db.get_last_successful_ai_call(symbol)
            except Exception as exc:
                logger.error("Gagal membaca cooldown AI untuk %s: %s", symbol, exc)
                return False, f"Gagal memeriksa cooldown: {exc}"

            if last_call_iso:
                try:
                    last_dt = datetime.fromisoformat(last_call_iso)
                    if last_dt.tzinfo is None:
                        last_dt = last_dt.replace(tzinfo=timezone.utc)
                    elapsed_minutes = (datetime.now(timezone.utc) - last_dt).total_seconds() / 60.0
                    if elapsed_minutes < self.settings.cooldown_minutes:
                        remaining = self.settings.cooldown_minutes - elapsed_minutes
                        return (
                            False,
                            f"Cooldown simbol {symbol} aktif (sisa {remaining:.1f} menit).",
                        )
                except ValueError:
                    logger.warning("Format timestamp cooldown tidak valid: %s", last_call_iso)

        return True, "OK"

    def trim_context(self, text: str, max_chars: int | None = None) -> str:
        """Memotong teks berita secara aman tanpa melebihi `max_chars`."""
        limit = self.settings.max_news_chars if max_chars is None else int(max_chars)
        if not text or limit <= 0:
            return ""
        cleaned = str(text).strip()
        if len(cleaned) <= limit:
            return cleaned
        if limit <= 3:
            return cleaned[:limit]

        cutoff = limit - 3
        truncated = cleaned[:cutoff]
        last_space = truncated.rfind(" ")
        if last_space >= cutoff // 2:
            truncated = truncated[:last_space]
        return truncated.rstrip() + "..."

    def record_usage(
        self,
        model: str,
        prompt_tokens: int,
        completion_tokens: int,
        status: str,
        symbol: str = "",
    ) -> None:
        """Menyimpan realisasi pemakaian token ke `token_usage_log`."""
        try:
            self.db.record_token_usage(
                model=model,
                prompt_tokens=max(0, int(prompt_tokens)),
                completion_tokens=max(0, int(completion_tokens)),
                status=status,
                symbol=symbol,
            )
        except Exception as exc:
            logger.error("Gagal mencatat pemakaian token ke SQLite: %s", exc)
