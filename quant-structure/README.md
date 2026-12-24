# Hybrid Quant-AI Trading System (MetaTrader 5 — DEMO Only)

Sistem trading modular berbasis Python di Windows yang menggabungkan:
1. **Lapis 1 (`quant_engine.py`)**: Filter teknikal 0-token (`EMA 9`, `EMA 21`, `RSI 14`, body candle) pada *closed candle* (`iloc[-2]`).
2. **Lapis 2 (`ai_critic.py` + `token_manager.py` + `news_fetcher.py`)**: Agen Devil's Advocate berbasis LLM (default: `openai_compatible`, opsional: `gemini`) dengan kontrol ketat kuota token dan cooldown per simbol.
3. **Lapis 3A (`risk_guard.py`)**: Kode kaku pengaman risiko (akun DEMO, Algo Trading, spread, batas posisi per `MAGIC_NUMBER`, batas rugi harian, serta lot/SL/TP terkunci).
4. **Lapis 3B (`executor.py`)**: Eksekutor MT5 dengan mode default aman `DRY_RUN=true` dan deteksi otomatis `filling_mode`.

## Keamanan Wajib
- **Khusus akun DEMO**: Program langsung keluar (`sys.exit(1)`) jika `account_info().trade_mode != ACCOUNT_TRADE_MODE_DEMO`.
- **AI dilarang mengubah risiko**: Lot, SL, dan TP hanya berasal dari `config.py` / `risk_guard.py`.
- **Kredensial aman**: Seluruh API key dimuat dari `.env` (sudah masuk `.gitignore`).
- **Fail-safe mutlak**: Gangguan MT5, RSS, token habis, timeout, atau JSON AI rusak selalu fallback ke `TUNDA`.

## Struktur Folder
```text
quant-structure/
├── config.py              # Pengaturan terpusat dari .env
├── mt5_client.py          # Wrapper MT5 + hard guard akun DEMO
├── database.py            # SQLite (news_cache, token_usage_log, signals_log, trades_log)
├── quant_engine.py        # Lapis 1: Trigger momentum 0-token
├── news_fetcher.py        # RSS makro/emas/USD + deduplikasi SHA-256 + sanitasi prompt injection
├── token_manager.py       # Kuota harian, call limit, cooldown per simbol, context trimming
├── ai_critic.py           # Lapis 2: Devil's Advocate (OpenAI-Compatible default / Gemini)
├── risk_guard.py          # Lapis 3A: Validasi risiko & parameter order terkunci
├── executor.py            # Lapis 3B: DRY_RUN / DEMO order execution
├── main.py                # Orkestrator CLI (--once, --dry-run, --live-demo)
├── tests/
│   └── test_trading_system.py
├── requirements.txt
├── .env.example
└── .gitignore
```

## Instalasi & Konfigurasi
1. Salin `.env.example` menjadi `.env`:
   ```powershell
   Copy-Item .env.example .env
   ```
2. Isi `LLM_API_KEY`, `LLM_BASE_URL`, dan `LLM_MODEL` sesuai provider OpenAI-compatible pilihan Anda (OpenAI, Groq, DeepSeek, OpenRouter, atau Ollama lokal). Untuk Gemini, set `LLM_PROVIDER=gemini` dan isi `GEMINI_API_KEY`.
3. Pastikan terminal **MetaTrader 5** sudah terbuka, login ke **akun DEMO**, dan tombol **Algo Trading** aktif.

## Cara Menjalankan
Gunakan Python 3.12 di `.venv` lokal:

```powershell
# 1. Uji satu siklus dalam mode simulasi aman (tidak kirim order ke MT5)
.\.venv\Scripts\python.exe main.py --once --dry-run

# 2. Jalankan loop pemantauan dalam mode simulasi aman
.\.venv\Scripts\python.exe main.py --dry-run

# 3. Uji eksekusi order pada akun DEMO MT5 (HANYA DEMO!)
.\.venv\Scripts\python.exe main.py --once --live-demo
```

## Menjalankan Unit Test (Offline / Mocked MT5 & LLM)
```powershell
.\.venv\Scripts\python.exe -m pytest -v
```
