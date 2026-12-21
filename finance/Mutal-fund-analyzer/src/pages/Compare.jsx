import { useState, useEffect, useCallback, useRef, useMemo, lazy, Suspense } from 'react';
import { useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Search, X, Plus, AlertTriangle, BarChart3, Download } from 'lucide-react';
import { getSchemeDetails, searchSchemes, batchCompare } from '../services/mfService';
import { exportToPDF } from '../utils/pdfExport';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from 'recharts';
import Disclaimer from '../components/ui/Disclaimer';
import { parseDate, formatDate, formatDateShort } from '../utils/dateUtils';
import useSearchSchemes from '../hooks/useSearchSchemes';
import usePageTitle from '../hooks/usePageTitle';
import useAIActions from '../hooks/useAIActions';
import AIChat from '../components/ai/LazyAIChat';
import { buildCompareContext, SUGGESTIONS } from '../services/pageAI';

const FUND_COLORS = ['#f59e0b', '#14b8a6', '#6366f1', '#f43f5e', '#22c55e'];

const PERIODS = [
  { key: '1M', days: 30 },
  { key: '3M', days: 91 },
  { key: '6M', days: 182 },
  { key: '1Y', days: 365 },
  { key: '3Y', days: 1095 },
  { key: '5Y', days: 1825 },
  { key: 'Max', days: Infinity },
];

const CompareInsights = lazy(() => import('../components/compare/CompareInsights'));
const FundDNARadar = lazy(() => import('../components/charts/FundDNARadar'));
const HoldingsOverlap = lazy(() => import('../components/compare/HoldingsOverlap'));
const FundInfoComparison = lazy(() => import('../components/compare/FundInfoComparison'));
const ProsConsComparison = lazy(() => import('../components/compare/ProsConsComparison'));
const SIPReturnsComparison = lazy(() => import('../components/compare/SIPReturnsComparison'));
const SectorAllocationComparison = lazy(() => import('../components/compare/SectorAllocationComparison'));
const YearWiseReturns = lazy(() => import('../components/compare/YearWiseReturns'));
const GrowthComparison = lazy(() => import('../components/compare/GrowthComparison'));
const RollingReturnsComparison = lazy(() => import('../components/compare/RollingReturnsComparison'));
const PopularComparisons = lazy(() => import('../components/compare/PopularComparisons'));

function SectionFallback({ className = 'h-32', label = 'Loading section…' }) {
  return (
    <div className={`bg-bg-card border border-border rounded-xl px-4 py-6 text-sm text-text-muted animate-pulse ${className}`}>
      {label}
    </div>
  );
}

