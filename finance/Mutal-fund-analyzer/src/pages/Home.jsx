import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Search, ArrowRight, Sparkles, X } from 'lucide-react';
import { getAllSchemes } from '../services/mfService';
import { CATEGORIES } from '../data/categories';
import CategoryIcon from '../components/ui/CategoryIcon';
import useSearchSchemes from '../hooks/useSearchSchemes';
import usePageTitle from '../hooks/usePageTitle';
import AIChat from '../components/ai/LazyAIChat';
import useAIActions from '../hooks/useAIActions';
import { buildHomeContext, SUGGESTIONS } from '../services/pageAI';

export default function Home() {
  usePageTitle(); // Default title for homepage

  const { query, setQuery, results, searching, clearSearch } = useSearchSchemes();
  const [totalSchemes, setTotalSchemes] = useState(null);
  const [highlightIdx, setHighlightIdx] = useState(-1);
  const dropdownRef = useRef(null);
  const navigate = useNavigate();
  const handleAIAction = useAIActions();

  // Reset highlight when results change — intentional UI reset
  useEffect(() => { setHighlightIdx(-1); }, [results]); // eslint-disable-line react-hooks/set-state-in-effect

  // Click outside to close dropdown
  useEffect(() => {
    function handleClick(e) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        clearSearch();
      }
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [clearSearch]);

  const handleKeyDown = useCallback((e) => {
    if (e.key === 'Escape') {
      clearSearch();
      return;
    }
    if (!results.length) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightIdx(prev => (prev + 1) % results.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightIdx(prev => (prev - 1 + results.length) % results.length);
    } else if (e.key === 'Enter' && highlightIdx >= 0 && highlightIdx < results.length) {
      e.preventDefault();
      navigate(`/fund/${results[highlightIdx].schemeCode}`);
    }
  }, [results, highlightIdx, clearSearch, navigate]);

  const showDropdown = results.length > 0 || searching || (query.length >= 2 && !searching && results.length === 0);

  // Load total scheme count
  useEffect(() => {
    getAllSchemes().then(data => setTotalSchemes(data.length)).catch(() => {});
  }, []);

  const presets = [
    'SBI Contra', 'HDFC Mid', 'Axis Long Term', 'Parag Parikh Flexi',
    'Nippon Liquid', 'UTI Nifty 50', 'ICICI Prudential Balanced',
  ];
  const aiContext = buildHomeContext({ totalSchemes, categories: CATEGORIES, presets });

  return (
    <div className="min-h-screen overflow-x-hidden">
      {/* Hero Section */}
      <section className="relative overflow-visible">
        {/* Background effects */}
        <div className="absolute inset-0 bg-gradient-to-b from-accent-amber/5 via-transparent to-transparent pointer-events-none" />
        <div className="absolute top-0 right-0 w-96 h-96 bg-accent-amber/5 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2 pointer-events-none" />
        <div className="absolute bottom-0 left-0 w-80 h-80 bg-accent-teal/5 rounded-full blur-3xl translate-y-1/2 -translate-x-1/2 pointer-events-none" />

        <div className="relative max-w-5xl mx-auto px-4 pt-16 pb-16 sm:pt-24 sm:pb-20 text-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-accent-amber/10 border border-accent-amber/20 text-accent-amber text-xs font-medium mb-6">
              <Sparkles className="w-3.5 h-3.5" />
              Category-aware mutual fund comparison
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold text-text-highlight leading-tight mb-4">
              Every Fund.{' '}
              <span className="text-accent-amber">Every Metric.</span>
              <br />
              <span className="text-text-muted font-light italic">Zero Advice.</span>
            </h1>

            <p className="text-text-secondary text-lg max-w-2xl mx-auto mb-10">
              Compare Indian mutual funds across all SEBI categories with metrics that actually matter.
              Free, open data. You see the numbers — you decide.
            </p>
          </motion.div>

          {/* Search Box */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="max-w-2xl mx-auto relative"
            ref={dropdownRef}
          >
            <div className="relative">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-text-muted" />
              <input
                type="text"
                placeholder={`Search ${totalSchemes ? totalSchemes.toLocaleString() + '+' : ''} mutual funds by name or AMC…`}
                value={query}
                onChange={e => setQuery(e.target.value)}
                onKeyDown={handleKeyDown}
                className="w-full bg-bg-card border border-border rounded-2xl pl-12 pr-12 py-4 text-base text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent-amber focus:ring-2 focus:ring-accent-amber/10 transition-all"
                autoFocus
                id="home-search-input"
                role="combobox"
                aria-expanded={showDropdown}
                aria-haspopup="listbox"
                aria-label="Search mutual funds"
                aria-autocomplete="list"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => { clearSearch(); document.getElementById('home-search-input')?.focus(); }}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-text-muted hover:text-text-primary hover:bg-bg-surface transition-colors"
                  aria-label="Clear search"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Search Results Dropdown */}
            {showDropdown && (
              <div className="absolute top-full mt-2 w-full bg-bg-card border border-border rounded-xl shadow-2xl max-h-96 overflow-y-auto z-[999]" style={{ scrollbarWidth: 'thin', scrollbarColor: '#d4a04a33 transparent' }} role="listbox">
                {searching && (
                  <div className="p-4 text-center text-text-muted text-sm">Searching…</div>
                )}
                {!searching && query.length >= 2 && results.length === 0 && (
                  <div className="p-4 text-center text-text-muted text-sm">
                    No funds found for "{query}"
                  </div>
                )}
                {results.map((s, i) => (
                  <button
                    key={s.schemeCode}
                    onClick={() => navigate(`/fund/${s.schemeCode}`)}
                    className={`w-full text-left px-4 py-3 hover:bg-bg-card-hover transition-colors border-b border-border/50 last:border-0 group ${
                      i === highlightIdx ? 'bg-bg-card-hover' : ''
                    }`}
                    role="option"
                    aria-selected={i === highlightIdx}
                  >
                    <div className="flex items-center justify-between">
                      <div className="min-w-0 flex-1">
                        <div className="text-sm text-text-primary font-medium truncate group-hover:text-accent-amber transition-colors">
                          {s.schemeName}
                        </div>
                        <div className="text-xs text-text-muted mt-0.5">Code: {s.schemeCode}</div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-text-muted shrink-0 opacity-0 group-hover:opacity-100 transition-opacity" />
                    </div>
                  </button>
                ))}
              </div>
            )}

            {/* Quick search presets */}
            {!showDropdown && (
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {presets.map(preset => (
                  <button
                    key={preset}
                    onClick={() => setQuery(preset)}
                    className="px-3 py-1.5 rounded-full bg-bg-surface border border-border text-xs text-text-secondary hover:text-accent-amber hover:border-accent-amber/30 transition-all"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            )}
          </motion.div>
        </div>
      </section>

      {/* Spacer */}

      {/* Category Cards */}
      <section className="max-w-5xl mx-auto px-4 py-12">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h2 className="text-2xl font-bold text-text-highlight">Explore by Category</h2>
            <p className="text-sm text-text-secondary mt-1">Every SEBI fund category with category-specific metrics</p>
          </div>
          <button
            onClick={() => navigate('/categories')}
            className="hidden sm:flex items-center gap-1 text-sm text-accent-amber hover:text-accent-amber-dim transition-colors"
          >
            View All <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {CATEGORIES.map((cat, i) => (
            <motion.div
              key={cat.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 * i }}
            >
              <button
                onClick={() => navigate('/categories')}
                className="w-full text-left glass-card p-5 group"
              >
                <div className="flex items-center gap-3 mb-3">
                  <CategoryIcon categoryId={cat.id} color={cat.color} size="md" />
                  <div>
                    <h3 className="text-sm font-semibold text-text-primary group-hover:text-accent-amber transition-colors">
                      {cat.name}
                    </h3>
                    <span className="text-xs text-text-muted">{cat.subCategories.length} sub-categories</span>
                  </div>
                </div>
                <p className="text-xs text-text-secondary leading-relaxed">{cat.description}</p>
                <div className="flex flex-wrap gap-1 mt-3">
                  {cat.subCategories.slice(0, 4).map(sub => (
                    <span key={sub.id} className="text-[0.6rem] px-1.5 py-0.5 rounded bg-bg-surface border border-border text-text-muted">
                      {sub.name}
                    </span>
                  ))}
                  {cat.subCategories.length > 4 && (
                    <span className="text-[0.6rem] px-1.5 py-0.5 rounded bg-bg-surface border border-border text-text-muted">
                      +{cat.subCategories.length - 4} more
                    </span>
                  )}
                </div>
              </button>
            </motion.div>
          ))}
        </div>
      </section>

      {/* Tools Section */}
      <section className="max-w-5xl mx-auto px-4 pb-16">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h2 className="text-2xl font-bold text-text-highlight">Financial Tools</h2>
            <p className="text-sm text-text-secondary mt-1">Free, un-biased calculators for your investments</p>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <button onClick={() => navigate('/tools/sip')} className="w-full text-left glass-card p-6 group">
            <h3 className="text-lg font-bold text-text-primary group-hover:text-accent-amber transition-colors mb-2">SIP Return Calculator</h3>
            <p className="text-sm text-text-secondary">Calculate compound returns and wealth projection for your monthly SIP investments.</p>
          </button>
          <button onClick={() => navigate('/tools/ter')} className="w-full text-left glass-card p-6 group">
            <h3 className="text-lg font-bold text-text-primary group-hover:text-accent-teal transition-colors mb-2">TER Impact Calculator</h3>
            <p className="text-sm text-text-secondary">Analyze exactly how much money the Total Expense Ratio (TER) eats away over long holding periods.</p>
          </button>
        </div>
      </section>

      {/* CTA Section */}
      <section className="max-w-5xl mx-auto px-4 pb-16">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="glass-card p-8 text-center bg-gradient-to-br from-blue-500/10 to-transparent border-blue-500/20">
            <h3 className="text-xl font-bold text-text-highlight mb-2">Build Your Portfolio</h3>
            <p className="text-sm text-text-secondary mb-6">
              A guided workflow to help you choose the right SEBI categories and select top funds.
            </p>
            <button
              onClick={() => navigate('/build-portfolio')}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-blue-600 text-white font-semibold text-sm hover:bg-blue-700 transition-colors"
            >
              Start Building
            </button>
          </div>
          
          <div className="glass-card p-8 text-center bg-gradient-to-r from-accent-amber/5 via-transparent to-accent-teal/5">
            <h3 className="text-xl font-bold text-text-highlight mb-2">Ready to Compare?</h3>
            <p className="text-sm text-text-secondary mb-6">
              Go head-to-head: compare up to 5 funds side by side with category-specific metrics
            </p>
            <button
              onClick={() => navigate('/compare')}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-accent-amber text-bg-primary font-semibold text-sm hover:bg-accent-amber-dim transition-colors"
            >
              Start Comparing <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      <AIChat
        context={aiContext}
        suggestions={SUGGESTIONS.home}
        pageName="Home"
        pageId="home"
        onAction={handleAIAction}
      />
    </div>
  );
}
