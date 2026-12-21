import React, { useState } from 'react';

import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion'; // eslint-disable-line
import { Search, Sliders, TrendingUp, ArrowLeft, Loader2, AlertCircle, Lock } from 'lucide-react';

import { useAuth } from '../context/AuthContext';
import PageFooter from '../components/ui/PageFooter';

const PRESET_GROUPS = [
    {
        label: 'Value',
        presets: [
            { label: 'Low PE, High ROE', query: 'low PE ratio high ROE blue chip value stocks', icon: '📈' },
            { label: 'Undervalued', query: 'undervalued stocks low PB ratio below book value cheap valuation', icon: '💎' },
            { label: 'Low PEG', query: 'low PEG ratio growth at reasonable price GARP stocks', icon: '📉' },
            { label: 'Deep Value', query: 'low EV EBITDA low price to sales high earnings yield stocks', icon: '🪙' },
        ],
    },
    {
        label: 'Quality',
        presets: [
            { label: 'Debt Free', query: 'zero debt companies high cash strong balance sheet negligible debt', icon: '🏦' },
            { label: 'High ROCE', query: 'high ROCE above 20 percent capital efficient businesses', icon: '💪' },
            { label: 'Strong Margins', query: 'high net profit margin high operating margin quality earnings', icon: '🎯' },
            { label: 'High ROIC', query: 'high return on invested capital ROIC above 20 cash generative', icon: '⚙️' },
        ],
    },
    {
        label: 'Growth',
        presets: [
            { label: 'High Growth', query: 'high revenue growth earnings growth momentum fast growing companies', icon: '🚀' },
            { label: 'EPS Momentum', query: 'strong EPS growth consistent earnings per share growth multi year', icon: '📊' },
            { label: 'Small Cap Gems', query: 'small cap high growth low debt high ROE potential multibagger', icon: '💡' },
            { label: 'Turnaround', query: 'turnaround stocks improving margins recovering revenue profit after loss', icon: '🔄' },
        ],
    },
    {
        label: 'Income',
        presets: [
            { label: 'Dividend Giants', query: 'high dividend yield above 3 percent consistent payout safe stocks', icon: '💰' },
            { label: 'Dividend + Growth', query: 'dividend yield above 2 percent and revenue growth earnings growth dividend growth', icon: '🌱' },
        ],
    },
    {
        label: 'Technical',
        presets: [
            { label: 'Oversold RSI', query: 'RSI below 30 oversold technically attractive cheap stocks buyzone', icon: '🎰' },
            { label: 'High Momentum', query: 'high price momentum strong 52 week performance outperforming market', icon: '⚡' },
        ],
    },
    {
        label: 'Sector',
        presets: [
            { label: 'IT Leaders', query: 'IT technology sector high margins export revenue strong ROE', icon: '💻' },
            { label: 'Pharma Stars', query: 'pharma healthcare high margins ROCE low debt export oriented', icon: '💊' },
        ],
    },
    {
        label: 'PSU & Thematic',
        presets: [
            { label: 'Best PSUs', query: 'top performing PSU stocks high ROCE strong fundamentals', icon: '⭐' },
            { label: 'PSU Growth', query: 'PSU consistent high revenue growth profit growth momentum', icon: '🚀' },
            { label: 'PSU Value', query: 'undervalued PSU low PE high dividend yield strong balance sheet', icon: '🏛️' },
            { label: 'Railway & Defense', query: 'railway defense PSU high momentum order book growth', icon: '🚆' },
        ],
    },
];

// Flat list for search/active state tracking
const PRESETS = PRESET_GROUPS.flatMap(g => g.presets);

