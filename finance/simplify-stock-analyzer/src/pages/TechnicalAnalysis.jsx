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
    ChevronDown, ChevronUp, Info, HelpCircle,
} from 'lucide-react';
import PageFooter from '../components/ui/PageFooter';
import OverlayGuideModal from '../components/OverlayGuideModal';

// ─── Constants ───────────────────────────────────────────────────────────────
const CHART_RANGES = [
    { label: '1D', range: '1d', interval: '5m' },
    { label: '1W', range: '5d', interval: '15m' },
    { label: '1M', range: '1mo', interval: '1d' },
    { label: '3M', range: '3mo', interval: '1d' },
    { label: '6M', range: '6mo', interval: '1d' },
    { label: '1Y', range: '1y', interval: '1d' },
    { label: '2Y', range: '2y', interval: '1wk' },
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

function findSupportResistance(candles) {
    // Multi-timeframe pivot detection: use multiple lookback windows
    // to catch both sharp V-reversals (lb=2) and gradual pivots (lb=8)
    const rawSupports = [];
    const rawResistances = [];
    const lastPrice = candles[candles.length - 1].close;
    const totalCandles = candles.length;

    for (const lb of [1, 2, 3, 5, 8]) {
        for (let i = lb; i < candles.length - 1; i++) {
            const start = i - lb;
            const end = Math.min(candles.length - 1, i + lb);
            const lo = candles[i].low;
            const hi = candles[i].high;

            let isSwingLow = true, isSwingHigh = true;
            for (let j = start; j <= end; j++) {
                if (candles[j].low < lo) { isSwingLow = false; }
                if (candles[j].high > hi) { isSwingHigh = false; }
                if (!isSwingLow && !isSwingHigh) break;
            }

            if (isSwingLow) {
                const touches = countTouches(candles, lo, lo * 0.008);
                // Recency: recent pivots matter more (0.5x to 1.5x boost)
                const recency = 0.5 + (i / totalCandles);
                // Proximity: levels near current price are more actionable (1x to 2x)
                const dist = Math.abs(lo - lastPrice) / lastPrice;
                const proximity = dist < 0.03 ? 2 : dist < 0.08 ? 1.5 : dist < 0.15 ? 1.2 : 1;
                const score = touches * recency * proximity;
                rawSupports.push({ price: lo, idx: i, strength: touches, score });
            }
            if (isSwingHigh) {
                const touches = countTouches(candles, hi, hi * 0.008);
                const recency = 0.5 + (i / totalCandles);
                const dist = Math.abs(hi - lastPrice) / lastPrice;
                const proximity = dist < 0.03 ? 2 : dist < 0.08 ? 1.5 : dist < 0.15 ? 1.2 : 1;
                const score = touches * recency * proximity;
                rawResistances.push({ price: hi, idx: i, strength: touches, score });
            }
        }
    }

    // Split into zones relative to current price so both sides get fair coverage
    const supBelow = rawSupports.filter(s => s.price <= lastPrice);
    const supAbove = rawSupports.filter(s => s.price > lastPrice);
    const resBelow = rawResistances.filter(r => r.price <= lastPrice);
    const resAbove = rawResistances.filter(r => r.price > lastPrice);

    return {
        supports: [
            ...clusterLevels(supBelow, 5),
            ...clusterLevels(supAbove, 5),
        ].sort((a, b) => a.price - b.price),
        resistances: [
            ...clusterLevels(resBelow, 5),
            ...clusterLevels(resAbove, 5),
        ].sort((a, b) => a.price - b.price),
    };
}

function countTouches(candles, level, tol) {
    return candles.filter(c => Math.abs(c.low - level) < tol || Math.abs(c.high - level) < tol).length;
}

function clusterLevels(levels, maxCount = 10) {
    // Sort by composite score (touches × recency × proximity)
    const sorted = [...levels].sort((a, b) => b.score - a.score);
    const result = [];
    for (const lvl of sorted) {
        if (!result.some(r => Math.abs(r.price - lvl.price) / lvl.price < 0.008)) {
            result.push(lvl);
            if (result.length >= maxCount) break;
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

// ─── Overlay quick-info for popover ──────────────────────────────────────────
const OVERLAY_INFO = {
    showSR: {
        title: 'Support & Resistance',
        desc: 'Horizontal lines drawn at price zones where the market has reversed multiple times. Support acts as a floor (price bounces up); Resistance acts as a ceiling (price bounces down).',
        color: '#0ea5e9',
        href: '/visualizer/support-resistance',
        svg: (
            <svg viewBox="0 0 160 96" className="w-full" style={{ display: 'block' }}>
                <rect x="0" y="0" width="160" height="96" fill="#080f18" rx="6" />

                {/* Resistance zone (red shaded band at top) */}
                <rect x="0" y="14" width="160" height="8" fill="#ef4444" opacity="0.12" />
                <line x1="0" x2="160" y1="18" y2="18" stroke="#ef4444" strokeWidth="1.5" strokeDasharray="5,3" opacity="0.9" />
                <text x="4" y="12" fill="#ef4444" fontSize="6.5" fontFamily="sans-serif" fontWeight="bold">RESISTANCE — Ceiling 🔴</text>

                {/* Support zone (green shaded band at bottom) */}
                <rect x="0" y="74" width="160" height="8" fill="#22c55e" opacity="0.12" />
                <line x1="0" x2="160" y1="78" y2="78" stroke="#22c55e" strokeWidth="1.5" strokeDasharray="5,3" opacity="0.9" />
                <text x="4" y="92" fill="#22c55e" fontSize="6.5" fontFamily="sans-serif" fontWeight="bold">SUPPORT — Floor 🟢</text>

                {/* Price path: bouncing between s and r */}
                {/* Rise → hit resistance → fall → hit support → rise → hit resistance */}
                <polyline
                    points="8,78 30,18 55,78 82,18 108,78 135,18 155,30"
                    fill="none" stroke="#94a3b8" strokeWidth="1.5" opacity="0.6"
                    strokeLinejoin="round"
                />

                {/* Rejection arrows at resistance */}
                <text x="25" y="14" fill="#ef4444" fontSize="9" textAnchor="middle">↓</text>
                <text x="77" y="14" fill="#ef4444" fontSize="9" textAnchor="middle">↓</text>
                <text x="130" y="14" fill="#ef4444" fontSize="9" textAnchor="middle">↓</text>

                {/* Bounce arrows at support */}
                <text x="55" y="90" fill="#22c55e" fontSize="9" textAnchor="middle">↑</text>
                <text x="108" y="90" fill="#22c55e" fontSize="9" textAnchor="middle">↑</text>

                {/* Dots at bounce/rejection points */}
                <circle cx="30" cy="18" r="3" fill="#ef4444" opacity="0.9" />
                <circle cx="82" cy="18" r="3" fill="#ef4444" opacity="0.9" />
                <circle cx="135" cy="18" r="3" fill="#ef4444" opacity="0.9" />
                <circle cx="55" cy="78" r="3" fill="#22c55e" opacity="0.9" />
                <circle cx="108" cy="78" r="3" fill="#22c55e" opacity="0.9" />
            </svg>
        ),
    },
    showMAs: {
        title: 'Moving Averages',
        desc: 'Smooth lines that average the closing price over N days (e.g. 20, 50). They filter out noise and reveal the underlying trend direction.',
        color: '#818cf8',
        href: '/guide/moving-averages',
        svg: (
            <svg viewBox="0 0 160 80" className="w-full" style={{ display: 'block' }}>
                <rect x="0" y="0" width="160" height="80" fill="#080f18" rx="6" />
                {[12,22,32,42,52,62,72,82,92,102,112,122,132,142].map((x, i) => {
                    const bull = i % 3 !== 1;
                    const y = 40 - Math.sin(i * 0.5) * 16;
                    return <g key={x}>
                        <line x1={x} x2={x} y1={y - 6} y2={y + 10} stroke={bull ? '#22c55e' : '#ef4444'} strokeWidth="1" />
                        <rect x={x - 3} y={y - 2} width={6} height={6} fill={bull ? '#22c55e' : '#ef4444'} rx="1" />
                    </g>;
                })}
                <polyline points="12,42 22,38 32,34 42,32 52,30 62,33 72,36 82,38 92,35 102,32 112,28 122,26 132,29 142,32"
                    fill="none" stroke="#818cf8" strokeWidth="1.5" opacity="0.9" />
                <polyline points="12,46 22,43 32,40 42,39 52,38 62,40 72,42 82,44 92,41 102,38 112,35 122,34 132,36 142,38"
                    fill="none" stroke="#e879f9" strokeWidth="1" opacity="0.7" />
            </svg>
        ),
    },
    showBB: {
        title: 'Bollinger Bands',
        desc: 'Three lines: a 20-day SMA in the middle, with upper and lower bands at ±2 standard deviations. The bands widen during volatility and squeeze during calm periods.',
        color: '#f59e0b',
        href: '/guide/bollinger-bands',
        svg: (
            <svg viewBox="0 0 160 80" className="w-full" style={{ display: 'block' }}>
                <rect x="0" y="0" width="160" height="80" fill="#080f18" rx="6" />
                <path d="M12,20 C30,15 50,12 70,18 C90,24 110,28 142,22" fill="none" stroke="#f59e0b" strokeWidth="1" opacity="0.7" />
                <path d="M12,60 C30,65 50,68 70,62 C90,56 110,52 142,58" fill="none" stroke="#f59e0b" strokeWidth="1" opacity="0.7" />
                <path d="M12,20 C30,15 50,12 70,18 C90,24 110,28 142,22 L142,58 C110,52 90,56 70,62 C50,68 30,65 12,60 Z"
                    fill="#f59e0b" opacity="0.07" />
                <path d="M12,40 C30,38 50,36 70,40 C90,44 110,42 142,40" fill="none" stroke="#f59e0b" strokeWidth="1.5" opacity="0.9" />
                {[20,40,60,80,100,120,140].map((x, i) => {
                    const bull = i % 2 === 0;
                    const y = 40 + Math.sin(i) * 10;
                    return <g key={x}><rect x={x - 3} y={y - 4} width={6} height={8} fill={bull ? '#22c55e' : '#ef4444'} rx="1" /></g>;
                })}
            </svg>
        ),
    },
    showST: {
        title: 'SuperTrend',
        desc: 'A trailing stop indicator based on ATR. It plots GREEN below price in an uptrend and flips RED above price when the trend reverses, giving clear buy and sell signals.',
        color: '#22c55e',
        href: '/guide/supertrend',
        svg: (
            <svg viewBox="0 0 160 80" className="w-full" style={{ display: 'block' }}>
                <rect x="0" y="0" width="160" height="80" fill="#080f18" rx="6" />
                {[12,22,32,42,52,62,72,82,92,102,112,122,132,142].map((x, i) => {
                    const y = i < 7 ? 35 - i * 2 : 35 + (i - 7) * 1.5;
                    const bull = i < 8 || i > 10;
                    return <g key={x}><rect x={x - 3} y={y - 4} width={6} height={8} fill={bull ? '#22c55e' : '#ef4444'} rx="1" /></g>;
                })}
                <polyline points="12,58 22,56 32,54 42,52 52,50 62,48 72,46" fill="none" stroke="#22c55e" strokeWidth="2" opacity="0.85" />
                <polyline points="72,22 82,22 92,22" fill="none" stroke="#ef4444" strokeWidth="2" opacity="0.85" />
                <polyline points="92,42 102,44 112,47 122,48 132,50 142,52" fill="none" stroke="#22c55e" strokeWidth="2" opacity="0.85" />
            </svg>
        ),
    },
    showFib: {
        title: 'Fibonacci Retracement',
        desc: 'Horizontal levels drawn at 23.6%, 38.2%, 50%, 61.8% and 78.6% of a major price move. These golden-ratio zones often act as support or resistance during pullbacks.',
        color: '#a78bfa',
        href: '/guide/fibonacci',
        svg: (
            <svg viewBox="0 0 160 80" className="w-full" style={{ display: 'block' }}>
                <rect x="0" y="0" width="160" height="80" fill="#080f18" rx="6" />
                {[8,22,36,50,64,78,92,106,120,134,148].map((x, i) => {
                    const y = 60 - i * 3.5;
                    const bull = i % 3 !== 1;
                    return <g key={x}><rect x={x - 3} y={y - 4} width={6} height={8} fill={bull ? '#22c55e' : '#ef4444'} rx="1" /></g>;
                })}
                {[{y:12,l:'0%',o:0.5},{y:24,l:'23.6%',o:0.6},{y:34,l:'38.2%',o:0.85},{y:42,l:'50%',o:0.85},{y:50,l:'61.8%',o:0.85},{y:60,l:'78.6%',o:0.55},{y:70,l:'100%',o:0.4}].map(({y,l,o}) => (
                    <g key={l}>
                        <line x1="8" x2="152" y1={y} y2={y} stroke="#a78bfa" strokeWidth={l==='38.2%'||l==='50%'||l==='61.8%'?1.5:0.8} opacity={o} strokeDasharray="3,3" />
                        <text x="154" y={y+3} fill="#a78bfa" fontSize="5" fontFamily="monospace" opacity={o}>{l}</text>
                    </g>
                ))}
            </svg>
        ),
    },
};

// ─── Main Component ───────────────────────────────────────────────────────────
export default function TechnicalAnalysis() {
    const { symbol } = useParams();
    const navigate = useNavigate();
    const upperSymbol = symbol?.toUpperCase() || 'RELIANCE';

    const [range, setRange] = useState('3M');
    const [candles, setCandles] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [hover, setHover] = useState(null); // { i, x, y }
    const [chartSource, setChartSource] = useState('groww'); // 'groww' | 'yahoo'
    const [showFib, setShowFib] = useState(true);
    const [showBB, setShowBB] = useState(true);
    const [showSR, setShowSR] = useState(true);
    const [showST, setShowST] = useState(true);
    const [showMAs, setShowMAs] = useState(true);
    const [activePopover, setActivePopover] = useState(null); // overlay key

    const [zoom, setZoom] = useState(1);
    const [pan, setPan] = useState(0);
    const [isDragging, setIsDragging] = useState(false);
    const [clickedLine, setClickedLine] = useState(null);
    const panRef = useRef(0);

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
        const qs = `/api/chart-candles?symbol=${encodeURIComponent(upperSymbol)}&exchange=NSE&range=${rangeObj.range}`;
        fetch(qs)
            .then(r => r.json())
            .then(d => {
                if (cancelled) return;
                if (d.success && d.candles?.length > 3) { setCandles(d.candles); setChartSource(d.source || 'groww'); }
                else setError(d.error || 'No candle data returned');
            })
            .catch(e => { if (!cancelled) setError(e.message); })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, [range, upperSymbol]);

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
    const totalCandles = candles.length;
    const visibleCount = Math.max(20, Math.floor(totalCandles / zoom));
    const maxPan = Math.max(0, totalCandles - visibleCount);
    const clampedPan = Math.max(0, Math.min(maxPan, pan));
    const visibleStart = Math.max(0, totalCandles - visibleCount - clampedPan);
    const visibleEnd = Math.min(totalCandles - 1, visibleStart + visibleCount - 1);
    const plotW = W - PAD.left - PAD.right;

    const inView = i => i >= Math.floor(visibleStart) - 1 && i <= Math.ceil(visibleEnd) + 1;
    const scopedPolyline = (arr, yFn) => {
        let pts = [];
        const s = Math.max(0, Math.floor(visibleStart) - 1);
        const e = Math.min(arr.length - 1, Math.ceil(visibleEnd) + 1);
        for (let i = s; i <= e; i++) {
            if (arr[i] != null) pts.push(`${xFor(i).toFixed(1)},${yFn(arr[i]).toFixed(1)}`);
        }
        return pts.join(' ');
    };

    const { xFor, yFor, yForRsi, yForMacd, yForVol } = useMemo(() => {
        if (!candles.length || !computed) return {};
        const visibleCandles = candles.slice(visibleStart, visibleEnd + 1);
        const allPrices = visibleCandles.flatMap(c => [c.open, c.high, c.low, c.close]).filter(Boolean);
        const minP = Math.min(...allPrices);
        const maxP = Math.max(...allPrices);
        const prRange = maxP - minP || 1;
        const pad = prRange * 0.05;

        const plotH = CH - PAD.top - PAD.bottom;
        const xFor = i => PAD.left + ((i - visibleStart) / Math.max(visibleCount - 1, 1)) * plotW;
        const yFor = p => PAD.top + (1 - (p - minP + pad) / (prRange + 2 * pad)) * plotH;

        // RSI panel (below main)
        const rsiTop = CH + GAP;
        const yForRsi = v => rsiTop + PAD.top / 2 + (1 - (v - 0) / 100) * (RSI_H - PAD.top / 2 - 8);

        // MACD panel
        const macdTop = CH + GAP + RSI_H + GAP;
        const macdVals = computed.macdHist.slice(visibleStart, visibleEnd + 1).filter(v => v != null);
        const macdExtent = macdVals.length ? Math.max(Math.abs(Math.min(...macdVals)), Math.abs(Math.max(...macdVals))) * 1.1 : 1;
        const yForMacd = v => macdTop + PAD.top / 2 + (1 - (v + macdExtent) / (2 * macdExtent)) * (MACD_H - PAD.top / 2 - 8);

        // Volume panel
        const volTop = CH + GAP + RSI_H + GAP + MACD_H + GAP;
        const maxVol = Math.max(...computed.vols.slice(visibleStart, visibleEnd + 1).filter(v => v > 0), 1);
        const yForVol = v => volTop + (VOL_H - 8) * (1 - v / maxVol);

        return { xFor, yFor, yForRsi, yForMacd, yForVol, minP, maxP: maxP + pad, prRange, macdExtent };
    }, [candles, computed, visibleStart, visibleEnd, visibleCount, plotW]);

    // ── Hover handlers ──────────────────────────────────────────────────────
    const handleMouseDown = e => {
        setIsDragging(true);
        panRef.current = e.clientX;
    };
    const handleMouseUp = () => setIsDragging(false);
    const handleMouseLeave = () => {
        setIsDragging(false);
        setHover(null);
    };

    const handleMouseMove = e => {
        if (!svgRef.current || !candles.length) return;
        const rect = svgRef.current.getBoundingClientRect();
        if (isDragging) {
            const dx = e.clientX - panRef.current;
            const candlesMoved = -(dx / rect.width) * (candles.length / zoom) * 0.8;
            setPan(p => Math.max(0, Math.min(totalCandles - visibleCount, p + candlesMoved)));
            panRef.current = e.clientX;
            return;
        }
        if (!xFor) return;

        const rawX = (e.clientX - rect.left) / rect.width * W;
        const relativeIdx = ((rawX - PAD.left) / plotW) * (visibleCount - 1);
        const idx = Math.round(relativeIdx + visibleStart);
        const i = Math.max(visibleStart, Math.min(visibleEnd, idx));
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
        ? [
            Math.floor(visibleStart),
            Math.floor(visibleStart + visibleCount * 0.2),
            Math.floor(visibleStart + visibleCount * 0.4),
            Math.floor(visibleStart + visibleCount * 0.6),
            Math.floor(visibleStart + visibleCount * 0.8),
            Math.floor(visibleStart + visibleCount - 1)
          ].filter(i => i >= 0 && i < candles.length)
        : [];

    const candleBodyW = Math.max(2, Math.min(10, (W - PAD.left - PAD.right) / Math.max(visibleCount, 1) * 0.55));

    // ── Render ─────────────────────────────────────────────────────────────
    return (
        <div className="min-h-screen pb-12 bg-bg-primary">
            {/* Overlay guide modal */}
            {activePopover && (
                <OverlayGuideModal overlayKey={activePopover} onClose={() => setActivePopover(null)} />
            )}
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
                            <p className="text-xs text-text-muted">{chartSource === 'groww' ? 'Groww' : 'Yahoo Finance'} · {range} candles</p>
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

                        {/* ── Toggles & Controls Row ── */}
                        <div className="flex flex-wrap lg:flex-nowrap items-center justify-between gap-4">
                            {/* Overlay toggles */}
                            <div className="flex flex-nowrap items-center gap-2 text-xs overflow-x-auto pb-0.5 scrollbar-none">
                                <span className="text-text-muted font-medium mr-1 flex items-center gap-2">
                                    Overlays:
                                </span>
                            {[
                                { key: 'showMAs', state: showMAs, set: setShowMAs, label: 'MA Lines', color: '#818cf8' },
                                { key: 'showBB', state: showBB, set: setShowBB, label: 'Bollinger Bands', color: '#f59e0b' },
                                { key: 'showST', state: showST, set: setShowST, label: 'SuperTrend', color: '#22c55e' },
                                { key: 'showSR', state: showSR, set: setShowSR, label: 'Support/Resistance', color: '#0ea5e9' },
                                { key: 'showFib', state: showFib, set: setShowFib, label: 'Fibonacci', color: '#a78bfa' },
                            ].map(({ key, state, set, label, color }) => {
                                const info = OVERLAY_INFO[key];
                                const isOpen = activePopover === key;
                                return (
                                    <div key={key} className="relative">
                                        {/* Unified pill */}
                                        <div
                                            className="flex items-center rounded-full border transition-all overflow-hidden"
                                            style={{ 
                                                borderColor: state ? color : `${color}40`,
                                                backgroundColor: state ? `${color}10` : 'transparent',
                                                color: state ? color : '#888'
                                            }}
                                        >
                                            {/* Label half */}
                                            <button
                                                onClick={() => set(v => !v)}
                                                title={`Toggle ${label} on chart`}
                                                className="flex items-center gap-1.5 pl-3 pr-2 py-1 whitespace-nowrap cursor-pointer hover:bg-white/5 transition-colors"
                                            >
                                                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: state ? color : '#555' }} />
                                                <span className="font-medium text-xs">{label}</span>
                                            </button>

                                            {/* Divider */}
                                            <span className="w-px self-stretch" style={{ backgroundColor: state ? `${color}40` : '#ffffff20' }} />

                                            {/* ? half */}
                                            <button
                                                onClick={() => setActivePopover(isOpen ? null : key)}
                                                title={`What is ${label}?`}
                                                className="flex items-center justify-center px-2 py-1 hover:bg-white/5 transition-colors cursor-pointer"
                                            >
                                                <HelpCircle className="w-3.5 h-3.5" />
                                            </button>
                                        </div>

                                        {/* popover handled by OverlayGuideModal below */}
                                    </div>
                                );
                            })}
                            </div>

                            {/* Zoom & Pan Controls */}
                            <div className="flex items-center gap-1 bg-bg-card border border-border rounded-lg p-1 shadow-sm shrink-0 ml-auto">
                                <button onClick={() => setZoom(z => Math.min(10, z + 0.5))} className="p-1 hover:bg-white/10 rounded text-text-muted hover:text-text-primary flex-shrink-0" title="Zoom In">
                                    <span className="font-mono text-sm leading-none block px-1">+</span>
                                </button>
                                <button onClick={() => { setZoom(1); setPan(0); }} className="p-1 px-2 hover:bg-white/10 rounded text-text-muted hover:text-text-primary text-xs font-semibold whitespace-nowrap" title="Reset Zoom">
                                    Reset
                                </button>
                                <button onClick={() => setZoom(z => Math.max(1, z - 0.5))} className="p-1 hover:bg-white/10 rounded text-text-muted hover:text-text-primary flex-shrink-0" title="Zoom Out">
                                    <span className="font-mono text-sm leading-none block px-1">-</span>
                                </button>
                            </div>
                        </div>

                        {/* ── Main chart panel ── */}
                        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
                            className="glass-card p-3 overflow-x-auto relative">
                            
                            {/* Clicked Line Pill Toast */}
                            {clickedLine && (
                                <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}
                                    className="absolute top-4 left-1/2 -translate-x-1/2 z-10 bg-bg-card border shadow-xl rounded-xl px-4 py-2 flex items-center gap-2"
                                    style={{ borderColor: clickedLine.type === 'Support' ? '#22c55e40' : '#ef444440' }}>
                                    <span className="text-xs font-semibold" style={{ color: clickedLine.type === 'Support' ? '#22c55e' : '#ef4444' }}>{clickedLine.type}:</span>
                                    <span className="text-sm font-bold text-text-highlight">₹{clickedLine.price.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
                                    <button onClick={() => setClickedLine(null)} className="ml-2 text-text-muted hover:text-text-primary">×</button>
                                </motion.div>
                            )}

                            <svg ref={svgRef}
                                viewBox={`0 0 ${W} ${totalH}`}
                                className={`w-full select-none ${isDragging ? 'cursor-grabbing' : 'cursor-crosshair'}`}
                                style={{ minWidth: 600, touchAction: 'none' }}
                                onMouseDown={handleMouseDown}
                                onMouseUp={handleMouseUp}
                                onMouseMove={handleMouseMove}
                                onMouseLeave={handleMouseLeave}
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
                                    const labelText = f.label;
                                    return (
                                        <g key={i}>
                                            <line x1={PAD.left} x2={W - PAD.right} y1={y} y2={y}
                                                stroke="#a78bfa" strokeWidth={isKey ? 1.5 : 1}
                                                strokeOpacity={isKey ? 0.7 : 0.4} strokeDasharray={isKey ? "6,3" : "4,4"} />
                                            {/* Background pill for readability */}
                                            <rect x={W - PAD.right + 2} y={y - 6} width={labelText.length * 5.5 + 6} height={13}
                                                rx={3} fill="#1a1a2e" fillOpacity="0.85" stroke="#a78bfa" strokeWidth={isKey ? 0.8 : 0.4} strokeOpacity={isKey ? 0.6 : 0.3} />
                                            <text x={W - PAD.right + 5} y={y + 3} fontSize={isKey ? 10 : 9}
                                                fill="#a78bfa" opacity={isKey ? 1.0 : 0.85} fontWeight={isKey ? 'bold' : 'normal'}>
                                                {labelText}
                                            </text>
                                        </g>
                                    );
                                })}

                                {/* ── Support levels ── */}
                                {showSR && computed.supports.map((s, i) => {
                                    const y = yFor(s.price);
                                    // Clamp to chart area — allow levels slightly outside visible range
                                    const yClamp = Math.max(PAD.top - 5, Math.min(CH - PAD.bottom + 5, y));
                                    // Only hide if VERY far outside (more than 15% of chart height)
                                    if (y < PAD.top - CH * 0.15 || y > CH - PAD.bottom + CH * 0.15) return null;
                                    const isOffscreen = y < PAD.top || y > CH - PAD.bottom;
                                    return (
                                        <g key={`s-${i}`} onClick={() => setClickedLine({ type: 'Support', price: s.price })} className="cursor-pointer hover:opacity-100 transition-opacity" opacity={isOffscreen ? '0.35' : '0.6'}>
                                            <line x1={PAD.left} x2={W - PAD.right} y1={yClamp} y2={yClamp}
                                                stroke="#22c55e" strokeWidth={isOffscreen ? '1' : '2'} strokeDasharray="6,3" />
                                            {/* Invisible thicker line for easier clicking */}
                                            <line x1={PAD.left} x2={W - PAD.right} y1={yClamp} y2={yClamp} stroke="transparent" strokeWidth="15" />
                                            <text x={PAD.left + 4} y={yClamp - 3} fontSize="9" fill="#22c55e" fontWeight="bold">
                                                S{i + 1} {fmtP(s.price)}
                                            </text>
                                        </g>
                                    );
                                })}

                                {/* ── Resistance levels ── */}
                                {showSR && computed.resistances.map((r, i) => {
                                    const y = yFor(r.price);
                                    const yClamp = Math.max(PAD.top - 5, Math.min(CH - PAD.bottom + 5, y));
                                    if (y < PAD.top - CH * 0.15 || y > CH - PAD.bottom + CH * 0.15) return null;
                                    const isOffscreen = y < PAD.top || y > CH - PAD.bottom;
                                    return (
                                        <g key={`r-${i}`} onClick={() => setClickedLine({ type: 'Resistance', price: r.price })} className="cursor-pointer hover:opacity-100 transition-opacity" opacity={isOffscreen ? '0.35' : '0.6'}>
                                            <line x1={PAD.left} x2={W - PAD.right} y1={yClamp} y2={yClamp}
                                                stroke="#ef4444" strokeWidth={isOffscreen ? '1' : '2'} strokeDasharray="6,3" />
                                            {/* Invisible thicker line for easier clicking */}
                                            <line x1={PAD.left} x2={W - PAD.right} y1={yClamp} y2={yClamp} stroke="transparent" strokeWidth="15" />
                                            <text x={PAD.left + 4} y={yClamp - 3} fontSize="9" fill="#ef4444" fontWeight="bold">
                                                R{i + 1} {fmtP(r.price)}
                                            </text>
                                        </g>
                                    );
                                })}

                                {/* ── Bollinger Bands ── */}
                                {showBB && (
                                    <g clipPath="url(#mainClip)">
                                        {/* Upper band */}
                                        <polyline
                                            points={scopedPolyline(computed.bb.map(b => b.upper), yFor)}
                                            fill="none" stroke="#f59e0b" strokeWidth="0.8" strokeOpacity="0.5" />
                                        {/* Lower band */}
                                        <polyline
                                            points={scopedPolyline(computed.bb.map(b => b.lower), yFor)}
                                            fill="none" stroke="#f59e0b" strokeWidth="0.8" strokeOpacity="0.5" />
                                        {/* Middle band (SMA20) */}
                                        <polyline
                                            points={scopedPolyline(computed.bb.map(b => b.mid), yFor)}
                                            fill="none" stroke="#f59e0b" strokeWidth="0.5" strokeOpacity="0.3"
                                            strokeDasharray="3,2" />
                                    </g>
                                )}

                                {/* ── SuperTrend line ── */}
                                {showST && candles.map((c, i) => {
                                    if (!inView(i) || i === 0 || computed.stDir[i] == null) return null;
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
                                        <polyline points={scopedPolyline(computed.ema9, yFor)}
                                            fill="none" stroke="#818cf8" strokeWidth="1" strokeOpacity="0.8" />
                                        <polyline points={scopedPolyline(computed.ema21, yFor)}
                                            fill="none" stroke="#f472b6" strokeWidth="1" strokeOpacity="0.8" />
                                        <polyline points={scopedPolyline(computed.sma50, yFor)}
                                            fill="none" stroke="#fbbf24" strokeWidth="1.5" strokeOpacity="0.7" />
                                        <polyline points={scopedPolyline(computed.sma200, yFor)}
                                            fill="none" stroke="#ef4444" strokeWidth="1.5" strokeOpacity="0.7" />
                                    </g>
                                )}

                                {/* ── Candlesticks ── */}
                                {candles.map((c, i) => {
                                    if (!inView(i)) return null;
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
                                                points={scopedPolyline(computed.rsi, yForRsi)}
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
                                                if (!inView(i) || v == null) return null;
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
                                            <polyline points={scopedPolyline(computed.macdLine, yForMacd)}
                                                fill="none" stroke="#06b6d4" strokeWidth="1.2" strokeLinejoin="round" />
                                            {/* Signal line */}
                                            <polyline points={scopedPolyline(computed.signalLine, yForMacd)}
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
                                                if (!inView(i) || !v) return null;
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

