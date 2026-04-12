import { useState, useEffect, useRef, useCallback } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Search, Menu, X, BarChart3, Layers, GitCompare, Calculator, Eye, BookOpen } from 'lucide-react';
import useSearchSchemes from '../../hooks/useSearchSchemes';

const NAV_LINKS = [
  { to: '/', label: 'Discover', icon: Search },
  { to: '/categories', label: 'Categories', icon: Layers },
  { to: '/compare', label: 'Compare', icon: GitCompare },
  { to: '/watchlist', label: 'Watchlist', icon: Eye },
  { to: '/guide', label: 'Guide', icon: BookOpen },
  { to: '/tools/sip', label: 'Tools', icon: Calculator },
];

export default function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState(-1);
  const searchRef = useRef(null);
  const navigate = useNavigate();
  const location = useLocation();

  const { query, setQuery, results, searching, clearSearch } = useSearchSchemes();

  // Close mobile menu on route change — intentional UI reset
  useEffect(() => { setMobileOpen(false); setSearchOpen(false); clearSearch(); }, [location.pathname, clearSearch]); // eslint-disable-line react-hooks/set-state-in-effect

  // Reset highlight when results change — intentional UI reset
  useEffect(() => { setHighlightIdx(-1); }, [results]); // eslint-disable-line react-hooks/set-state-in-effect

  // Click outside to close search
  useEffect(() => {
    function handleClick(e) {
      if (searchRef.current && !searchRef.current.contains(e.target)) {
        setSearchOpen(false);
        clearSearch();
      }
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [clearSearch]);

  const handleSelectScheme = useCallback((code) => {
    clearSearch();
    setSearchOpen(false);
    navigate(`/fund/${code}`);
  }, [clearSearch, navigate]);

  const handleKeyDown = useCallback((e) => {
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
    } else if (e.key === 'Escape') {
      clearSearch();
      setSearchOpen(false);
    }
  }, [results, highlightIdx, clearSearch, handleSelectScheme]);

  const showDropdown = results.length > 0 || searching || (query.length >= 2 && !searching && results.length === 0);

  return (
    <nav className="sticky top-0 z-50 border-b border-border bg-bg-primary/80 backdrop-blur-xl" role="navigation" aria-label="Main navigation">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="flex items-center justify-between h-16">
          {/* Logo */}
          <Link to="/" className="flex items-center gap-2 shrink-0">
            <BarChart3 className="w-6 h-6 text-accent-amber" />
            <span className="text-lg font-bold text-text-highlight">
              Fund<span className="text-accent-amber">Lens</span>
            </span>
          </Link>

          {/* Desktop Nav */}
          <div className="hidden md:flex items-center gap-1">
            {NAV_LINKS.map(link => {
              const Icon = link.icon;
              const active = location.pathname === link.to || (link.to !== '/' && location.pathname.startsWith(link.to));
              return (
                <Link
                  key={link.to}
                  to={link.to}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium transition-all ${
                    active
                      ? 'bg-accent-amber/10 text-accent-amber'
                      : 'text-text-secondary hover:text-text-primary hover:bg-bg-card'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {link.label}
                </Link>
              );
            })}
          </div>

          {/* Search */}
          <div className="flex items-center gap-2" ref={searchRef}>
            <div className="relative">
              <button
                onClick={() => setSearchOpen(!searchOpen)}
                className="md:hidden p-2 rounded-lg text-text-secondary hover:text-text-primary hover:bg-bg-card transition-colors"
                aria-label="Toggle search"
              >
                <Search className="w-5 h-5" />
              </button>

              <div className={`${searchOpen ? 'absolute right-0 top-12 w-80' : 'hidden md:block'}`}>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
                  <input
                    type="text"
                    placeholder="Search mutual funds…"
                    value={query}
                    onChange={e => setQuery(e.target.value)}
                    onKeyDown={handleKeyDown}
                    className="search-input w-64 lg:w-80"
                    role="combobox"
                    aria-expanded={showDropdown}
                    aria-haspopup="listbox"
                    aria-label="Search mutual funds"
                    aria-autocomplete="list"
                  />
                </div>

                {/* Search Dropdown */}
                {showDropdown && (
                  <div className="absolute top-full mt-1 w-full bg-bg-card border border-border rounded-xl shadow-2xl overflow-hidden max-h-96 overflow-y-auto z-50" role="listbox">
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
                        onClick={() => handleSelectScheme(s.schemeCode)}
                        className={`w-full text-left px-4 py-3 hover:bg-bg-card-hover transition-colors border-b border-border/50 last:border-0 ${
                          i === highlightIdx ? 'bg-bg-card-hover' : ''
                        }`}
                        role="option"
                        aria-selected={i === highlightIdx}
                      >
                        <div className="text-sm text-text-primary font-medium truncate">{s.schemeName}</div>
                        <div className="text-xs text-text-muted mt-0.5">Code: {s.schemeCode}</div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Mobile hamburger */}
            <button
              onClick={() => setMobileOpen(!mobileOpen)}
              className="md:hidden p-2 rounded-lg text-text-secondary hover:text-text-primary hover:bg-bg-card transition-colors"
              aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={mobileOpen}
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Menu */}
      {mobileOpen && (
        <div className="md:hidden border-t border-border bg-bg-primary animate-fade-in">
          <div className="px-4 py-3 space-y-1">
            {NAV_LINKS.map(link => {
              const Icon = link.icon;
              const active = location.pathname === link.to;
              return (
                <Link
                  key={link.to}
                  to={link.to}
                  className={`flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-medium transition-all ${
                    active ? 'bg-accent-amber/10 text-accent-amber' : 'text-text-secondary'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {link.label}
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </nav>
  );
}
