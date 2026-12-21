/**
 * ETFCompare — Compare up to 4 Indian NSE ETFs side-by-side.
 *
 * Data sources (all existing):
 *   /api/nse/etf?symbol=X      → iNAV, NAV, expense ratio, AUM, tracking error, underlying, 52W, returns
 *   /api/nse/quote?symbol=X    → LTP, OHLCV, prev close, VWAP, 52W range, volume, delivery%
 *   /api/etf-technicals?symbol=X&exchange=NSE → RSI, SMA, EMA, MACD, BB, SuperTrend + candles
 *   /api/ltp?symbols=…&type=etf → Live prices with change%
 *   /api/search?q=…&type=ETF    → ETF symbol autocomplete
 */

import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion'; // eslint-disable-line no-unused-vars
import {
    Search, X, Plus, ArrowLeft, TrendingUp, TrendingDown,
    BarChart3, Activity, DollarSign, Shield, Award, Loader2,
    ChevronDown, Info, Layers
} from 'lucide-react';
import {
    ResponsiveContainer, LineChart, Line, XAxis, YAxis,
    Tooltip as RechartsTooltip, Legend, CartesianGrid
} from 'recharts';
import {
    searchStocks, getNseEtfInfo, getNseInav,
    getNseQuote, getYahooTechnicals
} from '../services/growwService';
import PageFooter from '../components/ui/PageFooter';

// ─── Constants ────────────────────────────────────────────────────────────────
const MAX_ETFS = 4;
const ETF_COLORS = ['#a855f7', '#22d3ee', '#00ff87', '#fbbf24']; // purple, cyan, green, yellow
const FADE_UP = { initial: { opacity: 0, y: 20 }, animate: { opacity: 1, y: 0 } };

// ─── Pure Helpers ─────────────────────────────────────────────────────────────

/** Format Indian currency with ₹ symbol */
const fmtINR = (v, decimals = 2) => {
    if (v == null || isNaN(v)) return '—';
    return `₹${Number(v).toLocaleString('en-IN', { maximumFractionDigits: decimals })}`;
};

/** Format percentage */
const fmtPct = (v, decimals = 2) => {
    if (v == null || isNaN(v)) return '—';
    const n = Number(v);
    return `${n >= 0 ? '+' : ''}${n.toFixed(decimals)}%`;
};

/** Format large numbers (AUM) */
const fmtAUM = (v) => {
    if (v == null || isNaN(v)) return '—';
    const n = Number(v);
    if (n >= 1e7) return `₹${(n / 1e7).toFixed(2)} Cr`;
    if (n >= 1e5) return `₹${(n / 1e5).toFixed(2)} L`;
    return fmtINR(n, 0);
};

/** Normalize candle data to base 100 for overlay comparison */
const normalizeCandles = (candles) => {
    if (!candles || candles.length === 0) return [];
    const base = candles[0].close;
    if (!base || base === 0) return [];
    return candles.map(c => ({
        date: c.date,
        value: ((c.close / base) * 100).toFixed(2) * 1,
    }));
};

/** Pick the "best" value from an array of { symbol, value } entries */
const pickBest = (entries, mode = 'lowest') => {
    const valid = entries.filter(e => e.value != null && !isNaN(e.value));
    if (valid.length === 0) return null;
    return mode === 'lowest'
        ? valid.reduce((a, b) => (a.value <= b.value ? a : b)).symbol
        : valid.reduce((a, b) => (a.value >= b.value ? a : b)).symbol;
};

/** Color class for change percentage */
const changeColor = (v) => {
    if (v == null) return 'text-text-muted';
    return Number(v) >= 0 ? 'text-accent-green' : 'text-accent-red';
};

/** Premium/discount severity color */
const premDiscColor = (v) => {
    if (v == null) return 'text-text-muted';
    const abs = Math.abs(Number(v));
    if (abs < 0.5) return 'text-accent-green';
    if (abs < 1.5) return 'text-accent-yellow';
    return 'text-accent-red';
};

