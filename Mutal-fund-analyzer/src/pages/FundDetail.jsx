import { useState, useEffect, useMemo } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, TrendingUp, TrendingDown, GitCompare, Calendar, Building2, Shield, Activity, Clock, Target, Zap, Eye, EyeOff, BarChart2, PieChart } from 'lucide-react';
import { getSchemeDetails, getMarketPE } from '../services/mfService';
import NAVChart from '../components/charts/NAVChart';
import ReturnsBars from '../components/charts/ReturnsBars';
import RollingReturnsChart from '../components/charts/RollingReturnsChart';
import FundDNARadar from '../components/charts/FundDNARadar';
import PeerRanking from '../components/fund/PeerRanking';
import CategoryBadge from '../components/ui/CategoryBadge';
import Disclaimer from '../components/ui/Disclaimer';
import AIChat from '../components/ai/LazyAIChat';
import usePageTitle from '../hooks/usePageTitle';
import useAIActions from '../hooks/useAIActions';
import { buildFundDetailContext, buildPeerRankingSnapshots, SUGGESTIONS } from '../services/pageAI';
import useWatchlist from '../hooks/useWatchlist';

function MetricTile({ label, value, unit = '', description, positive, indication }) {
  const [showTip, setShowTip] = useState(false);
  const display = value === null || value === undefined ? '—' : typeof value === 'number' ? `${value > 0 && unit === '%' ? '+' : ''}${value.toFixed(unit === '%' ? 2 : 3)}${unit}` : `${value}${unit}`;
  const color = positive === true ? 'text-metric-excellent' : positive === false ? 'text-metric-bad' : typeof value === 'number' && value > 0 ? 'text-metric-excellent' : typeof value === 'number' && value < 0 ? 'text-metric-bad' : 'text-text-primary';

  const TAG_STYLES = {
    excellent: 'bg-emerald-500/15 text-emerald-400',
    good:      'bg-emerald-500/10 text-emerald-300/90',
    average:   'bg-amber-500/10 text-amber-400',
    below_avg: 'bg-orange-500/10 text-orange-400',
    poor:      'bg-red-500/12 text-red-400',
    info:      'bg-sky-500/10 text-sky-400',
  };

  return (
    <div 
      className="relative bg-bg-card border border-border rounded-xl p-3.5 hover:border-border-hover transition-all group cursor-pointer"
      onMouseEnter={() => setShowTip(true)} 
      onMouseLeave={() => setShowTip(false)}
      onClick={() => setShowTip(!showTip)}
    >
      <div className="flex items-start justify-between mb-1.5">
        <span className="text-[0.65rem] text-text-muted font-semibold uppercase tracking-wider leading-tight">{label}</span>
      </div>
      <div className={`text-lg font-bold ${color}`}>{display}</div>
      {indication && (
        <span className={`text-[0.6rem] font-semibold mt-1.5 inline-block px-1.5 py-0.5 rounded-md ${TAG_STYLES[indication.type] || TAG_STYLES.info}`}>
          {indication.text}
        </span>
      )}
      {showTip && description && (
        <div className="absolute bottom-full left-0 mb-2 w-72 p-3 bg-bg-secondary border border-border rounded-lg shadow-xl z-50 text-[0.7rem] text-text-secondary leading-relaxed animate-fade-in pointer-events-none">
          {description}
        </div>
      )}
    </div>
  );
}

function SectionHeader({ icon: Icon, title, subtitle }) {
  return (
    <div className="flex items-center gap-2 mb-4">
      <Icon className="w-5 h-5 text-accent-amber" />
      <div>
        <h2 className="text-base font-bold text-text-highlight">{title}</h2>
        {subtitle && <p className="text-xs text-text-muted">{subtitle}</p>}
      </div>
    </div>
  );
}

