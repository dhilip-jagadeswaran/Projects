import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import useWatchlist from './useWatchlist';

describe('useWatchlist', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('starts with empty watchlist when localStorage is empty', () => {
    const { result } = renderHook(() => useWatchlist());
    expect(result.current.watchlist).toEqual([]);
  });

  it('loads existing watchlist from localStorage', () => {
    const existing = [{ schemeCode: '100', schemeName: 'Fund A', addedAt: 1000 }];
    localStorage.setItem('fundlens_watchlist', JSON.stringify(existing));

    const { result } = renderHook(() => useWatchlist());
    expect(result.current.watchlist).toEqual(existing);
  });

  it('handles corrupt localStorage gracefully', () => {
    localStorage.setItem('fundlens_watchlist', 'not-json{{{');

    const { result } = renderHook(() => useWatchlist());
    expect(result.current.watchlist).toEqual([]);
  });

  it('adds a fund to watchlist', () => {
    const { result } = renderHook(() => useWatchlist());

    act(() => {
      result.current.addToWatchlist('119598', 'SBI Bluechip Fund');
    });

    expect(result.current.watchlist).toHaveLength(1);
    expect(result.current.watchlist[0].schemeCode).toBe('119598');
    expect(result.current.watchlist[0].schemeName).toBe('SBI Bluechip Fund');
    expect(result.current.watchlist[0].addedAt).toBeGreaterThan(0);
  });

  it('does not add duplicate scheme codes', () => {
    const { result } = renderHook(() => useWatchlist());

    act(() => {
      result.current.addToWatchlist('119598', 'SBI Bluechip Fund');
    });
    act(() => {
      result.current.addToWatchlist('119598', 'SBI Bluechip Fund Again');
    });

    expect(result.current.watchlist).toHaveLength(1);
  });

  it('handles string/number scheme code coercion for dedup', () => {
    const { result } = renderHook(() => useWatchlist());

    act(() => {
      result.current.addToWatchlist(119598, 'SBI Bluechip Fund');
    });
    act(() => {
      result.current.addToWatchlist('119598', 'SBI Bluechip Fund');
    });

    expect(result.current.watchlist).toHaveLength(1);
  });

  it('removes a fund from watchlist', () => {
    const { result } = renderHook(() => useWatchlist());

    act(() => {
      result.current.addToWatchlist('100', 'Fund A');
      result.current.addToWatchlist('200', 'Fund B');
    });
    act(() => {
      result.current.removeFromWatchlist('100');
    });

    expect(result.current.watchlist).toHaveLength(1);
    expect(result.current.watchlist[0].schemeCode).toBe('200');
  });

  it('isWatched returns true for watched fund', () => {
    const { result } = renderHook(() => useWatchlist());

    act(() => {
      result.current.addToWatchlist('100', 'Fund A');
    });

    expect(result.current.isWatched('100')).toBe(true);
    expect(result.current.isWatched(100)).toBe(true); // number coercion
    expect(result.current.isWatched('999')).toBe(false);
  });

  it('clearWatchlist removes all items', () => {
    const { result } = renderHook(() => useWatchlist());

    act(() => {
      result.current.addToWatchlist('100', 'Fund A');
      result.current.addToWatchlist('200', 'Fund B');
    });
    act(() => {
      result.current.clearWatchlist();
    });

    expect(result.current.watchlist).toEqual([]);
  });

  it('persists to localStorage on change', () => {
    const { result } = renderHook(() => useWatchlist());

    act(() => {
      result.current.addToWatchlist('100', 'Fund A');
    });

    const stored = JSON.parse(localStorage.getItem('fundlens_watchlist'));
    expect(stored).toHaveLength(1);
    expect(stored[0].schemeCode).toBe('100');
  });

  it('handles localStorage.setItem failure silently', () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceeded');
    });

    const { result } = renderHook(() => useWatchlist());

    // Should not throw
    act(() => {
      result.current.addToWatchlist('100', 'Fund A');
    });

    expect(result.current.watchlist).toHaveLength(1);
    spy.mockRestore();
  });
});
