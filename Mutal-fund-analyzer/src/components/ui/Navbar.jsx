import { useState, useEffect, useRef, useCallback } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Search, Menu, X, BarChart3, Layers, GitCompare, Calculator, Eye, BookOpen, LogOut, Briefcase, Compass } from 'lucide-react';
import useSearchSchemes from '../../hooks/useSearchSchemes';
import { useAuth } from '../../context/AuthContext';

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

export default function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState(-1);
  const searchRef = useRef(null);
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuth();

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
  const isToolsActive = location.pathname.startsWith('/tools');

  return (
    <nav className="sticky top-0 z-50 border-b border-border bg-bg-primary/80 backdrop-blur-xl" role="navigation" aria-label="Main navigation">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="flex items-center justify-between h-16">
          {/* Logo */}
          <Link to="/" className="flex items-center gap-2 shrink-0">
            <BarChart3 className="w-6 h-6 text-accent-amber" />
            <span className="text-lg font-bold text-text-highlight">
              Funda<span className="text-accent-amber">Metrix</span>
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
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium transition-all ${active
                      ? 'bg-accent-amber/10 text-accent-amber'
                      : 'text-text-secondary hover:text-text-primary hover:bg-bg-card'
                    }`}
                >
                  <Icon className="w-4 h-4" />
                  {link.label}
                </Link>
              );
            })}

            {/* Tools Dropdown */}
            <div className="relative group/tools">
              <button
                className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium transition-all ${isToolsActive
                    ? 'bg-accent-amber/10 text-accent-amber'
                    : 'text-text-secondary hover:text-text-primary hover:bg-bg-card'
                  }`}
              >
                <Calculator className="w-4 h-4" />
                Tools
              </button>
              <div className="absolute left-0 top-full pt-2 w-56 opacity-0 pointer-events-none group-hover/tools:opacity-100 group-hover/tools:pointer-events-auto transition-all duration-200 z-[100] origin-top transform scale-95 group-hover/tools:scale-100">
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

          {/* Search + User */}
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
                        className={`w-full text-left px-4 py-3 hover:bg-bg-card-hover transition-colors border-b border-border/50 last:border-0 ${i === highlightIdx ? 'bg-bg-card-hover' : ''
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

            {/* User Avatar + Logout */}
            {user && (
              <div className="hidden md:flex items-center gap-2 ml-2 pl-2 border-l border-border/50">
                <div className="relative group/user">
                  <button className="flex items-center gap-2 rounded-full" aria-label="User menu">
                    {user.picture ? (
                      <img src={user.picture} alt={user.name} className="w-8 h-8 rounded-full border-2 border-accent-amber/30" />
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-accent-amber/20 border border-accent-amber/30 flex items-center justify-center text-accent-amber text-sm font-bold">
                        {user.name?.[0]?.toUpperCase() ?? 'U'}
                      </div>
                    )}
                  </button>
                  {/* Dropdown on hover with pt-[22px] to clear navbar and create hover bridge */}
                  <div className="absolute -right-[12px] top-full pt-[22px] w-56 opacity-0 pointer-events-none group-hover/user:opacity-100 group-hover/user:pointer-events-auto transition-all duration-200 z-[100] origin-top-right transform scale-95 group-hover/user:scale-100">
                    <div className="bg-bg-surface border border-border/60 rounded-xl shadow-[0_8px_30px_rgb(0,0,0,0.5)] p-2 relative">
                      {/* Triangle pointer pointing precisely to the center of the 32px avatar */}
                      <div className="absolute -top-[6px] right-[22px] w-3 h-3 bg-bg-surface border-t border-l border-border/60 transform rotate-45 rounded-tl-sm z-0"></div>

                      <div className="relative z-10">
                        <div className="px-3 py-2.5 border-b border-border/60 mb-1">
                          <p className="text-sm font-bold text-text-primary truncate">{user.name}</p>
                          <p className="text-[11px] text-text-muted truncate mt-0.5 font-medium">{user.email}</p>
                        </div>
                        <button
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
              </div>
            )}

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
                  className={`flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-medium transition-all ${active ? 'bg-accent-amber/10 text-accent-amber' : 'text-text-secondary'
                    }`}
                >
                  <Icon className="w-4 h-4" />
                  {link.label}
                </Link>
              );
            })}
            {/* Tools in mobile */}
            <div className="pt-1 border-t border-border/30 mt-1">
              {TOOLS_ITEMS.map(item => (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-medium transition-all ${
                    location.pathname === item.to ? 'bg-accent-amber/10 text-accent-amber' : 'text-text-secondary'
                  }`}
                >
                  <Calculator className="w-4 h-4" />
                  {item.label}
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}
    </nav>
  );
}