/* ── Qualitative indication labels per metric ─────────────────────────────── */
const INDICATION_RANGES = {
  // Returns — absolute (short-term)
  '1M':  [[-Infinity,0,'Negative','poor'],[0,2,'Modest','average'],[2,5,'Good','good'],[5,Infinity,'Strong','excellent']],
  '3M':  [[-Infinity,0,'Negative','poor'],[0,5,'Modest','average'],[5,10,'Good','good'],[10,Infinity,'Strong','excellent']],
  '6M':  [[-Infinity,0,'Negative','poor'],[0,5,'Modest','average'],[5,15,'Good','good'],[15,Infinity,'Strong','excellent']],
  '1Y':  [[-Infinity,0,'Negative','poor'],[0,10,'Modest','average'],[10,20,'Good','good'],[20,Infinity,'Strong','excellent']],
  // Returns — CAGR (long-term)
  '2Y':  [[-Infinity,0,'Poor','poor'],[0,5,'Below Avg','below_avg'],[5,10,'Average','average'],[10,15,'Good','good'],[15,Infinity,'Strong','excellent']],
  '3Y':  [[-Infinity,0,'Poor','poor'],[0,5,'Below Avg','below_avg'],[5,10,'Average','average'],[10,15,'Good','good'],[15,Infinity,'Excellent','excellent']],
  '5Y':  [[-Infinity,0,'Poor','poor'],[0,8,'Below Avg','below_avg'],[8,12,'Average','average'],[12,15,'Good','good'],[15,Infinity,'Excellent','excellent']],
  sinceInception: [[-Infinity,0,'Poor','poor'],[0,8,'Below Avg','below_avg'],[8,12,'Average','average'],[12,15,'Good','good'],[15,Infinity,'Excellent','excellent']],
  // Risk — volatility (lower = better)
  volatility:   [[0,10,'Low Risk','excellent'],[10,15,'Moderate','good'],[15,25,'High','below_avg'],[25,Infinity,'Very High','poor']],
  volatility3Y: [[0,10,'Low Risk','excellent'],[10,18,'Moderate','good'],[18,25,'High','below_avg'],[25,Infinity,'Very High','poor']],
  // Risk — drawdowns (value passed as positive magnitude)
  maxDrawdown:     [[0,10,'Shallow','excellent'],[10,25,'Moderate','average'],[25,40,'Deep','below_avg'],[40,Infinity,'Severe','poor']],
  currentDrawdown: [[0,5,'Near Peak','excellent'],[5,15,'Moderate','average'],[15,30,'Significant','below_avg'],[30,Infinity,'Deep','poor']],
  // Risk-adjusted ratios
  sharpe:  [[-Infinity,0,'Poor','poor'],[0,0.5,'Below Avg','below_avg'],[0.5,1,'Average','average'],[1,2,'Good','good'],[2,Infinity,'Excellent','excellent']],
  sortino: [[-Infinity,0,'Poor','poor'],[0,0.5,'Below Avg','below_avg'],[0.5,1,'Average','average'],[1,2,'Good','good'],[2,Infinity,'Excellent','excellent']],
  calmar:  [[-Infinity,0,'Poor','poor'],[0,0.3,'Below Avg','below_avg'],[0.3,0.5,'Average','average'],[0.5,1,'Good','good'],[1,Infinity,'Excellent','excellent']],
  // Benchmark metrics
  alpha:            [[-Infinity,-2,'Underperforming','poor'],[-2,0,'Slight Lag','below_avg'],[0,2,'Neutral','average'],[2,5,'Attractive','good'],[5,Infinity,'Excellent','excellent']],
  beta:             [[0,0.7,'Very Defensive','info'],[0.7,0.9,'Defensive','good'],[0.9,1.1,'Market-Like','average'],[1.1,1.3,'Aggressive','below_avg'],[1.3,Infinity,'Very Aggressive','poor']],
  rSquared:         [[0,50,'Low Correlation','below_avg'],[50,70,'Moderate','average'],[70,90,'High','good'],[90,101,'Very High','excellent']],
  treynor:          [[-Infinity,0,'Poor','poor'],[0,5,'Average','average'],[5,10,'Good','good'],[10,Infinity,'Excellent','excellent']],
  informationRatio: [[-Infinity,0,'Underperforming','poor'],[0,0.5,'Average','average'],[0.5,1,'Good','good'],[1,Infinity,'Excellent','excellent']],
  // Consistency
  positiveMonthsPct: [[0,50,'Inconsistent','poor'],[50,55,'Average','average'],[55,65,'Consistent','good'],[65,101,'Very Consistent','excellent']],
  // Cost
  expenseRatio: [[0,0.5,'Very Low','excellent'],[0.5,1,'Low','good'],[1,1.5,'Moderate','average'],[1.5,2,'High','below_avg'],[2,Infinity,'Very High','poor']],
};

function getIndication(key, value) {
  if (value === null || value === undefined) return null;
  const v = typeof value === 'number' ? value : parseFloat(value);
  if (Number.isNaN(v)) return null;
  const ranges = INDICATION_RANGES[key];
  if (!ranges) return null;
  for (const [min, max, text, type] of ranges) {
    if (v >= min && v < max) return { text, type };
  }
  return null;
}

