import { useState, useEffect, useRef, memo } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { motion } from 'framer-motion'; // eslint-disable-line no-unused-vars
import {
    Search, TrendingUp, TrendingDown, Zap, ArrowUp, ArrowDown,
    BarChart3, Activity, BookOpen, Loader2, Sliders, Calendar,
    Briefcase, LayoutDashboard, ChevronRight, LogOut, Shield
} from 'lucide-react';
import { getMarketMovers, searchStocks, getNseMarketStatus, getNseGainersLosers } from '../services/growwService';
import { useAuth } from '../context/AuthContext';
import PageFooter from '../components/ui/PageFooter';

// ── Navigation Bar ──────────────────────────────────────────────────────────
function NavBar() {
    const { user, logout, isAdmin } = useAuth();
    const [showMenu, setShowMenu] = useState(false);
    const links = [
        { to: '/', label: 'Home', icon: LayoutDashboard },
        { to: '/screener', label: 'Screener', icon: Sliders },
        { to: '/ipo', label: 'IPO Center', icon: Calendar },
        { to: '/fno', label: 'F&O', icon: Activity },
        { to: '/portfolio', label: 'Portfolio', icon: Briefcase },
    ];
    return (
        <nav className="sticky top-0 z-50 w-full bg-bg-primary/80 backdrop-blur-xl border-b border-border">
            <div className="max-w-6xl mx-auto px-4 flex items-center gap-6 h-14">
                <span className="text-lg font-black text-text-highlight tracking-tight">
                    Simplify<span className="text-accent-purple">.</span>
                </span>
                <div className="flex items-center gap-1 flex-1">
                    {links.map(({ to, label, icon: Icon }) => ( // eslint-disable-line no-unused-vars
                        <Link
                            key={to}
                            to={to}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium text-text-secondary hover:text-text-primary hover:bg-bg-card transition-all"
                        >
                            <Icon className="w-4 h-4" />
                            {label}
                        </Link>
                    ))}
                </div>

                {/* User Profile & Logout */}
                {user && (
                    <div className="relative ml-auto">
                        <button
                            onClick={() => setShowMenu(p => !p)}
                            className="flex items-center gap-2 px-2 py-1 rounded-lg hover:bg-bg-card transition-colors"
                        >
                            <div className="relative">
                                <img
                                    src={user.picture}
                                    alt={user.name}
                                    className={`w-8 h-8 rounded-full border-2 ${isAdmin ? 'border-accent-yellow' : 'border-accent-purple/50'}`}
                                    referrerPolicy="no-referrer"
                                />
                                {isAdmin && (
                                    <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-accent-yellow shadow-lg">
                                        <Shield className="w-2.5 h-2.5 text-bg-primary" />
                                    </span>
                                )}
                            </div>
                            <span className="text-sm text-text-secondary hidden sm:block">{user.name?.split(' ')[0]}</span>
                            {isAdmin && <span className="text-[10px] font-bold uppercase tracking-wider text-accent-yellow bg-accent-yellow/15 px-1.5 py-0.5 rounded hidden sm:block">Admin</span>}
                        </button>
                        {showMenu && (
                            <div className="absolute right-0 top-12 w-56 glass-card p-3 z-50 shadow-xl">
                                <div className="flex items-center gap-3 p-2 mb-2 border-b border-border pb-3">
                                    <img src={user.picture} alt="" className="w-10 h-10 rounded-full" referrerPolicy="no-referrer" />
                                    <div className="min-w-0">
                                        <div className="flex items-center gap-1.5">
                                            <p className="text-sm font-semibold text-text-highlight truncate">{user.name}</p>
                                            {isAdmin && <span className="shrink-0 text-[9px] font-bold uppercase tracking-wider text-accent-yellow bg-accent-yellow/15 px-1 py-px rounded">Admin</span>}
                                        </div>
                                        <p className="text-xs text-text-muted truncate">{user.email}</p>
                                    </div>
                                </div>
                                <button
                                    onClick={() => { logout(); setShowMenu(false); }}
                                    className="flex items-center gap-2 w-full p-2 rounded-lg text-sm text-accent-red hover:bg-accent-red/10 transition-colors"
                                >
                                    <LogOut className="w-4 h-4" />
                                    Sign Out
                                </button>
                            </div>
                        )}
                    </div>
                )}
            </div>
        </nav>
    );
}

