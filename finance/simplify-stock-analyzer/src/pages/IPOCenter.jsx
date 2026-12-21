import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, TrendingUp, Clock, CheckCircle, Calendar, Loader2, AlertCircle, ExternalLink, Lock } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import PageFooter from '../components/ui/PageFooter';

function StatusBadge({ status }) {
    const map = {
        open: { label: '🟢 Open', cls: 'bg-accent-green/15 text-accent-green border-accent-green/30' },
        upcoming: { label: '🔵 Upcoming', cls: 'bg-accent-cyan/15 text-accent-cyan border-accent-cyan/30' },
        closed: { label: '🔴 Closed', cls: 'bg-accent-red/15 text-accent-red border-accent-red/30' },
    };
    const { label, cls } = map[status?.toLowerCase()] || map['closed'];
    return <span className={`text-xs px-2 py-0.5 rounded-full border font-medium ${cls}`}>{label}</span>;
}

function IPOCard({ ipo, delay }) {
    const { companyName, status, issuePrice, lotSize, subscriptionRates, listingDate, endDate, sector } = ipo;
    const totalSub = subscriptionRates?.total ? `${Number(subscriptionRates.total).toFixed(2)}x` : null;

    return (
        <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: delay * 0.05 }}
            className="glass-card p-5 hover:border-accent-purple/40 transition-all duration-200"
        >
            <div className="flex items-start justify-between gap-2 mb-3">
                <h3 className="font-bold text-text-highlight leading-tight">{companyName}</h3>
                <StatusBadge status={status} />
            </div>

            {sector && <p className="text-xs text-text-muted mb-3">{sector}</p>}

            <div className="grid grid-cols-2 gap-3 text-sm mb-4">
                <div className="bg-bg-primary/60 rounded-lg p-2.5">
                    <p className="text-xs text-text-muted">Price Band</p>
                    <p className="font-semibold text-text-primary">
                        {issuePrice ? `₹${issuePrice}` : '—'}
                    </p>
                </div>
                <div className="bg-bg-primary/60 rounded-lg p-2.5">
                    <p className="text-xs text-text-muted">Lot Size</p>
                    <p className="font-semibold text-text-primary">{lotSize ?? '—'} shares</p>
                </div>
                {totalSub && (
                    <div className="bg-bg-primary/60 rounded-lg p-2.5">
                        <p className="text-xs text-text-muted">Subscription</p>
                        <p className={`font-semibold ${parseFloat(totalSub) >= 1 ? 'text-accent-green' : 'text-accent-red'}`}>{totalSub}</p>
                    </div>
                )}
                {(listingDate || endDate) && (
                    <div className="bg-bg-primary/60 rounded-lg p-2.5">
                        <p className="text-xs text-text-muted">{listingDate ? 'Listing' : 'Closes'}</p>
                        <p className="font-semibold text-text-primary">{listingDate || endDate}</p>
                    </div>
                )}
            </div>

            {/* Plain English explanation */}
            <div className="text-xs text-text-secondary bg-bg-card-hover/50 rounded-lg p-3">
                {status?.toLowerCase() === 'open'
                    ? `📌 This IPO is currently open. You need at least ${lotSize ? `${lotSize} shares` : 'one lot'} to apply${issuePrice ? ` at ₹${issuePrice}` : ''}.`
                    : status?.toLowerCase() === 'upcoming'
                        ? `⏳ Coming soon. Watch this when it opens to evaluate subscription.`
                        : `📋 IPO has closed. Check the listing date for how it performed on debut.`
                }
            </div>
        </motion.div>
    );
}

const TABS = [
    { key: 'open', label: 'Open Now', icon: <TrendingUp className="w-4 h-4" /> },
    { key: 'upcoming', label: 'Upcoming', icon: <Clock className="w-4 h-4" /> },
    { key: 'closed', label: 'Recently Closed', icon: <CheckCircle className="w-4 h-4" /> },
];

