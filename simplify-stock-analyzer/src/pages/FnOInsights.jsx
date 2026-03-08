import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, TrendingUp, TrendingDown, Activity, Loader2, AlertCircle, BarChart3 } from 'lucide-react';
import PageFooter from '../components/ui/PageFooter';
import { getNseOptionChain } from '../services/growwService';
import { useAuth } from '../context/AuthContext';

function PCRBadge({ pcr }) {
    if (pcr == null) return null;
    const v = parseFloat(pcr);
    if (v > 1.2) return <span className="text-xs px-2 py-0.5 rounded-full bg-accent-green/15 text-accent-green border border-accent-green/30 font-medium">Bullish (PCR {v.toFixed(2)})</span>;
    if (v < 0.8) return <span className="text-xs px-2 py-0.5 rounded-full bg-accent-red/15 text-accent-red border border-accent-red/30 font-medium">Bearish (PCR {v.toFixed(2)})</span>;
    return <span className="text-xs px-2 py-0.5 rounded-full bg-accent-yellow/15 text-accent-yellow border border-accent-yellow/30 font-medium">Neutral (PCR {v.toFixed(2)})</span>;
}

function FnoStockCard({ stock, type, delay }) {
    const changePositive = parseFloat(stock.price_change_percentage ?? stock.change ?? 0) >= 0;
    const change = parseFloat(stock.price_change_percentage ?? stock.change ?? 0).toFixed(2);
    return (
        <motion.div
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: delay * 0.04 }}
            className="flex justify-between items-center py-2.5 border-b border-border/50 last:border-0"
        >
            <div>
                <p className="font-semibold text-text-primary text-sm">{stock.symbol || stock.trading_symbol}</p>
                <p className="text-xs text-text-muted">{stock.name || stock.company_name}</p>
            </div>
            <div className="text-right">
                <p className={`text-sm font-bold ${changePositive ? 'text-accent-green' : 'text-accent-red'}`}>
                    {changePositive ? '+' : ''}{change}%
                </p>
                {stock.ltp && <p className="text-xs text-text-muted">₹{Number(stock.ltp).toLocaleString('en-IN')}</p>}
            </div>
        </motion.div>
    );
}

const INDICES = ['NIFTY', 'BANKNIFTY', 'FINNIFTY'];

