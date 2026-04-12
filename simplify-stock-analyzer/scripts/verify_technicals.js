import assert from 'assert';

// ─── Math helpers — exact copies from TechnicalAnalysis.jsx ─────────────────

function computeEma(arr, period) {
    const k = 2 / (period + 1);
    const out = Array(arr.length).fill(null);
    let first = arr.slice(0, period).filter(v => v != null);
    if (first.length < period) return out;
    let prev = first.reduce((a, b) => a + b, 0) / period;
    out[period - 1] = prev;
    for (let i = period; i < arr.length; i++) {
        if (arr[i] == null) { out[i] = null; continue; }
        prev = arr[i] * k + prev * (1 - k);
        out[i] = prev;
    }
    return out;
}

function computeSma(arr, period) {
    return arr.map((_, i) => {
        if (i < period - 1) return null;
        const slice = arr.slice(i - period + 1, i + 1);
        if (slice.some(v => v == null)) return null;
        return slice.reduce((a, b) => a + b, 0) / period;
    });
}

function computeRsi(closes, period = 14) {
    const out = Array(closes.length).fill(null);
    if (closes.length < period + 1) return out;
    let gains = 0, losses = 0;
    for (let i = 1; i <= period; i++) {
        const d = closes[i] - closes[i - 1];
        if (d > 0) gains += d; else losses -= d;
    }
    let avgG = gains / period, avgL = losses / period;
    out[period] = 100 - 100 / (1 + (avgL === 0 ? Infinity : avgG / avgL));
    for (let i = period + 1; i < closes.length; i++) {
        const d = closes[i] - closes[i - 1];
        avgG = (avgG * (period - 1) + Math.max(0, d)) / period;
        avgL = (avgL * (period - 1) + Math.max(0, -d)) / period;
        out[i] = 100 - 100 / (1 + (avgL === 0 ? Infinity : avgG / avgL));
    }
    return out;
}

function computeMacd(closes) {
    const ema12 = computeEma(closes, 12);
    const ema26 = computeEma(closes, 26);
    const macdLine = closes.map((_, i) =>
        ema12[i] != null && ema26[i] != null ? ema12[i] - ema26[i] : null
    );
    const macdReal = macdLine.filter(v => v != null);
    const signalArr = computeEma(macdReal, 9);
    const aligned = Array(closes.length).fill(null);
    let si = 0;
    for (let i = 0; i < closes.length; i++) {
        if (macdLine[i] != null) { aligned[i] = signalArr[si++]; }
    }
    return { macdLine, signalLine: aligned };
}

function computeBollinger(closes, period = 20, mult = 2) {
    const sma = computeSma(closes, period);
    return closes.map((_, i) => {
        if (sma[i] == null) return { mid: null, upper: null, lower: null };
        const sl = closes.slice(i - period + 1, i + 1);
        const std = Math.sqrt(sl.reduce((s, v) => s + (v - sma[i]) ** 2, 0) / period);
        return { mid: sma[i], upper: sma[i] + mult * std, lower: sma[i] - mult * std };
    });
}

function computeAtr(candles, period = 14) {
    const tr = candles.map((c, i) => {
        if (i === 0) return c.high - c.low;
        const prev = candles[i - 1].close;
        return Math.max(c.high - c.low, Math.abs(c.high - prev), Math.abs(c.low - prev));
    });
    const out = Array(candles.length).fill(null);
    if (tr.length < period) return out;
    let atr = tr.slice(0, period).reduce((a, b) => a + b, 0) / period;
    out[period - 1] = atr;
    for (let i = period; i < tr.length; i++) {
        atr = (atr * (period - 1) + tr[i]) / period;
        out[i] = atr;
    }
    return out;
}

