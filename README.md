# SatoshiStream 🪙

<div align="center">
  <h3>
    <a href="#english-version">🇬🇧 English</a> &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;|&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; <a href="#indonesian-version">🇮🇩 Bahasa Indonesia</a>
  </h3>
</div>

---

<a name="english-version"></a>
## 🇬🇧 English Version

SatoshiStream is a high-performance, real-time Bitcoin (BTC/USDT) trading dashboard integrated with an automated trade-linking system. It provides live price streaming, interactive charts with custom technical indicators, and a secure embedded frame to trade on external platforms like Olymp Trade via a custom Chrome extension wrapper.

### 🚀 Features

#### 1. Real-time Dashboard (`index.html` & `app.js`)
* **Live Price Feed:** Constant WebSocket connection to Binance Spot API with millisecond updates.
* **Interactive Charting:** Interactive TradingView-like charting using `lightweight-charts` with real-time candlestick data.
* **Technical Indicators:**
  * **Moving Averages (MA):** Simple (SMA) and Exponential (EMA) with custom periods.
  * **Stochastic RSI:** Custom Stochastic RSI indicator chart with adjustable limits.
  * **MACD:** MACD line, signal line, and histogram visualization.
  * **Auto Fibonacci Retracements:** Automatic calculation and rendering of key Fibonacci levels.
* **Endpoint / Proxy Selector:** Dynamic switcher in the header supporting:
  * **Direct:** Direct Binance WebSocket/REST API.
  * **Mirrors 1-4:** Official Binance API alternative mirrors to bypass regional rate limits.
  * **Testnet:** Official Binance spot testnet for safe dry-runs.
  * **Local CORS Proxy:** Forwards traffic via `proxy_server.py`.
  * **Custom Proxy URL:** Run your own proxy server and connect on the fly.

#### 2. Local CORS Proxy Server (`proxy_server.py`)
* Light-weight, high-concurrency Python proxy server built using `asyncio` and `aiohttp`.
* Rewrites and injects appropriate CORS response headers to bypass regional network blockages or ISP restrictions (specifically designed for regions like Indonesia where Binance is IP-blocked).
* Supports simultaneous REST API mirroring and WebSocket stream relaying.

#### 3. Olymp Trade Linker Chrome Extension (`extension/`)
* **Manifest V3** compliant extension.
* **CSP / X-Frame-Options Bypass:** Uses `declarativeNetRequest` rules to strip frame headers, allowing secure framing of the Olymp Trade platform.
* **Unified Controls Terminal (`olymptrade.html`):**
  * Synchronized status indicators checking extension connectivity.
  * **Quick Buy (Up) / Quick Sell (Down):** Dispatches click commands into the iframe.
  * **Check Account Balance:** Scrapes the DOM to read active balance value.
  * **Logout / Switch Account:** Safely triggers logout clicks or performs a client-side session clearance (`localStorage`, `sessionStorage`, cookies) before redirecting to the login screen.

---

### 🛠 Setup & Installation

#### 1. Run the Dashboard Web Server
Start a lightweight web server in the root of this project:
```bash
python -m http.server 8000
```
Then, open your web browser and navigate to: `http://localhost:8000`

#### 2. Run the CORS Proxy Server (Optional/If Blocked)
If you are in a country where Binance is blocked, install dependencies and run the proxy:
```bash
pip install aiohttp
python proxy_server.py --port 8080
```
In the SatoshiStream dashboard header, click the **Direct** dropdown and switch to **Local Proxy**.

#### 3. Install the Chrome Extension (For Olymp Trade Panel)
To use the embedded Olymp Trade frame:
1. Open Google Chrome and go to `chrome://extensions/`.
2. Toggle the **Developer mode** switch in the top-right corner to **ON**.
3. Click **Load unpacked** in the top-left corner.
4. Select the `extension` folder inside this project directory.
5. Go to `http://localhost:8000/olymptrade.html` to start trading.

---

### 🧪 Testing

You can run a standalone CLI real-time tracker tool in Python to verify connection health and Binance API stream status:
```bash
pip install websockets
python test_trading_rt.py
```
This tool will output a real-time, color-coded terminal view of the BTCUSDT price and rolling 24h market stats.

---

### 🔒 Security & Privacy Notice
* All authentication tokens and API keys are managed purely client-side.
* No data is uploaded to external third-party logging servers.
* Ensure your proxy URLs are hosted on secure SSL/TLS environments if deploying in public staging servers.

---
---

<a name="indonesian-version"></a>
## 🇮🇩 Versi Bahasa Indonesia

SatoshiStream adalah dashboard perdagangan Bitcoin (BTC/USDT) real-time berkinerja tinggi yang terintegrasi dengan sistem penghubung perdagangan otomatis (trade-linking). Dashboard ini menyediakan streaming harga langsung, grafik interaktif dengan indikator teknikal khusus, dan bingkai tersemat (embedded frame) yang aman untuk bertransaksi di platform eksternal seperti Olymp Trade melalui wrapper ekstensi Chrome khusus.