export default function IPOCenter() {
    const navigate = useNavigate();
    const { isAdmin } = useAuth();
    const [tab, setTab] = useState('open');
    const [data, setData] = useState({});
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);

    useEffect(() => {
        if (!isAdmin) return;
        if (data[tab]) return; // cached
        setLoading(true); setError(null);
        fetch(`/api/ipo?view=${tab}`, { signal: AbortSignal.timeout(12000) })
            .then(r => r.json())
            .then(json => {
                if (!json.success) throw new Error(json.error);
                const raw = json.data?.result || json.data || {};
                // Groww groups IPOs: { open: [...], upcoming: [...], closed: [...] }
                const ipos = raw[tab] || raw.data?.[tab] || [];
                setData(prev => ({ ...prev, [tab]: Array.isArray(ipos) ? ipos : [] }));
            })
            .catch(e => setError(e.message))
            .finally(() => setLoading(false));
    }, [tab, isAdmin]);

    const currentList = data[tab] || [];

    return (
        <div className="min-h-screen bg-bg-primary text-text-primary px-4 md:px-8 py-8 max-w-5xl mx-auto">
            <div className="flex items-center gap-4 mb-8">
                <button onClick={() => navigate('/')} className="p-2 rounded-lg hover:bg-bg-card transition-colors">
                    <ArrowLeft className="w-5 h-5 text-text-muted" />
                </button>
                <div>
                    <h1 className="text-2xl font-bold text-text-highlight flex items-center gap-2">
                        <Calendar className="w-6 h-6 text-accent-orange" /> IPO Center
                    </h1>
                    <p className="text-sm text-text-muted mt-0.5">Track open, upcoming and recently closed IPOs — explained in plain English</p>
                </div>
            </div>

            {!isAdmin ? (
                <div className="glass-card p-8 text-center">
                    <Lock className="w-10 h-10 mx-auto mb-3 text-accent-orange opacity-50" />
                    <h2 className="text-lg font-bold text-text-primary mb-2">Admin feature</h2>
                    <p className="text-text-muted text-sm">IPO tracking is powered by Groww MCP and is available to admin users only.</p>
                </div>
            ) : (
            <>

            {/* Tabs */}
            <div className="flex gap-2 mb-6 bg-bg-card p-1 rounded-xl w-fit">
                {TABS.map(t => (
                    <button
                        key={t.key}
                        onClick={() => setTab(t.key)}
                        className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${tab === t.key ? 'bg-accent-purple text-white' : 'text-text-secondary hover:text-text-primary'
                            }`}
                    >
                        {t.icon}{t.label}
                    </button>
                ))}
            </div>

            {/* Plain English Banner */}
            <div className="mb-6 p-4 bg-accent-cyan/5 border border-accent-cyan/20 rounded-xl text-sm text-text-secondary">
                💡 <strong className="text-text-primary">What is an IPO?</strong> A company selling its shares to the public for the first time. High subscription (10x+) means strong demand — but that doesn't always mean a good long-term investment.
            </div>

            {loading && (
                <div className="flex items-center justify-center py-20 gap-3">
                    <Loader2 className="w-8 h-8 animate-spin text-accent-purple" />
                    <p className="text-text-muted">Loading IPOs…</p>
                </div>
            )}

            {error && (
                <div className="flex items-center gap-3 p-4 bg-accent-red/10 border border-accent-red/30 rounded-xl text-accent-red">
                    <AlertCircle className="w-5 h-5 flex-shrink-0" />
                    <p className="text-sm">{error}</p>
                </div>
            )}

            {!loading && !error && currentList.length === 0 && (
                <div className="text-center py-20 text-text-muted">
                    <Calendar className="w-12 h-12 mx-auto mb-4 opacity-30" />
                    <p>No {tab} IPOs at the moment</p>
                </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {currentList.map((ipo, i) => (
                    <IPOCard key={ipo.companyName || i} ipo={ipo} delay={i} />
                ))}
            </div>
            </>
            )}
            <PageFooter />
        </div>
    );
}
