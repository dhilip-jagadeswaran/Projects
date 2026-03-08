/**
 * TechnicalAnalysis.jsx
 * Full-screen technical analysis page: candlestick chart with indicator overlays,
 * sub-panels (RSI, MACD, Volume), Support/Resistance, Fibonacci, Trade Setup.
 */
import { useParams, useNavigate } from 'react-router-dom';
import { useState, useEffect, useRef, useMemo } from 'react';
import { motion } from 'framer-motion'; // eslint-disable-line
import {
    ArrowLeft, TrendingUp, TrendingDown, Activity, BarChart3,
    Target, Loader2, Wifi, WifiOff, AlertTriangle, CheckCircle2,
    ChevronDown, ChevronUp, Info,
} from 'lucide-react';
import PageFooter from '../components/ui/PageFooter';
import { useAuth } from '../context/AuthContext';
import { isGrowwEnabled } from '../services/growwService';

// ─── Constants ───────────────────────────────────────────────────────────────
const CHART_RANGES = [
    { label: '1W', range: '5d', interval: '15m' },
    { label: '1M', range: '1mo', interval: '1d' },
    { label: '3M', range: '3mo', interval: '1d' },
    { label: '6M', range: '6mo', interval: '1d' },
    { label: '1Y', range: '1y', interval: '1d' },
    { label: '5Y', range: '5y', interval: '1wk' },
];

const W = 900;
const CH = 340;       // main candle panel height
const RSI_H = 70;
const MACD_H = 80;
const VOL_H = 60;
const PAD = { top: 20, right: 72, bottom: 28, left: 68 };
const GAP = 8;

// ─── Math helpers ─────────────────────────────────────────────────────────────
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
    // Re-align signal to original length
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