// ── Search Type Toggle ───────────────────────────────────────────────────────
const SEARCH_TYPES = [
    { key: 'all', label: 'All', activeClass: 'bg-accent-purple text-white', shadow: 'shadow-accent-purple/25', ring: 'border-accent-purple/60' },
    { key: 'Stock', label: '📈 Stocks', activeClass: 'bg-accent-purple text-white', shadow: 'shadow-accent-purple/25', ring: 'border-accent-purple/60' },
    { key: 'ETF', label: '💎 ETFs', activeClass: 'bg-accent-green  text-bg-primary', shadow: 'shadow-accent-green/25', ring: 'border-accent-green/60' },
    { key: 'Index', label: '📊 Index', activeClass: 'bg-accent-cyan   text-bg-primary', shadow: 'shadow-accent-cyan/25', ring: 'border-accent-cyan/60' },
];

// ── Stock Mover Row ──────────────────────────────────────────────────────────
const StockRow = memo(function StockRow({ stock, onClick }) {
    const changePositive = parseFloat(stock.change) >= 0;
    return (
        <button onClick={onClick}
            className="w-full flex justify-between items-center p-3 rounded-lg hover:bg-bg-card-hover transition-colors"
        >
            <div className="text-left">
                <p className="text-sm font-semibold text-text-primary">{stock.symbol}</p>
                <p className="text-xs text-text-muted truncate max-w-[120px]">{stock.name}</p>
            </div>
            <div className="text-right">
                <p className="text-sm font-bold text-text-primary">
                    {stock.ltp ? `₹${typeof stock.ltp === 'number' ? stock.ltp.toLocaleString('en-IN') : stock.ltp}` : '—'}
                </p>
                <p className={`text-xs font-semibold ${changePositive ? 'text-accent-green' : 'text-accent-red'}`}>
                    {changePositive ? '+' : ''}{stock.change}%
                </p>
                {stock.volume && <p className="text-xs text-text-muted">{stock.volume}</p>}
            </div>
        </button>
    );
});

// ── Module Quick-Access Cards ─────────────────────────────────────────────────
const MODULE_CARDS = [
    { to: '/screener', icon: Sliders, label: 'Screener', desc: 'Filter stocks by fundamentals', color: 'text-accent-purple', bg: 'bg-accent-purple/10 border-accent-purple/20' },
    { to: '/compare-etf', icon: BarChart3, label: 'ETF Compare', desc: 'Compare up to 4 ETFs side-by-side', color: 'text-accent-green', bg: 'bg-accent-green/10 border-accent-green/20' },
    { to: '/ipo', icon: Calendar, label: 'IPO Center', desc: 'Open, upcoming & closed IPOs', color: 'text-accent-orange', bg: 'bg-accent-orange/10 border-accent-orange/20' },
    { to: '/fno', icon: Activity, label: 'F&O Insights', desc: 'OI, PCR & FnO movers', color: 'text-accent-cyan', bg: 'bg-accent-cyan/10 border-accent-cyan/20' },
    { to: '/portfolio', icon: Briefcase, label: 'Portfolio', desc: 'Your holdings & P&L', color: 'text-accent-yellow', bg: 'bg-accent-yellow/10 border-accent-yellow/20' },
];

