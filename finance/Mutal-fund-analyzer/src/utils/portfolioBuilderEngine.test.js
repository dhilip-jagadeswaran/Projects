import { describe, it, expect } from 'vitest';
import {
  classifyAssetClass,
  equalizeWeights,
  normalizeWeights,
  computeWeightedMetrics,
  analyzeDiversification,
  projectStepUpSIP,
  estimateLTCGTax,
  runStressTests,
  slimFundForStorage,
  pickDiversifiedBlueprintFunds,
  computePortfolioBacktest,
  computeGlidePath,
  computeFreshSIPRebalance,
} from './portfolioBuilderEngine';
import { STRATEGY_BLUEPRINTS } from '../data/strategyBlueprints';

const FUND_A = {
  meta: {
    scheme_code: '100',
    scheme_name: 'Alpha Equity Fund Direct Plan Growth',
    fund_house: 'Alpha AMC',
    scheme_category: 'Equity Scheme - Large Cap Fund',
  },
  metrics: {
    '1Y': 18,
    '3Y': 16,
    '5Y': 20,
    sharpe: 1.2,
    sortino: 1.6,
    calmar: 0.9,
    volatility: 14,
    maxDrawdown: 22,
    positiveMonthsPct: 68,
    fundAgeYears: 10,
  },
};

const FUND_B = {
  meta: {
    scheme_code: '200',
    scheme_name: 'Alpha Flexi Fund Direct Plan Growth',
    fund_house: 'Alpha AMC',
    scheme_category: 'Equity Scheme - Large Cap Fund',
  },
  metrics: {
    '1Y': 10,
    '3Y': 12,
    '5Y': 10,
    sharpe: 0.8,
    volatility: 18,
    maxDrawdown: 30,
    positiveMonthsPct: 60,
    fundAgeYears: 6,
  },
};

const FUND_C_DEBT = {
  meta: {
    scheme_code: '300',
    scheme_name: 'Safe Liquid Fund Direct Plan Growth',
    fund_house: 'Beta AMC',
    scheme_category: 'Debt Scheme - Liquid Fund',
  },
  metrics: {
    '1Y': 7,
    '3Y': 6.5,
    // Intentionally missing 5Y to verify re-normalization
    sharpe: 2.1,
    volatility: 1,
    maxDrawdown: 1,
    positiveMonthsPct: 99,
    fundAgeYears: 12,
  },
};

