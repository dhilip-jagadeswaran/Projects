import { describe, it, expect } from 'vitest';
import { CATEGORIES, CATEGORY_COLORS, classifyScheme, getCategoryColor } from './categories';

describe('CATEGORIES', () => {
  it('has 7 top-level categories', () => {
    expect(CATEGORIES).toHaveLength(7);
  });

  it('each category has required fields', () => {
    for (const cat of CATEGORIES) {
      expect(cat).toHaveProperty('id');
      expect(cat).toHaveProperty('name');
      expect(cat).toHaveProperty('emoji');
      expect(cat).toHaveProperty('color');
      expect(cat).toHaveProperty('description');
      expect(cat).toHaveProperty('subCategories');
      expect(cat.subCategories.length).toBeGreaterThan(0);
    }
  });

  it('each sub-category has id, name, description', () => {
    for (const cat of CATEGORIES) {
      for (const sub of cat.subCategories) {
        expect(sub).toHaveProperty('id');
        expect(sub).toHaveProperty('name');
        expect(sub).toHaveProperty('description');
      }
    }
  });
});

describe('CATEGORY_COLORS', () => {
  it('has all 6 category color keys', () => {
    expect(Object.keys(CATEGORY_COLORS)).toEqual(
      expect.arrayContaining(['equity', 'debt', 'hybrid', 'index', 'solution', 'fof'])
    );
  });

  it('each color has bg, text, border properties', () => {
    for (const color of Object.values(CATEGORY_COLORS)) {
      expect(color).toHaveProperty('bg');
      expect(color).toHaveProperty('text');
      expect(color).toHaveProperty('border');
    }
  });
});

describe('classifyScheme', () => {
  it('classifies equity schemes', () => {
    expect(classifyScheme('Open Ended (Equity Scheme - Large Cap Fund)')).toBe('equity');
    expect(classifyScheme('Open Ended (Equity Scheme - Mid Cap Fund)')).toBe('equity');
  });

  it('classifies debt schemes', () => {
    expect(classifyScheme('Open Ended (Debt Scheme - Liquid Fund)')).toBe('debt');
    expect(classifyScheme('Open Ended (Gilt Fund)')).toBe('debt');
    expect(classifyScheme('Open Ended (Debt Scheme - Money Market Fund)')).toBe('debt');
    expect(classifyScheme('Open Ended (Debt Scheme - Corporate Bond Fund)')).toBe('debt');
  });

  it('classifies hybrid schemes', () => {
    expect(classifyScheme('Open Ended (Hybrid Scheme - Aggressive Hybrid Fund)')).toBe('hybrid');
    expect(classifyScheme('Open Ended (Hybrid Scheme - Balanced Advantage Fund)')).toBe('hybrid');
    expect(classifyScheme('Open Ended (Hybrid Scheme - Arbitrage Fund)')).toBe('hybrid');
  });

  it('classifies index/ETF from equity type with index name', () => {
    expect(classifyScheme('Open Ended (Equity Scheme)', 'Nifty 50 Index Fund')).toBe('index');
    expect(classifyScheme('Open Ended (Equity Scheme)', 'HDFC Sensex Index Fund')).toBe('index');
    expect(classifyScheme('Open Ended (Equity Scheme)', 'Some ETF Fund')).toBe('index');
  });

  it('classifies solution-oriented from equity type with ELSS name', () => {
    // Note: classifyScheme checks name (not type) for 'elss' inside equity branch
    expect(classifyScheme('Open Ended (Equity Scheme - ELSS)', 'Axis ELSS Tax Saver Direct Growth')).toBe('solution');
    expect(classifyScheme('Open Ended (Equity Scheme)', 'Axis ELSS Tax Saver')).toBe('solution');
  });

  it('classifies solution-oriented schemes', () => {
    expect(classifyScheme('Open Ended (Solution Oriented - Retirement Fund)')).toBe('solution');
    expect(classifyScheme('Open Ended (Solution Oriented - Children Fund)')).toBe('solution');
  });

  it('classifies FoF schemes', () => {
    expect(classifyScheme('Open Ended (Fund of Funds - Domestic)')).toBe('fof');
    expect(classifyScheme('Open Ended (Fund of Funds - Overseas)')).toBe('fof');
  });

  it('classifies index ETF from type', () => {
    expect(classifyScheme('Open Ended (Index Fund)')).toBe('index');
    expect(classifyScheme('Open Ended (ETF)')).toBe('index');
  });

  it('falls back to name-based heuristics', () => {
    expect(classifyScheme('Unknown', 'Liquid Fund Direct Growth')).toBe('debt');
    expect(classifyScheme('Unknown', 'Overnight Fund Direct')).toBe('debt');
    expect(classifyScheme('Unknown', 'Balanced Advantage Fund')).toBe('hybrid');
    expect(classifyScheme('Unknown', 'Nifty Index Fund')).toBe('index');
    expect(classifyScheme('Unknown', 'Tax Saver Fund')).toBe('solution');
  });

  it('defaults to equity when unrecognized', () => {
    expect(classifyScheme('Completely Unknown', 'Unknown Fund')).toBe('equity');
    expect(classifyScheme()).toBe('equity');
  });
});

describe('getCategoryColor', () => {
  it('returns correct color for known categories', () => {
    expect(getCategoryColor('equity')).toBe(CATEGORY_COLORS.equity);
    expect(getCategoryColor('debt')).toBe(CATEGORY_COLORS.debt);
    expect(getCategoryColor('hybrid')).toBe(CATEGORY_COLORS.hybrid);
  });

  it('defaults to equity color for unknown category', () => {
    expect(getCategoryColor('nonexistent')).toBe(CATEGORY_COLORS.equity);
    expect(getCategoryColor(undefined)).toBe(CATEGORY_COLORS.equity);
  });
});
