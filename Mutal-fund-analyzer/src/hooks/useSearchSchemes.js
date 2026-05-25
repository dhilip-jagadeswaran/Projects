/**
 * Shared search hook — eliminates duplicated debounced search logic
 * across Home, Compare, and Navbar.
 */
import { useState, useEffect, useCallback, useRef } from 'react';
import { searchSchemes } from '../services/mfService';

/**
 * @param {Object} [options]
 * @param {number} [options.debounceMs=300] - Debounce delay
 * @param {number} [options.minChars=2] - Minimum characters to trigger search
 * @returns {{ query, setQuery, results, searching, clearSearch }}
 */
export default function useSearchSchemes({ debounceMs = 300, minChars = 2 } = {}) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const abortRef = useRef(null);

  const cancelInFlightSearch = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
  }, []);

  useEffect(() => {
    if (query.length < minChars) {
      cancelInFlightSearch();
      setResults([]); // eslint-disable-line react-hooks/set-state-in-effect
      setSearching(false); // eslint-disable-line react-hooks/set-state-in-effect
      return;
    }

    setSearching(true);
    const timer = setTimeout(async () => {
      cancelInFlightSearch();
      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const data = await searchSchemes(query, { signal: controller.signal });
        if (abortRef.current === controller) {
          setResults(data);
        }
      } catch (error) {
        if (error.name !== 'AbortError' && abortRef.current === controller) {
          setResults([]);
        }
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
          setSearching(false);
        }
      }
    }, debounceMs);

    return () => {
      clearTimeout(timer);
      cancelInFlightSearch();
    };
  }, [query, debounceMs, minChars, cancelInFlightSearch]);

  const clearSearch = useCallback(() => {
    cancelInFlightSearch();
    setQuery('');
    setResults([]);
    setSearching(false);
  }, [cancelInFlightSearch]);

  return { query, setQuery, results, searching, clearSearch };
}