function ResultCard({ stock, onClick }) {
    const changePct = stock.day_change_perc ?? stock.change ?? null;
    const positive = (changePct ?? 0) >= 0;
    return (
        <motion.button
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            onClick={onClick}
            className="glass-card p-4 text-left hover:border-accent-purple/40 transition-all duration-200 hover:scale-[1.01] w-full"
        >
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                    <p className="font-bold text-text-highlight truncate">{stock.symbol || stock.trading_symbol || stock.nse_symbol}</p>
                    <p className="text-xs text-text-muted truncate mt-0.5">{stock.company_name || stock.name || stock.companyName}</p>
                </div>
                {changePct != null && (
                    <span className={`text-xs font-bold px-2 py-0.5 rounded-full flex-shrink-0 ${positive ? 'bg-accent-green/15 text-accent-green' : 'bg-accent-red/15 text-accent-red'
                        }`}>
                        {positive ? '+' : ''}{Number(changePct).toFixed(2)}%
                    </span>
                )}
            </div>
            {stock.ltp > 0 && (
                <p className="text-base font-bold text-text-highlight mt-2">₹{Number(stock.ltp).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</p>
            )}
        </motion.button>
    );
}

export default function Screener() {
    const navigate = useNavigate();
    const { isAdmin } = useAuth();
    const [query, setQuery] = useState('');
    const [results, setResults] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [activePreset, setActivePreset] = useState(null);

    const resultsRef = React.useRef(null);

    const runScreen = async (q) => {
        if (!q.trim()) return;
        setLoading(true); setError(null); setResults(null);
        try {
            const res = await fetch(`/api/screener/fundamental?q=${encodeURIComponent(q)}&limit=20`, {
                signal: AbortSignal.timeout(15000)
            });
            const json = await res.json();
            if (!json.success) throw new Error(json.error);
            // New endpoint returns clean flat array directly in json.data
            const list = Array.isArray(json.data) ? json.data : [];
            setResults(list);
            // Auto-scroll to results after a short delay
            setTimeout(() => resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
        } catch (e) {
            setError(e.message || 'Screener unavailable — try again');
        } finally {
            setLoading(false);
        }
    };

    const handlePreset = (p, i) => {
        setActivePreset(i);
        setQuery(p.query);
        runScreen(p.query);
    };

    const handleQueryChange = (e) => {
        setQuery(e.target.value);
        // Clear preset highlight when user edits the query manually
        setActivePreset(null);
    };

    return (
        <div className="min-h-screen bg-bg-primary text-text-primary px-4 md:px-8 py-8 max-w-5xl mx-auto">
            {/* Header */}
            <div className="flex items-center gap-4 mb-8">
                <button onClick={() => navigate('/')} className="p-2 rounded-lg hover:bg-bg-card transition-colors">
                    <ArrowLeft className="w-5 h-5 text-text-muted" />
                </button>
                <div>
                    <h1 className="text-2xl font-bold text-text-highlight flex items-center gap-2">
                        <Sliders className="w-6 h-6 text-accent-purple" /> Hybrid Screener
                    </h1>
                    <p className="text-sm text-text-muted mt-0.5">Describe what you want in plain English — powered by live Groww data</p>
                </div>
            </div>

            {!isAdmin ? (
                <div className="glass-card p-8 text-center">
                    <Lock className="w-10 h-10 mx-auto mb-3 text-accent-purple opacity-50" />
                    <h2 className="text-lg font-bold text-text-primary mb-2">Admin feature</h2>
                    <p className="text-text-muted text-sm">The NL Screener is powered by Groww MCP and is available to admin users only.<br/>Use the search bar on the Home page to find and analyse individual stocks with NSE + Yahoo Finance data.</p>
                </div>
            ) : (
            <>

            {/* NL Search */}
            <form onSubmit={(e) => { e.preventDefault(); runScreen(query); }} className="mb-6">
                <div className="flex gap-3">
                    <div className="flex-1 flex items-center bg-bg-card border border-border rounded-xl px-4 py-3 focus-within:border-accent-purple transition-all">
                        <Search className="w-4 h-4 text-text-muted mr-3 flex-shrink-0" />
                        <input
                            className="flex-1 bg-transparent outline-none text-text-highlight placeholder-text-muted"
                            placeholder='e.g. "low PE with high ROE and low debt"'
                            value={query}
                            onChange={handleQueryChange}

                        />
                    </div>
                    <button
                        type="submit"
                        disabled={loading || !query.trim()}
                        className="px-6 py-3 bg-accent-purple hover:bg-accent-purple/80 disabled:opacity-50 rounded-xl font-semibold text-white transition-colors flex items-center gap-2"
                    >
                        {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <TrendingUp className="w-4 h-4" />}
                        Screen
                    </button>
                </div>
            </form>

            {/* Preset Groups */}
            <div className="space-y-3 mb-8">
                {PRESET_GROUPS.map(group => (
                    <div key={group.label}>
                        <p className="text-xs font-semibold text-text-muted uppercase tracking-wider mb-2 px-1">{group.label}</p>
                        <div className="flex flex-wrap gap-2">
                            {group.presets.map((p) => {
                                const globalIdx = PRESETS.indexOf(p);
                                return (
                                    <button
                                        key={p.label}
                                        onClick={() => handlePreset(p, globalIdx)}
                                        className={`px-3 py-1.5 rounded-full text-sm font-medium border transition-all ${activePreset === globalIdx
                                            ? 'bg-accent-purple text-white border-accent-purple shadow-lg shadow-accent-purple/20'
                                            : 'bg-bg-card border-border text-text-secondary hover:border-accent-purple/50 hover:text-text-primary'
                                            }`}
                                    >
                                        {p.icon} {p.label}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                ))}
            </div>

            {/* Results */}
            {loading && (
                <div className="flex flex-col items-center justify-center py-20 gap-4">
                    <Loader2 className="w-10 h-10 animate-spin text-accent-purple" />
                    <p className="text-text-muted">Scanning the market…</p>
                </div>
            )}

            {error && (
                <div className="flex items-center gap-3 p-4 bg-accent-red/10 border border-accent-red/30 rounded-xl text-accent-red">
                    <AlertCircle className="w-5 h-5 flex-shrink-0" />
                    <p className="text-sm">{error}</p>
                </div>
            )}

            {results && !loading && (
                <div ref={resultsRef}>

                    <p className="text-sm text-text-muted mb-4">
                        Found <span className="text-text-highlight font-semibold">{results.length}</span> matching stocks
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                        {results.length === 0
                            ? <p className="text-text-muted col-span-3 text-center py-10">No results — try a different query</p>
                            : results.map((s, i) => (
                                <ResultCard
                                    key={s.symbol || s.trading_symbol || i}
                                    stock={s}
                                    onClick={() => navigate(`/stock/${s.symbol || s.trading_symbol || s.nse_symbol}`)}
                                />
                            ))
                        }
                    </div>
                </div>
            )}

            {!loading && !error && !results && (
                <div className="text-center py-20 text-text-muted">
                    <Sliders className="w-12 h-12 mx-auto mb-4 opacity-30" />
                    <p>Pick a preset or type your own criteria above</p>
                </div>
            )}
            </>
            )}
            <PageFooter />
        </div>
    );
}
