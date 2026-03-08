import { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, Briefcase, TrendingUp, Loader2, AlertCircle, PieChart, ChevronUp, ChevronDown, Plus, Trash2, X } from 'lucide-react';
import { getLtp, searchStocks } from '../services/growwService';
import { useAuth } from '../context/AuthContext';
import PageFooter from '../components/ui/PageFooter';

// Normalize a single holding: if invested_value is NaN/missing, derive from quantity × average_price
function normalizeHolding(h) {
    const invested = h.invested_value ?? h.investedValue;
    const qty = Number(h.quantity);
    const avgPrice = Number(h.average_price ?? h.averagePrice ?? h.avg_cost ?? h.avgCost);
    const validInvested = typeof invested === 'number' && Number.isFinite(invested);
    const derivedInvested = (Number.isFinite(qty) && Number.isFinite(avgPrice) && qty > 0 && avgPrice > 0)
        ? qty * avgPrice
        : null;
    return {
        ...h,
        invested_value: validInvested ? invested : derivedInvested ?? invested,
    };
}

const MANUAL_HOLDINGS_KEY = 'simplify-portfolio-manual-holdings';

function loadManualHoldings() {
    try {
        const raw = localStorage.getItem(MANUAL_HOLDINGS_KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        const list = Array.isArray(parsed) ? parsed : [];
        return list.map((u, i) => ({ ...u, id: u.id ?? `m-${i}` }));
    } catch { return []; }
}

function HoldingRow({ holding, index, onRemove, showInvested: showInvestedProp = true }) {
    const pnl = holding._computedPnl ?? holding.unrealised_pnl ?? holding.pnl ?? 0;
    const pct = holding._computedPnlPct ?? holding.pnl_percentage ?? holding.pnlPercentage ?? 0;
    const pnlPositive = pnl >= 0;
    const investedDisplay = showInvestedProp && typeof holding.invested_value === 'number' && Number.isFinite(holding.invested_value);
    const dayChange = holding._dayChange ?? 0;
    const dayChangePct = holding._dayChangePct ?? 0;
    const dayPositive = dayChange >= 0;

    return (
        <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.03 }}
            className="grid grid-cols-[1fr_1fr_1fr_1fr] gap-4 items-center py-3.5 border-b border-border/50 last:border-0 hover:bg-bg-card-hover/30 px-2 rounded transition-colors"
        >
            <div className="min-w-0 flex items-center gap-2">
                <div className="min-w-0 flex-1">
                    <p className="font-semibold text-text-primary truncate">{holding.title || holding.company_name || holding.trading_symbol || holding.symbol}</p>
                    <p className="text-xs text-text-muted">
                        {holding.quantity ?? '—'} shares
                        {(() => {
                            const avg = holding.average_price ?? holding.averagePrice ?? holding.avg_cost ?? holding.avgCost;
                            const derived = holding.invested_value != null && holding.quantity > 0 && Number.isFinite(holding.invested_value) && Number.isFinite(holding.quantity)
                                ? holding.invested_value / holding.quantity : null;
                            const val = (avg != null && Number.isFinite(Number(avg))) ? Number(avg) : derived;
                            return val != null && Number.isFinite(val) ? ` • Avg. ₹${val.toFixed(2)}` : '';
                        })()}
                    </p>
                </div>
                {holding._userAdded && onRemove && (
                    <button type="button" onClick={() => onRemove(holding)} className="p-1.5 rounded-lg hover:bg-accent-red/20 text-text-muted hover:text-accent-red transition-colors flex-shrink-0" title="Remove">
                        <Trash2 className="w-4 h-4" />
                    </button>
                )}
            </div>
            <div className="text-right">
                <p className="font-medium text-text-primary">
                    {holding._ltp != null ? `₹${Number(holding._ltp).toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '—'}
                </p>
                <p className={`text-xs font-medium ${dayPositive ? 'text-accent-green' : 'text-accent-red'}`}>
                    {Number.isFinite(dayChange) && Number.isFinite(dayChangePct)
                        ? `${dayChange >= 0 ? '+' : ''}₹${Math.abs(dayChange).toFixed(2)} (${dayChangePct >= 0 ? '+' : ''}${Number(dayChangePct).toFixed(2)}%)`
                        : '—'}
                </p>
            </div>
            <div className="text-right">
                <p className={`font-bold ${pnlPositive ? 'text-accent-green' : 'text-accent-red'}`}>
                    {Number.isFinite(pnl) ? `${pnl >= 0 ? '+' : ''}₹${Math.abs(pnl).toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '—'}
                </p>
                <p className={`text-xs font-medium ${pnlPositive ? 'text-accent-green' : 'text-accent-red'}`}>
                    {Number.isFinite(pct) ? `${pct >= 0 ? '+' : ''}${Number(pct).toFixed(2)}%` : '—'}
                </p>
            </div>
            <div className="text-right">
                <p className="font-medium text-text-primary">
                    {holding._currentValue != null && Number.isFinite(holding._currentValue)
                        ? `₹${Number(holding._currentValue).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`
                        : '—'}
                </p>
                <p className="text-xs text-text-muted">
                    {investedDisplay ? `₹${Number(holding.invested_value).toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '—'}
                </p>
            </div>
        </motion.div>
    );
}

function SummaryCard({ label, value, color = 'text-text-highlight', sub }) {
    return (
        <div className="glass-card p-4 text-center">
            <p className="text-xs text-text-muted mb-1">{label}</p>
            <p className={`text-xl font-bold ${color}`}>{value}</p>
            {sub && <p className="text-xs text-text-muted mt-1">{sub}</p>}
        </div>
    );
}

function AddHoldingModal({ onClose, onAdd }) {
    const [symbol, setSymbol] = useState('');
    const [quantity, setQuantity] = useState('');
    const [average_price, setAverage_price] = useState('');
    const [title, setTitle] = useState('');
    const [suggestions, setSuggestions] = useState([]);
    const [searchLoading, setSearchLoading] = useState(false);
    const [showSuggestions, setShowSuggestions] = useState(false);
    const searchTimeout = useRef(null);
    const symbolWrapRef = useRef(null);

    const handleSymbolChange = (e) => {
        const val = e.target.value;
        setSymbol(val);
        setShowSuggestions(true);
        clearTimeout(searchTimeout.current);
        if (val.trim().length >= 2) {
            setSearchLoading(true);
            searchTimeout.current = setTimeout(async () => {
                const results = await searchStocks(val.trim(), 'all');
                setSuggestions(results);
                setSearchLoading(false);
            }, 200);
        } else {
            setSuggestions([]);
            setSearchLoading(false);
        }
    };

    const handleSelectSuggestion = (s) => {
        setSymbol(s.symbol || s.trading_symbol || '');
        if (s.name || s.company_name || s.title) setTitle(s.name || s.company_name || s.title || '');
        setShowSuggestions(false);
    };

    useEffect(() => {
        const close = (e) => {
            if (symbolWrapRef.current && !symbolWrapRef.current.contains(e.target)) setShowSuggestions(false);
        };
        document.addEventListener('mousedown', close);
        return () => document.removeEventListener('mousedown', close);
    }, []);

    const handleSubmit = (e) => {
        e.preventDefault();
        const sym = (symbol || '').trim().toUpperCase();
        const qty = Number(quantity);
        const avg = Number(average_price);
        if (!sym || !Number.isFinite(qty) || qty <= 0 || !Number.isFinite(avg) || avg <= 0) return;
        onAdd({ symbol: sym, quantity: qty, average_price: avg, title: title.trim() || undefined });
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm" onClick={onClose}>
            <div className="glass-card p-6 w-full max-w-md shadow-2xl" onClick={e => e.stopPropagation()}>
                <div className="flex items-center justify-between mb-4">
                    <h2 className="text-lg font-bold text-text-primary">Add holding</h2>
                    <button type="button" onClick={onClose} className="p-2 rounded-lg hover:bg-bg-card transition-colors text-text-muted">
                        <X className="w-5 h-5" />
                    </button>
                </div>
                <form onSubmit={handleSubmit} className="space-y-4">
                    <div ref={symbolWrapRef} className="relative">
                        <label className="block text-xs font-medium text-text-muted mb-1">Symbol (e.g. ITC, GOLDBEES)</label>
                        <div className="relative">
                            <input
                                type="text"
                                value={symbol}
                                onChange={handleSymbolChange}
                                onFocus={() => symbol.trim().length >= 2 && setShowSuggestions(true)}
                                placeholder="Type to search stocks / ETFs..."
                                className="w-full px-3 py-2 pr-10 rounded-lg bg-bg-card border border-border text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-accent-purple"
                                required
                                autoComplete="off"
                            />
                            {searchLoading && <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 animate-spin text-accent-purple" />}
                        </div>
                        {showSuggestions && symbol.trim().length > 0 && (
                            <div className="absolute top-full left-0 right-0 mt-1 bg-bg-card border border-border rounded-lg overflow-y-auto max-h-48 z-50 shadow-xl">
                                {suggestions.length > 0 ? (
                                    suggestions.map((s) => (
                                        <button
                                            key={s.symbol || s.trading_symbol}
                                            type="button"
                                            onClick={() => handleSelectSuggestion(s)}
                                            className="w-full px-3 py-2.5 text-left hover:bg-bg-card-hover transition-colors flex items-center justify-between gap-2"
                                        >
                                            <span className="font-semibold text-text-primary">{s.symbol || s.trading_symbol}</span>
                                            <span className="text-xs text-text-muted truncate flex-1">{s.name || s.company_name || s.title || ''}</span>
                                            {s.type && <span className="text-[10px] px-1.5 py-0.5 rounded bg-accent-purple/20 text-accent-purple flex-shrink-0">{s.type}</span>}
                                        </button>
                                    ))
                                ) : !searchLoading && symbol.trim().length >= 2 ? (
                                    <p className="px-3 py-3 text-sm text-text-muted">No results for &quot;{symbol}&quot;</p>
                                ) : null}
                            </div>
                        )}
                    </div>
                    <div>
                        <label className="block text-xs font-medium text-text-muted mb-1">Quantity</label>
                        <input type="number" min="1" step="1" value={quantity} onChange={e => setQuantity(e.target.value)} placeholder="10" className="w-full px-3 py-2 rounded-lg bg-bg-card border border-border text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-accent-purple" required />
                    </div>
                    <div>
                        <label className="block text-xs font-medium text-text-muted mb-1">Average cost (₹)</label>
                        <input type="number" min="0" step="0.01" value={average_price} onChange={e => setAverage_price(e.target.value)} placeholder="250.50" className="w-full px-3 py-2 rounded-lg bg-bg-card border border-border text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-accent-purple" required />
                    </div>
                    <div>
                        <label className="block text-xs font-medium text-text-muted mb-1">Name (optional)</label>
                        <input type="text" value={title} onChange={e => setTitle(e.target.value)} placeholder="Company or ETF name" className="w-full px-3 py-2 rounded-lg bg-bg-card border border-border text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-accent-purple" />
                    </div>
                    <div className="flex gap-2 pt-2">
                        <button type="button" onClick={onClose} className="flex-1 px-4 py-2 rounded-lg border border-border text-text-secondary hover:bg-bg-card transition-colors">Cancel</button>
                        <button type="submit" className="flex-1 px-4 py-2 rounded-lg bg-accent-green text-white hover:bg-accent-green/90 transition-colors font-medium">Add</button>
                    </div>
                </form>
            </div>
        </div>
    );
}

function SortHeader({ label, sortKey, sortBy, sortDir, onSort }) {
    const isActive = sortBy === sortKey;
    return (
        <button
            type="button"
            onClick={() => onSort(sortKey)}
            className="text-right flex items-center justify-end gap-0.5 w-full hover:text-text-primary transition-colors"
        >
            {label}
            {isActive ? (
                sortDir === 'asc' ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />
            ) : (
                <span className="opacity-40"><ChevronUp className="w-3.5 h-3.5" /></span>
            )}
        </button>
    );
}

const OWNER_EMAIL = 'dhilipjagadeswaran1804@gmail.com';

export default function Portfolio() {
    const navigate = useNavigate();
    const { isAdmin, user } = useAuth();
    const showInvested = user?.email?.toLowerCase() === OWNER_EMAIL;
    const [holdings, setHoldings] = useState(null);
    const [positions, setPositions] = useState(null);
    const [margin, setMargin] = useState(null);
    const [ltpBySymbol, setLtpBySymbol] = useState({});
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [tab, setTab] = useState('holdings');
    const [sortBy, setSortBy] = useState(null);
    const [sortDir, setSortDir] = useState('asc');
    const [userHoldings, setUserHoldings] = useState(loadManualHoldings);
    const [showAddModal, setShowAddModal] = useState(false);

    const handleSort = (col) => {
        if (sortBy === col) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
        else { setSortBy(col); setSortDir('asc'); }
    };

    const saveUserHoldings = (next) => {
        setUserHoldings(next);
        try { localStorage.setItem(MANUAL_HOLDINGS_KEY, JSON.stringify(next)); } catch (_) { }
    };

    const handleAddHolding = (item) => {
        saveUserHoldings([...(userHoldings || []), { id: Date.now(), symbol: item.symbol, quantity: item.quantity, average_price: item.average_price, title: item.title || '' }]);
        setShowAddModal(false);
    };

    const handleRemoveUserHolding = (holding) => {
        if (!holding._userAdded) return;
        const id = holding._userHoldingId;
        saveUserHoldings((userHoldings || []).filter(u => u.id !== id));
    };

    useEffect(() => {
        if (!isAdmin) {
            // Non-admin: no Groww fetch, just show manual holdings
            setHoldings([]);
            setLoading(false);
            return;
        }
        setLoading(true);
        // Load portfolio first so holdings table can show quickly; positions & margin in parallel
        const portfolioPromise = fetch('/api/portfolio', { signal: AbortSignal.timeout(12000) }).then(r => r.json());
        const positionsPromise = fetch('/api/positions', { signal: AbortSignal.timeout(10000) }).then(r => r.json());
        const marginPromise = fetch('/api/margin', { signal: AbortSignal.timeout(10000) }).then(r => r.json());

        portfolioPromise.then(hRes => {
            if (hRes.success) {
                const raw = hRes.data?.result || hRes.data || {};
                const list = raw.holdings || raw.data || (Array.isArray(raw) ? raw : []);
                setHoldings(list.map(normalizeHolding));
            } else setHoldings([]);
        }).catch(e => { setError(e.message); setHoldings([]); }).finally(() => setLoading(false));

        positionsPromise.then(pRes => {
            if (pRes.success) {
                const raw = pRes.data?.result || pRes.data || {};
                setPositions(raw.positions || raw.data || (Array.isArray(raw) ? raw : []));
            }
        }).catch(() => { });

        marginPromise.then(mRes => {
            if (mRes.success) {
                const raw = mRes.data?.result || mRes.data || {};
                setMargin(raw);
            }
        }).catch(() => { });
    }, [isAdmin]);

    // Merge API holdings with user-added holdings
    const combinedHoldings = useMemo(() => {
        const apiList = (holdings || []).map(normalizeHolding);
        const userList = (userHoldings || []).map(u => ({
            trading_symbol: (u.symbol || '').toUpperCase(),
            symbol: (u.symbol || '').toUpperCase(),
            quantity: Number(u.quantity) || 0,
            average_price: Number(u.average_price ?? u.avg_cost) || 0,
            title: u.title || u.name || '',
            invested_value: (Number(u.quantity) || 0) * (Number(u.average_price ?? u.avg_cost) || 0),
            _userAdded: true,
            _userHoldingId: u.id,
        }));
        return [...apiList, ...userList];
    }, [holdings, userHoldings]);

    // Fetch LTP for combined holdings (re-run when user holdings change)
    useEffect(() => {
        if (!combinedHoldings?.length) return;
        const symbols = [...new Set(combinedHoldings.map(h => (h.trading_symbol || h.symbol || '').toUpperCase()).filter(Boolean))];
        if (symbols.length === 0) return;
        const mergeLtp = (acc, item) => {
            const sym = (item?.symbol || item?.trading_symbol || '').toUpperCase();
            const ltp = Number(item?.ltp);
            const change = item?.change ?? item?.day_change;
            const changePct = item?.changePct ?? item?.day_change_perc;
            if (sym && Number.isFinite(ltp) && ltp > 0 && (acc[sym] == null || !acc[sym]?.ltp)) {
                acc[sym] = { ltp, change: Number(change), changePct: Number(changePct) };
            }
            return acc;
        };
        Promise.all([
            getLtp(symbols, 'stocks').then(r => (r.data || []).reduce(mergeLtp, {})),
            getLtp(symbols, 'etf').then(r => (r.data || []).reduce(mergeLtp, {})),
        ]).then(([stocksMap, etfMap]) => {
            setLtpBySymbol(prev => ({ ...prev, ...stocksMap, ...etfMap }));
        }).catch(() => { });
    }, [combinedHoldings?.length, combinedHoldings?.map(h => h.trading_symbol || h.symbol).join(',')]);

    // Enrich holdings with current price, 1D change, and computed P&L when LTP is available
    const enrichedHoldings = useMemo(() => {
        if (!combinedHoldings?.length) return [];
        return combinedHoldings.map(h => {
            const sym = (h.trading_symbol || h.symbol || '').toUpperCase();
            const qty = Number(h.quantity);
            const invested = h.invested_value;
            const ltpData = ltpBySymbol[sym];
            const ltp = ltpData?.ltp ?? (typeof ltpBySymbol[sym] === 'number' ? ltpBySymbol[sym] : null);
            if (Number.isFinite(qty) && qty > 0 && Number.isFinite(ltp) && ltp > 0) {
                const currentValue = qty * ltp;
                const computedPnl = typeof invested === 'number' && Number.isFinite(invested)
                    ? currentValue - invested
                    : null;
                const computedPct = computedPnl != null && invested > 0
                    ? (computedPnl / invested) * 100
                    : null;
                return {
                    ...h,
                    _ltp: ltp,
                    _dayChange: ltpData?.change ?? null,
                    _dayChangePct: ltpData?.changePct ?? null,
                    _currentValue: currentValue,
                    _computedPnl: computedPnl ?? (h.unrealised_pnl ?? h.pnl ?? 0),
                    _computedPnlPct: computedPct ?? (h.pnl_percentage ?? h.pnlPercentage ?? 0),
                };
            }
            return {
                ...h,
                _computedPnl: h.unrealised_pnl ?? h.pnl ?? 0,
                _computedPnlPct: h.pnl_percentage ?? h.pnlPercentage ?? 0,
            };
        });
    }, [combinedHoldings, ltpBySymbol]);

    // Sort holdings by selected column
    const sortedHoldings = useMemo(() => {
        if (!sortBy || !enrichedHoldings.length) return enrichedHoldings;
        const arr = [...enrichedHoldings];
        const mult = sortDir === 'asc' ? 1 : -1;
        arr.sort((a, b) => {
            let va, vb;
            if (sortBy === 'marketPrice') {
                va = a._dayChangePct ?? -Infinity;
                vb = b._dayChangePct ?? -Infinity;
            } else if (sortBy === 'returns') {
                va = a._computedPnlPct ?? -Infinity;
                vb = b._computedPnlPct ?? -Infinity;
            } else if (sortBy === 'currentInvested') {
                va = a._currentValue ?? -Infinity;
                vb = b._currentValue ?? -Infinity;
            } else return 0;
            return mult * (va - vb);
        });
        return arr;
    }, [enrichedHoldings, sortBy, sortDir]);

    // Summary from enriched holdings (use computed P&L when available)
    const totalInvested = enrichedHoldings.reduce((s, h) => {
        const v = h.invested_value;
        return s + (typeof v === 'number' && Number.isFinite(v) ? v : 0);
    }, 0);
    const totalPnl = enrichedHoldings.reduce((s, h) => s + (h._computedPnl ?? 0), 0);
    const availableCash = margin?.equity?.net ?? margin?.available_cash ?? margin?.clearCash ?? null;

    return (
        <div className="min-h-screen bg-bg-primary text-text-primary px-4 md:px-8 py-8 max-w-5xl mx-auto">
            <div className="flex items-center gap-4 mb-8">
                <button onClick={() => navigate('/')} className="p-2 rounded-lg hover:bg-bg-card transition-colors">
                    <ArrowLeft className="w-5 h-5 text-text-muted" />
                </button>
                <div>
                    <h1 className="text-2xl font-bold text-text-highlight flex items-center gap-2">
                        <Briefcase className="w-6 h-6 text-accent-yellow" /> My Portfolio
                    </h1>
                    <p className="text-sm text-text-muted mt-0.5">{isAdmin ? 'Your holdings, positions & available margin — live from Groww' : 'Track your investments — add holdings manually below'}</p>
                </div>
            </div>

            {loading && (
                <div className="flex items-center justify-center py-20 gap-3">
                    <Loader2 className="w-8 h-8 animate-spin text-accent-purple" />
                    <p className="text-text-muted">Loading your portfolio…</p>
                </div>
            )}

            {error && (
                <div className="flex items-center gap-3 p-4 bg-accent-red/10 border border-accent-red/30 rounded-xl text-accent-red mb-6">
                    <AlertCircle className="w-5 h-5 flex-shrink-0" />
                    <p className="text-sm">{error} — Make sure the proxy is running and you're logged into Groww.</p>
                </div>
            )}

            {!loading && (
                <>
                    {/* Summary Bar */}
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
                        <SummaryCard label="Total Invested" value={showInvested && Number.isFinite(totalInvested) && totalInvested > 0 ? `₹${totalInvested.toLocaleString('en-IN', { maximumFractionDigits: 0 })}` : '—'} />
                        <SummaryCard
                            label="Total P&L"
                            value={showInvested && Number.isFinite(totalPnl) ? `${totalPnl >= 0 ? '+' : ''}₹${Math.abs(totalPnl).toLocaleString('en-IN', { maximumFractionDigits: 0 })}` : '—'}
                            color={totalPnl >= 0 ? 'text-accent-green' : 'text-accent-red'}
                            sub={showInvested && Number.isFinite(totalInvested) && totalInvested > 0 && Number.isFinite(totalPnl) ? `${(totalPnl >= 0 ? '+' : '')}${((totalPnl / totalInvested) * 100).toFixed(2)}% return` : undefined}
                        />
                        <SummaryCard
                            label="Available Cash"
                            value={showInvested && availableCash != null ? `₹${Number(availableCash).toLocaleString('en-IN', { maximumFractionDigits: 0 })}` : '—'}
                            color="text-accent-cyan"
                        />
                        <SummaryCard label="Holdings" value={enrichedHoldings?.length ?? '—'} color="text-accent-purple" sub="stocks held" />
                    </div>

                    {/* Tabs + Add button */}
                    <div className="flex flex-wrap items-center gap-3 mb-4">
                        <div className="flex gap-2 bg-bg-card p-1 rounded-xl w-fit">
                            {[['holdings', 'Holdings', Briefcase], ['positions', "Today's Positions", TrendingUp]].map(([key, label, Icon]) => (
                                <button
                                    key={key}
                                    onClick={() => setTab(key)}
                                    className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${tab === key ? 'bg-accent-purple text-white' : 'text-text-secondary hover:text-text-primary'
                                        }`}
                                >
                                    <Icon className="w-4 h-4" />{label}
                                </button>
                            ))}
                        </div>
                        {tab === 'holdings' && (
                            <button type="button" onClick={() => setShowAddModal(true)} className="flex items-center gap-2 px-4 py-2 rounded-lg bg-accent-green/20 text-accent-green hover:bg-accent-green/30 transition-colors text-sm font-medium">
                                <Plus className="w-4 h-4" /> Add holding
                            </button>
                        )}
                    </div>

                    {/* Add Holding Modal */}
                    {showAddModal && (
                        <AddHoldingModal onClose={() => setShowAddModal(false)} onAdd={handleAddHolding} />
                    )}

                    {/* Holdings Table */}
                    {tab === 'holdings' && (
                        <div className="glass-card p-4 md:p-6">
                            <div className="grid grid-cols-[1fr_1fr_1fr_1fr] gap-4 text-xs font-semibold text-text-muted uppercase tracking-wider pb-2 border-b border-border px-2 mb-1">
                                <span>Stock</span>
                                <SortHeader label="Market price (1D%)" sortKey="marketPrice" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} />
                                <SortHeader label="Returns (%)" sortKey="returns" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} />
                                <SortHeader label="Current (Invested)" sortKey="currentInvested" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} />
                            </div>
                            {(!sortedHoldings || sortedHoldings.length === 0)
                                ? <div className="text-center py-12 text-text-muted">
                                    <PieChart className="w-10 h-10 mx-auto mb-3 opacity-30" />
                                    <p>No holdings found — or not logged in to Groww</p>
                                </div>
                                : sortedHoldings.map((h, i) => <HoldingRow key={h._userHoldingId ?? (h.trading_symbol || h.symbol || i)} holding={h} index={i} onRemove={handleRemoveUserHolding} showInvested={showInvested} />)
                            }
                        </div>
                    )}

                    {/* Positions Table */}
                    {tab === 'positions' && (
                        <div className="glass-card p-4 md:p-6">
                            {(!positions || positions.length === 0)
                                ? <div className="text-center py-12 text-text-muted">
                                    <TrendingUp className="w-10 h-10 mx-auto mb-3 opacity-30" />
                                    <p>No open positions today</p>
                                </div>
                                : positions.map((p, i) => (
                                    <div key={i} className="flex justify-between py-3 border-b border-border/50 last:border-0">
                                        <div>
                                            <p className="font-semibold">{p.trading_symbol || p.symbol}</p>
                                            <p className="text-xs text-text-muted">{p.product} · {p.segment}</p>
                                        </div>
                                        <div className="text-right">
                                            <p className={`font-bold ${(p.pnl ?? 0) >= 0 ? 'text-accent-green' : 'text-accent-red'}`}>
                                                {(p.pnl ?? 0) >= 0 ? '+' : ''}₹{Math.abs(p.pnl ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                                            </p>
                                            <p className="text-xs text-text-muted">Qty: {p.net_quantity ?? p.quantity}</p>
                                        </div>
                                    </div>
                                ))
                            }
                        </div>
                    )}
                </>
            )}
            <PageFooter />
        </div>
    );
}
