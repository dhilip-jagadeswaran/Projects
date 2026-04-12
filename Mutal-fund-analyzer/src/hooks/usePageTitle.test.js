import { describe, it, expect, afterEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import usePageTitle from './usePageTitle';

describe('usePageTitle', () => {
  const originalTitle = document.title;

  afterEach(() => {
    document.title = originalTitle;
  });

  it('sets document title with page name and base title', () => {
    renderHook(() => usePageTitle('Compare Funds'));
    expect(document.title).toBe('Compare Funds — FundLens');
  });

  it('sets default title when no page name provided', () => {
    renderHook(() => usePageTitle());
    expect(document.title).toBe('FundLens — Mutual Fund Comparison Platform');
  });

  it('sets default title for empty string', () => {
    renderHook(() => usePageTitle(''));
    expect(document.title).toBe('FundLens — Mutual Fund Comparison Platform');
  });

  it('restores default title on unmount', () => {
    const { unmount } = renderHook(() => usePageTitle('Categories'));
    expect(document.title).toBe('Categories — FundLens');

    unmount();
    expect(document.title).toBe('FundLens — Mutual Fund Comparison Platform');
  });

  it('updates title when prop changes', () => {
    const { rerender } = renderHook(({ title }) => usePageTitle(title), {
      initialProps: { title: 'Page A' },
    });
    expect(document.title).toBe('Page A — FundLens');

    rerender({ title: 'Page B' });
    expect(document.title).toBe('Page B — FundLens');
  });
});
