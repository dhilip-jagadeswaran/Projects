import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, Search, Filter, ExternalLink, SortDesc, ChevronLeft, ChevronRight } from 'lucide-react';
import { getCategoryFunds, batchCompare } from '../services/mfService';
import { CATEGORIES } from '../data/categories';
import usePageTitle from '../hooks/usePageTitle';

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
  
  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 100;
  
  // Metrics caching for hydration
  const [metrics, setMetrics] = useState({});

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
    setLoading(true);
    setError(null);
    getCategoryFunds(subCategory.name)
      .then(data => { setFunds(data); setLoading(false); })
      .catch(err => { setError(err.message); setLoading(false); });
  }, [subCategory?.name]);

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

  useEffect(() => {
    let active = true;
    pendingMetricsRef.current = {};

    // Start a flush interval — coalesces all batch results into one state update per second
    flushTimerRef.current = setInterval(flushMetrics, 800);

    const timer = setTimeout(async () => {
      const visibleCodes = funds.map(f => f.schemeCode).filter(code => !metrics[code]);
      if (visibleCodes.length === 0) { clearInterval(flushTimerRef.current); return; }

      // Process in batches of 25 (server enforces max 25 per request)
      for (let i = 0; i < visibleCodes.length; i += 25) {
        if (!active) break;
        const batch = visibleCodes.slice(i, i + 25);
        try {
          const res = await batchCompare(batch);
          if (res && res.length > 0 && active) {
            // Accumulate into ref — does NOT trigger a re-render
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

      // Final flush once all batches are done
      if (active) {
        clearInterval(flushTimerRef.current);
        flushMetrics();
      }
    }, 300);

    return () => {
      active = false;
      clearTimeout(timer);
      clearInterval(flushTimerRef.current);
      // Flush any remaining pending metrics on cleanup
      flushMetrics();
    };
  }, [funds]); // eslint-disable-line react-hooks/exhaustive-deps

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
    
    // Pre-compute sort keys ONCE — avoids repeated object lookups inside comparator (O(n) vs O(n log n × lookup))
    if (sortBy === '1y' || sortBy === '3y' || sortBy === '5y' || sortBy === 'risk') {
      const field = sortBy === '1y' ? '1Y' : sortBy === '3y' ? '3Y' : sortBy === '5y' ? '5Y' : 'volatility';
      const isRisk = sortBy === 'risk';
      const keys = {};
      for (const f of list) {
        keys[f.schemeCode] = metrics[f.schemeCode]?.[field] ?? (isRisk ? 99999 : -99999);
      }
      list.sort((a, b) => isRisk
        ? keys[a.schemeCode] - keys[b.schemeCode]   // low risk first
        : keys[b.schemeCode] - keys[a.schemeCode]); // high return first
    } else if (sortBy === 'nav') {
      const keys = {};
      for (const f of list) keys[f.schemeCode] = parseFloat(f.nav) || 0;
      list.sort((a, b) => keys[b.schemeCode] - keys[a.schemeCode]);
    } else {
      // name — localeCompare is fast enough for strings, no pre-compute needed
      list.sort((a, b) => a.schemeName.localeCompare(b.schemeName));
    }
    
    return list;
  }, [funds, filterQuery, planType, optionType, selectedAmc, sortBy, metrics]);

  // Reset to page 1 whenever filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [filterQuery, planType, optionType, selectedAmc, sortBy]);

  // Paginate funds
  const totalPages = Math.ceil(filtered.length / ITEMS_PER_PAGE);
  const paginatedFunds = filtered.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE);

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
    <div className="max-w-7xl xl:max-w-[1400px] mx-auto px-4 py-6">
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
            <h1 className="text-2xl font-bold text-text-highlight">
              <span className="mr-2">{category.emoji}</span>
              {subCategory.name}
            </h1>
            <p className="text-sm text-text-secondary">{subCategory.description}</p>
          </div>
        </div>
      </motion.div>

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
            className="search-input flex-1 bg-bg-card cursor-pointer border-r-8 border-transparent"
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
                  {paginatedFunds.map((fund, i) => {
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
    </div>
  );
}

