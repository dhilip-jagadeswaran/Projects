import { describe, it, expect } from 'vitest';
import { parseDateToISO, parseDate, formatDate, formatDateShort } from './dateUtils';

describe('parseDateToISO', () => {
  it('converts dd-MM-yyyy to ISO yyyy-MM-dd', () => {
    expect(parseDateToISO('28-03-2026')).toBe('2026-03-28');
  });

  it('converts single-digit day/month', () => {
    expect(parseDateToISO('5-1-2024')).toBe('2024-1-5');
  });

  it('returns ISO string as-is if already ISO format', () => {
    expect(parseDateToISO('2026-03-28')).toBe('2026-03-28');
  });

  it('returns today ISO date for null/undefined input', () => {
    const today = new Date().toISOString().split('T')[0];
    expect(parseDateToISO(null)).toBe(today);
    expect(parseDateToISO(undefined)).toBe(today);
    expect(parseDateToISO('')).toBe(today);
  });
});

describe('parseDate', () => {
  it('parses dd-MM-yyyy into correct Date', () => {
    const d = parseDate('15-06-2025');
    expect(d.getFullYear()).toBe(2025);
    expect(d.getMonth()).toBe(5); // June = 5
    expect(d.getDate()).toBe(15);
  });

  it('returns current date for empty input', () => {
    const d = parseDate('');
    const now = new Date();
    expect(d.getFullYear()).toBe(now.getFullYear());
  });

  it('parses ISO format as fallback', () => {
    const d = parseDate('2025-12-25');
    expect(d.getFullYear()).toBe(2025);
    expect(d.getMonth()).toBe(11); // December = 11
  });
});

describe('formatDate', () => {
  it('formats a date string in Indian locale', () => {
    const result = formatDate('01-01-2026');
    // en-IN: "1 Jan 2026"
    expect(result).toContain('Jan');
    expect(result).toContain('2026');
  });

  it('formats a Date object', () => {
    const result = formatDate(new Date(2026, 0, 1));
    expect(result).toContain('Jan');
    expect(result).toContain('2026');
  });
});

describe('formatDateShort', () => {
  it('returns short month + 2-digit year', () => {
    const result = formatDateShort('15-03-2026');
    expect(result).toContain('Mar');
    expect(result).toContain('26');
  });
});
