// =========================================================
// SatoshiStream - Client-side Binance WebSocket Controller
// =========================================================

const init = () => {
    // Initialize Lucide Icons
    if (typeof lucide !== 'undefined') {
        lucide.createIcons();
    }

    // UI Elements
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
    let connectTime = null;
    let timerInterval = null;
    const maxTradesLog = 15;
    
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

        if (currentChartType === 'area') {
            activeSeries = chart.addAreaSeries({
                topColor: 'rgba(99, 102, 241, 0.4)',
                bottomColor: 'rgba(99, 102, 241, 0.0)',
                lineColor: '#818cf8',
                lineWidth: 2,
                priceFormat: {
                    type: 'price',
                    precision: 2,
                    minMove: 0.01,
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
                    precision: 2,
                    minMove: 0.01,
                },
            });
        } else if (currentChartType === 'bar') {
            activeSeries = chart.addBarSeries({
                upColor: '#22c55e',
                downColor: '#ef4444',
                priceFormat: {
                    type: 'price',
                    precision: 2,
                    minMove: 0.01,
                },
            });
        } else if (currentChartType === 'aesthetic') {
            let basePrice = 60000;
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
                    precision: 2,
                    minMove: 0.01,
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
        
        let sum = 0;
        for (let i = 0; i < period; i++) {
            sum += data[i].close;
        }
        smaValues.push({ time: data[period - 1].time, value: parseFloat((sum / period).toFixed(2)) });
        
        for (let i = period; i < data.length; i++) {
            sum = sum - data[i - period].close + data[i].close;
            smaValues.push({ time: data[i].time, value: parseFloat((sum / period).toFixed(2)) });
        }
        return smaValues;
    }

    function calculateEMA(data, period) {
        const emaValues = [];
        if (data.length < period) return emaValues;
        
        const alpha = 2 / (period + 1);
        
        let sum = 0;
        for (let i = 0; i < period; i++) {
            sum += data[i].close;
        }
        let prevEma = sum / period;
        emaValues.push({ time: data[period - 1].time, value: parseFloat(prevEma.toFixed(2)) });
        
        for (let i = period; i < data.length; i++) {
            const curEma = data[i].close * alpha + prevEma * (1 - alpha);
            emaValues.push({ time: data[i].time, value: parseFloat(curEma.toFixed(2)) });
            prevEma = curEma;
        }
        return emaValues;
    }

    function calculateMMA(data, period) {
        const mmaValues = [];
        if (data.length < period) return mmaValues;
        
        const alpha = 1 / period;
        
        let sum = 0;
        for (let i = 0; i < period; i++) {
            sum += data[i].close;
        }
        let prevMma = sum / period;
        mmaValues.push({ time: data[period - 1].time, value: parseFloat(prevMma.toFixed(2)) });
        
        for (let i = period; i < data.length; i++) {
            const curMma = data[i].close * alpha + prevMma * (1 - alpha);
            mmaValues.push({ time: data[i].time, value: parseFloat(curMma.toFixed(2)) });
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
        macdLineData.forEach(m => {
            if (signalMap.has(m.time)) {
                const signalVal = signalMap.get(m.time);
                const histVal = m.value - signalVal;
                results.push({
                    time: m.time,
                    macd: parseFloat(m.value.toFixed(2)),
                    signal: parseFloat(signalVal.toFixed(2)),
                    histogram: parseFloat(histVal.toFixed(2))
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

        // Add MACD Line Series (Cyan)
        macdLineSeries = macdChart.addLineSeries({
            color: '#22d3ee',
            lineWidth: 1.2,
            lastValueVisible: true,
            title: 'MACD (12, 26)'
        });

        // Add Signal Line Series (Rose)
        macdSignalSeries = macdChart.addLineSeries({
            color: '#fb7185',
            lineWidth: 1.2,
            lastValueVisible: true,
            title: 'Signal (9)'
        });

        // Add Histogram Series
        macdHistSeries = macdChart.addHistogramSeries({
            priceFormat: {
                type: 'price',
                precision: 2,
            },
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

            const labelTitle = `Fib ${f.pct} ($${price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })})`;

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
    function formatPrice(val) {
        return parseFloat(val).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }

    function formatBTCVolume(val) {
        const num = parseFloat(val);
        if (num >= 1e6) {
            return (num / 1e6).toFixed(2) + ' M';
        }
        return num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }

    function formatUSDTVolume(val) {
        const num = parseFloat(val);
        if (num >= 1e9) {
            return (num / 1e9).toFixed(2) + ' B';
        }
        if (num >= 1e6) {
            return (num / 1e6).toFixed(2) + ' M';
        }
        return num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }

    function formatNumber(val, decimals = 2) {
        return parseFloat(val).toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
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
            <span class="trade-size">${parseFloat(size).toFixed(4)}</span>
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

        connectionAttempts++;
        statusBadgeEl.className = 'status-badge disconnected';
        statusTextEl.textContent = 'Connecting...';
        
        btnToggleLive.className = 'btn-toggle-live';
        btnToggleText.textContent = 'Connecting...';
        
        if (connectTimeoutId) clearTimeout(connectTimeoutId);
        
        // Timeout fallback to simulation mode after 10 seconds
        connectTimeoutId = setTimeout(() => {
            if (!hasConnectedOnce && !isSimulated) {
                console.warn("Connection attempts timed out. Switching to simulation mode.");
                if (ws) {
                    ws.onclose = null; // Prevent triggering reconnect
                    ws.close();
                }
                startSimulationMode();
            }
        }, 10000);

        // Connect to Binance Spot WebSocket stream combining ticker and trade streams
        const streamsUrl = `${getWsBase()}/stream?streams=btcusdt@ticker/btcusdt@trade`;
        ws = new WebSocket(streamsUrl);

        ws.onopen = () => {
            hasConnectedOnce = true;
            connectionAttempts = 0;
            if (connectTimeoutId) clearTimeout(connectTimeoutId);
            
            statusBadgeEl.className = 'status-badge connected';
            statusTextEl.textContent = 'Connected';
            
            btnToggleLive.className = 'btn-toggle-live active-live';
            btnToggleText.textContent = 'Live Stream';
            
            startSessionTimer();
        };

        ws.onmessage = (event) => {
            try {
                const response = JSON.parse(event.data);
                handleIncomingMessage(response);
            } catch (err) {
                console.error("Error parsing message: ", err);
            }
        };

        ws.onerror = (err) => {
            console.error("WebSocket Error: ", err);
        };

        ws.onclose = () => {
            if (connectTimeoutId) clearTimeout(connectTimeoutId);
            
            if (isSimulated) return;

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
                    setTimeout(connectBinanceWS, 2000);
                }
            } else {
                console.log("WebSocket connection lost. Reconnecting in 3 seconds...");
                setTimeout(connectBinanceWS, 3000);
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

        if (stream === 'btcusdt@ticker') {
            // Update main price display
            const currentPrice = parseFloat(data.c);
            const changePercent = parseFloat(data.P);
            const changePrice = parseFloat(data.p);
            
            btcPriceEl.textContent = formatPrice(data.c);
            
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
            
            btcChangeUsdEl.textContent = (changePrice >= 0 ? '+' : '') + formatNumber(changePrice);
            btcChangeUsdEl.className = `stat-val ${changePrice >= 0 ? 'positive' : 'negative'}`;

            // Update 24h market stats
            btcHighEl.textContent = '$' + formatPrice(data.h);
            btcLowEl.textContent = '$' + formatPrice(data.l);
            btcVolumeEl.textContent = formatBTCVolume(data.v);
            btcQVolumeEl.textContent = '$' + formatUSDTVolume(data.q);
            
        } else if (stream === 'btcusdt@trade') {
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
        for (let i = 0; i < points.length - 1; i++) {
            const current = points[i];
            const next = points[i + 1];
            const stepTime = (next.time - current.time) / ratio;
            
            const startPrice = current.close;
            const endPrice = next.close;
            const priceDiff = endPrice - startPrice;
            
            let lastClose = startPrice;
            for (let j = 0; j < ratio; j++) {
                const targetClose = startPrice + ((j + 1) * priceDiff) / ratio;
                const jitter = (Math.random() - 0.5) * (priceDiff / ratio) * 0.5;
                const stepClose = parseFloat((targetClose + jitter).toFixed(2));
                const stepOpen = lastClose;
                
                const wickDev = Math.random() * 4.0;
                const stepHigh = parseFloat((Math.max(stepOpen, stepClose) + wickDev).toFixed(2));
                const stepLow = parseFloat((Math.min(stepOpen, stepClose) - wickDev).toFixed(2));
                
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
        const fetchInterval = currentInterval;
        
        fetch('btc-history.json')
            .then(res => {
                if (!res.ok) throw new Error("HTTP error " + res.status);
                return res.json();
            })
            .then(data => {
                if (currentInterval !== fetchInterval) return;
                chartData.length = 0;
                data.forEach(p => chartData.push(p));
                renderChartData(true);
            })
            .catch(err => {
                console.error("Failed to load local all-time history:", err);
                if (currentInterval === fetchInterval) {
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
        const fetchInterval = currentInterval;
        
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
        
        const url = `${getRestBase()}/api/v3/klines?symbol=BTCUSDT&interval=${binanceInterval}&limit=500`;
        
        fetch(url)
            .then(res => {
                if (!res.ok) throw new Error("HTTP error " + res.status);
                return res.json();
            })
            .then(data => {
                if (currentInterval !== fetchInterval) return;
                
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
                if (currentInterval === fetchInterval) {
                    isChartDataLoading = false;
                }
            });
    }

    function generateSimulatedHistory() {
        clearSrLevels();
        chartData.length = 0;
        
        if (currentInterval === 'all') {
            isChartDataLoading = true;
            fetch('btc-history.json')
                .then(res => {
                    if (!res.ok) throw new Error("HTTP error " + res.status);
                    return res.json();
                })
                .then(data => {
                    chartData.length = 0;
                    data.forEach(p => chartData.push(p));
                    renderChartData(true);
                })
                .catch(err => {
                    console.error("Failed to load simulated all-time history:", err);
                    isChartDataLoading = false;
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
        }
        
        const now = Math.floor(Date.now() / 1000);
        let currentPrice = 68540.25;
        const tempPoints = [];
        
        for (let i = 120; i >= 0; i--) {
            const time = now - (i * intervalDuration);
            const stepOpen = currentPrice;
            const isUp = Math.random() > 0.49;
            const delta = (Math.random() * 45.0) * (isUp ? 1 : -1);
            const stepClose = parseFloat((currentPrice + delta).toFixed(2));
            const stepHigh = parseFloat((Math.max(stepOpen, stepClose) + Math.random() * 12.0).toFixed(2));
            const stepLow = parseFloat((Math.min(stepOpen, stepClose) - Math.random() * 12.0).toFixed(2));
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
        isSimulated = true;
        
        if (connectTimeoutId) clearTimeout(connectTimeoutId);
        
        console.log("Starting client-side Binance API simulation mode...");
        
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
            if (!isSimulated) return;
            const fakeLatency = Math.floor(Math.random() * 15) + 5; // 5ms to 20ms
            latencyValEl.textContent = `Latency: ${fakeLatency} ms`;
        }, 3000);
        simulationIntervals.push(latencyInterval);
        
        // Setup initial simulation variables
        let currentPrice = 68540.25;
        let startPrice = 67690.80; // for 24h calculations
        let dailyHigh = 69210.00;
        let dailyLow = 67840.50;
        let dailyVolume = 28452.18;
        let dailyQuoteVolume = 1949820300.00;
        
        // Helper to trigger UI ticker update
        function triggerTickerUpdate() {
            const priceChangeVal = currentPrice - startPrice;
            const priceChangePct = (priceChangeVal / startPrice) * 100;
            
            // Format mock data payload matching Binance ticker stream
            const tickerPayload = {
                stream: 'btcusdt@ticker',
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
            if (!isSimulated) return;
            
            // Random walk: BTC price fluctuations
            const isUp = Math.random() > 0.48; // Slight upward bias
            const delta = (Math.random() * 25.0) * (isUp ? 1 : -1);
            currentPrice += delta;
            
            // Update highs/lows
            if (currentPrice > dailyHigh) dailyHigh = currentPrice;
            if (currentPrice < dailyLow) dailyLow = currentPrice;
            
            // Update mock volumes
            dailyVolume += Math.random() * 0.05;
            dailyQuoteVolume += Math.random() * 0.05 * currentPrice;
            
            triggerTickerUpdate();
        }, 1500);
        simulationIntervals.push(tickerLoop);
        
        // 2. Trade Feed Loop (Random interval)
        function generateTrade() {
            if (!isSimulated) return;
            
            // Make trades fluctuate slightly around current price
            const isUp = Math.random() > 0.5;
            const tradePrice = currentPrice + (Math.random() * 5.0) * (isUp ? 1 : -1);
            const tradeSize = (Math.random() * 0.4) + 0.001; // 0.001 to 0.401 BTC
            const isBuyerMaker = Math.random() > 0.55; // 45% buys, 55% sells
            
            const tradePayload = {
                stream: 'btcusdt@trade',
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
        setTimeout(generateTrade, 500);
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

    // Initialize Chart, Timeframe Data, and Websocket
    initChart();
    fetchBinanceKlines();
    connectBinanceWS();
};

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}
