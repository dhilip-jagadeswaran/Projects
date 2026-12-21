import { useState, useEffect, useRef, useCallback } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import {
  Search,
  Menu,
  X,
  BarChart3,
  Layers,
  GitCompare,
  Calculator,
  Eye,
  BookOpen,
  LogOut,
  Briefcase,
  Compass,
  Sparkles,
  Settings2,
  ArrowRight,
} from 'lucide-react';
import useSearchSchemes from '../../hooks/useSearchSchemes';
import { useAuth } from '../../context/AuthContext';
import { useAssistant } from '../../context/AssistantContext';

const NAV_LINKS = [
  { to: '/', label: 'Discover', icon: Search },
  { to: '/portfolio', label: 'Portfolio', icon: Briefcase },
  { to: '/build-portfolio', label: 'Build', icon: Compass },
  { to: '/categories', label: 'Categories', icon: Layers },
  { to: '/compare', label: 'Compare', icon: GitCompare },
  { to: '/watchlist', label: 'Watchlist', icon: Eye },
  { to: '/guide', label: 'Guide', icon: BookOpen },
];

const TOOLS_ITEMS = [
  { to: '/tools/sip', label: 'SIP Return Calculator' },
  { to: '/tools/ter', label: 'TER Impact Calculator' },
];

const QUICK_SEARCH_PRESETS = [
  'Parag Parikh Flexi Cap',
  'SBI Bluechip',
  'HDFC Mid-Cap',
  'UTI Nifty 50 Index',
  'Nippon India Small Cap',
];

