import { describe, it, expect } from 'vitest';
import { formatINR, formatReturn, getReturnColor, formatAxisValue } from './formatUtils';

describe('formatINR', () => {
  it('formats crores (>= 1e7)', () => {
    expect(formatINR(15000000)).toBe('\u20B91.50 Cr');
    expect(formatINR(10000000)).toBe('\u20B91.00 Cr');
  });

  it('formats lakhs (>= 1e5)', () => {
    expect(formatINR(500000)).toBe('\u20B95.00 L');
    expect(formatINR(100000)).toBe('\u20B91.00 L');
  });

  it('formats smaller amounts with Indian locale', () => {
    const result = formatINR(50000);
    expect(result).toContain('\u20B9');
    expect(result).toContain('50,000');
  });

  it('formats zero', () => {
    expect(formatINR(0)).toBe('\u20B90');
  });
});

describe('formatReturn', () => {
  it('adds + sign for positive values', () => {
    expect(formatReturn(12.345)).toBe('+12.35%');
  });

  it('no sign prefix for negative values', () => {
    expect(formatReturn(-5.1)).toBe('-5.10%');
  });

  it('handles zero', () => {
    expect(formatReturn(0)).toBe('0.00%');
  });

  it('returns dash for null/undefined/NaN', () => {
    expect(formatReturn(null)).toBe('\u2014');
    expect(formatReturn(undefined)).toBe('\u2014');
    expect(formatReturn(NaN)).toBe('\u2014');
  });

  it('respects custom decimals', () => {
    expect(formatReturn(12.3456, 3)).toBe('+12.346%');
  });
});

describe('getReturnColor', () => {
  it('returns excellent for > 15', () => {
    expect(getReturnColor(20)).toBe('text-metric-excellent');
  });

  it('returns good for > 5', () => {
    expect(getReturnColor(10)).toBe('text-metric-good');
  });

  it('returns average for > 0', () => {
    expect(getReturnColor(3)).toBe('text-metric-average');
  });

  it('returns poor for > -5', () => {
    expect(getReturnColor(-2)).toBe('text-metric-poor');
  });

  it('returns bad for <= -5', () => {
    expect(getReturnColor(-10)).toBe('text-metric-bad');
  });
});

describe('formatAxisValue', () => {
  it('formats crores', () => {
    expect(formatAxisValue(20000000)).toBe('2.0Cr');
  });

  it('formats lakhs', () => {
    expect(formatAxisValue(500000)).toBe('5L');
  });

  it('formats thousands', () => {
    expect(formatAxisValue(5000)).toBe('5K');
  });

  it('returns small numbers as-is', () => {
    expect(formatAxisValue(42)).toBe('42');
  });
});