// ──────────────────────────────────────────────────────────────────────────────
export default function Home() {
    const { isAdmin } = useAuth();
    const [searchQuery, setSearchQuery] = useState('');
    const [searchType, setSearchType] = useState('all');
    const [showSuggestions, setShowSuggestions] = useState(false);
    const [suggestions, setSuggestions] = useState([]);
    const [searchLoading, setSearchLoading] = useState(false);
    const [movers, setMovers] = useState(null);
    const [moversLive, setMoversLive] = useState(false);
    const [marketStatus, setMarketStatus] = useState(null);
    const navigate = useNavigate();
    const searchTimeout = useRef(null);
    const wrapRef = useRef(null);

    useEffect(() => {
        const applyNse = (data) => {
            if (!data) return false;
            setMovers({
                gainers: (data.gainers || []).map(g => ({
                    symbol: g.symbol, name: g.name || g.symbol,
                    ltp: g.ltp, change: g.change, volume: g.volume,
                })),
                losers: (data.losers || []).map(l => ({
                    symbol: l.symbol, name: l.name || l.symbol,
                    ltp: l.ltp, change: l.change, volume: l.volume,
                })),
                volumeShockers: [],
            });
            setMoversLive(true);
            return true;
        };

        if (isAdmin) {
            getMarketMovers().then(result => {
                if (result.live) {
                    setMovers(result);
                    setMoversLive(true);
                    return;
                }

                getNseGainersLosers('NIFTY 50').then(data => {
                    if (applyNse(data)) return;
                    setMovers(result);
                    setMoversLive(false);
                });
            });
        } else {
            getNseGainersLosers('NIFTY 50').then(data => {
                applyNse(data);
            });
        }

        getNseMarketStatus().then(status => {
            if (status) setMarketStatus(status);
        });
        const onClickOutside = (e) => {
            if (wrapRef.current && !wrapRef.current.contains(e.target)) setShowSuggestions(false);
        };
        document.addEventListener('mousedown', onClickOutside);
        return () => document.removeEventListener('mousedown', onClickOutside);
    }, [isAdmin]);

    const handleSearch = (e) => {
        e.preventDefault();
        if (searchQuery.trim()) {
            navigate(`/stock/${searchQuery.trim().toUpperCase()}`);
            setShowSuggestions(false);
        }
    };

    const handleSearchChange = (e) => {
        const val = e.target.value;
        setSearchQuery(val);
        setShowSuggestions(true);

        clearTimeout(searchTimeout.current);
        if (val.length >= 2) {
            setSearchLoading(true);
            searchTimeout.current = setTimeout(async () => {
                const results = await searchStocks(val, searchType);
                setSuggestions(results);
                setSearchLoading(false);
            }, 200);
        } else {
            setSuggestions([]);
            setSearchLoading(false);
        }
    };

    // Re-search when type changes — clicking the active non-'all' button deselects (back to 'all')
    const handleTypeChange = (type) => {
        const newType = (type !== 'all' && type === searchType) ? 'all' : type;
        setSearchType(newType);
        if (searchQuery.length >= 2) {
            setSearchLoading(true);
            searchStocks(searchQuery, newType).then(r => {
                setSuggestions(r);
                setSearchLoading(false);
            });
        }
    };

    const typeMeta = (t) => ({
        'ETF': { color: 'text-accent-green bg-accent-green/10', label: 'ETF' },
        'Index': { color: 'text-accent-cyan bg-accent-cyan/10', label: 'Index' },
        'Stock': { color: 'text-accent-purple bg-accent-purple/10', label: 'Stock' },
    }[t] || { color: 'text-accent-purple bg-accent-purple/10', label: 'Stock' });

    return (
        <div className="min-h-screen bg-bg-primary text-text-primary">
            <NavBar />

            {/* Hero */}
            <div className="max-w-6xl mx-auto px-4 pt-14 pb-10 text-center">
                <motion.h1
                    initial={{ opacity: 0, y: -20 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="text-5xl md:text-6xl font-black text-text-highlight mb-3"
                >
                    Stock Market Analysis<br />
                    <span className="text-accent-purple">in Plain English</span>
                </motion.h1>
                <motion.p
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 0.15 }}
                    className="text-text-muted text-lg mb-10"
                >
                    No jargon. No confusion. Just data-driven insights scored and explained for you.
                </motion.p>

                {/* Search Bar + Type Toggle */}
                <div ref={wrapRef} className="max-w-2xl mx-auto">
                    {/* Type toggle pills */}
                    <div className="flex gap-2 justify-center mb-3">
                        {SEARCH_TYPES.map(t => {
                            const isActive = searchType === t.key;
                            return (
                                <button
                                    key={t.key}
                                    onClick={() => handleTypeChange(t.key)}
                                    title={t.key !== 'all' ? `Click again to deselect` : undefined}
                                    className={`px-4 py-1.5 rounded-full text-xs font-semibold border transition-all duration-150 select-none ${isActive
                                        ? `${t.activeClass} border-transparent shadow-lg ${t.shadow} scale-105`
                                        : `bg-bg-card border-border text-text-secondary hover:${t.ring} hover:text-text-primary`
                                        }`}
                                >
                                    {t.label}
                                    {isActive && t.key !== 'all' && (
                                        <span className="ml-1 opacity-60 text-[10px]">✕</span>
                                    )}
                                </button>
                            );
                        })}
                    </div>

                    {/* Search input */}
                    <form onSubmit={handleSearch} className="relative">
                        <div className="flex items-center bg-bg-card border border-border rounded-2xl px-5 py-4 focus-within:border-accent-purple transition-all shadow-xl shadow-black/20">
                            {searchLoading
                                ? <Loader2 className="w-5 h-5 text-accent-purple mr-3 flex-shrink-0 animate-spin" />
                                : <Search className="w-5 h-5 text-text-muted mr-3 flex-shrink-0" />
                            }
                            <input
                                className="flex-1 bg-transparent outline-none text-text-highlight placeholder-text-muted text-lg"
                                placeholder={
                                    searchType === 'ETF' ? 'Search ETFs... e.g. SILVERBEES, GOLDBEES' :
                                        searchType === 'Index' ? 'Search Indices... e.g. NIFTY, SENSEX' :
                                            searchType === 'Stock' ? 'Search Stocks... e.g. RELIANCE, TCS' :
                                                'Search any stock, ETF or index...'
                                }
                                value={searchQuery}
                                onChange={handleSearchChange}
                                onFocus={() => setShowSuggestions(true)}
                                autoComplete="off"
                            />
                            <button
                                type="submit"
                                className="ml-2 px-5 py-2 bg-accent-purple hover:bg-accent-purple/80 text-white rounded-xl font-semibold text-sm transition-colors"
                            >
                                Analyze
                            </button>
                        </div>

                        {/* Autocomplete Dropdown */}
                        {showSuggestions && searchQuery.length > 0 && (
                            <motion.div
                                initial={{ opacity: 0, y: -8 }}
                                animate={{ opacity: 1, y: 0 }}
                                className="absolute top-full left-0 right-0 mt-2 bg-bg-card/95 backdrop-blur-xl border border-border rounded-xl overflow-y-auto max-h-80 z-50 shadow-2xl"
                            >
                                {suggestions.map((s) => {
                                    const tm = typeMeta(s.type);
                                    return (
                                        <button
                                            key={s.symbol}
                                            type="button"
                                            onClick={() => { navigate(`/stock/${s.symbol}`); setShowSuggestions(false); }}
                                            className="w-full px-5 py-3 text-left text-text-primary hover:bg-bg-card-hover transition-colors flex items-center gap-3"
                                        >
                                            <BarChart3 className="w-4 h-4 text-accent-purple flex-shrink-0" />
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center gap-2">
                                                    <span className="font-semibold">{s.symbol}</span>
                                                    <span className={`text-xs px-1.5 py-0.5 rounded font-medium ${tm.color}`}>{tm.label}</span>
                                                </div>
                                                {s.name && <span className="text-xs text-text-muted truncate block">{s.name}</span>}
                                            </div>
                                        </button>
                                    );
                                })}

                                {!suggestions.find(s => s.symbol === searchQuery.toUpperCase()) && (
                                    <button
                                        type="button"
                                        onClick={() => { navigate(`/stock/${searchQuery.toUpperCase()}`); setShowSuggestions(false); }}
                                        className="w-full px-5 py-3 text-left text-accent-purple hover:bg-bg-card-hover transition-colors flex items-center gap-3 border-t border-border"
                                    >
                                        <Search className="w-4 h-4 flex-shrink-0" />
                                        <span className="text-sm">Analyze <strong>{searchQuery.toUpperCase()}</strong> directly →</span>
                                    </button>
                                )}

                                {suggestions.length === 0 && !searchLoading && searchQuery.length >= 2 && (
                                    <p className="text-center py-4 text-sm text-text-muted">No results for "{searchQuery}"</p>
                                )}
                            </motion.div>
                        )}
                    </form>
                </div>
            </div>

            {/* Module Quick Access */}
            <div className="max-w-6xl mx-auto px-4 pb-8">

                {/* Market Status Banner */}
                {marketStatus && (
                    <motion.div
                        initial={{ opacity: 0, y: -10 }}
                        animate={{ opacity: 1, y: 0 }}
                        className={`glass-card px-5 py-3 mb-6 flex items-center justify-between flex-wrap gap-3 border-l-4 ${
                            marketStatus.status === 'Open' ? 'border-l-accent-green' : 'border-l-accent-red'
                        }`}
                    >
                        <div className="flex items-center gap-3">
                            <span className={`flex items-center gap-1.5 text-sm font-semibold ${
                                marketStatus.status === 'Open' ? 'text-accent-green' : 'text-accent-red'
                            }`}>
                                <span className={`w-2.5 h-2.5 rounded-full ${
                                    marketStatus.status === 'Open' ? 'bg-accent-green animate-pulse' : 'bg-accent-red'
                                }`} />
                                Market {marketStatus.status}
                            </span>
                            {marketStatus.marketStatusMessage && (
                                <span className="text-xs text-text-muted">{marketStatus.marketStatusMessage}</span>
                            )}
                        </div>
                        <div className="flex items-center gap-4 text-sm">
                            {marketStatus.index && (
                                <span className="text-text-secondary">
                                    <span className="text-text-muted text-xs mr-1">{marketStatus.index}</span>
                                    <span className="font-semibold text-text-highlight">{Number(marketStatus.last).toLocaleString('en-IN')}</span>
                                    {marketStatus.percentChange && (
                                        <span className={`ml-1 text-xs font-semibold ${parseFloat(marketStatus.percentChange) >= 0 ? 'text-accent-green' : 'text-accent-red'}`}>
                                            {parseFloat(marketStatus.percentChange) >= 0 ? '+' : ''}{marketStatus.percentChange}%
                                        </span>
                                    )}
                                </span>
                            )}
                            {marketStatus.allStates?.length > 1 && (() => {
                                const cm = marketStatus.allStates.find(s => s.market?.includes('Commodity'));
                                return cm ? (
                                    <span className="text-text-secondary">
                                        <span className="text-text-muted text-xs mr-1">{cm.index || 'Commodity'}</span>
                                        <span className={`text-xs font-medium ${cm.status === 'Open' ? 'text-accent-green' : 'text-accent-red'}`}>
                                            {cm.status}
                                        </span>
                                    </span>
                                ) : null;
                            })()}
                        </div>
                    </motion.div>
                )}                <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-10">
                    {MODULE_CARDS.map(({ to, icon: Icon, label, desc, color, bg }) => ( // eslint-disable-line no-unused-vars
                        <Link
                            key={to}
                            to={to}
                            className={`glass-card p-4 border hover:scale-[1.02] transition-all duration-200 group ${bg}`}
                        >
                            <Icon className={`w-6 h-6 ${color} mb-2`} />
                            <p className="font-bold text-text-highlight text-sm">{label}</p>
                            <p className="text-xs text-text-muted mt-0.5">{desc}</p>
                            <ChevronRight className={`w-3 h-3 ${color} mt-2 opacity-0 group-hover:opacity-100 transition-opacity`} />
                        </Link>
                    ))}
                </div>

                {/* Market Movers */}
                <div className="flex items-center justify-between mb-4">
                    <h2 className="text-xl font-bold text-text-highlight">Market Movers</h2>
                    {moversLive && (
                        <span className="flex items-center gap-1.5 text-xs text-accent-green font-medium">
                            <span className="w-2 h-2 bg-accent-green rounded-full animate-pulse" />
                            Live
                        </span>
                    )}
                </div>

                {!movers ? (
                    <div className="flex items-center justify-center py-16">
                        <Loader2 className="w-8 h-8 animate-spin text-accent-purple" />
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        {[
                            { title: 'Top Gainers', icon: TrendingUp, color: 'text-accent-green', data: movers.gainers || [] },
                            { title: 'Top Losers', icon: TrendingDown, color: 'text-accent-red', data: movers.losers || [] },
                            { title: 'Volume Shockers', icon: Zap, color: 'text-accent-yellow', data: movers.volumeShockers || [] },
                        ].map(({ title, icon: Icon, color, data }) => ( // eslint-disable-line no-unused-vars
                            <div key={title} className="glass-card p-4">
                                <h3 className={`font-bold flex items-center gap-2 mb-3 ${color}`}>
                                    <Icon className="w-4 h-4" /> {title}
                                </h3>
                                {data.length === 0
                                    ? <p className="text-text-muted text-sm text-center py-4">No data</p>
                                    : data.slice(0, 7).map(s => (
                                        <StockRow
                                            key={s.symbol}
                                            stock={s}
                                            onClick={() => navigate(`/stock/${s.symbol}`)}
                                        />
                                    ))
                                }
                            </div>
                        ))}
                    </div>
                )}
            </div>
            <PageFooter />
        </div>
    );
}