export default function FnOInsights() {
    const navigate = useNavigate();
    const { isAdmin } = useAuth();
    const [selectedIndex, setSelectedIndex] = useState('NIFTY');
    const [oiData, setOiData] = useState({});
    const [fnoMovers, setFnoMovers] = useState(null);
    const [loadingOi, setLoadingOi] = useState(false);
    const [loadingMovers, setLoadingMovers] = useState(true);
    const [nseChain, setNseChain] = useState({}); // NSE option chain by index
    const [loadingChain, setLoadingChain] = useState(false);
    const [error, setError] = useState(null);

    // Load FnO movers on mount (Groww MCP — admin only)
    useEffect(() => {
        if (!isAdmin) { setLoadingMovers(false); return; }
        fetch('/api/fno/curated?filters=GAINERS,LOSERS,TOP_TRADED&size=8', { signal: AbortSignal.timeout(12000) })
            .then(r => r.json())
            .then(json => {
                if (!json.success) throw new Error(json.error);
                const raw = json.data?.result || json.data || {};
                setFnoMovers(raw);
            })
            .catch(e => setError(e.message))
            .finally(() => setLoadingMovers(false));
    }, [isAdmin]);

    // Load OI when index changes (Groww MCP — admin only)
    useEffect(() => {
        if (!isAdmin) return;
        if (oiData[selectedIndex]) return;
        setLoadingOi(true);
        fetch(`/api/fno/oi?symbol=${selectedIndex}&view=metrics_only`, { signal: AbortSignal.timeout(12000) })
            .then(r => r.json())
            .then(json => {
                if (!json.success) throw new Error(json.error);
                const raw = json.data?.result || json.data || {};
                setOiData(prev => ({ ...prev, [selectedIndex]: raw }));
            })
            .catch(() => { })
            .finally(() => setLoadingOi(false));
    }, [selectedIndex, isAdmin]);

    // Load NSE Option Chain when index changes
    useEffect(() => {
        if (nseChain[selectedIndex]) return;
        setLoadingChain(true);
        getNseOptionChain(selectedIndex, 'index')
            .then(data => {
                if (data) setNseChain(prev => ({ ...prev, [selectedIndex]: data }));
            })
            .finally(() => setLoadingChain(false));
    }, [selectedIndex]);

    const oi = oiData[selectedIndex] || {};
    const chain = nseChain[selectedIndex] || null;
    // Prefer NSE option chain data for PCR/spot/max pain when available
    const pcr = chain?.pcr ?? oi.pcr ?? oi.put_call_ratio ?? oi.metrics?.pcr;
    const spotPrice = chain?.underlyingValue ?? oi.spot_price ?? oi.spotPrice ?? oi.metrics?.spot_price;
    const maxPain = chain?.maxPainStrike ?? oi.max_pain ?? oi.maxPain ?? oi.metrics?.max_pain;

    const gainers = fnoMovers?.GAINERS || fnoMovers?.gainers || [];
    const losers = fnoMovers?.LOSERS || fnoMovers?.losers || [];

    return (
        <div className="min-h-screen bg-bg-primary text-text-primary px-4 md:px-8 py-8 max-w-5xl mx-auto">
            <div className="flex items-center gap-4 mb-8">
                <button onClick={() => navigate('/')} className="p-2 rounded-lg hover:bg-bg-card transition-colors">
                    <ArrowLeft className="w-5 h-5 text-text-muted" />
                </button>
                <div>
                    <h1 className="text-2xl font-bold text-text-highlight flex items-center gap-2">
                        <Activity className="w-6 h-6 text-accent-cyan" /> F&O Insights
                    </h1>
                    <p className="text-sm text-text-muted mt-0.5">Open Interest analysis, Put-Call Ratio and FnO market movers</p>
                </div>
            </div>

            {/* What is F&O — plain English */}
            <div className="mb-6 p-4 bg-accent-purple/5 border border-accent-purple/20 rounded-xl text-sm text-text-secondary">
                💡 <strong className="text-text-primary">F&O explained simply:</strong> Futures & Options let you bet on where a stock or index will be at a future date — without buying the actual shares. They're risky but useful for hedging existing positions.
            </div>

            {/* Index OI Card */}
            <div className="glass-card p-5 mb-6">
                <div className="flex items-center justify-between mb-4">
                    <h2 className="font-bold text-text-highlight flex items-center gap-2">
                        <BarChart3 className="w-5 h-5 text-accent-cyan" /> Open Interest Analysis
                    </h2>
                    <div className="flex gap-2">
                        {INDICES.map(idx => (
                            <button
                                key={idx}
                                onClick={() => setSelectedIndex(idx)}
                                className={`px-3 py-1 text-xs rounded-lg font-medium transition-all ${selectedIndex === idx ? 'bg-accent-cyan text-bg-primary' : 'bg-bg-card border border-border text-text-secondary hover:border-accent-cyan/50'
                                    }`}
                            >
                                {idx}
                            </button>
                        ))}
                    </div>
                </div>

                {loadingOi ? (
                    <div className="flex items-center gap-2 py-4 text-text-muted">
                        <Loader2 className="w-4 h-4 animate-spin" /> Loading OI data…
                    </div>
                ) : (
                    <div className="grid grid-cols-3 gap-4">
                        <div className="bg-bg-primary/60 rounded-xl p-4 text-center">
                            <p className="text-xs text-text-muted mb-1">Spot Price</p>
                            <p className="text-xl font-bold text-text-highlight">
                                {spotPrice ? `₹${Number(spotPrice).toLocaleString('en-IN')}` : '—'}
                            </p>
                        </div>
                        <div className="bg-bg-primary/60 rounded-xl p-4 text-center">
                            <p className="text-xs text-text-muted mb-1">Put-Call Ratio</p>
                            <div className="mt-1 flex justify-center">
                                {pcr ? <PCRBadge pcr={pcr} /> : <span className="text-text-muted">—</span>}
                            </div>
                        </div>
                        <div className="bg-bg-primary/60 rounded-xl p-4 text-center">
                            <p className="text-xs text-text-muted mb-1">Max Pain</p>
                            <p className="text-xl font-bold text-text-highlight">
                                {maxPain ? `₹${Number(maxPain).toLocaleString('en-IN')}` : '—'}
                            </p>
                        </div>
                    </div>
                )}

                {pcr && (
                    <div className="mt-4 text-xs text-text-secondary bg-bg-card-hover/50 rounded-lg p-3">
                        {parseFloat(pcr) > 1.2
                            ? `📈 PCR > 1.2 — more puts than calls are being written. This is a bullish signal — writers (smart money) are betting the market will go UP.`
                            : parseFloat(pcr) < 0.8
                                ? `📉 PCR < 0.8 — more calls than puts. Bearish signal — market participants expect prices to fall.`
                                : `⚖️ PCR between 0.8-1.2 — fairly balanced. No strong directional bias from options market.`
                        }
                    </div>
                )}
            </div>

            {/* NSE Option Chain Summary */}
            {chain && (
                <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="glass-card p-5 mb-6">
                    <div className="flex items-center justify-between mb-4">
                        <h2 className="font-bold text-text-highlight flex items-center gap-2">
                            <Activity className="w-5 h-5 text-accent-purple" /> NSE Option Chain — {selectedIndex}
                        </h2>
                        {chain.currentExpiry && (
                            <span className="text-xs text-text-muted bg-bg-card px-2 py-1 rounded-lg">
                                Expiry: {chain.currentExpiry}
                            </span>
                        )}
                    </div>
                    {/* OI Summary Cards */}
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
                        <div className="bg-bg-primary/60 rounded-xl p-3 text-center">
                            <p className="text-xs text-text-muted mb-0.5">Total Call OI</p>
                            <p className="text-sm font-bold text-accent-red">
                                {chain.totalCE_OI ? (chain.totalCE_OI >= 1e7 ? `${(chain.totalCE_OI / 1e7).toFixed(2)}Cr` : (chain.totalCE_OI >= 1e5 ? `${(chain.totalCE_OI / 1e5).toFixed(1)}L` : chain.totalCE_OI.toLocaleString('en-IN'))) : '—'}
                            </p>
                        </div>
                        <div className="bg-bg-primary/60 rounded-xl p-3 text-center">
                            <p className="text-xs text-text-muted mb-0.5">Total Put OI</p>
                            <p className="text-sm font-bold text-accent-green">
                                {chain.totalPE_OI ? (chain.totalPE_OI >= 1e7 ? `${(chain.totalPE_OI / 1e7).toFixed(2)}Cr` : (chain.totalPE_OI >= 1e5 ? `${(chain.totalPE_OI / 1e5).toFixed(1)}L` : chain.totalPE_OI.toLocaleString('en-IN'))) : '—'}
                            </p>
                        </div>
                        <div className="bg-bg-primary/60 rounded-xl p-3 text-center">
                            <p className="text-xs text-text-muted mb-0.5">Max Call OI @</p>
                            <p className="text-sm font-bold text-accent-red">₹{chain.maxCE_OI_Strike?.toLocaleString('en-IN') || '—'}</p>
                            <p className="text-xs text-text-muted">Resistance</p>
                        </div>
                        <div className="bg-bg-primary/60 rounded-xl p-3 text-center">
                            <p className="text-xs text-text-muted mb-0.5">Max Put OI @</p>
                            <p className="text-sm font-bold text-accent-green">₹{chain.maxPE_OI_Strike?.toLocaleString('en-IN') || '—'}</p>
                            <p className="text-xs text-text-muted">Support</p>
                        </div>
                    </div>
                    {/* Strike-wise OI Table */}
                    {chain.topStrikes?.length > 0 && (
                        <div className="overflow-x-auto">
                            <table className="w-full text-xs">
                                <thead>
                                    <tr className="text-text-muted border-b border-border">
                                        <th className="text-right py-1.5 px-1 font-medium">CE OI</th>
                                        <th className="text-right py-1.5 px-1 font-medium">CE Chg</th>
                                        <th className="text-right py-1.5 px-1 font-medium">CE IV</th>
                                        <th className="text-right py-1.5 px-1 font-medium">CE LTP</th>
                                        <th className="text-center py-1.5 px-2 font-bold text-text-highlight">Strike</th>
                                        <th className="text-left py-1.5 px-1 font-medium">PE LTP</th>
                                        <th className="text-left py-1.5 px-1 font-medium">PE IV</th>
                                        <th className="text-left py-1.5 px-1 font-medium">PE Chg</th>
                                        <th className="text-left py-1.5 px-1 font-medium">PE OI</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {chain.topStrikes.map((row, i) => {
                                        const isATM = chain.underlyingValue && Math.abs(row.strikePrice - chain.underlyingValue) < (selectedIndex === 'BANKNIFTY' ? 150 : 75);
                                        return (
                                            <tr key={i} className={`border-b border-border/30 ${isATM ? 'bg-accent-purple/10' : ''}`}>
                                                <td className="py-1 px-1 text-right text-accent-red">{row.CE ? (row.CE.oi >= 1e5 ? `${(row.CE.oi / 1e5).toFixed(1)}L` : row.CE.oi.toLocaleString('en-IN')) : '—'}</td>
                                                <td className={`py-1 px-1 text-right ${(row.CE?.oiChange || 0) >= 0 ? 'text-accent-green' : 'text-accent-red'}`}>{row.CE?.oiChange != null ? (row.CE.oiChange >= 1e5 ? `${(row.CE.oiChange / 1e5).toFixed(1)}L` : row.CE.oiChange.toLocaleString('en-IN')) : '—'}</td>
                                                <td className="py-1 px-1 text-right text-text-muted">{row.CE?.iv ? row.CE.iv.toFixed(1) : '—'}</td>
                                                <td className="py-1 px-1 text-right text-text-secondary">{row.CE?.ltp ? `₹${row.CE.ltp.toFixed(1)}` : '—'}</td>
                                                <td className={`py-1 px-2 text-center font-bold ${isATM ? 'text-accent-purple' : 'text-text-highlight'}`}>{row.strikePrice}</td>
                                                <td className="py-1 px-1 text-left text-text-secondary">{row.PE?.ltp ? `₹${row.PE.ltp.toFixed(1)}` : '—'}</td>
                                                <td className="py-1 px-1 text-left text-text-muted">{row.PE?.iv ? row.PE.iv.toFixed(1) : '—'}</td>
                                                <td className={`py-1 px-1 text-left ${(row.PE?.oiChange || 0) >= 0 ? 'text-accent-green' : 'text-accent-red'}`}>{row.PE?.oiChange != null ? (row.PE.oiChange >= 1e5 ? `${(row.PE.oiChange / 1e5).toFixed(1)}L` : row.PE.oiChange.toLocaleString('en-IN')) : '—'}</td>
                                                <td className="py-1 px-1 text-left text-accent-green">{row.PE ? (row.PE.oi >= 1e5 ? `${(row.PE.oi / 1e5).toFixed(1)}L` : row.PE.oi.toLocaleString('en-IN')) : '—'}</td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                    {chain.maxCE_OI_Strike > 0 && chain.maxPE_OI_Strike > 0 && (
                        <div className="mt-3 text-xs text-text-secondary bg-bg-card-hover/50 rounded-lg p-2">
                            📊 <strong>Range:</strong> Based on max OI, expected trading range is ₹{chain.maxPE_OI_Strike.toLocaleString('en-IN')} (support) to ₹{chain.maxCE_OI_Strike.toLocaleString('en-IN')} (resistance).
                            {chain.pcr && (
                                chain.pcr > 1 ? ' PCR > 1 suggests bullish undertone.' : ' PCR < 1 suggests bearish undertone.'
                            )}
                        </div>
                    )}
                </motion.div>
            )}
            {loadingChain && !chain && (
                <div className="flex items-center gap-2 text-text-muted py-4 mb-4">
                    <Loader2 className="w-4 h-4 animate-spin" /> Loading NSE option chain…
                </div>
            )}

            {/* FnO Movers */}
            {loadingMovers ? (
                <div className="flex items-center gap-2 text-text-muted py-6">
                    <Loader2 className="w-5 h-5 animate-spin" /> Loading F&O movers…
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="glass-card p-5">
                        <h3 className="font-bold text-accent-green flex items-center gap-2 mb-4">
                            <TrendingUp className="w-4 h-4" /> Top FnO Gainers
                        </h3>
                        {gainers.length === 0
                            ? <p className="text-text-muted text-sm">No data</p>
                            : gainers.slice(0, 6).map((s, i) => <FnoStockCard key={i} stock={s} type="gainer" delay={i} />)
                        }
                    </div>
                    <div className="glass-card p-5">
                        <h3 className="font-bold text-accent-red flex items-center gap-2 mb-4">
                            <TrendingDown className="w-4 h-4" /> Top FnO Losers
                        </h3>
                        {losers.length === 0
                            ? <p className="text-text-muted text-sm">No data</p>
                            : losers.slice(0, 6).map((s, i) => <FnoStockCard key={i} stock={s} type="loser" delay={i} />)
                        }
                    </div>
                </div>
            )}
            <PageFooter />
        </div>
    );
}
