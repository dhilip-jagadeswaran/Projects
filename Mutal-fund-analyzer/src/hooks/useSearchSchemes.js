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

  useEffect(() => {
    if (query.length < minChars) {
      setResults([]); // eslint-disable-line react-hooks/set-state-in-effect
      setSearching(false); // eslint-disable-line react-hooks/set-state-in-effect
      return;
    }

    setSearching(true);
    const timer = setTimeout(async () => {
      // Cancel previous in-flight request tracking
      const requestId = Date.now();
      abortRef.current = requestId;

      try {
        const data = await searchSchemes(query);
        // Only update if this is still the latest request
        if (abortRef.current === requestId) {
          setResults(data);
        }
      } catch {
        if (abortRef.current === requestId) {
          setResults([]);
        }
      }
      if (abortRef.current === requestId) {
        setSearching(false);
      }
    }, debounceMs);

    return () => clearTimeout(timer);
  }, [query, debounceMs, minChars]);

  const clearSearch = useCallback(() => {
    setQuery('');
    setResults([]);
    setSearching(false);
  }, []);

  return { query, setQuery, results, searching, clearSearch };
}