function LazySection({ children, className, label, eager = false }) {
  const hostRef = useRef(null);
  const [visible, setVisible] = useState(() => eager || typeof IntersectionObserver === 'undefined');

  useEffect(() => {
    if (visible) return;
    const el = hostRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some(e => e.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '350px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [visible]);

  return (
    <div ref={hostRef}>
      {visible ? (
        <Suspense fallback={<SectionFallback className={className} label={label} />}>
          {children}
        </Suspense>
      ) : (
        <SectionFallback className={className} label={label} />
      )}
    </div>
  );
}

export default function Compare() {
  usePageTitle('Compare Funds');

  const [searchParams, setSearchParams] = useSearchParams();
  const [funds, setFunds] = useState([]); // Array of { code, data, meta, metrics, color }
  const [loading, setLoading] = useState(false);
  const [chartPeriod, setChartPeriod] = useState('1Y');
  const [highlightIdx, setHighlightIdx] = useState(-1);
  const [exporting, setExporting] = useState(false);
  const searchDropdownRef = useRef(null);
  const exportRef = useRef(null);

  // Use shared search hook instead of duplicated debounce logic
  const { query: searchQuery, setQuery: setSearchQuery, results: searchResults, searching, clearSearch } = useSearchSchemes();

  // Ref to track funds for stable callbacks (fixes stale closure)
  const fundsRef = useRef(funds);
  fundsRef.current = funds;

  // Reset highlight when results change
  // Reset highlight when results change — intentional UI reset
  useEffect(() => { setHighlightIdx(-1); }, [searchResults]); // eslint-disable-line react-hooks/set-state-in-effect

  // Click outside to close search dropdown
  useEffect(() => {
    function handleClick(e) {
      if (searchDropdownRef.current && !searchDropdownRef.current.contains(e.target)) {
        clearSearch();
      }
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [clearSearch]);

  const pendingCodes = useRef(new Set()); // Track codes to prevent duplicate rapid adds

  const addFund = useCallback(async (code, colorIdx) => {
    if (fundsRef.current.find(f => String(f.code) === String(code))) return;
    if (pendingCodes.current.has(String(code))) return;
    if (fundsRef.current.length >= 5) return;

    pendingCodes.current.add(String(code));

    setLoading(true);
    try {
      const data = await getSchemeDetails(code);
      setFunds(prev => {
        if (prev.find(f => String(f.code) === String(code))) return prev;
        const usedColors = new Set(prev.map(f => f.color));
        const nextColor = colorIdx !== undefined
          ? FUND_COLORS[colorIdx % FUND_COLORS.length]
          : (FUND_COLORS.find(c => !usedColors.has(c)) || FUND_COLORS[prev.length % FUND_COLORS.length]);
        return [...prev, {
          code,
          ...data,
          color: nextColor,
        }];
      });
      // Update URL
      setSearchParams(prev => {
        const existing = (prev.get('codes') || '').split(',').filter(Boolean);
        if (!existing.includes(String(code))) existing.push(String(code));
        prev.set('codes', existing.join(','));
        return prev;
      });
    } catch (err) {
      console.error('Add fund failed:', err);
    } finally {
      pendingCodes.current.delete(String(code));
      setLoading(false);
    }
    clearSearch();
  }, [setSearchParams, clearSearch]);

  // Handle AI-triggered actions — Compare-specific handler for in-page fund loading
  const compareActionHandler = useCallback(async (action) => {
    if (action.type === 'compare' && Array.isArray(action.funds)) {
      setFunds([]);
      pendingCodes.current.clear();
      setSearchParams({});
      for (const fundName of action.funds.slice(0, 5)) {
        try {
          const results = await searchSchemes(fundName);
          if (results.length > 0) {
            await addFund(results[0].schemeCode);
          }
        } catch (e) { console.error('AI compare: search failed for', fundName, e); }
      }
      return true; // handled
    }
    return false;
  }, [addFund, setSearchParams]);

  const handleAIAction = useAIActions(compareActionHandler);

  const handleKeyDown = useCallback((e) => {
    if (e.key === 'Escape') {
      clearSearch();
      return;
    }
    if (!searchResults.length) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightIdx(prev => (prev + 1) % searchResults.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightIdx(prev => (prev - 1 + searchResults.length) % searchResults.length);
    } else if (e.key === 'Enter' && highlightIdx >= 0 && highlightIdx < searchResults.length) {
      e.preventDefault();
      addFund(searchResults[highlightIdx].schemeCode);
    }
  }, [searchResults, highlightIdx, clearSearch, addFund]);

  const showDropdown = searchResults.length > 0 || searching || (searchQuery.length >= 2 && !searching && searchResults.length === 0);

  const urlCodesParam = searchParams.get('codes') || '';

  // Sync funds state with URL ?codes= (supports initial load, PopularComparisons links, StrictMode, and Back/Forward)
  useEffect(() => {
    const urlCodes = [...new Set(urlCodesParam.split(',').map(c => c.trim()).filter(Boolean))].slice(0, 5);
    const urlSet = new Set(urlCodes);

    setFunds(prev => {
      const next = prev.filter(f => urlSet.has(String(f.code)));
      return next.length === prev.length ? prev : next;
    });

    if (urlCodes.length === 0) return;

    const pending = pendingCodes.current;
    const missing = urlCodes.filter(
      c => !fundsRef.current.some(f => String(f.code) === c) && !pending.has(c)
    );
    if (missing.length === 0) return;

    let cancelled = false;
    missing.forEach(c => pending.add(c));
    setLoading(true);

    batchCompare(missing)
      .then(results => {
        if (cancelled) return;
        const byCode = new Map(
          (results || [])
            .filter(r => r && !r.error)
            .map(r => [String(r.schemeCode || r.meta?.scheme_code || ''), r])
        );
        setFunds(prev => {
          const existing = new Set(prev.map(f => String(f.code)));
          const usedColors = new Set(prev.map(f => f.color));
          const added = [];
          urlCodes.forEach((code) => {
            if (existing.has(code)) return;
            const data = byCode.get(code);
            if (!data) return;
            const nextColor = FUND_COLORS.find(c => !usedColors.has(c)) || FUND_COLORS[(prev.length + added.length) % FUND_COLORS.length];
            usedColors.add(nextColor);
            added.push({
              code,
              ...data,
              color: nextColor,
            });
          });
          if (added.length === 0) return prev;
          return [...prev, ...added].slice(0, 5);
        });
      })
      .catch(err => {
        console.error('Batch compare failed:', err);
      })
      .finally(() => {
        missing.forEach(c => pending.delete(c));
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      missing.forEach(c => pending.delete(c));
    };
  }, [urlCodesParam]);

  function removeFund(code) {
    pendingCodes.current.delete(String(code));
    setFunds(prev => prev.filter(f => String(f.code) !== String(code)));
    setSearchParams(prev => {
      const existing = (prev.get('codes') || '').split(',').filter(c => c !== String(code));
      if (existing.length > 0) prev.set('codes', existing.join(','));
      else prev.delete('codes');
      return prev;
    });
  }

  // Build normalized NAV chart data (all funds on same date axis)
  const chartData = useMemo(() => {
    if (funds.length === 0) return [];

    const selectedPeriod = PERIODS.find(p => p.key === chartPeriod);
    const cutoffMs = selectedPeriod.days === Infinity
      ? 0
      : Date.now() - selectedPeriod.days * 24 * 60 * 60 * 1000; // eslint-disable-line react-hooks/purity -- cutoff recalculates on period change via user action

    // Parse timestamps once per fund, filter, sort ascending, and normalize (base = 100)
    const dateMap = new Map();
    for (const f of funds) {
      const points = [];
      for (const d of f.data || []) {
        const ts = parseDate(d.date).getTime();
        if (ts >= cutoffMs) {
          const nav = parseFloat(d.nav);
          if (Number.isFinite(nav) && nav > 0) {
            points.push({ date: d.date, ts, nav });
          }
        }
      }
      if (points.length === 0) continue;
      points.sort((a, b) => a.ts - b.ts);
      const baseNAV = points[0].nav || 1;
      const key = `fund_${f.code}`;
      for (const pt of points) {
        let row = dateMap.get(pt.date);
        if (!row) {
          row = { date: pt.date, _ts: pt.ts };
          dateMap.set(pt.date, row);
        }
        row[key] = parseFloat(((pt.nav / baseNAV) * 100).toFixed(2));
      }
    }

    const merged = [...dateMap.values()].sort((a, b) => a._ts - b._ts);
    const MAX_POINTS = 280;
    if (merged.length <= MAX_POINTS) return merged;

    const step = (merged.length - 1) / (MAX_POINTS - 1);
    const sampled = [];
    for (let i = 0; i < MAX_POINTS - 1; i++) {
      sampled.push(merged[Math.round(i * step)]);
    }
    sampled.push(merged[merged.length - 1]);
    return sampled;
  }, [funds, chartPeriod]);

  // Compute composite attractiveness score (0–100) for inline table display
  const attractivenessScores = useMemo(() => {
    if (funds.length < 2) return {};
    const raw = {};
    funds.forEach(f => {
      const m = f.metrics || {};
      let s = 0;
      if (m['1Y'] !== undefined) s += Math.min(Math.max(m['1Y'], -10), 40) * 0.6;
      if (m['3Y'] !== undefined) s += Math.min(Math.max(m['3Y'], -5), 35) * 0.4;
      if (m.sharpe !== undefined) s += m.sharpe * 8;
      if (m.sortino !== undefined) s += m.sortino * 4;
      if (m.alpha !== undefined) s += m.alpha * 0.5;
      if (m.positiveMonthsPct !== undefined) s += (m.positiveMonthsPct - 50) * 0.15;
      if (m.maxDrawdown !== undefined) s -= m.maxDrawdown * 0.1;
      raw[f.code] = s;
    });
    // Normalize to 0–5 stars within compared set
    const vals = Object.values(raw);
    const min = Math.min(...vals), max = Math.max(...vals);
    const range = max - min || 1;
    const stars = {};
    funds.forEach(f => { stars[f.code] = parseFloat(((raw[f.code] - min) / range * 4 + 1).toFixed(1)); });
    return stars;
  }, [funds]);

  // Metric comparison rows
  const metricRows = [
    // Returns
    { section: '📈 RETURNS' },
    { key: '1M', label: '1M Return', unit: '%' },
    { key: '3M', label: '3M Return', unit: '%' },
    { key: '6M', label: '6M Return', unit: '%' },
    { key: '1Y', label: '1Y Return', unit: '%' },
    { key: '2Y', label: '2Y CAGR', unit: '%' },
    { key: '3Y', label: '3Y CAGR', unit: '%' },
    { key: '5Y', label: '5Y CAGR', unit: '%' },
    { key: 'sinceInception', label: 'Since Inception CAGR', unit: '%' },
    // Risk
    { section: '🛡️ RISK' },
    { key: 'volatility', label: 'Volatility (1Y)', unit: '%', lowerBetter: true },
    { key: 'volatility3Y', label: 'Volatility (3Y)', unit: '%', lowerBetter: true },
    { key: 'maxDrawdown', label: 'Max Drawdown', unit: '%', lowerBetter: true },
    { key: 'currentDrawdown', label: 'Current Drawdown from ATH', unit: '%', lowerBetter: true },
    { key: 'bestDay', label: 'Best Day (1Y)', unit: '%' },
    { key: 'worstDay', label: 'Worst Day (1Y)', unit: '%', lowerBetter: true },
    { key: 'bestMonth', label: 'Best Month', unit: '%' },
    { key: 'worstMonth', label: 'Worst Month', unit: '%', lowerBetter: true },
    // Risk-Adjusted
    { section: '⚖️ RISK-ADJUSTED' },
    { key: 'sharpe', label: 'Sharpe Ratio', unit: '', tooltip: 'Return per unit of total risk. >1 is good, >2 is excellent.' },
    { key: 'sortino', label: 'Sortino Ratio', unit: '', tooltip: 'Like Sharpe but only penalizes downside risk. Higher = better.' },
    { key: 'calmar', label: 'Calmar Ratio', unit: '', tooltip: '3Y CAGR ÷ Max Drawdown. Higher = better crash recovery.' },
    // Benchmark
    { section: '📌 BENCHMARK (vs Nifty 50)' },
    { key: 'alpha', label: 'Alpha (1Y)', unit: '%', tooltip: 'Extra return generated above what beta predicts. Positive = manager added value.' },
    { key: 'beta', label: 'Beta', unit: '', noHighlight: true, tooltip: '<1 = less volatile than market. >1 = more volatile. ~1 = moves with market.' },
    { key: 'treynor', label: 'Treynor Ratio', unit: '', tooltip: 'Return per unit of systematic (market) risk. Higher = better.' },
    { key: 'rSquared', label: 'R-Squared', unit: '%', noHighlight: true, tooltip: 'How closely the fund tracks its benchmark. 100% = perfectly correlated.' },
    { key: 'benchmarkReturn1Y', label: 'Benchmark 1Y Return', unit: '%', noHighlight: true, tooltip: 'Nifty 50 return over 1 year for reference.' },
    // Consistency & Info
    { section: '📊 CONSISTENCY' },
    { key: 'positiveMonthsPct', label: 'Positive Months %', unit: '%' },
    { key: 'avgMonthlyReturn', label: 'Avg Monthly Return', unit: '%' },
    { key: 'fundAgeYears', label: 'Fund Age', unit: ' yrs', noHighlight: true },
    { key: 'latestNAV', label: 'Latest NAV', unit: '', prefix: '₹', noHighlight: true },
    { key: 'ath', label: 'All-Time High NAV', unit: '', prefix: '₹', noHighlight: true },
    // Cost & Size
    { section: '💰 COST & SIZE' },
    { key: 'expenseRatio', label: 'Expense Ratio (TER)', unit: '%', lowerBetter: true, tooltip: 'Annual cost of holding this fund. Lower = more of your returns stay with you.' },
    { key: 'aum', label: 'AUM (₹ Cr)', unit: ' Cr', prefix: '₹', noHighlight: true, tooltip: 'Assets Under Management in Crores. Larger AUM = more investor trust.', formatFn: v => `₹${Number(v).toLocaleString('en-IN', { maximumFractionDigits: 0 })} Cr` },
  ];
  const aiContext = funds.length >= 2
    ? buildCompareContext(funds, { chartPeriod })
    : buildCompareContext([]);

  return (
    <div className="max-w-6xl mx-auto px-4 py-6">
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
        <div className="flex items-center justify-between mb-2">
          <h1 className="text-2xl font-bold text-text-highlight">Fund Comparator</h1>
          {funds.length >= 2 && (
            <button
              onClick={async () => {
                if (exporting || funds.length < 2) return;
                setExporting(true);
                try {
                  const fundNames = funds.map(f => f.meta?.scheme_name?.split(' ').slice(0, 3).join(' ')).join(' vs ');
                  await exportToPDF({
                    funds,
                    metricRows,
                    attractivenessScores,
                    title: 'Fund Comparison Report',
                    subtitle: fundNames,
                    filename: `fundlens-compare-${funds.map(f => f.code).join('-')}.pdf`,
                  });
                } catch (err) {
                  console.error('PDF export failed:', err);
                  alert('PDF export failed: ' + (err.message || 'Unknown error.'));
                } finally {
                  setExporting(false);
                }
              }}
              disabled={exporting}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-accent-amber text-bg-primary text-sm font-semibold hover:bg-accent-amber-dim transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Download className="w-4 h-4" />
              {exporting ? 'Exporting…' : 'Export PDF'}
            </button>
          )}
        </div>
        <p className="text-sm text-text-secondary mb-6">
          Compare up to 5 mutual funds side by side. Metrics are ranked relatively within the compared set.
        </p>
      </motion.div>

      {/* Add Fund Search */}
      {funds.length < 5 && (
        <div className="relative mb-6" ref={searchDropdownRef}>
          <div className="relative max-w-lg">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
            <input
              type="text"
              placeholder="Search funds to add to comparison…"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              onKeyDown={handleKeyDown}
              className="search-input pr-10"
              id="compare-search-input"
              role="combobox"
              aria-expanded={showDropdown}
              aria-haspopup="listbox"
              aria-label="Search funds to compare"
              aria-autocomplete="list"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => { clearSearch(); document.getElementById('compare-search-input')?.focus(); }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-text-muted hover:text-text-primary hover:bg-bg-surface transition-colors"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {showDropdown && (
            <div className="absolute top-full mt-1 w-full max-w-lg bg-bg-card border border-border rounded-xl shadow-2xl max-h-64 overflow-y-auto z-50" role="listbox">
              {searching && (
                <div className="p-3 text-center text-text-muted text-sm">Searching…</div>
              )}
              {!searching && searchQuery.length >= 2 && searchResults.length === 0 && (
                <div className="p-3 text-center text-text-muted text-sm">
                  No funds found for "{searchQuery}"
                </div>
              )}
              {searchResults.map((s, i) => (
                <button
                  key={s.schemeCode}
                  onClick={() => addFund(s.schemeCode)}
                  className={`w-full text-left px-4 py-2.5 hover:bg-bg-card-hover transition-colors border-b border-border/50 last:border-0 ${
                    i === highlightIdx ? 'bg-bg-card-hover' : ''
                  }`}
                  role="option"
                  aria-selected={i === highlightIdx}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="text-sm text-text-primary leading-snug">{s.schemeName}</div>
                      <div className="text-[11px] text-text-muted mt-0.5">Code: {s.schemeCode}</div>
                    </div>
                    <Plus className="w-4 h-4 text-text-muted shrink-0" />
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ═══ Exportable Content Start ═══ */}
      <div ref={exportRef}>

      {/* Dynamic Fund Summary Dashboard */}
      {funds.length > 0 && (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-6">
          {funds.map(f => (
            <div key={f.code} className="glass-card p-4 relative overflow-hidden group">
              <div className="absolute top-0 left-0 w-1.5 h-full" style={{ background: f.color }} />
              <button 
                onClick={() => removeFund(f.code)} 
                className="absolute top-3 right-3 text-text-muted hover:text-accent-rose opacity-70 hover:opacity-100 focus:opacity-100 transition-opacity"
                aria-label={`Remove ${f.meta?.scheme_name || f.code}`}
              >
                <X className="w-4 h-4" />
              </button>
              <h3 className="text-xs font-bold text-text-primary pr-6 line-clamp-2 leading-tight mb-2">
                {f.meta?.scheme_name || `Scheme ${f.code}`}
              </h3>
              <div className="cat-badge bg-bg-surface border border-border text-text-secondary mb-3">
                {f.meta?.scheme_category || 'Mutual Fund'}
              </div>
              <div className="flex justify-between items-end">
                <div>
                  <div className="text-[10px] text-text-muted uppercase tracking-wider mb-1">NAV</div>
                  <div className="text-sm font-mono text-text-highlight">
                    ₹{f.metrics?.latestNAV || '—'}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] text-text-muted uppercase tracking-wider mb-1">1Y Rtn</div>
                  <div className={`text-sm font-mono leading-none ${f.metrics?.['1Y'] > 0 ? 'text-metric-good' : f.metrics?.['1Y'] < 0 ? 'text-metric-bad' : 'text-text-muted'}`}>
                    {f.metrics?.['1Y'] !== undefined ? `${f.metrics['1Y'] > 0 ? '+' : ''}${f.metrics['1Y']}%` : '—'}
                  </div>
                </div>
              </div>
            </div>
          ))}
          
          {/* Add Fund Placeholder */}
          {funds.length < 5 && (
            <button 
              onClick={() => document.getElementById('compare-search-input')?.focus()}
              className="glass-card border-dashed border-2 flex flex-col items-center justify-center p-4 hover:border-accent-amber/50 hover:bg-accent-amber/5 transition-colors min-h-[120px]"
            >
              <Plus className="w-6 h-6 text-text-muted mb-2" />
              <span className="text-xs font-medium text-text-secondary">Add Fund ({funds.length}/5)</span>
            </button>
          )}
        </div>
      )}

      {/* Empty State */}
      {funds.length === 0 && !loading && (
        <div className="text-center py-20">
          <BarChart3 className="w-16 h-16 text-text-muted mx-auto mb-4 opacity-30" />
          <h3 className="text-lg font-semibold text-text-secondary mb-2">No funds selected</h3>
          <p className="text-sm text-text-muted mb-8">Search and add funds above to start comparing</p>
          <LazySection eager className="h-24" label="Loading popular comparisons…">
            <PopularComparisons />
          </LazySection>
        </div>
      )}

      {loading && funds.length === 0 && (
        <div className="space-y-6 animate-pulse" aria-busy="true" aria-label="Loading fund comparison">
          <div className="bg-bg-card border border-border rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <div className="h-4 w-48 bg-bg-elevated rounded" />
              <div className="flex gap-1.5">
                {['1M', '3M', '6M', '1Y', '3Y', '5Y', 'Max'].map(p => (
                  <div key={p} className="h-7 w-9 bg-bg-elevated rounded-md" />
                ))}
              </div>
            </div>
            <div className="h-72 bg-bg-elevated/60 rounded-lg" />
          </div>
          <div className="bg-bg-card border border-border rounded-xl p-5 space-y-3">
            <div className="h-4 w-36 bg-bg-elevated rounded mb-4" />
            {[1, 2, 3, 4].map(row => (
              <div key={row} className="h-9 bg-bg-elevated/50 rounded-lg" />
            ))}
          </div>
        </div>
      )}

      {loading && funds.length > 0 && (
        <div className="mb-4 inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-bg-card border border-border text-xs text-text-muted animate-pulse">
          <span className="w-2 h-2 rounded-full bg-accent-amber" />
          Adding fund to comparison…
        </div>
      )}

      {/* Normalized NAV Chart */}
      {funds.length > 0 && chartData.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-bg-card border border-border rounded-xl p-5 mb-6"
        >
          {/* Chart Header with Period Selector */}
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h3 className="text-sm font-semibold text-text-secondary">
              Performance Comparison (Base = 100)
            </h3>
            <div className="flex gap-1">
              {PERIODS.map(p => (
                <button
                  key={p.key}
                  onClick={() => setChartPeriod(p.key)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all ${
                    chartPeriod === p.key
                      ? 'bg-accent-amber text-bg-primary'
                      : 'text-text-muted hover:text-text-primary hover:bg-bg-surface'
                  }`}
                >
                  {p.key}
                </button>
              ))}
            </div>
          </div>

          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 5, right: 5, bottom: 5, left: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(42,42,62,0.5)" vertical={false} />
                <XAxis
                  dataKey="date"
                  tick={{ fontSize: 10, fill: '#6b7280' }}
                  tickLine={false}
                  axisLine={{ stroke: '#2a2a3e' }}
                  interval="preserveStartEnd"
                  tickFormatter={formatDateShort}
                />
                <YAxis
                  tick={{ fontSize: 10, fill: '#6b7280' }}
                  tickLine={false}
                  axisLine={false}
                  width={40}
                />
                <Tooltip
                  contentStyle={{ background: '#16162a', border: '1px solid #2a2a3e', borderRadius: '8px', fontSize: '11px', color: '#e8e8f0' }}
                  labelFormatter={label => formatDate(label)}
                  formatter={(value, name) => {
                    const fund = funds.find(f => `fund_${f.code}` === name);
                    return [value, fund?.meta?.scheme_name || name];
                  }}
                />
                <Legend
                  formatter={(value) => {
                    const fund = funds.find(f => `fund_${f.code}` === value);
                    return fund?.meta?.scheme_name?.slice(0, 30) || value;
                  }}
                  wrapperStyle={{ fontSize: '10px' }}
                />
                {funds.map(f => (
                  <Line
                    key={f.code}
                    type="monotone"
                    dataKey={`fund_${f.code}`}
                    stroke={f.color}
                    strokeWidth={3}
                    dot={false}
                    connectNulls
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </motion.div>
      )}

      {/* Smart Insights Panel */}
      {funds.length >= 2 && (
        <LazySection className="h-40" label="Loading smart insights…">
          <CompareInsights funds={funds} />
        </LazySection>
      )}

      {/* Fund DNA Radar */}
      {funds.length >= 2 && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
          className="mb-6"
        >
          <LazySection className="h-[28rem]" label="Loading fund DNA…">
            <FundDNARadar funds={funds} />
          </LazySection>
        </motion.div>
      )}

      {/* Fund Details Comparison (Manager, Benchmark, Min Investment, Risk, etc.) */}
      {funds.length >= 2 && (
        <LazySection className="h-56" label="Loading fund details…">
          <FundInfoComparison funds={funds} />
        </LazySection>
      )}

      {/* SIP Returns Comparison */}
      {funds.length >= 2 && (
        <LazySection className="h-56" label="Loading SIP comparison…">
          <SIPReturnsComparison funds={funds} />
        </LazySection>
      )}

      {/* Holdings Overlap */}
      {funds.length >= 2 && (
        <LazySection className="h-56" label="Loading holdings overlap…">
          <HoldingsOverlap funds={funds} />
        </LazySection>
      )}

      {/* Pros & Cons */}
      {funds.length >= 2 && (
        <LazySection className="h-56" label="Loading pros and cons…">
          <ProsConsComparison funds={funds} />
        </LazySection>
      )}

      {/* Sector Allocation */}
      {funds.length >= 2 && (
        <LazySection className="h-56" label="Loading sector allocation…">
          <SectorAllocationComparison funds={funds} />
        </LazySection>
      )}

      {/* Year-wise Returns */}
      {funds.length >= 2 && (
        <LazySection className="h-56" label="Loading year-wise returns…">
          <YearWiseReturns funds={funds} />
        </LazySection>
      )}

      {/* ₹10K Growth */}
      {funds.length >= 2 && (
        <LazySection className="h-56" label="Loading growth comparison…">
          <GrowthComparison funds={funds} />
        </LazySection>
      )}

      {/* Rolling Returns */}
      {funds.length >= 2 && (
        <LazySection className="h-56" label="Loading rolling returns…">
          <RollingReturnsComparison funds={funds} />
        </LazySection>
      )}

      {/* Comparison Table */}
      {funds.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="bg-bg-card border border-border rounded-xl overflow-x-auto mb-6"
        >
          <table className="compare-table">
            <thead>
              <tr>
                <th className="min-w-40">Metric</th>
                {funds.map(f => (
                  <th key={f.code} className="min-w-32 group">
                    <div className="flex items-center justify-between gap-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="w-2 h-2 rounded-full shrink-0" style={{ background: f.color }} />
                        <span className="truncate flex-1" title={f.meta?.scheme_name}>
                          {f.meta?.scheme_name?.split(' ').slice(0, 4).join(' ') || f.code}
                        </span>
                      </div>
                      <button onClick={() => removeFund(f.code)} className="opacity-60 hover:opacity-100 focus:opacity-100 text-text-muted hover:text-accent-rose transition-opacity ml-1" aria-label={`Remove ${f.meta?.scheme_name || f.code}`}>
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {/* Attractiveness Row */}
              {funds.length >= 2 && (
                <>
                  <tr>
                    <td colSpan={funds.length + 1} className="bg-accent-amber/10 px-5 py-2 text-xs font-bold text-accent-amber uppercase tracking-wider border-t border-accent-amber/20">
                      ⭐ ATTRACTIVENESS SCORE
                    </td>
                  </tr>
                  <tr className="bg-accent-amber/5">
                    <td className="text-text-secondary font-medium text-xs" title="Composite score based on returns, Sharpe, alpha & consistency. Relative within this compared set only.">
                      Overall Score
                      <div className="text-[10px] text-text-muted mt-0.5">Returns + Risk-Adj + Alpha</div>
                    </td>
                    {funds.map(f => {
                      const stars = attractivenessScores[f.code] ?? 0;
                      const maxStars = Math.max(...Object.values(attractivenessScores));
                      const isBest = stars === maxStars;
                      return (
                        <td key={f.code} className={`font-semibold text-sm ${isBest ? 'text-accent-amber' : 'text-text-secondary'}`}>
                          <div className="flex items-center gap-1.5">
                            <span className="text-base">
                              {'★'.repeat(Math.round(stars))}{'☆'.repeat(5 - Math.round(stars))}
                            </span>
                            <span className="font-mono text-xs opacity-70">{stars}/5</span>
                          </div>
                          {isBest && <div className="text-[10px] text-accent-amber font-bold mt-0.5">✓ Most Attractive</div>}
                        </td>
                      );
                    })}
                  </tr>
                </>
              )}
              {metricRows.map((row, idx) => {
                // Section header row
                if (row.section) {
                  return (
                    <tr key={`section-${idx}`}>
                      <td colSpan={funds.length + 1} className="bg-bg-surface/50 px-5 py-2 text-xs font-bold text-accent-amber uppercase tracking-wider border-t border-border/30">
                        {row.section}
                      </td>
                    </tr>
                  );
                }

                const values = funds.map(f => f.metrics?.[row.key] ?? null);
                const validValues = values.filter(v => v !== null && !isNaN(v));
                const isHigher = !row.lowerBetter;
                const best = !row.noHighlight && validValues.length > 1
                  ? (isHigher ? Math.max(...validValues) : Math.min(...validValues))
                  : null;

                return (
                  <tr key={row.key}>
                    <td className="text-text-secondary font-medium text-xs" title={row.tooltip || ''}>
                      {row.label}
                      {row.tooltip && <span className="ml-1 text-text-muted opacity-50" title={row.tooltip}>ⓘ</span>}
                    </td>
                    {funds.map((f) => {
                      const val = f.metrics?.[row.key];
                      const isBest = best !== null && val !== null && val !== undefined && val === best;
                      const prefix = row.prefix || '';
                      return (
                        <td
                          key={f.code}
                          className={`font-mono text-sm ${isBest ? 'text-metric-excellent font-semibold' : ''}`}
                        >
                          {val !== null && val !== undefined
                            ? (row.formatFn ? row.formatFn(val) : `${prefix}${val > 0 && row.unit === '%' ? '+' : ''}${typeof val === 'number' ? val.toFixed(2) : val}${row.unit}`)
                            : '—'
                          }
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>

          <div className="px-5 py-3 border-t border-border">
            <div className="flex items-center gap-2 text-xs text-text-muted">
              <AlertTriangle className="w-3 h-3 text-accent-amber" />
              Green highlight = best in this compared set, not best overall. This is relative ranking, not investment advice.
            </div>
          </div>
        </motion.div>
      )}

      </div>
      {/* ═══ Exportable Content End ═══ */}

      {funds.length > 0 && <Disclaimer />}

      {/* AI Chat — always visible; context updates as funds are added */}
      <AIChat
        context={aiContext}
        suggestions={SUGGESTIONS.compare}
        pageName={funds.length >= 2 ? `${funds.length} Funds` : 'Compare'}
        pageId="compare"
        onAction={handleAIAction}
      />
    </div>
  );
}
