import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, Search, Filter, SortDesc, ChevronLeft, ChevronRight, Info, X, Clock, TrendingUp, Landmark, CheckCircle2, BookOpen } from 'lucide-react';
import { getCategoryFunds, batchCompare } from '../services/mfService';
import { CATEGORIES } from '../data/categories';
import usePageTitle from '../hooks/usePageTitle';
import AIChat from '../components/ai/LazyAIChat';
import useAIActions from '../hooks/useAIActions';
import { buildCategoryFundsContext, sortCategoryFunds, SUGGESTIONS } from '../services/pageAI';

export default function CategoryFunds() {
  const { categoryId, subCategoryId } = useParams();
  const navigate = useNavigate();
  const [funds, setFunds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  
  // Filters & Sorting state
  const [filterQuery, setFilterQuery] = useState('');
  const [planType, setPlanType] = useState('all'); // all | direct | regular
  const [optionType, setOptionType] = useState('all'); // all | growth | idcw
  const [selectedAmc, setSelectedAmc] = useState('all');
  const [sortBy, setSortBy] = useState('name'); // name | nav | 1y | 3y | 5y
  const [showInfo, setShowInfo] = useState(false);
  
  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 100;
  
  // Metrics caching for hydration
  const [metrics, setMetrics] = useState({});
  const handleAIAction = useAIActions();

  // Helper for risk mapping
  const getRiskDetails = (vol) => {
    if (vol === undefined || vol === null) return { label: '—', color: 'text-text-muted' };
    if (vol < 10) return { label: 'Low', color: 'text-metric-good' }; // < 10% vol
    if (vol < 15) return { label: 'Medium', color: 'text-accent-amber' }; // 10-15% vol
    if (vol < 25) return { label: 'High', color: 'text-accent-rose' }; // 15-25% vol
    return { label: 'Very High', color: 'text-metric-bad' }; // > 25% vol
  };

  // Find category/sub-category info
  const category = CATEGORIES.find(c => c.id === categoryId);
  const subCategory = category?.subCategories.find(s => s.id === subCategoryId);

  usePageTitle(subCategory ? `${subCategory.name} Funds` : 'Category Funds');

  useEffect(() => {
    if (!subCategory) return;
    const resetStateTimer = window.setTimeout(() => {
      setLoading(true);
      setError(null);
    }, 0);

    getCategoryFunds(subCategory.name)
      .then(data => { setFunds(data); setLoading(false); })
      .catch(err => { setError(err.message); setLoading(false); });
    return () => window.clearTimeout(resetStateTimer);
  }, [subCategory]);

  // Metrics hydration — accumulate in a ref, flush to state at most once per second
  // This prevents N re-renders (one per batch) which caused repeated expensive re-sorts
  const pendingMetricsRef = useRef({});
  const flushTimerRef = useRef(null);

  const flushMetrics = useCallback(() => {
    const pending = pendingMetricsRef.current;
    if (Object.keys(pending).length === 0) return;
    pendingMetricsRef.current = {};
    setMetrics(prev => ({ ...prev, ...pending }));
  }, []);

  const uniqueAmcs = useMemo(() => {
    if (!funds) return [];
    const amcs = new Set(funds.map(f => f.amc).filter(Boolean));
    return Array.from(amcs).sort();
  }, [funds]);

  const filtered = useMemo(() => {
    let list = [...funds];
    
    if (planType === 'direct') {
      list = list.filter(f => f.schemeName.toLowerCase().includes('direct'));
    } else if (planType === 'regular') {
      list = list.filter(f => f.schemeName.toLowerCase().includes('regular'));
    }
    
    if (optionType === 'growth') {
      list = list.filter(f => f.schemeName.toLowerCase().includes('growth'));
    } else if (optionType === 'idcw') {
      list = list.filter(f => f.schemeName.toLowerCase().includes('idcw') || f.schemeName.toLowerCase().includes('dividend'));
    }
    
    if (selectedAmc !== 'all') {
      list = list.filter(f => f.amc === selectedAmc);
    }
    
    if (filterQuery.trim().length >= 2) {
      const q = filterQuery.toLowerCase();
      list = list.filter(f => f.schemeName.toLowerCase().includes(q) || f.amc.toLowerCase().includes(q));
    }
    
    return sortCategoryFunds(list, sortBy, metrics);
  }, [funds, filterQuery, planType, optionType, selectedAmc, sortBy, metrics]);

  // Reset to page 1 whenever filters change
  useEffect(() => {
    const resetPageTimer = window.setTimeout(() => setCurrentPage(1), 0);
    return () => window.clearTimeout(resetPageTimer);
  }, [filterQuery, planType, optionType, selectedAmc, sortBy]);

  // Paginate funds
  const totalPages = Math.ceil(filtered.length / ITEMS_PER_PAGE);
  const paginatedFunds = filtered.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE);
  const shouldHydrateAllSortedFunds = sortBy === '1y' || sortBy === '3y' || sortBy === '5y' || sortBy === 'risk';
  const visibleStartRank = filtered.length === 0 ? 0 : ((currentPage - 1) * ITEMS_PER_PAGE) + 1;
  const aiContext = buildCategoryFundsContext({
    category,
    subCategory,
    filteredFunds: filtered,
    visibleFunds: paginatedFunds,
    filters: { filterQuery, planType, optionType, selectedAmc, sortBy },
    metrics,
    currentPage,
    totalPages,
    visibleStartRank,
  });

  const metricHydrationCodes = useMemo(() => {
    const sourceFunds = shouldHydrateAllSortedFunds ? filtered : paginatedFunds;
    return sourceFunds
      .map(fund => fund.schemeCode)
      .filter(code => !metrics[code]);
  }, [filtered, metrics, paginatedFunds, shouldHydrateAllSortedFunds]);

  useEffect(() => {
    if (metricHydrationCodes.length === 0) return;

    let active = true;
    pendingMetricsRef.current = {};
    flushTimerRef.current = setInterval(() => {
      if (active) flushMetrics();
    }, 800);

    const timer = setTimeout(async () => {
      for (let i = 0; i < metricHydrationCodes.length; i += 25) {
        if (!active) break;

        const batch = metricHydrationCodes.slice(i, i + 25);
        try {
          const res = await batchCompare(batch);
          if (res && res.length > 0 && active) {
            res.forEach(item => {
              if (item.meta && item.meta.scheme_code && item.metrics) {
                pendingMetricsRef.current[item.meta.scheme_code] = item.metrics;
              }
            });
          }
        } catch (err) {
          console.warn('Hydration failed for batch', err);
        }
      }

      if (active) {
        flushMetrics();
      }
    }, 300);

    return () => {
      active = false;
      pendingMetricsRef.current = {};
      clearTimeout(timer);
      clearInterval(flushTimerRef.current);
    };
  }, [flushMetrics, metricHydrationCodes]);

  if (!category || !subCategory) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-16 text-center">
        <h2 className="text-xl font-bold text-text-highlight mb-2">Category Not Found</h2>
        <p className="text-sm text-text-secondary mb-6">The category you're looking for doesn't exist.</p>
        <Link to="/categories" className="text-accent-amber hover:text-accent-amber-dim transition-colors text-sm">
          ← Back to Categories
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-xs text-text-muted mb-4">
        <Link to="/categories" className="hover:text-accent-amber transition-colors">Categories</Link>
        <span>/</span>
        <span style={{ color: category.color.text }}>{category.name}</span>
        <span>/</span>
        <span className="text-text-secondary">{subCategory.name}</span>
      </div>

      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
        <div className="flex items-center gap-3 mb-2">
          <button
            onClick={() => navigate('/categories')}
            className="p-1.5 rounded-lg bg-bg-surface border border-border text-text-muted hover:text-text-primary transition-colors"
            aria-label="Back to categories"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold text-text-highlight">
                <span className="mr-2">{category.emoji}</span>
                {subCategory.name}
              </h1>
              {/* Info button — opens modal */}
              <button
                onClick={() => setShowInfo(true)}
                className="flex items-center justify-center w-7 h-7 rounded-full border transition-all duration-200 hover:scale-110"
                style={{
                  background: 'rgba(59,130,246,0.1)',
                  borderColor: 'rgba(59,130,246,0.35)',
                  color: '#60a5fa',
                }}
                aria-label={`About ${subCategory.name}`}
              >
                <Info className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs mt-0.5" style={{ color: category.color.text }}>{category.name}</p>
          </div>
        </div>
      </motion.div>

      {/* ── Category Info Modal ── */}
      {showInfo && createPortal(
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center p-4"
          style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(6px)' }}
          onClick={() => setShowInfo(false)}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            onClick={e => e.stopPropagation()}
            style={{
              background: 'linear-gradient(145deg, #151f2e 0%, #0d1420 100%)',
              border: '1px solid rgba(59,130,246,0.2)',
              borderRadius: '20px',
              width: '100%',
              maxWidth: '520px',
              overflow: 'hidden',
              boxShadow: '0 32px 80px rgba(0,0,0,0.7), 0 0 0 1px rgba(59,130,246,0.08)',
            }}
          >
            {/* Modal Header */}
            <div style={{
              padding: '20px 24px 18px',
              background: 'linear-gradient(135deg, rgba(59,130,246,0.12) 0%, rgba(99,102,241,0.06) 100%)',
              borderBottom: '1px solid rgba(255,255,255,0.06)',
              display: 'flex',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              gap: '12px',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{
                  width: '44px', height: '44px', borderRadius: '12px', fontSize: '22px',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.08)',
                  flexShrink: 0,
                }}>
                  {category.emoji}
                </div>
                <div>
                  <p className="text-xs font-medium mb-0.5" style={{ color: category.color.text }}>{category.name}</p>
                  <h2 className="text-lg font-bold" style={{ color: '#f1f5f9', margin: 0 }}>{subCategory.name}</h2>
                </div>
              </div>
              <button
                onClick={() => setShowInfo(false)}
                className="flex items-center justify-center w-8 h-8 rounded-full transition-all hover:bg-white/10 flex-shrink-0 mt-0.5"
                style={{ color: '#64748b' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Description */}
            <div style={{ padding: '16px 24px', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
              <p style={{ color: '#94a3b8', fontSize: '14px', lineHeight: 1.65, margin: 0 }}>
                {subCategory.description}
              </p>
            </div>

            {/* Stats Row */}
            <div style={{
              display: 'grid', gridTemplateColumns: '1fr 1fr 1fr',
              borderBottom: '1px solid rgba(255,255,255,0.05)',
            }}>
              {[
                { Icon: TrendingUp,  label: 'Risk Level',  value: subCategory.risk,     color: '#f87171' },
                { Icon: Clock,       label: 'Horizon',     value: subCategory.horizon,   color: '#60a5fa' },
                { Icon: Landmark,    label: 'Taxation',    value: subCategory.taxation,  color: '#a78bfa' },
              ].map(({ Icon, label, value, color }, idx, arr) => (
                <div
                  key={label}
                  style={{
                    padding: '14px 16px',
                    borderRight: idx < arr.length - 1 ? '1px solid rgba(255,255,255,0.05)' : 'none',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '6px' }}>
                    <Icon style={{ width: '13px', height: '13px', color, flexShrink: 0 }} />
                    <span style={{ fontSize: '10px', fontWeight: 600, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.07em' }}>{label}</span>
                  </div>
                  <div style={{ fontSize: '12px', fontWeight: 700, color: '#e2e8f0', lineHeight: 1.35 }}>{value || '—'}</div>
                </div>
              ))}
            </div>

            {/* Best For */}
            {subCategory.suitability && (
              <div style={{
                padding: '14px 24px',
                borderBottom: '1px solid rgba(255,255,255,0.05)',
                background: 'rgba(34,197,94,0.03)',
                display: 'flex',
                gap: '12px',
              }}>
                <CheckCircle2 style={{ width: '16px', height: '16px', color: '#4ade80', flexShrink: 0, marginTop: '1px' }} />
                <div>
                  <div style={{ fontSize: '10px', fontWeight: 700, color: '#22c55e', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: '4px' }}>Best Suited For</div>
                  <p style={{ fontSize: '13px', color: '#86efac', lineHeight: 1.6, margin: 0 }}>{subCategory.suitability}</p>
                </div>
              </div>
            )}

            {/* Key Facts */}
            {subCategory.facts?.length > 0 && (
              <div style={{ padding: '14px 24px 20px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
                  <BookOpen style={{ width: '14px', height: '14px', color: '#f59e0b' }} />
                  <span style={{ fontSize: '10px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: '#f59e0b' }}>Key Facts</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {subCategory.facts.map((fact, i) => (
                    <div key={i} style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
                      <div style={{
                        width: '20px', height: '20px', borderRadius: '50%', background: 'rgba(59,130,246,0.12)',
                        border: '1px solid rgba(59,130,246,0.25)', display: 'flex', alignItems: 'center',
                        justifyContent: 'center', flexShrink: 0, marginTop: '1px',
                      }}>
                        <span style={{ fontSize: '10px', fontWeight: 700, color: '#60a5fa' }}>{i + 1}</span>
                      </div>
                      <p style={{ fontSize: '13px', color: '#94a3b8', lineHeight: 1.6, margin: 0 }}>{fact}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </motion.div>
        </div>,
        document.body
      )}

      {/* Filters */}
      <div className="bg-bg-surface/30 border border-border rounded-xl p-4 mt-6 mb-6">
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
            <input
              type="text"
              placeholder="Filter by name…"
              value={filterQuery}
              onChange={e => setFilterQuery(e.target.value)}
              className="search-input w-full bg-bg-card"
              aria-label="Filter funds by name"
            />
          </div>
          <select
            value={selectedAmc}
            onChange={e => setSelectedAmc(e.target.value)}
            className="flex-1 bg-bg-card border border-border rounded-xl px-3.5 py-2.5 text-sm text-text-primary outline-none focus:border-accent-amber transition-colors cursor-pointer"
            aria-label="Filter by AMC"
          >
            <option value="all">All AMCs</option>
            {uniqueAmcs.map(amc => (
              <option key={amc} value={amc}>{amc}</option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-4 mt-4 border-t border-border/50">
          <div className="flex flex-wrap items-center gap-5">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-text-muted mr-1">Plan</span>
              {['all', 'direct', 'regular'].map(type => (
                <button
                  key={type}
                  onClick={() => setPlanType(type)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all capitalize ${
                    planType === type
                      ? 'bg-accent-amber/10 border border-accent-amber/30 text-accent-amber'
                      : 'bg-bg-card border border-border text-text-muted hover:text-text-primary'
                  }`}
                >
                  {type}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-text-muted mr-1">Option</span>
              {['all', 'growth', 'idcw'].map(type => (
                <button
                  key={type}
                  onClick={() => setOptionType(type)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all capitalize ${
                    optionType === type
                      ? 'bg-accent-teal/10 border border-accent-teal/30 text-accent-teal'
                      : 'bg-bg-card border border-border text-text-muted hover:text-text-primary'
                  }`}
                >
                  {type === 'idcw' ? 'IDCW/Dividend' : type}
                </button>
              ))}
            </div>
            
            <div className="flex flex-wrap items-center gap-2 pl-4 border-l border-border/50">
              <span className="text-xs font-semibold uppercase tracking-wider text-text-muted mr-1">Sort</span>
              {[
                { id: 'name', label: 'Name' },
                { id: '1y', label: '1Y' },
                { id: '3y', label: '3Y' },
                { id: '5y', label: '5Y' },
                { id: 'nav', label: 'NAV' }
              ].map(opt => (
                <button
                  key={opt.id}
                  onClick={() => setSortBy(opt.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                    sortBy === opt.id
                      ? 'bg-accent-indigo/10 border border-accent-indigo/30 text-accent-indigo'
                      : 'bg-bg-card border border-border text-text-muted hover:text-text-primary'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
          <span className="text-sm font-medium text-text-secondary">
            {filtered.length} fund{filtered.length !== 1 ? 's' : ''}
          </span>
        </div>
      </div>

      {/* Loading State */}
      {loading && (
        <div className="space-y-3">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="skeleton h-24 w-full" />
          ))}
        </div>
      )}

      {/* Error State */}
      {error && (
        <div className="text-center py-12">
          <p className="text-sm text-metric-bad mb-2">Failed to load funds</p>
          <p className="text-xs text-text-muted">{error}</p>
        </div>
      )}

      {/* Fund List */}
      {!loading && !error && (
        <div className="bg-bg-surface/30 border border-border rounded-xl overflow-hidden mt-2">
          {filtered.length === 0 ? (
            <div className="text-center py-12">
              <Filter className="w-10 h-10 text-text-muted mx-auto mb-3 opacity-30" />
              <p className="text-sm text-text-secondary">No funds match your filters</p>
              <p className="text-xs text-text-muted mt-1">Try adjusting the filter or toggle Direct/Growth</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-border/50 text-xs font-semibold text-text-muted uppercase tracking-wider bg-bg-card/50">
                    <th className="py-4 px-6 font-medium cursor-pointer hover:text-text-primary transition-colors" onClick={() => setSortBy('name')}>
                      <div className="flex items-center gap-1">
                        Fund Name ({filtered.length} results) {sortBy === 'name' && <SortDesc className="w-3 h-3" />}
                      </div>
                    </th>
                    <th className="py-4 px-6 font-medium whitespace-nowrap">Category</th>
                    <th className="py-4 px-6 font-medium text-right cursor-pointer hover:text-accent-amber transition-colors whitespace-nowrap" onClick={() => setSortBy('1y')}>
                      <div className="flex items-center justify-end gap-1">
                        1Y {sortBy === '1y' && <SortDesc className="w-3 h-3" />}
                      </div>
                    </th>
                    <th className="py-4 px-6 font-medium text-right cursor-pointer hover:text-accent-amber transition-colors whitespace-nowrap" onClick={() => setSortBy('3y')}>
                      <div className="flex items-center justify-end gap-1">
                        3Y {sortBy === '3y' && <SortDesc className="w-3 h-3" />}
                      </div>
                    </th>
                    <th className="py-4 px-6 font-medium text-right cursor-pointer hover:text-accent-amber transition-colors whitespace-nowrap" onClick={() => setSortBy('5y')}>
                      <div className="flex items-center justify-end gap-1">
                        5Y {sortBy === '5y' && <SortDesc className="w-3 h-3" />}
                      </div>
                    </th>
                    <th className="py-4 px-6 font-medium text-right cursor-pointer hover:text-accent-amber transition-colors whitespace-nowrap" onClick={() => setSortBy('risk')}>
                      <div className="flex items-center justify-end gap-1">
                        Risk {sortBy === 'risk' && <SortDesc className="w-3 h-3" />}
                      </div>
                    </th>
                    <th className="py-4 px-6 font-medium text-right cursor-pointer hover:text-text-primary transition-colors whitespace-nowrap" onClick={() => setSortBy('nav')}>
                      <div className="flex items-center justify-end gap-1">
                        NAV {sortBy === 'nav' && <SortDesc className="w-3 h-3" />}
                      </div>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/30">
                  {paginatedFunds.map((fund) => {
                    const m = metrics[fund.schemeCode] || {};
                    return (
                      <tr 
                        key={fund.schemeCode} 
                        className="hover:bg-bg-card-hover transition-colors group cursor-pointer"
                        onClick={() => navigate(`/fund/${fund.schemeCode}`)}
                      >
                        <td className="py-4 px-6 min-w-[300px]">
                          <div className="text-sm font-medium text-text-primary group-hover:text-accent-amber transition-colors">
                            {fund.schemeName}
                          </div>
                          <div className="text-xs text-text-muted mt-1">{fund.amc}</div>
                        </td>
                        <td className="py-4 px-6 whitespace-nowrap">
                          {fund.category && (
                            <span className="text-xs text-text-secondary bg-bg-surface px-2 py-1 rounded-md border border-border/50">
                              {fund.category}
                            </span>
                          )}
                        </td>
                        <td className="py-4 px-6 text-right whitespace-nowrap">
                          {!m.hasOwnProperty('1Y') ? (
                            <div className="h-4 w-12 skeleton rounded-full ml-auto opacity-50" />
                          ) : (
                            <span className={`text-sm font-medium ${m['1Y'] > 0 ? 'text-metric-good' : m['1Y'] < 0 ? 'text-metric-bad' : 'text-text-muted'}`}>
                              {m['1Y'] !== undefined ? `${m['1Y'] > 0 ? '+' : ''}${m['1Y']}%` : '—'}
                            </span>
                          )}
                        </td>
                        <td className="py-4 px-6 text-right whitespace-nowrap">
                          {!m.hasOwnProperty('3Y') ? (
                            <div className="h-4 w-12 skeleton rounded-full ml-auto opacity-50" />
                          ) : (
                            <span className={`text-sm font-medium ${m['3Y'] > 0 ? 'text-metric-good' : m['3Y'] < 0 ? 'text-metric-bad' : 'text-text-muted'}`}>
                              {m['3Y'] !== undefined ? `${m['3Y'] > 0 ? '+' : ''}${m['3Y']}%` : '—'}
                            </span>
                          )}
                        </td>
                        <td className="py-4 px-6 text-right whitespace-nowrap">
                          {!m.hasOwnProperty('5Y') ? (
                            <div className="h-4 w-12 skeleton rounded-full ml-auto opacity-50" />
                          ) : (
                            <span className={`text-sm font-medium ${m['5Y'] > 0 ? 'text-metric-good' : m['5Y'] < 0 ? 'text-metric-bad' : 'text-text-muted'}`}>
                              {m['5Y'] !== undefined ? `${m['5Y'] > 0 ? '+' : ''}${m['5Y']}%` : '—'}
                            </span>
                          )}
                        </td>
                        <td className="py-4 px-6 text-right whitespace-nowrap">
                          {!m.hasOwnProperty('volatility') ? (
                            <div className="h-4 w-12 skeleton rounded-full ml-auto opacity-50" />
                          ) : (
                            <span className={`text-sm font-medium ${getRiskDetails(m.volatility).color}`}>
                              {getRiskDetails(m.volatility).label}
                            </span>
                          )}
                        </td>
                        <td className="py-4 px-6 text-right whitespace-nowrap">
                          <div className="text-sm font-mono text-text-primary">
                            ₹{fund.nav ? parseFloat(fund.nav).toFixed(2) : '—'}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {/* Pagination UI */}
              {totalPages > 1 && (
                <div className="flex items-center justify-between px-6 py-4 border-t border-border/30 bg-bg-surface/50">
                  <button
                    onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    className={`flex items-center gap-1 text-sm font-medium transition-colors ${currentPage === 1 ? 'text-text-muted cursor-not-allowed opacity-50' : 'text-text-secondary hover:text-text-primary'}`}
                  >
                    <ChevronLeft className="w-4 h-4" /> Previous
                  </button>
                  <span className="text-sm font-medium text-text-muted">
                    Page <span className="text-text-primary">{currentPage}</span> of {totalPages}
                  </span>
                  <button
                    onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                    disabled={currentPage === totalPages}
                    className={`flex items-center gap-1 text-sm font-medium transition-colors ${currentPage === totalPages ? 'text-text-muted cursor-not-allowed opacity-50' : 'text-text-secondary hover:text-text-primary'}`}
                  >
                    Next <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <AIChat
        context={aiContext}
        suggestions={SUGGESTIONS.categoryFunds}
        pageName={subCategory?.name || 'Category Funds'}
        pageId="category-funds"
        onAction={handleAIAction}
      />
    </div>
  );
}