### 🚀 Fitur

#### 1. Dashboard Real-time (`index.html` & `app.js`)
* **Live Price Feed:** Koneksi WebSocket terus-menerus ke Binance Spot API dengan pembaruan dalam hitungan milidetik.
* **Grafik Interaktif:** Grafik interaktif mirip TradingView menggunakan `lightweight-charts` dengan data candlestick real-time.
* **Indikator Teknikal:**
  * **Moving Averages (MA):** Simple Moving Average (SMA) dan Exponential Moving Average (EMA) dengan periode yang dapat disesuaikan.
  * **Stochastic RSI:** Grafik indikator Stochastic RSI dengan batas yang dapat disesuaikan.
  * **MACD:** Visualisasi garis MACD, garis sinyal, dan histogram.
  * **Auto Fibonacci Retracements:** Perhitungan otomatis dan penggambaran level-level penting Fibonacci Retracement.
* **Pemilih Proxy / Mirror:** Pengalih dinamis di header yang mendukung:
  * **Direct:** Koneksi langsung ke Binance WebSocket/REST API.
  * **Mirror 1-4:** Alternatif server resmi Binance untuk melewati pembatasan ISP regional.
  * **Testnet:** Jaringan uji spot resmi Binance untuk latihan transaksi yang aman.
  * **Local CORS Proxy:** Meneruskan lalu lintas data melalui `proxy_server.py`.
  * **Custom Proxy URL:** Jalankan server proxy Anda sendiri dan hubungkan secara instan.

#### 2. Server Proxy CORS Lokal (`proxy_server.py`)
* Server proxy Python yang ringan dan berkinerja tinggi yang dibangun menggunakan `asyncio` dan `aiohttp`.
* Menulis ulang dan menyisipkan header respons CORS yang sesuai untuk melewati pembatasan jaringan regional atau sensor ISP (dirancang khusus untuk wilayah seperti Indonesia tempat Binance diblokir IP-nya).
* Mendukung pencerminan REST API dan penerusan stream WebSocket secara bersamaan.

#### 3. Ekstensi Chrome Penghubung Olymp Trade (`extension/`)
* Kompatibel dengan standar **Manifest V3**.
* **Bypass CSP / X-Frame-Options:** Menggunakan aturan `declarativeNetRequest` untuk menghapus header pembatas frame, sehingga Olymp Trade dapat disematkan (framed) secara aman di dalam dashboard.
* **Terminal Kontrol Terpadu (`olymptrade.html`):**
  * Indikator status terintegrasi untuk memeriksa konektivitas dengan ekstensi.
  * **Quick Buy (Naik) / Quick Sell (Turun):** Mengirimkan perintah klik ke dalam iframe Olymp Trade.
  * **Check Account Balance:** Membaca nilai saldo aktif langsung dari DOM Olymp Trade.
  * **Logout / Switch Account:** Memicu klik logout secara aman atau melakukan pembersihan sesi di sisi klien (`localStorage`, `sessionStorage`, cookies) sebelum mengarahkan ke layar login.

---

### 🛠 Panduan Instalasi & Penggunaan

#### 1. Jalankan Web Server Dashboard
Jalankan web server ringan di direktori utama proyek ini:
```bash
python -m http.server 8000
```
Kemudian, buka peramban web Anda dan buka: `http://localhost:8000`

#### 2. Jalankan Server Proxy CORS (Opsional/Jika Akses Binance Diblokir)
Jika Anda berada di wilayah yang memblokir akses langsung ke Binance, pasang dependensi dan jalankan proxy:
```bash
pip install aiohttp
python proxy_server.py --port 8080
```
Di header dashboard SatoshiStream, klik dropdown **Direct** dan ubah ke **Local Proxy**.

#### 3. Pasang Ekstensi Chrome (Untuk Panel Olymp Trade)
Untuk menggunakan bingkai Olymp Trade yang tersemat:
1. Buka Google Chrome dan buka halaman `chrome://extensions/`.
2. Aktifkan **Developer mode (Mode pengembang)** di pojok kanan atas ke posisi **ON**.
3. Klik tombol **Load unpacked (Muat ekstensi tidak dikemas)** di pojok kiri atas.
4. Pilih folder `extension` di dalam direktori proyek ini.
5. Buka `http://localhost:8000/olymptrade.html` untuk mulai bertransaksi.

---

### 🧪 Pengujian

Anda dapat menjalankan alat CLI real-time tracker mandiri dalam Python untuk memverifikasi kesehatan koneksi dan status stream Binance API:
```bash
pip install websockets
python test_trading_rt.py
```
Alat ini akan menampilkan status harga BTCUSDT dan statistik pasar 24 jam secara real-time di terminal.

---

### 🔒 Catatan Keamanan & Privasi
* Semua token autentikasi dan API key dikelola sepenuhnya di sisi klien (browser Anda).
* Tidak ada data yang diunggah ke server logging eksternal pihak ketiga.
* Pastikan URL proxy Anda berjalan pada lingkungan SSL/TLS yang aman jika digunakan di server publik.