export default function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState(-1);
  const searchInputRef = useRef(null);
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuth();
  const { enabled: aiEnabled, isConnected: aiConnected, activeProvider, toggleAssistant } = useAssistant();

  const handleToggleAssistant = useCallback(() => {
    const result = toggleAssistant();
    if (result.shouldRedirect && location.pathname !== '/assistant') {
      const from = encodeURIComponent(`${location.pathname}${location.search}`);
      navigate(`/assistant?from=${from}`);
    }
  }, [toggleAssistant, location.pathname, location.search, navigate]);

  const { query, setQuery, results, searching, clearSearch } = useSearchSchemes();

  const closeSearch = useCallback(() => {
    setSearchOpen(false);
    clearSearch();
    setHighlightIdx(-1);
  }, [clearSearch]);

  // Close menus on route change
  useEffect(() => {
    setMobileOpen(false); // eslint-disable-line react-hooks/set-state-in-effect
    closeSearch();
  }, [location.pathname, closeSearch]);

  // Reset highlight when results change
  useEffect(() => {
    setHighlightIdx(-1); // eslint-disable-line react-hooks/set-state-in-effect
  }, [results]);

  // Focus modal input when opened
  useEffect(() => {
    if (searchOpen) {
      const id = window.setTimeout(() => searchInputRef.current?.focus(), 30);
      return () => window.clearTimeout(id);
    }
    return undefined;
  }, [searchOpen]);

  // Global Ctrl+K / Cmd+K shortcut + Escape to close
  useEffect(() => {
    function handleGlobalKey(e) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(prev => !prev);
      } else if (e.key === 'Escape' && searchOpen) {
        e.preventDefault();
        closeSearch();
      }
    }
    window.addEventListener('keydown', handleGlobalKey);
    return () => window.removeEventListener('keydown', handleGlobalKey);
  }, [searchOpen, closeSearch]);

  // Prevent background scroll when search modal is open
  useEffect(() => {
    if (!searchOpen) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [searchOpen]);

  const handleSelectScheme = useCallback((code) => {
    closeSearch();
    navigate(`/fund/${code}`);
  }, [closeSearch, navigate]);

  const handleKeyDown = useCallback((e) => {
    if (e.key === 'Escape') {
      closeSearch();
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
      handleSelectScheme(results[highlightIdx].schemeCode);
    }
  }, [results, highlightIdx, closeSearch, handleSelectScheme]);

  const isToolsActive = location.pathname.startsWith('/tools');

  return (
    <>
      <nav
        className="sticky top-0 z-50 border-b border-border bg-bg-primary/85 backdrop-blur-xl"
        role="navigation"
        aria-label="Main navigation"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="flex items-center justify-between h-16 gap-3">
            {/* Logo */}
            <Link to="/" className="flex items-center gap-2 shrink-0 whitespace-nowrap">
              <BarChart3 className="w-6 h-6 text-accent-amber" />
              <span className="text-lg font-bold text-text-highlight">
                Funda<span className="text-accent-amber">Metrix</span>
              </span>
            </Link>

            {/* Desktop Nav */}
            <div className="hidden lg:flex items-center justify-center gap-0.5 xl:gap-1 flex-1 min-w-0">
              {NAV_LINKS.map(link => {
                const active = location.pathname === link.to || (link.to !== '/' && location.pathname.startsWith(link.to));
                return (
                  <Link
                    key={link.to}
                    to={link.to}
                    className={`px-2 xl:px-2.5 py-1.5 rounded-lg text-[13px] font-medium whitespace-nowrap transition-all ${active
                        ? 'bg-accent-amber/10 text-accent-amber'
                        : 'text-text-secondary hover:text-text-primary hover:bg-bg-card'
                      }`}
                  >
                    {link.label}
                  </Link>
                );
              })}

              {/* Tools Dropdown */}
              <div className="relative group/tools">
                <button
                  type="button"
                  className={`flex items-center gap-1 px-2 xl:px-2.5 py-1.5 rounded-lg text-[13px] font-medium whitespace-nowrap transition-all ${isToolsActive
                      ? 'bg-accent-amber/10 text-accent-amber'
                      : 'text-text-secondary hover:text-text-primary hover:bg-bg-card'
                    }`}
                >
                  Tools
                </button>
                <div className="absolute left-0 top-full pt-2 w-56 opacity-0 pointer-events-none group-hover/tools:opacity-100 group-hover/tools:pointer-events-auto group-focus-within/tools:opacity-100 group-focus-within/tools:pointer-events-auto transition-all duration-200 z-[100] origin-top transform scale-95 group-hover/tools:scale-100 group-focus-within/tools:scale-100">
                  <div className="bg-bg-surface border border-border/60 rounded-xl shadow-[0_8px_30px_rgb(0,0,0,0.5)] p-1.5">
                    {TOOLS_ITEMS.map(item => (
                      <Link
                        key={item.to}
                        to={item.to}
                        className={`block px-3 py-2.5 rounded-lg text-sm font-medium transition-all ${
                          location.pathname === item.to
                            ? 'bg-accent-amber/10 text-accent-amber'
                            : 'text-text-secondary hover:text-text-primary hover:bg-bg-card'
                        }`}
                      >
                        {item.label}
                      </Link>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Right Controls: Search Trigger + AI Toggle + User */}
            <div className="flex items-center gap-2 shrink-0">
              {/* Desktop Search Trigger (icon-only on lg, pill on xl+, badge on 2xl) */}
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                className="hidden sm:flex items-center justify-center xl:justify-between gap-2 w-9 h-9 xl:w-44 2xl:w-56 xl:px-3 rounded-xl bg-bg-input border border-border text-text-muted hover:text-text-primary hover:border-accent-amber/40 transition-colors cursor-pointer shrink-0"
                aria-label="Search mutual funds (Ctrl+K)"
                title="Search mutual funds (Ctrl+K)"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Search className="w-4 h-4 shrink-0" />
                  <span className="hidden xl:inline text-xs truncate">Search funds…</span>
                </span>
                <kbd className="hidden 2xl:inline-flex items-center px-1.5 py-0.5 rounded bg-bg-surface border border-border/80 text-[10px] font-semibold text-text-muted shrink-0">
                  Ctrl K
                </kbd>
              </button>

              {/* Mobile Search Icon */}
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                className="sm:hidden p-2 rounded-lg text-text-secondary hover:text-text-primary hover:bg-bg-card transition-colors"
                aria-label="Search mutual funds"
              >
                <Search className="w-5 h-5" />
              </button>

              {/* AI Assistant Toggle + Provider Link */}
              <div className="hidden md:flex items-center gap-1 pl-1 border-l border-border/50">
                <button
                  type="button"
                  onClick={handleToggleAssistant}
                  role="switch"
                  aria-checked={aiEnabled}
                  aria-label={aiEnabled ? 'Turn off AI Assistant' : 'Turn on AI Assistant'}
                  title={
                    aiEnabled
                      ? aiConnected
                        ? `AI On (${activeProvider?.shortName}) — click to turn off`
                        : 'AI On (not connected) — click to turn off'
                      : 'Turn on AI Assistant and connect a provider'
                  }
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                    aiEnabled
                      ? 'bg-accent-amber/15 border-accent-amber/40 text-accent-amber'
                      : 'bg-bg-card border-border text-text-muted hover:text-text-primary hover:border-border-hover'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{aiEnabled ? 'AI On' : 'AI Off'}</span>
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      aiEnabled
                        ? aiConnected
                          ? 'bg-accent-green'
                          : 'bg-accent-amber animate-pulse'
                        : 'bg-text-muted/60'
                    }`}
                  />
                </button>
                <Link
                  to={`/assistant?from=${encodeURIComponent(`${location.pathname}${location.search}`)}`}
                  className={`p-1.5 rounded-lg transition-colors ${
                    location.pathname === '/assistant'
                      ? 'bg-accent-amber/15 text-accent-amber'
                      : 'text-text-muted hover:text-accent-amber hover:bg-bg-card'
                  }`}
                  title="AI Providers & Settings"
                  aria-label="AI Providers & Settings"
                >
                  <Settings2 className="w-4 h-4" />
                </Link>
              </div>

              {/* User Avatar + Logout */}
              {user && (
                <div className="hidden md:flex items-center pl-1 border-l border-border/50">
                  <div className="relative group/user">
                    <button type="button" className="flex items-center rounded-full" aria-label="User menu">
                      {user.picture ? (
                        <img src={user.picture} alt={user.name} className="w-8 h-8 rounded-full border-2 border-accent-amber/30" />
                      ) : (
                        <div className="w-8 h-8 rounded-full bg-accent-amber/20 border border-accent-amber/30 flex items-center justify-center text-accent-amber text-sm font-bold">
                          {user.name?.[0]?.toUpperCase() ?? 'U'}
                        </div>
                      )}
                    </button>
                    <div className="absolute right-0 top-full pt-3 w-56 opacity-0 pointer-events-none group-hover/user:opacity-100 group-hover/user:pointer-events-auto group-focus-within/user:opacity-100 group-focus-within/user:pointer-events-auto transition-all duration-200 z-[100] origin-top-right transform scale-95 group-hover/user:scale-100 group-focus-within/user:scale-100">
                      <div className="bg-bg-surface border border-border/60 rounded-xl shadow-[0_8px_30px_rgb(0,0,0,0.5)] p-2">
                        <div className="px-3 py-2.5 border-b border-border/60 mb-1">
                          <p className="text-sm font-bold text-text-primary truncate">{user.name}</p>
                          <p className="text-[11px] text-text-muted truncate mt-0.5 font-medium">{user.email}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => { logout(); navigate('/login'); }}
                          className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium text-metric-bad hover:bg-metric-bad/15 transition-colors"
                        >
                          <LogOut className="w-4 h-4" />
                          Sign out
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Mobile / Tablet hamburger */}
              <button
                type="button"
                onClick={() => setMobileOpen(!mobileOpen)}
                className="lg:hidden p-2 rounded-lg text-text-secondary hover:text-text-primary hover:bg-bg-card transition-colors"
                aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
                aria-expanded={mobileOpen}
              >
                {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </div>
          </div>
        </div>

        {/* Mobile / Tablet Menu */}
        {mobileOpen && (
          <div className="lg:hidden border-t border-border bg-bg-primary animate-fade-in">
            <div className="max-w-7xl mx-auto px-4 py-3 space-y-1">
              {NAV_LINKS.map(link => {
                const Icon = link.icon;
                const active = location.pathname === link.to || (link.to !== '/' && location.pathname.startsWith(link.to));
                return (
                  <Link
                    key={link.to}
                    to={link.to}
                    className={`flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-medium transition-all ${active ? 'bg-accent-amber/10 text-accent-amber' : 'text-text-secondary hover:bg-bg-card'
                      }`}
                  >
                    <Icon className="w-4 h-4" />
                    {link.label}
                  </Link>
                );
              })}
              {/* Tools */}
              <div className="pt-1 border-t border-border/30 mt-1">
                {TOOLS_ITEMS.map(item => (
                  <Link
                    key={item.to}
                    to={item.to}
                    className={`flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-medium transition-all ${
                      location.pathname === item.to ? 'bg-accent-amber/10 text-accent-amber' : 'text-text-secondary hover:bg-bg-card'
                    }`}
                  >
                    <Calculator className="w-4 h-4" />
                    {item.label}
                  </Link>
                ))}
              </div>
              {/* AI Assistant */}
              <div className="pt-1 border-t border-border/30 mt-1 space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    handleToggleAssistant();
                  }}
                  role="switch"
                  aria-checked={aiEnabled}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-all ${
                    aiEnabled ? 'bg-accent-amber/10 text-accent-amber' : 'text-text-secondary hover:bg-bg-card'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4" />
                    AI Assistant
                  </span>
                  <span className="text-xs font-bold">{aiEnabled ? 'ON' : 'OFF'}</span>
                </button>
                <Link
                  to={`/assistant?from=${encodeURIComponent(`${location.pathname}${location.search}`)}`}
                  className={`flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-medium transition-all ${
                    location.pathname === '/assistant' ? 'bg-accent-amber/10 text-accent-amber' : 'text-text-secondary hover:bg-bg-card'
                  }`}
                >
                  <Settings2 className="w-4 h-4" />
                  AI Providers & Settings
                </Link>
              </div>
            </div>
          </div>
        )}
      </nav>

      {/* Global Search Command Modal */}
      {searchOpen && (
        <div
          className="fixed inset-0 z-[120] flex items-start justify-center pt-[12vh] px-4 bg-black/70 backdrop-blur-sm animate-fade-in"
          onClick={closeSearch}
          role="dialog"
          aria-modal="true"
          aria-label="Search mutual funds"
        >
          <div
            className="w-full max-w-2xl bg-bg-surface border border-border rounded-2xl shadow-[0_24px_80px_rgba(0,0,0,0.65)] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Input Row */}
            <div className="relative flex items-center border-b border-border focus-within:border-accent-amber/60 transition-colors">
              <Search className="w-5 h-5 text-accent-amber ml-4 shrink-0 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                placeholder="Search 14,000+ mutual funds by name or AMC…"
                value={query}
                onChange={e => setQuery(e.target.value)}
                onKeyDown={handleKeyDown}
                className="w-full bg-transparent px-3.5 py-4 text-base text-text-primary placeholder:text-text-muted outline-none focus:outline-none focus-visible:outline-none border-0"
                role="combobox"
                aria-expanded={results.length > 0}
                aria-haspopup="listbox"
                aria-label="Search mutual funds"
                aria-autocomplete="list"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => { clearSearch(); searchInputRef.current?.focus(); }}
                  className="p-2 text-text-muted hover:text-text-primary transition-colors rounded-lg"
                  aria-label="Clear search"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={closeSearch}
                className="mr-4 px-2 py-1 rounded-md text-[11px] font-semibold bg-bg-card border border-border text-text-muted hover:text-text-primary transition-colors shrink-0"
              >
                Esc
              </button>
            </div>

            {/* Results / Quick Presets */}
            <div className="max-h-[60vh] overflow-y-auto" role="listbox">
              {searching && (
                <div className="p-6 text-center text-text-muted text-sm">Searching mutual funds…</div>
              )}

              {!searching && query.length >= 2 && results.length === 0 && (
                <div className="p-8 text-center">
                  <p className="text-sm text-text-secondary">No funds found for &ldquo;{query}&rdquo;</p>
                  <p className="text-xs text-text-muted mt-1">Try searching by AMC name like SBI, HDFC, or Parag Parikh.</p>
                </div>
              )}

              {!searching && query.length < 2 && (
                <div className="px-5 py-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted mb-2.5">
                    Popular Searches
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {QUICK_SEARCH_PRESETS.map(preset => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => { setQuery(preset); searchInputRef.current?.focus(); }}
                        className="px-3 py-1.5 rounded-lg text-xs font-medium bg-bg-card border border-border text-text-secondary hover:text-accent-amber hover:border-accent-amber/40 transition-colors"
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {results.map((s, i) => (
                <button
                  key={s.schemeCode}
                  type="button"
                  onClick={() => handleSelectScheme(s.schemeCode)}
                  className={`w-full text-left px-4 py-3 flex items-center justify-between gap-3 border-b border-border/40 last:border-0 transition-colors cursor-pointer ${
                    i === highlightIdx ? 'bg-accent-amber/10' : 'hover:bg-bg-card-hover'
                  }`}
                  role="option"
                  aria-selected={i === highlightIdx}
                >
                  <div className="min-w-0 flex-1">
                    <div className={`text-sm font-medium ${i === highlightIdx ? 'text-accent-amber' : 'text-text-primary'}`}>
                      {s.schemeName}
                    </div>
                    <div className="text-xs text-text-muted mt-0.5">Scheme Code: {s.schemeCode}</div>
                  </div>
                  <ArrowRight className={`w-4 h-4 shrink-0 ${i === highlightIdx ? 'text-accent-amber' : 'text-text-muted/60'}`} />
                </button>
              ))}
            </div>

            {/* Footer Hints */}
            <div className="px-4 py-2.5 bg-bg-card/60 border-t border-border flex items-center justify-between text-[11px] text-text-muted">
              <div className="flex items-center gap-3">
                <span><kbd className="px-1 py-0.5 rounded bg-bg-surface border border-border text-[10px]">↑↓</kbd> Navigate</span>
                <span><kbd className="px-1 py-0.5 rounded bg-bg-surface border border-border text-[10px]">Enter</kbd> Open fund</span>
                <span><kbd className="px-1 py-0.5 rounded bg-bg-surface border border-border text-[10px]">Esc</kbd> Close</span>
              </div>
              <span className="hidden sm:inline">Shortcut: Ctrl + K</span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
