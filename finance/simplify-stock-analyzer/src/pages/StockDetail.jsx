import { useParams, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion'; // eslint-disable-line
import { useState, useEffect, useRef, useMemo } from 'react';
import { ArrowLeft, TrendingUp, TrendingDown, Shield, Zap, DollarSign, BarChart3, Activity, Target, Loader2, Wifi, WifiOff, Tag, Info, Newspaper, ExternalLink, ChevronUp, ChevronDown } from 'lucide-react';
import ScoreGauge from '../components/ui/ScoreGauge';
import SubScoreBar from '../components/ui/SubScoreBar';
import MetricCard from '../components/ui/MetricCard';
import LearnTooltip from '../components/ui/LearnTooltip';
import { calculateFundamentalScore } from '../engine/fundamentalScorer';
import { calculateTechnicalScore } from '../engine/technicalScorer';
import { combineInsights } from '../engine/insightCombiner';
import { calculateGrahamFairValue } from '../engine/fairValueCalculator';
import { getFundamentals, getPatterns, getLtp, resolveInstrument, getEtfTechnicals, getYahooTechnicals, getNseQuote, getStockNews, getNseEtfInfo, getNseInav, getNseIndexInfo, getNseIndexConstituents, getNseTradeInfo, getNseCorporateInfo, peekCache } from '../services/growwService';

const subScoreIcons = {
    profitability: DollarSign,
    valuation: Target,
    safety: Shield,
    growth: TrendingUp,
    cashFlow: Zap,
    trend: TrendingUp,
    momentum: Activity,
    volatility: BarChart3,
    volume: BarChart3,
    patterns: Target,
};

function Skeleton({ className = '' }) {
    return <div className={`animate-pulse bg-bg-card-hover rounded-lg ${className}`} />;
}

// ── Stock News Section ──────────────────────────────────────────────────────
function StockNewsSection({ symbol, companyName }) {
    const [news, setNews] = useState([]);
    const [loading, setLoading] = useState(true);
    const [source, setSource] = useState(null);
    const [now, setNow] = useState(Date.now);

    // Reset loading during render when symbol changes
    const [prevSymbol, setPrevSymbol] = useState(symbol);
    if (prevSymbol !== symbol) {
        setPrevSymbol(symbol);
        setLoading(true);
    }

    useEffect(() => {
        let cancelled = false;
        getStockNews(symbol, companyName).then(r => {
            if (!cancelled) { setNews(r.data); setSource(r.source); setNow(Date.now()); setLoading(false); }
        });
        return () => { cancelled = true; };
    }, [symbol]); // eslint-disable-line

    const relTime = iso => {
        if (!iso) return '';
        const diff = (now - new Date(iso).getTime()) / 1000;
        if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
        if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
        if (diff < 604800) return `${Math.floor(diff / 86400)}d ago`;
        return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    };

    return (
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12 }}
            className="glass-card p-6 mb-8">
            <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-bold text-text-highlight flex items-center gap-2">
                    <Newspaper className="w-5 h-5 text-accent-yellow" />
                    Latest News
                </h3>
                {source && <span className="text-xs text-text-muted">via {source}</span>}
            </div>
            {loading && (
                <div className="space-y-3">
                    {[1, 2, 3, 4].map(i => (
                        <div key={i} className="flex gap-3">
                            <Skeleton className="w-16 h-16 flex-shrink-0" />
                            <div className="flex-1 space-y-2">
                                <Skeleton className="h-4 w-full" />
                                <Skeleton className="h-3 w-2/3" />
                            </div>
                        </div>
                    ))}
                </div>
            )}
            {!loading && news.length === 0 && (
                <p className="text-text-muted text-sm text-center py-4">No recent news found for {symbol}.</p>
            )}
            {!loading && news.length > 0 && (
                <div className="divide-y divide-border">
                    {news.map((item, i) => (
                        <a key={i} href={item.link} target="_blank" rel="noopener noreferrer"
                            className="flex gap-3 py-3 group hover:bg-bg-card-hover rounded-lg px-2 -mx-2 transition-colors">
                            {item.thumbnail ? (
                                <img src={item.thumbnail} alt="" loading="lazy" className="w-16 h-16 rounded-lg object-cover flex-shrink-0 bg-bg-card" />
                            ) : (
                                <div className="w-16 h-16 rounded-lg flex-shrink-0 bg-bg-card-hover flex items-center justify-center">
                                    <Newspaper className="w-6 h-6 text-text-muted" />
                                </div>
                            )}
                            <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium text-text-highlight leading-snug group-hover:text-accent-yellow transition-colors line-clamp-2">
                                    {item.title}
                                    <ExternalLink className="w-3 h-3 inline ml-1 opacity-0 group-hover:opacity-60 transition-opacity" />
                                </p>
                                <div className="flex items-center gap-2 mt-1.5">
                                    {item.publisher && <span className="text-xs text-accent-cyan">{item.publisher}</span>}
                                    {item.publisher && item.publishedAt && <span className="text-text-muted text-xs">·</span>}
                                    {item.publishedAt && <span className="text-xs text-text-muted">{relTime(item.publishedAt)}</span>}
                                </div>
                            </div>
                        </a>
                    ))}
                </div>
            )}
        </motion.div>
    );
}

// ── ETF Price Chart (pure SVG — no extra dependencies) ─────────────────────
const CHART_RANGES = [
    { label: '1D', range: '1d' },
    { label: '1W', range: '5d' },
    { label: '3M', range: '3mo' },
    { label: '6M', range: '6mo' },
    { label: '1Y', range: '1y' },
    { label: '5Y', range: '5y' },
    { label: 'All', range: 'max' },
];