describe('portfolioBuilderEngine', () => {
  it('classifies asset classes from scheme metadata', () => {
    expect(classifyAssetClass(FUND_A)).toBe('equity');
    expect(classifyAssetClass(FUND_C_DEBT)).toBe('debt');
    expect(classifyAssetClass({ meta: { scheme_category: 'Hybrid - Balanced Advantage' } })).toBe('hybrid');
    expect(classifyAssetClass({ meta: { scheme_name: 'HDFC Gold Fund Direct' } })).toBe('gold');
    expect(classifyAssetClass({ meta: { scheme_name: 'UTI Nifty 50 Index Fund' } })).toBe('index');
  });

  it('equalizes and normalizes weights to 100%', () => {
    expect(equalizeWeights([FUND_A, FUND_B, FUND_C_DEBT])).toEqual({ '100': 34, '200': 33, '300': 33 });
    const norm = normalizeWeights([FUND_A, FUND_B], { '100': 3, '200': 1 });
    expect(norm['100']).toBeCloseTo(75, 5);
    expect(norm['200']).toBeCloseTo(25, 5);
  });

  it('computes weighted metrics and re-normalizes missing fields accurately', () => {
    const m = computeWeightedMetrics([FUND_A, FUND_B], { '100': 60, '200': 40 });
    expect(m.return5Y.value).toBeCloseTo(16.0, 5);
    expect(m.return3Y.value).toBeCloseTo(14.4, 5);
    expect(m.maxDrawdown.value).toBeCloseTo(25.2, 5);

    const withMissing = computeWeightedMetrics([FUND_A, FUND_C_DEBT], { '100': 50, '300': 50 });
    expect(withMissing.return5Y.value).toBeCloseTo(20, 5);
    expect(withMissing.return5Y.coveredCount).toBe(1);
    expect(withMissing.return5Y.totalCount).toBe(2);
  });

  it('flags single-fund, AMC, and category concentration warnings', () => {
    const diag = analyzeDiversification([FUND_A, FUND_B], { '100': 70, '200': 30 });
    const types = diag.warnings.map(w => w.type);
    expect(types).toContain('single-fund');
    expect(types).toContain('amc');
    expect(types).toContain('category');
    expect(types).toContain('asset-class');
  });

  it('projects step-up SIP above flat SIP and applies CPI inflation adjustment', () => {
    const flat = projectStepUpSIP({ monthlySIP: 10000, stepUpPct: 0, annualRatePct: 12, horizonYears: 10, inflationPct: 6 });
    const step = projectStepUpSIP({ monthlySIP: 10000, stepUpPct: 10, annualRatePct: 12, horizonYears: 10, inflationPct: 6 });

    expect(step.totalInvested).toBeGreaterThan(flat.totalInvested);
    expect(step.projectedValue).toBeGreaterThan(flat.projectedValue);
    expect(step.extraFromStepUp).toBeCloseTo(step.projectedValue - flat.projectedValue, 2);
    expect(step.realValue).toBeCloseTo(step.projectedValue / Math.pow(1.06, 10), 2);
    expect(step.schedule).toHaveLength(10);
  });

  it('estimates India equity LTCG tax and annual harvesting savings', () => {
    const tax = estimateLTCGTax({ totalGains: 525_000, horizonYears: 5 });
    expect(tax.lumpSumTax).toBeCloseTo((525_000 - 125_000) * 0.125, 2);
    expect(tax.taxWithHarvesting).toBe(0);
    expect(tax.potentialSavings).toBeCloseTo(tax.lumpSumTax, 2);
  });

  it('calculates exact drawdown losses and breakeven recovery percentages', () => {
    const results = runStressTests({ corpus: 1_000_000, historicalMaxDrawdown: 22 });
    const hist = results.find(s => s.id === 'historical');
    const c25 = results.find(s => s.id === 'correction');
    const bear = results.find(s => s.id === 'bear');

    expect(hist.dropPct).toBe(22);
    expect(c25.lossAmount).toBe(250_000);
    expect(c25.remainingValue).toBe(750_000);
    expect(c25.recoveryGainPct).toBeCloseTo(33.333, 2);
    expect(bear.recoveryGainPct).toBeCloseTo(100, 5);
  });

  it('validates all 6 strategy blueprints sum strictly to 100% with <= 5 sleeves', () => {
    expect(STRATEGY_BLUEPRINTS).toHaveLength(6);
    for (const bp of STRATEGY_BLUEPRINTS) {
      expect(bp.sleeves.length).toBeGreaterThanOrEqual(3);
      expect(bp.sleeves.length).toBeLessThanOrEqual(5);
      const total = bp.sleeves.reduce((s, sl) => s + sl.weightPct, 0);
      expect(total).toBe(100);
    }
  });

  it('slimFundForStorage strips daily NAV arrays', () => {
    const slim = slimFundForStorage({ ...FUND_A, data: [{ date: '01-01-2025', nav: '100' }] });
    expect(slim.meta.scheme_code).toBe('100');
    expect(slim.metrics['5Y']).toBe(20);
    expect(slim.data).toBeUndefined();
  });

  it('pickDiversifiedBlueprintFunds prefers unique AMCs across sleeves', () => {
    const bp = { sleeves: [{ weightPct: 60 }, { weightPct: 40 }] };
    const picked = pickDiversifiedBlueprintFunds(bp, [
      [FUND_A, FUND_B],
      [FUND_B, FUND_C_DEBT], // FUND_B is same AMC as FUND_A; should prefer FUND_C_DEBT
    ]);
    expect(picked.funds).toHaveLength(2);
    expect(picked.funds[0].meta.fund_house).toBe('Alpha AMC');
    expect(picked.funds[1].meta.fund_house).toBe('Beta AMC');
    expect(picked.weights['100']).toBe(60);
    expect(picked.weights['300']).toBe(40);
  });

  it('runs a real historical monthly SIP backtest with exact units & finite XIRR', () => {
    const makeNavSeries = (startNav, monthlyGrowth) => {
      const rows = [];
      for (let i = 0; i < 24; i++) {
        const y = 2024 + Math.floor(i / 12);
        const m = (i % 12) + 1;
        const nav = (startNav * Math.pow(1 + monthlyGrowth, i)).toFixed(2);
        rows.push({ date: `01-${String(m).padStart(2, '0')}-${y}`, nav });
      }
      return rows.reverse(); // match descending API order
    };

    const bt = computePortfolioBacktest({
      funds: [
        { ...FUND_A, data: makeNavSeries(100, 0.01) },
        { ...FUND_C_DEBT, data: makeNavSeries(50, 0.005) },
      ],
      rawWeights: { '100': 50, '300': 50 },
      monthlySIP: 10000,
      lookbackYears: 2,
    });

    expect(bt.available).toBe(true);
    expect(bt.monthsCount).toBe(24);
    expect(bt.totalInvested).toBe(240000);
    expect(bt.finalValue).toBeGreaterThan(240000);
    expect(bt.xirrPct).toBeGreaterThan(5);
    expect(bt.series).toHaveLength(24);
  });

  it('computes glide path de-risking and fresh-SIP rebalancing without selling', () => {
    const gp = computeGlidePath({
      currentEquityPct: 80,
      horizonYears: 10,
      monthlySIP: 10000,
      deRiskYears: 3,
      targetFinalEquityPct: 20,
    });
    expect(gp.schedule[0].equityPct).toBe(80);
    expect(gp.schedule[gp.schedule.length - 1].equityPct).toBe(20);
    expect(gp.crashLossSaved).toBeGreaterThan(0);

    const reb = computeFreshSIPRebalance({
      funds: [FUND_A, FUND_C_DEBT],
      currentWeights: { '100': 70, '300': 30 },
      targetWeights: { '100': 50, '300': 50 },
      totalPortfolioValue: 1_000_000,
      monthlySIP: 25_000,
    });
    expect(reb.totalShortfall).toBe(200_000);
    expect(reb.monthsToRebalance).toBe(8);
    expect(reb.rows.find(r => r.code === '300').suggestedMonthlySIP).toBe(25_000);
    expect(reb.rows.find(r => r.code === '100').suggestedMonthlySIP).toBe(0);
  });
});
