import { useState, useCallback, useEffect } from 'react';

const STORAGE_KEY = 'fundlens_watchlist';

/**
 * localStorage-backed watchlist hook
 * @returns {{ watchlist, addToWatchlist, removeFromWatchlist, isWatched, clearWatchlist }}
 */
export default function useWatchlist() {
  const [watchlist, setWatchlist] = useState(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      const parsed = stored ? JSON.parse(stored) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  // Persist to localStorage on change
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(watchlist));
    } catch {
      // Storage full or unavailable — silently ignore
    }
  }, [watchlist]);

  const addToWatchlist = useCallback((schemeCode, schemeName) => {
    setWatchlist(prev => {
      if (prev.some(item => String(item.schemeCode) === String(schemeCode))) return prev;
      return [...prev, { schemeCode: String(schemeCode), schemeName, addedAt: Date.now() }];
    });
  }, []);

  const removeFromWatchlist = useCallback((schemeCode) => {
    setWatchlist(prev => prev.filter(item => String(item.schemeCode) !== String(schemeCode)));
  }, []);

  const isWatched = useCallback((schemeCode) => {
    return watchlist.some(item => String(item.schemeCode) === String(schemeCode));
  }, [watchlist]);

  const clearWatchlist = useCallback(() => {
    setWatchlist([]);
  }, []);

  return { watchlist, addToWatchlist, removeFromWatchlist, isWatched, clearWatchlist };
}