function EtfPriceChart({ candles: initialCandles, symbol, exchange = 'NSE', valuationMetrics, initialSource }) {
    // ── ALL HOOKS AT TOP ──
    const [selectedRange, setSelectedRange] = useState('3M');
    const [chartMode, setChartMode] = useState('price'); // 'price' | 'pe' | 'pb'
    const [chartType, setChartType] = useState('line'); // 'line' | 'candle'
    const [candles, setCandles] = useState(initialCandles || []);
    const [fetching, setFetching] = useState(false);
    const [hover, setHover] = useState(null);
    const [chartSource, setChartSource] = useState(initialSource || 'groww');
    const svgRef = useRef(null);

    // Drag-to-select state
    const [isDragging, setIsDragging] = useState(false);
    const [dragStart, setDragStart] = useState(null);
    const [dragEnd, setDragEnd] = useState(null);
    const [selection, setSelection] = useState(null); // { start, end } confirmed

    // Sync initial candles from prop; reset when switching back to 3M
    const [prevInitialCandles, setPrevInitialCandles] = useState(initialCandles);
    const [prevSelectedRange, setPrevSelectedRange] = useState(selectedRange);
    if (prevInitialCandles !== initialCandles) {
        setPrevInitialCandles(initialCandles);
        setCandles(initialCandles || []);
        setSelection(null);
    }
    if (selectedRange === '3M' && prevSelectedRange !== '3M') {
        setCandles(initialCandles || []);
        setSelection(null);
    }
    if (prevSelectedRange !== selectedRange) {
        setPrevSelectedRange(selectedRange);
    }

    // Fetch new candles when range changes
    const [prevFetchKey, setPrevFetchKey] = useState(`${selectedRange}|${symbol}`);
    const fetchKey = `${selectedRange}|${symbol}`;
    if (prevFetchKey !== fetchKey && selectedRange !== '3M') {
        setPrevFetchKey(fetchKey);
        setFetching(true);
        setHover(null);
        setSelection(null);
    } else if (prevFetchKey !== fetchKey) {
        setPrevFetchKey(fetchKey);
    }

    useEffect(() => {
        if (selectedRange === '3M') { setChartSource(initialSource || 'groww'); return; }
        const range = CHART_RANGES.find(r => r.label === selectedRange)?.range || '3mo';
        fetch(`/api/chart-candles?symbol=${encodeURIComponent(symbol)}&exchange=${exchange}&range=${range}`, {
            signal: AbortSignal.timeout(15000),
        }).then(r => r.json()).then(d => {
            if (d.success && d.candles?.length > 0) { setCandles(d.candles); setChartSource(d.source || 'groww'); }
        }).catch(() => { }).finally(() => setFetching(false));
    }, [selectedRange, symbol]); // eslint-disable-line

    // SVG dimensions
    const W = 800, H = 220, PAD = { top: 16, right: 16, bottom: 32, left: 60 };

    const hasData = candles.length >= 2;
    const closes = hasData ? candles.map(c => c.close) : [0, 1];

    // ── Derive historical P/E and P/B from candle prices + current ratios ──
    const vm = valuationMetrics || {};
    const currentPrice = hasData ? closes[closes.length - 1] : 0;
    // Back-calculate EPS and Book Value from current price & ratios
    const eps = (vm.pe > 0 && currentPrice > 0) ? currentPrice / vm.pe : null;
    const bookVal = (vm.pb > 0 && currentPrice > 0) ? currentPrice / vm.pb : null;
    // Historical series
    const peValues = (eps && hasData) ? candles.map(c => c.close / eps) : null;
    const pbValues = (bookVal && hasData) ? candles.map(c => c.close / bookVal) : null;
    const hasPE = peValues && peValues.length >= 2;
    const hasPB = pbValues && pbValues.length >= 2;

    // ── Determine what data to plot based on chartMode ──
    const isValuationMode = chartMode === 'pe' || chartMode === 'pb';
    const activeValues = chartMode === 'pe' ? peValues : chartMode === 'pb' ? pbValues : closes;
    const activeLabel = chartMode === 'pe' ? 'P/E Ratio' : chartMode === 'pb' ? 'P/B Ratio' : null;
    const activePrefix = chartMode === 'price' ? '₹' : '';

    // For price range: use OHLC if available for candle mode, else just closes
    const allPrices = hasData && chartMode === 'price'
        ? candles.flatMap(c => [c.close, c.open ?? c.close, c.high ?? c.close, c.low ?? c.close])
        : (activeValues || [0, 1]);
    const plotValues = activeValues || closes;
    const minP = Math.min(...allPrices);
    const maxP = Math.max(...allPrices);
    const prRange = maxP - minP || 1;
    const bullish = hasData ? plotValues[plotValues.length - 1] >= plotValues[0] : true;
    const lineColor = isValuationMode ? '#a78bfa' : (bullish ? '#22c55e' : '#ef4444');
    const gradId = `etfGrad_${symbol}_${chartMode}`;

    const xFor = i => PAD.left + (i / Math.max(candles.length - 1, 1)) * (W - PAD.left - PAD.right);
    const yFor = p => PAD.top + (1 - (p - minP) / prRange) * (H - PAD.top - PAD.bottom);

    // Candle body width — tighter for more candles
    const candleBodyW = Math.max(1.5, Math.min(8, (W - PAD.left - PAD.right) / candles.length * 0.6));

    const pts = useMemo(() => hasData ? plotValues.map((v, i) => `${xFor(i).toFixed(1)},${yFor(v).toFixed(1)}`).join(' ') : '', [hasData, plotValues, candles.length, minP, prRange]);
    const areaPath = useMemo(() => hasData
        ? `M${xFor(0).toFixed(1)},${yFor(plotValues[0]).toFixed(1)} ` +
        plotValues.slice(1).map((v, i) => `L${xFor(i + 1).toFixed(1)},${yFor(v).toFixed(1)}`).join(' ') +
        ` L${xFor(plotValues.length - 1).toFixed(1)},${(H - PAD.bottom).toFixed(1)} L${PAD.left},${(H - PAD.bottom).toFixed(1)} Z`
        : '', [hasData, plotValues, candles.length, minP, prRange]);

    const labelIdxs = hasData ? [0, Math.floor(candles.length * 0.25), Math.floor(candles.length * 0.5), Math.floor(candles.length * 0.75), candles.length - 1] : [];
    const is1D = selectedRange === '1D';
    const fmtTs = ts => is1D
        ? new Date(ts).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
        : new Date(ts).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: candles.length > 365 ? '2-digit' : undefined });

    const yLabels = hasData ? [minP, minP + prRange * 0.25, minP + prRange * 0.5, minP + prRange * 0.75, maxP] : [];
    const fmtYLabel = v => {
        if (chartMode === 'price') return `₹${v >= 1000 ? (v / 1000).toFixed(1) + 'k' : v.toFixed(0)}`;
        return v.toFixed(1);
    };

    // Mean line for valuation modes
    const meanVal = isValuationMode && hasData ? plotValues.reduce((a, b) => a + b, 0) / plotValues.length : null;

    // ── Drag helpers ──
    const getIdxFromClientX = clientX => {
        const rect = svgRef.current?.getBoundingClientRect();
        if (!rect) return null;
        const rawX = (clientX - rect.left) / rect.width * W;
        const idx = Math.round((rawX - PAD.left) / (W - PAD.left - PAD.right) * (candles.length - 1));
        return Math.max(0, Math.min(candles.length - 1, idx));
    };

    const handleMouseDown = e => {
        if (!hasData) return;
        const idx = getIdxFromClientX(e.clientX);
        if (idx === null) return;
        setIsDragging(true);
        setDragStart(idx);
        setDragEnd(idx);
        setSelection(null);
        setHover(null);
        e.preventDefault();
    };

    const rafRef = useRef(null);
    const handleMouseMove = e => {
        if (!hasData) return;
        if (rafRef.current) return; // throttle: skip if pending rAF
        rafRef.current = requestAnimationFrame(() => {
            rafRef.current = null;
            const idx = getIdxFromClientX(e.clientX);
            if (idx === null) return;
            if (isDragging) {
                setDragEnd(idx);
            } else {
                setHover({ i: idx, x: xFor(idx), y: yFor(plotValues[idx]), candle: candles[idx], val: plotValues[idx] });
            }
        });
    };

    const handleMouseUp = () => {
        if (!isDragging) return;
        setIsDragging(false);
        if (dragStart !== null && dragEnd !== null) {
            const s = Math.min(dragStart, dragEnd);
            const e = Math.max(dragStart, dragEnd);
            if (e - s >= 2) {
                setSelection({ start: s, end: e });
            }
        }
        setDragStart(null);
        setDragEnd(null);
    };

    const handleMouseLeave = () => {
        if (isDragging) handleMouseUp();
        setHover(null);
    };

    // ── Active selection (during drag or confirmed) ──
    const activeStart = isDragging
        ? (dragStart !== null && dragEnd !== null ? Math.min(dragStart, dragEnd) : null)
        : selection?.start ?? null;
    const activeEnd = isDragging
        ? (dragStart !== null && dragEnd !== null ? Math.max(dragStart, dragEnd) : null)
        : selection?.end ?? null;
    const hasSelection = activeStart !== null && activeEnd !== null && activeEnd > activeStart;

    const selReturn = hasSelection
        ? ((plotValues[activeEnd] - plotValues[activeStart]) / plotValues[activeStart]) * 100
        : null;
    const selColor = selReturn !== null ? (selReturn >= 0 ? '#22c55e' : '#ef4444') : '#22c55e';

    // Midpoint X for selection badge
    const selMidX = hasSelection ? (xFor(activeStart) + xFor(activeEnd)) / 2 : 0;
    const badgeW = 148, badgeH = 44;
    const badgeX = Math.min(Math.max(selMidX - badgeW / 2, PAD.left), W - PAD.right - badgeW);

    // Mode tabs config
    const modeTabs = [
        { key: 'price', label: 'Price' },
        ...(hasPE ? [{ key: 'pe', label: 'PE Ratio' }] : []),
        ...(hasPB ? [{ key: 'pb', label: 'Price to Book' }] : []),
    ];

    return (
        <div className="glass-card p-5">
            {/* Header */}
            <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-base font-bold text-text-highlight flex items-center gap-2">
                        <TrendingUp className="w-4 h-4 text-accent-cyan" />
                        {isValuationMode ? activeLabel : 'Price Chart'}
                    </h3>
                    {/* Mode toggle: Price | PE Ratio | Price to Book */}
                    {modeTabs.length > 1 && (
                        <div className="flex items-center rounded-lg border border-border overflow-hidden">
                            {modeTabs.map(({ key, label }) => (
                                <button key={key}
                                    onClick={() => { setChartMode(key); setHover(null); setSelection(null); }}
                                    className={`px-3 py-1 text-xs font-semibold transition-all ${key !== 'price' ? 'border-l border-border' : ''} ${
                                        chartMode === key
                                            ? 'bg-accent-purple/20 text-accent-purple'
                                            : 'text-text-muted hover:text-text-secondary hover:bg-bg-card-hover'
                                    }`}
                                >{label}</button>
                            ))}
                        </div>
                    )}
                    <span className="text-xs font-normal text-text-muted">· {chartSource === 'groww' ? 'Groww' : 'Yahoo Finance'}</span>
                    {!isDragging && !selection && hasData && chartMode === 'price' && (
                        <span className="text-[10px] text-text-muted font-normal opacity-60 hidden sm:inline">· drag to measure returns</span>
                    )}
                </div>
                <div className="flex items-center gap-1">
                    {/* Chart type toggle — only for price mode */}
                    {chartMode === 'price' && (
                        <div className="flex items-center rounded-lg border border-border overflow-hidden mr-2">
                            <button
                                onClick={() => setChartType('line')}
                                className={`px-2.5 py-1 text-xs font-semibold transition-all ${chartType === 'line' ? 'bg-accent-cyan/20 text-accent-cyan' : 'text-text-muted hover:text-text-secondary'}`}
                                title="Line chart"
                            >Line</button>
                            <button
                                onClick={() => setChartType('candle')}
                                className={`px-2.5 py-1 text-xs font-semibold transition-all border-l border-border ${chartType === 'candle' ? 'bg-accent-cyan/20 text-accent-cyan' : 'text-text-muted hover:text-text-secondary'}`}
                                title="Candlestick chart"
                            >Candle</button>
                        </div>
                    )}
                    {selection && (
                        <button
                            onClick={() => setSelection(null)}
                            className="px-2 py-1 rounded-md text-xs font-semibold text-text-muted hover:text-accent-red hover:bg-accent-red/10 transition-all mr-1"
                            title="Clear selection"
                        >✕ Clear</button>
                    )}
                    {CHART_RANGES.map(({ label }) => (
                        <button key={label}
                            onClick={() => setSelectedRange(label)}
                            className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-all ${selectedRange === label
                                ? 'bg-accent-cyan/20 text-accent-cyan border border-accent-cyan/40'
                                : 'text-text-muted hover:text-text-secondary hover:bg-bg-card-hover'
                                }`}>
                            {label}
                        </button>
                    ))}
                </div>
            </div>

            {/* Chart area */}
            <div className="relative">
                {fetching && (
                    <div className="absolute inset-0 z-10 flex items-center justify-center bg-bg-primary/60 rounded-lg">
                        <Loader2 className="w-5 h-5 animate-spin text-accent-cyan" />
                    </div>
                )}
                {!hasData && !fetching ? (
                    <div className="h-48 flex items-center justify-center text-text-muted text-sm">No chart data available</div>
                ) : (
                    <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`}
                        className={`w-full select-none ${isDragging ? 'cursor-ew-resize' : 'cursor-crosshair'}`}
                        onMouseDown={handleMouseDown}
                        onMouseMove={handleMouseMove}
                        onMouseUp={handleMouseUp}
                        onMouseLeave={handleMouseLeave}
                    >
                        <defs>
                            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor={lineColor} stopOpacity="0.32" />
                                <stop offset="100%" stopColor={lineColor} stopOpacity="0.01" />
                            </linearGradient>
                        </defs>

                        {/* Grid + Y labels */}
                        {yLabels.map((p, i) => (
                            <g key={i}>
                                <line x1={PAD.left} x2={W - PAD.right} y1={yFor(p)} y2={yFor(p)} stroke="#ffffff10" strokeWidth="1" />
                                <text x={PAD.left - 6} y={yFor(p) + 4} textAnchor="end" fontSize="10" fill="#777">{fmtYLabel(p)}</text>
                            </g>
                        ))}
                        {/* X labels */}
                        {labelIdxs.map((idx, i) => (
                            <text key={i} x={xFor(idx)} y={H - 4} textAnchor="middle" fontSize="9" fill="#555">{fmtTs(candles[idx].ts)}</text>
                        ))}

                        {/* ── Mean line for valuation modes ── */}
                        {isValuationMode && meanVal != null && (
                            <>
                                <line x1={PAD.left} x2={W - PAD.right} y1={yFor(meanVal)} y2={yFor(meanVal)}
                                    stroke="#a78bfa" strokeWidth="1" strokeDasharray="6,4" strokeOpacity="0.5" />
                                <text x={W - PAD.right + 2} y={yFor(meanVal) + 3} fontSize="9" fill="#a78bfa" textAnchor="start">
                                    Avg {meanVal.toFixed(1)}
                                </text>
                            </>
                        )}

                        {/* ── Line chart (price or valuation) ── */}
                        {(chartMode !== 'price' || chartType === 'line') && (
                            <>
                                <path d={areaPath} fill={`url(#${gradId})`} />
                                <polyline points={pts} fill="none" stroke={lineColor} strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" />
                            </>
                        )}

                        {/* ── Candlestick chart (price mode only) ── */}
                        {chartMode === 'price' && chartType === 'candle' && candles.map((c, i) => {
                            const open = c.open ?? c.close;
                            const high = c.high ?? Math.max(c.close, open);
                            const low = c.low ?? Math.min(c.close, open);
                            const isBull = c.close >= open;
                            const color = isBull ? '#22c55e' : '#ef4444';
                            const cx = xFor(i);
                            const bodyTop = yFor(Math.max(c.close, open));
                            const bodyBot = yFor(Math.min(c.close, open));
                            const bodyH = Math.max(1, bodyBot - bodyTop);
                            return (
                                <g key={i}>
                                    {/* Wick */}
                                    <line x1={cx} x2={cx} y1={yFor(high)} y2={yFor(low)} stroke={color} strokeWidth="1" strokeOpacity="0.8" />
                                    {/* Body */}
                                    <rect
                                        x={cx - candleBodyW / 2}
                                        y={bodyTop}
                                        width={candleBodyW}
                                        height={bodyH}
                                        fill={isBull ? '#22c55e' : '#ef4444'}
                                        fillOpacity={isBull ? 0.85 : 0.9}
                                        rx="0.5"
                                    />
                                </g>
                            );
                        })}

                        {/* ── Drag selection overlay ── */}
                        {hasSelection && (
                            <>
                                <rect x={PAD.left} y={PAD.top} width={xFor(activeStart) - PAD.left} height={H - PAD.top - PAD.bottom} fill="#00000040" />
                                <rect x={xFor(activeEnd)} y={PAD.top} width={W - PAD.right - xFor(activeEnd)} height={H - PAD.top - PAD.bottom} fill="#00000040" />
                                <rect
                                    x={xFor(activeStart)} y={PAD.top}
                                    width={xFor(activeEnd) - xFor(activeStart)}
                                    height={H - PAD.top - PAD.bottom}
                                    fill={selReturn >= 0 ? '#22c55e14' : '#ef444414'}
                                    stroke={selColor} strokeWidth="1" strokeOpacity="0.5"
                                />
                                <line x1={xFor(activeStart)} x2={xFor(activeStart)} y1={PAD.top} y2={H - PAD.bottom} stroke={selColor} strokeWidth="1.5" strokeOpacity="0.7" strokeDasharray="3,2" />
                                <line x1={xFor(activeEnd)} x2={xFor(activeEnd)} y1={PAD.top} y2={H - PAD.bottom} stroke={selColor} strokeWidth="1.5" strokeOpacity="0.7" strokeDasharray="3,2" />
                                <circle cx={xFor(activeStart)} cy={yFor(plotValues[activeStart])} r="4" fill={selColor} stroke="#fff" strokeWidth="1.5" />
                                <circle cx={xFor(activeEnd)} cy={yFor(plotValues[activeEnd])} r="4" fill={selColor} stroke="#fff" strokeWidth="1.5" />
                                <g transform={`translate(${badgeX}, ${PAD.top - 2})`}>
                                    <rect rx="7" width={badgeW} height={badgeH} fill="#0f1117" stroke={selColor} strokeWidth="1.2" strokeOpacity="0.8" />
                                    <text x="10" y="14" fontSize="9" fill="#888">
                                        {fmtTs(candles[activeStart].ts)} → {fmtTs(candles[activeEnd].ts)}
                                    </text>
                                    <text x="10" y="32" fontSize="14" fontWeight="bold" fill={selColor}>
                                        {selReturn >= 0 ? '+' : ''}{selReturn.toFixed(2)}%
                                    </text>
                                    <text x={badgeW - 10} y="32" fontSize="9" fill="#555" textAnchor="end">
                                        {activePrefix}{plotValues[activeStart].toFixed(chartMode === 'price' ? 0 : 1)}→{activePrefix}{plotValues[activeEnd].toFixed(chartMode === 'price' ? 0 : 1)}
                                    </text>
                                </g>
                            </>
                        )}

                        {/* Hover tooltip */}
                        {hover && !isDragging && !selection && (() => {
                            const c = hover.candle;
                            const v = hover.val;
                            const isCandle = chartMode === 'price' && chartType === 'candle';
                            const open = c.open ?? c.close;
                            const high = c.high ?? c.close;
                            const low = c.low ?? c.close;
                            const isBull = c.close >= open;
                            const tipColor = isValuationMode ? '#a78bfa' : (isCandle ? (isBull ? '#22c55e' : '#ef4444') : lineColor);
                            const tipW = isCandle ? 130 : isValuationMode ? 140 : 108;
                            const tipH = isCandle ? 70 : isValuationMode ? 52 : 38;
                            const tipX = hover.x > W * 0.65 ? hover.x - tipW - 10 : hover.x + 10;
                            const tipY = Math.max(PAD.top, hover.y - tipH / 2);
                            return (
                                <g>
                                    <line x1={hover.x} x2={hover.x} y1={PAD.top} y2={H - PAD.bottom} stroke="#ffffff25" strokeWidth="1" strokeDasharray="3,3" />
                                    {!isCandle && <circle cx={hover.x} cy={hover.y} r="4" fill={tipColor} stroke="#fff" strokeWidth="1.5" />}
                                    <g transform={`translate(${tipX},${tipY})`}>
                                        <rect rx="6" width={tipW} height={tipH} fill="#0d1017" stroke={tipColor} strokeWidth="1" strokeOpacity="0.6" />
                                        <text x="9" y="14" fontSize="9" fill="#888">{fmtTs(c.ts)}</text>
                                        {isValuationMode ? (
                                            <>
                                                <text x="9" y="30" fontSize="13" fontWeight="bold" fill={tipColor}>{activeLabel}: {v.toFixed(2)}</text>
                                                <text x="9" y="44" fontSize="9" fill="#888">Price: ₹{c.close.toFixed(2)}</text>
                                            </>
                                        ) : isCandle ? (
                                            <>
                                                <text x="9" y="28" fontSize="10" fill={isBull ? '#22c55e' : '#ef4444'} fontWeight="bold">{isBull ? '▲' : '▼'} C ₹{c.close.toFixed(2)}</text>
                                                <text x="9" y="42" fontSize="9" fill="#aaa">O ₹{open.toFixed(2)}  H ₹{high.toFixed(2)}</text>
                                                <text x="9" y="56" fontSize="9" fill="#aaa">L ₹{low.toFixed(2)}{c.volume ? `  Vol ${(c.volume / 1e5).toFixed(1)}L` : ''}</text>
                                            </>
                                        ) : (
                                            <text x="9" y="30" fontSize="13" fontWeight="bold" fill={tipColor}>₹{c.close.toFixed(2)}</text>
                                        )}
                                    </g>
                                </g>
                            );
                        })()}
                    </svg>
                )}
            </div>

            {/* Current valuation + Low/High bar */}
            {hasData && (
                <div className="flex justify-between items-center text-xs text-text-muted mt-1 px-1">
                    <span>Low: <strong className={isValuationMode ? 'text-accent-purple' : 'text-accent-red'}>{activePrefix}{minP.toFixed(isValuationMode ? 1 : 1)}</strong></span>
                    {selection && selReturn !== null ? (
                        <span className={`font-semibold ${selReturn >= 0 ? 'text-accent-green' : 'text-accent-red'}`}>
                            Selected: {selReturn >= 0 ? '+' : ''}{selReturn.toFixed(2)}% &nbsp;·&nbsp;
                            {activePrefix}{plotValues[selection.start].toFixed(chartMode === 'price' ? 0 : 1)} → {activePrefix}{plotValues[selection.end].toFixed(chartMode === 'price' ? 0 : 1)}
                        </span>
                    ) : isValuationMode && meanVal ? (
                        <span className="font-semibold text-accent-purple">
                            Current: {plotValues[plotValues.length - 1].toFixed(2)} · Avg: {meanVal.toFixed(2)}
                        </span>
                    ) : (
                        <span className={`font-semibold ${bullish ? 'text-accent-green' : 'text-accent-red'}`}>
                            {bullish ? '▲ Uptrend' : '▼ Downtrend'}
                        </span>
                    )}
                    <span>High: <strong className={isValuationMode ? 'text-accent-purple' : 'text-accent-green'}>{activePrefix}{maxP.toFixed(isValuationMode ? 1 : 1)}</strong></span>
                </div>
            )}
        </div>
    );
}

// ── Rolling Returns (self-contained — fetches its own max-range data) ──────
const ROLLING_PERIODS = [
    { label: '1M', months: 1 },
    { label: '1Y', months: 12 },
    { label: '2Y', months: 24 },
    { label: '3Y', months: 36 },
    { label: '5Y', months: 60 },
    { label: '7Y', months: 84 },
    { label: '10Y', months: 120 },
    { label: '15Y', months: 180 },
];