// ─── ETF Search Input ─────────────────────────────────────────────────────────
function EtfSearchInput({ onAdd, existingSymbols, slotIndex }) {
    const [query, setQuery] = useState('');
    const [results, setResults] = useState([]);
    const [loading, setLoading] = useState(false);
    const [open, setOpen] = useState(false);
    const timeout = useRef(null);
    const wrapRef = useRef(null);

    useEffect(() => {
        const handler = (e) => {
            if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
        };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, []);

    const handleChange = (e) => {
        const val = e.target.value;
        setQuery(val);
        setOpen(true);
        clearTimeout(timeout.current);
        if (val.length >= 2) {
            setLoading(true);
            timeout.current = setTimeout(async () => {
                const res = await searchStocks(val, 'ETF');
                setResults(res.filter(r => !existingSymbols.includes(r.symbol?.toUpperCase())));
                setLoading(false);
            }, 250);
        } else {
            setResults([]);
            setLoading(false);
        }
    };

    const handleSelect = (sym) => {
        onAdd(sym.toUpperCase());
        setQuery('');
        setResults([]);
        setOpen(false);
    };

    return (
        <div ref={wrapRef} className="relative">
            <div className="flex items-center bg-bg-card border border-border rounded-xl px-3 py-2.5 focus-within:border-accent-purple transition-all">
                {loading
                    ? <Loader2 className="w-4 h-4 text-accent-purple mr-2 animate-spin flex-shrink-0" />
                    : <Search className="w-4 h-4 text-text-muted mr-2 flex-shrink-0" />
                }
                <input
                    className="flex-1 bg-transparent outline-none text-text-highlight placeholder-text-muted text-sm"
                    placeholder={`Add ETF ${slotIndex + 1}… e.g. NIFTYBEES`}
                    value={query}
                    onChange={handleChange}
                    onFocus={() => query.length >= 2 && setOpen(true)}
                    autoComplete="off"
                />
            </div>
            {open && results.length > 0 && (
                <div className="absolute top-full left-0 right-0 mt-1 bg-bg-card/95 backdrop-blur-xl border border-border rounded-xl overflow-y-auto max-h-48 z-50 shadow-2xl">
                    {results.map(r => (
                        <button
                            key={r.symbol}
                            type="button"
                            onClick={() => handleSelect(r.symbol)}
                            className="w-full px-4 py-2.5 text-left text-text-primary hover:bg-bg-card-hover transition-colors flex items-center gap-2"
                        >
                            <span className="text-xs font-bold text-accent-green bg-accent-green/10 px-1.5 py-0.5 rounded">ETF</span>
                            <span className="font-semibold text-sm">{r.symbol}</span>
                            {r.name && <span className="text-xs text-text-muted truncate">{r.name}</span>}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}

// ─── Section Header ───────────────────────────────────────────────────────────
function SectionHeader({ icon: Icon, title, color = 'text-accent-purple', subtitle }) {
    return (
        <div className="flex items-center gap-2 mb-4">
            <Icon className={`w-5 h-5 ${color}`} />
            <h2 className="text-lg font-bold text-text-highlight">{title}</h2>
            {subtitle && <span className="text-xs text-text-muted ml-1">· {subtitle}</span>}
        </div>
    );
}

// ─── Comparison Table ─────────────────────────────────────────────────────────
function ComparisonTable({ rows, etfs, bestMode }) {
    return (
        <div className="overflow-x-auto">
            <table className="w-full text-sm">
                <thead>
                    <tr className="border-b border-border">
                        <th className="text-left py-2 px-3 text-text-muted font-medium w-40">Metric</th>
                        {etfs.map((etf, i) => (
                            <th key={etf.symbol} className="text-right py-2 px-3 font-semibold" style={{ color: ETF_COLORS[i] }}>
                                {etf.symbol}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {rows.map(({ label, key, format, best }) => {
                        const entries = etfs.map(e => ({ symbol: e.symbol, value: e[key] }));
                        const winner = best ? pickBest(entries, best) : null;
                        return (
                            <tr key={key} className="border-b border-border/50 hover:bg-bg-card-hover/30 transition-colors">
                                <td className="py-2.5 px-3 text-text-secondary">{label}</td>
                                {etfs.map((etf, i) => {
                                    const val = etf[key];
                                    const isWinner = winner && etf.symbol === winner;
                                    return (
                                        <td key={etf.symbol} className={`py-2.5 px-3 text-right font-medium ${isWinner ? 'text-accent-green' : 'text-text-primary'}`}>
                                            {format ? format(val) : (val ?? '—')}
                                            {isWinner && <span className="ml-1 text-xs">✓</span>}
                                        </td>
                                    );
                                })}
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
}

// ─── Overview Card for a single ETF ───────────────────────────────────────────
function OverviewCard({ etf, color, onRemove }) {
    const price = etf.ltp;
    const changePct = etf.changePct;
    const positive = (changePct ?? 0) >= 0;
    const w52High = etf.week52High;
    const w52Low = etf.week52Low;
    const rangePct = (w52High && w52Low && price && w52High !== w52Low)
        ? ((price - w52Low) / (w52High - w52Low) * 100).toFixed(0)
        : null;

    return (
        <motion.div {...FADE_UP} className="glass-card p-4 relative group" style={{ borderColor: `${color}33` }}>
            <button
                onClick={() => onRemove(etf.symbol)}
                className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded-lg hover:bg-bg-card-hover"
                title="Remove"
            >
                <X className="w-3.5 h-3.5 text-text-muted" />
            </button>
            <div className="flex items-center gap-2 mb-2">
                <span className="text-xs font-bold px-2 py-0.5 rounded-full text-accent-green bg-accent-green/10">ETF</span>
                <Link to={`/stock/${etf.symbol}`} className="text-sm font-bold hover:underline" style={{ color }}>
                    {etf.symbol}
                </Link>
            </div>
            {etf.name && <p className="text-xs text-text-muted mb-2 truncate">{etf.name}</p>}
            <p className="text-2xl font-black text-text-highlight">{fmtINR(price)}</p>
            {changePct != null && (
                <p className={`text-sm font-semibold mt-1 ${positive ? 'text-accent-green' : 'text-accent-red'}`}>
                    {positive ? '▲' : '▼'} {fmtPct(changePct)}
                </p>
            )}
            {/* 52W Range Bar */}
            {rangePct != null && (
                <div className="mt-3">
                    <div className="flex justify-between text-xs text-text-muted mb-1">
                        <span>{fmtINR(w52Low, 0)}</span>
                        <span className="text-text-secondary text-[10px]">52W Range</span>
                        <span>{fmtINR(w52High, 0)}</span>
                    </div>
                    <div className="h-1.5 bg-bg-card-hover rounded-full overflow-hidden">
                        <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{ width: `${Math.min(100, Math.max(0, rangePct))}%`, backgroundColor: color }}
                        />
                    </div>
                </div>
            )}
        </motion.div>
    );
}

// ─── Performance Chart (normalized overlay) ───────────────────────────────────
function PerformanceChart({ etfs }) {
    const chartData = useMemo(() => {
        const allSeries = etfs.map(e => ({
            symbol: e.symbol,
            data: normalizeCandles(e.candles || []),
        })).filter(s => s.data.length > 0);

        if (allSeries.length === 0) return [];

        // Merge all series by date
        const dateMap = new Map();
        allSeries.forEach(({ symbol, data }) => {
            data.forEach(({ date, value }) => {
                if (!dateMap.has(date)) dateMap.set(date, { date });
                dateMap.get(date)[symbol] = value;
            });
        });

        return Array.from(dateMap.values()).sort((a, b) => a.date.localeCompare(b.date));
    }, [etfs]);

    if (chartData.length === 0) {
        return <p className="text-center text-text-muted text-sm py-8">No candle data available for chart overlay</p>;
    }

    const symbols = etfs.filter(e => e.candles?.length > 0).map(e => e.symbol);

    return (
        <ResponsiveContainer width="100%" height={320}>
            <LineChart data={chartData} margin={{ top: 5, right: 20, bottom: 5, left: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                <XAxis
                    dataKey="date"
                    tick={{ fill: '#6b7280', fontSize: 11 }}
                    tickFormatter={(d) => d.slice(5)} // MM-DD
                    interval="preserveStartEnd"
                />
                <YAxis
                    tick={{ fill: '#6b7280', fontSize: 11 }}
                    domain={['auto', 'auto']}
                    tickFormatter={(v) => `${v}`}
                />
                <RechartsTooltip
                    contentStyle={{
                        backgroundColor: 'rgba(26,26,46,0.95)',
                        border: '1px solid rgba(255,255,255,0.1)',
                        borderRadius: '12px',
                        fontSize: '12px',
                    }}
                    labelStyle={{ color: '#9ca3af' }}
                    formatter={(val, name) => [`${val}`, name]}
                />
                <Legend wrapperStyle={{ fontSize: '12px', color: '#e8e8f0' }} />
                {symbols.map((sym, i) => (
                    <Line
                        key={sym}
                        type="monotone"
                        dataKey={sym}
                        stroke={ETF_COLORS[etfs.findIndex(e => e.symbol === sym)] || ETF_COLORS[i]}
                        strokeWidth={2}
                        dot={false}
                        connectNulls
                    />
                ))}
            </LineChart>
        </ResponsiveContainer>
    );
}

// ─── Verdict Card ─────────────────────────────────────────────────────────────
function VerdictCard({ etfs }) {
    const categories = [
        { label: 'Lowest Cost', key: 'expenseRatio', mode: 'lowest', icon: DollarSign },
        { label: 'Largest Fund', key: 'aum', mode: 'highest', icon: Layers },
        { label: 'Best Tracking', key: 'trackingError', mode: 'lowest', icon: Activity },
        { label: 'Best 1Y Return', key: 'return1Y', mode: 'highest', icon: TrendingUp },
        { label: 'Highest Volume', key: 'volume', mode: 'highest', icon: BarChart3 },
    ];

    const verdicts = categories.map(({ label, key, mode, icon }) => {
        const entries = etfs.map(e => ({ symbol: e.symbol, value: e[key] }));
        const winner = pickBest(entries, mode);
        return { label, winner, icon };
    }).filter(v => v.winner);

    if (verdicts.length === 0) return null;

    return (
        <motion.div {...FADE_UP} className="glass-card p-5">
            <SectionHeader icon={Award} title="Verdict" color="text-accent-yellow" subtitle="Auto-generated winners" />
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
                {verdicts.map(({ label, winner, icon: Icon }) => {
                    const idx = etfs.findIndex(e => e.symbol === winner);
                    const color = ETF_COLORS[idx] || ETF_COLORS[0];
                    return (
                        <div key={label} className="bg-bg-card-hover rounded-xl p-3 text-center">
                            <Icon className="w-4 h-4 mx-auto mb-1" style={{ color }} />
                            <p className="text-xs text-text-muted mb-1">{label}</p>
                            <p className="text-sm font-bold" style={{ color }}>{winner}</p>
                        </div>
                    );
                })}
            </div>
        </motion.div>
    );
}

// ─── Data Fetching Hook ───────────────────────────────────────────────────────
function useETFData(symbols) {
    const [data, setData] = useState({});   // { SYMBOL: { ...merged data } }
    const [loading, setLoading] = useState({});
    const abortRef = useRef(null);

    // Cancel in-flight fetches on unmount
    useEffect(() => {
        return () => { if (abortRef.current) abortRef.current.abort(); };
    }, []);

    const fetchETF = useCallback(async (symbol) => {
        const sym = symbol.toUpperCase();
        setLoading(prev => ({ ...prev, [sym]: true }));

        // Create new controller per fetch (previous one stays alive for other symbols)
        const controller = new AbortController();
        abortRef.current = controller;

        try {
            const [etfInfo, inavData, quoteData, techData] = await Promise.all([
                getNseEtfInfo(sym),
                getNseInav(sym),
                getNseQuote(sym),
                getYahooTechnicals(sym, 'NSE'),
            ]);

            // Bail out if component unmounted / navigation happened
            if (controller.signal.aborted) return;

            const quote = quoteData || {};
            const priceInfo = quote.priceInfo || quote;
            const etf = etfInfo || {};
            const indicators = techData?.indicators || {};
            const candles = techData?.candleData || [];

            const ltp = parseFloat(priceInfo.lastPrice ?? priceInfo.ltp ?? priceInfo.closePrice) || null;
            const prevClose = parseFloat(priceInfo.previousClose ?? priceInfo.closePrice) || ltp;
            const change = ltp != null && prevClose ? ltp - prevClose : null;
            const changePct = change != null && prevClose ? (change / prevClose * 100) : null;

            const merged = {
                symbol: sym,
                name: etf.companyName || etf.symbol || quote.info?.companyName || sym,
                ltp,
                change,
                changePct,
                prevClose,

                // Cost & Structure
                expenseRatio: etf.expenseRatio != null ? parseFloat(etf.expenseRatio) : null,
                aum: etf.aum != null ? parseFloat(etf.aum) : null,
                trackingError: etf.trackingError != null ? parseFloat(etf.trackingError) : null,
                underlyingAsset: etf.underlyingAsset || null,

                // Valuation
                nav: etf.nav != null ? parseFloat(etf.nav) : null,
                iNav: inavData || (etf.iNav != null ? parseFloat(etf.iNav) : null),
                premiumDiscount: null, // computed below

                // Performance
                return1M: etf.return1M != null ? parseFloat(etf.return1M) : null,
                return1Y: etf.return1Y != null ? parseFloat(etf.return1Y) : null,

                // 52W Range
                week52High: etf.week52High != null ? parseFloat(etf.week52High)
                    : (priceInfo.weekHighLow?.max != null ? parseFloat(priceInfo.weekHighLow.max) : null),
                week52Low: etf.week52Low != null ? parseFloat(etf.week52Low)
                    : (priceInfo.weekHighLow?.min != null ? parseFloat(priceInfo.weekHighLow.min) : null),

                // Trading Metrics
                volume: parseFloat(priceInfo.totalTradedVolume ?? priceInfo.volume ?? etf.volume) || null,
                tradeValue: etf.tradeValue != null ? parseFloat(etf.tradeValue) : null,
                vwap: priceInfo.vwap != null ? parseFloat(priceInfo.vwap) : null,
                deliveryPct: priceInfo.deliveryToTradedQuantity != null
                    ? parseFloat(priceInfo.deliveryToTradedQuantity) : null,

                // Technicals (from candle computation)
                rsi14: indicators.rsi14 ?? null,
                sma20: indicators.sma20 ?? null,
                sma50: indicators.sma50 ?? null,
                bollingerUpper: indicators.bollingerUpper ?? null,
                bollingerLower: indicators.bollingerLower ?? null,
                superTrend: indicators.superTrend ?? null,
                superTrendDirection: indicators.superTrendDirection ?? null,

                // Candle data for chart
                candles,
            };

            // Compute premium/discount
            const iNavVal = typeof merged.iNav === 'number' ? merged.iNav : parseFloat(merged.iNav);
            if (iNavVal && merged.ltp) {
                merged.premiumDiscount = ((merged.ltp - iNavVal) / iNavVal * 100);
            }

            setData(prev => ({ ...prev, [sym]: merged }));
        } catch (err) {
            console.warn(`[ETFCompare] Failed to load ${sym}:`, err);
            setData(prev => ({ ...prev, [sym]: { symbol: sym, name: sym, error: err.message } }));
        } finally {
            setLoading(prev => ({ ...prev, [sym]: false }));
        }
    }, []);

    const removeETF = useCallback((symbol) => {
        const sym = symbol.toUpperCase();
        setData(prev => {
            const next = { ...prev };
            delete next[sym];
            return next;
        });
        setLoading(prev => {
            const next = { ...prev };
            delete next[sym];
            return next;
        });
    }, []);

    return { data, loading, fetchETF, removeETF };
}

// ─── Popular ETFs for Quick Add ───────────────────────────────────────────────
const POPULAR_ETFS = [
    { symbol: 'NIFTYBEES', name: 'Nifty 50' },
    { symbol: 'BANKBEES', name: 'Bank Nifty' },
    { symbol: 'GOLDBEES', name: 'Gold' },
    { symbol: 'SILVERBEES', name: 'Silver' },
    { symbol: 'LIQUIDBEES', name: 'Liquid' },
    { symbol: 'JUNIORBEES', name: 'Nifty Next 50' },
    { symbol: 'ITBEES', name: 'Nifty IT' },
    { symbol: 'CPSEETF', name: 'CPSE' },
];

// ─── Main Page Component ──────────────────────────────────────────────────────
export default function ETFCompare() {
    const [symbols, setSymbols] = useState([]);
    const { data, loading, fetchETF, removeETF } = useETFData(symbols);

    const addETF = useCallback((sym) => {
        const upper = sym.toUpperCase();
        if (symbols.includes(upper) || symbols.length >= MAX_ETFS) return;
        setSymbols(prev => [...prev, upper]);
        fetchETF(upper);
    }, [symbols, fetchETF]);

    const handleRemove = useCallback((sym) => {
        setSymbols(prev => prev.filter(s => s !== sym));
        removeETF(sym);
    }, [removeETF]);

    const etfs = symbols.map(s => data[s]).filter(Boolean).filter(e => !e.error);
    const anyLoading = symbols.some(s => loading[s]);
    const hasETFs = etfs.length > 0;

    return (
        <div className="min-h-screen bg-bg-primary text-text-primary">
            {/* Header */}
            <div className="sticky top-0 z-50 bg-bg-primary/80 backdrop-blur-xl border-b border-border">
                <div className="max-w-6xl mx-auto px-4 flex items-center gap-4 h-14">
                    <Link to="/" className="flex items-center gap-2 text-text-secondary hover:text-text-primary transition-colors">
                        <ArrowLeft className="w-4 h-4" />
                        <span className="text-sm font-medium">Home</span>
                    </Link>
                    <span className="text-lg font-black text-text-highlight tracking-tight">
                        ETF Compare<span className="text-accent-green">.</span>
                    </span>
                    <span className="text-xs text-text-muted ml-auto">{symbols.length}/{MAX_ETFS} ETFs</span>
                </div>
            </div>

            <div className="max-w-6xl mx-auto px-4 py-8 space-y-8">
                {/* Hero */}
                <motion.div {...FADE_UP} className="text-center mb-4">
                    <h1 className="text-3xl md:text-4xl font-black text-text-highlight mb-2">
                        Compare ETFs <span className="text-accent-green">Head-to-Head</span>
                    </h1>
                    <p className="text-text-muted">Add up to {MAX_ETFS} Indian ETFs to compare costs, performance, and technicals side-by-side.</p>
                </motion.div>

                {/* Search Slots */}
                <motion.div {...FADE_UP} transition={{ delay: 0.05 }} className="glass-card p-5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        {symbols.map((sym, i) => (
                            <div key={sym} className="flex items-center gap-2 bg-bg-card-hover rounded-xl px-3 py-2.5">
                                <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: ETF_COLORS[i] }} />
                                <span className="text-sm font-bold text-text-highlight flex-1">{sym}</span>
                                {loading[sym] && <Loader2 className="w-3.5 h-3.5 animate-spin text-text-muted" />}
                                <button onClick={() => handleRemove(sym)} className="p-0.5 hover:bg-bg-card rounded transition-colors">
                                    <X className="w-3.5 h-3.5 text-text-muted" />
                                </button>
                            </div>
                        ))}
                        {symbols.length < MAX_ETFS && (
                            <EtfSearchInput
                                onAdd={addETF}
                                existingSymbols={symbols}
                                slotIndex={symbols.length}
                            />
                        )}
                    </div>

                    {/* Quick-add popular ETFs */}
                    {symbols.length < MAX_ETFS && (
                        <div className="mt-3 flex items-center gap-2 flex-wrap">
                            <span className="text-xs text-text-muted">Popular:</span>
                            {POPULAR_ETFS
                                .filter(p => !symbols.includes(p.symbol))
                                .slice(0, 6)
                                .map(p => (
                                    <button
                                        key={p.symbol}
                                        onClick={() => addETF(p.symbol)}
                                        className="text-xs px-2.5 py-1 rounded-full bg-bg-card border border-border text-text-secondary hover:text-accent-green hover:border-accent-green/40 transition-colors"
                                    >
                                        + {p.symbol}
                                    </button>
                                ))
                            }
                        </div>
                    )}
                </motion.div>

                {/* Empty State */}
                {!hasETFs && !anyLoading && (
                    <motion.div {...FADE_UP} className="text-center py-16">
                        <BarChart3 className="w-12 h-12 text-text-muted mx-auto mb-4 opacity-30" />
                        <p className="text-text-muted text-lg mb-2">No ETFs added yet</p>
                        <p className="text-text-muted text-sm">Search for ETFs above or click a popular ETF to get started.</p>
                    </motion.div>
                )}

                {/* Loading State */}
                {anyLoading && !hasETFs && (
                    <div className="flex items-center justify-center py-16">
                        <Loader2 className="w-8 h-8 animate-spin text-accent-purple" />
                    </div>
                )}

                {/* ── Comparison Sections ─────────────────────────────────────── */}
                {hasETFs && (
                    <>
                        {/* 1. Overview Cards */}
                        <motion.div {...FADE_UP} transition={{ delay: 0.1 }}>
                            <SectionHeader icon={BarChart3} title="Overview" color="text-accent-purple" />
                            <div className={`grid gap-4 ${etfs.length === 1 ? 'grid-cols-1 max-w-sm' : etfs.length === 2 ? 'grid-cols-2' : etfs.length === 3 ? 'grid-cols-3' : 'grid-cols-2 lg:grid-cols-4'}`}>
                                {etfs.map((etf, i) => (
                                    <OverviewCard key={etf.symbol} etf={etf} color={ETF_COLORS[i]} onRemove={handleRemove} />
                                ))}
                            </div>
                        </motion.div>

                        {/* 2. Cost & Structure */}
                        <motion.div {...FADE_UP} transition={{ delay: 0.15 }} className="glass-card p-5">
                            <SectionHeader icon={DollarSign} title="Cost & Structure" color="text-accent-yellow" subtitle="Lower cost = more returns" />
                            <ComparisonTable
                                etfs={etfs}
                                rows={[
                                    { label: 'Expense Ratio', key: 'expenseRatio', format: (v) => v != null ? `${v}%` : '—', best: 'lowest' },
                                    { label: 'AUM', key: 'aum', format: fmtAUM, best: 'highest' },
                                    { label: 'Tracking Error', key: 'trackingError', format: (v) => v != null ? `${v}%` : '—', best: 'lowest' },
                                    { label: 'Underlying Asset', key: 'underlyingAsset', format: (v) => v || '—' },
                                ]}
                            />
                        </motion.div>

                        {/* 3. Valuation */}
                        <motion.div {...FADE_UP} transition={{ delay: 0.2 }} className="glass-card p-5">
                            <SectionHeader icon={Shield} title="Valuation" color="text-accent-cyan" subtitle="NAV & iNAV analysis" />
                            <ComparisonTable
                                etfs={etfs}
                                rows={[
                                    { label: 'NAV', key: 'nav', format: fmtINR },
                                    { label: 'iNAV (Live)', key: 'iNav', format: (v) => typeof v === 'number' ? fmtINR(v) : '—' },
                                    { label: 'Premium/Discount', key: 'premiumDiscount', format: (v) => v != null ? fmtPct(v) : '—' },
                                    { label: 'Prev Close', key: 'prevClose', format: fmtINR },
                                ]}
                            />
                            {etfs.some(e => e.premiumDiscount != null && Math.abs(e.premiumDiscount) > 1) && (
                                <div className="mt-3 flex items-start gap-2 text-xs text-accent-yellow bg-accent-yellow/5 border border-accent-yellow/20 rounded-lg p-3">
                                    <Info className="w-4 h-4 flex-shrink-0 mt-0.5" />
                                    <span>One or more ETFs are trading at a significant premium/discount to iNAV (&gt;1%). This may indicate liquidity issues or arbitrage opportunities.</span>
                                </div>
                            )}
                        </motion.div>

                        {/* 4. Performance */}
                        <motion.div {...FADE_UP} transition={{ delay: 0.25 }} className="glass-card p-5">
                            <SectionHeader icon={TrendingUp} title="Performance" color="text-accent-green" subtitle="Normalized to 100 base" />
                            <ComparisonTable
                                etfs={etfs}
                                rows={[
                                    { label: '1M Return', key: 'return1M', format: fmtPct, best: 'highest' },
                                    { label: '1Y Return', key: 'return1Y', format: fmtPct, best: 'highest' },
                                ]}
                            />
                            <div className="mt-4">
                                <PerformanceChart etfs={etfs} />
                            </div>
                        </motion.div>

                        {/* 5. Trading Metrics */}
                        <motion.div {...FADE_UP} transition={{ delay: 0.3 }} className="glass-card p-5">
                            <SectionHeader icon={Activity} title="Trading Metrics" color="text-accent-orange" subtitle="Liquidity & activity" />
                            <ComparisonTable
                                etfs={etfs}
                                rows={[
                                    { label: 'Volume', key: 'volume', format: (v) => v != null ? Number(v).toLocaleString('en-IN') : '—', best: 'highest' },
                                    { label: 'Trade Value', key: 'tradeValue', format: fmtAUM, best: 'highest' },
                                    { label: 'VWAP', key: 'vwap', format: fmtINR },
                                    { label: 'Delivery %', key: 'deliveryPct', format: (v) => v != null ? `${Number(v).toFixed(1)}%` : '—', best: 'highest' },
                                ]}
                            />
                        </motion.div>

                        {/* 6. Technicals */}
                        <motion.div {...FADE_UP} transition={{ delay: 0.35 }} className="glass-card p-5">
                            <SectionHeader icon={BarChart3} title="Technicals" color="text-accent-blue" subtitle="Computed from candle data" />
                            <ComparisonTable
                                etfs={etfs}
                                rows={[
                                    { label: 'RSI (14)', key: 'rsi14', format: (v) => v != null ? Number(v).toFixed(1) : '—' },
                                    { label: 'SMA 20', key: 'sma20', format: fmtINR },
                                    { label: 'SMA 50', key: 'sma50', format: fmtINR },
                                    { label: 'Bollinger Upper', key: 'bollingerUpper', format: fmtINR },
                                    { label: 'Bollinger Lower', key: 'bollingerLower', format: fmtINR },
                                    { label: 'SuperTrend', key: 'superTrend', format: fmtINR },
                                    {
                                        label: 'ST Direction', key: 'superTrendDirection',
                                        format: (v) => v === 'up' ? '🟢 Bullish' : v === 'down' ? '🔴 Bearish' : '—'
                                    },
                                ]}
                            />
                        </motion.div>

                        {/* 7. Verdict */}
                        {etfs.length >= 2 && <VerdictCard etfs={etfs} />}
                    </>
                )}
            </div>
            <PageFooter />
        </div>
    );
}