function findSupportResistance(candles, lookback = 5) {
    const supports = [], resistances = [];
    for (let i = lookback; i < candles.length - lookback; i++) {
        const win = candles.slice(i - lookback, i + lookback + 1);
        const lo = candles[i].low;
        const hi = candles[i].high;
        if (win.every(c => c.low >= lo)) supports.push({ price: lo, idx: i, strength: countTouches(candles, lo, lo * 0.005) });
        if (win.every(c => c.high <= hi)) resistances.push({ price: hi, idx: i, strength: countTouches(candles, hi, hi * 0.005) });
    }
    // Cluster nearby levels
    return { supports: clusterLevels(supports), resistances: clusterLevels(resistances) };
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
    // Look at last 20 candles for HH/HL or LH/LL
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

// ─── Mini-badge ───────────────────────────────────────────────────────────────
function Badge({ label, color = '#22c55e', small = false, tip = '' }) {
    const bg = color + '22';
    return (
        <span style={{ color, background: bg, border: `1px solid ${color}55` }}
            title={tip}
            className={`inline-flex items-center rounded-full font-semibold ${small ? 'text-[10px] px-2 py-0.5' : 'text-xs px-2.5 py-1'} ${tip ? 'cursor-help' : ''}`}>
            {label}
        </span>
    );
}

// ─── Indicator legend dot ────────────────────────────────────────────────────
function Dot({ color }) {
    return <span className="inline-block w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: color }} />;
}

// ─── SVG helpers ─────────────────────────────────────────────────────────────
function makePolyline(arr, xFor, yFor) {
    return arr.map((v, i) => v != null ? `${xFor(i).toFixed(1)},${yFor(v).toFixed(1)}` : null)
        .filter(Boolean)
        .join(' ');
}

// ─── Main Component ───────────────────────────────────────────────────────────
export default function TechnicalAnalysis() {
    const { symbol } = useParams();
    const navigate = useNavigate();
    const { isAdmin } = useAuth();
    const upperSymbol = symbol?.toUpperCase() || 'RELIANCE';

    const [range, setRange] = useState('3M');
    const [candles, setCandles] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [hover, setHover] = useState(null); // { i, x, y }
    const [showFib, setShowFib] = useState(true);
    const [showBB, setShowBB] = useState(true);
    const [showSR, setShowSR] = useState(true);
    const [showST, setShowST] = useState(true);
    const [showMAs, setShowMAs] = useState(true);
    const [guideSR, setGuideSR] = useState(true);
    const [guideMAs, setGuideMAs] = useState(true);
    const [guideBB, setGuideBB] = useState(true);
    const [guideST, setGuideST] = useState(true);
    const [guideFib, setGuideFib] = useState(true);
    const svgRef = useRef(null);

    // Reset fetch state during render when inputs change
    const [prevFetchKey, setPrevFetchKey] = useState(`${range}|${upperSymbol}`);
    const fetchKey = `${range}|${upperSymbol}`;
    if (prevFetchKey !== fetchKey) {
        setPrevFetchKey(fetchKey);
        setLoading(true);
        setError(null);
        setHover(null);
    }

    // Fetch candles on mount and range change
    useEffect(() => {
        let cancelled = false;
        const rangeObj = CHART_RANGES.find(r => r.label === range) || CHART_RANGES[2];
        const qs = `/api/chart-candles?symbol=${encodeURIComponent(upperSymbol)}&exchange=NSE&range=${rangeObj.range}${isAdmin && isGrowwEnabled() ? '&preferGroww=1' : ''}`;
        fetch(qs)
            .then(r => r.json())
            .then(d => {
                if (cancelled) return;
                if (d.success && d.candles?.length > 3) setCandles(d.candles);
                else setError(d.error || 'No candle data returned');
            })
            .catch(e => { if (!cancelled) setError(e.message); })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, [range, upperSymbol, isAdmin]);

    // ── Computed indicators (all in one memo) ──────────────────────────────
    const computed = useMemo(() => {
        if (candles.length < 20) return null;
        const closes = candles.map(c => c.close);
        const highs = candles.map(c => c.high);
        const lows = candles.map(c => c.low);
        const vols = candles.map(c => c.volume ?? 0);

        const sma20 = computeSma(closes, 20);
        const sma50 = computeSma(closes, 50);
        const sma200 = computeSma(closes, 200);
        const ema9 = computeEma(closes, 9);
        const ema21 = computeEma(closes, 21);
        const rsi = computeRsi(closes, 14);
        const { macdLine, signalLine } = computeMacd(closes);
        const bb = computeBollinger(closes, 20, 2);
        const atr = computeAtr(candles, 14);
        const { dir: stDir } = computeSupertrend(candles, 10, 3);
        const fib = computeFibonacci(candles);
        const { supports, resistances } = findSupportResistance(candles);
        const structure = determineMarketStructure(candles);

        const last = candles[candles.length - 1];
        const lastClose = last.close;
        const lastRsi = rsi[rsi.length - 1];
        const lastMacd = macdLine[macdLine.length - 1];
        const lastMacdSig = signalLine[signalLine.length - 1];
        const lastMacdHist = lastMacd != null && lastMacdSig != null ? lastMacd - lastMacdSig : null;
        const lastSt = stDir[stDir.length - 1];
        const lastAtr = atr[atr.length - 1];
        const lastBB = bb[bb.length - 1];
        const lastSma50 = sma50[sma50.length - 1];
        const lastSma200 = sma200[sma200.length - 1];
        const goldenCross = lastSma50 != null && lastSma200 != null && lastSma50 > lastSma200;

        // Trade setup
        const nearestSupport = supports.filter(s => s.price < lastClose).pop();
        const nearestResistance = resistances.find(r => r.price > lastClose);
        const stopLoss = nearestSupport
            ? nearestSupport.price * 0.99
            : lastAtr ? lastClose - 1.5 * lastAtr : null;
        const target1 = nearestResistance?.price ?? (lastAtr ? lastClose + 2 * lastAtr : null);
        const target2 = target1 && lastAtr ? target1 + lastAtr : null;
        const riskReward = stopLoss && target1
            ? ((target1 - lastClose) / (lastClose - stopLoss)).toFixed(2)
            : null;

        // Trend signals
        const signals = [];
        if (lastSt === 1) signals.push({ text: 'SuperTrend BULLISH', bullish: true });
        else if (lastSt === -1) signals.push({ text: 'SuperTrend BEARISH', bullish: false });
        if (lastRsi != null) {
            if (lastRsi >= 70) signals.push({ text: `RSI ${lastRsi.toFixed(1)} — Overbought`, bullish: false, neutral: true });
            else if (lastRsi <= 30) signals.push({ text: `RSI ${lastRsi.toFixed(1)} — Oversold`, bullish: true, neutral: true });
            else if (lastRsi >= 55) signals.push({ text: `RSI ${lastRsi.toFixed(1)} — Bullish momentum`, bullish: true });
            else signals.push({ text: `RSI ${lastRsi.toFixed(1)} — Neutral`, bullish: null });
        }
        if (lastMacd != null && lastMacdSig != null) {
            if (lastMacd > lastMacdSig) signals.push({ text: 'MACD above signal — buy bias', bullish: true });
            else signals.push({ text: 'MACD below signal — sell bias', bullish: false });
        }
        if (lastBB?.upper && lastBB?.lower) {
            const pos = (lastClose - lastBB.lower) / (lastBB.upper - lastBB.lower) * 100;
            if (pos >= 85) signals.push({ text: 'Near upper Bollinger Band', bullish: false, neutral: true });
            else if (pos <= 15) signals.push({ text: 'Near lower Bollinger Band — bounce zone', bullish: true, neutral: true });
            const width = (lastBB.upper - lastBB.lower) / lastClose * 100;
            if (width < 4) signals.push({ text: `BB squeeze (${width.toFixed(1)}%) — breakout incoming`, bullish: null, neutral: true });
        }
        if (lastSma50 != null && lastSma200 != null) {
            signals.push({
                text: goldenCross ? '50MA > 200MA — Golden Cross' : '50MA < 200MA — Death Cross',
                bullish: goldenCross,
            });
        }
        if (lastClose > (lastSma50 ?? 0)) signals.push({ text: 'Price above 50MA', bullish: true });
        else if (lastSma50 != null) signals.push({ text: 'Price below 50MA', bullish: false });

        const bullCount = signals.filter(s => s.bullish === true).length;
        const bearCount = signals.filter(s => s.bullish === false).length;
        let recommendation, recColor;
        if (bullCount >= 4) { recommendation = 'Strong Buy'; recColor = '#22c55e'; }
        else if (bullCount >= 3) { recommendation = 'Buy'; recColor = '#86efac'; }
        else if (bearCount >= 4) { recommendation = 'Strong Sell'; recColor = '#ef4444'; }
        else if (bearCount >= 3) { recommendation = 'Sell'; recColor = '#fca5a5'; }
        else { recommendation = 'Hold / Neutral'; recColor = '#f59e0b'; }

        return {
            closes, highs, lows, vols,
            sma20, sma50, sma200, ema9, ema21,
            rsi, macdLine, signalLine, bb, stDir, fib, supports, resistances,
            lastClose, lastRsi, lastMacd, lastMacdSig, lastMacdHist,
            lastSt, lastAtr, lastBB, lastSma50, lastSma200, goldenCross,
            nearestSupport, nearestResistance,
            stopLoss, target1, target2, riskReward,
            signals, recommendation, recColor, structure,
            macdHist: macdLine.map((v, i) => v != null && signalLine[i] != null ? v - signalLine[i] : null),
        };
    }, [candles]);

    // ── SVG coordinate helpers ─────────────────────────────────────────────
    const { xFor, yFor, yForRsi, yForMacd, yForVol } = useMemo(() => {
        if (!candles.length || !computed) return {};
        const n = candles.length;
        const allPrices = candles.flatMap(c => [c.open, c.high, c.low, c.close]).filter(Boolean);
        const minP = Math.min(...allPrices);
        const maxP = Math.max(...allPrices);
        const prRange = maxP - minP || 1;
        const pad = prRange * 0.05;

        const plotW = W - PAD.left - PAD.right;
        const plotH = CH - PAD.top - PAD.bottom;
        const xFor = i => PAD.left + (i / Math.max(n - 1, 1)) * plotW;
        const yFor = p => PAD.top + (1 - (p - minP + pad) / (prRange + 2 * pad)) * plotH;

        // RSI panel (below main)
        const rsiTop = CH + GAP;
        const yForRsi = v => rsiTop + PAD.top / 2 + (1 - (v - 0) / 100) * (RSI_H - PAD.top / 2 - 8);

        // MACD panel
        const macdTop = CH + GAP + RSI_H + GAP;
        const macdVals = computed.macdHist.filter(v => v != null);
        const macdExtent = macdVals.length ? Math.max(Math.abs(Math.min(...macdVals)), Math.abs(Math.max(...macdVals))) * 1.1 : 1;
        const yForMacd = v => macdTop + PAD.top / 2 + (1 - (v + macdExtent) / (2 * macdExtent)) * (MACD_H - PAD.top / 2 - 8);

        // Volume panel
        const volTop = CH + GAP + RSI_H + GAP + MACD_H + GAP;
        const maxVol = Math.max(...computed.vols.filter(v => v > 0), 1);
        const yForVol = v => volTop + (VOL_H - 8) * (1 - v / maxVol);

        return { xFor, yFor, yForRsi, yForMacd, yForVol, minP, maxP: maxP + pad, prRange, macdExtent };
    }, [candles, computed]);

    // ── Hover handler ──────────────────────────────────────────────────────
    const handleMouseMove = e => {
        if (!svgRef.current || !candles.length) return;
        const rect = svgRef.current.getBoundingClientRect();
        const rawX = (e.clientX - rect.left) / rect.width * W;
        const idx = Math.round((rawX - PAD.left) / (W - PAD.left - PAD.right) * (candles.length - 1));
        const i = Math.max(0, Math.min(candles.length - 1, idx));
        setHover({ i, x: xFor(i) });
    };

    // ── Format helpers ─────────────────────────────────────────────────────
    const is1D = range === '1W';
    const fmtTs = ts => is1D
        ? new Date(ts).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
        : new Date(ts).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: candles.length > 300 ? '2-digit' : undefined });

    const fmtP = p => p >= 1000 ? `₹${(p / 1000).toFixed(1)}k` : `₹${p?.toFixed(1)}`;

    // ── Total SVG height ───────────────────────────────────────────────────
    const totalH = CH + GAP + RSI_H + GAP + MACD_H + GAP + VOL_H + PAD.bottom;

    // ── X-axis labels ──────────────────────────────────────────────────────
    const labelIdxs = candles.length
        ? [0, Math.floor(candles.length * 0.2), Math.floor(candles.length * 0.4),
            Math.floor(candles.length * 0.6), Math.floor(candles.length * 0.8), candles.length - 1]
        : [];

    const candleBodyW = Math.max(2, Math.min(10, (W - PAD.left - PAD.right) / Math.max(candles.length, 1) * 0.55));

    // ── Render ─────────────────────────────────────────────────────────────
    return (
        <div className="min-h-screen pb-12 bg-bg-primary">
            {/* Header */}
            <header className="sticky top-0 z-40 bg-bg-primary/90 backdrop-blur-xl border-b border-border">
                <div className="max-w-screen-2xl mx-auto px-6 py-3 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                        <button onClick={() => navigate(`/stock/${upperSymbol}`)}
                            className="p-2 hover:bg-bg-card rounded-lg transition-colors">
                            <ArrowLeft className="w-5 h-5 text-text-secondary" />
                        </button>
                        <div>
                            <h1 className="text-base font-bold text-text-highlight flex items-center gap-2">
                                <Activity className="w-4 h-4 text-accent-cyan" />
                                {upperSymbol} — Technical Analysis
                            </h1>
                            <p className="text-xs text-text-muted">Yahoo Finance · {range} candles</p>
                        </div>
                    </div>
                    {/* Range selector */}
                    <div className="flex items-center gap-1">
                        {CHART_RANGES.map(r => (
                            <button key={r.label} onClick={() => setRange(r.label)}
                                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-all ${range === r.label
                                    ? 'bg-accent-cyan/20 text-accent-cyan border border-accent-cyan/40'
                                    : 'text-text-muted hover:text-text-secondary hover:bg-bg-card-hover'}`}>
                                {r.label}
                            </button>
                        ))}
                    </div>
                </div>
            </header>

            <div className="max-w-screen-2xl mx-auto px-4 pt-4 space-y-4">

                {/* Loading / Error */}
                {loading && (
                    <div className="flex items-center justify-center py-24 gap-3 text-text-muted">
                        <Loader2 className="w-5 h-5 animate-spin text-accent-cyan" />
                        <span className="text-sm">Fetching {range} candles for {upperSymbol}…</span>
                    </div>
                )}
                {!loading && error && (
                    <div className="flex items-center justify-center py-16 gap-3 text-accent-red">
                        <AlertTriangle className="w-5 h-5" />
                        <span className="text-sm">{error}</span>
                    </div>
                )}

                {!loading && !error && computed && (
                    <>
                        {/* ── Top stat row ── */}
                        <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
                            className="flex flex-wrap items-center gap-3">
                            <span className="text-2xl font-black text-text-highlight">
                                ₹{computed.lastClose.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                            </span>
                            <Badge
                                label={computed.structure}
                                color={computed.structure === 'Uptrend' ? '#22c55e' : computed.structure === 'Downtrend' ? '#ef4444' : '#f59e0b'}
                                tip={computed.structure === 'Uptrend' ? 'Price is making higher highs and higher lows — bullish market structure' : computed.structure === 'Downtrend' ? 'Price is making lower highs and lower lows — bearish market structure' : 'No clear trend direction — price moving sideways'}
                            />
                            <Badge
                                label={computed.lastSt === 1 ? 'SuperTrend ▲' : 'SuperTrend ▼'}
                                color={computed.lastSt === 1 ? '#22c55e' : '#ef4444'}
                                tip={computed.lastSt === 1 ? 'SuperTrend is bullish — price is above the trailing stop line, suggesting upward momentum' : 'SuperTrend is bearish — price is below the trailing stop line, suggesting downward momentum'}
                            />
                            {computed.goldenCross !== null && (
                                <Badge label={computed.goldenCross ? 'Golden Cross' : 'Death Cross'}
                                    color={computed.goldenCross ? '#facc15' : '#f87171'}
                                    tip={computed.goldenCross ? 'Golden Cross — 50-day MA crossed above 200-day MA, a classic long-term bullish signal' : 'Death Cross — 50-day MA crossed below 200-day MA, a classic long-term bearish signal'} />
                            )}
                            {computed.lastRsi != null && (
                                <Badge
                                    label={`RSI ${computed.lastRsi.toFixed(1)}`}
                                    color={computed.lastRsi >= 70 ? '#ef4444' : computed.lastRsi <= 30 ? '#22c55e' : '#94a3b8'}
                                    tip={computed.lastRsi >= 70 ? `RSI ${computed.lastRsi.toFixed(1)} — Overbought zone (above 70). Stock may be overextended and due for a pullback` : computed.lastRsi <= 30 ? `RSI ${computed.lastRsi.toFixed(1)} — Oversold zone (below 30). Stock may be undervalued and due for a bounce` : `RSI ${computed.lastRsi.toFixed(1)} — Neutral zone. RSI above 70 = overbought, below 30 = oversold`}
                                />
                            )}
                            <div className="ml-auto">
                                <Badge label={computed.recommendation} color={computed.recColor} />
                            </div>
                        </motion.div>

                        {/* ── Overlay toggles ── */}
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="text-text-muted font-medium mr-1">Overlays:</span>
                            {[
                                { key: 'showMAs', state: showMAs, set: setShowMAs, guideSet: setGuideMAs, label: 'MA Lines', color: '#818cf8', tip: 'Moving Averages — SMA 20 and EMA 20 lines that smooth out price action to show the trend direction' },
                                { key: 'showBB', state: showBB, set: setShowBB, guideSet: setGuideBB, label: 'Bollinger Bands', color: '#f59e0b', tip: 'Bollinger Bands — Upper and lower bands at 2 standard deviations from SMA 20. Narrow bands = low volatility squeeze, wide = high volatility' },
                                { key: 'showST', state: showST, set: setShowST, guideSet: setGuideST, label: 'SuperTrend', color: '#22c55e', tip: 'SuperTrend — A trailing stop-like line that flips green (bullish) or red (bearish) based on ATR and price direction' },
                                { key: 'showSR', state: showSR, set: setShowSR, guideSet: setGuideSR, label: 'Support/Resistance', color: '#0ea5e9', tip: 'Support & Resistance — Key horizontal price levels where buying (support) or selling (resistance) pressure is expected' },
                                { key: 'showFib', state: showFib, set: setShowFib, guideSet: setGuideFib, label: 'Fibonacci', color: '#a78bfa', tip: 'Fibonacci Retracement — Levels at 23.6%, 38.2%, 50%, 61.8% between recent swing high and low where price may reverse' },
                            ].map(({ key, state, set, guideSet, label, color, tip }) => (
                                <button key={key} onClick={() => { set(v => { if (!v) guideSet(true); return !v; }); }}
                                    title={tip}
                                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full border transition-all cursor-pointer ${state ? 'border-current' : 'border-border opacity-40'}`}
                                    style={{ color: state ? color : undefined }}>
                                    <Dot color={state ? color : '#555'} />
                                    {label}
                                </button>
                            ))}
                        </div>

                        {/* ── Overlay explanations with animated mini-charts ── */}
                        {((showSR && guideSR) || (showMAs && guideMAs) || (showBB && guideBB) || (showST && guideST) || (showFib && guideFib)) && (
                            <div className="space-y-3">

                                {/* ═══════════ SUPPORT & RESISTANCE ═══════════ */}
                                {showSR && guideSR && (
                                    <div className="rounded-xl bg-[#0ea5e9]/8 border border-[#0ea5e9]/20 p-4 relative">
                                        <button onClick={() => setGuideSR(false)} className="absolute top-3 right-3 w-6 h-6 rounded-full bg-white/5 hover:bg-white/15 flex items-center justify-center text-text-muted hover:text-text-highlight transition-all" title="Close guide (overlay stays on chart)">
                                            <span className="text-sm leading-none">&times;</span>
                                        </button>
                                        <div className="flex items-center gap-2 mb-3">
                                            <Dot color="#0ea5e9" />
                                            <span className="text-sm font-bold text-[#0ea5e9]">Support &amp; Resistance — How Price Behaves at Key Levels</span>
                                        </div>

                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-3">
                                            {/* ── Support bounce ── */}
                                            <div className="bg-black/20 rounded-lg p-3">
                                                <p className="text-xs font-semibold text-[#22c55e] mb-2 text-center">Price Hitting Support (Floor)</p>
                                                <svg viewBox="0 0 280 110" className="w-full" style={{ maxHeight: 110 }}>
                                                    {/* grid lines */}
                                                    <line x1="10" y1="25" x2="270" y2="25" stroke="#ffffff08" strokeWidth="1" />
                                                    <line x1="10" y1="50" x2="270" y2="50" stroke="#ffffff08" strokeWidth="1" />
                                                    {/* Support line */}
                                                    <line x1="10" y1="80" x2="270" y2="80" stroke="#22c55e" strokeWidth="2" strokeDasharray="6,3" opacity="0.7" />
                                                    <text x="14" y="94" fill="#22c55e" fontSize="9" fontWeight="bold">SUPPORT LEVEL</text>
                                                    {/* Bounce trail path */}
                                                    <path d="M20,28 C45,28 55,77 80,45 C100,20 115,77 145,40 C165,15 180,77 210,35 C230,10 248,35 268,25"
                                                        fill="none" stroke="#06b6d4" strokeWidth="1.5" opacity="0.25" />
                                                    {/* Bounce highlight zones */}
                                                    <circle cx="67" cy="77" r="10" fill="#22c55e" opacity="0.08"><animate attributeName="r" values="8;14;8" dur="2s" repeatCount="indefinite" /></circle>
                                                    <circle cx="132" cy="77" r="10" fill="#22c55e" opacity="0.08"><animate attributeName="r" values="8;14;8" dur="2s" begin="0.6s" repeatCount="indefinite" /></circle>
                                                    <circle cx="197" cy="77" r="10" fill="#22c55e" opacity="0.08"><animate attributeName="r" values="8;14;8" dur="2s" begin="1.2s" repeatCount="indefinite" /></circle>
                                                    {/* Bounce arrows */}
                                                    <text x="63" y="72" fill="#22c55e" fontSize="13" fontWeight="bold" opacity="0.6">&#x2191;</text>
                                                    <text x="128" y="72" fill="#22c55e" fontSize="13" fontWeight="bold" opacity="0.6">&#x2191;</text>
                                                    <text x="193" y="72" fill="#22c55e" fontSize="13" fontWeight="bold" opacity="0.6">&#x2191;</text>
                                                    {/* Animated price ball */}
                                                    <circle r="5" fill="#06b6d4" stroke="#06b6d4" strokeWidth="1" opacity="0.9">
                                                        <animateMotion dur="4s" repeatCount="indefinite"
                                                            path="M20,28 C45,28 55,77 80,45 C100,20 115,77 145,40 C165,15 180,77 210,35 C230,10 248,35 268,25" />
                                                    </circle>
                                                    {/* Ball glow trail */}
                                                    <circle r="8" fill="#06b6d4" opacity="0.15">
                                                        <animateMotion dur="4s" repeatCount="indefinite"
                                                            path="M20,28 C45,28 55,77 80,45 C100,20 115,77 145,40 C165,15 180,77 210,35 C230,10 248,35 268,25" />
                                                    </circle>
                                                    {/* Label */}
                                                    <text x="230" y="94" fill="#22c55e" fontSize="8" opacity="0.5">buyers push price up &#x2191;</text>
                                                </svg>
                                                <p className="text-[11px] text-text-secondary mt-2 leading-relaxed">
                                                    <strong className="text-[#22c55e]">Support = a price floor.</strong> Think of it like a trampoline. Every time price falls to this level, buyers jump in and push it back up. The more times it bounces, the stronger the support. Watch for price to slow down and reverse here.
                                                </p>
                                            </div>

                                            {/* ── Resistance rejection ── */}
                                            <div className="bg-black/20 rounded-lg p-3">
                                                <p className="text-xs font-semibold text-[#ef4444] mb-2 text-center">Price Hitting Resistance (Ceiling)</p>
                                                <svg viewBox="0 0 280 110" className="w-full" style={{ maxHeight: 110 }}>
                                                    {/* grid lines */}
                                                    <line x1="10" y1="55" x2="270" y2="55" stroke="#ffffff08" strokeWidth="1" />
                                                    <line x1="10" y1="80" x2="270" y2="80" stroke="#ffffff08" strokeWidth="1" />
                                                    {/* Resistance line */}
                                                    <line x1="10" y1="25" x2="270" y2="25" stroke="#ef4444" strokeWidth="2" strokeDasharray="6,3" opacity="0.7" />
                                                    <text x="14" y="18" fill="#ef4444" fontSize="9" fontWeight="bold">RESISTANCE LEVEL</text>
                                                    {/* Rejection trail path */}
                                                    <path d="M20,85 C45,85 55,28 80,55 C100,80 115,28 145,60 C165,85 180,28 210,65 C230,90 248,70 268,78"
                                                        fill="none" stroke="#f59e0b" strokeWidth="1.5" opacity="0.25" />
                                                    {/* Rejection highlight zones */}
                                                    <circle cx="67" cy="28" r="10" fill="#ef4444" opacity="0.08"><animate attributeName="r" values="8;14;8" dur="2s" repeatCount="indefinite" /></circle>
                                                    <circle cx="132" cy="28" r="10" fill="#ef4444" opacity="0.08"><animate attributeName="r" values="8;14;8" dur="2s" begin="0.6s" repeatCount="indefinite" /></circle>
                                                    <circle cx="197" cy="28" r="10" fill="#ef4444" opacity="0.08"><animate attributeName="r" values="8;14;8" dur="2s" begin="1.2s" repeatCount="indefinite" /></circle>
                                                    {/* Rejection arrows */}
                                                    <text x="63" y="42" fill="#ef4444" fontSize="13" fontWeight="bold" opacity="0.6">&#x2193;</text>
                                                    <text x="128" y="42" fill="#ef4444" fontSize="13" fontWeight="bold" opacity="0.6">&#x2193;</text>
                                                    <text x="193" y="42" fill="#ef4444" fontSize="13" fontWeight="bold" opacity="0.6">&#x2193;</text>
                                                    {/* Animated price ball */}
                                                    <circle r="5" fill="#f59e0b" stroke="#f59e0b" strokeWidth="1" opacity="0.9">
                                                        <animateMotion dur="4s" repeatCount="indefinite"
                                                            path="M20,85 C45,85 55,28 80,55 C100,80 115,28 145,60 C165,85 180,28 210,65 C230,90 248,70 268,78" />
                                                    </circle>
                                                    {/* Ball glow trail */}
                                                    <circle r="8" fill="#f59e0b" opacity="0.15">
                                                        <animateMotion dur="4s" repeatCount="indefinite"
                                                            path="M20,85 C45,85 55,28 80,55 C100,80 115,28 145,60 C165,85 180,28 210,65 C230,90 248,70 268,78" />
                                                    </circle>
                                                    {/* Label */}
                                                    <text x="220" y="18" fill="#ef4444" fontSize="8" opacity="0.5">sellers push price down &#x2193;</text>
                                                </svg>
                                                <p className="text-[11px] text-text-secondary mt-2 leading-relaxed">
                                                    <strong className="text-[#ef4444]">Resistance = a price ceiling.</strong> Think of it like a glass roof. Price tries to go up but sellers keep pushing it back down. The more times it gets rejected, the stronger the resistance. Price needs a big burst of buying to break through.
                                                </p>
                                            </div>
                                        </div>

                                        {/* ── Breakout / Breakdown ── */}
                                        <div className="bg-black/20 rounded-lg p-3">
                                            <p className="text-xs font-semibold text-[#a78bfa] mb-2 text-center">What Happens During a Breakout?</p>
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                                {/* Bullish breakout */}
                                                <div>
                                                    <svg viewBox="0 0 280 90" className="w-full" style={{ maxHeight: 80 }}>
                                                        <line x1="10" y1="50" x2="270" y2="50" stroke="#ef4444" strokeWidth="1.5" strokeDasharray="4,3" opacity="0.4" />
                                                        <text x="14" y="45" fill="#ef4444" fontSize="8" opacity="0.7">Resistance</text>
                                                        <path d="M20,72 C38,72 48,52 68,62 C82,72 92,52 112,58 C125,65 138,48 155,38 L200,18 L260,10"
                                                            fill="none" stroke="#22c55e" strokeWidth="1.5" opacity="0.25" />
                                                        <circle r="4" fill="#22c55e" opacity="0.9">
                                                            <animateMotion dur="3.5s" repeatCount="indefinite"
                                                                path="M20,72 C38,72 48,52 68,62 C82,72 92,52 112,58 C125,65 138,48 155,38 L200,18 L260,10" />
                                                        </circle>
                                                        <circle r="7" fill="#22c55e" opacity="0.1">
                                                            <animateMotion dur="3.5s" repeatCount="indefinite"
                                                                path="M20,72 C38,72 48,52 68,62 C82,72 92,52 112,58 C125,65 138,48 155,38 L200,18 L260,10" />
                                                        </circle>
                                                        <text x="170" y="28" fill="#22c55e" fontSize="10" fontWeight="bold">BREAKOUT &#x2191;</text>
                                                        <text x="170" y="38" fill="#22c55e" fontSize="7" opacity="0.6">strong buying breaks the ceiling</text>
                                                    </svg>
                                                    <p className="text-[10px] text-text-muted text-center mt-1">Bullish: Price smashes above resistance &#x2192; big move up</p>
                                                </div>
                                                {/* Bearish breakdown */}
                                                <div>
                                                    <svg viewBox="0 0 280 90" className="w-full" style={{ maxHeight: 80 }}>
                                                        <line x1="10" y1="40" x2="270" y2="40" stroke="#22c55e" strokeWidth="1.5" strokeDasharray="4,3" opacity="0.4" />
                                                        <text x="14" y="52" fill="#22c55e" fontSize="8" opacity="0.7">Support</text>
                                                        <path d="M20,18 C38,18 48,38 68,28 C82,18 92,38 112,32 C125,22 138,42 155,52 L200,72 L260,82"
                                                            fill="none" stroke="#ef4444" strokeWidth="1.5" opacity="0.25" />
                                                        <circle r="4" fill="#ef4444" opacity="0.9">
                                                            <animateMotion dur="3.5s" repeatCount="indefinite"
                                                                path="M20,18 C38,18 48,38 68,28 C82,18 92,38 112,32 C125,22 138,42 155,52 L200,72 L260,82" />
                                                        </circle>
                                                        <circle r="7" fill="#ef4444" opacity="0.1">
                                                            <animateMotion dur="3.5s" repeatCount="indefinite"
                                                                path="M20,18 C38,18 48,38 68,28 C82,18 92,38 112,32 C125,22 138,42 155,52 L200,72 L260,82" />
                                                        </circle>
                                                        <text x="165" y="68" fill="#ef4444" fontSize="10" fontWeight="bold">BREAKDOWN &#x2193;</text>
                                                        <text x="165" y="78" fill="#ef4444" fontSize="7" opacity="0.6">panic selling breaks the floor</text>
                                                    </svg>
                                                    <p className="text-[10px] text-text-muted text-center mt-1">Bearish: Price crashes below support &#x2192; big move down</p>
                                                </div>
                                            </div>
                                        </div>

                                        <p className="text-[10px] text-text-muted mt-2 pl-1">
                                            &#x1F4A1; <strong>Key takeaway:</strong> Support &amp; resistance are like floors and ceilings. Price usually bounces between them. When it finally breaks through with high volume, expect a big move in that direction. Use these levels to set your stop-loss and profit targets.
                                        </p>
                                    </div>
                                )}

                                {/* ═══════════ MOVING AVERAGES ═══════════ */}
                                {showMAs && guideMAs && (
                                    <div className="rounded-xl bg-[#818cf8]/8 border border-[#818cf8]/20 p-4 relative">
                                        <button onClick={() => setGuideMAs(false)} className="absolute top-3 right-3 w-6 h-6 rounded-full bg-white/5 hover:bg-white/15 flex items-center justify-center text-text-muted hover:text-text-highlight transition-all" title="Close guide (overlay stays on chart)">
                                            <span className="text-sm leading-none">&times;</span>
                                        </button>
                                        <div className="flex items-center gap-2 mb-3">
                                            <Dot color="#818cf8" />
                                            <span className="text-sm font-bold text-[#818cf8]">Moving Averages — Your Trend GPS</span>
                                        </div>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                            <div className="bg-black/20 rounded-lg p-3">
                                                <p className="text-xs font-semibold text-[#818cf8] mb-2 text-center">Price vs Moving Average</p>
                                                <svg viewBox="0 0 280 100" className="w-full" style={{ maxHeight: 100 }}>
                                                    {/* MA line (smooth) */}
                                                    <path d="M15,65 C50,62 90,55 140,50 C190,45 230,42 270,38"
                                                        fill="none" stroke="#818cf8" strokeWidth="2" opacity="0.6" />
                                                    <text x="272" y="36" fill="#818cf8" fontSize="8" fontWeight="bold">MA</text>
                                                    {/* Price line (zigzag) crossing above and below */}
                                                    <path d="M15,75 C30,55 45,70 65,45 C80,65 100,35 120,55 C140,30 155,45 175,25 C190,40 210,20 235,35 C250,22 265,30 270,22"
                                                        fill="none" stroke="#06b6d4" strokeWidth="1.5" opacity="0.25" />
                                                    {/* Animated price ball */}
                                                    <circle r="4" fill="#06b6d4" opacity="0.9">
                                                        <animateMotion dur="5s" repeatCount="indefinite"
                                                            path="M15,75 C30,55 45,70 65,45 C80,65 100,35 120,55 C140,30 155,45 175,25 C190,40 210,20 235,35 C250,22 265,30 270,22" />
                                                    </circle>
                                                    <circle r="7" fill="#06b6d4" opacity="0.1">
                                                        <animateMotion dur="5s" repeatCount="indefinite"
                                                            path="M15,75 C30,55 45,70 65,45 C80,65 100,35 120,55 C140,30 155,45 175,25 C190,40 210,20 235,35 C250,22 265,30 270,22" />
                                                    </circle>
                                                    {/* Cross-over annotations */}
                                                    <text x="95" y="30" fill="#22c55e" fontSize="8" fontWeight="bold">Price crosses ABOVE &#x2192; Bullish &#x2191;</text>
                                                    <text x="20" y="88" fill="#ef4444" fontSize="8" fontWeight="bold">Price BELOW MA &#x2192; Bearish &#x2193;</text>
                                                </svg>
                                            </div>
                                            <div className="flex flex-col justify-center">
                                                <p className="text-[11px] text-text-secondary leading-relaxed">
                                                    <strong className="text-[#818cf8]">Think of a moving average as a smoothed-out version of the price.</strong> It cuts through the daily noise and shows you where the trend is actually heading.
                                                </p>
                                                <div className="mt-2 space-y-1.5">
                                                    <div className="flex items-start gap-2">
                                                        <span className="text-[#22c55e] text-sm mt-0.5">&#x2191;</span>
                                                        <span className="text-[11px] text-text-secondary">Price <strong className="text-[#22c55e]">above</strong> the MA line = uptrend (buyers winning)</span>
                                                    </div>
                                                    <div className="flex items-start gap-2">
                                                        <span className="text-[#ef4444] text-sm mt-0.5">&#x2193;</span>
                                                        <span className="text-[11px] text-text-secondary">Price <strong className="text-[#ef4444]">below</strong> the MA line = downtrend (sellers winning)</span>
                                                    </div>
                                                    <div className="flex items-start gap-2">
                                                        <span className="text-[#f59e0b] text-sm mt-0.5">&#x21C5;</span>
                                                        <span className="text-[11px] text-text-secondary">Price <strong className="text-[#f59e0b]">crossing</strong> the MA = possible trend change coming</span>
                                                    </div>
                                                </div>
                                                <p className="text-[10px] text-text-muted mt-2">
                                                    SMA 20 = average of last 20 days (slower). EMA 20 = weighted average (reacts faster to recent price).
                                                </p>
                                            </div>
                                        </div>
                                    </div>
                                )}

                                {/* ═══════════ BOLLINGER BANDS ═══════════ */}
                                {showBB && guideBB && (
                                    <div className="rounded-xl bg-[#f59e0b]/8 border border-[#f59e0b]/20 p-4 relative">
                                        <button onClick={() => setGuideBB(false)} className="absolute top-3 right-3 w-6 h-6 rounded-full bg-white/5 hover:bg-white/15 flex items-center justify-center text-text-muted hover:text-text-highlight transition-all" title="Close guide (overlay stays on chart)">
                                            <span className="text-sm leading-none">&times;</span>
                                        </button>
                                        <div className="flex items-center gap-2 mb-3">
                                            <Dot color="#f59e0b" />
                                            <span className="text-sm font-bold text-[#f59e0b]">Bollinger Bands — Volatility Radar</span>
                                        </div>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                            <div className="bg-black/20 rounded-lg p-3">
                                                <p className="text-xs font-semibold text-[#f59e0b] mb-2 text-center">Price Bouncing Between Bands</p>
                                                <svg viewBox="0 0 280 100" className="w-full" style={{ maxHeight: 100 }}>
                                                    {/* Upper band */}
                                                    <path d="M15,18 C60,20 100,15 140,20 C180,18 220,22 270,16" fill="none" stroke="#f59e0b" strokeWidth="1.5" opacity="0.5" strokeDasharray="4,2" />
                                                    <text x="272" y="16" fill="#f59e0b" fontSize="7" opacity="0.7">Upper</text>
                                                    {/* Middle band */}
                                                    <path d="M15,50 C60,48 100,50 140,48 C180,50 220,48 270,50" fill="none" stroke="#f59e0b" strokeWidth="1" opacity="0.3" strokeDasharray="3,3" />
                                                    {/* Lower band */}
                                                    <path d="M15,82 C60,80 100,85 140,80 C180,82 220,78 270,84" fill="none" stroke="#f59e0b" strokeWidth="1.5" opacity="0.5" strokeDasharray="4,2" />
                                                    <text x="272" y="86" fill="#f59e0b" fontSize="7" opacity="0.7">Lower</text>
                                                    {/* Band fill */}
                                                    <path d="M15,18 C60,20 100,15 140,20 C180,18 220,22 270,16 L270,84 C220,78 180,82 140,80 C100,85 60,80 15,82 Z"
                                                        fill="#f59e0b" opacity="0.04" />
                                                    {/* Price bouncing path */}
                                                    <path d="M20,50 C35,50 45,22 65,40 C80,55 90,80 110,55 C125,35 135,22 155,45 C170,60 180,80 200,50 C215,30 225,22 245,42 C260,55 268,45 275,48"
                                                        fill="none" stroke="#06b6d4" strokeWidth="1.2" opacity="0.2" />
                                                    {/* Animated ball */}
                                                    <circle r="4" fill="#06b6d4" opacity="0.9">
                                                        <animateMotion dur="5s" repeatCount="indefinite"
                                                            path="M20,50 C35,50 45,22 65,40 C80,55 90,80 110,55 C125,35 135,22 155,45 C170,60 180,80 200,50 C215,30 225,22 245,42 C260,55 268,45 275,48" />
                                                    </circle>
                                                    {/* Touch annotations */}
                                                    <text x="40" y="14" fill="#ef4444" fontSize="7" opacity="0.7">overbought</text>
                                                    <text x="85" y="96" fill="#22c55e" fontSize="7" opacity="0.7">oversold</text>
                                                </svg>
                                            </div>
                                            <div className="flex flex-col justify-center">
                                                <p className="text-[11px] text-text-secondary leading-relaxed">
                                                    <strong className="text-[#f59e0b]">Imagine two rubber bands around price — one above, one below.</strong> They expand when volatile, squeeze tight when calm.
                                                </p>
                                                <div className="mt-2 space-y-1.5">
                                                    <div className="flex items-start gap-2">
                                                        <span className="text-[#ef4444] text-sm mt-0.5">&#x25B2;</span>
                                                        <span className="text-[11px] text-text-secondary">Price touches <strong className="text-[#ef4444]">upper band</strong> = might be overheated, could pull back</span>
                                                    </div>
                                                    <div className="flex items-start gap-2">
                                                        <span className="text-[#22c55e] text-sm mt-0.5">&#x25BC;</span>
                                                        <span className="text-[11px] text-text-secondary">Price touches <strong className="text-[#22c55e]">lower band</strong> = might be cheap, could bounce up</span>
                                                    </div>
                                                    <div className="flex items-start gap-2">
                                                        <span className="text-[#a78bfa] text-sm mt-0.5">&#x25C0;&#x25B6;</span>
                                                        <span className="text-[11px] text-text-secondary">Bands <strong className="text-[#a78bfa]">squeeze tight</strong> = calm before the storm, big move coming soon!</span>
                                                    </div>
                                                </div>
                                                <p className="text-[10px] text-text-muted mt-2">~95% of all price action stays within the bands.</p>
                                            </div>
                                        </div>
                                    </div>
                                )}

                                {/* ═══════════ SUPERTREND ═══════════ */}
                                {showST && guideST && (
                                    <div className="rounded-xl bg-[#22c55e]/8 border border-[#22c55e]/20 p-4 relative">
                                        <button onClick={() => setGuideST(false)} className="absolute top-3 right-3 w-6 h-6 rounded-full bg-white/5 hover:bg-white/15 flex items-center justify-center text-text-muted hover:text-text-highlight transition-all" title="Close guide (overlay stays on chart)">
                                            <span className="text-sm leading-none">&times;</span>
                                        </button>
                                        <div className="flex items-center gap-2 mb-3">
                                            <Dot color="#22c55e" />
                                            <span className="text-sm font-bold text-[#22c55e]">SuperTrend — Your Trend Traffic Light</span>
                                        </div>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                            <div className="bg-black/20 rounded-lg p-3">
                                                <p className="text-xs font-semibold text-[#22c55e] mb-2 text-center">Green = Go &nbsp;|&nbsp; Red = Stop</p>
                                                <svg viewBox="0 0 280 100" className="w-full" style={{ maxHeight: 100 }}>
                                                    {/* Green SuperTrend line (below price) */}
                                                    <path d="M15,70 C40,68 70,65 100,62 C120,60 135,58 145,56"
                                                        fill="none" stroke="#22c55e" strokeWidth="2.5" opacity="0.7" />
                                                    {/* Flip point */}
                                                    <circle cx="145" cy="50" r="6" fill="#f59e0b" opacity="0.3">
                                                        <animate attributeName="r" values="4;8;4" dur="1.5s" repeatCount="indefinite" />
                                                    </circle>
                                                    <circle cx="145" cy="50" r="3" fill="#f59e0b" opacity="0.8" />
                                                    <text x="133" y="42" fill="#f59e0b" fontSize="7" fontWeight="bold">FLIP!</text>
                                                    {/* Red SuperTrend line (above price) */}
                                                    <path d="M145,44 C155,40 170,35 195,30 C220,25 250,22 270,20"
                                                        fill="none" stroke="#ef4444" strokeWidth="2.5" opacity="0.7" />
                                                    {/* Price line */}
                                                    <path d="M15,55 C40,50 70,45 100,42 C120,40 135,38 145,50 C160,58 180,55 200,60 C230,65 256,68 270,70"
                                                        fill="none" stroke="#06b6d4" strokeWidth="1.2" opacity="0.25" />
                                                    {/* Animated price ball */}
                                                    <circle r="4" fill="#06b6d4" opacity="0.9">
                                                        <animateMotion dur="5s" repeatCount="indefinite"
                                                            path="M15,55 C40,50 70,45 100,42 C120,40 135,38 145,50 C160,58 180,55 200,60 C230,65 256,68 270,70" />
                                                    </circle>
                                                    {/* Zone labels */}
                                                    <text x="30" y="90" fill="#22c55e" fontSize="9" fontWeight="bold">&#x2705; BULLISH ZONE</text>
                                                    <text x="170" y="90" fill="#ef4444" fontSize="9" fontWeight="bold">&#x1F6D1; BEARISH ZONE</text>
                                                </svg>
                                            </div>
                                            <div className="flex flex-col justify-center">
                                                <p className="text-[11px] text-text-secondary leading-relaxed">
                                                    <strong className="text-[#22c55e]">Think of SuperTrend as a traffic signal for your trades.</strong> It draws a line that follows price and flips color.
                                                </p>
                                                <div className="mt-2 space-y-1.5">
                                                    <div className="flex items-start gap-2">
                                                        <span className="text-[#22c55e] text-sm mt-0.5">&#x25CF;</span>
                                                        <span className="text-[11px] text-text-secondary"><strong className="text-[#22c55e]">Green line below price</strong> = uptrend is on, safe to hold or buy</span>
                                                    </div>
                                                    <div className="flex items-start gap-2">
                                                        <span className="text-[#ef4444] text-sm mt-0.5">&#x25CF;</span>
                                                        <span className="text-[11px] text-text-secondary"><strong className="text-[#ef4444]">Red line above price</strong> = downtrend is on, be cautious</span>
                                                    </div>
                                                    <div className="flex items-start gap-2">
                                                        <span className="text-[#f59e0b] text-sm mt-0.5">&#x26A0;</span>
                                                        <span className="text-[11px] text-text-secondary"><strong className="text-[#f59e0b]">Flip point</strong> = possible entry or exit signal</span>
                                                    </div>
                                                </div>
                                                <p className="text-[10px] text-text-muted mt-2">Works great in trending markets. Less reliable when price is going sideways.</p>
                                            </div>
                                        </div>
                                    </div>
                                )}

                                {/* ═══════════ FIBONACCI ═══════════ */}
                                {showFib && guideFib && (
                                    <div className="rounded-xl bg-[#a78bfa]/8 border border-[#a78bfa]/20 p-4 relative">
                                        <button onClick={() => setGuideFib(false)} className="absolute top-3 right-3 w-6 h-6 rounded-full bg-white/5 hover:bg-white/15 flex items-center justify-center text-text-muted hover:text-text-highlight transition-all" title="Close guide (overlay stays on chart)">
                                            <span className="text-sm leading-none">&times;</span>
                                        </button>
                                        <div className="flex items-center gap-2 mb-3">
                                            <Dot color="#a78bfa" />
                                            <span className="text-sm font-bold text-[#a78bfa]">Fibonacci Retracement — Where Pullbacks Pause</span>
                                        </div>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                            <div className="bg-black/20 rounded-lg p-3">
                                                <p className="text-xs font-semibold text-[#a78bfa] mb-2 text-center">Price Pulling Back to Fib Levels</p>
                                                <svg viewBox="0 0 280 110" className="w-full" style={{ maxHeight: 110 }}>
                                                    {/* Fib levels */}
                                                    <line x1="10" y1="12" x2="270" y2="12" stroke="#a78bfa" strokeWidth="0.8" opacity="0.3" strokeDasharray="4,4" />
                                                    <text x="272" y="15" fill="#a78bfa" fontSize="7" opacity="0.6">0% (Top)</text>
                                                    <line x1="10" y1="35" x2="270" y2="35" stroke="#a78bfa" strokeWidth="0.8" opacity="0.3" strokeDasharray="4,4" />
                                                    <text x="272" y="38" fill="#a78bfa" fontSize="7" opacity="0.6">23.6%</text>
                                                    <line x1="10" y1="50" x2="270" y2="50" stroke="#a78bfa" strokeWidth="1.2" opacity="0.5" strokeDasharray="4,4" />
                                                    <text x="272" y="53" fill="#a78bfa" fontSize="7" fontWeight="bold">38.2%</text>
                                                    <line x1="10" y1="60" x2="270" y2="60" stroke="#f59e0b" strokeWidth="1.2" opacity="0.5" strokeDasharray="4,4" />
                                                    <text x="272" y="63" fill="#f59e0b" fontSize="7" fontWeight="bold">50%</text>
                                                    <line x1="10" y1="72" x2="270" y2="72" stroke="#f59e0b" strokeWidth="1.2" opacity="0.5" strokeDasharray="4,4" />
                                                    <text x="272" y="75" fill="#f59e0b" fontSize="7" fontWeight="bold">61.8% &#x2B50;</text>
                                                    <line x1="10" y1="98" x2="270" y2="98" stroke="#a78bfa" strokeWidth="0.8" opacity="0.3" strokeDasharray="4,4" />
                                                    <text x="272" y="101" fill="#a78bfa" fontSize="7" opacity="0.6">100% (Bottom)</text>
                                                    {/* Uptrend then pullback path */}
                                                    <path d="M15,95 C35,85 55,60 80,40 C100,20 115,12 130,12 L145,12 C155,18 165,35 175,50 C182,55 185,50 190,45 C200,35 215,25 235,18 C250,12 265,10 270,8"
                                                        fill="none" stroke="#06b6d4" strokeWidth="1.5" opacity="0.25" />
                                                    {/* Animated ball */}
                                                    <circle r="4" fill="#06b6d4" opacity="0.9">
                                                        <animateMotion dur="5s" repeatCount="indefinite"
                                                            path="M15,95 C35,85 55,60 80,40 C100,20 115,12 130,12 L145,12 C155,18 165,35 175,50 C182,55 185,50 190,45 C200,35 215,25 235,18 C250,12 265,10 270,8" />
                                                    </circle>
                                                    <circle r="7" fill="#06b6d4" opacity="0.1">
                                                        <animateMotion dur="5s" repeatCount="indefinite"
                                                            path="M15,95 C35,85 55,60 80,40 C100,20 115,12 130,12 L145,12 C155,18 165,35 175,50 C182,55 185,50 190,45 C200,35 215,25 235,18 C250,12 265,10 270,8" />
                                                    </circle>
                                                    {/* Pullback annotation */}
                                                    <text x="142" y="8" fill="#ef4444" fontSize="7" opacity="0.8">&#x2190; peak</text>
                                                    <text x="160" y="60" fill="#22c55e" fontSize="7" opacity="0.8">pullback &#x2192; bounce!</text>
                                                    {/* Bounce zone highlight */}
                                                    <rect x="160" y="48" width="30" height="14" rx="3" fill="#22c55e" opacity="0.06">
                                                        <animate attributeName="opacity" values="0.03;0.1;0.03" dur="2s" repeatCount="indefinite" />
                                                    </rect>
                                                </svg>
                                            </div>
                                            <div className="flex flex-col justify-center">
                                                <p className="text-[11px] text-text-secondary leading-relaxed">
                                                    <strong className="text-[#a78bfa]">After a big move up, price usually pulls back before going higher.</strong> Fibonacci levels tell you where it&apos;s likely to pause or bounce.
                                                </p>
                                                <div className="mt-2 space-y-1.5">
                                                    <div className="flex items-start gap-2">
                                                        <span className="text-[#a78bfa] text-sm mt-0.5">&#x2022;</span>
                                                        <span className="text-[11px] text-text-secondary"><strong>38.2%</strong> — most common bounce zone (shallow pullback)</span>
                                                    </div>
                                                    <div className="flex items-start gap-2">
                                                        <span className="text-[#f59e0b] text-sm mt-0.5">&#x2022;</span>
                                                        <span className="text-[11px] text-text-secondary"><strong>50%</strong> — the halfway mark, psychological level</span>
                                                    </div>
                                                    <div className="flex items-start gap-2">
                                                        <span className="text-[#f59e0b] text-sm mt-0.5">&#x2B50;</span>
                                                        <span className="text-[11px] text-text-secondary"><strong>61.8%</strong> — the &quot;golden ratio&quot;, the last strong bounce level</span>
                                                    </div>
                                                    <div className="flex items-start gap-2">
                                                        <span className="text-[#ef4444] text-sm mt-0.5">&#x26A0;</span>
                                                        <span className="text-[11px] text-text-secondary">Breaks below 61.8% &#x2192; the uptrend might be over</span>
                                                    </div>
                                                </div>
                                                <p className="text-[10px] text-text-muted mt-2">In uptrends, look for pullbacks to 38.2–50% as buying opportunities.</p>
                                            </div>
                                        </div>
                                    </div>
                                )}

                            </div>
                        )}

                        {/* ── Main chart panel ── */}
                        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
                            className="glass-card p-3 overflow-x-auto">
                            <svg ref={svgRef}
                                viewBox={`0 0 ${W} ${totalH}`}
                                className="w-full cursor-crosshair select-none"
                                style={{ minWidth: 600 }}
                                onMouseMove={handleMouseMove}
                                onMouseLeave={() => setHover(null)}
                            >
                                {/* ── Defs ── */}
                                <defs>
                                    <clipPath id="mainClip">
                                        <rect x={PAD.left} y={PAD.top} width={W - PAD.left - PAD.right} height={CH - PAD.top - PAD.bottom} />
                                    </clipPath>
                                </defs>

                                {/* ── Main panel background ── */}
                                <rect x={PAD.left} y={PAD.top} width={W - PAD.left - PAD.right}
                                    height={CH - PAD.top - PAD.bottom} fill="#ffffff04" rx="2" />

                                {/* ── Y-axis price labels ── */}
                                {[0, 0.25, 0.5, 0.75, 1].map(t => {
                                    const allP = candles.flatMap(c => [c.high, c.low]);
                                    const mn = Math.min(...allP), mx = Math.max(...allP);
                                    const p = mn + (mx - mn) * (1 - t);
                                    const yv = yFor(p);
                                    return (
                                        <g key={t}>
                                            <line x1={PAD.left} x2={W - PAD.right} y1={yv} y2={yv} stroke="#ffffff0e" strokeWidth="1" />
                                            <text x={PAD.left - 6} y={yv + 4} textAnchor="end" fontSize="10" fill="#555">
                                                {fmtP(p)}
                                            </text>
                                            <text x={W - PAD.right + 6} y={yv + 4} textAnchor="start" fontSize="10" fill="#555">
                                                {fmtP(p)}
                                            </text>
                                        </g>
                                    );
                                })}

                                {/* ── X-axis labels (shared) ── */}
                                {labelIdxs.map((idx, i) => (
                                    candles[idx] && (
                                        <text key={i} x={xFor(idx)} y={totalH - 4} textAnchor="middle" fontSize="9" fill="#444">
                                            {fmtTs(candles[idx].ts)}
                                        </text>
                                    )
                                ))}

                                {/* ── Vertical grid lines ── */}
                                {labelIdxs.map((idx, i) => (
                                    <line key={i} x1={xFor(idx)} x2={xFor(idx)}
                                        y1={PAD.top} y2={totalH - PAD.bottom}
                                        stroke="#ffffff07" strokeWidth="1" />
                                ))}

                                {/* ── Fibonacci levels (main panel) ── */}
                                {showFib && computed.fib.map((f, i) => {
                                    const y = yFor(f.price);
                                    if (y < PAD.top || y > CH - PAD.bottom) return null;
                                    const isKey = [0.382, 0.5, 0.618].includes(f.ratio);
                                    return (
                                        <g key={i}>
                                            <line x1={PAD.left} x2={W - PAD.right} y1={y} y2={y}
                                                stroke="#a78bfa" strokeWidth={isKey ? 1 : 0.5}
                                                strokeOpacity={isKey ? 0.5 : 0.25} strokeDasharray="4,4" />
                                            <text x={W - PAD.right + 4} y={y + 3} fontSize="8" fill="#a78bfa" opacity="0.7">
                                                {f.label}
                                            </text>
                                        </g>
                                    );
                                })}

                                {/* ── Support levels ── */}
                                {showSR && computed.supports.map((s, i) => {
                                    const y = yFor(s.price);
                                    if (y < PAD.top || y > CH - PAD.bottom) return null;
                                    return (
                                        <g key={i}>
                                            <line x1={PAD.left} x2={W - PAD.right} y1={y} y2={y}
                                                stroke="#22c55e" strokeWidth="1" strokeOpacity="0.45" strokeDasharray="6,3" />
                                            <text x={PAD.left + 4} y={y - 3} fontSize="9" fill="#22c55e" opacity="0.8">
                                                S {fmtP(s.price)}
                                            </text>
                                        </g>
                                    );
                                })}

                                {/* ── Resistance levels ── */}
                                {showSR && computed.resistances.map((r, i) => {
                                    const y = yFor(r.price);
                                    if (y < PAD.top || y > CH - PAD.bottom) return null;
                                    return (
                                        <g key={i}>
                                            <line x1={PAD.left} x2={W - PAD.right} y1={y} y2={y}
                                                stroke="#ef4444" strokeWidth="1" strokeOpacity="0.45" strokeDasharray="6,3" />
                                            <text x={PAD.left + 4} y={y - 3} fontSize="9" fill="#ef4444" opacity="0.8">
                                                R {fmtP(r.price)}
                                            </text>
                                        </g>
                                    );
                                })}

                                {/* ── Bollinger Bands ── */}
                                {showBB && (
                                    <g clipPath="url(#mainClip)">
                                        {/* Upper band */}
                                        <polyline
                                            points={makePolyline(computed.bb.map(b => b.upper), xFor, yFor)}
                                            fill="none" stroke="#f59e0b" strokeWidth="0.8" strokeOpacity="0.5" />
                                        {/* Lower band */}
                                        <polyline
                                            points={makePolyline(computed.bb.map(b => b.lower), xFor, yFor)}
                                            fill="none" stroke="#f59e0b" strokeWidth="0.8" strokeOpacity="0.5" />
                                        {/* Middle band (SMA20) */}
                                        <polyline
                                            points={makePolyline(computed.bb.map(b => b.mid), xFor, yFor)}
                                            fill="none" stroke="#f59e0b" strokeWidth="0.5" strokeOpacity="0.3"
                                            strokeDasharray="3,2" />
                                    </g>
                                )}

                                {/* ── SuperTrend line ── */}
                                {showST && candles.map((c, i) => {
                                    if (i === 0 || computed.stDir[i] == null) return null;
                                    const col = computed.stDir[i] === 1 ? '#22c55e' : '#ef4444';
                                    // Only draw ST dot at transition points
                                    const x2 = xFor(i);
                                    const y2 = yFor(c.close);
                                    return computed.stDir[i] !== computed.stDir[i - 1] ? (
                                        <circle key={i} cx={x2} cy={y2} r="3" fill={col} opacity="0.9" />
                                    ) : null;
                                })}

                                {/* ── Moving Averages ── */}
                                {showMAs && (
                                    <g clipPath="url(#mainClip)">
                                        <polyline points={makePolyline(computed.ema9, xFor, yFor)}
                                            fill="none" stroke="#818cf8" strokeWidth="1" strokeOpacity="0.8" />
                                        <polyline points={makePolyline(computed.ema21, xFor, yFor)}
                                            fill="none" stroke="#f472b6" strokeWidth="1" strokeOpacity="0.8" />
                                        <polyline points={makePolyline(computed.sma50, xFor, yFor)}
                                            fill="none" stroke="#fbbf24" strokeWidth="1.5" strokeOpacity="0.7" />
                                        <polyline points={makePolyline(computed.sma200, xFor, yFor)}
                                            fill="none" stroke="#ef4444" strokeWidth="1.5" strokeOpacity="0.7" />
                                    </g>
                                )}

                                {/* ── Candlesticks ── */}
                                {candles.map((c, i) => {
                                    const open = c.open ?? c.close;
                                    const high = c.high ?? c.close;
                                    const low = c.low ?? c.close;
                                    const isBull = c.close >= open;
                                    const col = isBull ? '#22c55e' : '#ef4444';
                                    const cx = xFor(i);
                                    const bodyTop = yFor(Math.max(c.close, open));
                                    const bodyH = Math.max(1, yFor(Math.min(c.close, open)) - bodyTop);
                                    return (
                                        <g key={i}>
                                            <line x1={cx} x2={cx} y1={yFor(high)} y2={yFor(low)}
                                                stroke={col} strokeWidth="1" strokeOpacity="0.7" />
                                            <rect x={cx - candleBodyW / 2} y={bodyTop}
                                                width={candleBodyW} height={bodyH}
                                                fill={col} fillOpacity={isBull ? 0.8 : 0.95}
                                                rx="0.5" />
                                        </g>
                                    );
                                })}

                                {/* ── Panel labels (right axis) ── */}
                                <text x={PAD.left - 6} y={PAD.top + 6} textAnchor="end" fontSize="9" fill="#4a5568" fontWeight="bold">PRICE</text>

                                {/* ===================== RSI Panel ===================== */}
                                {(() => {
                                    const panelTop = CH + GAP;
                                    const panelH = RSI_H;
                                    return (
                                        <g>
                                            <rect x={PAD.left} y={panelTop} width={W - PAD.left - PAD.right}
                                                height={panelH} fill="#ffffff03" rx="2" />
                                            <text x={PAD.left - 6} y={panelTop + 12} textAnchor="end"
                                                fontSize="9" fill="#94a3b8" fontWeight="bold">RSI</text>
                                            {/* Overbought/Oversold lines */}
                                            {[30, 50, 70].map(v => (
                                                <g key={v}>
                                                    <line x1={PAD.left} x2={W - PAD.right}
                                                        y1={yForRsi(v)} y2={yForRsi(v)}
                                                        stroke={v === 70 ? '#ef444444' : v === 30 ? '#22c55e44' : '#ffffff14'}
                                                        strokeWidth="1" strokeDasharray={v === 50 ? '3,3' : undefined} />
                                                    <text x={W - PAD.right + 4} y={yForRsi(v) + 3}
                                                        fontSize="8" fill="#444">{v}</text>
                                                </g>
                                            ))}
                                            {/* RSI line */}
                                            <polyline
                                                points={makePolyline(computed.rsi, xFor, yForRsi)}
                                                fill="none" stroke="#a78bfa" strokeWidth="1.5" strokeLinejoin="round" />
                                            {/* Current RSI right label */}
                                            {computed.lastRsi != null && (
                                                <text x={W - PAD.right + 4} y={yForRsi(computed.lastRsi) + 3}
                                                    fontSize="9" fill="#a78bfa" fontWeight="bold">
                                                    {computed.lastRsi.toFixed(1)}
                                                </text>
                                            )}
                                        </g>
                                    );
                                })()}

                                {/* ===================== MACD Panel ===================== */}
                                {(() => {
                                    const panelTop = CH + GAP + RSI_H + GAP;
                                    return (
                                        <g>
                                            <rect x={PAD.left} y={panelTop} width={W - PAD.left - PAD.right}
                                                height={MACD_H} fill="#ffffff03" rx="2" />
                                            <text x={PAD.left - 6} y={panelTop + 12} textAnchor="end"
                                                fontSize="9" fill="#94a3b8" fontWeight="bold">MACD</text>
                                            {/* Zero line */}
                                            <line x1={PAD.left} x2={W - PAD.right}
                                                y1={yForMacd(0)} y2={yForMacd(0)}
                                                stroke="#ffffff18" strokeWidth="1" />
                                            {/* MACD histogram bars */}
                                            {computed.macdHist.map((v, i) => {
                                                if (v == null) return null;
                                                const x = xFor(i);
                                                const y0 = yForMacd(0);
                                                const y1 = yForMacd(v);
                                                return (
                                                    <rect key={i}
                                                        x={x - candleBodyW / 2} y={Math.min(y0, y1)}
                                                        width={candleBodyW} height={Math.max(1, Math.abs(y1 - y0))}
                                                        fill={v >= 0 ? '#22c55e' : '#ef4444'}
                                                        fillOpacity="0.6" />
                                                );
                                            })}
                                            {/* MACD line */}
                                            <polyline points={makePolyline(computed.macdLine, xFor, yForMacd)}
                                                fill="none" stroke="#06b6d4" strokeWidth="1.2" strokeLinejoin="round" />
                                            {/* Signal line */}
                                            <polyline points={makePolyline(computed.signalLine, xFor, yForMacd)}
                                                fill="none" stroke="#f59e0b" strokeWidth="1" strokeDasharray="3,2" strokeLinejoin="round" />
                                        </g>
                                    );
                                })()}

                                {/* ===================== Volume Panel ===================== */}
                                {(() => {
                                    const panelTop = CH + GAP + RSI_H + GAP + MACD_H + GAP;
                                    const maxVol = Math.max(...computed.vols.filter(v => v > 0), 1);
                                    return (
                                        <g>
                                            <rect x={PAD.left} y={panelTop} width={W - PAD.left - PAD.right}
                                                height={VOL_H} fill="#ffffff03" rx="2" />
                                            <text x={PAD.left - 6} y={panelTop + 12} textAnchor="end"
                                                fontSize="9" fill="#94a3b8" fontWeight="bold">VOL</text>
                                            {computed.vols.map((v, i) => {
                                                if (!v) return null;
                                                const isBull = candles[i].close >= (candles[i].open ?? candles[i].close);
                                                const barH = (v / maxVol) * (VOL_H - 8);
                                                return (
                                                    <rect key={i}
                                                        x={xFor(i) - candleBodyW / 2}
                                                        y={yForVol(v)}
                                                        width={candleBodyW} height={barH}
                                                        fill={isBull ? '#22c55e' : '#ef4444'}
                                                        fillOpacity="0.45" />
                                                );
                                            })}
                                            {/* Max vol label */}
                                            <text x={W - PAD.right + 4} y={panelTop + 12} fontSize="8" fill="#444">
                                                {maxVol >= 1e7 ? `${(maxVol / 1e7).toFixed(0)}Cr` : maxVol >= 1e5 ? `${(maxVol / 1e5).toFixed(0)}L` : maxVol.toLocaleString('en-IN')}
                                            </text>
                                        </g>
                                    );
                                })()}

                                {/* ── Hover crosshair + tooltip ── */}
                                {hover && candles[hover.i] && (() => {
                                    const c = candles[hover.i];
                                    const open = c.open ?? c.close;
                                    const isBull = c.close >= open;
                                    const col = isBull ? '#22c55e' : '#ef4444';
                                    const tipW = 145, tipH = 92;
                                    const tipX = hover.x > W * 0.65 ? hover.x - tipW - 10 : hover.x + 10;
                                    return (
                                        <g>
                                            {/* vertical rule */}
                                            <line x1={hover.x} x2={hover.x} y1={PAD.top}
                                                y2={totalH - PAD.bottom}
                                                stroke="#ffffff22" strokeWidth="1" strokeDasharray="4,3" />
                                            {/* price pip */}
                                            <circle cx={hover.x} cy={yFor(c.close)} r="3.5"
                                                fill={col} stroke="#fff" strokeWidth="1.2" />
                                            {/* RSI pip */}
                                            {computed.rsi[hover.i] != null && (
                                                <circle cx={hover.x} cy={yForRsi(computed.rsi[hover.i])} r="2.5"
                                                    fill="#a78bfa" stroke="#fff" strokeWidth="1" />
                                            )}
                                            {/* Tooltip */}
                                            <g transform={`translate(${tipX},${PAD.top + 4})`}>
                                                <rect rx="6" width={tipW} height={tipH}
                                                    fill="#0d1017" stroke={col} strokeWidth="1" strokeOpacity="0.7" />
                                                <text x="9" y="14" fontSize="9" fill="#666">{fmtTs(c.ts)}</text>
                                                <text x="9" y="28" fontSize="11" fontWeight="bold" fill={col}>
                                                    {isBull ? '▲' : '▼'} ₹{c.close.toFixed(2)}
                                                </text>
                                                <text x="9" y="42" fontSize="9" fill="#888">
                                                    O {open.toFixed(1)}  H {(c.high ?? c.close).toFixed(1)}
                                                </text>
                                                <text x="9" y="55" fontSize="9" fill="#888">
                                                    L {(c.low ?? c.close).toFixed(1)}
                                                    {c.volume ? `  V ${(c.volume / 1e5).toFixed(1)}L` : ''}
                                                </text>
                                                {computed.rsi[hover.i] != null && (
                                                    <text x="9" y="68" fontSize="9" fill="#a78bfa">
                                                        RSI {computed.rsi[hover.i].toFixed(1)}
                                                    </text>
                                                )}
                                                {computed.macdLine[hover.i] != null && (
                                                    <text x="9" y="81" fontSize="9" fill="#06b6d4">
                                                        MACD {computed.macdLine[hover.i].toFixed(2)}
                                                    </text>
                                                )}
                                            </g>
                                        </g>
                                    );
                                })()}
                            </svg>

                            {/* Chart legend */}
                            <div className="flex flex-wrap items-center gap-3 mt-2 px-2 text-xs text-text-muted">
                                {showMAs && <>
                                    <span className="flex items-center gap-1"><Dot color="#818cf8" /> EMA 9</span>
                                    <span className="flex items-center gap-1"><Dot color="#f472b6" /> EMA 21</span>
                                    <span className="flex items-center gap-1"><Dot color="#fbbf24" /> SMA 50</span>
                                    <span className="flex items-center gap-1"><Dot color="#ef4444" /> SMA 200</span>
                                </>}
                                {showBB && <span className="flex items-center gap-1"><Dot color="#f59e0b" /> Bollinger Bands</span>}
                                <span className="flex items-center gap-1"><Dot color="#a78bfa" /> RSI</span>
                                <span className="flex items-center gap-1"><Dot color="#06b6d4" /> MACD</span>
                                <span className="flex items-center gap-1"><Dot color="#f59e0b" /> Signal</span>
                            </div>
                        </motion.div>

                        {/* ── Bottom 3-column layout ── */}
                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">

                            {/* ── Signal Summary ── */}
                            <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}
                                className="glass-card p-5">
                                <h3 className="text-sm font-bold text-text-highlight mb-4 flex items-center gap-2">
                                    <Activity className="w-4 h-4 text-accent-cyan" />
                                    Signal Summary
                                </h3>
                                <div className="space-y-2">
                                    {computed.signals.map((s, i) => (
                                        <div key={i} className="flex items-start gap-2">
                                            <span className={`mt-0.5 text-sm ${s.bullish === true ? 'text-accent-green' : s.bullish === false ? 'text-accent-red' : 'text-accent-yellow'}`}>
                                                {s.neutral ? '⚠' : s.bullish === true ? '▲' : s.bullish === false ? '▼' : '—'}
                                            </span>
                                            <span className="text-xs text-text-secondary leading-snug">{s.text}</span>
                                        </div>
                                    ))}
                                </div>
                                <div className="mt-4 pt-3 border-t border-border">
                                    <p className="text-xs text-text-muted mb-1">Final Recommendation</p>
                                    <p className="text-lg font-black" style={{ color: computed.recColor }}>
                                        {computed.recommendation}
                                    </p>
                                </div>
                            </motion.div>

                            {/* ── Support & Resistance + Fibonacci ── */}
                            <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }}
                                className="glass-card p-5">
                                <h3 className="text-sm font-bold text-text-highlight mb-3 flex items-center gap-2">
                                    <Target className="w-4 h-4 text-accent-yellow" />
                                    Support, Resistance &amp; Fibonacci
                                </h3>
                                <div className="space-y-1 mb-3">
                                    <p className="text-xs text-text-muted font-semibold uppercase tracking-wider mb-1">Resistance</p>
                                    {computed.resistances.length ? computed.resistances.slice().reverse().map((r, i) => (
                                        <div key={i} className="flex items-center justify-between">
                                            <span className="text-xs text-accent-red">R{computed.resistances.length - i}</span>
                                            <span className="text-xs font-semibold text-text-highlight">₹{r.price.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
                                            <span className="text-[10px] text-text-muted">{((r.price - computed.lastClose) / computed.lastClose * 100).toFixed(1)}% away</span>
                                        </div>
                                    )) : <p className="text-xs text-text-muted">None detected</p>}
                                </div>

                                <div className="border-t border-border pt-3 mb-3">
                                    <div className="flex items-center justify-between mb-1">
                                        <span className="text-xs font-semibold text-accent-cyan">Current Price</span>
                                        <span className="text-xs font-bold text-text-highlight">₹{computed.lastClose.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
                                    </div>
                                </div>

                                <div className="space-y-1 mb-4">
                                    <p className="text-xs text-text-muted font-semibold uppercase tracking-wider mb-1">Support</p>
                                    {computed.supports.length ? computed.supports.slice().reverse().map((s, i) => (
                                        <div key={i} className="flex items-center justify-between">
                                            <span className="text-xs text-accent-green">S{computed.supports.length - i}</span>
                                            <span className="text-xs font-semibold text-text-highlight">₹{s.price.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
                                            <span className="text-[10px] text-text-muted">{((computed.lastClose - s.price) / computed.lastClose * 100).toFixed(1)}% below</span>
                                        </div>
                                    )) : <p className="text-xs text-text-muted">None detected</p>}
                                </div>

                                <div className="border-t border-border pt-3">
                                    <p className="text-xs text-text-muted font-semibold uppercase tracking-wider mb-2">Fibonacci Retracement</p>
                                    {computed.fib.filter(f => [0.236, 0.382, 0.5, 0.618, 0.786].includes(f.ratio)).map((f, i) => {
                                        const isNear = Math.abs(f.price - computed.lastClose) / computed.lastClose < 0.02;
                                        return (
                                            <div key={i} className={`flex items-center justify-between ${isNear ? 'text-accent-yellow' : ''}`}>
                                                <span className="text-xs text-text-muted">{f.label}</span>
                                                <span className={`text-xs font-semibold ${isNear ? 'text-accent-yellow' : 'text-text-secondary'}`}>
                                                    ₹{f.price.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                                                    {isNear && <span className="ml-1 text-[10px]">← near</span>}
                                                </span>
                                            </div>
                                        );
                                    })}
                                </div>
                            </motion.div>

                            {/* ── Trade Setup ── */}
                            <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}
                                className="glass-card p-5">
                                <h3 className="text-sm font-bold text-text-highlight mb-4 flex items-center gap-2">
                                    <TrendingUp className="w-4 h-4 text-accent-green" />
                                    Trade Setup
                                    <span className="text-[10px] text-text-muted font-normal">(Swing / 3-month)</span>
                                </h3>

                                <div className="space-y-3">
                                    {/* Market Structure */}
                                    <div className="flex items-center justify-between py-2 border-b border-border">
                                        <span className="text-xs text-text-muted">Trend</span>
                                        <Badge label={computed.structure}
                                            color={computed.structure === 'Uptrend' ? '#22c55e' : computed.structure === 'Downtrend' ? '#ef4444' : '#f59e0b'}
                                            small />
                                    </div>

                                    {/* Entry */}
                                    <div>
                                        <p className="text-xs text-text-muted mb-1">Entry Zone</p>
                                        {computed.nearestSupport ? (
                                            <p className="text-sm font-semibold text-accent-green">
                                                ₹{computed.nearestSupport.price.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                                                <span className="text-xs font-normal text-text-muted ml-1">— pullback to support</span>
                                            </p>
                                        ) : (
                                            <p className="text-sm font-semibold text-text-secondary">
                                                ₹{computed.lastClose.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                                                <span className="text-xs text-text-muted ml-1">— current price</span>
                                            </p>
                                        )}
                                    </div>

                                    {/* Stop Loss */}
                                    <div>
                                        <p className="text-xs text-text-muted mb-1">Stop Loss</p>
                                        <p className="text-sm font-semibold text-accent-red">
                                            {computed.stopLoss ? `₹${computed.stopLoss.toLocaleString('en-IN', { maximumFractionDigits: 2 })}` : '—'}
                                        </p>
                                        {computed.lastAtr && (
                                            <p className="text-[10px] text-text-muted">ATR: ₹{computed.lastAtr.toFixed(2)} · 1.5×ATR based</p>
                                        )}
                                    </div>

                                    {/* Targets */}
                                    <div>
                                        <p className="text-xs text-text-muted mb-1">Targets</p>
                                        <p className="text-sm font-semibold text-text-highlight">
                                            T1: {computed.target1 ? `₹${computed.target1.toLocaleString('en-IN', { maximumFractionDigits: 2 })}` : '—'}
                                            {computed.nearestResistance && <span className="text-xs text-text-muted ml-1">— next resistance</span>}
                                        </p>
                                        {computed.target2 && (
                                            <p className="text-xs text-text-secondary mt-0.5">
                                                T2: ₹{computed.target2.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                                            </p>
                                        )}
                                    </div>

                                    {/* Risk:Reward */}
                                    {computed.riskReward && (
                                        <div className={`p-3 rounded-xl ${parseFloat(computed.riskReward) >= 2
                                            ? 'bg-accent-green/10 border border-accent-green/30'
                                            : parseFloat(computed.riskReward) >= 1
                                                ? 'bg-accent-yellow/10 border border-accent-yellow/30'
                                                : 'bg-accent-red/10 border border-accent-red/30'}`}>
                                            <p className="text-xs text-text-muted mb-0.5">Risk : Reward</p>
                                            <p className={`text-xl font-black ${parseFloat(computed.riskReward) >= 2 ? 'text-accent-green' : parseFloat(computed.riskReward) >= 1 ? 'text-accent-yellow' : 'text-accent-red'}`}>
                                                1 : {computed.riskReward}
                                            </p>
                                            <p className="text-[10px] text-text-muted mt-0.5">
                                                {parseFloat(computed.riskReward) >= 2 ? '✓ Favourable setup' : parseFloat(computed.riskReward) >= 1 ? 'Acceptable' : 'Risky — avoid'}
                                            </p>
                                        </div>
                                    )}

                                    {/* Bollinger band status */}
                                    {computed.lastBB?.upper && (
                                        <div className="text-xs text-text-muted border-t border-border pt-2">
                                            <span className="font-semibold text-accent-yellow">BB position: </span>
                                            {(() => {
                                                const pos = (computed.lastClose - computed.lastBB.lower) / (computed.lastBB.upper - computed.lastBB.lower) * 100;
                                                return `${pos.toFixed(0)}% of band (upper ₹${computed.lastBB.upper.toFixed(0)} / lower ₹${computed.lastBB.lower.toFixed(0)})`;
                                            })()}
                                        </div>
                                    )}
                                </div>

                                <div className="mt-4 p-2 rounded-lg bg-bg-card-hover text-[10px] text-text-muted leading-relaxed">
                                    <Info className="w-3 h-3 inline mr-1 text-accent-yellow" />
                                    Educational only. Not financial advice. Always verify with your own research.
                                </div>
                            </motion.div>
                        </div>

                        {/* ── Indicator values row ── */}
                        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12 }}
                            className="glass-card p-4">
                            <h3 className="text-sm font-bold text-text-highlight mb-3 flex items-center gap-2">
                                <BarChart3 className="w-4 h-4 text-accent-cyan" />
                                Current Indicator Values
                            </h3>
                            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
                                {[
                                    { label: 'RSI (14)', value: computed.lastRsi?.toFixed(1), color: computed.lastRsi >= 70 ? '#ef4444' : computed.lastRsi <= 30 ? '#22c55e' : '#a78bfa', tip: 'Relative Strength Index — measures momentum on a 0–100 scale. Above 70 = overbought, below 30 = oversold' },
                                    { label: 'MACD', value: computed.lastMacd?.toFixed(3), color: computed.lastMacd >= 0 ? '#22c55e' : '#ef4444', tip: 'Moving Average Convergence Divergence — positive = bullish momentum, negative = bearish momentum' },
                                    { label: 'Signal', value: computed.lastMacdSig?.toFixed(3), color: '#f59e0b', tip: 'MACD Signal line — when MACD crosses above this line it\'s a buy signal, below is a sell signal' },
                                    { label: 'Histogram', value: computed.lastMacdHist?.toFixed(3), color: computed.lastMacdHist >= 0 ? '#22c55e' : '#ef4444', tip: 'MACD Histogram — the difference between MACD and Signal. Growing bars = strengthening trend' },
                                    { label: 'EMA 9', value: computed.ema9[computed.ema9.length - 1]?.toFixed(1), prefix: '₹', color: '#818cf8', tip: '9-day Exponential Moving Average — a fast-moving trend line that reacts quickly to price changes' },
                                    { label: 'EMA 21', value: computed.ema21[computed.ema21.length - 1]?.toFixed(1), prefix: '₹', color: '#f472b6', tip: '21-day Exponential Moving Average — a medium-speed trend line. Price above = bullish, below = bearish' },
                                    { label: 'SMA 50', value: computed.lastSma50?.toFixed(1), prefix: '₹', color: '#fbbf24', tip: '50-day Simple Moving Average — a widely watched medium-term trend indicator' },
                                    { label: 'SMA 200', value: computed.lastSma200?.toFixed(1), prefix: '₹', color: '#ef4444', tip: '200-day Simple Moving Average — the key long-term trend line. Price above = bull market, below = bear market' },
                                    { label: 'BB Upper', value: computed.lastBB?.upper?.toFixed(1), prefix: '₹', color: '#f59e0b', tip: 'Bollinger Band Upper — price near this level may be overextended and due for a pullback' },
                                    { label: 'BB Lower', value: computed.lastBB?.lower?.toFixed(1), prefix: '₹', color: '#f59e0b', tip: 'Bollinger Band Lower — price near this level may be oversold and due for a bounce' },
                                    { label: 'ATR (14)', value: computed.lastAtr?.toFixed(2), prefix: '₹', color: '#94a3b8', tip: 'Average True Range — measures daily volatility in rupees. Higher = more volatile, useful for setting stop-losses' },
                                    { label: 'SuperTrend', value: computed.lastSt === 1 ? 'BULLISH' : computed.lastSt === -1 ? 'BEARISH' : '—', color: computed.lastSt === 1 ? '#22c55e' : '#ef4444', tip: 'SuperTrend indicator — a trend-following overlay. Bullish = price above the line, Bearish = price below' },
                                ].filter(item => item.value != null && item.value !== 'null').map((item, i) => (
                                    <div key={i} className="bg-bg-card-hover rounded-xl p-3 cursor-help" title={item.tip}>
                                        <p className="text-[10px] text-text-muted uppercase tracking-wider mb-1">{item.label}</p>
                                        <p className="text-sm font-bold" style={{ color: item.color }}>
                                            {item.prefix || ''}{item.value}
                                        </p>
                                    </div>
                                ))}
                            </div>
                        </motion.div>

                        {/* ── Candlestick Patterns Button ── */}
                        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}>
                            <button
                                onClick={() => navigate(`/stock/${upperSymbol}/patterns`)}
                                className="w-full glass-card p-5 flex items-center justify-between group hover:border-accent-yellow/40 transition-all"
                            >
                                <div className="flex items-center gap-3">
                                    <span className="text-2xl">🕯️</span>
                                    <div className="text-left">
                                        <h3 className="text-sm font-bold text-text-highlight">Candlestick Patterns</h3>
                                        <p className="text-xs text-text-muted">Detect Hammer, Engulfing, Doji, Morning Star & more — drawn on the chart</p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-2 text-accent-yellow">
                                    <span className="text-xs font-semibold group-hover:underline">View Patterns →</span>
                                </div>
                            </button>
                        </motion.div>

                    </>
                )}
            </div>
            <PageFooter />
        </div>
    );
}