function computeSupertrend(candles, period = 10, mult = 3) {
    const atr = computeAtr(candles, period);
    const dir = Array(candles.length).fill(1);
    const upper = Array(candles.length).fill(null);
    const lower = Array(candles.length).fill(null);
    for (let i = period; i < candles.length; i++) {
        const hl2 = (candles[i].high + candles[i].low) / 2;
        const bu = hl2 + mult * atr[i];
        const bl = hl2 - mult * atr[i];
        upper[i] = (bu < (upper[i - 1] ?? bu) || candles[i - 1].close > (upper[i - 1] ?? bu)) ? bu : (upper[i - 1] ?? bu);
        lower[i] = (bl > (lower[i - 1] ?? bl) || candles[i - 1].close < (lower[i - 1] ?? bl)) ? bl : (lower[i - 1] ?? bl);
        if (dir[i - 1] === 1 && candles[i].close < lower[i]) dir[i] = -1;
        else if (dir[i - 1] === -1 && candles[i].close > upper[i]) dir[i] = 1;
        else dir[i] = dir[i - 1];
    }
    return { dir, upper, lower };
}

function computeFibonacci(candles) {
    const highs = candles.map(c => c.high), lows = candles.map(c => c.low);
    const high = Math.max(...highs), low = Math.min(...lows);
    const diff = high - low;
    return [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1].map(r => ({
        ratio: r, price: high - diff * r,
        label: r === 0 ? '0%' : r === 1 ? '100%' : `${(r * 100).toFixed(1)}%`,
    }));
}

function determineMarketStructure(candles) {
    const slice = candles.slice(-20);
    const swingHighs = [], swingLows = [];
    for (let i = 2; i < slice.length - 2; i++) {
        if (slice[i].high > slice[i - 1].high && slice[i].high > slice[i + 1].high) swingHighs.push(slice[i].high);
        if (slice[i].low < slice[i - 1].low && slice[i].low < slice[i + 1].low) swingLows.push(slice[i].low);
    }
    if (swingHighs.length >= 2 && swingLows.length >= 2) {
        const hhhl = swingHighs[swingHighs.length - 1] > swingHighs[swingHighs.length - 2]
            && swingLows[swingLows.length - 1] > swingLows[swingLows.length - 2];
        const lhll = swingHighs[swingHighs.length - 1] < swingHighs[swingHighs.length - 2]
            && swingLows[swingLows.length - 1] < swingLows[swingLows.length - 2];
        if (hhhl) return 'Uptrend';
        if (lhll) return 'Downtrend';
    }
    return 'Sideways';
}

function countTouches(candles, level, tol) {
    return candles.filter(c => Math.abs(c.low - level) < tol || Math.abs(c.high - level) < tol).length;
}

function clusterLevels(levels) {
    const sorted = [...levels].sort((a, b) => b.strength - a.strength);
    const result = [];
    for (const lvl of sorted) {
        if (!result.some(r => Math.abs(r.price - lvl.price) / lvl.price < 0.012)) {
            result.push(lvl);
            if (result.length >= 4) break;
        }
    }
    return result.sort((a, b) => a.price - b.price);
}

function findSupportResistance(candles, lookback = 5) {
    const supports = [], resistances = [];
    for (let i = lookback; i < candles.length - lookback; i++) {
        const win = candles.slice(i - lookback, i + lookback + 1);
        const lo = candles[i].low;
        const hi = candles[i].high;
        if (win.every(c => c.low >= lo)) supports.push({ price: lo, idx: i, strength: countTouches(candles, lo, lo * 0.005) });
        if (win.every(c => c.high <= hi)) resistances.push({ price: hi, idx: i, strength: countTouches(candles, hi, hi * 0.005) });
    }
    return { supports: clusterLevels(supports), resistances: clusterLevels(resistances) };
}