function RollingReturns({ symbol, exchange = 'NSE' }) {
    const navigate = useNavigate();
    const [period, setPeriod] = useState('1Y');
    const [candles, setCandles] = useState([]);
    const [loading, setLoading] = useState(true);
    const [hover, setHover] = useState(null);
    const svgRef = useRef(null);

    // Reset loading when symbol changes
    const [prevFetchSym, setPrevFetchSym] = useState(`${symbol}|${exchange}`);
    if (`${symbol}|${exchange}` !== prevFetchSym) {
        setPrevFetchSym(`${symbol}|${exchange}`);
        setLoading(true);
    }

    // Fetch max-range monthly candles once on mount
    useEffect(() => {
        let cancelled = false;
        fetch(`/api/chart-candles?symbol=${encodeURIComponent(symbol)}&exchange=${exchange}&range=max`, {
            signal: AbortSignal.timeout(20000),
        })
            .then(r => r.json())
            .then(d => {
                if (!cancelled && d.success && d.candles?.length > 0) setCandles(d.candles);
            })
            .catch(() => {})
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, [symbol, exchange]);

    // Compute rolling returns
    const months = ROLLING_PERIODS.find(p => p.label === period)?.months || 12;
    const rollingData = useMemo(() => {
        if (candles.length <= months) return [];
        const data = [];
        for (let i = months; i < candles.length; i++) {
            const startPrice = candles[i - months].close;
            const endPrice = candles[i].close;
            if (startPrice > 0) {
                // Annualized return for periods > 12 months, simple % for <= 12 months
                let ret;
                if (months > 12) {
                    ret = (Math.pow(endPrice / startPrice, 12 / months) - 1) * 100; // CAGR
                } else {
                    ret = ((endPrice - startPrice) / startPrice) * 100;
                }
                data.push({ ts: candles[i].ts, startTs: candles[i - months].ts, ret, endPrice, startPrice });
            }
        }
        return data;
    }, [candles, months]);

    // Stats
    const stats = useMemo(() => {
        if (rollingData.length === 0) return null;
        const rets = rollingData.map(d => d.ret);
        const sorted = [...rets].sort((a, b) => a - b);
        const min = sorted[0];
        const max = sorted[sorted.length - 1];
        const avg = rets.reduce((a, b) => a + b, 0) / rets.length;
        const median = sorted.length % 2 === 0
            ? (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2
            : sorted[Math.floor(sorted.length / 2)];
        const positive = rets.filter(r => r >= 0).length;
        const pctPositive = (positive / rets.length) * 100;
        const current = rets[rets.length - 1];
        return { min, max, avg, median, pctPositive, current };
    }, [rollingData]);

    // Available periods (only those with enough data)
    const availablePeriods = ROLLING_PERIODS.filter(p => candles.length > p.months);

    // SVG chart
    const W = 800, H = 220, PAD = { top: 20, right: 16, bottom: 48, left: 56 };

    const hasData = rollingData.length >= 2;
    const rets = hasData ? rollingData.map(d => d.ret) : [0];
    const minR = Math.min(...rets, 0);
    const maxR = Math.max(...rets, 0);
    const range = maxR - minR || 1;

    const xFor = i => PAD.left + (i / Math.max(rollingData.length - 1, 1)) * (W - PAD.left - PAD.right);
    const yFor = v => PAD.top + (1 - (v - minR) / range) * (H - PAD.top - PAD.bottom);
    const zeroY = yFor(0);

    // Build line + area paths
    const linePts = hasData ? rollingData.map((d, i) => `${xFor(i).toFixed(1)},${yFor(d.ret).toFixed(1)}`).join(' ') : '';

    // Split into green (above zero) and red (below zero) area fills
    const areaAbovePath = hasData
        ? `M${PAD.left},${zeroY.toFixed(1)} ` +
          rollingData.map((d, i) => `L${xFor(i).toFixed(1)},${Math.min(yFor(d.ret), zeroY).toFixed(1)}`).join(' ') +
          ` L${xFor(rollingData.length - 1).toFixed(1)},${zeroY.toFixed(1)} Z`
        : '';
    const areaBelowPath = hasData
        ? `M${PAD.left},${zeroY.toFixed(1)} ` +
          rollingData.map((d, i) => `L${xFor(i).toFixed(1)},${Math.max(yFor(d.ret), zeroY).toFixed(1)}`).join(' ') +
          ` L${xFor(rollingData.length - 1).toFixed(1)},${zeroY.toFixed(1)} Z`
        : '';

    // X-axis date labels (5 evenly spaced) — show "Mon YYYY to Mon YYYY" window
    const labelIdxs = hasData ? [0, Math.floor(rollingData.length * 0.25), Math.floor(rollingData.length * 0.5), Math.floor(rollingData.length * 0.75), rollingData.length - 1] : [];
    const fmtDate = ts => new Date(ts).toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
    const fmtDateFull = ts => new Date(ts).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' });
    const fmtAxisLabel = ts => new Date(ts).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });

    // Y-axis labels
    const ySteps = 5;
    const yLabels = Array.from({ length: ySteps }, (_, i) => minR + (range * i) / (ySteps - 1));

    // Hover handler
    const getIdxFromClientX = clientX => {
        const rect = svgRef.current?.getBoundingClientRect();
        if (!rect) return null;
        const rawX = (clientX - rect.left) / rect.width * W;
        const idx = Math.round((rawX - PAD.left) / (W - PAD.left - PAD.right) * (rollingData.length - 1));
        return Math.max(0, Math.min(rollingData.length - 1, idx));
    };

    const annLabel = months > 12 ? 'CAGR' : 'Return';

    if (loading) {
        return (
            <div className="glass-card p-6">
                <div className="flex items-center gap-2 mb-4">
                    <BarChart3 className="w-4 h-4 text-accent-purple" />
                    <h3 className="text-base font-bold text-text-highlight">Rolling Returns</h3>
                </div>
                <div className="h-48 flex items-center justify-center">
                    <Loader2 className="w-5 h-5 animate-spin text-accent-purple" />
                </div>
            </div>
        );
    }

    if (candles.length < 13) return null; // not enough data for even 1Y rolling

    return (
        <div className="glass-card p-5">
            {/* Header */}
            <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
                <h3 className="text-base font-bold text-text-highlight flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-accent-purple" />
                    Rolling Returns
                    <button onClick={() => navigate('/visualizer/rolling-returns')} className="ml-1 p-1 hover:bg-bg-card-hover rounded-md text-text-muted hover:text-accent-purple transition-colors" title="Learn about Rolling Returns">
                        <Info className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-xs font-normal text-text-muted">
                        · {months > 12 ? `${annLabel} (annualized)` : `${period} absolute`}
                    </span>
                </h3>
                {/* Period selector */}
                <div className="flex items-center gap-1 flex-wrap">
                    {availablePeriods.map(({ label }) => (
                        <button key={label}
                            onClick={() => setPeriod(label)}
                            className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-all ${period === label
                                ? 'bg-accent-purple/20 text-accent-purple border border-accent-purple/40'
                                : 'text-text-muted hover:text-text-secondary hover:bg-bg-card-hover'
                            }`}>
                            {label}
                        </button>
                    ))}
                </div>
            </div>

            {/* Chart */}
            {hasData ? (
                <>
                    <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} className="w-full cursor-crosshair select-none"
                        onMouseMove={e => {
                            const idx = getIdxFromClientX(e.clientX);
                            if (idx !== null && rollingData[idx]) {
                                setHover({ i: idx, x: xFor(idx), y: yFor(rollingData[idx].ret), d: rollingData[idx] });
                            }
                        }}
                        onMouseLeave={() => setHover(null)}
                    >
                        <defs>
                            <linearGradient id="rollGreen" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor="#22c55e" stopOpacity="0.25" />
                                <stop offset="100%" stopColor="#22c55e" stopOpacity="0.02" />
                            </linearGradient>
                            <linearGradient id="rollRed" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor="#ef4444" stopOpacity="0.02" />
                                <stop offset="100%" stopColor="#ef4444" stopOpacity="0.25" />
                            </linearGradient>
                        </defs>

                        {/* Grid + Y labels */}
                        {yLabels.map((v, i) => (
                            <g key={i}>
                                <line x1={PAD.left} x2={W - PAD.right} y1={yFor(v)} y2={yFor(v)} stroke="#ffffff08" strokeWidth="1" />
                                <text x={PAD.left - 6} y={yFor(v) + 3} textAnchor="end" fontSize="9" fill="#666">{v.toFixed(0)}%</text>
                            </g>
                        ))}
                        {/* Zero line */}
                        <line x1={PAD.left} x2={W - PAD.right} y1={zeroY} y2={zeroY} stroke="#ffffff30" strokeWidth="1.2" strokeDasharray="4,3" />
                        <text x={PAD.left - 6} y={zeroY + 3} textAnchor="end" fontSize="9" fill="#888" fontWeight="bold">0%</text>

                        {/* X labels — show window start → end */}
                        {labelIdxs.map((idx, i) => (
                            <g key={i}>
                                <text x={xFor(idx)} y={H - 24} textAnchor="middle" fontSize="8" fill="#555">{fmtAxisLabel(rollingData[idx].startTs)}</text>
                                <text x={xFor(idx)} y={H - 14} textAnchor="middle" fontSize="7" fill="#444">to</text>
                                <text x={xFor(idx)} y={H - 4} textAnchor="middle" fontSize="8" fill="#555">{fmtAxisLabel(rollingData[idx].ts)}</text>
                            </g>
                        ))}

                        {/* Green fill (above zero) */}
                        <path d={areaAbovePath} fill="url(#rollGreen)" />
                        {/* Red fill (below zero) */}
                        <path d={areaBelowPath} fill="url(#rollRed)" />

                        {/* Return line */}
                        <polyline points={linePts} fill="none" stroke="#a78bfa" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />

                        {/* Hover crosshair + tooltip */}
                        {hover && (() => {
                            const d = hover.d;
                            const color = d.ret >= 0 ? '#22c55e' : '#ef4444';
                            const tipW = 210, tipH = 52;
                            const tipX = hover.x > W * 0.6 ? hover.x - tipW - 10 : hover.x + 10;
                            const tipY = Math.max(PAD.top, Math.min(hover.y - tipH / 2, H - PAD.bottom - tipH));
                            return (
                                <g>
                                    <line x1={hover.x} x2={hover.x} y1={PAD.top} y2={H - PAD.bottom} stroke="#ffffff20" strokeWidth="1" strokeDasharray="3,3" />
                                    <circle cx={hover.x} cy={hover.y} r="4" fill={color} stroke="#fff" strokeWidth="1.5" />
                                    <g transform={`translate(${tipX},${tipY})`}>
                                        <rect rx="6" width={tipW} height={tipH} fill="#0d1017" stroke={color} strokeWidth="1" strokeOpacity="0.6" />
                                        <text x="9" y="14" fontSize="9" fill="#888">{fmtDateFull(d.startTs)} – {fmtDateFull(d.ts)}</text>
                                        <text x="9" y="34" fontSize="14" fontWeight="bold" fill={color}>
                                            {d.ret >= 0 ? '+' : ''}{d.ret.toFixed(2)}%
                                        </text>
                                        <text x={tipW - 8} y="34" fontSize="9" fill="#555" textAnchor="end">{annLabel}</text>
                                        <text x={tipW - 8} y="46" fontSize="8" fill="#444" textAnchor="end">{period} rolling</text>
                                    </g>
                                </g>
                            );
                        })()}
                    </svg>

                    {/* Stats row */}
                    {stats && (
                        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 mt-3">
                            <div className="bg-bg-card-hover rounded-lg p-2 text-center">
                                <p className="text-[10px] text-text-muted uppercase">Min</p>
                                <p className={`text-sm font-bold ${stats.min >= 0 ? 'text-accent-green' : 'text-accent-red'}`}>
                                    {stats.min >= 0 ? '+' : ''}{stats.min.toFixed(1)}%
                                </p>
                            </div>
                            <div className="bg-bg-card-hover rounded-lg p-2 text-center">
                                <p className="text-[10px] text-text-muted uppercase">Max</p>
                                <p className={`text-sm font-bold ${stats.max >= 0 ? 'text-accent-green' : 'text-accent-red'}`}>
                                    {stats.max >= 0 ? '+' : ''}{stats.max.toFixed(1)}%
                                </p>
                            </div>
                            <div className="bg-bg-card-hover rounded-lg p-2 text-center">
                                <p className="text-[10px] text-text-muted uppercase">Average</p>
                                <p className={`text-sm font-bold ${stats.avg >= 0 ? 'text-accent-green' : 'text-accent-red'}`}>
                                    {stats.avg >= 0 ? '+' : ''}{stats.avg.toFixed(1)}%
                                </p>
                            </div>
                            <div className="bg-bg-card-hover rounded-lg p-2 text-center">
                                <p className="text-[10px] text-text-muted uppercase">Median</p>
                                <p className={`text-sm font-bold ${stats.median >= 0 ? 'text-accent-green' : 'text-accent-red'}`}>
                                    {stats.median >= 0 ? '+' : ''}{stats.median.toFixed(1)}%
                                </p>
                            </div>
                            <div className="bg-bg-card-hover rounded-lg p-2 text-center">
                                <p className="text-[10px] text-text-muted uppercase">% Positive</p>
                                <p className={`text-sm font-bold ${stats.pctPositive >= 70 ? 'text-accent-green' : stats.pctPositive >= 50 ? 'text-accent-yellow' : 'text-accent-red'}`}>
                                    {stats.pctPositive.toFixed(0)}%
                                </p>
                            </div>
                            <div className="bg-bg-card-hover rounded-lg p-2 text-center">
                                <p className="text-[10px] text-text-muted uppercase">Current</p>
                                <p className={`text-sm font-bold ${stats.current >= 0 ? 'text-accent-green' : 'text-accent-red'}`}>
                                    {stats.current >= 0 ? '+' : ''}{stats.current.toFixed(1)}%
                                </p>
                            </div>
                        </div>
                    )}
                </>
            ) : (
                <p className="text-sm text-text-muted text-center py-8">
                    Not enough historical data for {period} rolling returns.
                </p>
            )}
        </div>
    );
}

// ── ETF / Index mini-view ─────────────────────────────────────────────────────
function EtfIndexView({ symbol, instrument, ltp, etfInd, candleData, nseEtfInfo, indexInfo, chartDataSource }) {
    const navigate = useNavigate();
    const price = ltp?.ltp || 0;
    const changePct = ltp?.day_change_perc ?? null;
    const positive = (changePct ?? 0) >= 0;
    const typeColor = instrument?.type === 'ETF' ? 'text-accent-green bg-accent-green/10' : 'text-accent-cyan bg-accent-cyan/10';

    // Self-computed indicators from real ETF OHLC candles
    const ind = etfInd || {};
    const hasInd = etfInd != null && Object.keys(etfInd).length > 0;

    // iNAV derived metrics
    const iNav = nseEtfInfo?.iNav || null;
    const premDisc = (iNav && price) ? ((price - iNav) / iNav * 100) : null;

    const tips = instrument?.type === 'ETF'
        ? [
            { icon: '📈', title: 'Compare to NAV', desc: 'Check if the ETF trades near its Net Asset Value. A big gap (premium/discount) signals inefficiency.' },
            { icon: '💧', title: 'Liquidity matters', desc: 'Higher daily volume = tighter bid-ask spread = less slippage when you buy or sell.' },
            { icon: '📊', title: 'Track the index', desc: 'ETFs track an index or commodity. Watch how the underlying (e.g., Silver, NASDAQ 100) is performing.' },
            { icon: '💰', title: 'Expense Ratio', desc: 'Lower is better. A 0.1% expense ratio costs far less than 1% over many years of compounding.' },
        ]
        : [
            { icon: '📊', title: 'Track the index', desc: 'This index tracks multiple companies. Individual stock risk is diversified away.' },
            { icon: '📈', title: 'Trend matters most', desc: 'For indices, the broader market sentiment drives direction more than any single stock.' },
            { icon: '🔄', title: 'Rebalancing', desc: 'Indices rebalance periodically. Companies can be added or removed which affects performance.' },
        ];

    return (
        <div className="max-w-4xl mx-auto px-6 pt-8 space-y-6">
            {/* Price card */}
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
                className="glass-card p-6 flex items-start justify-between gap-6 flex-wrap">
                <div>
                    <div className="flex items-center gap-3 mb-2">
                        <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${typeColor}`}>
                            {instrument?.type || 'ETF'}
                        </span>
                        <span className="text-xs text-text-muted">{instrument?.exchange || 'NSE'}: {symbol}</span>
                    </div>
                    <p className="text-5xl font-black text-text-highlight">
                        {price ? `₹${Number(price).toLocaleString('en-IN', { maximumFractionDigits: 2 })}` : '—'}
                    </p>
                    {changePct != null && (
                        <p className={`text-xl font-semibold mt-2 ${positive ? 'text-accent-green' : 'text-accent-red'}`}>
                            {positive ? '▲' : '▼'} {Math.abs(Number(changePct)).toFixed(2)}% today
                        </p>
                    )}
                </div>
                {instrument?.type === 'Index' && indexInfo ? (
                    <div className="glass-card p-4 text-sm text-text-muted bg-accent-cyan/5 border border-accent-cyan/20 max-w-xs">
                        <Info className="w-4 h-4 text-accent-cyan inline mr-2" />
                        This is an <strong className="text-accent-cyan">Index</strong> of <strong className="text-accent-cyan">{indexInfo.totalStocks}</strong> stocks.
                        Key metrics below reflect the weighted average of its constituents.
                    </div>
                ) : (
                    <div className="glass-card p-4 text-sm text-text-muted bg-accent-yellow/5 border border-accent-yellow/20 max-w-xs">
                        <Info className="w-4 h-4 text-accent-yellow inline mr-2" />
                        This is an <strong className="text-accent-yellow">{instrument?.type || 'ETF'}</strong>.
                        P/E &amp; ROE don't apply here — focus on price trend and technicals below.
                    </div>
                )}
            </motion.div>

            {/* ETF Snapshot card — always shown when NSE data available */}
            {instrument?.type === 'ETF' && nseEtfInfo && (
                <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.02 }}
                    className="glass-card p-5">
                    <h3 className="text-base font-bold text-text-highlight mb-1 flex items-center gap-2">
                        <Tag className="w-4 h-4 text-accent-yellow" /> ETF Snapshot
                        <span className="text-xs font-normal text-text-muted ml-1">· NSE India</span>
                    </h3>
                    {nseEtfInfo.underlyingAsset && (
                        <p className="text-xs text-text-muted mb-3 truncate" title={nseEtfInfo.underlyingAsset}>
                            Tracks: {nseEtfInfo.underlyingAsset}
                        </p>
                    )}
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                        {/* iNAV — live during market hours; null after close */}
                        <div className="bg-bg-card-hover rounded-xl p-3">
                            <p className="text-xs text-text-muted mb-1">iNAV</p>
                            {iNav
                                ? <p className="text-lg font-bold text-text-highlight">₹{iNav.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</p>
                                : <p className="text-lg font-bold text-text-muted">—</p>
                            }
                            <p className="text-xs text-text-muted mt-0.5">
                                {iNav ? 'Indicative NAV' : 'Live during mkt hrs'}
                            </p>
                        </div>
                        {/* Premium / Discount when iNAV available */}
                        {premDisc !== null ? (
                            <div className="bg-bg-card-hover rounded-xl p-3">
                                <p className="text-xs text-text-muted mb-1">vs iNAV</p>
                                <p className={`text-lg font-bold ${Math.abs(premDisc) < 0.5 ? 'text-accent-green' : Math.abs(premDisc) < 1.5 ? 'text-accent-yellow' : 'text-accent-red'}`}>
                                    {premDisc >= 0 ? '+' : ''}{premDisc.toFixed(2)}%
                                </p>
                                <p className={`text-xs mt-0.5 ${premDisc > 0 ? 'text-accent-yellow' : premDisc < 0 ? 'text-accent-cyan' : 'text-accent-green'}`}>
                                    {Math.abs(premDisc) < 0.3 ? 'At fair value' : premDisc > 0 ? 'Premium' : 'Discount'}
                                </p>
                            </div>
                        ) : (
                            /* NAV in place of premium/discount when no iNAV */
                            nseEtfInfo?.nav
                                ? <div className="bg-bg-card-hover rounded-xl p-3">
                                    <p className="text-xs text-text-muted mb-1">NAV</p>
                                    <p className="text-lg font-bold text-text-highlight">₹{Number(nseEtfInfo.nav).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</p>
                                    <p className="text-xs text-text-muted mt-0.5">Last declared</p>
                                </div>
                                : null
                        )}
                        {/* 52W High */}
                        {nseEtfInfo.week52High && (
                            <div className="bg-bg-card-hover rounded-xl p-3">
                                <p className="text-xs text-text-muted mb-1">52W High</p>
                                <p className="text-lg font-bold text-accent-green">₹{Number(nseEtfInfo.week52High).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</p>
                                <p className="text-xs text-text-muted mt-0.5">
                                    {price && `${((price / nseEtfInfo.week52High - 1) * 100).toFixed(1)}% from high`}
                                </p>
                            </div>
                        )}
                        {/* 52W Low */}
                        {nseEtfInfo.week52Low && (
                            <div className="bg-bg-card-hover rounded-xl p-3">
                                <p className="text-xs text-text-muted mb-1">52W Low</p>
                                <p className="text-lg font-bold text-accent-red">₹{Number(nseEtfInfo.week52Low).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</p>
                                <p className="text-xs text-text-muted mt-0.5">
                                    {price && `+${((price / nseEtfInfo.week52Low - 1) * 100).toFixed(1)}% from low`}
                                </p>
                            </div>
                        )}
                        {/* 1Y Return */}
                        {nseEtfInfo.return1Y != null && !isNaN(nseEtfInfo.return1Y) && (
                            <div className="bg-bg-card-hover rounded-xl p-3">
                                <p className="text-xs text-text-muted mb-1">1Y Return</p>
                                <p className={`text-lg font-bold ${nseEtfInfo.return1Y >= 0 ? 'text-accent-green' : 'text-accent-red'}`}>
                                    {nseEtfInfo.return1Y >= 0 ? '+' : ''}{nseEtfInfo.return1Y.toFixed(2)}%
                                </p>
                                <p className="text-xs text-text-muted mt-0.5">365-day change</p>
                            </div>
                        )}
                        {/* 1M Return */}
                        {nseEtfInfo.return1M != null && !isNaN(nseEtfInfo.return1M) && (
                            <div className="bg-bg-card-hover rounded-xl p-3">
                                <p className="text-xs text-text-muted mb-1">1M Return</p>
                                <p className={`text-lg font-bold ${nseEtfInfo.return1M >= 0 ? 'text-accent-green' : 'text-accent-red'}`}>
                                    {nseEtfInfo.return1M >= 0 ? '+' : ''}{nseEtfInfo.return1M.toFixed(2)}%
                                </p>
                                <p className="text-xs text-text-muted mt-0.5">30-day change</p>
                            </div>
                        )}
                        {/* Expense Ratio */}
                        {nseEtfInfo?.expenseRatio && (
                            <div className="bg-bg-card-hover rounded-xl p-3">
                                <p className="text-xs text-text-muted mb-1">Expense Ratio</p>
                                <p className={`text-lg font-bold ${nseEtfInfo.expenseRatio <= 0.2 ? 'text-accent-green' : nseEtfInfo.expenseRatio <= 0.5 ? 'text-accent-yellow' : 'text-accent-red'}`}>
                                    {nseEtfInfo.expenseRatio.toFixed(2)}%
                                </p>
                                <p className="text-xs text-text-muted mt-0.5">{nseEtfInfo.expenseRatio <= 0.2 ? 'Very low ✓' : nseEtfInfo.expenseRatio <= 0.5 ? 'Low' : 'High'}</p>
                            </div>
                        )}
                        {/* AUM */}
                        {nseEtfInfo?.aum && (
                            <div className="bg-bg-card-hover rounded-xl p-3">
                                <p className="text-xs text-text-muted mb-1">AUM</p>
                                <p className="text-lg font-bold text-accent-cyan">
                                    {nseEtfInfo.aum >= 1e7
                                        ? `₹${(nseEtfInfo.aum / 1e7).toFixed(0)}Cr`
                                        : nseEtfInfo.aum >= 1e5
                                            ? `₹${(nseEtfInfo.aum / 1e5).toFixed(0)}L`
                                            : `₹${nseEtfInfo.aum.toLocaleString('en-IN')}`}
                                </p>
                                <p className="text-xs text-text-muted mt-0.5">Fund size</p>
                            </div>
                        )}
                        {/* Tracking Error */}
                        {nseEtfInfo?.trackingError && (
                            <div className="bg-bg-card-hover rounded-xl p-3">
                                <p className="text-xs text-text-muted mb-1">Tracking Error</p>
                                <p className={`text-lg font-bold ${nseEtfInfo.trackingError <= 0.5 ? 'text-accent-green' : nseEtfInfo.trackingError <= 1 ? 'text-accent-yellow' : 'text-accent-red'}`}>
                                    {nseEtfInfo.trackingError.toFixed(2)}%
                                </p>
                                <p className="text-xs text-text-muted mt-0.5">{nseEtfInfo.trackingError <= 0.5 ? 'Excellent' : 'Acceptable'}</p>
                            </div>
                        )}
                        {/* Volume */}
                        {nseEtfInfo.volume && (
                            <div className="bg-bg-card-hover rounded-xl p-3">
                                <p className="text-xs text-text-muted mb-1">Volume</p>
                                <p className="text-lg font-bold text-text-highlight">
                                    {nseEtfInfo.volume >= 1e7
                                        ? `${(nseEtfInfo.volume / 1e7).toFixed(2)}Cr`
                                        : nseEtfInfo.volume >= 1e5
                                            ? `${(nseEtfInfo.volume / 1e5).toFixed(2)}L`
                                            : nseEtfInfo.volume.toLocaleString('en-IN')}
                                </p>
                                <p className="text-xs text-text-muted mt-0.5">Units traded today</p>
                            </div>
                        )}
                    </div>
                </motion.div>
            )}

            {/* ── Index Key Metrics ── */}
            {instrument?.type === 'Index' && (() => {
                // Compute returns & volatility from candle data (always available)
                const candles = candleData || [];
                const closes = candles.map(c => c.close).filter(Boolean);
                const lastClose = closes.length > 0 ? closes[closes.length - 1] : 0;

                // Period returns
                const getReturn = (days) => {
                    if (closes.length <= days) return null;
                    const oldClose = closes[closes.length - 1 - days];
                    if (!oldClose) return null;
                    return ((lastClose - oldClose) / oldClose) * 100;
                };
                const ret1W = getReturn(5);
                const ret1M = getReturn(22);
                const ret3M = getReturn(63);

                // Annualized volatility (std dev of daily returns × √252)
                let volatility = null;
                if (closes.length > 20) {
                    const dailyReturns = [];
                    for (let i = 1; i < closes.length; i++) {
                        if (closes[i - 1] > 0) dailyReturns.push((closes[i] - closes[i - 1]) / closes[i - 1]);
                    }
                    const mean = dailyReturns.reduce((a, b) => a + b, 0) / dailyReturns.length;
                    const variance = dailyReturns.reduce((s, r) => s + (r - mean) ** 2, 0) / dailyReturns.length;
                    volatility = Math.sqrt(variance) * Math.sqrt(252) * 100; // annualized %
                }

                const ix = indexInfo || {};
                // Prefer NSE's official 1M return if available; candle-computed as fallback
                const display1M = ix.return1M != null ? ix.return1M : ret1M;
                const hasBseNseMetrics = ix.pe || ix.pb || ix.divYield || ix.advances || ix.yearHigh;
                const hasCandleMetrics = display1M != null || ret1W != null || ret3M != null || volatility != null;
                if (!hasBseNseMetrics && !hasCandleMetrics) return null;

                return (
                    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.02 }}
                        className="glass-card p-5">
                        <h3 className="text-base font-bold text-text-highlight mb-1 flex items-center gap-2">
                            <BarChart3 className="w-4 h-4 text-accent-cyan" /> Key Metrics
                            <span className="text-xs font-normal text-text-muted ml-1">· {ix.indexName || symbol}</span>
                        </h3>
                        <p className="text-xs text-text-muted mb-3">(Hover any term to learn what it means)</p>
                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                            {/* P/E Ratio */}
                            {ix.pe != null && (
                                <div className="bg-bg-card-hover rounded-xl p-3">
                                    <p className="text-xs text-text-muted mb-1">P/E RATIO</p>
                                    <p className={`text-lg font-bold ${ix.pe <= 20 ? 'text-accent-green' : ix.pe <= 25 ? 'text-accent-yellow' : 'text-accent-red'}`}>
                                        {Number(ix.pe).toFixed(2)}
                                    </p>
                                    <p className={`text-xs mt-0.5 ${ix.pe <= 20 ? 'text-accent-green' : ix.pe <= 25 ? 'text-text-muted' : 'text-accent-red'}`}>
                                        {ix.pe <= 20 ? '✅ Attractive' : ix.pe <= 25 ? '— Average' : '⚠️ Expensive'}
                                    </p>
                                </div>
                            )}
                            {/* P/B Ratio */}
                            {ix.pb != null && (
                                <div className="bg-bg-card-hover rounded-xl p-3">
                                    <p className="text-xs text-text-muted mb-1">P/B RATIO</p>
                                    <p className={`text-lg font-bold ${ix.pb <= 3 ? 'text-accent-green' : ix.pb <= 4 ? 'text-accent-yellow' : 'text-accent-red'}`}>
                                        {Number(ix.pb).toFixed(2)}
                                    </p>
                                    <p className={`text-xs mt-0.5 ${ix.pb <= 3 ? 'text-accent-green' : ix.pb <= 4 ? 'text-text-muted' : 'text-accent-red'}`}>
                                        {ix.pb <= 3 ? '✅ Fair value' : ix.pb <= 4 ? '— Average' : '⚠️ Premium'}
                                    </p>
                                </div>
                            )}
                            {/* Dividend Yield */}
                            {ix.divYield != null && (
                                <div className="bg-bg-card-hover rounded-xl p-3">
                                    <p className="text-xs text-text-muted mb-1">DIV. YIELD</p>
                                    <p className={`text-lg font-bold ${ix.divYield >= 2 ? 'text-accent-green' : ix.divYield >= 1 ? 'text-accent-yellow' : 'text-text-highlight'}`}>
                                        {Number(ix.divYield).toFixed(2)}%
                                    </p>
                                    <p className="text-xs text-text-muted mt-0.5">
                                        {ix.divYield >= 2 ? '✅ Good yield' : ix.divYield >= 1 ? '— Average' : '— Low yield'}
                                    </p>
                                </div>
                            )}
                            {/* Advance / Decline */}
                            {ix.advances > 0 && (
                                <div className="bg-bg-card-hover rounded-xl p-3">
                                    <p className="text-xs text-text-muted mb-1">ADV / DEC</p>
                                    <p className="text-lg font-bold text-text-highlight">
                                        <span className="text-accent-green">{ix.advances}</span>
                                        <span className="text-text-muted mx-1">/</span>
                                        <span className="text-accent-red">{ix.declines}</span>
                                    </p>
                                    <p className={`text-xs mt-0.5 ${ix.advances > ix.declines ? 'text-accent-green' : 'text-accent-red'}`}>
                                        {ix.advances > ix.declines ? '▲ Bullish breadth' : '▼ Bearish breadth'}
                                    </p>
                                </div>
                            )}
                            {/* 1-Week Return */}
                            {ret1W != null && (
                                <div className="bg-bg-card-hover rounded-xl p-3">
                                    <p className="text-xs text-text-muted mb-1">1W RETURN</p>
                                    <p className={`text-lg font-bold ${ret1W >= 0 ? 'text-accent-green' : 'text-accent-red'}`}>
                                        {ret1W >= 0 ? '+' : ''}{ret1W.toFixed(2)}%
                                    </p>
                                    <p className="text-xs text-text-muted mt-0.5">5-day change</p>
                                </div>
                            )}
                            {/* 1-Month Return */}
                            {display1M != null && (
                                <div className="bg-bg-card-hover rounded-xl p-3">
                                    <p className="text-xs text-text-muted mb-1">1M RETURN</p>
                                    <p className={`text-lg font-bold ${display1M >= 0 ? 'text-accent-green' : 'text-accent-red'}`}>
                                        {display1M >= 0 ? '+' : ''}{Number(display1M).toFixed(2)}%
                                    </p>
                                    <p className="text-xs text-text-muted mt-0.5">{ix.return1M != null ? 'NSE official' : '22-day change'}</p>
                                </div>
                            )}
                            {/* 3-Month Return */}
                            {ret3M != null && (
                                <div className="bg-bg-card-hover rounded-xl p-3">
                                    <p className="text-xs text-text-muted mb-1">3M RETURN</p>
                                    <p className={`text-lg font-bold ${ret3M >= 0 ? 'text-accent-green' : 'text-accent-red'}`}>
                                        {ret3M >= 0 ? '+' : ''}{ret3M.toFixed(2)}%
                                    </p>
                                    <p className="text-xs text-text-muted mt-0.5">63-day change</p>
                                </div>
                            )}
                            {/* 1-Year Return — from NSE official perChange365d */}
                            {ix.return1Y != null && (
                                <div className="bg-bg-card-hover rounded-xl p-3">
                                    <p className="text-xs text-text-muted mb-1">1Y RETURN</p>
                                    <p className={`text-lg font-bold ${ix.return1Y >= 0 ? 'text-accent-green' : 'text-accent-red'}`}>
                                        {ix.return1Y >= 0 ? '+' : ''}{Number(ix.return1Y).toFixed(2)}%
                                    </p>
                                    <p className="text-xs text-text-muted mt-0.5">NSE official</p>
                                </div>
                            )}
                            {/* Volatility */}
                            {volatility != null && (
                                <div className="bg-bg-card-hover rounded-xl p-3">
                                    <p className="text-xs text-text-muted mb-1">VOLATILITY</p>
                                    <p className={`text-lg font-bold ${volatility <= 15 ? 'text-accent-green' : volatility <= 25 ? 'text-accent-yellow' : 'text-accent-red'}`}>
                                        {volatility.toFixed(1)}%
                                    </p>
                                    <p className={`text-xs mt-0.5 ${volatility <= 15 ? 'text-accent-green' : volatility <= 25 ? 'text-text-muted' : 'text-accent-red'}`}>
                                        {volatility <= 15 ? '✅ Low' : volatility <= 25 ? '— Moderate' : '⚠️ High'} · Annualized
                                    </p>
                                </div>
                            )}
                            {/* 52-Week High */}
                            {ix.yearHigh > 0 && (
                                <div className="bg-bg-card-hover rounded-xl p-3">
                                    <p className="text-xs text-text-muted mb-1">52W HIGH</p>
                                    <p className="text-lg font-bold text-accent-green">
                                        ₹{Number(ix.yearHigh).toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                                    </p>
                                    {ltp?.ltp && ix.yearHigh > 0 && (
                                        <p className="text-xs text-text-muted mt-0.5">
                                            {((1 - ltp.ltp / ix.yearHigh) * 100).toFixed(1)}% below
                                        </p>
                                    )}
                                </div>
                            )}
                            {/* 52-Week Low */}
                            {ix.yearLow > 0 && (
                                <div className="bg-bg-card-hover rounded-xl p-3">
                                    <p className="text-xs text-text-muted mb-1">52W LOW</p>
                                    <p className="text-lg font-bold text-accent-red">
                                        ₹{Number(ix.yearLow).toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                                    </p>
                                    {ltp?.ltp && ix.yearLow > 0 && (
                                        <p className="text-xs text-text-muted mt-0.5">
                                            {((ltp.ltp / ix.yearLow - 1) * 100).toFixed(1)}% above
                                        </p>
                                    )}
                                </div>
                            )}
                            {/* Day Open */}
                            {ix.open > 0 && (
                                <div className="bg-bg-card-hover rounded-xl p-3">
                                    <p className="text-xs text-text-muted mb-1">OPEN</p>
                                    <p className="text-lg font-bold text-text-highlight">
                                        ₹{Number(ix.open).toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                                    </p>
                                    <p className="text-xs text-text-muted mt-0.5">Today's open</p>
                                </div>
                            )}
                            {/* Day Range */}
                            {ix.high > 0 && ix.low > 0 && (
                                <div className="bg-bg-card-hover rounded-xl p-3">
                                    <p className="text-xs text-text-muted mb-1">DAY RANGE</p>
                                    <p className="text-lg font-bold text-text-highlight">
                                        <span className="text-accent-red text-sm">{Number(ix.low).toLocaleString('en-IN', { maximumFractionDigits: 0 })}</span>
                                        <span className="text-text-muted mx-1">–</span>
                                        <span className="text-accent-green text-sm">{Number(ix.high).toLocaleString('en-IN', { maximumFractionDigits: 0 })}</span>
                                    </p>
                                    <p className="text-xs text-text-muted mt-0.5">Low – High</p>
                                </div>
                            )}
                        </div>
                    </motion.div>
                );
            })()}

            {/* 90-day price chart — shown when candle data available */}
            {candleData && candleData.length > 1 && (
                <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.03 }}>
                    <EtfPriceChart candles={candleData} symbol={symbol} exchange={instrument?.exchange || 'NSE'}
                        valuationMetrics={indexInfo ? { pe: indexInfo.pe, pb: indexInfo.pb, divYield: indexInfo.divYield } : undefined}
                        initialSource={chartDataSource} />
                </motion.div>
            )}

            {/* Rolling Returns */}
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.035 }}>
                <RollingReturns symbol={symbol} exchange={instrument?.exchange || 'NSE'} />
            </motion.div>

            {/* Technical indicators — show computed data if available, else guidance card */}
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.04 }}
                className="glass-card p-6">
                {hasInd ? (
                    <>
                        <h3 className="text-lg font-bold text-text-highlight mb-1 flex items-center gap-2">
                            <Activity className="w-5 h-5 text-accent-cyan" /> Technical Indicators
                        </h3>
                        <p className="text-xs text-text-muted mb-4">Computed from actual {symbol} daily candles.</p>
                        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                            {ind.rsi_14 != null && <MetricCard termKey="rsi" label="RSI (14)" value={ind.rsi_14?.toFixed(1)} />}
                            {ind.sma_20 != null && <MetricCard termKey="sma" label="SMA 20" value={`₹${ind.sma_20?.toFixed(1)}`} />}
                            {ind.ema_20 != null && <MetricCard termKey="ema" label="EMA 20" value={`₹${ind.ema_20?.toFixed(1)}`} />}
                            {ind.macd != null && <MetricCard termKey="macd" label="MACD" value={ind.macd?.toFixed(3)} />}
                            {ind.supertrend_label && <MetricCard termKey="supertrend" label="SuperTrend" value={ind.supertrend_label} />}
                            {ind.adx_14 != null && <MetricCard termKey="adx" label="ADX (14)" value={ind.adx_14?.toFixed(1)} />}
                        </div>
                    </>
                ) : (
                    <>
                        <h3 className="text-lg font-bold text-text-highlight mb-1 flex items-center gap-2">
                            <Activity className="w-5 h-5 text-accent-cyan" /> What to look for in this {instrument?.type || 'ETF'}
                        </h3>
                        <p className="text-xs text-text-muted mb-5">Since this isn't a stock, here's what actually matters:</p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            {tips.map((t, i) => (
                                <div key={i} className="flex gap-3 p-4 rounded-xl bg-bg-card-hover">
                                    <span className="text-2xl">{t.icon}</span>
                                    <div>
                                        <p className="font-semibold text-text-highlight text-sm mb-1">{t.title}</p>
                                        <p className="text-xs text-text-muted leading-relaxed">{t.desc}</p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </>
                )}
            </motion.div>

            {/* ── Analysis Navigation Buttons ── */}
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}
                className="flex flex-wrap gap-3">
                <button
                    onClick={() => navigate(`/stock/${symbol}/technical`)}
                    className="flex-1 flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-accent-purple/15 border border-accent-purple/30 text-accent-purple font-semibold text-sm hover:bg-accent-purple/25 transition-all"
                >
                    <BarChart3 className="w-4 h-4" />
                    Full Chart Analysis
                </button>
                <button
                    onClick={() => navigate(`/stock/${symbol}/patterns`)}
                    className="flex-1 flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-accent-yellow/15 border border-accent-yellow/30 text-accent-yellow font-semibold text-sm hover:bg-accent-yellow/25 transition-all"
                >
                    <Target className="w-4 h-4" />
                    Candlestick Patterns
                </button>
            </motion.div>

            <p className="text-center text-xs text-text-muted pb-6">
                ⚠️ This tool provides data for educational purposes only and does not constitute investment advice.
            </p>
        </div>
    );
}

export default function StockDetail() {
    const { symbol } = useParams();
    const navigate = useNavigate();
    const upperSymbol = symbol?.toUpperCase() || 'RELIANCE';

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [instrument, setInstrument] = useState(null);
    const [stockData, setStockData] = useState(null);
    const [techData] = useState(null);
    const [patternData, setPatternData] = useState(null);
    const [ltpData, setLtpData] = useState(null);
    const [etfIndData, setEtfIndData] = useState(null); // self-computed ETF indicators from OHLC
    const [etfCandleData, setEtfCandleData] = useState([]); // OHLC candles for chart
    const [stockYahooInd, setStockYahooInd] = useState(null); // Yahoo Finance indicators for stocks
    const [stockCandleData, setStockCandleData] = useState([]); // stock OHLC candles for chart
    const [chartDataSource, setChartDataSource] = useState('groww'); // 'groww' | 'yahoo'
    const [nseQuote, setNseQuote] = useState(null); // NSE quote-equity: open/high/low/vwap/52w/volume/delivery
    const [nseEtfInfo, setNseEtfInfo] = useState(null); // NSE ETF info: iNAV, expenseRatio, 52W, returns
    const [indexInfo, setIndexInfo] = useState(null);   // NSE Index info: P/E, P/B, Div Yield, Adv/Dec
    const [indexConstituents, setIndexConstituents] = useState([]); // NSE constituent stocks
    const [cSortBy, setCSortBy] = useState('pChange');   // constituents sort column
    const [cSortDir, setCSortDir] = useState('desc');     // asc | desc
    const [tradeInfo, setTradeInfo] = useState(null); // NSE trade info: market depth, delivery%, VAR
    const [corporateInfo, setCorporateInfo] = useState(null); // NSE corporate info: actions, results, shareholding
    const [isLive, setIsLive] = useState(false);

    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        setError(null);
        setInstrument(null);

        // Pre-populate from session cache for instant rendering (before API calls)
        const cachedEtf = peekCache(`etf:${upperSymbol}`);
        const cachedIdx = peekCache(`idxInfo:${upperSymbol}`);
        const cachedYahoo = peekCache(`yahoo:${upperSymbol}:NSE`) || peekCache(`yahoo:${upperSymbol}:BSE`);
        if (cachedEtf) setNseEtfInfo(cachedEtf);
        if (cachedIdx) setIndexInfo(cachedIdx);
        if (cachedYahoo?.indicators) {
            setStockYahooInd(cachedYahoo.indicators);
            if (cachedYahoo.candleData?.length) setStockCandleData(cachedYahoo.candleData);
            setEtfIndData(cachedYahoo.indicators);
            if (cachedYahoo.candleData?.length) setEtfCandleData(cachedYahoo.candleData);
        }

        async function loadData() {
            try {
                // Step 1: resolve instrument type (ETF / Index / Stock)
                const resolved = await resolveInstrument(upperSymbol);
                if (cancelled) return;
                setInstrument(resolved);

                const isEtf = resolved && resolved.type === 'ETF';
                const isIndex = resolved && resolved.type === 'Index';

                if (isIndex) {
                    // Index: use BSE/NSE for key metrics + constituents, Yahoo for chart/technicals
                    const exch = resolved.exchange || 'NSE';
                    const [ltpResult, yahooResult, idxInfoResult, constituentsResult] = await Promise.all([
                        getLtp([upperSymbol], 'stocks'),
                        getYahooTechnicals(upperSymbol, exch),
                        getNseIndexInfo(upperSymbol),
                        getNseIndexConstituents(upperSymbol).catch(() => []),
                    ]);
                    if (cancelled) return;
                    setLtpData(ltpResult.data);
                    if (yahooResult.indicators) {
                        setStockYahooInd(yahooResult.indicators);
                        setStockCandleData(yahooResult.candleData || []);
                        if (yahooResult.source) setChartDataSource(yahooResult.source);
                    }
                    // Always set indexInfo — the service returns cached data on failure
                    if (idxInfoResult) {
                        setIndexInfo(idxInfoResult);
                    }
                    // For BSE indices, also populate LTP from indexInfo if LTP call failed
                    if (idxInfoResult && (!ltpResult.data || ltpResult.data.length === 0)) {
                        setLtpData([{
                            symbol: upperSymbol,
                            ltp: idxInfoResult.last,
                            day_change: idxInfoResult.change,
                            day_change_perc: idxInfoResult.changePct,
                        }]);
                    }
                    setIndexConstituents(constituentsResult || []);
                    setIsLive(ltpResult.live || yahooResult.live || !!idxInfoResult);

                } else if (isEtf) {
                    // ETF: LTP + self-computed technicals + NSE iNAV info
                    const exch = resolved.exchange || 'NSE';
                    const [ltpResult, etfTechResult, etfInfoResult, inavResult] = await Promise.all([
                        getLtp([upperSymbol], 'etf'),
                        getEtfTechnicals(upperSymbol, exch),
                        getNseEtfInfo(upperSymbol),
                        getNseInav(upperSymbol),
                    ]);
                    if (cancelled) return;
                    setLtpData(ltpResult.data);
                    if (etfTechResult.indicators) {
                        setEtfIndData(etfTechResult.indicators);
                        setEtfCandleData(etfTechResult.candleData || []);
                        if (etfTechResult.source) setChartDataSource(etfTechResult.source);
                    }
                    // Always populate nseEtfInfo — the service returns cached data on failure
                    const mergedEtf = etfInfoResult
                        ? { ...etfInfoResult, iNav: inavResult || etfInfoResult.iNav || null }
                        : inavResult ? { iNav: inavResult } : null;
                    if (mergedEtf) setNseEtfInfo(mergedEtf);
                    setIsLive(ltpResult.live || etfTechResult.live);

                } else {
                    // Stock: load the faster core analysis path first, then enrich with slower optional NSE panels.
                    const exch = resolved?.exchange || 'NSE';
                    const [fundResult, patResult, ltpResult, yahooResult] = await Promise.all([
                        getFundamentals(upperSymbol),
                        getPatterns(upperSymbol, 30),
                        getLtp([upperSymbol]),
                        getYahooTechnicals(upperSymbol, exch), // provides RSI, SMA, EMA, MACD, SuperTrend, BB, candles
                    ]);
                    if (cancelled) return;
                    setStockData(fundResult);
                    setPatternData(patResult.patterns);
                    setLtpData(ltpResult.data);
                    if (yahooResult.indicators) {
                        setStockYahooInd(yahooResult.indicators);
                        setStockCandleData(yahooResult.candleData || []);
                        if (yahooResult.source) setChartDataSource(yahooResult.source);
                    }
                    setIsLive(fundResult.live || ltpResult.live || yahooResult.live);
                    setLoading(false);

                    Promise.allSettled([
                        getNseQuote(upperSymbol),
                        getNseTradeInfo(upperSymbol),
                        getNseCorporateInfo(upperSymbol),
                    ]).then(([nseResult, tradeResult, corpResult]) => {
                        if (cancelled) return;

                        const quote = nseResult.status === 'fulfilled' ? nseResult.value : null;
                        const trade = tradeResult.status === 'fulfilled' ? tradeResult.value : null;
                        const corp = corpResult.status === 'fulfilled' ? corpResult.value : null;

                        if (quote) {
                            setNseQuote(quote);
                            setIsLive(true);
                        }
                        if (trade) setTradeInfo(trade);
                        if (corp) setCorporateInfo(corp);
                    });
                }
            } catch (e) {
                if (!cancelled) setError(e.message);
            } finally {
                if (!cancelled) setLoading(false);
            }
        }

        loadData();
        return () => { cancelled = true; };
    }, [upperSymbol]);

    // --- Constituents sort helpers ---
    const handleCSort = (col) => {
        if (cSortBy === col) setCSortDir(d => d === 'asc' ? 'desc' : 'asc');
        else { setCSortBy(col); setCSortDir('asc'); }
    };
    const sortedConstituents = useMemo(() => {
        if (!indexConstituents.length) return indexConstituents;
        const mult = cSortDir === 'asc' ? 1 : -1;
        return [...indexConstituents].sort((a, b) => {
            if (cSortBy === 'symbol') return mult * (a.symbol || '').localeCompare(b.symbol || '');
            return mult * ((Number(a[cSortBy]) || 0) - (Number(b[cSortBy]) || 0));
        });
    }, [indexConstituents, cSortBy, cSortDir]);
    const CSortBtn = ({ label, col, right }) => {
        const active = cSortBy === col;
        return (
            <button type="button" onClick={() => handleCSort(col)}
                className={`flex items-center gap-0.5 ${right ? 'justify-end ml-auto' : ''} hover:text-text-primary transition-colors`}>
                {label}
                {active
                    ? (cSortDir === 'asc' ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />)
                    : <span className="opacity-40"><ChevronUp className="w-3.5 h-3.5" /></span>}
            </button>
        );
    };

    if (loading) {
        return (
            <div className="min-h-screen pb-16">
                <header className="sticky top-0 z-40 bg-bg-primary/80 backdrop-blur-xl border-b border-border">
                    <div className="max-w-7xl mx-auto px-6 py-4 flex items-center gap-4">
                        <button onClick={() => navigate('/')} className="p-2 hover:bg-bg-card rounded-lg transition-colors">
                            <ArrowLeft className="w-5 h-5 text-text-secondary" />
                        </button>
                        <Skeleton className="h-7 w-64" />
                    </div>
                </header>
                <div className="max-w-7xl mx-auto px-6 pt-8 space-y-6">
                    <Skeleton className="h-32 w-full" />
                    <div className="grid grid-cols-3 gap-6">
                        <Skeleton className="h-48" /><Skeleton className="h-48" /><Skeleton className="h-48" />
                    </div>
                    <div className="grid grid-cols-2 gap-6">
                        <Skeleton className="h-80" /><Skeleton className="h-80" />
                    </div>
                    <div className="flex items-center justify-center gap-3 py-8 text-text-muted">
                        <Loader2 className="w-5 h-5 animate-spin" />
                        <span className="text-sm">Loading live data for {upperSymbol}...</span>
                    </div>
                </div>
            </div>
        );
    }

    if (error && !stockData && !techData) {
        return (
            <div className="min-h-screen flex items-center justify-center">
                <div className="text-center">
                    <p className="text-accent-red text-lg font-semibold mb-2">Failed to load data</p>
                    <p className="text-text-muted text-sm mb-4">{error}</p>
                    <button onClick={() => navigate('/')} className="px-4 py-2 bg-accent-purple rounded-lg text-sm text-white">
                        Go Home
                    </button>
                </div>
            </div>
        );
    }

    // ── Index branch ────────────────────────────────────────────────────────
    if (instrument && instrument.type === 'Index') {
        const indexName = instrument.name || upperSymbol;
        const ltpEntry = Array.isArray(ltpData) ? ltpData[0] : ltpData;
        const price = ltpEntry?.ltp || indexInfo?.last || 0;
        const changePct = ltpEntry?.day_change_perc ?? indexInfo?.changePct ?? null;
        const changeAbs = indexInfo?.change ?? null;
        const positive = (changePct ?? 0) >= 0;
        const ix = indexInfo || {};
        const yahooInd = stockYahooInd || {};

        return (
            <div className="min-h-screen pb-16">
                {/* Header */}
                <header className="sticky top-0 z-40 bg-bg-primary/80 backdrop-blur-xl border-b border-border">
                    <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
                        <div className="flex items-center gap-4">
                            <button onClick={() => navigate('/')} className="p-2 hover:bg-bg-card rounded-lg transition-colors">
                                <ArrowLeft className="w-5 h-5 text-text-secondary" />
                            </button>
                            <div>
                                <h1 className="text-xl font-bold text-text-highlight">{indexName}</h1>
                                <div className="flex items-center gap-3 mt-0.5">
                                    <span className="text-sm text-text-muted">{instrument.exchange || 'NSE'}: {upperSymbol}</span>
                                    <span className="text-xs px-2 py-0.5 rounded-full font-bold bg-accent-cyan/15 text-accent-cyan">Index</span>
                                    <span className={`flex items-center gap-1 text-xs px-2 py-0.5 rounded-full font-medium ${isLive ? 'bg-accent-green/15 text-accent-green' : 'bg-text-muted/15 text-text-muted'}`}>
                                        {isLive ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
                                        {isLive ? 'Live' : 'Demo'}
                                    </span>
                                </div>
                            </div>
                        </div>
                        <div className="flex items-center gap-4">
                            <div className="text-right">
                                <p className="text-2xl font-bold text-text-highlight">
                                    {price ? `₹${Number(price).toLocaleString('en-IN', { maximumFractionDigits: 2 })}` : '—'}
                                </p>
                                {changePct != null && (
                                    <p className={`text-sm font-semibold ${positive ? 'text-accent-green' : 'text-accent-red'}`}>
                                        {changeAbs != null ? `${changeAbs >= 0 ? '+' : ''}${Number(changeAbs).toFixed(2)} ` : ''}
                                        ({positive ? '+' : ''}{Number(changePct).toFixed(2)}%)
                                    </p>
                                )}
                            </div>
                            <button
                                onClick={() => navigate(`/stock/${upperSymbol}/technical`)}
                                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-accent-cyan/15 border border-accent-cyan/30 text-accent-cyan text-xs font-semibold hover:bg-accent-cyan/25 transition-all whitespace-nowrap"
                            >
                                <Activity className="w-3.5 h-3.5" />
                                Full Chart Analysis
                            </button>
                        </div>
                    </div>
                </header>

                <div className="max-w-7xl mx-auto px-6 pt-8">
                    {/* NSE Trading Stats Bar */}
                    {indexInfo && (
                        <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="glass-card px-5 py-3 mb-6 overflow-x-auto">
                            <div className="flex items-center gap-5 min-w-max text-sm">
                                {[{ label: 'Open', value: ix.open, color: 'text-text-secondary' },
                                  { label: 'High', value: ix.high, color: 'text-accent-green' },
                                  { label: 'Low', value: ix.low, color: 'text-accent-red' },
                                  { label: 'Prev Close', value: ix.previousClose, color: 'text-text-secondary' },
                                ].map(({ label, value, color }) => (
                                    <div key={label} className="flex flex-col items-center min-w-[60px]">
                                        <span className="text-text-muted text-xs mb-0.5">{label}</span>
                                        <span className={`font-semibold ${color}`}>
                                            {value ? `₹${Number(value).toLocaleString('en-IN', { maximumFractionDigits: 2 })}` : '—'}
                                        </span>
                                    </div>
                                ))}
                                <div className="w-px h-8 bg-border flex-shrink-0" />
                                {[{ label: '52W High', value: ix.yearHigh, color: 'text-accent-green' },
                                  { label: '52W Low', value: ix.yearLow, color: 'text-accent-red' },
                                ].map(({ label, value, color }) => (
                                    <div key={label} className="flex flex-col items-center min-w-[72px]">
                                        <span className="text-text-muted text-xs mb-0.5">{label}</span>
                                        <span className={`font-semibold ${color}`}>
                                            {value ? `₹${Number(value).toLocaleString('en-IN', { maximumFractionDigits: 0 })}` : '—'}
                                        </span>
                                    </div>
                                ))}
                                <div className="w-px h-8 bg-border flex-shrink-0" />
                                {ix.pe != null && (
                                    <div className="flex flex-col items-center min-w-[48px]">
                                        <span className="text-text-muted text-xs mb-0.5">P/E</span>
                                        <span className={`font-semibold ${ix.pe <= 20 ? 'text-accent-green' : ix.pe <= 25 ? 'text-accent-yellow' : 'text-accent-red'}`}>{Number(ix.pe).toFixed(2)}</span>
                                    </div>
                                )}
                                {ix.pb != null && (
                                    <div className="flex flex-col items-center min-w-[48px]">
                                        <span className="text-text-muted text-xs mb-0.5">P/B</span>
                                        <span className={`font-semibold ${ix.pb <= 3 ? 'text-accent-green' : ix.pb <= 4 ? 'text-accent-yellow' : 'text-accent-red'}`}>{Number(ix.pb).toFixed(2)}</span>
                                    </div>
                                )}
                                {ix.divYield != null && (
                                    <div className="flex flex-col items-center min-w-[56px]">
                                        <span className="text-text-muted text-xs mb-0.5">Div Yield</span>
                                        <span className="font-semibold text-accent-cyan">{Number(ix.divYield).toFixed(2)}%</span>
                                    </div>
                                )}
                                <div className="w-px h-8 bg-border flex-shrink-0" />
                                {ix.advances > 0 && (
                                    <div className="flex flex-col items-center min-w-[72px]">
                                        <span className="text-text-muted text-xs mb-0.5">Adv / Dec</span>
                                        <span className="font-semibold">
                                            <span className="text-accent-green">{ix.advances}</span>
                                            <span className="text-text-muted mx-1">/</span>
                                            <span className="text-accent-red">{ix.declines}</span>
                                        </span>
                                    </div>
                                )}
                            </div>
                        </motion.div>
                    )}

                    {/* Key Metrics */}
                    {(() => {
                        const candles = stockCandleData || [];
                        const closes = candles.map(c => c.close).filter(Boolean);
                        const lastClose = closes.length > 0 ? closes[closes.length - 1] : 0;
                        const getReturn = (days) => {
                            if (closes.length <= days) return null;
                            const old = closes[closes.length - 1 - days];
                            return old ? ((lastClose - old) / old) * 100 : null;
                        };
                        const ret1W = getReturn(5);
                        const ret1M = ix.return1M ?? getReturn(22);
                        const ret3M = getReturn(63);
                        const ret1Y = ix.return1Y ?? null;
                        let volatility = null;
                        if (closes.length > 20) {
                            const dr = [];
                            for (let i = 1; i < closes.length; i++) if (closes[i - 1] > 0) dr.push((closes[i] - closes[i - 1]) / closes[i - 1]);
                            const mean = dr.reduce((a, b) => a + b, 0) / dr.length;
                            const variance = dr.reduce((s, r) => s + (r - mean) ** 2, 0) / dr.length;
                            volatility = Math.sqrt(variance) * Math.sqrt(252) * 100;
                        }
                        return (
                            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.02 }} className="mb-8">
                                <h3 className="text-lg font-bold text-text-highlight mb-4 flex items-center gap-2">
                                    <BarChart3 className="w-5 h-5 text-accent-yellow" />
                                    Key Metrics
                                    <span className="text-xs text-text-muted font-normal ml-2">· NSE India</span>
                                </h3>
                                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                                    {ix.pe != null && <MetricCard termKey="pe_ratio" label="P/E Ratio" value={Number(ix.pe).toFixed(2)} />}
                                    {ix.pb != null && <MetricCard termKey="pb_ratio" label="P/B Ratio" value={Number(ix.pb).toFixed(2)} />}
                                    {ix.divYield != null && <MetricCard termKey="dividend_yield" label="Div. Yield" value={`${Number(ix.divYield).toFixed(2)}%`} />}
                                    {ix.advances > 0 && (
                                        <div className="glass-card p-3">
                                            <p className="text-xs text-text-muted mb-1">ADV / DEC</p>
                                            <p className="text-lg font-bold text-text-highlight">
                                                <span className="text-accent-green">{ix.advances}</span>
                                                <span className="text-text-muted mx-1">/</span>
                                                <span className="text-accent-red">{ix.declines}</span>
                                            </p>
                                            <p className={`text-xs mt-0.5 ${Number(ix.advances) > Number(ix.declines) ? 'text-accent-green' : 'text-accent-red'}`}>
                                                {Number(ix.advances) > Number(ix.declines) ? '▲ Bullish breadth' : '▼ Bearish breadth'}
                                            </p>
                                        </div>
                                    )}
                                    {ret1W != null && (
                                        <div className="glass-card p-3">
                                            <p className="text-xs text-text-muted mb-1">1W RETURN</p>
                                            <p className={`text-lg font-bold ${ret1W >= 0 ? 'text-accent-green' : 'text-accent-red'}`}>{ret1W >= 0 ? '+' : ''}{ret1W.toFixed(2)}%</p>
                                            <p className="text-xs text-text-muted mt-0.5">5-day change</p>
                                        </div>
                                    )}
                                    {ret1M != null && (
                                        <div className="glass-card p-3">
                                            <p className="text-xs text-text-muted mb-1">1M RETURN</p>
                                            <p className={`text-lg font-bold ${ret1M >= 0 ? 'text-accent-green' : 'text-accent-red'}`}>{ret1M >= 0 ? '+' : ''}{Number(ret1M).toFixed(2)}%</p>
                                            <p className="text-xs text-text-muted mt-0.5">{ix.return1M != null ? 'NSE official' : '22-day change'}</p>
                                        </div>
                                    )}
                                    {ret3M != null && (
                                        <div className="glass-card p-3">
                                            <p className="text-xs text-text-muted mb-1">3M RETURN</p>
                                            <p className={`text-lg font-bold ${ret3M >= 0 ? 'text-accent-green' : 'text-accent-red'}`}>{ret3M >= 0 ? '+' : ''}{ret3M.toFixed(2)}%</p>
                                            <p className="text-xs text-text-muted mt-0.5">63-day change</p>
                                        </div>
                                    )}
                                    {ret1Y != null && (
                                        <div className="glass-card p-3">
                                            <p className="text-xs text-text-muted mb-1">1Y RETURN</p>
                                            <p className={`text-lg font-bold ${ret1Y >= 0 ? 'text-accent-green' : 'text-accent-red'}`}>{ret1Y >= 0 ? '+' : ''}{Number(ret1Y).toFixed(2)}%</p>
                                            <p className="text-xs text-text-muted mt-0.5">NSE official</p>
                                        </div>
                                    )}
                                    {volatility != null && (
                                        <div className="glass-card p-3">
                                            <p className="text-xs text-text-muted mb-1">VOLATILITY</p>
                                            <p className={`text-lg font-bold ${volatility <= 15 ? 'text-accent-green' : volatility <= 25 ? 'text-accent-yellow' : 'text-accent-red'}`}>{volatility.toFixed(1)}%</p>
                                            <p className={`text-xs mt-0.5 ${volatility <= 15 ? 'text-accent-green' : volatility <= 25 ? 'text-text-muted' : 'text-accent-red'}`}>
                                                {volatility <= 15 ? '✅ Low' : volatility <= 25 ? '— Moderate' : '⚠️ High'} · Annualized
                                            </p>
                                        </div>
                                    )}
                                </div>
                            </motion.div>
                        );
                    })()}

                    {/* Price Chart */}
                    {stockCandleData && stockCandleData.length > 1 && (
                        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.04 }} className="mb-8">
                            <EtfPriceChart candles={stockCandleData} symbol={upperSymbol} exchange="NSE"
                                valuationMetrics={indexInfo ? { pe: indexInfo.pe, pb: indexInfo.pb, divYield: indexInfo.divYield } : undefined}
                                initialSource={chartDataSource} />
                        </motion.div>
                    )}

                    {/* Rolling Returns */}
                    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }} className="mb-8">
                        <RollingReturns symbol={upperSymbol} exchange="NSE" />
                    </motion.div>

                    {/* Technical Indicators */}
                    {stockYahooInd && (
                        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.06 }} className="mb-8">
                            <h3 className="text-lg font-bold text-text-highlight mb-4 flex items-center gap-2">
                                <Activity className="w-5 h-5 text-accent-cyan" />
                                Technical Indicators
                                <span className="text-xs font-normal text-text-muted ml-1">(Computed from daily candles)</span>
                            </h3>
                            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                                {yahooInd.rsi_14 != null && <MetricCard termKey="rsi" label="RSI (14)" value={yahooInd.rsi_14?.toFixed(1)} />}
                                {yahooInd.sma_20 != null && <MetricCard termKey="sma" label="SMA 20" value={yahooInd.sma_20?.toFixed(1)} prefix="₹" />}
                                {yahooInd.ema_20 != null && <MetricCard termKey="ema" label="EMA 20" value={yahooInd.ema_20?.toFixed(1)} prefix="₹" />}
                                {yahooInd.macd != null && <MetricCard termKey="macd" label="MACD" value={yahooInd.macd?.toFixed(2)} />}
                                {yahooInd.macd_signal != null && <MetricCard termKey="macd" label="MACD Signal" value={yahooInd.macd_signal?.toFixed(2)} />}
                                {yahooInd.macd_histogram != null && (
                                    <div className="glass-card p-3">
                                        <p className="text-xs text-text-muted mb-1">MACD Histogram</p>
                                        <p className={`text-lg font-bold ${yahooInd.macd_histogram >= 0 ? 'text-accent-green' : 'text-accent-red'}`}>
                                            {yahooInd.macd_histogram?.toFixed(2)}
                                        </p>
                                        <p className={`text-xs mt-0.5 ${yahooInd.macd_histogram >= 0 ? 'text-accent-green' : 'text-accent-red'}`}>
                                            {yahooInd.macd_histogram >= 0 ? '▲ Bullish' : '▼ Bearish'}
                                        </p>
                                    </div>
                                )}
                                {yahooInd.supertrend_label && <MetricCard termKey="supertrend" label="SuperTrend" value={yahooInd.supertrend_label} />}
                                {yahooInd.adx_14 != null && <MetricCard termKey="adx" label="ADX (14)" value={yahooInd.adx_14?.toFixed(1)} />}
                                {yahooInd.bb_upper != null && (
                                    <div className="glass-card p-3">
                                        <p className="text-xs text-text-muted mb-1">Bollinger Bands</p>
                                        <p className="text-lg font-bold text-text-highlight text-sm">
                                            <span className="text-accent-green">₹{yahooInd.bb_upper?.toFixed(0)}</span>
                                            <span className="text-text-muted mx-1">–</span>
                                            <span className="text-accent-red">₹{yahooInd.bb_lower?.toFixed(0)}</span>
                                        </p>
                                        <p className="text-xs text-text-muted mt-0.5">Upper – Lower (20,2)</p>
                                    </div>
                                )}
                            </div>
                        </motion.div>
                    )}

                    {/* Index Constituents */}
                    {indexConstituents.length > 0 && (
                        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }} className="glass-card p-6 mb-8">
                            <h3 className="text-lg font-bold text-text-highlight mb-1 flex items-center gap-2">
                                <BarChart3 className="w-5 h-5 text-accent-yellow" />
                                Index Constituents
                                <span className="text-xs font-normal text-text-muted ml-1">· {indexConstituents.length} stocks · NSE</span>
                            </h3>
                            <p className="text-xs text-text-muted mb-4">Click any stock to view its detailed analysis.</p>
                            <div className="overflow-x-auto">
                                <table className="w-full text-sm">
                                    <thead>
                                        <tr className="text-text-muted text-xs border-b border-border">
                                            <th className="text-left py-2 pr-3 font-medium"><CSortBtn label="Symbol" col="symbol" /></th>
                                            <th className="text-right py-2 px-2 font-medium"><CSortBtn label="LTP" col="lastPrice" right /></th>
                                            <th className="text-right py-2 px-2 font-medium"><CSortBtn label="Change %" col="pChange" right /></th>
                                            <th className="text-right py-2 px-2 font-medium hidden sm:table-cell"><CSortBtn label="Open" col="open" right /></th>
                                            <th className="text-right py-2 px-2 font-medium hidden md:table-cell"><CSortBtn label="High" col="high" right /></th>
                                            <th className="text-right py-2 px-2 font-medium hidden md:table-cell"><CSortBtn label="Low" col="low" right /></th>
                                            <th className="text-right py-2 px-2 font-medium hidden lg:table-cell"><CSortBtn label="Volume" col="volume" right /></th>
                                            <th className="text-right py-2 pl-2 font-medium hidden lg:table-cell"><CSortBtn label="52W High" col="yearHigh" right /></th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {sortedConstituents.map((s) => (
                                            <tr key={s.symbol}
                                                className="border-b border-border/50 hover:bg-bg-card-hover cursor-pointer transition-colors"
                                                onClick={() => navigate(`/stock/${s.symbol}`)}
                                            >
                                                <td className="py-2.5 pr-3">
                                                    <span className="font-semibold text-text-highlight">{s.symbol}</span>
                                                </td>
                                                <td className="py-2.5 px-2 text-right font-medium text-text-highlight">
                                                    ₹{Number(s.lastPrice).toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                                                </td>
                                                <td className={`py-2.5 px-2 text-right font-semibold ${s.pChange >= 0 ? 'text-accent-green' : 'text-accent-red'}`}>
                                                    {s.pChange >= 0 ? '+' : ''}{Number(s.pChange).toFixed(2)}%
                                                </td>
                                                <td className="py-2.5 px-2 text-right text-text-secondary hidden sm:table-cell">
                                                    ₹{Number(s.open).toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                                                </td>
                                                <td className="py-2.5 px-2 text-right text-accent-green hidden md:table-cell">
                                                    ₹{Number(s.high).toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                                                </td>
                                                <td className="py-2.5 px-2 text-right text-accent-red hidden md:table-cell">
                                                    ₹{Number(s.low).toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                                                </td>
                                                <td className="py-2.5 px-2 text-right text-text-muted hidden lg:table-cell">
                                                    {s.volume >= 1e7 ? `${(s.volume / 1e7).toFixed(2)}Cr`
                                                        : s.volume >= 1e5 ? `${(s.volume / 1e5).toFixed(1)}L`
                                                        : Number(s.volume).toLocaleString('en-IN')}
                                                </td>
                                                <td className="py-2.5 pl-2 text-right text-text-muted hidden lg:table-cell">
                                                    ₹{Number(s.yearHigh).toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </motion.div>
                    )}

                    {/* News */}
                    <StockNewsSection symbol={upperSymbol} companyName={indexName} />

                    <p className="text-center text-xs text-text-muted pb-6">
                        ⚠️ This tool provides data for educational purposes only and does not constitute investment advice.
                    </p>
                </div>
            </div>
        );
    }

    // ── ETF branch ────────────────────────────────────────────────────────────
    const isEtfOrIndex = instrument && (instrument.type === 'ETF' || instrument.type === 'Index');
    if (isEtfOrIndex) {
        const etfName = instrument.name || upperSymbol;
        const ltpEntry = Array.isArray(ltpData) ? ltpData[0] : ltpData;
        return (
            <div className="min-h-screen pb-16">
                <header className="sticky top-0 z-40 bg-bg-primary/80 backdrop-blur-xl border-b border-border">
                    <div className="max-w-4xl mx-auto px-6 py-4 flex items-center gap-4">
                        <button onClick={() => navigate('/')} className="p-2 hover:bg-bg-card rounded-lg transition-colors">
                            <ArrowLeft className="w-5 h-5 text-text-secondary" />
                        </button>
                        <div>
                            <h1 className="text-xl font-bold text-text-highlight">{etfName}</h1>
                            <div className="flex items-center gap-3 mt-0.5">
                                <span className="text-sm text-text-muted">{instrument.exchange || 'NSE'}: {upperSymbol}</span>
                                <span className={`text-xs px-2 py-0.5 rounded-full font-bold ${instrument.type === 'ETF' ? 'bg-accent-green/15 text-accent-green' : 'bg-accent-cyan/15 text-accent-cyan'}`}>
                                    {instrument.type}
                                </span>
                                <span className={`flex items-center gap-1 text-xs px-2 py-0.5 rounded-full font-medium ${isLive ? 'bg-accent-green/15 text-accent-green' : 'bg-text-muted/15 text-text-muted'}`}>
                                    {isLive ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
                                    {isLive ? 'Live' : 'Demo'}
                                </span>
                            </div>
                        </div>
                    </div>
                </header>
                <EtfIndexView symbol={upperSymbol} instrument={instrument} ltp={ltpEntry}
                    etfInd={instrument.type === 'Index' ? stockYahooInd : etfIndData}
                    candleData={instrument.type === 'Index' ? stockCandleData : etfCandleData}
                    isLive={isLive} nseEtfInfo={nseEtfInfo} indexInfo={indexInfo}
                    chartDataSource={chartDataSource} />
            </div>
        );
    }

    // ── Stock branch ──────────────────────────────────────────────────────────

    // Normalize stats — live data uses different field names
    const stats = stockData?.stats || stockData?.fundamentals_stats || {};
    const companyName = nseQuote?.companyName || stockData?.companyName || stockData?.company_name || upperSymbol;
    const exchange = stockData?.exchange || 'NSE';
    const sector = nseQuote?.sector || stockData?.sector || '';
    const industry = nseQuote?.industry || '';

    // Get LTP from live data or fallback
    const liveLtp = ltpData?.[0]?.ltp || ltpData?.[upperSymbol]?.ltp;
    const liveChange = ltpData?.[0]?.day_change_perc;
    const lastTech = Array.isArray(techData) && techData.length > 0 ? techData[techData.length - 1] : null;
    const prevTech = Array.isArray(techData) && techData.length > 1 ? techData[techData.length - 2] : null;

    const currentPrice = nseQuote?.ltp || liveLtp || lastTech?.close || 0;
    const priceChange = nseQuote?.changePct ?? (liveChange != null
        ? liveChange
        : lastTech && prevTech
            ? ((lastTech.close - prevTech.close) / prevTech.close * 100).toFixed(2)
            : null);
    const priceChangeAbs = nseQuote?.change ?? null;

    // Score engines
    const fundamentalResult = calculateFundamentalScore(stats);
    const fairValueResult = calculateGrahamFairValue(currentPrice, stats?.epsTtm, stats?.bookValue);

    // Build a synthetic indicator row from Yahoo Finance data (correct symbol, accurate values)
    // This replaces the Groww MCP techData which has symbol resolution issues
    const yahooInd = stockYahooInd || {};
    const latestCandle = stockCandleData?.length > 0 ? stockCandleData[stockCandleData.length - 1] : null;
    const syntheticIndicatorRow = yahooInd.rsi_14 != null ? [{
        close: latestCandle?.close ?? currentPrice ?? 0,
        volume: latestCandle?.volume ?? 0,
        sma_20: yahooInd.sma_20,
        ema_20: yahooInd.ema_20,
        'st_direction_10_3.0': yahooInd.supertrend_direction,  // 1.0 = bullish, -1.0 = bearish
        rsi_14: yahooInd.rsi_14,
        'macd_12_26_9': yahooInd.macd,
        'macd_signal_12_26_9': yahooInd.macd_signal,
        'macd_histogram_12_26_9': yahooInd.macd_histogram,
        'bb_upper_20_2.0': yahooInd.bb_upper,
        'bb_lower_20_2.0': yahooInd.bb_lower,
    }] : (techData || []);

    // If stockCandleData has volume history, append it for proper volume scoring
    const indicatorDataForScore = stockCandleData?.length > 5
        ? [...stockCandleData.slice(0, -1).map(c => ({ close: c.close, volume: c.volume })), syntheticIndicatorRow[0]].filter(Boolean)
        : syntheticIndicatorRow;

    const technicalResult = calculateTechnicalScore(indicatorDataForScore, patternData || []);
    const insights = combineInsights(fundamentalResult, technicalResult, companyName);

    return (

        <div className="min-h-screen pb-16">
            {/* Header */}
            <header className="sticky top-0 z-40 bg-bg-primary/80 backdrop-blur-xl border-b border-border">
                <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
                    <div className="flex items-center gap-4">
                        <button onClick={() => navigate('/')} className="p-2 hover:bg-bg-card rounded-lg transition-colors">
                            <ArrowLeft className="w-5 h-5 text-text-secondary" />
                        </button>
                        <div>
                            <h1 className="text-xl font-bold text-text-highlight">{companyName}</h1>
                            <div className="flex items-center gap-3 mt-0.5">
                                <span className="text-sm text-text-muted">{exchange}: {upperSymbol}</span>
                                {sector && <span className="text-xs px-2 py-0.5 rounded-full bg-accent-purple/20 text-accent-purple">{sector}</span>}
                                {/* Live / Demo indicator */}
                                <span className={`flex items-center gap-1 text-xs px-2 py-0.5 rounded-full font-medium ${isLive ? 'bg-accent-green/15 text-accent-green' : 'bg-text-muted/15 text-text-muted'}`}>
                                    {isLive ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
                                    {isLive ? 'Live' : 'Demo'}
                                </span>
                            </div>
                        </div>
                    </div>
                    <div className="flex items-center gap-4">
                        <div className="text-right">
                            <p className="text-2xl font-bold text-text-highlight">
                                {currentPrice ? `₹${typeof currentPrice === 'number' ? currentPrice.toLocaleString('en-IN') : currentPrice}` : '—'}
                            </p>
                            {priceChange != null && (
                                <p className={`text-sm font-semibold ${parseFloat(priceChange) >= 0 ? 'text-accent-green' : 'text-accent-red'}`}>
                                    {priceChangeAbs != null ? `${priceChangeAbs >= 0 ? '+' : ''}₹${Math.abs(priceChangeAbs).toLocaleString('en-IN', { maximumFractionDigits: 2 })} ` : ''}
                                    ({parseFloat(priceChange) >= 0 ? '+' : ''}{parseFloat(priceChange).toFixed(2)}%)
                                </p>
                            )}
                        </div>
                        <button
                            onClick={() => navigate(`/stock/${upperSymbol}/technical`)}
                            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-accent-cyan/15 border border-accent-cyan/30 text-accent-cyan text-xs font-semibold hover:bg-accent-cyan/25 transition-all whitespace-nowrap"
                        >
                            <Activity className="w-3.5 h-3.5" />
                            Full Chart Analysis
                        </button>
                    </div>
                </div>
            </header>

            <div className="max-w-7xl mx-auto px-6 pt-8">
                {/* NSE Trading Stats Bar */}
                {nseQuote && (
                    <motion.div
                        initial={{ opacity: 0, y: -8 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="glass-card px-5 py-3 mb-6 overflow-x-auto"
                    >
                        <div className="flex items-center gap-5 min-w-max text-sm">
                            {[{ label: 'Open', value: nseQuote.open, color: 'text-text-secondary' },
                            { label: 'High', value: nseQuote.high, color: 'text-accent-green' },
                            { label: 'Low', value: nseQuote.low, color: 'text-accent-red' },
                            { label: 'Prev Close', value: nseQuote.prevClose, color: 'text-text-secondary' },
                            { label: 'VWAP', value: nseQuote.vwap, color: 'text-accent-cyan' },
                            ].map(({ label, value, color }) => (
                                <div key={label} className="flex flex-col items-center min-w-[60px]">
                                    <span className="text-text-muted text-xs mb-0.5">{label}</span>
                                    <span className={`font-semibold ${color}`}>
                                        {value ? `₹${value.toLocaleString('en-IN', { maximumFractionDigits: 2 })}` : '—'}
                                    </span>
                                </div>
                            ))}
                            <div className="w-px h-8 bg-border flex-shrink-0" />
                            {[{ label: '52W High', value: nseQuote.week52High, color: 'text-accent-green' },
                            { label: '52W Low', value: nseQuote.week52Low, color: 'text-accent-red' },
                            ].map(({ label, value, color }) => (
                                <div key={label} className="flex flex-col items-center min-w-[72px]">
                                    <span className="text-text-muted text-xs mb-0.5">{label}</span>
                                    <span className={`font-semibold ${color}`}>
                                        {value ? `₹${value.toLocaleString('en-IN', { maximumFractionDigits: 2 })}` : '—'}
                                    </span>
                                </div>
                            ))}
                            <div className="w-px h-8 bg-border flex-shrink-0" />
                            <div className="flex flex-col items-center min-w-[64px]">
                                <span className="text-text-muted text-xs mb-0.5">Volume</span>
                                <span className="font-semibold text-text-highlight">
                                    {nseQuote.volume
                                        ? nseQuote.volume >= 1e7
                                            ? `${(nseQuote.volume / 1e7).toFixed(2)}Cr`
                                            : nseQuote.volume >= 1e5
                                                ? `${(nseQuote.volume / 1e5).toFixed(1)}L`
                                                : nseQuote.volume.toLocaleString('en-IN')
                                        : '—'}
                                </span>
                            </div>
                            <div className="flex flex-col items-center min-w-[72px]">
                                <span className="text-text-muted text-xs mb-0.5">Delivery %</span>
                                <span className={`font-semibold ${nseQuote.deliveryPct >= 60 ? 'text-accent-green'
                                    : nseQuote.deliveryPct >= 35 ? 'text-accent-yellow'
                                        : 'text-accent-red'
                                    }`}>
                                    {nseQuote.deliveryPct ? `${parseFloat(nseQuote.deliveryPct).toFixed(1)}%` : '—'}
                                </span>
                            </div>
                            {industry && (
                                <>
                                    <div className="w-px h-8 bg-border flex-shrink-0" />
                                    <div className="flex flex-col justify-center">
                                        <span className="text-text-muted text-xs mb-0.5">Industry</span>
                                        <span className="text-text-secondary font-medium text-xs">{industry}</span>
                                    </div>
                                </>
                            )}
                        </div>
                    </motion.div>
                )}

                {/* Market Depth & Trade Info */}
                {tradeInfo && (
                    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
                        {/* Market Depth (Buy vs Sell) */}
                        {(tradeInfo.buy?.length > 0 || tradeInfo.sell?.length > 0) && (
                            <div className="glass-card p-5">
                                <h3 className="text-sm font-bold text-text-highlight mb-3 flex items-center gap-2">
                                    <BarChart3 className="w-4 h-4 text-accent-cyan" /> Market Depth
                                </h3>
                                <div className="grid grid-cols-2 gap-4 text-xs">
                                    <div>
                                        <div className="flex justify-between text-text-muted mb-1 font-medium"><span>Bid Price</span><span>Qty</span></div>
                                        {(tradeInfo.buy || []).slice(0, 5).map((b, i) => (
                                            <div key={i} className="flex justify-between py-0.5 text-accent-green">
                                                <span>₹{Number(b.price).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
                                                <span>{Number(b.quantity).toLocaleString('en-IN')}</span>
                                            </div>
                                        ))}
                                        <div className="flex justify-between mt-1 pt-1 border-t border-border text-text-muted font-medium">
                                            <span>Total Buy</span>
                                            <span className="text-accent-green">{tradeInfo.totalBuyQuantity ? Number(tradeInfo.totalBuyQuantity).toLocaleString('en-IN') : '—'}</span>
                                        </div>
                                    </div>
                                    <div>
                                        <div className="flex justify-between text-text-muted mb-1 font-medium"><span>Ask Price</span><span>Qty</span></div>
                                        {(tradeInfo.sell || []).slice(0, 5).map((a, i) => (
                                            <div key={i} className="flex justify-between py-0.5 text-accent-red">
                                                <span>₹{Number(a.price).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
                                                <span>{Number(a.quantity).toLocaleString('en-IN')}</span>
                                            </div>
                                        ))}
                                        <div className="flex justify-between mt-1 pt-1 border-t border-border text-text-muted font-medium">
                                            <span>Total Sell</span>
                                            <span className="text-accent-red">{tradeInfo.totalSellQuantity ? Number(tradeInfo.totalSellQuantity).toLocaleString('en-IN') : '—'}</span>
                                        </div>
                                    </div>
                                </div>
                                {tradeInfo.totalBuyQuantity > 0 && tradeInfo.totalSellQuantity > 0 && (
                                    <div className="mt-3 text-xs text-text-secondary bg-bg-card-hover/50 rounded-lg p-2">
                                        {tradeInfo.totalBuyQuantity > tradeInfo.totalSellQuantity
                                            ? `📈 More buyers than sellers — buy pressure is ${((tradeInfo.totalBuyQuantity / tradeInfo.totalSellQuantity - 1) * 100).toFixed(0)}% higher`
                                            : `📉 More sellers than buyers — sell pressure is ${((tradeInfo.totalSellQuantity / tradeInfo.totalBuyQuantity - 1) * 100).toFixed(0)}% higher`
                                        }
                                    </div>
                                )}
                            </div>
                        )}
                        {/* Delivery & Trade Stats */}
                        <div className="glass-card p-5">
                            <h3 className="text-sm font-bold text-text-highlight mb-3 flex items-center gap-2">
                                <Activity className="w-4 h-4 text-accent-purple" /> Trade Statistics
                            </h3>
                            <div className="space-y-2 text-sm">
                                {tradeInfo.quantityTraded > 0 && (
                                    <div className="flex justify-between">
                                        <span className="text-text-muted">Quantity Traded</span>
                                        <span className="text-text-highlight font-medium">{Number(tradeInfo.quantityTraded).toLocaleString('en-IN')}</span>
                                    </div>
                                )}
                                {tradeInfo.deliveryQuantity > 0 && (
                                    <div className="flex justify-between">
                                        <span className="text-text-muted">Delivery Quantity</span>
                                        <span className="text-text-highlight font-medium">{Number(tradeInfo.deliveryQuantity).toLocaleString('en-IN')}</span>
                                    </div>
                                )}
                                {tradeInfo.deliveryToTradedQuantity > 0 && (
                                    <div className="flex justify-between">
                                        <span className="text-text-muted">Delivery %</span>
                                        <span className={`font-semibold ${tradeInfo.deliveryToTradedQuantity >= 60 ? 'text-accent-green' : tradeInfo.deliveryToTradedQuantity >= 35 ? 'text-accent-yellow' : 'text-accent-red'}`}>
                                            {Number(tradeInfo.deliveryToTradedQuantity).toFixed(1)}%
                                        </span>
                                    </div>
                                )}
                                {tradeInfo.applicableMargin != null && (
                                    <div className="flex justify-between">
                                        <span className="text-text-muted">VAR Margin</span>
                                        <span className="text-text-highlight font-medium">{tradeInfo.applicableMargin}%</span>
                                    </div>
                                )}
                            </div>
                            {tradeInfo.deliveryToTradedQuantity > 0 && (
                                <div className="mt-3 text-xs text-text-secondary bg-bg-card-hover/50 rounded-lg p-2">
                                    {tradeInfo.deliveryToTradedQuantity >= 60
                                        ? '✅ High delivery % indicates strong institutional interest — these are real buyers, not just traders.'
                                        : tradeInfo.deliveryToTradedQuantity >= 35
                                            ? '⚖️ Moderate delivery % — mix of delivery and intraday trading.'
                                            : '⚠️ Low delivery % — mostly speculative/intraday activity. Be cautious.'
                                    }
                                </div>
                            )}
                        </div>
                    </motion.div>
                )}

                {/* Corporate Actions & Events */}
                {corporateInfo && (corporateInfo.corporateActions?.length > 0 || corporateInfo.announcements?.length > 0) && (
                    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="glass-card p-5 mb-6">
                        <h3 className="text-sm font-bold text-text-highlight mb-3 flex items-center gap-2">
                            <Tag className="w-4 h-4 text-accent-yellow" /> Corporate Actions & Events
                        </h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {/* Corporate Actions (Dividends, Splits, Bonus) */}
                            {corporateInfo.corporateActions?.length > 0 && (
                                <div>
                                    <p className="text-xs font-semibold text-text-muted mb-2 uppercase tracking-wide">Actions (Dividends, Splits)</p>
                                    <div className="space-y-1.5">
                                        {corporateInfo.corporateActions.slice(0, 5).map((a, i) => (
                                            <div key={i} className="flex justify-between items-start text-xs py-1 border-b border-border/30 last:border-0">
                                                <span className="text-text-secondary flex-1 mr-2">{a.subject}</span>
                                                {a.exDate && <span className="text-text-muted whitespace-nowrap">Ex: {a.exDate}</span>}
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                            {/* Recent Announcements */}
                            {corporateInfo.announcements?.length > 0 && (
                                <div>
                                    <p className="text-xs font-semibold text-text-muted mb-2 uppercase tracking-wide">Recent Announcements</p>
                                    <div className="space-y-1.5">
                                        {corporateInfo.announcements.slice(0, 5).map((a, i) => (
                                            <div key={i} className="text-xs py-1 border-b border-border/30 last:border-0">
                                                <p className="text-text-secondary">{a.subject}</p>
                                                {a.date && <p className="text-text-muted mt-0.5">{a.date}</p>}
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                        {/* Board Meetings */}
                        {corporateInfo.boardMeetings?.length > 0 && (
                            <div className="mt-3 pt-3 border-t border-border">
                                <p className="text-xs font-semibold text-text-muted mb-2 uppercase tracking-wide">Upcoming Board Meetings</p>
                                <div className="flex flex-wrap gap-2">
                                    {corporateInfo.boardMeetings.slice(0, 3).map((m, i) => (
                                        <span key={i} className="text-xs px-2 py-1 bg-accent-purple/10 text-accent-purple rounded-lg">
                                            {m.date} — {m.purpose}
                                        </span>
                                    ))}
                                </div>
                            </div>
                        )}
                    </motion.div>
                )}

                {/* Combined Insight Card */}
                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`glass-card p-6 mb-8 border-l-4 ${insights.sentiment === 'positive' ? 'border-l-accent-green' :
                        insights.sentiment === 'negative' ? 'border-l-accent-red' :
                            insights.sentiment === 'cautious-positive' ? 'border-l-accent-yellow' :
                                insights.sentiment === 'cautious-negative' ? 'border-l-accent-orange' :
                                    'border-l-text-muted'
                        }`}
                >
                    <div className="flex items-start gap-3">
                        <span className="text-2xl">{insights.icon}</span>
                        <div>
                            <h2 className="text-lg font-bold text-text-highlight mb-2">Analysis Summary</h2>
                            <p className="text-sm text-text-secondary leading-relaxed">{insights.narrative}</p>
                            <div className="flex items-center gap-4 mt-4">
                                <div className="flex items-center gap-2">
                                    <span className="text-xs text-text-muted">Combined Score:</span>
                                    <span className="text-lg font-bold text-accent-purple">{insights.combinedScore}/100</span>
                                </div>
                            </div>
                        </div>
                    </div>
                </motion.div>

                {/* Score Gauges */}
                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.04 }}
                    className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8"
                >
                    <div className="glass-card p-6 flex flex-col items-center">
                        <ScoreGauge score={insights.combinedScore} label="Combined Score" size={160} />
                    </div>
                    <div className="glass-card p-6 flex flex-col items-center">
                        <ScoreGauge score={fundamentalResult.score} label="Fundamental Health" size={140} />
                        <span className={`text-sm font-semibold mt-2 ${fundamentalResult.score >= 60 ? 'text-accent-green' : fundamentalResult.score >= 40 ? 'text-accent-yellow' : 'text-accent-red'}`}>
                            {fundamentalResult.grade}
                        </span>
                    </div>
                    <div className="glass-card p-6 flex flex-col items-center">
                        <ScoreGauge score={technicalResult.score} label="Technical Momentum" size={140} />
                        <span className={`text-sm font-semibold mt-2 ${technicalResult.score >= 55 ? 'text-accent-green' : technicalResult.score >= 40 ? 'text-accent-yellow' : 'text-accent-red'}`}>
                            {technicalResult.grade}
                        </span>
                    </div>
                </motion.div>

                {/* Fair Value Calculator Widget */}
                    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }} className="glass-card p-6 mb-8 relative overflow-hidden">
                        {/* Decorative gradient blob */}
                        <div className="absolute -top-24 -right-24 w-60 h-60 bg-accent-purple/10 rounded-full blur-3xl pointer-events-none" />
                        
                        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6 relative z-10">
                            <div className="flex-1">
                                <h3 className="text-xl font-bold text-text-highlight flex items-center gap-2 mb-2">
                                    <Target className="w-6 h-6 text-accent-purple" />
                                    Fair Value Algorithm
                                </h3>
                                <p className="text-sm text-text-muted mb-4 max-w-xl">
                                    {fairValueResult.isValid ? fairValueResult.details : fairValueResult.details}
                                </p>
                                
                                {fairValueResult.isValid && (
                                    <div className="flex flex-wrap items-baseline gap-4 mt-2">
                                        <div className="flex flex-col">
                                            <span className="text-xs text-text-muted uppercase tracking-wider font-semibold">Current Price</span>
                                            <span className="text-2xl font-bold text-text-highlight">₹{currentPrice.toFixed(2)}</span>
                                        </div>
                                        <ArrowLeft className="w-5 h-5 text-text-muted rotate-180" />
                                        <div className="flex flex-col">
                                            <span className="text-xs text-text-muted uppercase tracking-wider font-semibold flex items-center gap-1">
                                                Graham Intrinsic Value <LearnTooltip term="Graham Number" />
                                            </span>
                                            <span className="text-2xl font-bold text-accent-purple">₹{fairValueResult.fairValue}</span>
                                        </div>
                                    </div>
                                )}
                            </div>

                            {fairValueResult.isValid ? (
                                <div className={`flex-shrink-0 w-full md:w-64 p-5 rounded-2xl border ${fairValueResult.differencePct > 0 ? 'bg-accent-green/10 border-accent-green/30 shadow-[0_0_20px_rgba(34,197,94,0.1)]' : 'bg-accent-red/10 border-accent-red/30 shadow-[0_0_20px_rgba(239,68,68,0.1)]'}`}>
                                    <div className="text-center mb-3">
                                        <span className={`text-sm font-bold uppercase tracking-widest ${fairValueResult.differencePct > 0 ? 'text-accent-green' : 'text-accent-red'}`}>
                                            {fairValueResult.assessment}
                                        </span>
                                    </div>
                                    <div className="flex justify-center items-end gap-1">
                                        <span className={`text-4xl font-extrabold tracking-tighter ${fairValueResult.differencePct > 0 ? 'text-accent-green' : 'text-accent-red'}`}>
                                            {Math.abs(fairValueResult.differencePct)}%
                                        </span>
                                    </div>
                                    <div className="text-center mt-1">
                                        <span className={`text-xs ${fairValueResult.differencePct > 0 ? 'text-accent-green/80' : 'text-accent-red/80'}`}>
                                            {fairValueResult.differencePct > 0 ? 'discount to intrinsic value' : 'premium over intrinsic value'}
                                        </span>
                                    </div>
                                </div>
                            ) : (
                                <div className="flex-shrink-0 w-full md:w-64 p-5 rounded-2xl border border-border bg-bg-card-hover text-center">
                                    <WifiOff className="w-8 h-8 text-text-muted mx-auto mb-2 opacity-50" />
                                    <span className="text-sm font-bold text-text-secondary uppercase tracking-widest">Pricing N/A</span>
                                    <p className="text-xs text-text-muted mt-1">Models require positive earnings & book value.</p>
                                </div>
                            )}
                        </div>
                    </motion.div>

                {/* Fundamental Panel + Technical Panel */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
                    <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.06 }} className="glass-card p-6">
                        <h3 className="text-lg font-bold text-text-highlight mb-6 flex items-center gap-2">
                            <Shield className="w-5 h-5 text-accent-cyan" />
                            Fundamental Health Breakdown
                        </h3>
                        {Object.entries(fundamentalResult.subScores).map(([key, data]) => {
                            const Icon = subScoreIcons[key] || BarChart3;
                            return (
                                <SubScoreBar key={key}
                                    label={<span className="flex items-center gap-2"><Icon className="w-4 h-4 text-accent-purple" />{key.charAt(0).toUpperCase() + key.slice(1)}</span>}
                                    score={data.score} weight={data.weight} explanations={data.explanations}
                                />
                            );
                        })}
                    </motion.div>

                    <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.08 }} className="glass-card p-6">
                        <h3 className="text-lg font-bold text-text-highlight mb-6 flex items-center gap-2">
                            <Activity className="w-5 h-5 text-accent-green" />
                            Technical Momentum Breakdown
                        </h3>
                        {Object.entries(technicalResult.subScores).map(([key, data]) => {
                            const Icon = subScoreIcons[key] || BarChart3;
                            return (
                                <SubScoreBar key={key}
                                    label={<span className="flex items-center gap-2"><Icon className="w-4 h-4 text-accent-green" />{key.charAt(0).toUpperCase() + key.slice(1)}</span>}
                                    score={data.score} weight={data.weight} explanations={data.explanations}
                                />
                            );
                        })}
                    </motion.div>
                </div>

                {/* Key Metrics Grid */}
                <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="mb-8">
                    <h3 className="text-lg font-bold text-text-highlight mb-4 flex items-center gap-2">
                        <BarChart3 className="w-5 h-5 text-accent-yellow" />
                        Key Metrics
                        <span className="text-xs text-text-muted font-normal ml-2">(Hover any term to learn what it means)</span>
                    </h3>
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                        <MetricCard termKey="pe_ratio" label="P/E Ratio" value={stats.peRatio} />
                        <MetricCard termKey="pb_ratio" label="P/B Ratio" value={stats.pbRatio} />
                        <MetricCard termKey="roe" label="ROE" value={stats.roe} suffix="%" />
                        <MetricCard termKey="debt_to_equity" label="Debt/Equity" value={stats.debtToEquity} />
                        <MetricCard termKey="eps" label="EPS (TTM)" value={stats.epsTtm} prefix="₹" />
                        <MetricCard termKey="market_cap" label="Market Cap" value={stats.marketCap} />
                        <MetricCard termKey="ev_ebitda" label="EV/EBITDA" value={stats.evToEbitda} />
                        <MetricCard termKey="net_profit_margin" label="Net Margin" value={stats.netProfitMargin} suffix="%" />
                        <MetricCard termKey="operating_margin" label="Op. Margin" value={stats.operatingProfitMargin} suffix="%" />
                        <MetricCard termKey="current_ratio" label="Current Ratio" value={stats.currentRatio} />
                        <MetricCard termKey="roic" label="ROIC" value={stats.roic} suffix="%" />
                        <MetricCard termKey="dividend_yield" label="Div. Yield" value={stats.dividendYieldInPercent} suffix="%" />
                        <MetricCard termKey="peg_ratio" label="PEG Ratio" value={stats.pegRatio} />
                        <MetricCard termKey="price_to_sales" label="Price/Sales" value={stats.priceToSales} />
                        <MetricCard termKey="book_value" label="Book Value" value={stats.bookValue} prefix="₹" />
                        <MetricCard termKey="face_value" label="Face Value" value={stats.faceValue} prefix="₹" />
                    </div>
                </motion.div>

                {/* Price Chart */}
                {stockCandleData && stockCandleData.length > 1 && (
                    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12 }} className="mb-8">
                        <EtfPriceChart candles={stockCandleData} symbol={upperSymbol}
                            valuationMetrics={stats.peRatio || stats.pbRatio || stats.dividendYieldInPercent ? {
                                pe: stats.peRatio != null ? Number(stats.peRatio) : null,
                                pb: stats.pbRatio != null ? Number(stats.pbRatio) : null,
                                divYield: stats.dividendYieldInPercent != null ? Number(stats.dividendYieldInPercent) : null,
                            } : undefined}
                            initialSource={chartDataSource} />
                    </motion.div>
                )}

                {/* Technical Indicators — Yahoo Finance (accurate) */}
                {stockYahooInd && (
                    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12 }} className="mb-8">
                        <h3 className="text-lg font-bold text-text-highlight mb-4 flex items-center gap-2">
                            <Activity className="w-5 h-5 text-accent-cyan" />
                            Technical Indicators
                            <span className="text-xs font-normal text-text-muted ml-1">(Yahoo Finance · 90d candles)</span>
                        </h3>
                        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                            {stockYahooInd.rsi_14 != null && <MetricCard termKey="rsi" label="RSI (14)" value={stockYahooInd.rsi_14?.toFixed(1)} />}
                            {stockYahooInd.sma_20 != null && <MetricCard termKey="sma" label="SMA 20" value={stockYahooInd.sma_20?.toFixed(1)} prefix="₹" />}
                            {stockYahooInd.ema_20 != null && <MetricCard termKey="ema" label="EMA 20" value={stockYahooInd.ema_20?.toFixed(1)} prefix="₹" />}
                            {stockYahooInd.macd != null && <MetricCard termKey="macd" label="MACD" value={stockYahooInd.macd?.toFixed(2)} />}
                            {stockYahooInd.supertrend_label && <MetricCard termKey="supertrend" label="SuperTrend" value={stockYahooInd.supertrend_label} />}
                            {stockYahooInd.adx_14 != null && <MetricCard termKey="adx" label="ADX (14)" value={stockYahooInd.adx_14?.toFixed(1)} />}
                        </div>
                    </motion.div>
                )}



                {/* Live News */}
                <StockNewsSection symbol={upperSymbol} companyName={companyName} />

                <div className="text-center py-6">
                    <p className="text-xs text-text-muted">
                        ⚠️ This is an educational analysis tool. Scores and insights are data-driven but do not constitute investment advice.
                    </p>
                </div>
            </div>
        </div>
    );
}