export default function FundDetail() {
  const { code } = useParams();
  const navigate = useNavigate();
  const [scheme, setScheme] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [marketPE, setMarketPE] = useState(null);
  const [peerRankingData, setPeerRankingData] = useState(null);
  const { addToWatchlist, removeFromWatchlist, isWatched } = useWatchlist();
  const watched = isWatched(code);
  const handleAIAction = useAIActions();
  const meta = scheme?.meta || {};
  const navData = scheme?.data || [];
  const m = scheme?.metrics || {};
  const gi = scheme?.growwInfo || {};
  const peerRankingSnapshot = useMemo(() => {
    if (!peerRankingData) return null;
    const snapshots = buildPeerRankingSnapshots({
      schemeCode: code,
      schemeCategory: meta.scheme_category,
      peers: peerRankingData.peers,
      total: peerRankingData.total,
      peerLimit: peerRankingData.peerLimit,
    });
    return snapshots[0] || null;
  }, [code, meta.scheme_category, peerRankingData]);
  const aiContext = buildFundDetailContext({ ...meta, scheme_code: code }, m, gi, { peerRankingSnapshot });

  usePageTitle(scheme?.meta?.scheme_name || `Fund ${code}`);

  useEffect(() => {
    setLoading(true); // eslint-disable-line react-hooks/set-state-in-effect
    setError(null); // eslint-disable-line react-hooks/set-state-in-effect
    getSchemeDetails(code)
      .then(data => { setScheme(data); setLoading(false); })
      .catch(err => { setError(err.message); setLoading(false); });
  }, [code]);

  // Fetch market P/E only after scheme loads and only for equity/hybrid categories
  useEffect(() => {
    if (!scheme) return;
    const cat = (scheme?.meta?.scheme_category || '').toLowerCase();
    const type = (scheme?.meta?.scheme_type || '').toLowerCase();
    const isEquityOrHybrid = /equity|hybrid|elss|balanced|multi.asset|flexi|large|mid|small|contra|value|focus/i.test(cat + ' ' + type);
    if (!isEquityOrHybrid) return;
    getMarketPE().then(pe => { if (pe) setMarketPE(pe); });
  }, [scheme]);

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-12">
        <div className="animate-pulse space-y-6">
          <div className="skeleton h-8 w-96" />
          <div className="skeleton h-4 w-64" />
          <div className="skeleton h-64 w-full" />
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[1,2,3,4,5,6,7,8].map(i => <div key={i} className="skeleton h-24" />)}
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-16 text-center">
        <div className="text-accent-rose text-lg font-semibold mb-2">Failed to load fund</div>
        <p className="text-text-secondary text-sm mb-4">{error}</p>
        <Link to="/" className="text-accent-amber hover:underline text-sm">← Back to Home</Link>
      </div>
    );
  }

  const latestNAV = m.latestNAV || (navData[0] ? parseFloat(navData[0].nav) : null);
  const prevNAV = navData[1] ? parseFloat(navData[1].nav) : null;
  const dailyChange = latestNAV && prevNAV ? latestNAV - prevNAV : null;
  const dailyChangePct = dailyChange && prevNAV ? (dailyChange / prevNAV * 100) : null;
  const isPositive = dailyChangePct && dailyChangePct >= 0;

  return (
    <div className="max-w-6xl mx-auto px-4 py-6">
      {/* Back Button */}
      <button onClick={() => navigate(-1)} className="inline-flex items-center gap-1.5 text-sm text-text-muted hover:text-accent-amber transition-colors mb-6 cursor-pointer">
        <ArrowLeft className="w-4 h-4" /> Back
      </button>

      {/* Fund Header */}
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mb-8">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-2xl sm:text-3xl font-bold text-text-highlight leading-tight">
              {meta.scheme_name || `Scheme ${code}`}
            </h1>
            <div className="flex flex-wrap items-center gap-3 mt-2">
              {meta.fund_house && (
                <span className="flex items-center gap-1 text-sm text-text-secondary">
                  <Building2 className="w-3.5 h-3.5" /> {meta.fund_house}
                </span>
              )}
              {meta.scheme_type && <CategoryBadge schemeType={meta.scheme_type} schemeName={meta.scheme_name || ''} size="md" />}
              {meta.scheme_category && <span className="text-xs text-text-muted bg-bg-surface px-2 py-0.5 rounded">{meta.scheme_category}</span>}
            </div>
          </div>
          <div className="text-left sm:text-right shrink-0">
            <div className="text-xs text-text-muted uppercase tracking-wider mb-1">Latest NAV</div>
            <div className="text-3xl font-bold text-text-highlight">₹{latestNAV ? latestNAV.toFixed(4) : '—'}</div>
            {dailyChangePct !== null && (
              <div className={`flex items-center gap-1 justify-start sm:justify-end mt-1 ${isPositive ? 'text-metric-excellent' : 'text-metric-bad'}`}>
                {isPositive ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
                <span className="text-sm font-semibold">{isPositive ? '+' : ''}{dailyChange?.toFixed(4)} ({isPositive ? '+' : ''}{dailyChangePct?.toFixed(2)}%)</span>
              </div>
            )}
            {m.latestDate && <div className="flex items-center gap-1 text-xs text-text-muted mt-1 justify-start sm:justify-end"><Calendar className="w-3 h-3" /> {m.latestDate}</div>}
          </div>
        </div>
        <div className="flex gap-3 mt-5">
          <Link to={`/compare?codes=${code}`} className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-accent-amber text-bg-primary text-sm font-semibold hover:bg-accent-amber-dim transition-colors">
            <GitCompare className="w-4 h-4" /> Compare This Fund
          </Link>
          <button
            onClick={() => watched ? removeFromWatchlist(code) : addToWatchlist(code, meta.scheme_name)}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl border text-sm font-semibold transition-colors ${
              watched
                ? 'border-accent-teal/30 bg-accent-teal/10 text-accent-teal hover:bg-accent-teal/20'
                : 'border-border text-text-secondary hover:text-text-primary hover:border-border-hover'
            }`}
            aria-label={watched ? 'Remove from watchlist' : 'Add to watchlist'}
          >
            {watched ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            {watched ? 'Watching' : 'Watch'}
          </button>
          <a
            href={`https://www.google.com/search?q=${encodeURIComponent((meta.scheme_name || 'Mutual Fund') + ' portfolio allocation')}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-border text-sm font-semibold text-text-secondary hover:text-accent-indigo hover:border-accent-indigo/30 hover:bg-accent-indigo/5 transition-colors"
            aria-label="Search portfolio allocation & sectors"
          >
            <PieChart className="w-4 h-4" /> Allocation
          </a>
        </div>
      </motion.div>

      {/* NAV Chart */}
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="mb-8">
        <NAVChart navData={navData} marketPE={marketPE} />
      </motion.div>

      {/* ═══ SECTION 1: Returns ═══ */}
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }} className="mb-8">
        <SectionHeader icon={TrendingUp} title="Returns" subtitle="How much has this fund grown? Compare across timeframes." />
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          <MetricTile label="1 Month" value={m['1M']} unit="%" indication={getIndication('1M', m['1M'])} description="Absolute return over the last 30 days. Short-term snapshot — can be noisy." />
          <MetricTile label="3 Months" value={m['3M']} unit="%" indication={getIndication('3M', m['3M'])} description="Absolute return over the last 3 months. Useful to gauge recent momentum." />
          <MetricTile label="6 Months" value={m['6M']} unit="%" indication={getIndication('6M', m['6M'])} description="Absolute return over 6 months. Medium-term trend indicator." />
          <MetricTile label="1 Year" value={m['1Y']} unit="%" indication={getIndication('1Y', m['1Y'])} description="Absolute return over the last 1 year. Most commonly compared period." />
          <MetricTile label="2Y CAGR" value={m['2Y']} unit="%" indication={getIndication('2Y', m['2Y'])} description="Compound Annual Growth Rate over 2 years. Shows annualized growth." />
          <MetricTile label="3Y CAGR" value={m['3Y']} unit="%" indication={getIndication('3Y', m['3Y'])} description="Compound Annual Growth Rate over 3 years. Standard medium-term metric." />
          <MetricTile label="5Y CAGR" value={m['5Y']} unit="%" indication={getIndication('5Y', m['5Y'])} description="Compound Annual Growth Rate over 5 years. Shows long-term wealth creation ability." />
          <MetricTile label="Since Inception" value={m.sinceInception} unit="%" indication={getIndication('sinceInception', m.sinceInception)} description={`CAGR since fund launch${m.inceptionDate ? ` (${m.inceptionDate})` : ''}. Shows the fund's lifetime annualized performance.`} />
        </div>
      </motion.div>

      {/* Returns Bar Chart */}
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="mb-8">
        <div className="bg-bg-card border border-border rounded-xl p-5">
          <h3 className="text-sm font-semibold text-text-secondary mb-4">Trailing Returns Visualization</h3>
          <ReturnsBars metrics={m} height={220} />
        </div>
      </motion.div>

      {/* Rolling Returns Chart */}
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.22 }} className="mb-8">
        <RollingReturnsChart navData={navData} />
      </motion.div>

      {/* ═══ Peer Ranking ═══ */}
      {meta.scheme_category && (
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.24 }} className="mb-8">
          <PeerRanking
            schemeCode={code}
            metrics={m}
            schemeName={meta.scheme_name}
            schemeCategory={meta.scheme_category}
            onRankingDataChange={setPeerRankingData}
          />
        </motion.div>
      )}

      {/* ═══ Fund DNA Radar ═══ */}
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.245 }} className="mb-8">
        <FundDNARadar
          funds={[{
            name: meta.scheme_name,
            code: code,
            color: '#f59e0b',
            metrics: { ...m, expenseRatio: m.expenseRatio ?? gi.expenseRatio },
          }]}
        />
      </motion.div>

      {/* ═══ SECTION 2: Risk Metrics ═══ */}
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }} className="mb-8">
        <SectionHeader icon={Shield} title="Risk Metrics" subtitle="How risky is this fund? These numbers measure downside potential." />
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          <MetricTile label="Volatility (1Y)" value={m.volatility} unit="%" indication={getIndication('volatility', m.volatility)} description="Annualized standard deviation of daily returns over 1 year. Higher = more unpredictable NAV movements. A fund with 15% vol can swing ±15% from its mean in a year." positive={m.volatility !== undefined ? m.volatility < 15 : undefined} />
          <MetricTile label="Volatility (3Y)" value={m.volatility3Y} unit="%" indication={getIndication('volatility3Y', m.volatility3Y)} description="Annualized standard deviation over 3 years. Longer window = more stable estimate. Compare with 1Y volatility to see if risk is increasing or decreasing." positive={m.volatility3Y !== undefined ? m.volatility3Y < 18 : undefined} />
          <MetricTile label="Max Drawdown" value={m.maxDrawdown ? -m.maxDrawdown : null} unit="%" indication={getIndication('maxDrawdown', m.maxDrawdown)} description="Worst peak-to-trough fall in the fund's entire history. If MDD is -40%, an investor at the worst time would have seen ₹1L become ₹60K before recovery." />
          <MetricTile label="Current Drawdown" value={m.currentDrawdown ? -m.currentDrawdown : null} unit="%" indication={getIndication('currentDrawdown', m.currentDrawdown)} description={`How far the current NAV is from the All-Time High${m.ath ? ` (₹${m.ath})` : ''}. 0% means the fund is at its peak. Larger = more recovery needed.`} />
          <MetricTile label="Best Day (1Y)" value={m.bestDay} unit="%" description="Largest single-day gain in the past year. Shows upside spike potential." />
          <MetricTile label="Worst Day (1Y)" value={m.worstDay} unit="%" description="Largest single-day loss in the past year. Shows downside shock risk." />
          <MetricTile label="Best Month" value={m.bestMonth} unit="%" description="Best calendar month return since inception. Shows upside potential in a single month." />
          <MetricTile label="Worst Month" value={m.worstMonth} unit="%" description="Worst calendar month return since inception. Your worst-case monthly loss historically." />
        </div>
      </motion.div>

      {/* ═══ SECTION 3: Risk-Adjusted Returns ═══ */}
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }} className="mb-8">
        <SectionHeader icon={Target} title="Risk-Adjusted Ratios" subtitle="The real question: are you getting enough return for the risk you're taking?" />
        <div className="bg-bg-surface/50 border border-border rounded-xl p-4 mb-4">
          <p className="text-xs text-text-secondary leading-relaxed">
            <strong className="text-accent-amber">Why this matters:</strong> A fund returning 20% with 30% volatility is NOT better than one returning 12% with 8% volatility.
            Risk-adjusted ratios normalize returns by risk, so you can compare apples to apples. All ratios use 6.5% as the risk-free rate (approximate 91-day T-Bill yield).
          </p>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          <MetricTile label="Sharpe Ratio" value={m.sharpe} indication={getIndication('sharpe', m.sharpe)} description="(Return − Risk-Free Rate) ÷ Volatility. Measures excess return per unit of TOTAL risk. >1 is good, >2 is excellent, <0 means you'd have been better off in a savings account." positive={m.sharpe !== undefined ? m.sharpe > 0.5 : undefined} />
          <MetricTile label="Sortino Ratio" value={m.sortino} indication={getIndication('sortino', m.sortino)} description="Like Sharpe, but only penalizes DOWNSIDE volatility (bad days). Ignores upside swings. More relevant if you're loss-averse. Higher = better." positive={m.sortino !== undefined ? m.sortino > 0.5 : undefined} />
          <MetricTile label="Calmar Ratio" value={m.calmar} indication={getIndication('calmar', m.calmar)} description="3Y CAGR ÷ Max Drawdown. Measures return per unit of worst-case loss. Higher = better recovery from crashes. >0.5 is decent for equity funds." positive={m.calmar !== undefined ? m.calmar > 0.3 : undefined} />
          <MetricTile label="Avg Daily Return" value={m.avgDailyReturn} unit="%" description="Average daily NAV change over 1 year. Tiny number but compounds over 252 trading days. Positive = wealth is growing on average." />
        </div>
      </motion.div>

      {/* ═══ SECTION 3b: Benchmark Comparison (equity/hybrid only) ═══ */}
      {m.alpha !== undefined && (
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.32 }} className="mb-8">
          <SectionHeader icon={BarChart2} title="Benchmark Comparison" subtitle="How does this fund perform vs. Nifty 50 Index? Alpha, Beta & more." />
          <div className="bg-bg-surface/50 border border-border rounded-xl p-4 mb-4">
            <p className="text-xs text-text-secondary leading-relaxed">
              <strong className="text-accent-amber">What is this?</strong> These metrics compare the fund against the <strong className="text-text-primary">UTI Nifty 50 Index Fund</strong> (passive benchmark).
              <strong className="text-accent-teal"> Alpha</strong> = excess return over benchmark after adjusting for risk.
              <strong className="text-accent-indigo"> Beta</strong> = sensitivity to market moves (1 = moves with market, &lt;1 = defensive, &gt;1 = aggressive).
              <strong className="text-accent-amber"> R²</strong> = how much of the fund's movement is explained by the market.
            </p>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-3 gap-3">
            <MetricTile label="Alpha (1Y)" value={m.alpha} unit="%" indication={getIndication('alpha', m.alpha)} description="Annualized excess return over the benchmark after adjusting for Beta risk. Positive alpha = fund manager is adding value. Negative = underperforming on a risk-adjusted basis. >2% is considered strong." positive={m.alpha !== undefined ? m.alpha > 0 : undefined} />
            <MetricTile label="Beta" value={m.beta} indication={getIndication('beta', m.beta)} description="Measures fund's sensitivity to benchmark moves. Beta=1 means it moves in lockstep with the market. Beta<1 = less volatile (defensive). Beta>1 = amplifies market moves (aggressive). Most diversified equity funds are 0.7–1.1." positive={m.beta !== undefined ? m.beta <= 1.0 : undefined} />
            <MetricTile label="R-Squared" value={m.rSquared} unit="%" indication={getIndication('rSquared', m.rSquared)} description="How much of the fund's return variation is explained by the benchmark (0–100%). R²>80% means the fund closely tracks the market — Alpha/Beta are reliable. R²<50% means the fund moves independently — take Alpha/Beta with a grain of salt." positive={m.rSquared !== undefined ? m.rSquared > 70 : undefined} />
            <MetricTile label="Treynor Ratio" value={m.treynor} indication={getIndication('treynor', m.treynor)} description="(Fund Return − Risk-Free) ÷ Beta. Like Sharpe ratio but uses systematic risk (Beta) instead of total risk (volatility). Higher = better return per unit of market risk. Compare across funds with similar Beta." positive={m.treynor !== undefined ? m.treynor > 0 : undefined} />
            <MetricTile label="Info Ratio" value={m.informationRatio} indication={getIndication('informationRatio', m.informationRatio)} description="(Fund Return − Benchmark Return) ÷ Tracking Error. Measures consistency of outperformance. >0.5 is good, >1.0 is exceptional. Negative means the fund consistently underperforms the benchmark." positive={m.informationRatio !== undefined ? m.informationRatio > 0 : undefined} />
            <MetricTile label="Benchmark 1Y" value={m.benchmarkReturn1Y} unit="%" indication={getIndication('1Y', m.benchmarkReturn1Y)} description="The Nifty 50 Index Fund's 1-year return over the same period. Compare with this fund's 1Y return to see raw outperformance/underperformance before risk adjustment." />
          </div>

          {/* Market Valuation Context */}
          {marketPE && (
            <>
              <div className="flex items-center gap-2 mt-6 mb-3">
                <span className="text-xs font-bold text-text-secondary uppercase tracking-wider">Market Valuation Context (Nifty 50)</span>
                <span className="text-[0.6rem] text-text-muted">as of {marketPE.asOf}</span>
              </div>
              <div className="bg-bg-surface/30 border border-border/50 rounded-xl p-3 mb-3">
                <p className="text-xs text-text-secondary leading-relaxed">
                  <strong className="text-accent-amber">Why this matters:</strong> The market P/E shows whether the broader market is cheap or expensive right now.
                  A high market P/E means you're paying more for each rupee of earnings — historically, markets with P/E &gt;26 have delivered lower forward returns.
                  Fund performance is directly affected by market valuation cycles.
                </p>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <MetricTile
                  label="Nifty 50 P/E"
                  value={marketPE.pe}
                  description={`Price-to-Earnings ratio of Nifty 50. Current zone: ${marketPE.zoneLabel}. Historical avg ~22x (post-Apr 2021 consolidated basis). Below 18 = undervalued, 22–26 = elevated, >26 = expensive.`}
                  indication={{ text: marketPE.zoneLabel, type: marketPE.zone === 'cheap' ? 'excellent' : marketPE.zone === 'fair' ? 'good' : marketPE.zone === 'elevated' ? 'average' : 'poor' }}
                />
                <MetricTile
                  label="Nifty 50 P/B"
                  value={marketPE.pb}
                  description="Price-to-Book ratio of Nifty 50. Measures how much investors pay vs. the book value of assets. Above 4x is historically expensive for India."
                />
                <MetricTile
                  label="Nifty 50 Div Yield"
                  value={marketPE.dy}
                  unit="%"
                  description="Dividend Yield of Nifty 50. Higher DY often indicates cheaper valuations. Below 1% with high P/E is a cautionary signal."
                />
              </div>
            </>
          )}
        </motion.div>
      )}

      {/* ═══ SECTION 3c: Portfolio Characteristics ═══ */}
      {(gi.holdings?.length > 0 || gi.top5HoldingsPct) && (
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.33 }} className="mb-8">
          <SectionHeader icon={PieChart} title="Portfolio Characteristics" subtitle="Top holdings concentration from latest portfolio disclosure." />
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
            {gi.top5HoldingsPct && <MetricTile label="Top 5 Holdings" value={gi.top5HoldingsPct} unit="%" description="Percentage of the portfolio invested in the top 5 stocks/instruments. Higher = more concentrated risk." />}
            {gi.top10HoldingsPct && <MetricTile label="Top 10 Holdings" value={gi.top10HoldingsPct} unit="%" description="Percentage of the portfolio invested in the top 10 stocks/instruments." />}
            {gi.growwRating && <MetricTile label="Groww Rating" value={`${gi.growwRating} / 5`} description="Groww's proprietary fund rating based on returns, risk, and consistency." />}
            {gi.riskRating && <MetricTile label="Risk Level" value={gi.riskRating} description="Risk classification of the fund based on its portfolio composition and historical volatility." />}
          </div>
          {/* Top Holdings Table */}
          {gi.holdings?.length > 0 && (
            <div className="bg-bg-card border border-border rounded-xl overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border/50">
                    <th className="px-5 py-2.5 text-left text-[0.65rem] text-text-muted font-semibold uppercase tracking-wider">#</th>
                    <th className="px-5 py-2.5 text-left text-[0.65rem] text-text-muted font-semibold uppercase tracking-wider">Holding</th>
                    {gi.holdings[0]?.sector && <th className="px-5 py-2.5 text-left text-[0.65rem] text-text-muted font-semibold uppercase tracking-wider hidden sm:table-cell">Sector</th>}
                    <th className="px-5 py-2.5 text-right text-[0.65rem] text-text-muted font-semibold uppercase tracking-wider">Weight</th>
                  </tr>
                </thead>
                <tbody>
                  {gi.holdings.slice(0, 10).map((h, i) => (
                    <tr key={i} className="border-t border-border/30">
                      <td className="px-5 py-2 text-text-muted text-xs">{i + 1}</td>
                      <td className="px-5 py-2 text-text-primary font-medium">{h.name}</td>
                      {h.sector && <td className="px-5 py-2 text-text-secondary text-xs hidden sm:table-cell">{h.sector}</td>}
                      <td className="px-5 py-2 text-right text-text-highlight font-mono">{parseFloat(h.pct).toFixed(2)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </motion.div>
      )}

      {/* ═══ SECTION 4: Consistency ═══ */}
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 }} className="mb-8">
        <SectionHeader icon={Activity} title="Consistency & Behaviour" subtitle="How reliable is this fund? Consistency matters more than occasional highs." />
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          <MetricTile label="Positive Months" value={m.positiveMonthsPct} unit="%" indication={getIndication('positiveMonthsPct', m.positiveMonthsPct)} description={`Percentage of months with positive returns${m.totalMonths ? ` (out of ${m.totalMonths} months)` : ''}. Higher = more consistent. Equity funds typically have 55-65% positive months.`} positive={m.positiveMonthsPct !== undefined ? m.positiveMonthsPct > 55 : undefined} />
          <MetricTile label="Avg Monthly Return" value={m.avgMonthlyReturn} unit="%" description="Average return per calendar month since inception. Positive = net growth over time." />
          <MetricTile label="All-Time High" value={m.ath} description="Highest NAV ever recorded. Shows peak wealth point. Compare with current NAV." />
          <MetricTile label="Current NAV" value={latestNAV ? parseFloat(latestNAV.toFixed(4)) : null} description="Latest Net Asset Value per unit." />
        </div>
      </motion.div>

      {/* ═══ SECTION 4b: Cost & Expense ═══ */}
      {(m.expenseRatio !== undefined || gi.aum) && (
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.37 }} className="mb-8">
          <SectionHeader icon={Zap} title="Cost & Size" subtitle="How much does it cost to hold? How big is the fund?" />
          <div className="bg-bg-surface/50 border border-border rounded-xl p-4 mb-4">
            <p className="text-xs text-text-secondary leading-relaxed">
              <strong className="text-accent-amber">Total Expense Ratio (TER)</strong> is the annual fee charged by the fund. Lower TER = more of your returns stay with you.
              Direct plans always have lower TER than Regular plans. <strong className="text-accent-teal">AUM</strong> (Assets Under Management) shows fund size — very large AUM in small-cap funds can limit agility.
            </p>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            <MetricTile label="Expense Ratio (TER)" value={m.expenseRatio} unit="%" indication={getIndication('expenseRatio', m.expenseRatio)} description="Total Expense Ratio — the annual cost of holding this fund. Includes management fee, admin charges, and distribution costs. Deducted daily from NAV. Direct plans have 0.5-1.5% lower TER than Regular plans." positive={m.expenseRatio !== undefined ? m.expenseRatio < 1 : undefined} />
            <MetricTile label="AUM" value={gi.aum ? `₹${gi.aum.toLocaleString('en-IN', { maximumFractionDigits: 0 })} Cr` : null} description="Assets Under Management in Crores (₹). Larger AUM = more investor trust. But very high AUM in small-cap funds can limit the manager's ability to enter/exit positions quickly." />
            {gi.fundManager && <MetricTile label="Fund Manager" value={gi.fundManager} description="The portfolio manager responsible for investment decisions. Experienced managers with consistent track records are preferred." />}
            {gi.exitLoad && <MetricTile label="Exit Load" value={gi.exitLoad} description="Fee charged when you redeem units before a specified period. Usually 1% if redeemed within 1 year for equity funds." />}
            {gi.minInvestment && <MetricTile label="Min Investment" value={`₹${Number(gi.minInvestment).toLocaleString('en-IN')}`} description="Minimum lumpsum investment amount required." />}
            {gi.minSIP && <MetricTile label="Min SIP" value={`₹${Number(gi.minSIP).toLocaleString('en-IN')}`} description="Minimum Systematic Investment Plan amount per instalment." />}
          </div>
        </motion.div>
      )}

      {/* ═══ SECTION 5: Fund Info ═══ */}
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 }} className="mb-8">
        <SectionHeader icon={Clock} title="Fund Information" subtitle="Basic details — when was it launched, how much history is available?" />
        <div className="bg-bg-card border border-border rounded-xl overflow-hidden">
          <table className="w-full text-sm">
            <tbody>
              {[
                ['Scheme Name', meta.scheme_name],
                ['Fund House / AMC', meta.fund_house],
                ['Scheme Type', meta.scheme_type],
                ['SEBI Category', meta.scheme_category],
                ['Scheme Code', code],
                ['Fund Age', m.fundAgeYears ? `${m.fundAgeYears} years` : '—'],
                ['Inception Date', m.inceptionDate || gi.launchDate || '—'],
                ['Expense Ratio (TER)', m.expenseRatio !== undefined ? `${m.expenseRatio}%` : '—'],
                ['AUM', gi.aum ? `₹${gi.aum.toLocaleString('en-IN', { maximumFractionDigits: 0 })} Cr` : '—'],
                ['Fund Manager', gi.fundManager || '—'],
                ['Exit Load', gi.exitLoad || '—'],
                ['Benchmark', gi.benchmark || '—'],
                ['Risk Rating', gi.riskRating || '—'],
                ['NAV Data Points', m.dataPoints ? m.dataPoints.toLocaleString() : navData.length ? navData.length.toLocaleString() : '—'],
                ['All-Time High NAV', m.ath ? `₹${m.ath}` : '—'],
              ].map(([label, value]) => (
                <tr key={label} className="border-t border-border/50 first:border-0">
                  <td className="px-5 py-3 text-text-muted font-medium w-48">{label}</td>
                  <td className="px-5 py-3 text-text-primary">{value || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </motion.div>

      {/* ═══ Educational Note ═══ */}
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.45 }} className="mb-6">
        <div className="bg-gradient-to-r from-accent-amber/5 via-transparent to-accent-teal/5 border border-accent-amber/10 rounded-xl p-5">
          <div className="flex items-center gap-2 mb-3">
            <Zap className="w-5 h-5 text-accent-amber" />
            <h3 className="text-sm font-bold text-text-highlight">How to Read These Numbers</h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs text-text-secondary leading-relaxed">
            <div>
              <p className="mb-2"><strong className="text-text-primary">We show data. We don't give advice.</strong> FundLens is not a rating agency. Green doesn't mean "buy" and red doesn't mean "sell".</p>
              <p className="mb-2"><strong className="text-accent-amber">Returns</strong> tell you how much the fund grew. <strong className="text-accent-teal">Risk metrics</strong> tell you how bumpy the ride was. <strong className="text-accent-indigo">Ratios</strong> combine both — more useful than either alone.</p>
            </div>
            <div>
              <p className="mb-2"><strong className="text-text-primary">Compare within the same category.</strong> A large-cap fund and a small-cap fund have completely different risk profiles. Comparing their Sharpe ratios cross-category is misleading.</p>
              <p><strong className="text-text-primary">Past performance ≠ future returns.</strong> All numbers here are backwards-looking. Use them to understand behaviour patterns, not to predict the future.</p>
            </div>
          </div>
        </div>
      </motion.div>

      {/* Disclaimer */}
      <Disclaimer />

      {/* AI Chat */}
      <AIChat
        context={aiContext}
        suggestions={SUGGESTIONS.fundDetail}
        pageName={meta.scheme_name?.split(' ').slice(0, 3).join(' ') || 'Fund'}
        pageId="fund-detail"
        onAction={handleAIAction}
      />
    </div>
  );
}
