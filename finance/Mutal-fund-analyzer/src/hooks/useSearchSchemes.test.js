import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import useSearchSchemes from './useSearchSchemes';

// Mock the mfService module
vi.mock('../services/mfService', () => ({
  searchSchemes: vi.fn(),
}));

import { searchSchemes } from '../services/mfService';

describe('useSearchSchemes', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    searchSchemes.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function expectSearchCalledWithQuery(query) {
    expect(searchSchemes).toHaveBeenCalledWith(
      query,
      expect.objectContaining({
        signal: expect.any(AbortSignal),
      })
    );
  }

  it('starts with empty state', () => {
    const { result } = renderHook(() => useSearchSchemes());
    expect(result.current.query).toBe('');
    expect(result.current.results).toEqual([]);
    expect(result.current.searching).toBe(false);
  });

  it('does not search when query is below minChars', () => {
    const { result } = renderHook(() => useSearchSchemes());

    act(() => {
      result.current.setQuery('a');
    });
    vi.advanceTimersByTime(500);

    expect(searchSchemes).not.toHaveBeenCalled();
    expect(result.current.results).toEqual([]);
  });

  it('searches after debounce when query meets minChars', async () => {
    const mockResults = [{ schemeCode: '100', schemeName: 'SBI Fund' }];
    searchSchemes.mockResolvedValue(mockResults);

    const { result } = renderHook(() => useSearchSchemes({ debounceMs: 200 }));

    act(() => {
      result.current.setQuery('SBI');
    });

    // Before debounce fires
    expect(searchSchemes).not.toHaveBeenCalled();
    expect(result.current.searching).toBe(true);

    // After debounce
    await act(async () => {
      vi.advanceTimersByTime(200);
    });

    expectSearchCalledWithQuery('SBI');
    expect(result.current.results).toEqual(mockResults);
    expect(result.current.searching).toBe(false);
  });

  it('debounces rapid typing — only fires once', async () => {
    searchSchemes.mockResolvedValue([]);

    const { result } = renderHook(() => useSearchSchemes({ debounceMs: 300 }));

    act(() => { result.current.setQuery('SB'); });
    vi.advanceTimersByTime(100);
    act(() => { result.current.setQuery('SBI'); });
    vi.advanceTimersByTime(100);
    act(() => { result.current.setQuery('SBI B'); });

    await act(async () => {
      vi.advanceTimersByTime(300);
    });

    // Only the last query should have been searched
    expect(searchSchemes).toHaveBeenCalledTimes(1);
    expectSearchCalledWithQuery('SBI B');
  });

  it('clearSearch resets everything', async () => {
    searchSchemes.mockResolvedValue([{ schemeCode: '100', schemeName: 'Test' }]);

    const { result } = renderHook(() => useSearchSchemes({ debounceMs: 100 }));

    act(() => { result.current.setQuery('Test'); });
    await act(async () => { vi.advanceTimersByTime(100); });

    expect(result.current.results).toHaveLength(1);

    act(() => { result.current.clearSearch(); });

    expect(result.current.query).toBe('');
    expect(result.current.results).toEqual([]);
    expect(result.current.searching).toBe(false);
  });

  it('handles API errors gracefully', async () => {
    searchSchemes.mockRejectedValue(new Error('Network error'));

    const { result } = renderHook(() => useSearchSchemes({ debounceMs: 100 }));

    act(() => { result.current.setQuery('fail'); });
    await act(async () => { vi.advanceTimersByTime(100); });

    expect(result.current.results).toEqual([]);
    expect(result.current.searching).toBe(false);
  });

  it('respects custom minChars', () => {
    const { result } = renderHook(() => useSearchSchemes({ minChars: 4 }));

    act(() => { result.current.setQuery('SBI'); });
    vi.advanceTimersByTime(500);

    expect(searchSchemes).not.toHaveBeenCalled();
  });

  it('clears results when query drops below minChars', async () => {
    searchSchemes.mockResolvedValue([{ schemeCode: '100', schemeName: 'Fund' }]);

    const { result } = renderHook(() => useSearchSchemes({ debounceMs: 100 }));

    act(() => { result.current.setQuery('Fund'); });
    await act(async () => { vi.advanceTimersByTime(100); });
    expect(result.current.results).toHaveLength(1);

    act(() => { result.current.setQuery('F'); });

    expect(result.current.results).toEqual([]);
  });
});