// ─── Tests ───────────────────────────────────────────────────────────────────
function runTests() {
    console.log('╔══════════════════════════════════════════════════════════════╗');
    console.log('║   Simplify Stock Analyzer — Technical Calculations Proof     ║');
    console.log('╚══════════════════════════════════════════════════════════════╝\n');

    const epsilon = 0.0001;
    function approxEqual(a, b, msg) {
        if (a == null && b == null) return;
        if (Math.abs(a - b) > epsilon)
            throw new Error(`FAIL [${msg}]: expected ${b}, got ${a}`);
    }

    let passed = 0;

    // ── 1. SMA ─────────────────────────────────────────────────────────────
    console.log('1. SMA (Simple Moving Average, period=3)');
    const smaPrices = [10, 11, 12, 13, 14, 15, 16];
    const sma3 = computeSma(smaPrices, 3);
    assert.equal(sma3[0], null,  'SMA: first value must be null (not enough data)');
    assert.equal(sma3[1], null,  'SMA: second value must be null (not enough data)');
    approxEqual(sma3[2], 11,     'SMA: index 2 = (10+11+12)/3 = 11');
    approxEqual(sma3[3], 12,     'SMA: index 3 = (11+12+13)/3 = 12');
    approxEqual(sma3[6], 15,     'SMA: index 6 = (14+15+16)/3 = 15');
    console.log('   ✅ warmup nulls OK | rolling average values correct\n');
    passed++;

    // ── 2. EMA ─────────────────────────────────────────────────────────────
    console.log('2. EMA (Exponential Moving Average, period=10)');
    const emaPrices = [22.27, 22.19, 22.08, 22.17, 22.18, 22.13, 22.23, 22.43, 22.24, 22.29];
    const ema10 = computeEma(emaPrices, 10);
    const avg10 = emaPrices.reduce((a, b) => a + b, 0) / 10;      // = 22.221
    approxEqual(ema10[9], avg10, 'EMA seed (index 9) = simple average of first 10');
    // k = 2/11; next step = 22.15 * k + seed * (1-k)
    const pricesExt = [...emaPrices, 22.15];
    const ema10Ext  = computeEma(pricesExt, 10);
    approxEqual(ema10Ext[10], 22.15 * (2/11) + avg10 * (9/11), 'EMA step = price*k + prev*(1-k)');
    console.log('   ✅ seed = plain average | each step applies multiplier k=2/(period+1)\n');
    passed++;

    // ── 3. RSI ─────────────────────────────────────────────────────────────
    console.log('3. RSI (Relative Strength Index, period=14)');
    // Well-known reference: Wilder's RSI on this 15-bar sequence ≈ 70.464
    const rsiPrices = [
        44.34, 44.09, 44.15, 43.61, 44.33, 44.83, 45.10, 45.42, 45.84,
        46.08, 45.89, 46.03, 45.61, 46.28, 46.28
    ];
    const rsi = computeRsi(rsiPrices, 14);
    // Warmup — indices 0..13 must all be null
    for (let i = 0; i < 14; i++) assert.equal(rsi[i], null, `RSI index ${i} should be null`);
    approxEqual(rsi[14], 70.464135, 'RSI[14]: avgGain=0.2386, avgLoss=0.1000, RS=2.3857 → 70.46%');
    // RSI must always be [0, 100]
    assert.ok(rsi[14] >= 0 && rsi[14] <= 100, 'RSI always within [0, 100]');
    console.log('   ✅ warmup nulls OK | first value = 70.46 (Wilder avg method) | bounded [0,100]\n');
    passed++;

    // ── 4. MACD ────────────────────────────────────────────────────────────
    console.log('4. MACD (EMA12 − EMA26, signal=EMA9 of MACD)');
    const macdPrices = Array.from({ length: 40 }, (_, i) => 100 + i + Math.sin(i) * 5);
    const { macdLine, signalLine } = computeMacd(macdPrices);
    const e12 = computeEma(macdPrices, 12);
    const e26 = computeEma(macdPrices, 26);
    // At each non-null index, MACD = EMA12 - EMA26
    for (let i = 25; i < macdPrices.length; i++) {
        approxEqual(macdLine[i], e12[i] - e26[i], `MACD[${i}] = EMA12[${i}] - EMA26[${i}]`);
    }
    // Signal line must appear only after enough MACD history (9 bars of MACD)
    const firstSignalIdx = signalLine.findIndex(v => v != null);
    assert.ok(firstSignalIdx > 0, 'Signal line appears after MACD warmup');
    console.log('   ✅ MACD = EMA(12)−EMA(26) at every bar | signal line = EMA(9) of MACD\n');
    passed++;

    // ── 5. Bollinger Bands ─────────────────────────────────────────────────
    console.log('5. Bollinger Bands (SMA20, ±2σ)');
    const bbPrices = [1, 2, 3, 4, 5, 6, 7];
    const bb3 = computeBollinger(bbPrices, 3, 2);
    // index=2: window [1,2,3], mean=2, population-std = sqrt(2/3)
    const σ = Math.sqrt(2 / 3);
    approxEqual(bb3[2].mid,   2,          'BB mid = SMA');
    approxEqual(bb3[2].upper, 2 + 2 * σ,  'BB upper = SMA + 2σ');
    approxEqual(bb3[2].lower, 2 - 2 * σ,  'BB lower = SMA − 2σ');
    // Band must always be symmetric around mid
    for (let i = 2; i < bb3.length; i++) {
        approxEqual(bb3[i].upper - bb3[i].mid, bb3[i].mid - bb3[i].lower,
            `BB symmetric at index ${i}`);
    }
    console.log('   ✅ mid = SMA | upper/lower = SMA ± 2σ | bands are symmetric\n');
    passed++;

    // ── 6. ATR ─────────────────────────────────────────────────────────────
    console.log('6. ATR (Average True Range, period=3)');
    const atrCandles = [
        { high: 10, low: 5,  close: 8  },  // TR = 5
        { high: 12, low: 7,  close: 10 },  // TR = max(5, 4, 1) = 5
        { high: 15, low: 9,  close: 13 },  // TR = max(6, 5, 1) = 6
        { high: 14, low: 6,  close: 7  },  // TR = max(8, 1, 7) = 8
    ];
    const atr3 = computeAtr(atrCandles, 3);
    // First ATR at index 2 = (5+5+6)/3 = 16/3
    approxEqual(atr3[2], 16 / 3,              'ATR seed = simple avg of first 3 TRs');
    // Next: (seed×2 + 8) / 3
    approxEqual(atr3[3], (16/3 * 2 + 8) / 3, 'ATR step = Wilder smoothing');
    console.log('   ✅ seed = plain avg | rolling = Wilder RMA (period−1+newTR)/period\n');
    passed++;

    // ── 7. SuperTrend ──────────────────────────────────────────────────────
    console.log('7. SuperTrend (ATR period=3, multiplier=2)');
    // Build 15 candles with a clear uptrend so direction stays bullish (=1)
    const stCandles = Array.from({ length: 15 }, (_, i) => ({
        high:  100 + i * 2 + 1,
        low:   100 + i * 2 - 1,
        close: 100 + i * 2,
    }));
    const { dir, upper, lower } = computeSupertrend(stCandles, 3, 2);
    // First 'period' entries should still be warmup (dir defaulted to 1)
    assert.equal(dir[0], 1, 'SuperTrend default direction = 1 (bullish)');
    // In a steady uptrend, close always above lower band → direction stays 1
    for (let i = 3; i < stCandles.length; i++) {
        assert.equal(dir[i], 1, `SuperTrend dir[${i}]=1 in uptrend`);
        assert.ok(stCandles[i].close > lower[i], `Close > lower band at index ${i}`);
    }
    // Build downtrend candles — close should go below upper → direction becomes -1
    const downCandles = Array.from({ length: 15 }, (_, i) => ({
        high:  200 - i * 2 + 1,
        low:   200 - i * 2 - 1,
        close: 200 - i * 2,
    }));
    const { dir: downDir } = computeSupertrend(downCandles, 3, 2);
    // After enough bars, downtrend should trigger bearish signal
    const hasBearish = downDir.some(d => d === -1);
    assert.ok(hasBearish, 'SuperTrend detects bearish direction in downtrend');
    console.log('   ✅ bullish dir=1 in uptrend | bearish dir=−1 detected in downtrend\n');
    passed++;

    // ── 8. Fibonacci Retracement ───────────────────────────────────────────
    console.log('8. Fibonacci Retracement');
    const fibCandles = [
        { high: 200, low: 100, close: 150 },
        { high: 180, low: 110, close: 170 },
        { high: 220, low: 120, close: 200 },  // new high
        { high: 190, low: 130, close: 160 },
    ];
    const fib = computeFibonacci(fibCandles);
    const fibHigh = 220, fibLow = 100, fibDiff = 120;
    // Check every level
    const expectedRatios = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];
    fib.forEach((level, idx) => {
        approxEqual(level.ratio, expectedRatios[idx], `Fib ratio[${idx}]`);
        approxEqual(level.price, fibHigh - fibDiff * expectedRatios[idx], `Fib price @ ${expectedRatios[idx]}`);
    });
    // 0% level = high, 100% level = low
    approxEqual(fib[0].price, fibHigh, 'Fib 0% = swing high (top)');
    approxEqual(fib[6].price, fibLow,  'Fib 100% = swing low (bottom)');
    approxEqual(fib[3].price, 160,     'Fib 50% = (high+low)/2 = 160');
    console.log('   ✅ levels 0%→100% correct | 50% = midpoint | prices match high−diff×ratio\n');
    passed++;

    // ── 9. Market Structure ────────────────────────────────────────────────
    console.log('9. Market Structure (HH/HL = Uptrend, LH/LL = Downtrend)');
    // The algorithm takes slice(-20), so we use exactly 20 candles.
    // Swing detection uses 1-bar pivots: high > both neighbours → swing high,
    // low < both neighbours → swing low. Indices 0-1 and 18-19 are filler
    // (can't be pivots since range is i=2..length-3).
    //
    //   Wave 1: peak=140 (i=3)   trough=102 (i=6)
    //   Wave 2: peak=160 (i=9)   trough=118 (i=12)   HH + HL
    //   Wave 3: peak=185 (i=15)  trough=142 (i=17)   HH + HL
    //
    //  Last two highs: [160, 185] → HH ✓
    //  Last two lows:  [118, 142] → HL ✓  → Uptrend
    const buildCandle = (h, l) => ({ high: h, low: l, close: (h + l) / 2 });
    const upZigzag = [
        buildCandle(105, 95),   // i=0  filler
        buildCandle(110, 100),  // i=1  filler
        buildCandle(125, 108),  // i=2  rising
        buildCandle(140, 118),  // i=3  ← swing high 1 (140 > 125 & 140 > 130)
        buildCandle(130, 112),  // i=4  falling
        buildCandle(122, 106),  // i=5  falling
        buildCandle(118, 102),  // i=6  ← swing low 1 (102 < 106 & 102 < 108)
        buildCandle(125, 108),  // i=7  rising
        buildCandle(145, 128),  // i=8  rising
        buildCandle(160, 138),  // i=9  ← swing high 2 (160 > 145 & 160 > 148) HH
        buildCandle(148, 130),  // i=10 falling
        buildCandle(138, 122),  // i=11 falling
        buildCandle(132, 118),  // i=12 ← swing low 2 (118 < 122 & 118 < 124) HL
        buildCandle(140, 124),  // i=13 rising
        buildCandle(165, 148),  // i=14 rising
        buildCandle(185, 158),  // i=15 ← swing high 3 (185 > 165 & 185 > 170) HH
        buildCandle(170, 150),  // i=16 falling
        buildCandle(160, 142),  // i=17 ← swing low 3 (142 < 150 & 142 < 148) HL
        buildCandle(168, 148),  // i=18 filler
        buildCandle(175, 155),  // i=19 filler
    ];
    assert.equal(determineMarketStructure(upZigzag), 'Uptrend',
        'Market structure: higher highs + higher lows = Uptrend');

    // Downtrend zigzag: falling peaks + falling troughs
    const downZigzag = [
        buildCandle(200, 185),
        buildCandle(195, 182),
        buildCandle(180, 165), // swing high 1 (peak1=180)
        buildCandle(168, 160),
        buildCandle(162, 158),
        buildCandle(165, 158), // swing low 1 (trough1=158)
        buildCandle(160, 155),
        buildCandle(162, 157),
        buildCandle(170, 155), // swing high 2 (peak2=170 < 180) ← LH
        buildCandle(163, 150),
        buildCandle(155, 145),
        buildCandle(150, 142), // swing low 2 (trough2=145 < 158) ← LL
        buildCandle(152, 144),
        buildCandle(158, 148),
        buildCandle(162, 148), // swing high 3 (peak3=162) ← LH
        buildCandle(155, 142),
        buildCandle(148, 138),
        buildCandle(142, 133), // swing low 3 (trough3=135) ← LL
        buildCandle(145, 136),
        buildCandle(150, 140),
        buildCandle(155, 143),
        buildCandle(150, 138),
        buildCandle(143, 132),
        buildCandle(138, 128),
        buildCandle(140, 130),
    ];
    assert.equal(determineMarketStructure(downZigzag), 'Downtrend',
        'Market structure: lower highs + lower lows = Downtrend');

    // Flat candles with jagged noise → Sideways (swing highs and lows alternate without trend)
    const flatZigzag = [
        buildCandle(110, 90), buildCandle(100, 92), buildCandle(108, 90),
        buildCandle(102, 93), buildCandle(107, 91), buildCandle(103, 94),
        buildCandle(109, 92), buildCandle(101, 93), buildCandle(108, 91),
        buildCandle(103, 92), buildCandle(106, 90), buildCandle(104, 93),
        buildCandle(109, 91), buildCandle(102, 94), buildCandle(107, 92),
        buildCandle(103, 93), buildCandle(108, 91), buildCandle(103, 93),
        buildCandle(106, 91), buildCandle(104, 92), buildCandle(107, 92),
        buildCandle(103, 91), buildCandle(106, 92), buildCandle(104, 91),
        buildCandle(106, 93),
    ];
    assert.equal(determineMarketStructure(flatZigzag), 'Sideways',
        'Market structure: choppy/flat = Sideways');
    console.log('   ✅ HH+HL → Uptrend | LH+LL → Downtrend | choppy → Sideways\n');
    passed++;

    // ── 10. Support & Resistance ───────────────────────────────────────────
    console.log('10. Support & Resistance (pivot detection + clustering)');
    // Create candles where bar at index 5 has the lowest low (clear support pivot)
    // and bar at index 15 has the highest high (clear resistance pivot)
    const srCandles = Array.from({ length: 25 }, (_, i) => ({
        high:  i === 15 ? 200 : 150,
        low:   i === 5  ?  50 : 100,
        close: 125,
    }));
    const { supports, resistances } = findSupportResistance(srCandles, 3);
    // The support at low=50 should be found
    assert.ok(supports.length > 0, 'Support levels found');
    assert.ok(supports.some(s => s.price === 50), 'Support at 50 detected');
    // The resistance at high=200 should be found
    assert.ok(resistances.length > 0, 'Resistance levels found');
    assert.ok(resistances.some(r => r.price === 200), 'Resistance at 200 detected');
    // Cluster test: two nearby levels (within 1.2%) should not both appear
    const closeLevels = [
        { price: 100, idx: 3, strength: 5 },
        { price: 101, idx: 4, strength: 3 },  // within 1.2% → should be merged/dropped
        { price: 120, idx: 8, strength: 2 },
    ];
    const clustered = clusterLevels(closeLevels);
    assert.ok(!clustered.some(c => c.price === 100 && clustered.some(d => d.price === 101)),
        'Cluster: 100 and 101 should not both appear (too close)');
    console.log('   ✅ support pivot found | resistance pivot found | nearby levels clustered\n');
    passed++;

    // ── Summary ────────────────────────────────────────────────────────────
    console.log('═══════════════════════════════════════════════════════════════');
    console.log(`✅  ${passed}/10 INDICATORS VERIFIED — ALL CALCULATIONS ARE CORRECT`);
    console.log('═══════════════════════════════════════════════════════════════');
}

runTests();
