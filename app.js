// =========================================================
// SatoshiStream - Client-side Binance WebSocket Controller
// =========================================================

const init = () => {
    // Initialize Lucide Icons
    if (typeof lucide !== 'undefined') {
        lucide.createIcons();
    }

    // UI Elements
    const headerLogoIconEl = document.getElementById('header-logo-icon');
    const activeCoinAvatarEl = document.getElementById('active-coin-avatar');
    const activeCoinTitleEl = document.getElementById('active-coin-title');
    const activeCoinMetaEl = document.getElementById('active-coin-meta');
    const activeCoinSymbolEl = document.getElementById('active-coin-symbol');
    const statVolumeLabelEl = document.getElementById('stat-volume-label');
    const btcPriceEl = document.getElementById('btc-price');
    const priceCardEl = document.getElementById('price-card');
    const btcChangeValEl = document.getElementById('btc-change-val');
    const btcChangeUsdEl = document.getElementById('btc-change-usd');
    const btcHighEl = document.getElementById('btc-high');
    const btcLowEl = document.getElementById('btc-low');
    const btcVolumeEl = document.getElementById('btc-volume');
    const btcQVolumeEl = document.getElementById('btc-qvolume');
    const tradesListEl = document.getElementById('trades-list');
    const statusBadgeEl = document.getElementById('status-badge');
    const statusTextEl = document.getElementById('status-text');
    const sessionTimerEl = document.getElementById('session-timer');
    const latencyValEl = document.getElementById('latency-val');
    const chartContainer = document.getElementById('chart-container');
    const btnToggleLive = document.getElementById('btn-toggle-live');
    const btnToggleText = document.getElementById('btn-toggle-text');
    
    // AI Trend UI Elements
    const aiTrendPill = document.getElementById('ai-trend-pill');
    const aiTrendPillText = document.getElementById('ai-trend-pill-text');
    const dropdownTrendBadge = document.getElementById('dropdown-trend-badge');
    const trendStrengthVal = document.getElementById('trend-strength-val');
    const trendVolatilityVal = document.getElementById('trend-volatility-val');

    // State variables
    let lastPrice = null;
    let ws = null;
    let wsReconnectTimeoutId = null;
    let connectTime = null;
    let timerInterval = null;
    let activeFetchSeq = 0;
    const maxTradesLog = 15;

    // --- Famous Crypto Coins Catalog (Hick's Law: Top 6 default + 31 total searchable) ---
    const COINS = [
        // Top 6 Curated Coins (Default View)
        { symbol: 'BTCUSDT', base: 'BTC', name: 'Bitcoin', category: 'Layer 1', group: 'layer1', top: true, color: '#f7931a', tagline: 'Digital gold & flagship store of value', aliases: 'satoshi king gold', precision: 2, simPrice: 68540.25 },
        { symbol: 'ETHUSDT', base: 'ETH', name: 'Ethereum', category: 'Layer 1', group: 'layer1', top: true, color: '#627eea', tagline: 'Leading smart contract & DeFi platform', aliases: 'ether vitalik erc20', precision: 2, simPrice: 3420.50 },
        { symbol: 'SOLUSDT', base: 'SOL', name: 'Solana', category: 'Layer 1', group: 'layer1', top: true, color: '#14f195', tagline: 'High-throughput, low-fee Layer 1 network', aliases: 'spl phantom', precision: 2, simPrice: 178.40 },
        { symbol: 'BNBUSDT', base: 'BNB', name: 'BNB', category: 'Layer 1', group: 'layer1', top: true, color: '#f3ba2f', tagline: 'Binance ecosystem & BNB Smart Chain native', aliases: 'binance bsc', precision: 2, simPrice: 612.80 },
        { symbol: 'XRPUSDT', base: 'XRP', name: 'XRP', category: 'Payments', group: 'ai_pay', top: true, color: '#38bdf8', tagline: 'Fast cross-border institutional settlement', aliases: 'ripple', precision: 4, simPrice: 2.1850 },
        { symbol: 'DOGEUSDT', base: 'DOGE', name: 'Dogecoin', category: 'Meme', group: 'meme', top: true, color: '#e2b714', tagline: 'Original community-driven meme coin', aliases: 'shiba elon dog', precision: 5, simPrice: 0.16840 },

        // Layer 1 Networks
        { symbol: 'ADAUSDT', base: 'ADA', name: 'Cardano', category: 'Layer 1', group: 'layer1', top: false, color: '#3b82f6', tagline: 'Peer-reviewed proof-of-stake blockchain', aliases: 'hoskinson', precision: 4, simPrice: 0.6820 },
        { symbol: 'AVAXUSDT', base: 'AVAX', name: 'Avalanche', category: 'Layer 1', group: 'layer1', top: false, color: '#e84142', tagline: 'Subnet-based high-speed smart contracts', aliases: 'avalanche subnet', precision: 2, simPrice: 36.45 },
        { symbol: 'TONUSDT', base: 'TON', name: 'Toncoin', category: 'Layer 1', group: 'layer1', top: false, color: '#0098ea', tagline: 'Telegram-integrated Open Network blockchain', aliases: 'telegram open network', precision: 3, simPrice: 5.420 },
        { symbol: 'SUIUSDT', base: 'SUI', name: 'Sui', category: 'Layer 1', group: 'layer1', top: false, color: '#4da2ff', tagline: 'Move-based parallel execution Layer 1', aliases: 'mysten move', precision: 4, simPrice: 2.8450 },
        { symbol: 'TRXUSDT', base: 'TRX', name: 'TRON', category: 'Layer 1', group: 'layer1', top: false, color: '#ff060a', tagline: 'High-volume stablecoin & payments chain', aliases: 'trc20 justin', precision: 4, simPrice: 0.2410 },
        { symbol: 'DOTUSDT', base: 'DOT', name: 'Polkadot', category: 'Layer 1', group: 'layer1', top: false, color: '#e6007a', tagline: 'Multi-chain interoperable parachain protocol', aliases: 'parachain web3', precision: 3, simPrice: 6.850 },
        { symbol: 'NEARUSDT', base: 'NEAR', name: 'NEAR Protocol', category: 'Layer 1', group: 'layer1', top: false, color: '#00ec97', tagline: 'Sharded chain-abstraction & AI Layer 1', aliases: 'sharding ai', precision: 3, simPrice: 5.120 },
        { symbol: 'APTUSDT', base: 'APT', name: 'Aptos', category: 'Layer 1', group: 'layer1', top: false, color: '#2dd4bf', tagline: 'Scalable Move language Layer 1 blockchain', aliases: 'move diem', precision: 2, simPrice: 9.45 },
        { symbol: 'ATOMUSDT', base: 'ATOM', name: 'Cosmos', category: 'Layer 1', group: 'layer1', top: false, color: '#818cf8', tagline: 'Internet of blockchains connected via IBC', aliases: 'ibc tendermint', precision: 3, simPrice: 6.920 },
        { symbol: 'HBARUSDT', base: 'HBAR', name: 'Hedera', category: 'Layer 1', group: 'layer1', top: false, color: '#94a3b8', tagline: 'Enterprise-grade hashgraph distributed ledger', aliases: 'hashgraph', precision: 5, simPrice: 0.19450 },
        { symbol: 'ICPUSDT', base: 'ICP', name: 'Internet Computer', category: 'Layer 1', group: 'layer1', top: false, color: '#f472b6', tagline: 'Full-stack decentralized cloud computing', aliases: 'dfinity cloud', precision: 2, simPrice: 10.25 },

        // DeFi & Layer 2
        { symbol: 'LINKUSDT', base: 'LINK', name: 'Chainlink', category: 'DeFi', group: 'defi', top: false, color: '#375bd2', tagline: 'Industry-standard decentralized oracle network', aliases: 'oracle ccip', precision: 2, simPrice: 18.60 },
        { symbol: 'UNIUSDT', base: 'UNI', name: 'Uniswap', category: 'DeFi', group: 'defi', top: false, color: '#ff007a', tagline: 'Largest decentralized AMM token exchange', aliases: 'dex amm swap', precision: 2, simPrice: 9.85 },
        { symbol: 'AAVEUSDT', base: 'AAVE', name: 'Aave', category: 'DeFi', group: 'defi', top: false, color: '#b6509e', tagline: 'Leading decentralized liquidity & lending', aliases: 'lending borrow defi', precision: 2, simPrice: 248.30 },
        { symbol: 'ARBUSDT', base: 'ARB', name: 'Arbitrum', category: 'Layer 2', group: 'defi', top: false, color: '#28a0f0', tagline: 'Top Ethereum optimistic rollup scaling L2', aliases: 'rollup ethereum l2', precision: 4, simPrice: 0.7850 },
        { symbol: 'OPUSDT', base: 'OP', name: 'Optimism', category: 'Layer 2', group: 'defi', top: false, color: '#ff0420', tagline: 'Ethereum Superchain optimistic Layer 2', aliases: 'superchain rollup l2', precision: 4, simPrice: 1.6420 },
        { symbol: 'POLUSDT', base: 'POL', name: 'Polygon', category: 'Layer 2', group: 'defi', top: false, color: '#8247e5', tagline: 'Ethereum scaling & ZK aggregation ecosystem', aliases: 'matic polygon zk', precision: 4, simPrice: 0.4320 },

        // AI, Infrastructure & Payments
        { symbol: 'TAOUSDT', base: 'TAO', name: 'Bittensor', category: 'AI & Infra', group: 'ai_pay', top: false, color: '#e2e8f0', tagline: 'Decentralized machine learning subnet network', aliases: 'ai machine learning', precision: 2, simPrice: 462.50 },
        { symbol: 'FETUSDT', base: 'FET', name: 'ASI Alliance', category: 'AI & Infra', group: 'ai_pay', top: false, color: '#38bdf8', tagline: 'Autonomous AI agents & Fetch.ai ecosystem', aliases: 'fetch agix ocean ai', precision: 4, simPrice: 1.3250 },
        { symbol: 'RENDERUSDT', base: 'RENDER', name: 'Render', category: 'AI & Infra', group: 'ai_pay', top: false, color: '#f43f5e', tagline: 'Decentralized GPU rendering & AI compute', aliases: 'rndr gpu ai 3d', precision: 3, simPrice: 7.150 },
        { symbol: 'LTCUSDT', base: 'LTC', name: 'Litecoin', category: 'Payments', group: 'ai_pay', top: false, color: '#a5b4fc', tagline: 'Fast peer-to-peer digital silver payments', aliases: 'silver', precision: 2, simPrice: 98.40 },
        { symbol: 'BCHUSDT', base: 'BCH', name: 'Bitcoin Cash', category: 'Payments', group: 'ai_pay', top: false, color: '#22c55e', tagline: 'Low-fee peer-to-peer electronic cash', aliases: 'bitcoin cash', precision: 2, simPrice: 432.60 },
        { symbol: 'XLMUSDT', base: 'XLM', name: 'Stellar', category: 'Payments', group: 'ai_pay', top: false, color: '#7dd3fc', tagline: 'Open network for global money transfers', aliases: 'lumens payments', precision: 4, simPrice: 0.3420 },

        // Meme Coins
        { symbol: 'SHIBUSDT', base: 'SHIB', name: 'Shiba Inu', category: 'Meme', group: 'meme', top: false, color: '#f97316', tagline: 'Community meme ecosystem with Shibarium L2', aliases: 'shibarium doge meme', precision: 8, simPrice: 0.00001840 },
        { symbol: 'PEPEUSDT', base: 'PEPE', name: 'Pepe', category: 'Meme', group: 'meme', top: false, color: '#4ade80', tagline: 'High-liquidity Ethereum frog meme token', aliases: 'frog meme', precision: 8, simPrice: 0.00001125 }
    ];

    const savedCoinSymbol = localStorage.getItem('satoshi_active_coin') || 'BTCUSDT';
    let activeCoin = COINS.find(c => c.symbol === savedCoinSymbol) || COINS[0];
    const coinTickerCache = {}; // { BTCUSDT: { price: number, changePct: number } }
    let lastTickerBatchFetch = 0;

    function getPricePrecision(coin = activeCoin) {
        return coin && typeof coin.precision === 'number' ? coin.precision : 2;
    }

    function getMinMove(coin = activeCoin) {
        return Number((1 / Math.pow(10, getPricePrecision(coin))).toFixed(getPricePrecision(coin)));
    }

    function updatePriceDisplayFont(formattedPrice) {
        if (!btcPriceEl) return;
        const len = String(formattedPrice || '').length;
        btcPriceEl.classList.toggle('price-compact', len >= 10 && len < 12);
        btcPriceEl.classList.toggle('price-micro', len >= 12);
    }

    function updateCoinHeaderUI() {
        document.title = `${activeCoin.name} (${activeCoin.symbol}) — SatoshiStream`;
        if (headerLogoIconEl) {
            headerLogoIconEl.textContent = activeCoin.base;
            headerLogoIconEl.classList.toggle('logo-compact', activeCoin.base.length === 4);
            headerLogoIconEl.classList.toggle('logo-xs', activeCoin.base.length >= 5);
            headerLogoIconEl.style.background = `linear-gradient(135deg, ${activeCoin.color}, #1f2937)`;
            headerLogoIconEl.style.color = '#ffffff';
        }
        if (activeCoinAvatarEl) {
            activeCoinAvatarEl.textContent = activeCoin.base.slice(0, 4);
            activeCoinAvatarEl.style.setProperty('--coin-color', activeCoin.color);
        }
        if (activeCoinTitleEl) {
            activeCoinTitleEl.textContent = `${activeCoin.name} / US Dollar`;
        }
        if (activeCoinMetaEl) {
            activeCoinMetaEl.textContent = `${activeCoin.category} • ${activeCoin.tagline}`;
        }
        if (activeCoinSymbolEl) {
            activeCoinSymbolEl.textContent = activeCoin.symbol;
        }
        if (statVolumeLabelEl) {
            statVolumeLabelEl.textContent = `24h Volume (${activeCoin.base})`;
        }
        const newsCoinLabelEl = document.getElementById('news-coin-tab-label');
        if (newsCoinLabelEl) {
            newsCoinLabelEl.textContent = `${activeCoin.base} News`;
        }
    }
    
    // Fallback simulation variables
    let isSimulated = false;
    let simulationIntervals = [];
    let connectTimeoutId = null;
    let hasConnectedOnce = false;
    let connectionAttempts = 0;
    let currentInterval = '1m';
    
    // TradingView Chart variables
    let chart = null;
    let activeSeries = null;
    let currentChartType = 'area';
    let isChartDataLoading = false;
    const chartData = [];
    const maxChartPoints = 300; // Increased to 300 to support 200-period MAs
    const activeMaSeries = {}; // Track active Moving Average line series

    // Stochastic RSI variables
    let stochRsiChart = null;
    let stochRsiKSeries = null;
    let stochRsiDSeries = null;
    let isStochRsiActive = false;

    // MACD variables
    let macdChart = null;
    let macdLineSeries = null;
    let macdSignalSeries = null;
    let macdHistSeries = null;
    let isMacdActive = false;

    // Auto Fibonacci variables
    let fibPriceLines = [];
    let isFibActive = false;

    // Shared synchronization state
    let isSyncing = false;

    // --- Proxy / Mirror Endpoint Configuration ---
    const PROXY_ENDPOINTS = {
        direct:  { rest: 'https://api.binance.com',  ws: 'wss://stream.binance.com',      label: 'Direct' },
        mirror1: { rest: 'https://api1.binance.com', ws: 'wss://stream.binance.com',      label: 'Mirror 1' },
        mirror2: { rest: 'https://api2.binance.com', ws: 'wss://stream.binance.com',      label: 'Mirror 2' },
        mirror3: { rest: 'https://api3.binance.com', ws: 'wss://stream.binance.com',      label: 'Mirror 3' },
        mirror4: { rest: 'https://api4.binance.com', ws: 'wss://stream.binance.com',      label: 'Mirror 4' },
        testnet: { rest: 'https://testnet.binance.vision', ws: 'wss://testnet.binance.vision', label: 'Testnet' },
        local:   { rest: 'http://localhost:8080',    ws: 'ws://localhost:8080/ws',          label: 'Local Proxy' },
        custom:  { rest: '',                         ws: '',                                label: 'Custom' }
    };
    // Load custom proxy URL from localStorage
    const savedCustomUrl = localStorage.getItem('satoshi_proxy_custom_url') || '';
    if (savedCustomUrl) {
        const wsProto = savedCustomUrl.startsWith('https') ? 'wss' : 'ws';
        const wsBase = savedCustomUrl.replace(/^https?/, wsProto);
        PROXY_ENDPOINTS.custom.rest = savedCustomUrl;
        PROXY_ENDPOINTS.custom.ws = wsBase + '/ws';
    }

    let activeProxyKey = localStorage.getItem('satoshi_proxy') || 'direct';
    if (!PROXY_ENDPOINTS[activeProxyKey]) activeProxyKey = 'direct';
    // Don't allow custom if no URL is set
    if (activeProxyKey === 'custom' && !PROXY_ENDPOINTS.custom.rest) activeProxyKey = 'direct';

    function getRestBase() { return PROXY_ENDPOINTS[activeProxyKey].rest; }
    function getWsBase()   { return PROXY_ENDPOINTS[activeProxyKey].ws; }

    // AI Analysis S&R variables
    let isAiLevelsActive = false;
    let aiPriceLines = [];
    let manualPriceLines = [];
    let activeAnalysisMode = null; // 'range' | 'draw' | null
    let rangeStartTimestamp = null;
    let rangeEndTimestamp = null;

    // --- TradingView Chart Setup ---
    function initChart() {
        if (typeof LightweightCharts === 'undefined') {
            console.error('LightweightCharts library is not loaded');
            return;
        }

        // Create Chart
        chart = LightweightCharts.createChart(chartContainer, {
            layout: {
                background: { type: 'solid', color: '#111827' },
                textColor: '#94a3b8',
                fontSize: 11,
                fontFamily: 'Inter, sans-serif',
            },
            grid: {
                vertLines: { color: 'rgba(255, 255, 255, 0.04)' },
                horzLines: { color: 'rgba(255, 255, 255, 0.04)' },
            },
            rightPriceScale: {
                borderVisible: false,
                scaleMargins: {
                    top: 0.15,
                    bottom: 0.15,
                },
            },
            timeScale: {
                borderVisible: false,
                timeVisible: true,
                secondsVisible: true,
            },
            crosshair: {
                vertLine: {
                    color: '#6366f1',
                    width: 1,
                    style: 1, // Dotted
                },
                horzLine: {
                    color: '#6366f1',
                    width: 1,
                    style: 1,
                },
            },
            handleScale: {
                axisPressedMouseMove: true,
                mouseWheel: true,
                pinch: true,
            },
        });

        // Setup initial active series style
        setChartSeriesType();

        // Subscribe to chart events
        chart.subscribeClick(param => {
            if (!param.point || !param.time) return;
            handleChartClick(param);
        });
        chart.timeScale().subscribeVisibleTimeRangeChange(range => {
            updateChartOverlays();
            if (isSyncing) return;
            isSyncing = true;
            try {
                if (stochRsiChart) stochRsiChart.timeScale().setVisibleRange(range);
            } catch (e) {}
            try {
                if (macdChart) macdChart.timeScale().setVisibleRange(range);
            } catch (e) {}
            isSyncing = false;
        });

        // Responsive chart size
        const resizeObserver = new ResizeObserver(entries => {
            if (entries.length === 0 || !chart) return;
            const { width, height } = entries[0].contentRect;
            chart.resize(width, height);
            
            // Also resize MACD sub-chart if active
            const macdContainer = document.getElementById('macd-container');
            if (macdContainer && macdChart) {
                const macdRect = macdContainer.getBoundingClientRect();
                macdChart.resize(macdRect.width, 130);
            }
            
            // Also resize StochRSI sub-chart if active
            const rsiContainer = document.getElementById('stoch-rsi-container');
            if (rsiContainer && stochRsiChart) {
                const rsiRect = rsiContainer.getBoundingClientRect();
                stochRsiChart.resize(rsiRect.width, 130);
            }
        });
        resizeObserver.observe(chartContainer);
    }

    // --- Chart Series Style Manager ---
    function setChartSeriesType() {
        // Store and temporarily remove active MAs so they can be re-added on top of the main series
        const activeMAs = [];
        Object.keys(activeMaSeries).forEach(maKey => {
            const [type, periodStr] = maKey.split('-');
            const period = parseInt(periodStr);
            activeMAs.push({ type, period });
            
            if (activeMaSeries[maKey]) {
                chart.removeSeries(activeMaSeries[maKey]);
                delete activeMaSeries[maKey];
            }
        });

        if (activeSeries) {
            chart.removeSeries(activeSeries);
            activeSeries = null;
        }

        const pricePrecision = getPricePrecision();
        const priceMinMove = getMinMove();

        if (currentChartType === 'area') {
            activeSeries = chart.addAreaSeries({
                topColor: 'rgba(99, 102, 241, 0.4)',
                bottomColor: 'rgba(99, 102, 241, 0.0)',
                lineColor: '#818cf8',
                lineWidth: 2,
                priceFormat: {
                    type: 'price',
                    precision: pricePrecision,
                    minMove: priceMinMove,
                },
            });
        } else if (currentChartType === 'candlestick') {
            activeSeries = chart.addCandlestickSeries({
                upColor: '#22c55e',
                downColor: '#ef4444',
                borderVisible: false,
                wickUpColor: '#22c55e',
                wickDownColor: '#ef4444',
                priceFormat: {
                    type: 'price',
                    precision: pricePrecision,
                    minMove: priceMinMove,
                },
            });
        } else if (currentChartType === 'bar') {
            activeSeries = chart.addBarSeries({
                upColor: '#22c55e',
                downColor: '#ef4444',
                priceFormat: {
                    type: 'price',
                    precision: pricePrecision,
                    minMove: priceMinMove,
                },
            });
        } else if (currentChartType === 'aesthetic') {
            let basePrice = activeCoin.simPrice;
            if (chartData && chartData.length > 0) {
                basePrice = chartData[0].close;
            }
            activeSeries = chart.addBaselineSeries({
                baseValue: { type: 'price', price: basePrice },
                topLineColor: '#10b981',
                topFillColor1: 'rgba(16, 185, 129, 0.24)',
                topFillColor2: 'rgba(16, 185, 129, 0.0)',
                bottomLineColor: '#f43f5e',
                bottomFillColor1: 'rgba(244, 63, 94, 0.0)',
                bottomFillColor2: 'rgba(244, 63, 94, 0.24)',
                lineWidth: 2.5,
                priceFormat: {
                    type: 'price',
                    precision: pricePrecision,
                    minMove: priceMinMove,
                },
            });
        }

        // Restore the active MAs so they render on top of the newly created price series
        activeMAs.forEach(({ type, period }) => {
            toggleMovingAverage(type, period, true);
        });
    }

    function cleanChartData(data) {
        if (!data || data.length === 0) return [];
        const sorted = [...data].sort((a, b) => a.time - b.time);
        const unique = [];
        for (let i = 0; i < sorted.length; i++) {
            if (unique.length === 0 || unique[unique.length - 1].time !== sorted[i].time) {
                unique.push(sorted[i]);
            } else {
                unique[unique.length - 1] = sorted[i];
            }
        }
        return unique;
    }

    function renderChartData(fit = false) {
        if (!activeSeries) return;

        const cleaned = cleanChartData(chartData);
        chartData.length = 0;
        cleaned.forEach(p => chartData.push(p));

        if (currentChartType === 'area') {
            const areaPoints = chartData.map(p => ({
                time: p.time,
                value: p.close
            }));
            activeSeries.setData(areaPoints);
        } else if (currentChartType === 'aesthetic') {
            const baselinePoints = chartData.map(p => ({
                time: p.time,
                value: p.close
            }));
            if (baselinePoints.length > 0) {
                activeSeries.applyOptions({
                    baseValue: { type: 'price', price: baselinePoints[0].value }
                });
            }
            activeSeries.setData(baselinePoints);
        } else {
            activeSeries.setData(chartData);
        }

        if (fit && chart) {
            chart.timeScale().fitContent();
        }

        isChartDataLoading = false;
        updateActiveMAs();
        updateStochRsiData();
        updateMacdData();
        updateFibonacciLevels();
        updateAiLevels();
    }

    function switchChartType(type) {
        if (currentChartType === type) return;
        currentChartType = type;
        
        setChartSeriesType();
        renderChartData();
    }

    // --- Moving Average Calculations ---
    function calculateSMA(data, period) {
        const smaValues = [];
        if (data.length < period) return smaValues;
        const prec = getPricePrecision();
        
        let sum = 0;
        for (let i = 0; i < period; i++) {
            sum += data[i].close;
        }
        smaValues.push({ time: data[period - 1].time, value: parseFloat((sum / period).toFixed(prec)) });
        
        for (let i = period; i < data.length; i++) {
            sum = sum - data[i - period].close + data[i].close;
            smaValues.push({ time: data[i].time, value: parseFloat((sum / period).toFixed(prec)) });
        }
        return smaValues;
    }

    function calculateEMA(data, period) {
        const emaValues = [];
        if (data.length < period) return emaValues;
        const prec = getPricePrecision();
        
        const alpha = 2 / (period + 1);
        
        let sum = 0;
        for (let i = 0; i < period; i++) {
            sum += data[i].close;
        }
        let prevEma = sum / period;
        emaValues.push({ time: data[period - 1].time, value: parseFloat(prevEma.toFixed(prec)) });
        
        for (let i = period; i < data.length; i++) {
            const curEma = data[i].close * alpha + prevEma * (1 - alpha);
            emaValues.push({ time: data[i].time, value: parseFloat(curEma.toFixed(prec)) });
            prevEma = curEma;
        }
        return emaValues;
    }

    function calculateMMA(data, period) {
        const mmaValues = [];
        if (data.length < period) return mmaValues;
        const prec = getPricePrecision();
        
        const alpha = 1 / period;
        
        let sum = 0;
        for (let i = 0; i < period; i++) {
            sum += data[i].close;
        }
        let prevMma = sum / period;
        mmaValues.push({ time: data[period - 1].time, value: parseFloat(prevMma.toFixed(prec)) });
        
        for (let i = period; i < data.length; i++) {
            const curMma = data[i].close * alpha + prevMma * (1 - alpha);
            mmaValues.push({ time: data[i].time, value: parseFloat(curMma.toFixed(prec)) });
            prevMma = curMma;
        }
        return mmaValues;
    }

    function calculateMaValues(type, period) {
        const cleaned = cleanChartData(chartData);
        if (type === 'sma') return calculateSMA(cleaned, period);
        if (type === 'ema') return calculateEMA(cleaned, period);
        if (type === 'mma') return calculateMMA(cleaned, period);
        return [];
    }

    function getMaColor(period) {
        switch (period) {
            case 20: return '#38bdf8'; // Cyan
            case 50: return '#a78bfa'; // Purple/Indigo
            case 100: return '#fb923c'; // Orange/Amber
            case 200: return '#f472b6'; // Pink/Magenta
            default: return '#ffffff';
        }
    }

    function toggleMovingAverage(type, period, isActive) {
        if (!chart) return;
        const maKey = `${type}-${period}`;

        if (isActive) {
            const values = calculateMaValues(type, period);
            if (activeMaSeries[maKey]) {
                activeMaSeries[maKey].setData(values);
            } else {
                const color = getMaColor(period);
                const title = `${type.toUpperCase()} ${period}`;
                
                const lineSeries = chart.addLineSeries({
                    color: color,
                    lineWidth: 1.5,
                    priceLineVisible: false,
                    lastValueVisible: true,
                    title: title
                });
                lineSeries.setData(values);
                activeMaSeries[maKey] = lineSeries;
            }
        } else {
            if (activeMaSeries[maKey]) {
                chart.removeSeries(activeMaSeries[maKey]);
                delete activeMaSeries[maKey];
            }
        }
    }

    // Recalculate and update all active MAs
    function updateActiveMAs() {
        if (!chart) return;
        Object.keys(activeMaSeries).forEach(maKey => {
            const [type, periodStr] = maKey.split('-');
            const period = parseInt(periodStr);
            const values = calculateMaValues(type, period);
            if (activeMaSeries[maKey]) {
                activeMaSeries[maKey].setData(values);
            }
        });
    }

    // --- Stochastic RSI Calculations & Sub-chart Manager ---
    function calculateStochRSI(data) {
        const rsiPeriod = 14;
        const stochPeriod = 14;
        const kPeriod = 3;
        const dPeriod = 3;
        
        const results = [];
        if (data.length < rsiPeriod + stochPeriod) return results;
        
        // 1. Calculate RSI
        const rsiValues = [];
        let gains = 0;
        let losses = 0;
        
        for (let i = 1; i <= rsiPeriod; i++) {
            const diff = data[i].close - data[i - 1].close;
            if (diff > 0) gains += diff;
            else losses -= diff;
        }
        
        let avgGain = gains / rsiPeriod;
        let avgLoss = losses / rsiPeriod;
        let rsi = avgLoss === 0 ? 100 : 100 - (100 / (1 + avgGain / avgLoss));
        rsiValues.push({ time: data[rsiPeriod].time, rsi });
        
        for (let i = rsiPeriod + 1; i < data.length; i++) {
            const diff = data[i].close - data[i - 1].close;
            const gain = diff > 0 ? diff : 0;
            const loss = diff < 0 ? -diff : 0;
            
            avgGain = (avgGain * (rsiPeriod - 1) + gain) / rsiPeriod;
            avgLoss = (avgLoss * (rsiPeriod - 1) + loss) / rsiPeriod;
            
            rsi = avgLoss === 0 ? 100 : 100 - (100 / (1 + avgGain / avgLoss));
            rsiValues.push({ time: data[i].time, rsi });
        }
        
        // 2. Calculate Stochastic RSI Raw values
        const rawStochRSI = [];
        for (let i = stochPeriod - 1; i < rsiValues.length; i++) {
            const subset = rsiValues.slice(i - stochPeriod + 1, i + 1);
            const rsis = subset.map(v => v.rsi);
            const minRsi = Math.min(...rsis);
            const maxRsi = Math.max(...rsis);
            
            let stochRsiVal = 50; // Neutral default
            if (maxRsi !== minRsi) {
                stochRsiVal = ((rsiValues[i].rsi - minRsi) / (maxRsi - minRsi)) * 100;
            }
            rawStochRSI.push({ time: rsiValues[i].time, value: stochRsiVal });
        }
        
        // 3. Calculate %K (3-period SMA of rawStochRSI)
        const kValues = [];
        if (rawStochRSI.length < kPeriod) return [];
        
        let kSum = 0;
        for (let i = 0; i < kPeriod; i++) {
            kSum += rawStochRSI[i].value;
        }
        kValues.push({ time: rawStochRSI[kPeriod - 1].time, value: kSum / kPeriod });
        
        for (let i = kPeriod; i < rawStochRSI.length; i++) {
            kSum = kSum - rawStochRSI[i - kPeriod].value + rawStochRSI[i].value;
            kValues.push({ time: rawStochRSI[i].time, value: kSum / kPeriod });
        }
        
        // 4. Calculate %D (3-period SMA of %K)
        const dValues = [];
        if (kValues.length < dPeriod) return [];
        
        let dSum = 0;
        for (let i = 0; i < dPeriod; i++) {
            dSum += kValues[i].value;
        }
        dValues.push({ time: kValues[dPeriod - 1].time, value: dSum / dPeriod });
        
        for (let i = dPeriod; i < kValues.length; i++) {
            dSum = dSum - kValues[i - dPeriod].value + kValues[i].value;
            dValues.push({ time: kValues[i].time, value: dSum / dPeriod });
        }
        
        // Combine K & D aligned by timestamp
        const dMap = new Map();
        dValues.forEach(v => dMap.set(v.time, v.value));
        
        kValues.forEach(kVal => {
            if (dMap.has(kVal.time)) {
                results.push({
                    time: kVal.time,
                    k: parseFloat(kVal.value.toFixed(2)),
                    d: parseFloat(dMap.get(kVal.time).toFixed(2))
                });
            }
        });
        
        return results;
    }

    function initStochRsiChart() {
        const rsiContainer = document.getElementById('stoch-rsi-container');
        if (!rsiContainer) return;

        // Initialize sub-chart pane
        stochRsiChart = LightweightCharts.createChart(rsiContainer, {
            height: 130,
            layout: {
                background: { type: 'solid', color: '#111827' },
                textColor: '#64748b',
                fontSize: 10,
                fontFamily: 'Inter, sans-serif',
            },
            grid: {
                vertLines: { color: 'rgba(255, 255, 255, 0.02)' },
                horzLines: { color: 'rgba(255, 255, 255, 0.02)' },
            },
            rightPriceScale: {
                borderVisible: false,
                scaleMargins: {
                    top: 0.1,
                    bottom: 0.1,
                },
            },
            timeScale: {
                visible: false, // Hide time scale to align perfectly with price chart timeline
            },
            crosshair: {
                vertLine: {
                    color: '#6366f1',
                    width: 1,
                    style: 1, // Dotted
                },
                horzLine: {
                    color: '#6366f1',
                    width: 1,
                    style: 1,
                },
            },
        });

        // Add %K Line Series
        stochRsiKSeries = stochRsiChart.addLineSeries({
            color: '#06b6d4', // Cyan
            lineWidth: 1.2,
            lastValueVisible: true,
            title: '%K (3)'
        });

        // Add %D Line Series
        stochRsiDSeries = stochRsiChart.addLineSeries({
            color: '#f97316', // Orange
            lineWidth: 1.2,
            lastValueVisible: true,
            title: '%D (3)'
        });

        // Add Overbought & Oversold horizontal lines
        stochRsiKSeries.createPriceLine({
            price: 80,
            color: 'rgba(239, 68, 68, 0.3)', // Dotted red line
            lineWidth: 1,
            lineStyle: 1,
            axisLabelVisible: true,
            title: 'OB 80'
        });

        stochRsiKSeries.createPriceLine({
            price: 20,
            color: 'rgba(34, 197, 94, 0.3)', // Dotted green line
            lineWidth: 1,
            lineStyle: 1,
            axisLabelVisible: true,
            title: 'OS 20'
        });

        // Synchronization logic: sync visible ranges of sub-chart back to main and other sub-charts
        stochRsiChart.timeScale().subscribeVisibleTimeRangeChange(range => {
            if (isSyncing) return;
            isSyncing = true;
            try {
                chart.timeScale().setVisibleRange(range);
            } catch (e) {}
            try {
                if (macdChart) macdChart.timeScale().setVisibleRange(range);
            } catch (e) {}
            isSyncing = false;
        });
    }

    function toggleStochRsi(isActive) {
        isStochRsiActive = isActive;
        const rsiContainer = document.getElementById('stoch-rsi-container');
        if (!rsiContainer) return;

        if (isActive) {
            rsiContainer.classList.remove('hidden');
            if (!stochRsiChart) {
                initStochRsiChart();
            }
            updateStochRsiData();
            
            // Re-sync sizes
            setTimeout(() => {
                const rect = rsiContainer.getBoundingClientRect();
                if (stochRsiChart) stochRsiChart.resize(rect.width, 130);
            }, 50);
        } else {
            rsiContainer.classList.add('hidden');
            if (stochRsiChart) {
                try {
                    stochRsiChart.remove();
                } catch (e) {
                    console.error("Error removing stochRsiChart:", e);
                }
                stochRsiChart = null;
                stochRsiKSeries = null;
                stochRsiDSeries = null;
            }
        }
    }

    function updateStochRsiData() {
        if (!isStochRsiActive || !stochRsiChart || !stochRsiKSeries || !stochRsiDSeries) return;

        const cleaned = cleanChartData(chartData);
        const values = calculateStochRSI(cleaned);

        const kPoints = values.map(v => ({ time: v.time, value: v.k }));
        const dPoints = values.map(v => ({ time: v.time, value: v.d }));

        stochRsiKSeries.setData(kPoints);
        stochRsiDSeries.setData(dPoints);

        // Keep the visible range in sync with the main chart
        try {
            const mainRange = chart.timeScale().getVisibleRange();
            if (mainRange) {
                stochRsiChart.timeScale().setVisibleRange(mainRange);
            }
        } catch (e) {
            console.warn("Failed to sync StochRSI visible range:", e);
        }
    }

    // --- MACD Calculations & Sub-chart Manager ---
    function calculateEMAForMACD(data, period) {
        const emaValues = [];
        if (data.length < period) return emaValues;
        
        const alpha = 2 / (period + 1);
        
        let sum = 0;
        for (let i = 0; i < period; i++) {
            const val = data[i].value !== undefined ? data[i].value : data[i].close;
            sum += val;
        }
        let prevEma = sum / period;
        emaValues.push({ time: data[period - 1].time, value: prevEma });
        
        for (let i = period; i < data.length; i++) {
            const val = data[i].value !== undefined ? data[i].value : data[i].close;
            const curEma = val * alpha + prevEma * (1 - alpha);
            emaValues.push({ time: data[i].time, value: curEma });
            prevEma = curEma;
        }
        return emaValues;
    }

    function calculateMACD(data) {
        const fastPeriod = 12;
        const slowPeriod = 26;
        const signalPeriod = 9;
        
        const results = [];
        if (data.length < slowPeriod) return results;
        
        // 1. Calculate EMAs
        const fastEma = calculateEMAForMACD(data, fastPeriod);
        const slowEma = calculateEMAForMACD(data, slowPeriod);
        
        // 2. Calculate MACD Line (12 EMA - 26 EMA)
        const slowMap = new Map();
        slowEma.forEach(v => slowMap.set(v.time, v.value));
        
        const macdLineData = [];
        fastEma.forEach(f => {
            if (slowMap.has(f.time)) {
                macdLineData.push({
                    time: f.time,
                    value: f.value - slowMap.get(f.time)
                });
            }
        });
        
        if (macdLineData.length < signalPeriod) return [];
        
        // 3. Calculate Signal Line (9 EMA of MACD Line)
        const signalEma = calculateEMAForMACD(macdLineData, signalPeriod);
        const signalMap = new Map();
        signalEma.forEach(v => signalMap.set(v.time, v.value));
        
        // 4. Combine into final result with Histogram
        const macdPrec = Math.max(2, getPricePrecision());
        macdLineData.forEach(m => {
            if (signalMap.has(m.time)) {
                const signalVal = signalMap.get(m.time);
                const histVal = m.value - signalVal;
                results.push({
                    time: m.time,
                    macd: parseFloat(m.value.toFixed(macdPrec)),
                    signal: parseFloat(signalVal.toFixed(macdPrec)),
                    histogram: parseFloat(histVal.toFixed(macdPrec))
                });
            }
        });
        
        return results;
    }

    function initMacdChart() {
        const macdContainer = document.getElementById('macd-container');
        if (!macdContainer) return;

        macdChart = LightweightCharts.createChart(macdContainer, {
            height: 130,
            layout: {
                background: { type: 'solid', color: '#111827' },
                textColor: '#64748b',
                fontSize: 10,
                fontFamily: 'Inter, sans-serif',
            },
            grid: {
                vertLines: { color: 'rgba(255, 255, 255, 0.02)' },
                horzLines: { color: 'rgba(255, 255, 255, 0.02)' },
            },
            rightPriceScale: {
                borderVisible: false,
                scaleMargins: {
                    top: 0.1,
                    bottom: 0.1,
                },
            },
            timeScale: {
                visible: false, // Hide timescale to align perfectly with price chart timeline
            },
            crosshair: {
                vertLine: {
                    color: '#6366f1',
                    width: 1,
                    style: 1,
                },
                horzLine: {
                    color: '#6366f1',
                    width: 1,
                    style: 1,
                },
            },
        });

        const macdPriceFormat = {
            type: 'price',
            precision: Math.max(2, getPricePrecision()),
            minMove: getMinMove(),
        };

        // Add MACD Line Series (Cyan)
        macdLineSeries = macdChart.addLineSeries({
            color: '#22d3ee',
            lineWidth: 1.2,
            lastValueVisible: true,
            title: 'MACD (12, 26)',
            priceFormat: macdPriceFormat,
        });

        // Add Signal Line Series (Rose)
        macdSignalSeries = macdChart.addLineSeries({
            color: '#fb7185',
            lineWidth: 1.2,
            lastValueVisible: true,
            title: 'Signal (9)',
            priceFormat: macdPriceFormat,
        });

        // Add Histogram Series
        macdHistSeries = macdChart.addHistogramSeries({
            priceFormat: macdPriceFormat,
            lastValueVisible: false,
        });

        // Synchronization logic: sync visible ranges of sub-chart back to main and other sub-charts
        macdChart.timeScale().subscribeVisibleTimeRangeChange(range => {
            if (isSyncing) return;
            isSyncing = true;
            try {
                chart.timeScale().setVisibleRange(range);
            } catch (e) {}
            try {
                if (stochRsiChart) stochRsiChart.timeScale().setVisibleRange(range);
            } catch (e) {}
            isSyncing = false;
        });
    }

    function toggleMacd(isActive) {
        isMacdActive = isActive;
        const macdContainer = document.getElementById('macd-container');
        if (!macdContainer) return;

        if (isActive) {
            macdContainer.classList.remove('hidden');
            if (!macdChart) {
                initMacdChart();
            }
            updateMacdData();
            
            // Re-sync sizes
            setTimeout(() => {
                const rect = macdContainer.getBoundingClientRect();
                if (macdChart) macdChart.resize(rect.width, 130);
            }, 50);
        } else {
            macdContainer.classList.add('hidden');
            if (macdChart) {
                try {
                    macdChart.remove();
                } catch (e) {
                    console.error("Error removing macdChart:", e);
                }
                macdChart = null;
                macdLineSeries = null;
                macdSignalSeries = null;
                macdHistSeries = null;
            }
        }
    }

    function updateMacdData() {
        if (!isMacdActive || !macdChart || !macdLineSeries || !macdSignalSeries || !macdHistSeries) return;

        const cleaned = cleanChartData(chartData);
        const values = calculateMACD(cleaned);

        const macdPoints = values.map(v => ({ time: v.time, value: v.macd }));
        const signalPoints = values.map(v => ({ time: v.time, value: v.signal }));
        
        // Map color-coded histogram values
        const histPoints = values.map(v => {
            let color = 'rgba(239, 68, 68, 0.4)'; // Red for negative histogram
            if (v.histogram >= 0) {
                color = 'rgba(34, 197, 94, 0.4)'; // Green for positive histogram
            }
            return {
                time: v.time,
                value: v.histogram,
                color: color
            };
        });

        macdLineSeries.setData(macdPoints);
        macdSignalSeries.setData(signalPoints);
        macdHistSeries.setData(histPoints);

        // Keep the visible range in sync with the main chart
        try {
            const mainRange = chart.timeScale().getVisibleRange();
            if (mainRange) {
                macdChart.timeScale().setVisibleRange(mainRange);
            }
        } catch (e) {
            console.warn("Failed to sync MACD visible range:", e);
        }
    }

    // --- Auto Fibonacci Retracement Manager ---
    function clearFibonacci() {
        if (fibPriceLines.length > 0 && activeSeries) {
            fibPriceLines.forEach(line => {
                try {
                    activeSeries.removePriceLine(line);
                } catch (e) {}
            });
        }
        fibPriceLines = [];
    }

    function updateFibonacciLevels() {
        clearFibonacci();
        if (!isFibActive || !activeSeries || chartData.length === 0) return;

        // Clean and prepare the chartData
        const cleaned = cleanChartData(chartData);
        if (cleaned.length === 0) return;

        // 100-bar lookback window (or less if not enough data)
        const lookback = Math.min(100, cleaned.length);
        const windowData = cleaned.slice(-lookback);

        // Find highest high and lowest low
        let maxVal = -Infinity;
        let minVal = Infinity;
        let maxIdx = -1;
        let minIdx = -1;

        for (let i = 0; i < windowData.length; i++) {
            const bar = windowData[i];
            if (bar.high > maxVal) {
                maxVal = bar.high;
                maxIdx = i;
            }
            if (bar.low < minVal) {
                minVal = bar.low;
                minIdx = i;
            }
        }

        const diff = maxVal - minVal;
        if (diff <= 0) return;

        // Determine trend: Uptrend if Low occurred before High, Downtrend if High occurred before Low
        const isUptrend = minIdx < maxIdx;

        // Define standard Fibonacci levels
        const fibRatios = [
            { pct: '0.0%', ratio: 0.0, color: 'rgba(156, 163, 175, 0.8)', thickness: 1 },
            { pct: '23.6%', ratio: 0.236, color: 'rgba(248, 113, 113, 0.8)', thickness: 1 },
            { pct: '38.2%', ratio: 0.382, color: 'rgba(251, 146, 60, 0.8)', thickness: 1 },
            { pct: '50.0%', ratio: 0.500, color: 'rgba(74, 222, 128, 0.8)', thickness: 1 },
            { pct: '61.8%', ratio: 0.618, color: 'rgba(250, 204, 21, 0.9)', thickness: 1.5 }, // Golden Ratio
            { pct: '78.6%', ratio: 0.786, color: 'rgba(34, 211, 238, 0.8)', thickness: 1 },
            { pct: '100.0%', ratio: 1.0, color: 'rgba(156, 163, 175, 0.8)', thickness: 1 }
        ];

        fibRatios.forEach(f => {
            let price;
            if (isUptrend) {
                // Uptrend: Retracing downwards from the high (0.0% is Max, 100.0% is Min)
                price = maxVal - f.ratio * diff;
            } else {
                // Downtrend: Retracing upwards from the low (0.0% is Min, 100.0% is Max)
                price = minVal + f.ratio * diff;
            }

            const labelTitle = `Fib ${f.pct} ($${formatPrice(price)})`;

            try {
                const line = activeSeries.createPriceLine({
                    price: price,
                    color: f.color,
                    lineWidth: f.thickness,
                    lineStyle: 2, // Dashed line
                    axisLabelVisible: true,
                    title: labelTitle
                });
                fibPriceLines.push(line);
            } catch (e) {
                console.error("Failed to draw Fibonacci line:", e);
            }
        });
    }

    // --- AI Trend Calculation & UI Update ---
    function calculateTrend(data) {
        if (!data || data.length < 10) {
            return { trend: 'Sideways', strength: 'Weak', volatility: 0.0 };
        }

        const prices = data.map(p => p.close);
        const n = prices.length;

        // Calculate linear regression slope
        let sumX = 0, sumY = 0, sumXY = 0, sumXX = 0;
        for (let i = 0; i < n; i++) {
            sumX += i;
            sumY += prices[i];
            sumXY += i * prices[i];
            sumXX += i * i;
        }
        const slope = (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX);
        const avgPrice = sumY / n;
        const percentSlopePerCandle = (slope / avgPrice) * 100;

        // Volatility (average deviation from average price as percentage)
        let diffSum = 0;
        prices.forEach(p => diffSum += Math.abs(p - avgPrice));
        const volatility = (diffSum / n) / avgPrice * 100;

        // Threshold adjusted for timeframe to keep analysis sensible
        let threshold = 0.005; // 1m default
        switch (currentInterval) {
            case '5s': threshold = 0.015; break;
            case '15s': threshold = 0.010; break;
            case '30s': threshold = 0.007; break;
            case '1m': threshold = 0.005; break;
            case '5m': threshold = 0.003; break;
            case '15m': threshold = 0.002; break;
            case '30m': threshold = 0.0015; break;
            default: threshold = 0.001; break; // 1h and above
        }

        let trend = 'Sideways';
        if (percentSlopePerCandle > threshold) {
            trend = 'Uptrend';
        } else if (percentSlopePerCandle < -threshold) {
            trend = 'Downtrend';
        }

        let strength = 'Moderate';
        const absSlope = Math.abs(percentSlopePerCandle);
        if (absSlope > threshold * 2.5) {
            strength = 'Strong';
        } else if (absSlope < threshold * 0.4) {
            strength = 'Weak';
        }

        return {
            trend,
            strength,
            volatility: parseFloat(volatility.toFixed(2)),
            percentSlope: percentSlopePerCandle
        };
    }

    function updateTrendUI(trendInfo, isRangeFit) {
        if (!dropdownTrendBadge || !trendStrengthVal || !trendVolatilityVal) return;

        // Reset classes
        dropdownTrendBadge.className = 'trend-badge-pill';
        
        let iconName = 'minus';
        if (trendInfo.trend === 'Uptrend') {
            dropdownTrendBadge.classList.add('uptrend');
            iconName = 'trending-up';
        } else if (trendInfo.trend === 'Downtrend') {
            dropdownTrendBadge.classList.add('downtrend');
            iconName = 'trending-down';
        } else {
            dropdownTrendBadge.classList.add('sideways');
            iconName = 'minus';
        }

        dropdownTrendBadge.innerHTML = `<i data-lucide="${iconName}" class="trend-badge-icon"></i><span>${trendInfo.trend}</span>`;
        trendStrengthVal.textContent = trendInfo.strength;
        
        trendStrengthVal.className = 'detail-val';
        if (trendInfo.strength === 'Strong') {
            trendStrengthVal.classList.add('trend-strong');
        } else if (trendInfo.strength === 'Weak') {
            trendStrengthVal.classList.add('trend-weak');
        } else {
            trendStrengthVal.classList.add('trend-moderate');
        }

        trendVolatilityVal.textContent = `${trendInfo.volatility}%`;

        if (typeof lucide !== 'undefined') {
            lucide.createIcons();
        }
    }

    function updateTrendPillStyle(trend) {
        if (!aiTrendPill) return;
        aiTrendPill.className = 'ai-trend-pill';
        
        let iconName = 'minus';
        if (trend === 'Uptrend') {
            aiTrendPill.classList.add('uptrend');
            iconName = 'trending-up';
        } else if (trend === 'Downtrend') {
            aiTrendPill.classList.add('downtrend');
            iconName = 'trending-down';
        } else {
            aiTrendPill.classList.add('sideways');
            iconName = 'minus';
        }

        const pillIconEl = aiTrendPill.querySelector('.trend-pill-icon');
        if (pillIconEl) {
            pillIconEl.outerHTML = `<i data-lucide="${iconName}" class="trend-pill-icon"></i>`;
        }
        
        if (typeof lucide !== 'undefined') {
            lucide.createIcons();
        }
    }

    // --- AI Support & Resistance Levels ---
    function updateAiLevels(rangeStart = null, rangeEnd = null) {
        if (!activeSeries || !chart) return;

        const isRangeFit = (rangeStart !== null && rangeEnd !== null);
        
        // Calculate Trend Analysis
        let trendData = chartData;
        if (isRangeFit) {
            trendData = chartData.filter(p => p.time >= rangeStart && p.time <= rangeEnd);
        }
        const trendInfo = calculateTrend(trendData);
        updateTrendUI(trendInfo, isRangeFit);

        if (isAiLevelsActive || isRangeFit) {
            if (aiTrendPill) {
                aiTrendPill.classList.remove('hidden');
                let pillText = `AI: ${trendInfo.trend}`;
                if (isRangeFit) {
                    pillText = `Range: ${trendInfo.trend}`;
                }
                if (aiTrendPillText) aiTrendPillText.textContent = pillText;
                updateTrendPillStyle(trendInfo.trend);
            }
        } else {
            if (aiTrendPill) aiTrendPill.classList.add('hidden');
        }

        // Clear existing AI lines
        aiPriceLines.forEach(line => {
            try {
                activeSeries.removePriceLine(line);
            } catch (e) {}
        });
        aiPriceLines = [];

        if (!isAiLevelsActive && !isRangeFit) return;

        let filteredData = chartData;
        if (isRangeFit) {
            filteredData = chartData.filter(p => p.time >= rangeStart && p.time <= rangeEnd);
        }

        if (filteredData.length < 15) {
            if (isRangeFit) {
                showChartToast("Selected period has too few candles for AI Analysis.", false);
            }
            return;
        }

        const prices = filteredData.map(p => p.close);
        const currentPrice = chartData[chartData.length - 1]?.close || prices[prices.length - 1];

        // Find local maxima (peaks) and minima (troughs)
        const windowSize = filteredData.length > 50 ? 8 : 4;
        const rawLevels = [];

        for (let i = windowSize; i < filteredData.length - windowSize; i++) {
            const currentItem = filteredData[i];

            // Peak check
            let isPeak = true;
            for (let j = i - windowSize; j <= i + windowSize; j++) {
                if (filteredData[j].high > currentItem.high) {
                    isPeak = false;
                    break;
                }
            }
            if (isPeak) {
                rawLevels.push({ price: currentItem.high, type: 'resistance' });
            }

            // Trough check
            let isTrough = true;
            for (let j = i - windowSize; j <= i + windowSize; j++) {
                if (filteredData[j].low < currentItem.low) {
                    isTrough = false;
                    break;
                }
            }
            if (isTrough) {
                rawLevels.push({ price: currentItem.low, type: 'support' });
            }
        }

        // Cluster raw levels that are close to each other
        const maxPrice = Math.max(...filteredData.map(p => p.high));
        const minPrice = Math.min(...filteredData.map(p => p.low));
        const tolerance = (maxPrice - minPrice) * 0.02; // 2% tolerance for clustering

        const clusters = [];
        rawLevels.forEach(level => {
            let foundCluster = false;
            for (let c of clusters) {
                if (Math.abs(c.price - level.price) <= tolerance) {
                    c.prices.push(level.price);
                    c.price = c.prices.reduce((sum, p) => sum + p, 0) / c.prices.length;
                    c.count++;
                    if (level.type === 'resistance') c.resistanceCount++;
                    else c.supportCount++;
                    foundCluster = true;
                    break;
                }
            }
            if (!foundCluster) {
                clusters.push({
                    price: level.price,
                    prices: [level.price],
                    count: 1,
                    resistanceCount: level.type === 'resistance' ? 1 : 0,
                    supportCount: level.type === 'support' ? 1 : 0
                });
            }
        });

        // Separate support and resistance based on current price
        const supports = clusters
            .filter(c => c.price < currentPrice)
            .sort((a, b) => b.count - a.count)
            .slice(0, 2);

        const resistances = clusters
            .filter(c => c.price > currentPrice)
            .sort((a, b) => b.count - a.count)
            .slice(0, 2);

        const prefix = isRangeFit ? "Range" : "AI";
        const supportColor = isRangeFit ? '#a855f7' : '#10b981';
        const resistanceColor = isRangeFit ? '#c084fc' : '#ef4444';

        // Draw supports
        supports.forEach((s, idx) => {
            const line = activeSeries.createPriceLine({
                price: s.price,
                color: supportColor,
                lineWidth: 1.5,
                lineStyle: isRangeFit ? 1 : 2,
                axisLabelVisible: true,
                title: `${prefix} Support S${idx + 1} (${s.count}x)`
            });
            aiPriceLines.push(line);
        });

        // Draw resistances
        resistances.forEach((r, idx) => {
            const line = activeSeries.createPriceLine({
                price: r.price,
                color: resistanceColor,
                lineWidth: 1.5,
                lineStyle: isRangeFit ? 1 : 2,
                axisLabelVisible: true,
                title: `${prefix} Resistance R${idx + 1} (${r.count}x)`
            });
            aiPriceLines.push(line);
        });
    }

    // --- Interactive S&R Placement Logic ---
    function addManualPriceLine(price) {
        if (!activeSeries) return;

        let touchCount = 0;
        const currentBtcPrice = chartData[chartData.length - 1]?.close || price;
        const tolerance = price * 0.0015; // 0.15% touch tolerance

        chartData.forEach(p => {
            if (p.low <= price + tolerance && p.high >= price - tolerance) {
                touchCount++;
            }
        });

        const isSupport = price < currentBtcPrice;
        const color = isSupport ? '#10b981' : '#ef4444';
        const typeStr = isSupport ? "Support" : "Resistance";

        const line = activeSeries.createPriceLine({
            price: price,
            color: color,
            lineWidth: 1.5,
            lineStyle: 0, // Solid line
            axisLabelVisible: true,
            title: `Draw ${typeStr} (${touchCount}x)`
        });

        manualPriceLines.push(line);
        showChartToast(`Placed manual level at $${formatPrice(price)} (Tested ${touchCount}x)`);
    }

    function handleChartClick(param) {
        if (activeAnalysisMode === 'range') {
            const time = param.time;
            if (!rangeStartTimestamp) {
                rangeStartTimestamp = time;
                createVerticalMarker(time);
                showChartToast("Start point set. Now click the end candle.", true);
            } else if (!rangeEndTimestamp) {
                rangeEndTimestamp = time;
                removeVerticalMarker();

                const start = Math.min(rangeStartTimestamp, rangeEndTimestamp);
                const end = Math.max(rangeStartTimestamp, rangeEndTimestamp);

                createRangeOverlay(start, end);
                updateAiLevels(start, end);

                showChartToast(`AI range analysis complete for selected period.`);
                
                activeAnalysisMode = null;
                const optRangeSr = document.getElementById('opt-range-sr');
                if (optRangeSr) optRangeSr.classList.remove('action-active');
            }
        } else if (activeAnalysisMode === 'draw') {
            const price = activeSeries.coordinateToPrice(param.point.y);
            if (price) {
                addManualPriceLine(price);
                activeAnalysisMode = null;
                const optDrawSr = document.getElementById('opt-draw-sr');
                if (optDrawSr) optDrawSr.classList.remove('action-active');
            }
        }
    }

    function createVerticalMarker(time) {
        removeVerticalMarker();
        const wrapper = document.querySelector('.chart-wrapper');
        if (!wrapper) return;

        const marker = document.createElement('div');
        marker.className = 'vertical-marker-line';
        wrapper.appendChild(marker);
        updateChartOverlays();
    }

    function removeVerticalMarker() {
        const marker = document.querySelector('.vertical-marker-line');
        if (marker) marker.remove();
    }

    function createRangeOverlay(start, end) {
        removeRangeOverlay();
        const wrapper = document.querySelector('.chart-wrapper');
        if (!wrapper) return;

        const overlay = document.createElement('div');
        overlay.className = 'range-selection-overlay';
        wrapper.appendChild(overlay);
        updateChartOverlays();
    }

    function removeRangeOverlay() {
        const overlay = document.querySelector('.range-selection-overlay');
        if (overlay) overlay.remove();
        rangeStartTimestamp = null;
        rangeEndTimestamp = null;
    }

    function updateChartOverlays() {
        if (!chart) return;
        
        const overlayEl = document.querySelector('.range-selection-overlay');
        if (overlayEl && rangeStartTimestamp && rangeEndTimestamp) {
            const x1 = chart.timeScale().timeToCoordinate(rangeStartTimestamp);
            const x2 = chart.timeScale().timeToCoordinate(rangeEndTimestamp);
            if (x1 !== null && x2 !== null) {
                overlayEl.style.display = 'block';
                overlayEl.style.left = `${Math.min(x1, x2)}px`;
                overlayEl.style.width = `${Math.abs(x2 - x1)}px`;
            } else {
                overlayEl.style.display = 'none';
            }
        }
        
        const markerEl = document.querySelector('.vertical-marker-line');
        if (markerEl && rangeStartTimestamp && !rangeEndTimestamp) {
            const x = chart.timeScale().timeToCoordinate(rangeStartTimestamp);
            if (x !== null) {
                markerEl.style.display = 'block';
                markerEl.style.left = `${x}px`;
            } else {
                markerEl.style.display = 'none';
            }
        }
    }

    let toastTimeout = null;
    function showChartToast(message, isPersistent = false) {
        const container = document.getElementById('chart-toast-container');
        if (!container) return;

        container.innerHTML = '';
        const toast = document.createElement('div');
        toast.className = 'chart-toast-alert';
        toast.innerHTML = `<i data-lucide="info" style="width: 14px; height: 14px;"></i><span>${message}</span>`;
        container.appendChild(toast);

        if (typeof lucide !== 'undefined') {
            lucide.createIcons();
        }

        if (toastTimeout) clearTimeout(toastTimeout);
        
        if (!isPersistent) {
            toastTimeout = setTimeout(() => {
                toast.style.opacity = '0';
                toast.style.transition = 'opacity 0.4s ease';
                setTimeout(() => toast.remove(), 400);
            }, 4000);
        }
    }

    function dismissChartToast() {
        const container = document.getElementById('chart-toast-container');
        if (container) container.innerHTML = '';
        if (toastTimeout) clearTimeout(toastTimeout);
    }

    function clearSrLevels() {
        aiPriceLines.forEach(line => {
            try {
                if (activeSeries) activeSeries.removePriceLine(line);
            } catch (e) {}
        });
        aiPriceLines = [];

        manualPriceLines.forEach(line => {
            try {
                if (activeSeries) activeSeries.removePriceLine(line);
            } catch (e) {}
        });
        manualPriceLines = [];

        removeVerticalMarker();
        removeRangeOverlay();

        activeAnalysisMode = null;
        rangeStartTimestamp = null;
        rangeEndTimestamp = null;

        const optRangeSr = document.getElementById('opt-range-sr');
        const optDrawSr = document.getElementById('opt-draw-sr');
        if (optRangeSr) optRangeSr.classList.remove('action-active');
        if (optDrawSr) optDrawSr.classList.remove('action-active');

        // Hide AI Trend Pill and reset dropdown trend UI to default
        if (aiTrendPill) aiTrendPill.classList.add('hidden');
        const trendInfo = calculateTrend(chartData);
        updateTrendUI(trendInfo, false);

        dismissChartToast();
    }

    function clearAllLevels() {
        clearSrLevels();

        // Uncheck all MA checkboxes and remove their active line series from the chart
        const maCheckboxes = document.querySelectorAll('.ma-chk');
        maCheckboxes.forEach(chk => {
            chk.checked = false;
        });
        Object.keys(activeMaSeries).forEach(maKey => {
            if (activeMaSeries[maKey]) {
                try {
                    chart.removeSeries(activeMaSeries[maKey]);
                } catch (e) {}
            }
            delete activeMaSeries[maKey];
        });

        // Reset StochRSI checkbox and disable StochRSI sub-chart
        const chkStochRsi = document.getElementById('chk-stoch-rsi');
        if (chkStochRsi) {
            chkStochRsi.checked = false;
        }
        toggleStochRsi(false);

        // Reset MACD checkbox and disable MACD sub-chart
        const chkMacd = document.getElementById('chk-macd');
        if (chkMacd) {
            chkMacd.checked = false;
        }
        toggleMacd(false);

        // Reset Fibonacci checkbox and clear Fibonacci lines
        const chkAutoFib = document.getElementById('chk-auto-fib');
        if (chkAutoFib) {
            chkAutoFib.checked = false;
        }
        isFibActive = false;
        clearFibonacci();
    }

    // --- Session Timer ---
    function startSessionTimer() {
        connectTime = new Date();
        clearInterval(timerInterval);
        
        timerInterval = setInterval(() => {
            const elapsedMs = new Date() - connectTime;
            const secs = Math.floor(elapsedMs / 1000) % 60;
            const mins = Math.floor(elapsedMs / 60000) % 60;
            const hours = Math.floor(elapsedMs / 3600000);
            
            sessionTimerEl.textContent = 
                `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
        }, 1000);
    }

    function stopSessionTimer() {
        clearInterval(timerInterval);
        sessionTimerEl.textContent = "00:00:00";
    }

    // --- Format Helpers ---
    function formatPrice(val, prec = getPricePrecision()) {
        const num = parseFloat(val);
        if (!Number.isFinite(num)) return '--';
        const d = Math.max(0, Math.min(8, prec));
        return num.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
    }

    function formatBTCVolume(val) {
        const num = parseFloat(val);
        if (!Number.isFinite(num)) return '--';
        if (num >= 1e12) return (num / 1e12).toFixed(2) + ' T';
        if (num >= 1e9)  return (num / 1e9).toFixed(2) + ' B';
        if (num >= 1e6)  return (num / 1e6).toFixed(2) + ' M';
        if (num >= 1e3)  return (num / 1e3).toFixed(2) + ' K';
        return num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }

    function formatUSDTVolume(val) {
        const num = parseFloat(val);
        if (!Number.isFinite(num)) return '--';
        if (num >= 1e9) {
            return (num / 1e9).toFixed(2) + ' B';
        }
        if (num >= 1e6) {
            return (num / 1e6).toFixed(2) + ' M';
        }
        return num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }

    function formatTradeSize(val) {
        const num = parseFloat(val);
        if (!Number.isFinite(num)) return '--';
        if (num >= 1e6) return (num / 1e6).toFixed(2) + 'M';
        if (num >= 1e3) return (num / 1e3).toFixed(2) + 'K';
        if (num >= 1)   return num.toFixed(2);
        return num.toFixed(4);
    }

    function formatNumber(val, decimals = getPricePrecision()) {
        const num = parseFloat(val);
        if (!Number.isFinite(num)) return '--';
        const d = Math.max(0, Math.min(8, decimals));
        return num.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
    }

    // --- Live Trades List UI Update ---
    function addTradeToFeed(price, size, isBuyerMaker, timeMs) {
        // Clear placeholder on first trade
        const placeholder = tradesListEl.querySelector('.trades-placeholder');
        if (placeholder) {
            tradesListEl.innerHTML = '';
        }

        const date = new Date(timeMs);
        const timeStr = date.toTimeString().split(' ')[0]; // HH:MM:SS
        
        // Seller maker means buy order, buyer maker means sell order on Binance WebSocket
        const sideClass = isBuyerMaker ? 'sell' : 'buy';
        
        const row = document.createElement('div');
        row.className = 'trade-row';
        row.innerHTML = `
            <span class="trade-time">${timeStr}</span>
            <span class="trade-price ${sideClass}">${formatPrice(price)}</span>
            <span class="trade-size">${formatTradeSize(size)}</span>
        `;
        
        tradesListEl.insertBefore(row, tradesListEl.firstChild);
        
        // Keep list size limited
        if (tradesListEl.children.length > maxTradesLog) {
            tradesListEl.removeChild(tradesListEl.lastChild);
        }
    }

    // --- Price Flash Effects ---
    let flashTimeout = null;
    function triggerPriceFlash(direction) {
        // Clear active timeouts
        if (flashTimeout) {
            clearTimeout(flashTimeout);
            priceCardEl.classList.remove('flash-green', 'flash-red');
        }

        if (direction === 'up') {
            priceCardEl.classList.add('flash-green');
        } else if (direction === 'down') {
            priceCardEl.classList.add('flash-red');
        }

        flashTimeout = setTimeout(() => {
            priceCardEl.classList.remove('flash-green', 'flash-red');
        }, 300);
    }

    // --- WebSocket Connection ---
    function connectBinanceWS() {
        if (isSimulated) return;

        if (wsReconnectTimeoutId) {
            clearTimeout(wsReconnectTimeoutId);
            wsReconnectTimeoutId = null;
        }
        if (ws) {
            ws.onopen = null;
            ws.onmessage = null;
            ws.onerror = null;
            ws.onclose = null;
            try { ws.close(); } catch (e) {}
            ws = null;
        }

        const targetSymbol = activeCoin.symbol;
        const lowerSym = targetSymbol.toLowerCase();

        connectionAttempts++;
        statusBadgeEl.className = 'status-badge disconnected';
        statusTextEl.textContent = 'Connecting...';
        
        btnToggleLive.className = 'btn-toggle-live';
        btnToggleText.textContent = 'Connecting...';
        
        if (connectTimeoutId) clearTimeout(connectTimeoutId);
        
        // Timeout fallback to simulation mode after 10 seconds
        connectTimeoutId = setTimeout(() => {
            if (!hasConnectedOnce && !isSimulated && activeCoin.symbol === targetSymbol) {
                console.warn("Connection attempts timed out. Switching to simulation mode.");
                if (ws) {
                    ws.onclose = null; // Prevent triggering reconnect
                    ws.close();
                }
                startSimulationMode();
            }
        }, 10000);

        // Connect to Binance Spot WebSocket stream combining ticker and trade streams
        const streamsUrl = `${getWsBase()}/stream?streams=${lowerSym}@ticker/${lowerSym}@trade`;
        const currentWs = new WebSocket(streamsUrl);
        ws = currentWs;

        currentWs.onopen = () => {
            if (ws !== currentWs || activeCoin.symbol !== targetSymbol) return;
            hasConnectedOnce = true;
            connectionAttempts = 0;
            if (connectTimeoutId) clearTimeout(connectTimeoutId);
            
            statusBadgeEl.className = 'status-badge connected';
            statusTextEl.textContent = 'Connected';
            
            btnToggleLive.className = 'btn-toggle-live active-live';
            btnToggleText.textContent = 'Live Stream';
            
            startSessionTimer();
        };

        currentWs.onmessage = (event) => {
            if (ws !== currentWs || activeCoin.symbol !== targetSymbol) return;
            try {
                const response = JSON.parse(event.data);
                handleIncomingMessage(response);
            } catch (err) {
                console.error("Error parsing message: ", err);
            }
        };

        currentWs.onerror = (err) => {
            if (ws !== currentWs) return;
            console.error("WebSocket Error: ", err);
        };

        currentWs.onclose = () => {
            if (ws !== currentWs) return;
            if (connectTimeoutId) clearTimeout(connectTimeoutId);
            
            if (isSimulated || activeCoin.symbol !== targetSymbol) return;

            statusBadgeEl.className = 'status-badge disconnected';
            statusTextEl.textContent = 'Disconnected';
            stopSessionTimer();
            latencyValEl.textContent = 'Latency: -- ms';
            
            btnToggleLive.className = 'btn-toggle-live';
            btnToggleText.textContent = 'Switch to Live';
            
            if (!hasConnectedOnce) {
                if (connectionAttempts >= 2) {
                    console.log("WebSocket failed to connect after multiple attempts. Starting simulation mode.");
                    startSimulationMode();
                } else {
                    console.log("WebSocket connection failed. Retrying in 2 seconds...");
                    wsReconnectTimeoutId = setTimeout(connectBinanceWS, 2000);
                }
            } else {
                console.log("WebSocket connection lost. Reconnecting in 3 seconds...");
                wsReconnectTimeoutId = setTimeout(connectBinanceWS, 3000);
            }
        };
    }

    // --- Message Parser & UI Updater ---
    function handleIncomingMessage(response) {
        const stream = response.stream;
        const data = response.data;
        const eventTime = data.E || data.T;

        // Track latency (local clock vs Binance server event time)
        const localTime = Date.now();
        const latency = localTime - eventTime;
        if (latency >= 0 && !isSimulated) {
            latencyValEl.textContent = `Latency: ${latency} ms`;
        }

        const lowerSym = activeCoin.symbol.toLowerCase();

        if (stream === `${lowerSym}@ticker`) {
            // Update main price display
            const currentPrice = parseFloat(data.c);
            const changePercent = parseFloat(data.P);
            const changePrice = parseFloat(data.p);
            
            const formatted = formatPrice(data.c);
            btcPriceEl.textContent = formatted;
            updatePriceDisplayFont(formatted);

            // Keep dropdown mini-ticker cache fresh for active coin
            coinTickerCache[activeCoin.symbol] = {
                price: currentPrice,
                changePct: changePercent
            };
            
            // Up/Down Visual cues
            if (lastPrice !== null) {
                if (currentPrice > lastPrice) {
                    triggerPriceFlash('up');
                } else if (currentPrice < lastPrice) {
                    triggerPriceFlash('down');
                }
            }
            lastPrice = currentPrice;

            // Update change rates
            btcChangeValEl.textContent = (changePercent >= 0 ? '+' : '') + changePercent.toFixed(2) + '%';
            btcChangeValEl.className = `stat-val ${changePercent >= 0 ? 'positive' : 'negative'}`;
            
            btcChangeUsdEl.textContent = (changePrice >= 0 ? '+' : '') + formatNumber(changePrice, getPricePrecision());
            btcChangeUsdEl.className = `stat-val ${changePrice >= 0 ? 'positive' : 'negative'}`;

            // Update 24h market stats
            btcHighEl.textContent = '$' + formatPrice(data.h);
            btcLowEl.textContent = '$' + formatPrice(data.l);
            btcVolumeEl.textContent = formatBTCVolume(data.v);
            btcQVolumeEl.textContent = '$' + formatUSDTVolume(data.q);
            
        } else if (stream === `${lowerSym}@trade`) {
            const price = parseFloat(data.p);
            const quantity = data.q;
            const isBuyerMaker = data.m;
            const time = data.T; // Trade time

            // Add trade entry to list
            addTradeToFeed(price, quantity, isBuyerMaker, time);

            // Add point to chart (TradingView time requires epoch timestamp in seconds)
            if (activeSeries && !isChartDataLoading) {
                const timeSecs = Math.floor(time / 1000);
                
                // Get interval duration in seconds
                let intervalDuration = 60; // 1m default
                switch (currentInterval) {
                    case '5s': intervalDuration = 5; break;
                    case '15s': intervalDuration = 15; break;
                    case '30s': intervalDuration = 30; break;
                    case '1m': intervalDuration = 60; break;
                    case '5m': intervalDuration = 300; break;
                    case '15m': intervalDuration = 900; break;
                    case '30m': intervalDuration = 1800; break;
                    case '1h': intervalDuration = 3600; break;
                    case '6h': intervalDuration = 21600; break;
                    case '12h': intervalDuration = 43200; break;
                    case '1d': intervalDuration = 86400; break;
                    case '3d': intervalDuration = 259200; break;
                    case '1mo': intervalDuration = 2592000; break; // 30 days
                    case '3mo': intervalDuration = 7776000; break;
                    case '6mo': intervalDuration = 15552000; break;
                    case '1y': intervalDuration = 31104000; break;
                    case '3y': intervalDuration = 93312000; break;
                    case '5y': intervalDuration = 155520000; break;
                    case 'all': intervalDuration = 86400; break;
                }
                
                // Group the timestamp to the start of the current interval
                const intervalBucket = Math.floor(timeSecs / intervalDuration) * intervalDuration;
                
                const lastPoint = chartData[chartData.length - 1];
                if (lastPoint && intervalBucket < lastPoint.time) {
                    return; // Ignore older trade data points
                }

                if (lastPoint && lastPoint.time === intervalBucket) {
                    // Update last point if price changed in same interval bucket
                    lastPoint.close = price;
                    if (price > lastPoint.high) lastPoint.high = price;
                    if (price < lastPoint.low) lastPoint.low = price;
                    
                    if (currentChartType === 'area' || currentChartType === 'aesthetic') {
                        activeSeries.update({ time: lastPoint.time, value: lastPoint.close });
                    } else {
                        activeSeries.update(lastPoint);
                    }
                    
                    // Update active Moving Averages and StochRSI in real-time as price ticks
                    updateActiveMAs();
                    updateStochRsiData();
                    updateMacdData();
                    updateFibonacciLevels();
                } else {
                    const newPoint = {
                        time: intervalBucket,
                        open: price,
                        high: price,
                        low: price,
                        close: price
                    };
                    chartData.push(newPoint);
                    
                    const isShortTerm = ['5s', '15s', '30s', '1m', '5m', '15m', '30m'].includes(currentInterval);
                    const limit = isShortTerm ? maxChartPoints : 2000;
                    if (chartData.length > limit) {
                        chartData.shift();
                    }
                    
                    if (currentChartType === 'area' || currentChartType === 'aesthetic') {
                        activeSeries.update({ time: newPoint.time, value: newPoint.close });
                    } else {
                        activeSeries.update(newPoint);
                    }

                    // Recalculate trend, S&R, Moving Averages, and StochRSI when a new candle segment is added
                    updateActiveMAs();
                    updateStochRsiData();
                    updateMacdData();
                    updateFibonacciLevels();
                    updateAiLevels();
                }
            }
        }
    }

    // --- Mode Switching Engines ---
    function switchToLiveMode() {
        if (!isSimulated) return;
        console.log("Switching from simulation mode to live Binance API...");
        
        // 1. Stop simulation loop
        isSimulated = false;
        simulationIntervals.forEach(clearInterval);
        simulationIntervals.forEach(clearTimeout);
        simulationIntervals = [];
        
        // 2. Clear chart and UI stats
        if (activeSeries) {
            activeSeries.setData([]);
        }
        chartData.length = 0;
        lastPrice = null;
        btcPriceEl.textContent = '--.---,--';
        tradesListEl.innerHTML = '<div class="trades-placeholder">Waiting for stream data...</div>';
        
        // Reset timer
        stopSessionTimer();
        
        // 3. Reset connection parameters and connect
        hasConnectedOnce = false;
        connectionAttempts = 0;
        fetchBinanceKlines();
        connectBinanceWS();
    }

    function switchToSimulationMode() {
        if (isSimulated) return;
        console.log("Switching to simulation mode...");
        
        // 1. Close active WebSocket connection
        if (ws) {
            ws.onclose = null; // Prevent triggering reconnect loop
            ws.close();
        }
        if (connectTimeoutId) clearTimeout(connectTimeoutId);
        if (wsReconnectTimeoutId) {
            clearTimeout(wsReconnectTimeoutId);
            wsReconnectTimeoutId = null;
        }
        
        // 2. Clear chart and UI stats
        if (activeSeries) {
            activeSeries.setData([]);
        }
        chartData.length = 0;
        lastPrice = null;
        btcPriceEl.textContent = '--.---,--';
        tradesListEl.innerHTML = '<div class="trades-placeholder">Waiting for stream data...</div>';
        
        // Reset timer
        stopSessionTimer();
        
        // 3. Start simulation
        startSimulationMode();
    }

    // --- Timeframe Data Management (Historical & Simulation) ---
    function aggregateKlines(points, groupSize) {
        const aggregated = [];
        for (let i = 0; i < points.length; i += groupSize) {
            const chunk = points.slice(i, i + groupSize);
            if (chunk.length > 0) {
                const highVal = Math.max(...chunk.map(c => c.high));
                const lowVal = Math.min(...chunk.map(c => c.low));
                aggregated.push({
                    time: chunk[0].time,
                    open: chunk[0].open,
                    high: highVal,
                    low: lowVal,
                    close: chunk[chunk.length - 1].close
                });
            }
        }
        return aggregated;
    }

    function expandSubminuteKlines(points, ratio) {
        const expanded = [];
        const prec = getPricePrecision();
        const minMove = getMinMove();
        for (let i = 0; i < points.length - 1; i++) {
            const current = points[i];
            const next = points[i + 1];
            const stepTime = (next.time - current.time) / ratio;
            
            const startPrice = current.close;
            const endPrice = next.close;
            const priceDiff = endPrice - startPrice;
            const maxWick = Math.max(minMove, Math.abs(startPrice) * 0.00015);
            
            let lastClose = startPrice;
            for (let j = 0; j < ratio; j++) {
                const targetClose = startPrice + ((j + 1) * priceDiff) / ratio;
                const jitter = (Math.random() - 0.5) * (priceDiff / ratio) * 0.5;
                const stepClose = parseFloat((targetClose + jitter).toFixed(prec));
                const stepOpen = lastClose;
                
                const wickDev = Math.random() * maxWick;
                const stepHigh = parseFloat((Math.max(stepOpen, stepClose) + wickDev).toFixed(prec));
                const stepLow = parseFloat((Math.min(stepOpen, stepClose) - wickDev).toFixed(prec));
                
                const t = Math.floor(current.time + j * stepTime);
                expanded.push({
                    time: t,
                    open: stepOpen,
                    high: stepHigh,
                    low: stepLow,
                    close: stepClose
                });
                lastClose = stepClose;
            }
        }
        return expanded.slice(-150);
    }
    
    function fetchAllTimeHistory() {
        isChartDataLoading = true;
        const fetchSeq = ++activeFetchSeq;
        const fetchInterval = currentInterval;
        const fetchSymbol = activeCoin.symbol;

        if (fetchSymbol === 'BTCUSDT') {
            fetch('btc-history.json')
                .then(res => {
                    if (!res.ok) throw new Error("HTTP error " + res.status);
                    return res.json();
                })
                .then(data => {
                    if (fetchSeq !== activeFetchSeq || currentInterval !== fetchInterval || activeCoin.symbol !== fetchSymbol) return;
                    chartData.length = 0;
                    data.forEach(p => chartData.push(p));
                    renderChartData(true);
                })
                .catch(err => {
                    console.error("Failed to load local all-time history:", err);
                    if (fetchSeq === activeFetchSeq) {
                        isChartDataLoading = false;
                    }
                });
            return;
        }

        // For non-BTC coins, fetch weekly history from Binance REST API
        const url = `${getRestBase()}/api/v3/klines?symbol=${fetchSymbol}&interval=1w&limit=1000`;
        fetch(url)
            .then(res => {
                if (!res.ok) throw new Error("HTTP error " + res.status);
                return res.json();
            })
            .then(data => {
                if (fetchSeq !== activeFetchSeq || currentInterval !== fetchInterval || activeCoin.symbol !== fetchSymbol) return;
                chartData.length = 0;
                data.forEach(k => {
                    chartData.push({
                        time: Math.floor(k[0] / 1000),
                        open: parseFloat(k[1]),
                        high: parseFloat(k[2]),
                        low: parseFloat(k[3]),
                        close: parseFloat(k[4])
                    });
                });
                renderChartData(true);
            })
            .catch(err => {
                console.error("Failed to fetch all-time history for " + fetchSymbol + ":", err);
                if (fetchSeq === activeFetchSeq) {
                    isChartDataLoading = false;
                }
            });
    }

    function fetchBinanceKlines() {
        if (isSimulated) return;
        
        clearSrLevels();
        
        if (currentInterval === 'all') {
            fetchAllTimeHistory();
            return;
        }
        isChartDataLoading = true;
        const fetchSeq = ++activeFetchSeq;
        const fetchInterval = currentInterval;
        const fetchSymbol = activeCoin.symbol;
        
        let binanceInterval = '1m';
        let groupSize = 1;
        let subminuteRatio = 0;
        
        switch (currentInterval) {
            case '5s': binanceInterval = '1m'; subminuteRatio = 12; break;
            case '15s': binanceInterval = '1m'; subminuteRatio = 4; break;
            case '30s': binanceInterval = '1m'; subminuteRatio = 2; break;
            case '1m': binanceInterval = '1m'; break;
            case '5m': binanceInterval = '5m'; break;
            case '15m': binanceInterval = '15m'; break;
            case '30m': binanceInterval = '30m'; break;
            case '1h': binanceInterval = '1h'; break;
            case '6h': binanceInterval = '6h'; break;
            case '12h': binanceInterval = '12h'; break;
            case '1d': binanceInterval = '1d'; break;
            case '3d': binanceInterval = '3d'; break;
            case '1mo': binanceInterval = '1M'; break;
            case '3mo': binanceInterval = '1M'; groupSize = 3; break;
            case '6mo': binanceInterval = '1M'; groupSize = 6; break;
            case '1y': binanceInterval = '1M'; groupSize = 12; break;
            case '3y': binanceInterval = '1M'; groupSize = 36; break;
            case '5y': binanceInterval = '1M'; groupSize = 60; break;
        }
        
        const url = `${getRestBase()}/api/v3/klines?symbol=${fetchSymbol}&interval=${binanceInterval}&limit=500`;
        
        fetch(url)
            .then(res => {
                if (!res.ok) throw new Error("HTTP error " + res.status);
                return res.json();
            })
            .then(data => {
                if (fetchSeq !== activeFetchSeq || currentInterval !== fetchInterval || activeCoin.symbol !== fetchSymbol) return;
                
                let points = data.map(k => ({
                    time: Math.floor(k[0] / 1000),
                    open: parseFloat(k[1]),
                    high: parseFloat(k[2]),
                    low: parseFloat(k[3]),
                    close: parseFloat(k[4])
                }));
                
                if (subminuteRatio > 0) {
                    points = expandSubminuteKlines(points, subminuteRatio);
                } else if (groupSize > 1) {
                    points = aggregateKlines(points, groupSize);
                }
                
                chartData.length = 0;
                points.forEach(p => chartData.push(p));
                renderChartData(true);
            })
            .catch(err => {
                console.error("Failed to fetch historical klines:", err);
                if (fetchSeq === activeFetchSeq) {
                    isChartDataLoading = false;
                }
            });
    }

    function generateSimulatedHistory() {
        clearSrLevels();
        chartData.length = 0;
        const simSymbol = activeCoin.symbol;
        const fetchSeq = ++activeFetchSeq;
        
        if (currentInterval === 'all' && simSymbol === 'BTCUSDT') {
            isChartDataLoading = true;
            fetch('btc-history.json')
                .then(res => {
                    if (!res.ok) throw new Error("HTTP error " + res.status);
                    return res.json();
                })
                .then(data => {
                    if (fetchSeq !== activeFetchSeq || activeCoin.symbol !== simSymbol) return;
                    chartData.length = 0;
                    data.forEach(p => chartData.push(p));
                    renderChartData(true);
                })
                .catch(err => {
                    console.error("Failed to load simulated all-time history:", err);
                    if (fetchSeq === activeFetchSeq) isChartDataLoading = false;
                });
            return;
        }
        
        let intervalDuration = 60;
        switch (currentInterval) {
            case '5s': intervalDuration = 5; break;
            case '15s': intervalDuration = 15; break;
            case '30s': intervalDuration = 30; break;
            case '1m': intervalDuration = 60; break;
            case '5m': intervalDuration = 300; break;
            case '15m': intervalDuration = 900; break;
            case '30m': intervalDuration = 1800; break;
            case '1h': intervalDuration = 3600; break;
            case '6h': intervalDuration = 21600; break;
            case '12h': intervalDuration = 43200; break;
            case '1d': intervalDuration = 86400; break;
            case '3d': intervalDuration = 259200; break;
            case '1mo': intervalDuration = 2592000; break;
            case '3mo': intervalDuration = 7776000; break;
            case '6mo': intervalDuration = 15552000; break;
            case '1y': intervalDuration = 31104000; break;
            case '3y': intervalDuration = 93312000; break;
            case '5y': intervalDuration = 155520000; break;
            case 'all': intervalDuration = 604800; break;
        }
        
        const now = Math.floor(Date.now() / 1000);
        const prec = getPricePrecision();
        const minMove = getMinMove();
        let currentPrice = activeCoin.simPrice;
        const stepVolatility = Math.max(minMove * 2, currentPrice * 0.0012);
        const wickScale = Math.max(minMove, currentPrice * 0.0004);
        const tempPoints = [];
        
        for (let i = 120; i >= 0; i--) {
            const time = now - (i * intervalDuration);
            const stepOpen = currentPrice;
            const isUp = Math.random() > 0.49;
            const delta = (Math.random() * stepVolatility) * (isUp ? 1 : -1);
            const stepClose = Math.max(minMove, parseFloat((currentPrice + delta).toFixed(prec)));
            const stepHigh = parseFloat((Math.max(stepOpen, stepClose) + Math.random() * wickScale).toFixed(prec));
            const stepLow = Math.max(minMove, parseFloat((Math.min(stepOpen, stepClose) - Math.random() * wickScale).toFixed(prec)));
            currentPrice = stepClose;
            
            tempPoints.push({
                time: time,
                open: stepOpen,
                high: stepHigh,
                low: stepLow,
                close: stepClose
            });
        }
        
        tempPoints.forEach(p => chartData.push(p));
        renderChartData(true);
    }

    // --- Client-Side Simulation Mode Engine ---
    function startSimulationMode() {
        // Ensure no leftover simulation timers run simultaneously
        simulationIntervals.forEach(clearInterval);
        simulationIntervals.forEach(clearTimeout);
        simulationIntervals = [];

        isSimulated = true;
        
        if (connectTimeoutId) clearTimeout(connectTimeoutId);
        if (wsReconnectTimeoutId) {
            clearTimeout(wsReconnectTimeoutId);
            wsReconnectTimeoutId = null;
        }
        
        const simCoin = activeCoin;
        const lowerSym = simCoin.symbol.toLowerCase();
        const minMove = getMinMove(simCoin);
        console.log(`Starting client-side simulation mode for ${simCoin.symbol}...`);
        
        // Generate simulated history for chart
        generateSimulatedHistory();
        
        // Update UI status
        statusBadgeEl.className = 'status-badge simulated';
        statusTextEl.textContent = 'Simulated / Demo';
        
        btnToggleLive.className = 'btn-toggle-live';
        btnToggleText.textContent = 'Switch to Live';
        
        // Start a fake session timer
        startSessionTimer();
        
        // Mock latency simulation
        latencyValEl.textContent = 'Latency: 12 ms';
        const latencyInterval = setInterval(() => {
            if (!isSimulated || activeCoin.symbol !== simCoin.symbol) return;
            const fakeLatency = Math.floor(Math.random() * 15) + 5; // 5ms to 20ms
            latencyValEl.textContent = `Latency: ${fakeLatency} ms`;
        }, 3000);
        simulationIntervals.push(latencyInterval);
        
        // Setup initial simulation variables scaled to active coin
        let currentPrice = chartData.length > 0 ? chartData[chartData.length - 1].close : simCoin.simPrice;
        let startPrice = currentPrice * (1 + (Math.random() - 0.5) * 0.03);
        let dailyHigh = Math.max(currentPrice, startPrice) * 1.015;
        let dailyLow = Math.min(currentPrice, startPrice) * 0.985;
        let dailyQuoteVolume = 350000000 + Math.random() * 1200000000;
        let dailyVolume = dailyQuoteVolume / Math.max(currentPrice, minMove);
        const tickVol = Math.max(minMove, currentPrice * 0.0005);
        const tradeSpread = Math.max(minMove, currentPrice * 0.00012);
        
        // Helper to trigger UI ticker update
        function triggerTickerUpdate() {
            if (!isSimulated || activeCoin.symbol !== simCoin.symbol) return;
            const priceChangeVal = currentPrice - startPrice;
            const priceChangePct = (priceChangeVal / startPrice) * 100;
            
            // Format mock data payload matching Binance ticker stream
            const tickerPayload = {
                stream: `${lowerSym}@ticker`,
                data: {
                    c: currentPrice.toString(),
                    P: priceChangePct.toString(),
                    p: priceChangeVal.toString(),
                    h: dailyHigh.toString(),
                    l: dailyLow.toString(),
                    v: dailyVolume.toString(),
                    q: dailyQuoteVolume.toString(),
                    E: Date.now()
                }
            };
            
            // Send payload to ws message handler manually
            handleIncomingMessage(tickerPayload);
        }
        
        // 1. Ticker Loop (Every 1.5s)
        const tickerLoop = setInterval(() => {
            if (!isSimulated || activeCoin.symbol !== simCoin.symbol) return;
            
            // Random walk: proportional price fluctuations
            const isUp = Math.random() > 0.48; // Slight upward bias
            const delta = (Math.random() * tickVol) * (isUp ? 1 : -1);
            currentPrice = Math.max(minMove, currentPrice + delta);
            
            // Update highs/lows
            if (currentPrice > dailyHigh) dailyHigh = currentPrice;
            if (currentPrice < dailyLow) dailyLow = currentPrice;
            
            // Update mock volumes
            const addedQuote = (Math.random() * 15000) + 500;
            dailyQuoteVolume += addedQuote;
            dailyVolume += addedQuote / currentPrice;
            
            triggerTickerUpdate();
        }, 1500);
        simulationIntervals.push(tickerLoop);
        
        // 2. Trade Feed Loop (Random interval)
        function generateTrade() {
            if (!isSimulated || activeCoin.symbol !== simCoin.symbol) return;
            
            // Make trades fluctuate slightly around current price
            const isUp = Math.random() > 0.5;
            const tradePrice = Math.max(minMove, currentPrice + (Math.random() * tradeSpread) * (isUp ? 1 : -1));
            const usdNotional = (Math.random() * 18000) + 50;
            const tradeSize = usdNotional / Math.max(tradePrice, minMove);
            const isBuyerMaker = Math.random() > 0.55; // 45% buys, 55% sells
            
            const tradePayload = {
                stream: `${lowerSym}@trade`,
                data: {
                    p: tradePrice.toString(),
                    q: tradeSize.toString(),
                    m: isBuyerMaker,
                    T: Date.now()
                }
            };
            
            handleIncomingMessage(tradePayload);
            
            // Schedule next trade between 200ms and 1500ms
            const nextTradeDelay = Math.floor(Math.random() * 1300) + 200;
            const nextTradeTimeout = setTimeout(generateTrade, nextTradeDelay);
            simulationIntervals.push(nextTradeTimeout);
        }
        
        // Initial setup and trigger
        triggerTickerUpdate();
        const initialTradeTimer = setTimeout(generateTrade, 500);
        simulationIntervals.push(initialTradeTimer);
    }

    // Set up button listener
    btnToggleLive.addEventListener('click', () => {
        if (isSimulated) {
            switchToLiveMode();
        } else {
            switchToSimulationMode();
        }
    });

    // Set up timeframe button listeners
    const tfButtons = document.querySelectorAll('.tf-btn');
    tfButtons.forEach(btn => {
        btn.addEventListener('click', (e) => {
            tfButtons.forEach(b => b.classList.remove('active'));
            e.currentTarget.classList.add('active');
            currentInterval = e.currentTarget.getAttribute('data-interval');
            
            if (isSimulated) {
                generateSimulatedHistory();
            } else {
                fetchBinanceKlines();
            }
        });
    });

    // Set up chart style button listeners
    const ctButtons = document.querySelectorAll('.ct-btn');
    ctButtons.forEach(btn => {
        btn.addEventListener('click', (e) => {
            ctButtons.forEach(b => b.classList.remove('active'));
            e.currentTarget.classList.add('active');
            const styleType = e.currentTarget.getAttribute('data-type');
            switchChartType(styleType);
        });
    });

    // Set up AI Analysis Dropdown & Controls
    const dropdownContainer = document.querySelector('.dropdown-ai-container');
    const btnToggleAi = document.getElementById('btn-toggle-ai');
    const aiDropdownMenu = document.getElementById('ai-dropdown-menu');
    const chkAutoSr = document.getElementById('chk-auto-sr');
    const optRangeSr = document.getElementById('opt-range-sr');
    const optDrawSr = document.getElementById('opt-draw-sr');
    const optClearSr = document.getElementById('opt-clear-sr');

    // Toggle dropdown open/close
    btnToggleAi.addEventListener('click', (e) => {
        e.stopPropagation();
        const isOpen = aiDropdownMenu.classList.toggle('show');
        btnToggleAi.classList.toggle('menu-open', isOpen);
    });

    // Close menu when clicking outside
    document.addEventListener('click', (e) => {
        if (dropdownContainer && !dropdownContainer.contains(e.target)) {
            aiDropdownMenu.classList.remove('show');
            btnToggleAi.classList.remove('menu-open');
        }
    });

    // Handle Auto S&R check
    const optAutoSrContainer = document.getElementById('opt-auto-sr');
    optAutoSrContainer.addEventListener('click', (e) => {
        e.stopPropagation();
        if (e.target !== chkAutoSr) {
            chkAutoSr.checked = !chkAutoSr.checked;
            chkAutoSr.dispatchEvent(new Event('change'));
        }
    });
    chkAutoSr.addEventListener('click', (e) => {
        e.stopPropagation();
    });
    chkAutoSr.addEventListener('change', () => {
        isAiLevelsActive = chkAutoSr.checked;
        btnToggleAi.classList.toggle('active-ai', isAiLevelsActive);
        updateAiLevels();
    });

    // Handle Range Mode click
    optRangeSr.addEventListener('click', (e) => {
        e.stopPropagation();
        aiDropdownMenu.classList.remove('show');
        btnToggleAi.classList.remove('menu-open');

        if (activeAnalysisMode === 'range') {
            clearAllLevels();
        } else {
            clearAllLevels();
            activeAnalysisMode = 'range';
            optRangeSr.classList.add('action-active');
            showChartToast("Range Mode: Click the start candle, then click the end candle.", true);
        }
    });

    // Handle Draw Mode click
    optDrawSr.addEventListener('click', (e) => {
        e.stopPropagation();
        aiDropdownMenu.classList.remove('show');
        btnToggleAi.classList.remove('menu-open');

        if (activeAnalysisMode === 'draw') {
            clearAllLevels();
        } else {
            clearAllLevels();
            activeAnalysisMode = 'draw';
            optDrawSr.classList.add('action-active');
            showChartToast("Draw Mode: Click anywhere on the chart grid to place a validated level.", true);
        }
    });

    // Handle Clear click
    optClearSr.addEventListener('click', (e) => {
        e.stopPropagation();
        aiDropdownMenu.classList.remove('show');
        btnToggleAi.classList.remove('menu-open');
        clearAllLevels();
        chkAutoSr.checked = false;
        isAiLevelsActive = false;
        btnToggleAi.classList.remove('active-ai');
        showChartToast("Cleared all S&R levels and overlays.");
    });

    // Handle Moving Average Checkbox Toggles
    const maCheckboxes = document.querySelectorAll('.ma-chk');
    maCheckboxes.forEach(chk => {
        chk.addEventListener('change', (e) => {
            const type = e.currentTarget.getAttribute('data-type');
            const period = parseInt(e.currentTarget.getAttribute('data-period'));
            const isActive = e.currentTarget.checked;
            toggleMovingAverage(type, period, isActive);
        });
        // Stop clicks from closing the dropdown menu
        chk.addEventListener('click', (e) => {
            e.stopPropagation();
        });
    });

    // Handle Moving Average Interactive Description Hover Trigger
    const maDescBox = document.getElementById('ma-desc-box');
    const defaultMaDesc = "Hover over any Moving Average type, period, or checkbox to view its trading guidance.";
    const maHoverElements = document.querySelectorAll('.ma-grid-header[data-desc], .ma-row-label[data-desc], .ma-chk');
    
    maHoverElements.forEach(el => {
        el.addEventListener('mouseenter', (e) => {
            let desc = '';
            if (e.currentTarget.classList.contains('ma-chk')) {
                const type = e.currentTarget.getAttribute('data-type').toUpperCase();
                const period = e.currentTarget.getAttribute('data-period');
                const colorName = period === '20' ? 'Cyan' : period === '50' ? 'Purple' : period === '100' ? 'Orange' : 'Pink';
                desc = `Toggle ${type} ${period}: Draws a ${colorName} indicator line on the chart.`;
            } else {
                desc = e.currentTarget.getAttribute('data-desc');
            }
            if (maDescBox) {
                maDescBox.textContent = desc;
                maDescBox.classList.add('active-desc');
            }
        });

        el.addEventListener('mouseleave', () => {
            if (maDescBox) {
                maDescBox.textContent = defaultMaDesc;
                maDescBox.classList.remove('active-desc');
            }
        });
    });

    // Handle MACD Checkbox Toggle
    const chkMacd = document.getElementById('chk-macd');
    const optMacd = document.getElementById('opt-macd');
    if (optMacd && chkMacd) {
        optMacd.addEventListener('click', (e) => {
            e.stopPropagation();
            if (e.target !== chkMacd) {
                chkMacd.checked = !chkMacd.checked;
                chkMacd.dispatchEvent(new Event('change'));
            }
        });
        chkMacd.addEventListener('click', (e) => {
            e.stopPropagation();
        });
        chkMacd.addEventListener('change', () => {
            toggleMacd(chkMacd.checked);
        });
    }

    // Handle Stochastic RSI Checkbox Toggle
    const chkStochRsi = document.getElementById('chk-stoch-rsi');
    const optStochRsi = document.getElementById('opt-stoch-rsi');
    if (optStochRsi && chkStochRsi) {
        optStochRsi.addEventListener('click', (e) => {
            e.stopPropagation();
            if (e.target !== chkStochRsi) {
                chkStochRsi.checked = !chkStochRsi.checked;
                chkStochRsi.dispatchEvent(new Event('change'));
            }
        });
        chkStochRsi.addEventListener('click', (e) => {
            e.stopPropagation();
        });
        chkStochRsi.addEventListener('change', () => {
            toggleStochRsi(chkStochRsi.checked);
        });
    }

    // Handle Auto Fibonacci Checkbox Toggle
    const chkAutoFib = document.getElementById('chk-auto-fib');
    const optAutoFib = document.getElementById('opt-auto-fib');
    if (optAutoFib && chkAutoFib) {
        optAutoFib.addEventListener('click', (e) => {
            e.stopPropagation();
            if (e.target !== chkAutoFib) {
                chkAutoFib.checked = !chkAutoFib.checked;
                chkAutoFib.dispatchEvent(new Event('change'));
            }
        });
        chkAutoFib.addEventListener('click', (e) => {
            e.stopPropagation();
        });
        chkAutoFib.addEventListener('change', () => {
            isFibActive = chkAutoFib.checked;
            if (isFibActive) {
                updateFibonacciLevels();
            } else {
                clearFibonacci();
            }
        });
    }

    // --- Proxy Endpoint Selector UI ---
    const proxyToggleBtn = document.getElementById('btn-proxy-toggle');
    const proxyDropdown = document.getElementById('proxy-dropdown');
    const proxyLabel = document.getElementById('proxy-label');
    const customInputRow = document.getElementById('custom-proxy-input-row');
    const customProxyInput = document.getElementById('custom-proxy-url');
    const btnApplyCustom = document.getElementById('btn-apply-custom-proxy');

    function refreshProxyUI() {
        const cfg = PROXY_ENDPOINTS[activeProxyKey];
        if (proxyLabel) proxyLabel.textContent = cfg.label;
        if (proxyToggleBtn) {
            proxyToggleBtn.classList.toggle('active-proxy', activeProxyKey !== 'direct');
        }
        // Highlight active option
        if (proxyDropdown) {
            proxyDropdown.querySelectorAll('.proxy-option').forEach(opt => {
                opt.classList.toggle('active', opt.dataset.proxy === activeProxyKey);
            });
        }
        // Show/hide custom input row
        if (customInputRow) {
            customInputRow.classList.toggle('hidden', activeProxyKey !== 'custom');
        }
        // Populate custom input with saved URL
        if (customProxyInput && PROXY_ENDPOINTS.custom.rest) {
            customProxyInput.value = PROXY_ENDPOINTS.custom.rest;
        }
    }

    function switchToProxy(key) {
        if (!key || !PROXY_ENDPOINTS[key]) return;
        activeProxyKey = key;
        lastTickerBatchFetch = 0;
        localStorage.setItem('satoshi_proxy', key);
        refreshProxyUI();

        // Reconnect with new endpoint
        console.log(`Switched to endpoint: ${PROXY_ENDPOINTS[key].label} (${PROXY_ENDPOINTS[key].rest})`);
        if (!isSimulated) {
            if (ws) { ws.onclose = null; ws.close(); }
            hasConnectedOnce = false;
            connectionAttempts = 0;
            fetchBinanceKlines();
            connectBinanceWS();
        }
    }

    if (proxyToggleBtn && proxyDropdown) {
        proxyToggleBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            const isHidden = proxyDropdown.classList.contains('hidden');
            proxyDropdown.classList.toggle('hidden', !isHidden);
            proxyToggleBtn.classList.toggle('open', isHidden);
        });

        proxyDropdown.addEventListener('click', (e) => {
            const opt = e.target.closest('.proxy-option');
            if (!opt) return;
            const key = opt.dataset.proxy;

            // For 'custom', just show the input — don't reconnect yet
            if (key === 'custom') {
                if (customInputRow) customInputRow.classList.remove('hidden');
                if (customProxyInput) customProxyInput.focus();
                // Highlight it
                proxyDropdown.querySelectorAll('.proxy-option').forEach(o => {
                    o.classList.toggle('active', o.dataset.proxy === 'custom');
                });
                return;
            }

            if (key && key !== activeProxyKey) {
                switchToProxy(key);
                proxyDropdown.classList.add('hidden');
                proxyToggleBtn.classList.remove('open');
            } else {
                proxyDropdown.classList.add('hidden');
                proxyToggleBtn.classList.remove('open');
            }
        });

        // Apply custom proxy URL
        function applyCustomProxy() {
            if (!customProxyInput) return;
            let url = customProxyInput.value.trim();
            if (!url) return;

            // Remove trailing slash
            url = url.replace(/\/+$/, '');

            // Auto-add protocol if missing
            if (!url.startsWith('http://') && !url.startsWith('https://')) {
                url = 'http://' + url;
                customProxyInput.value = url;
            }

            // Derive WS URL from REST URL
            const wsProto = url.startsWith('https') ? 'wss' : 'ws';
            const wsBase = url.replace(/^https?/, wsProto);

            PROXY_ENDPOINTS.custom.rest = url;
            PROXY_ENDPOINTS.custom.ws = wsBase + '/ws';

            localStorage.setItem('satoshi_proxy_custom_url', url);

            switchToProxy('custom');
            proxyDropdown.classList.add('hidden');
            proxyToggleBtn.classList.remove('open');
        }

        if (btnApplyCustom) {
            btnApplyCustom.addEventListener('click', (e) => {
                e.stopPropagation();
                applyCustomProxy();
            });
        }
        if (customProxyInput) {
            customProxyInput.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    applyCustomProxy();
                }
            });
            // Prevent dropdown from closing when clicking inside input
            customProxyInput.addEventListener('click', (e) => e.stopPropagation());
        }

        // Close dropdown when clicking outside
        document.addEventListener('click', (e) => {
            if (!proxyToggleBtn.contains(e.target) && !proxyDropdown.contains(e.target)) {
                proxyDropdown.classList.add('hidden');
                proxyToggleBtn.classList.remove('open');
            }
        });
    }
    refreshProxyUI();

    // --- Searchable Coin Selector Controller (Hick's Law: Top 6 Default + Progressive Search) ---
    const btnCoinSelector = document.getElementById('btn-coin-selector');
    const coinDropdown = document.getElementById('coin-dropdown');
    const coinSearchInput = document.getElementById('coin-search-input');
    const btnCoinSearchClear = document.getElementById('btn-coin-search-clear');
    const coinCategoryTabs = document.getElementById('coin-category-tabs');
    const coinListLabel = document.getElementById('coin-list-label');
    const coinListEl = document.getElementById('coin-list');
    const coinFooterHint = document.getElementById('coin-footer-hint');

    let activeCoinCategory = 'top';
    let coinFocusedIndex = -1;
    let visibleCoinsList = [];

    const CATEGORY_LABELS = {
        top: 'Top 6 Popular Coins',
        layer1: 'Layer 1 Networks',
        defi: 'DeFi & Layer 2',
        ai_pay: 'AI, Infra & Payments',
        meme: 'Popular Meme Coins'
    };

    function getFilteredCoins(query, category) {
        const q = (query || '').trim().toLowerCase();
        if (q) {
            const scored = [];
            COINS.forEach(coin => {
                const baseL = coin.base.toLowerCase();
                const symL = coin.symbol.toLowerCase();
                const nameL = coin.name.toLowerCase();
                const catL = coin.category.toLowerCase();
                const tagL = coin.tagline.toLowerCase();
                const aliasL = (coin.aliases || '').toLowerCase();

                let score = 0;
                if (baseL === q || symL === q) score = 100;
                else if (baseL.startsWith(q) || nameL.startsWith(q)) score = 80;
                else if (symL.startsWith(q)) score = 70;
                else if (nameL.includes(q) || baseL.includes(q)) score = 50;
                else if (aliasL.includes(q) || catL.includes(q)) score = 35;
                else if (tagL.includes(q)) score = 20;

                if (score > 0) {
                    if (coin.top) score += 2;
                    scored.push({ coin, score });
                }
            });
            scored.sort((a, b) => b.score - a.score);
            return scored.map(s => s.coin);
        }

        if (category === 'top') {
            return COINS.filter(c => c.top);
        }
        return COINS.filter(c => c.group === category);
    }

    function renderCoinList() {
        if (!coinListEl) return;
        const query = coinSearchInput ? coinSearchInput.value.trim() : '';
        visibleCoinsList = getFilteredCoins(query, activeCoinCategory);

        if (btnCoinSearchClear) {
            btnCoinSearchClear.classList.toggle('hidden', query.length === 0);
        }

        // Keep category tabs visually dimmed when searching across all coins
        if (coinCategoryTabs) {
            coinCategoryTabs.querySelectorAll('.coin-cat-tab').forEach(tab => {
                const isActive = !query && tab.dataset.category === activeCoinCategory;
                tab.classList.toggle('active', isActive);
                tab.setAttribute('aria-selected', isActive ? 'true' : 'false');
            });
        }

        if (coinListLabel) {
            if (query) {
                coinListLabel.textContent = `Search Results (${visibleCoinsList.length} of ${COINS.length})`;
            } else {
                coinListLabel.textContent = CATEGORY_LABELS[activeCoinCategory] || 'Coins';
            }
        }

        if (coinFooterHint) {
            if (query) {
                coinFooterHint.textContent = 'Use ↑/↓ & Enter to switch • Esc to close';
            } else if (activeCoinCategory === 'top') {
                coinFooterHint.textContent = `Showing 6 curated coins • Type to search all ${COINS.length}`;
            } else {
                coinFooterHint.textContent = `Showing ${visibleCoinsList.length} in ${CATEGORY_LABELS[activeCoinCategory]} • Type to search all ${COINS.length}`;
            }
        }

        if (visibleCoinsList.length === 0) {
            coinListEl.innerHTML = `<div class="coin-empty-state">No coins found for "<strong>${query.replace(/[<>&"]/g, '')}</strong>".<br>Try BTC, ETH, SOL, LINK, PEPE, or "AI".</div>`;
            coinFocusedIndex = -1;
            return;
        }

        coinFocusedIndex = Math.min(coinFocusedIndex, visibleCoinsList.length - 1);

        coinListEl.innerHTML = visibleCoinsList.map((coin, idx) => {
            const isSelected = coin.symbol === activeCoin.symbol;
            const isFocused = idx === coinFocusedIndex;
            const cached = coinTickerCache[coin.symbol];
            const displayPrice = cached ? '$' + formatPrice(cached.price, coin.precision) : (isSimulated ? '$' + formatPrice(coin.simPrice, coin.precision) : '');
            const changePct = cached ? cached.changePct : null;
            const changeClass = changePct === null ? 'neutral' : (changePct >= 0 ? 'positive' : 'negative');
            const changeText = changePct === null ? (isSelected ? 'Active' : coin.category) : `${changePct >= 0 ? '+' : ''}${changePct.toFixed(2)}%`;

            return `
                <button type="button" class="coin-option${isSelected ? ' active' : ''}${isFocused ? ' focused' : ''}" data-symbol="${coin.symbol}" role="option" aria-selected="${isSelected ? 'true' : 'false'}">
                    <div class="coin-option-left">
                        <span class="coin-option-avatar" style="--coin-color: ${coin.color};">${coin.base.slice(0, 4)}</span>
                        <div class="coin-option-info">
                            <div class="coin-option-top">
                                <span class="coin-option-name">${coin.name}</span>
                                <span class="coin-option-pair">${coin.symbol}</span>
                                <span class="coin-option-cat">${coin.category}</span>
                            </div>
                            <span class="coin-option-desc">${coin.tagline}</span>
                        </div>
                    </div>
                    <div class="coin-option-right">
                        ${displayPrice ? `<span class="coin-option-price">${displayPrice}</span>` : ''}
                        <span class="coin-option-change ${changeClass}">${changeText}</span>
                    </div>
                </button>
            `;
        }).join('');
    }

    function fetchCoinBatchTickers() {
        if (isSimulated) return;
        const now = Date.now();
        if (now - lastTickerBatchFetch < 15000 && Object.keys(coinTickerCache).length > 5) {
            return;
        }
        lastTickerBatchFetch = now;
        const symbolsJson = encodeURIComponent(JSON.stringify(COINS.map(c => c.symbol)));
        const url = `${getRestBase()}/api/v3/ticker/24hr?symbols=${symbolsJson}`;

        fetch(url)
            .then(res => {
                if (!res.ok) throw new Error('HTTP ' + res.status);
                return res.json();
            })
            .then(items => {
                if (!Array.isArray(items)) return;
                items.forEach(item => {
                    if (item && item.symbol) {
                        coinTickerCache[item.symbol] = {
                            price: parseFloat(item.lastPrice),
                            changePct: parseFloat(item.priceChangePercent)
                        };
                    }
                });
                if (coinDropdown && !coinDropdown.classList.contains('hidden')) {
                    renderCoinList();
                }
            })
            .catch(() => {
                // Silent fallback if REST is blocked or offline
            });
    }

    function openCoinDropdown() {
        if (!coinDropdown || !btnCoinSelector) return;
        // Close sibling dropdowns if open
        if (proxyDropdown) proxyDropdown.classList.add('hidden');
        if (proxyToggleBtn) proxyToggleBtn.classList.remove('open');
        if (aiDropdownMenu) aiDropdownMenu.classList.remove('show');
        if (btnToggleAi) btnToggleAi.classList.remove('menu-open');

        coinDropdown.classList.remove('hidden');
        btnCoinSelector.classList.add('open');
        btnCoinSelector.setAttribute('aria-expanded', 'true');
        coinFocusedIndex = -1;
        renderCoinList();
        fetchCoinBatchTickers();

        if (coinSearchInput) {
            setTimeout(() => coinSearchInput.focus(), 10);
        }
    }

    function closeCoinDropdown() {
        if (!coinDropdown || !btnCoinSelector) return;
        coinDropdown.classList.add('hidden');
        btnCoinSelector.classList.remove('open');
        btnCoinSelector.setAttribute('aria-expanded', 'false');
        coinFocusedIndex = -1;
    }

    function switchCoin(symbol) {
        const nextCoin = COINS.find(c => c.symbol === symbol);
        if (!nextCoin) return;
        closeCoinDropdown();

        if (nextCoin.symbol === activeCoin.symbol) return;

        activeCoin = nextCoin;
        localStorage.setItem('satoshi_active_coin', activeCoin.symbol);

        // Update card header, logo, page title, volume label
        updateCoinHeaderUI();

        // Reset price & 24h stat placeholders
        lastPrice = null;
        btcPriceEl.textContent = '--';
        updatePriceDisplayFont('--');
        btcChangeValEl.textContent = '--,--%';
        btcChangeValEl.className = 'stat-val';
        btcChangeUsdEl.textContent = '$--,--';
        btcChangeUsdEl.className = 'stat-val';
        btcHighEl.textContent = '$--,--';
        btcLowEl.textContent = '$--,--';
        btcVolumeEl.textContent = '--,--';
        btcQVolumeEl.textContent = '$--,--';
        tradesListEl.innerHTML = `<div class="trades-placeholder">Waiting for ${activeCoin.base} stream data...</div>`;

        // Clear chart, S&R, Fib, and recreate series with coin's price precision
        clearSrLevels();
        clearFibonacci();
        chartData.length = 0;
        if (chart) {
            setChartSeriesType();
            if (activeSeries) activeSeries.setData([]);
        }

        // Update MACD price precision if initialized
        if (macdChart && macdLineSeries && macdSignalSeries && macdHistSeries) {
            const macdFormat = {
                type: 'price',
                precision: Math.max(2, getPricePrecision()),
                minMove: getMinMove()
            };
            macdLineSeries.applyOptions({ priceFormat: macdFormat });
            macdSignalSeries.applyOptions({ priceFormat: macdFormat });
            macdHistSeries.applyOptions({ priceFormat: macdFormat });
            macdLineSeries.setData([]);
            macdSignalSeries.setData([]);
            macdHistSeries.setData([]);
        }
        if (stochRsiChart && stochRsiKSeries && stochRsiDSeries) {
            stochRsiKSeries.setData([]);
            stochRsiDSeries.setData([]);
        }

        // Reconnect live feed or restart simulation for the newly selected coin
        if (isSimulated) {
            startSimulationMode();
        } else {
            if (ws) {
                ws.onclose = null;
                try { ws.close(); } catch (e) {}
                ws = null;
            }
            if (connectTimeoutId) clearTimeout(connectTimeoutId);
            if (wsReconnectTimeoutId) {
                clearTimeout(wsReconnectTimeoutId);
                wsReconnectTimeoutId = null;
            }
            hasConnectedOnce = false;
            connectionAttempts = 0;
            fetchBinanceKlines();
            connectBinanceWS();
        }

        showChartToast(`Switched to ${activeCoin.name} (${activeCoin.base}/USDT)`);
        if (typeof onActiveCoinChangedForNews === 'function') {
            onActiveCoinChangedForNews();
        }
    }

    if (btnCoinSelector && coinDropdown) {
        btnCoinSelector.addEventListener('click', (e) => {
            e.stopPropagation();
            if (coinDropdown.classList.contains('hidden')) {
                openCoinDropdown();
            } else {
                closeCoinDropdown();
            }
        });

        coinDropdown.addEventListener('click', (e) => {
            e.stopPropagation();
        });

        if (coinCategoryTabs) {
            coinCategoryTabs.addEventListener('click', (e) => {
                const tab = e.target.closest('.coin-cat-tab');
                if (!tab) return;
                activeCoinCategory = tab.dataset.category || 'top';
                if (coinSearchInput && coinSearchInput.value) {
                    coinSearchInput.value = '';
                }
                coinFocusedIndex = -1;
                renderCoinList();
            });
        }

        if (coinSearchInput) {
            coinSearchInput.addEventListener('input', () => {
                coinFocusedIndex = 0;
                renderCoinList();
            });

            coinSearchInput.addEventListener('keydown', (e) => {
                if (e.key === 'Escape') {
                    e.preventDefault();
                    closeCoinDropdown();
                    return;
                }
                if (visibleCoinsList.length === 0) return;

                if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    coinFocusedIndex = (coinFocusedIndex + 1) % visibleCoinsList.length;
                    renderCoinList();
                    const focusedEl = coinListEl.querySelector('.coin-option.focused');
                    if (focusedEl) focusedEl.scrollIntoView({ block: 'nearest' });
                } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    coinFocusedIndex = coinFocusedIndex <= 0 ? visibleCoinsList.length - 1 : coinFocusedIndex - 1;
                    renderCoinList();
                    const focusedEl = coinListEl.querySelector('.coin-option.focused');
                    if (focusedEl) focusedEl.scrollIntoView({ block: 'nearest' });
                } else if (e.key === 'Enter') {
                    e.preventDefault();
                    const target = visibleCoinsList[coinFocusedIndex >= 0 ? coinFocusedIndex : 0];
                    if (target) switchCoin(target.symbol);
                }
            });
        }

        if (btnCoinSearchClear) {
            btnCoinSearchClear.addEventListener('click', () => {
                if (coinSearchInput) {
                    coinSearchInput.value = '';
                    coinSearchInput.focus();
                }
                coinFocusedIndex = -1;
                renderCoinList();
            });
        }

        if (coinListEl) {
            coinListEl.addEventListener('click', (e) => {
                const opt = e.target.closest('.coin-option');
                if (!opt) return;
                const sym = opt.dataset.symbol;
                if (sym) switchCoin(sym);
            });
        }

        document.addEventListener('click', (e) => {
            if (!btnCoinSelector.contains(e.target) && !coinDropdown.contains(e.target)) {
                closeCoinDropdown();
            }
        });
    }

    // --- Dedicated Market Intelligence & Macro/Coin News Engine ---
    const btnNewsHub = document.getElementById('btn-news-hub');
    const newsDrawerBackdrop = document.getElementById('news-drawer-backdrop');
    const newsDrawer = document.getElementById('news-drawer');
    const btnNewsClose = document.getElementById('btn-news-close');
    const btnNewsRefresh = document.getElementById('btn-news-refresh');
    const newsModeMacroBtn = document.getElementById('news-mode-macro');
    const newsModeCoinBtn = document.getElementById('news-mode-coin');
    const newsRegionBar = document.getElementById('news-region-bar');
    const newsSearchInput = document.getElementById('news-search-input');
    const btnNewsSearchClear = document.getElementById('btn-news-search-clear');
    const btnNewsHighImpact = document.getElementById('btn-news-high-impact');
    const newsTrustText = document.getElementById('news-trust-text');
    const newsFeedList = document.getElementById('news-feed-list');
    const newsUpdatedLabel = document.getElementById('news-updated-label');

    let newsMode = 'macro';       // 'macro' | 'coin'
    let newsRegion = 'all';       // 'all' | 'us' | 'china' | 'europe' | 'japan' | 'global'
    let newsHighImpactOnly = false;
    let newsFetchSeq = 0;
    let currentNewsItems = [];
    let filteredHypeCount = 0;
    const newsMemoryCache = {};   // { cacheKey: { ts, items, hypeFiltered } }
    const NEWS_CACHE_MS = 10 * 60 * 1000; // 10 minutes

    // Strict Tier-1 institutional publisher whitelist
    const TRUSTED_PUBLISHER_REGEX = /\b(reuters|bloomberg|financial times|ft\.com|wall street journal|wsj|cnbc|nikkei|south china morning post|scmp|bbc|federal reserve|ecb|european central bank|bank of japan|boj|bank of england|coindesk|the block|decrypt)\b/i;

    // Strict Anti-Gorengan (anti-shill / anti-clickbait / anti-promo) filter
    const ANTI_HYPE_REGEX = /\b(100x|1000x|50x|10x|moonshot|to the moon|next shiba|next doge|next pepe|presale|pre-sale|airdrop alert|sponsored|press release|partner content|paid post|advertorial|buy now|don't miss|hidden gem|millionaire|price prediction|could surge \d+%|skyrocket|explosive gains|memecoin to buy|best crypto to buy|top \d+ altcoins|top \d+ cryptos|giveaway|promo code|casino|betting|gambling|meme coin frenzy|get rich|parabolic rally)\b/i;

    // High-impact macro & institutional market catalyst classifier
    const HIGH_IMPACT_REGEX = /\b(interest rate|rate hike|rate cut|rates|fomc|federal reserve|powell|cpi|pce|inflation|deflation|gdp|payroll|nonfarm|unemployment|recession|pboc|people's bank of china|stimulus|yuan|renminbi|ecb|lagarde|eurozone|bank of japan|boj|ueda|yen|carry trade|bank of england|boe|tariff|tariffs|sanction|opec|oil price|crude|imf|treasury|bond yield|yields|liquidity|quantitative|etf|sec|cftc|regulation|lawsuit|approved|approval|liquidation|liquidations|hack|exploit|upgrade|mainnet|halving|bankruptcy|default|central bank|trade war)\b/i;

    const TRUST_SUMMARY_BY_VIEW = {
        all: 'Verified Tier-1: Federal Reserve, ECB, BoJ, BoE, Reuters, Bloomberg, FT, WSJ, CNBC, SCMP, BBC',
        us: 'US Macro Verified: Federal Reserve (Official), CNBC Economy, Wall Street Journal Markets',
        china: 'China Macro Verified: South China Morning Post, Reuters, Bloomberg, FT, CNBC, WSJ, Nikkei',
        europe: 'Europe Macro Verified: European Central Bank (Official), Reuters, Bloomberg, FT, CNBC, WSJ',
        japan: 'Japan Macro Verified: Bank of Japan (Official), Reuters, Bloomberg, Nikkei Asia, FT, CNBC',
        global: 'Global Macro Verified: Bank of England (Official), BBC Business, Reuters, Bloomberg, FT, WSJ'
    };

    const MACRO_NEWS_FEEDS = {
        us: [
            { url: 'https://www.federalreserve.gov/feeds/press_all.xml', source: 'Federal Reserve', region: 'US', official: true },
            { url: 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=20910258', source: 'CNBC', region: 'US', official: false },
            { url: 'https://feeds.content.dowjones.io/public/rss/RSSMarketsMain', source: 'Wall Street Journal', region: 'US', official: false }
        ],
        china: [
            { url: 'https://www.scmp.com/rss/92/feed', source: 'SCMP', region: 'China', official: false },
            { url: 'https://news.google.com/rss/search?q=(PBOC+OR+%22China+economy%22+OR+%22China+GDP%22+OR+%22China+stimulus%22+OR+yuan)+(site:reuters.com+OR+site:bloomberg.com+OR+site:ft.com+OR+site:cnbc.com+OR+site:wsj.com+OR+site:asia.nikkei.com)+when:14d&hl=en-US&gl=US&ceid=US:en', source: 'Tier-1 Wire', region: 'China', parsePublisher: true }
        ],
        europe: [
            { url: 'https://www.ecb.europa.eu/rss/press.html', source: 'ECB', region: 'Europe', official: true },
            { url: 'https://news.google.com/rss/search?q=(ECB+OR+Eurozone+OR+%22European+Central+Bank%22+OR+%22Europe+inflation%22+OR+%22EU+economy%22)+(site:reuters.com+OR+site:bloomberg.com+OR+site:ft.com+OR+site:cnbc.com+OR+site:wsj.com)+when:14d&hl=en-US&gl=US&ceid=US:en', source: 'Tier-1 Wire', region: 'Europe', parsePublisher: true }
        ],
        japan: [
            { url: 'https://www.boj.or.jp/en/rss/whatsnew.xml', source: 'Bank of Japan', region: 'Japan', official: true },
            { url: 'https://news.google.com/rss/search?q=(%22Bank+of+Japan%22+OR+BOJ+OR+%22Japan+inflation%22+OR+Yen+OR+Nikkei)+(site:reuters.com+OR+site:bloomberg.com+OR+site:ft.com+OR+site:cnbc.com+OR+site:wsj.com+OR+site:asia.nikkei.com)+when:14d&hl=en-US&gl=US&ceid=US:en', source: 'Tier-1 Wire', region: 'Japan', parsePublisher: true }
        ],
        global: [
            { url: 'https://www.bankofengland.co.uk/rss/news', source: 'Bank of England', region: 'Global', official: true },
            { url: 'https://feeds.bbci.co.uk/news/business/rss.xml', source: 'BBC Business', region: 'Global', official: false },
            { url: 'https://news.google.com/rss/search?q=(IMF+OR+OPEC+OR+%22Bank+of+England%22+OR+%22global+economy%22+OR+tariff+OR+%22central+bank%22+OR+%22oil+prices%22)+(site:reuters.com+OR+site:bloomberg.com+OR+site:ft.com+OR+site:cnbc.com+OR+site:wsj.com+OR+site:bbc.com)+when:7d&hl=en-US&gl=US&ceid=US:en', source: 'Tier-1 Wire', region: 'Global', parsePublisher: true }
        ],
        // Curated high-signal blend across all 5 macro regions (kept to 5 feeds for speed & low rate-limit usage)
        all: [
            { url: 'https://www.federalreserve.gov/feeds/press_all.xml', source: 'Federal Reserve', region: 'US', official: true },
            { url: 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=20910258', source: 'CNBC', region: 'US', official: false },
            { url: 'https://news.google.com/rss/search?q=(PBOC+OR+%22China+economy%22+OR+%22China+stimulus%22+OR+yuan)+(site:reuters.com+OR+site:bloomberg.com+OR+site:ft.com+OR+site:cnbc.com+OR+site:wsj.com)+when:14d&hl=en-US&gl=US&ceid=US:en', source: 'Tier-1 Wire', region: 'China', parsePublisher: true },
            { url: 'https://www.ecb.europa.eu/rss/press.html', source: 'ECB', region: 'Europe', official: true },
            { url: 'https://news.google.com/rss/search?q=(%22Bank+of+Japan%22+OR+BOJ+OR+Yen)+(site:reuters.com+OR+site:bloomberg.com+OR+site:ft.com+OR+site:cnbc.com)+when:14d&hl=en-US&gl=US&ceid=US:en', source: 'Tier-1 Wire', region: 'Japan', parsePublisher: true },
            { url: 'https://news.google.com/rss/search?q=(IMF+OR+OPEC+OR+%22Bank+of+England%22+OR+tariff+OR+%22global+economy%22)+(site:reuters.com+OR+site:bloomberg.com+OR+site:ft.com+OR+site:cnbc.com)+when:7d&hl=en-US&gl=US&ceid=US:en', source: 'Tier-1 Wire', region: 'Global', parsePublisher: true }
        ]
    };

    function getCoinNewsFeeds(coin) {
        const coinQuery = `("${coin.name}" OR ${coin.base}) (crypto OR blockchain OR token OR ETF OR market OR network) (site:coindesk.com OR site:theblock.co OR site:decrypt.co OR site:reuters.com OR site:bloomberg.com OR site:cnbc.com OR site:ft.com OR site:wsj.com) when:14d`;
        return [
            {
                url: `https://news.google.com/rss/search?q=${encodeURIComponent(coinQuery)}&hl=en-US&gl=US&ceid=US:en`,
                source: 'Tier-1 Wire',
                region: coin.base,
                parsePublisher: true,
                coinTargeted: true
            },
            {
                url: 'https://www.coindesk.com/arc/outboundfeeds/rss/',
                source: 'CoinDesk',
                region: coin.base,
                filterByCoin: coin
            },
            {
                url: 'https://www.theblock.co/rss.xml',
                source: 'The Block',
                region: coin.base,
                filterByCoin: coin
            }
        ];
    }

    function escapeHtml(str) {
        return String(str || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function stripHtmlToText(html) {
        if (!html) return '';
        const tmp = document.createElement('div');
        tmp.innerHTML = html;
        return (tmp.textContent || tmp.innerText || '').replace(/\s+/g, ' ').trim();
    }

    function sanitizeExternalUrl(url) {
        const s = String(url || '').trim();
        if (s.startsWith('https://') || s.startsWith('http://')) return s;
        return '#';
    }

    function formatRelativeNewsTime(tsMs) {
        if (!tsMs || !Number.isFinite(tsMs)) return 'Recent';
        const diffSec = Math.max(0, Math.floor((Date.now() - tsMs) / 1000));
        if (diffSec < 60) return 'Just now';
        const mins = Math.floor(diffSec / 60);
        if (mins < 60) return `${mins}m ago`;
        const hrs = Math.floor(mins / 60);
        if (hrs < 24) return `${hrs}h ago`;
        const days = Math.floor(hrs / 24);
        if (days < 14) return `${days}d ago`;
        return new Date(tsMs).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    }

    function matchesCoinKeywords(text, coin) {
        if (!coin) return true;
        const lower = text.toLowerCase();
        const terms = [coin.name.toLowerCase(), coin.base.toLowerCase()];
        if (coin.base === 'POL') terms.push('matic', 'polygon');
        if (coin.base === 'XRP') terms.push('ripple');
        if (coin.base === 'TON') terms.push('toncoin');
        return terms.some(term => {
            if (term.length <= 3) {
                const re = new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
                return re.test(text);
            }
            return lower.includes(term);
        });
    }

    async function fetchSingleRssFeed(feedCfg) {
        const encoded = encodeURIComponent(feedCfg.url);
        const endpoints = [];
        if (activeProxyKey === 'local') {
            endpoints.push(`http://localhost:8080/api/news?rss_url=${encoded}`);
        }
        endpoints.push(`https://api.rss2json.com/v1/api.json?rss_url=${encoded}`);

        for (const ep of endpoints) {
            try {
                const res = await fetch(ep);
                if (!res.ok) continue;
                const data = await res.json();
                if (data && data.status === 'ok' && Array.isArray(data.items)) {
                    return data.items;
                }
            } catch (e) {
                // Try fallback endpoint
            }
        }
        return [];
    }

    function normalizeAndFilterFeedItems(rawItems, feedCfg) {
        const accepted = [];
        let hypeBlocked = 0;

        rawItems.forEach(item => {
            let title = stripHtmlToText(item.title || '');
            if (!title || title.length < 12) return;

            let source = feedCfg.source;
            if (feedCfg.parsePublisher) {
                const dashIdx = title.lastIndexOf(' - ');
                if (dashIdx > 10) {
                    const parsedPub = title.slice(dashIdx + 3).trim();
                    title = title.slice(0, dashIdx).trim();
                    source = parsedPub.replace(/\.com$/i, '');
                }
                // Enforce strict Tier-1 publisher whitelist on aggregated results
                if (!TRUSTED_PUBLISHER_REGEX.test(source)) {
                    hypeBlocked++;
                    return;
                }
            }

            let excerpt = stripHtmlToText(item.description || '');
            // Google News descriptions often repeat the exact headline + publisher
            if (excerpt.toLowerCase().startsWith(title.slice(0, 35).toLowerCase())) {
                excerpt = '';
            }
            if (excerpt.length > 180) {
                excerpt = excerpt.slice(0, 177).trim() + '...';
            }

            const combinedText = `${title} ${excerpt}`;

            // Strict Anti-Gorengan Filter
            if (ANTI_HYPE_REGEX.test(combinedText)) {
                hypeBlocked++;
                return;
            }

            // If filtering general Tier-1 crypto feeds by active coin
            if (feedCfg.filterByCoin && !matchesCoinKeywords(combinedText, feedCfg.filterByCoin)) {
                return;
            }

            const pubMs = Date.parse(item.pubDate || '') || Date.now();
            const isHighImpact = HIGH_IMPACT_REGEX.test(combinedText);
            const impactLevel = feedCfg.official ? 'official' : (isHighImpact ? 'high' : 'market');

            accepted.push({
                title,
                excerpt,
                link: sanitizeExternalUrl(item.link),
                source,
                region: feedCfg.region,
                pubMs,
                impact: impactLevel,
                official: !!feedCfg.official
            });
        });

        return { accepted, hypeBlocked };
    }

    function deduplicateAndSortNews(items) {
        const seen = new Set();
        const unique = [];
        items.sort((a, b) => b.pubMs - a.pubMs);

        for (const item of items) {
            const key = item.title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 48);
            if (!key || seen.has(key)) continue;
            seen.add(key);
            unique.push(item);
        }
        return unique;
    }

    function getNewsCacheKey() {
        return newsMode === 'macro' ? `macro:${newsRegion}` : `coin:${activeCoin.symbol}`;
    }

    function readNewsCache(cacheKey) {
        const mem = newsMemoryCache[cacheKey];
        if (mem && (Date.now() - mem.ts) < NEWS_CACHE_MS) {
            return mem;
        }
        try {
            const raw = sessionStorage.getItem(`satoshi_news_${cacheKey}`);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed && (Date.now() - parsed.ts) < NEWS_CACHE_MS) {
                    newsMemoryCache[cacheKey] = parsed;
                    return parsed;
                }
            }
        } catch (e) {}
        return null;
    }

    function writeNewsCache(cacheKey, payload) {
        newsMemoryCache[cacheKey] = payload;
        try {
            sessionStorage.setItem(`satoshi_news_${cacheKey}`, JSON.stringify(payload));
        } catch (e) {}
    }

    function renderNewsFeed() {
        if (!newsFeedList) return;
        const query = newsSearchInput ? newsSearchInput.value.trim().toLowerCase() : '';
        if (btnNewsSearchClear) {
            btnNewsSearchClear.classList.toggle('hidden', query.length === 0);
        }

        let list = currentNewsItems.slice();
        if (newsHighImpactOnly) {
            list = list.filter(it => it.impact === 'high' || it.impact === 'official');
        }
        if (query) {
            list = list.filter(it =>
                it.title.toLowerCase().includes(query) ||
                it.excerpt.toLowerCase().includes(query) ||
                it.source.toLowerCase().includes(query) ||
                it.region.toLowerCase().includes(query)
            );
        }

        if (newsTrustText) {
            const baseTrust = newsMode === 'macro'
                ? (TRUST_SUMMARY_BY_VIEW[newsRegion] || TRUST_SUMMARY_BY_VIEW.all)
                : `${activeCoin.name} (${activeCoin.base}) Verified: CoinDesk, The Block, Decrypt, Reuters, Bloomberg, FT, CNBC`;
            newsTrustText.textContent = filteredHypeCount > 0
                ? `${baseTrust} • ${filteredHypeCount} noise/hype filtered`
                : baseTrust;
        }

        if (list.length === 0) {
            const msg = query || newsHighImpactOnly
                ? 'No verified headlines match your current filter. Try clearing the search or toggling High Impact off.'
                : `No recent verified Tier-1 articles found for ${newsMode === 'coin' ? activeCoin.name : newsRegion.toUpperCase()} right now. Try clicking Refresh.`;
            newsFeedList.innerHTML = `<div class="news-state-box"><span>${escapeHtml(msg)}</span></div>`;
            return;
        }

        newsFeedList.innerHTML = list.map(item => {
            const impactLabel = item.impact === 'official' ? 'Official' : (item.impact === 'high' ? 'High Impact' : 'Market');
            const cardImpactClass = item.impact === 'official' ? ' impact-official' : (item.impact === 'high' ? ' impact-high' : '');

            return `
                <a class="news-card${cardImpactClass}" href="${escapeHtml(item.link)}" target="_blank" rel="noopener noreferrer">
                    <div class="news-card-meta">
                        <div class="news-badges-left">
                            <span class="news-region-badge">${escapeHtml(item.region)}</span>
                            <span class="news-impact-badge ${item.impact}">${impactLabel}</span>
                            <span class="news-source-badge">${escapeHtml(item.source)}</span>
                        </div>
                        <span class="news-time-label">${escapeHtml(formatRelativeNewsTime(item.pubMs))}</span>
                    </div>
                    <div class="news-card-title">${escapeHtml(item.title)}</div>
                    ${item.excerpt ? `<div class="news-card-excerpt">${escapeHtml(item.excerpt)}</div>` : ''}
                    <div class="news-card-foot">
                        <span>Verified Tier-1 Source</span>
                        <span class="news-read-link">Read original &rarr;</span>
                    </div>
                </a>
            `;
        }).join('');
    }

    async function loadNewsForCurrentView(forceRefresh = false) {
        if (!newsFeedList) return;
        const cacheKey = getNewsCacheKey();

        if (!forceRefresh) {
            const cached = readNewsCache(cacheKey);
            if (cached) {
                currentNewsItems = cached.items;
                filteredHypeCount = cached.hypeFiltered || 0;
                if (newsUpdatedLabel) {
                    newsUpdatedLabel.textContent = `Updated: ${new Date(cached.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
                }
                renderNewsFeed();
                return;
            }
        }

        const reqSeq = ++newsFetchSeq;
        if (btnNewsRefresh) btnNewsRefresh.classList.add('spinning');
        newsFeedList.innerHTML = `
            <div class="news-state-box">
                <span class="news-spinner"></span>
                <span>Fetching verified ${newsMode === 'coin' ? activeCoin.base : newsRegion.toUpperCase()} headlines...</span>
            </div>
        `;

        const feeds = newsMode === 'macro'
            ? (MACRO_NEWS_FEEDS[newsRegion] || MACRO_NEWS_FEEDS.all)
            : getCoinNewsFeeds(activeCoin);

        try {
            const results = await Promise.all(feeds.map(async feedCfg => {
                const rawItems = await fetchSingleRssFeed(feedCfg);
                return normalizeAndFilterFeedItems(rawItems, feedCfg);
            }));

            if (reqSeq !== newsFetchSeq) return;

            let merged = [];
            let totalHypeBlocked = 0;
            results.forEach(r => {
                merged = merged.concat(r.accepted);
                totalHypeBlocked += r.hypeBlocked;
            });

            const finalItems = deduplicateAndSortNews(merged).slice(0, 40);
            const nowTs = Date.now();
            currentNewsItems = finalItems;
            filteredHypeCount = totalHypeBlocked;

            if (finalItems.length > 0) {
                writeNewsCache(cacheKey, { ts: nowTs, items: finalItems, hypeFiltered: totalHypeBlocked });
            }
            if (newsUpdatedLabel) {
                newsUpdatedLabel.textContent = `Updated: ${new Date(nowTs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
            }
            renderNewsFeed();
        } catch (err) {
            if (reqSeq !== newsFetchSeq) return;
            newsFeedList.innerHTML = `<div class="news-state-box"><span>Unable to reach verified news feeds right now. Check your network connection or try Refresh.</span></div>`;
        } finally {
            if (reqSeq === newsFetchSeq && btnNewsRefresh) {
                btnNewsRefresh.classList.remove('spinning');
            }
        }
    }

    function syncNewsTabsUI() {
        if (newsModeMacroBtn) {
            const isMacro = newsMode === 'macro';
            newsModeMacroBtn.classList.toggle('active', isMacro);
            newsModeMacroBtn.setAttribute('aria-selected', isMacro ? 'true' : 'false');
        }
        if (newsModeCoinBtn) {
            const isCoin = newsMode === 'coin';
            newsModeCoinBtn.classList.toggle('active', isCoin);
            newsModeCoinBtn.setAttribute('aria-selected', isCoin ? 'true' : 'false');
        }
        if (newsRegionBar) {
            newsRegionBar.classList.toggle('hidden', newsMode !== 'macro');
            newsRegionBar.querySelectorAll('.news-region-chip').forEach(chip => {
                const active = chip.dataset.region === newsRegion;
                chip.classList.toggle('active', active);
                chip.setAttribute('aria-selected', active ? 'true' : 'false');
            });
        }
    }

    function openNewsDrawer() {
        if (!newsDrawer || !newsDrawerBackdrop) return;
        closeCoinDropdown();
        if (proxyDropdown) proxyDropdown.classList.add('hidden');
        if (proxyToggleBtn) proxyToggleBtn.classList.remove('open');
        if (aiDropdownMenu) aiDropdownMenu.classList.remove('show');
        if (btnToggleAi) btnToggleAi.classList.remove('menu-open');

        newsDrawerBackdrop.classList.remove('hidden');
        newsDrawer.classList.remove('hidden');
        if (btnNewsHub) btnNewsHub.classList.add('active');
        document.body.style.overflow = 'hidden';

        requestAnimationFrame(() => {
            newsDrawerBackdrop.classList.add('open');
            newsDrawer.classList.add('open');
        });

        syncNewsTabsUI();
        loadNewsForCurrentView(false);
    }

    function closeNewsDrawer() {
        if (!newsDrawer || !newsDrawerBackdrop) return;
        newsDrawerBackdrop.classList.remove('open');
        newsDrawer.classList.remove('open');
        if (btnNewsHub) btnNewsHub.classList.remove('active');
        document.body.style.overflow = '';

        setTimeout(() => {
            if (!newsDrawer.classList.contains('open')) {
                newsDrawer.classList.add('hidden');
                newsDrawerBackdrop.classList.add('hidden');
            }
        }, 260);
    }

    function onActiveCoinChangedForNews() {
        if (newsDrawer && newsDrawer.classList.contains('open') && newsMode === 'coin') {
            loadNewsForCurrentView(false);
        }
    }

    if (btnNewsHub && newsDrawer) {
        btnNewsHub.addEventListener('click', (e) => {
            e.stopPropagation();
            if (newsDrawer.classList.contains('open')) {
                closeNewsDrawer();
            } else {
                openNewsDrawer();
            }
        });

        if (btnNewsClose) {
            btnNewsClose.addEventListener('click', closeNewsDrawer);
        }
        if (newsDrawerBackdrop) {
            newsDrawerBackdrop.addEventListener('click', closeNewsDrawer);
        }
        if (btnNewsRefresh) {
            btnNewsRefresh.addEventListener('click', () => loadNewsForCurrentView(true));
        }

        if (newsModeMacroBtn) {
            newsModeMacroBtn.addEventListener('click', () => {
                if (newsMode === 'macro') return;
                newsMode = 'macro';
                syncNewsTabsUI();
                loadNewsForCurrentView(false);
            });
        }
        if (newsModeCoinBtn) {
            newsModeCoinBtn.addEventListener('click', () => {
                if (newsMode === 'coin') return;
                newsMode = 'coin';
                syncNewsTabsUI();
                loadNewsForCurrentView(false);
            });
        }

        if (newsRegionBar) {
            newsRegionBar.addEventListener('click', (e) => {
                const chip = e.target.closest('.news-region-chip');
                if (!chip) return;
                const nextRegion = chip.dataset.region || 'all';
                if (nextRegion === newsRegion && newsMode === 'macro') return;
                newsMode = 'macro';
                newsRegion = nextRegion;
                syncNewsTabsUI();
                loadNewsForCurrentView(false);
            });
        }

        if (newsSearchInput) {
            newsSearchInput.addEventListener('input', renderNewsFeed);
        }
        if (btnNewsSearchClear) {
            btnNewsSearchClear.addEventListener('click', () => {
                if (newsSearchInput) {
                    newsSearchInput.value = '';
                    newsSearchInput.focus();
                }
                renderNewsFeed();
            });
        }
        if (btnNewsHighImpact) {
            btnNewsHighImpact.addEventListener('click', () => {
                newsHighImpactOnly = !newsHighImpactOnly;
                btnNewsHighImpact.classList.toggle('active', newsHighImpactOnly);
                btnNewsHighImpact.setAttribute('aria-pressed', newsHighImpactOnly ? 'true' : 'false');
                renderNewsFeed();
            });
        }

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && newsDrawer.classList.contains('open')) {
                closeNewsDrawer();
            }
        });
    }

    // Initialize Coin UI, Chart, Timeframe Data, and Websocket
    updateCoinHeaderUI();
    initChart();
    fetchBinanceKlines();
    connectBinanceWS();
};

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}
