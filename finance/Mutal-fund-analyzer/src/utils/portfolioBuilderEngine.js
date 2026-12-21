/**
 * Pure portfolio analytics engine for FundLens Portfolio Builder Pro.
 * All metrics are derived strictly from real scheme data returned by /api/compare.
 */

import { parseDate } from './dateUtils.js';
import { calculateXIRR } from './xirrUtils.js';

const LTCG_EXEMPTION_INR = 125_000;
const LTCG_TAX_RATE = 0.125;

export function getSchemeCode(fund) {
  return String(fund?.meta?.scheme_code ?? fund?.schemeCode ?? '');
}

/**
 * Strip bulky daily NAV history before persisting to localStorage.
 * Full NAV history is hydrated lazily from the proxy for real backtesting.
 */
export function slimFundForStorage(fund) {
  if (!fund || typeof fund !== 'object') return null;
  return {
    meta: fund.meta || {},
    metrics: fund.metrics || {},
    status: fund.status || 'SUCCESS',
  };
}

/**
 * Rank Direct Growth candidates by composite risk-adjusted score and prefer unique AMCs
 * across blueprint sleeves so users avoid accidental single-AMC concentration.
 */
export function pickDiversifiedBlueprintFunds(blueprint, sleeveCandidatesList = []) {
  const usedCodes = new Set();
  const usedAmcs = new Set();
  const picked = [];
  const weights = {};

  blueprint.sleeves.forEach((sleeve, idx) => {
    const candidates = Array.isArray(sleeveCandidatesList[idx]) ? sleeveCandidatesList[idx] : [];
    const scored = [...candidates]
      .filter(f => f?.meta?.scheme_code && f?.metrics && (f.metrics['5Y'] !== undefined || f.metrics['3Y'] !== undefined))
      .map(f => {
        const ret = Number(f.metrics['5Y'] ?? f.metrics['3Y'] ?? 0);
        const sharpe = Number(f.metrics.sharpe ?? f.metrics.sharpeRatio ?? 0);
        const ddPenalty = Number(f.metrics.maxDrawdown ?? 0) * 0.08;
        const composite = ret + (Number.isFinite(sharpe) ? sharpe * 3.5 : 0) - (Number.isFinite(ddPenalty) ? ddPenalty : 0);
        return { fund: f, composite };
      })
      .sort((a, b) => b.composite - a.composite);

    const unused = scored.filter(s => !usedCodes.has(getSchemeCode(s.fund)));
    const uniqueAmc = unused.find(s => !usedAmcs.has(String(s.fund.meta?.fund_house || '').trim().toLowerCase()));
    const chosen = (uniqueAmc || unused[0])?.fund;

    if (chosen) {
      const code = getSchemeCode(chosen);
      usedCodes.add(code);
      const amc = String(chosen.meta?.fund_house || '').trim().toLowerCase();
      if (amc) usedAmcs.add(amc);
      picked.push(chosen);
      weights[code] = sleeve.weightPct;
    }
  });

  return { funds: picked, weights };
}

export function classifyAssetClass(fund) {
  const cat = String(fund?.meta?.scheme_category || '').toLowerCase();
  const type = String(fund?.meta?.scheme_type || '').toLowerCase();
  const name = String(fund?.meta?.scheme_name || '').toLowerCase();
  const text = `${cat} ${type} ${name}`;

  if (text.includes('gold') || text.includes('silver')) return 'gold';
  if (text.includes('international') || text.includes('overseas') || text.includes('global') || text.includes('nasdaq') || text.includes('s&p 500')) return 'international';
  if (text.includes('fund of funds') || text.includes('fof')) return 'fof';
  if (text.includes('hybrid') || text.includes('balanced') || text.includes('arbitrage') || text.includes('multi asset') || text.includes('equity savings')) return 'hybrid';
  if (text.includes('debt') || text.includes('liquid') || text.includes('gilt') || text.includes('bond') || text.includes('money market') || text.includes('overnight') || text.includes('ultra short') || text.includes('duration') || text.includes('credit risk')) return 'debt';
  if (text.includes('index') || text.includes('etf') || text.includes('nifty') || text.includes('sensex')) return 'index';
  return 'equity';
}

export function equalizeWeights(funds) {
  if (!Array.isArray(funds) || funds.length === 0) return {};
  const base = Math.floor(100 / funds.length);
  const remainder = 100 - base * funds.length;
  const weights = {};
  funds.forEach((f, idx) => {
    weights[getSchemeCode(f)] = base + (idx < remainder ? 1 : 0);
  });
  return weights;
}

/**
 * Returns normalized percentage weights summing to 100 for the supplied funds.
 */
export function normalizeWeights(funds, rawWeights = {}) {
  if (!Array.isArray(funds) || funds.length === 0) return {};
  const entries = funds.map(f => {
    const code = getSchemeCode(f);
    const val = Number(rawWeights?.[code]);
    return { code, val: Number.isFinite(val) && val > 0 ? val : 0 };
  });

  const total = entries.reduce((sum, e) => sum + e.val, 0);
  if (total <= 0) return equalizeWeights(funds);

  const normalized = {};
  entries.forEach(e => {
    normalized[e.code] = (e.val / total) * 100;
  });
  return normalized;
}

function weightedMetric(funds, weights, extractor) {
  let weightedSum = 0;
  let coveredWeight = 0;
  let coveredCount = 0;

  for (const f of funds) {
    const code = getSchemeCode(f);
    const w = weights[code] || 0;
    if (w <= 0) continue;
    const raw = extractor(f?.metrics || {});
    const val = raw === null || raw === undefined ? NaN : Number(raw);
    if (Number.isFinite(val)) {
      weightedSum += val * w;
      coveredWeight += w;
      coveredCount += 1;
    }
  }

  if (coveredWeight <= 0) {
    return { value: null, coveredCount: 0, totalCount: funds.length };
  }

  return {
    value: weightedSum / coveredWeight,
    coveredCount,
    totalCount: funds.length,
  };
}

export function computeWeightedMetrics(funds, rawWeights = {}) {
  const weights = normalizeWeights(funds, rawWeights);
  return {
    weights,
    return1Y: weightedMetric(funds, weights, m => m['1Y']),
    return3Y: weightedMetric(funds, weights, m => m['3Y']),
    return5Y: weightedMetric(funds, weights, m => m['5Y']),
    sinceInception: weightedMetric(funds, weights, m => m.sinceInception),
    sharpe: weightedMetric(funds, weights, m => m.sharpe ?? m.sharpeRatio),
    sortino: weightedMetric(funds, weights, m => m.sortino),
    calmar: weightedMetric(funds, weights, m => m.calmar),
    volatility: weightedMetric(funds, weights, m => m.volatility),
    volatility3Y: weightedMetric(funds, weights, m => m.volatility3Y),
    maxDrawdown: weightedMetric(funds, weights, m => m.maxDrawdown),
    currentDrawdown: weightedMetric(funds, weights, m => m.currentDrawdown),
    positiveMonthsPct: weightedMetric(funds, weights, m => m.positiveMonthsPct),
    fundAgeYears: weightedMetric(funds, weights, m => m.fundAgeYears),
    worstMonth: weightedMetric(funds, weights, m => m.worstMonth),
    bestMonth: weightedMetric(funds, weights, m => m.bestMonth),
  };
}

export function analyzeDiversification(funds, rawWeights = {}) {
  if (!Array.isArray(funds) || funds.length === 0) {
    return { assetClasses: [], warnings: [], amcCount: 0, categoryCount: 0 };
  }

  const weights = normalizeWeights(funds, rawWeights);
  const assetMap = {};
  const amcMap = {};
  const categoryMap = {};
  const warnings = [];

  for (const f of funds) {
    const code = getSchemeCode(f);
    const w = weights[code] || 0;
    const cls = classifyAssetClass(f);
    assetMap[cls] = (assetMap[cls] || 0) + w;

    const amc = (f?.meta?.fund_house || 'Unknown AMC').trim();
    if (!amcMap[amc]) amcMap[amc] = { count: 0, weight: 0 };
    amcMap[amc].count += 1;
    amcMap[amc].weight += w;

    const cat = (f?.meta?.scheme_category || 'Uncategorized').trim();
    if (!categoryMap[cat]) categoryMap[cat] = { count: 0, weight: 0 };
    categoryMap[cat].count += 1;
    categoryMap[cat].weight += w;

    if (funds.length > 1 && w > 40) {
      warnings.push({
        type: 'single-fund',
        severity: 'amber',
        message: `${f?.meta?.scheme_name?.split(' ').slice(0, 4).join(' ')} holds ${w.toFixed(0)}% of your plan — high single-fund concentration.`,
      });
    }
  }

  for (const [amc, info] of Object.entries(amcMap)) {
    if (info.count >= 2) {
      warnings.push({
        type: 'amc',
        severity: 'amber',
        message: `${info.count} funds (${info.weight.toFixed(0)}%) are from ${amc} — consider spreading across fund houses to reduce manager/AMC risk.`,
      });
    }
  }

  for (const [cat, info] of Object.entries(categoryMap)) {
    if (info.count >= 2) {
      warnings.push({
        type: 'category',
        severity: 'rose',
        message: `${info.count} funds (${info.weight.toFixed(0)}%) sit in "${cat}" — likely high stock overlap. Use Compare → Overlap to verify.`,
      });
    }
  }

  const assetClasses = Object.entries(assetMap)
    .map(([id, pct]) => ({ id, pct }))
    .sort((a, b) => b.pct - a.pct);

  if (funds.length >= 2 && assetClasses.length === 1 && assetClasses[0].id === 'equity') {
    warnings.push({
      type: 'asset-class',
      severity: 'info',
      message: '100% pure equity mix — adding hybrid, debt, or gold can cushion bear-market drawdowns.',
    });
  }

  return {
    assetClasses,
    warnings,
    amcCount: Object.keys(amcMap).length,
    categoryCount: Object.keys(categoryMap).length,
  };
}

/**
 * Year-by-year SIP simulation supporting annual step-up % and inflation adjustment.
 */
export function projectStepUpSIP({
  monthlySIP = 10_000,
  stepUpPct = 0,
  annualRatePct = 12,
  horizonYears = 10,
  inflationPct = 6,
}) {
  const safeSIP = Math.max(0, Number(monthlySIP ?? 10_000) || 0);
  const safeStep = Math.max(0, Math.min(50, Number(stepUpPct ?? 0) || 0)) / 100;
  const parsedHorizon = Number(horizonYears ?? 10);
  const safeYears = Math.max(1, Math.min(40, Math.round(Number.isFinite(parsedHorizon) ? parsedHorizon : 10)));
  const monthlyRate = (Number(annualRatePct ?? 12) || 0) / 100 / 12;
  const safeInflation = Math.max(0, Number(inflationPct ?? 6) || 0) / 100;

  let balance = 0;
  let flatBalance = 0;
  let invested = 0;
  let flatInvested = 0;
  const schedule = [];

  for (let year = 1; year <= safeYears; year++) {
    const yearSIP = safeSIP * Math.pow(1 + safeStep, year - 1);
    for (let m = 0; m < 12; m++) {
      balance = (balance + yearSIP) * (1 + monthlyRate);
      invested += yearSIP;

      flatBalance = (flatBalance + safeSIP) * (1 + monthlyRate);
      flatInvested += safeSIP;
    }

    const gains = Math.max(0, balance - invested);
    const stepUpBoost = Math.max(0, balance - flatBalance);
    const realValue = balance / Math.pow(1 + safeInflation, year);

    schedule.push({
      year,
      label: `Y${year}`,
      monthlySIP: Math.round(yearSIP),
      invested: Math.round(invested),
      gains: Math.round(gains),
      totalValue: Math.round(balance),
      flatValue: Math.round(flatBalance),
      stepUpBoost: Math.round(stepUpBoost),
      realValue: Math.round(realValue),
    });
  }

  const totalInvested = invested;
  const projectedValue = balance;
  const totalGains = Math.max(0, projectedValue - totalInvested);
  const realValue = projectedValue / Math.pow(1 + safeInflation, safeYears);
  const flatProjectedValue = flatBalance;
  const extraFromStepUp = Math.max(0, projectedValue - flatProjectedValue);

  return {
    totalInvested,
    projectedValue,
    totalGains,
    realValue,
    flatInvested,
    flatProjectedValue,
    extraFromStepUp,
    schedule,
  };
}

/**
 * Illustrative India Equity LTCG tax estimate (FY24-25+ rule: 12.5% above ₹1.25L/yr).
 */
export function estimateLTCGTax({ totalGains = 0, horizonYears = 10 }) {
  const gains = Math.max(0, Number(totalGains) || 0);
  const years = Math.max(1, Math.round(Number(horizonYears) || 1));

  const taxableLumpSum = Math.max(0, gains - LTCG_EXEMPTION_INR);
  const lumpSumTax = taxableLumpSum * LTCG_TAX_RATE;

  // Approximate maximum tax sheltered if harvesting up to ₹1.25L gain every year
  const maxExemptWithHarvesting = LTCG_EXEMPTION_INR * years;
  const taxableWithHarvesting = Math.max(0, gains - maxExemptWithHarvesting);
  const taxWithHarvesting = taxableWithHarvesting * LTCG_TAX_RATE;
  const potentialSavings = Math.max(0, lumpSumTax - taxWithHarvesting);

  return {
    exemptionPerYear: LTCG_EXEMPTION_INR,
    ratePct: LTCG_TAX_RATE * 100,
    lumpSumTax,
    taxWithHarvesting,
    potentialSavings,
  };
}

export function runStressTests({ corpus = 100_000, historicalMaxDrawdown = null }) {
  const safeCorpus = Math.max(0, Number(corpus) || 0);
  const scenarios = [
    { id: 'dip', label: 'Normal Pullback', dropPct: 10 },
    { id: 'correction', label: 'Severe Correction', dropPct: 25 },
    { id: 'crash', label: '2020-Style Crash', dropPct: 35 },
    { id: 'bear', label: 'Deep Bear Market', dropPct: 50 },
  ];

  if (Number.isFinite(Number(historicalMaxDrawdown)) && Number(historicalMaxDrawdown) > 0) {
    const dd = Math.min(95, Number(historicalMaxDrawdown));
    scenarios.unshift({
      id: 'historical',
      label: 'Plan Historical Max DD',
      dropPct: Number(dd.toFixed(1)),
      isHistorical: true,
    });
  }

  return scenarios.map(s => {
    const dropFrac = s.dropPct / 100;
    const lossAmount = safeCorpus * dropFrac;
    const remainingValue = safeCorpus - lossAmount;
    const recoveryGainPct = dropFrac >= 1 ? Infinity : ((1 / (1 - dropFrac)) - 1) * 100;
    return {
      ...s,
      lossAmount,
      remainingValue,
      recoveryGainPct,
    };
  });
}

function monthKeyFromDate(dateObj) {
  return `${dateObj.getFullYear()}-${String(dateObj.getMonth() + 1).padStart(2, '0')}`;
}

/**
 * Real historical monthly SIP backtest across shortlisted funds using actual daily NAVs.
 * Reuses calculateXIRR (Newton-Raphson + bisection fallback) for exact annualized return.
 */
export function computePortfolioBacktest({
  funds = [],
  rawWeights = {},
  monthlySIP = 10_000,
  lookbackYears = 5,
}) {
  const validFunds = funds.filter(f => Array.isArray(f?.data) && f.data.length >= 2);
  if (validFunds.length === 0) {
    return { available: false, reason: 'NAV history not loaded yet.', series: [] };
  }

  const weights = normalizeWeights(validFunds, rawWeights);
  const rawSipNum = Number(monthlySIP ?? 10_000);
  const safeSIP = Number.isFinite(rawSipNum) ? Math.max(0, rawSipNum) : 10_000;
  if (safeSIP <= 0) {
    return { available: false, reason: 'Monthly SIP must be greater than ₹0.', series: [] };
  }

  // Build map: schemeCode -> Map<'YYYY-MM', { date: Date, nav: number }> (first trading day of month)
  const monthlyMaps = validFunds.map(fund => {
    const rows = fund.data
      .map(row => {
        const dt = parseDate(row.date);
        const nav = parseFloat(row.nav);
        return dt && !Number.isNaN(dt.getTime()) && Number.isFinite(nav) && nav > 0
          ? { date: dt, nav }
          : null;
      })
      .filter(Boolean)
      .sort((a, b) => a.date.getTime() - b.date.getTime());

    const byMonth = new Map();
    for (const r of rows) {
      const key = monthKeyFromDate(r.date);
      if (!byMonth.has(key)) {
        byMonth.set(key, r);
      }
    }
    return { code: getSchemeCode(fund), byMonth, lastRow: rows[rows.length - 1] };
  });

  // Common overlapping months across ALL shortlisted funds
  let commonMonths = [...monthlyMaps[0].byMonth.keys()];
  for (let i = 1; i < monthlyMaps.length; i++) {
    const set = monthlyMaps[i].byMonth;
    commonMonths = commonMonths.filter(m => set.has(m));
  }
  commonMonths.sort();

  if (commonMonths.length < 6) {
    return {
      available: false,
      reason: 'Selected funds have fewer than 6 overlapping months of NAV history.',
      series: [],
    };
  }

  const maxMonths = lookbackYears && Number.isFinite(lookbackYears)
    ? Math.round(lookbackYears * 12)
    : commonMonths.length;
  const activeMonths = commonMonths.slice(-Math.min(commonMonths.length, maxMonths));

  const units = {};
  monthlyMaps.forEach(m => { units[m.code] = 0; });

  const cashflows = [];
  const series = [];
  let invested = 0;
  let prevTotalValue = 0;
  let twrIndex = 100;
  let twrPeak = 100;
  let maxDropPct = 0;
  let lastDate = null;

  for (const monthKey of activeMonths) {
    let totalValue = 0;
    let monthDate = null;

    for (const fm of monthlyMaps) {
      const point = fm.byMonth.get(monthKey);
      const alloc = safeSIP * ((weights[fm.code] || 0) / 100);
      units[fm.code] += alloc / point.nav;
      totalValue += units[fm.code] * point.nav;
      monthDate = point.date;
    }

    // Time-weighted index avoids masking market drawdowns behind fresh monthly SIP inflows
    const baseCapital = prevTotalValue + safeSIP;
    if (baseCapital > 0) {
      twrIndex = twrIndex * (totalValue / baseCapital);
      if (twrIndex > twrPeak) twrPeak = twrIndex;
      const dropPct = twrPeak > 0 ? ((twrPeak - twrIndex) / twrPeak) * 100 : 0;
      if (dropPct > maxDropPct) maxDropPct = dropPct;
    }
    prevTotalValue = totalValue;

    invested += safeSIP;
    lastDate = monthDate;
    cashflows.push({ amount: -safeSIP, date: monthDate });

    series.push({
      monthKey,
      label: monthDate.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' }),
      invested: Math.round(invested),
      value: Math.round(totalValue),
      gainPct: invested > 0 ? Number((((totalValue - invested) / invested) * 100).toFixed(2)) : 0,
    });
  }

  const finalValue = series[series.length - 1]?.value || 0;
  const totalGains = finalValue - invested;
  const absReturnPct = invested > 0 ? (totalGains / invested) * 100 : 0;

  let xirrPct = null;
  if (lastDate && cashflows.length >= 2 && finalValue > 0) {
    const terminalDate = new Date(lastDate.getTime() + 24 * 60 * 60 * 1000);
    const rate = calculateXIRR([...cashflows, { amount: finalValue, date: terminalDate }]);
    if (rate !== null && Number.isFinite(rate)) {
      xirrPct = Number((rate * 100).toFixed(2));
    }
  }

  return {
    available: true,
    monthsCount: activeMonths.length,
    startMonth: activeMonths[0],
    endMonth: activeMonths[activeMonths.length - 1],
    totalInvested: invested,
    finalValue,
    totalGains,
    absReturnPct,
    xirrPct,
    maxDropPct: Number(maxDropPct.toFixed(1)),
    series,
  };
}

/**
 * Goal-based glide path simulator: keeps equity steady during accumulation,
 * then steps equity down linearly toward defensive assets in the final deRiskYears.
 */
export function computeGlidePath({
  currentEquityPct = 80,
  horizonYears = 10,
  monthlySIP = 10_000,
  equityRatePct = 13,
  defensiveRatePct = 7,
  deRiskYears = 3,
  targetFinalEquityPct = 20,
}) {
  const rawYears = Number(horizonYears ?? 10);
  const years = Math.max(2, Math.min(40, Math.round(Number.isFinite(rawYears) ? rawYears : 10)));
  const rawStart = Number(currentEquityPct ?? 0);
  const startEq = Math.max(0, Math.min(100, Number.isFinite(rawStart) ? rawStart : 0));
  const rawFinal = Number(targetFinalEquityPct ?? 20);
  const finalEq = Math.min(startEq, Math.max(0, Math.min(100, Number.isFinite(rawFinal) ? rawFinal : 20)));
  const rawDeRisk = Number(deRiskYears ?? 3);
  const stepYears = Math.max(1, Math.min(years - 1, Math.round(Number.isFinite(rawDeRisk) ? rawDeRisk : 3)));
  const safeSIP = Math.max(0, Number(monthlySIP ?? 0) || 0);

  let glideBalance = 0;
  let staticBalance = 0;
  const schedule = [];

  for (let year = 1; year <= years; year++) {
    let equityPct = startEq;
    if (year > years - stepYears) {
      const progress = (year - (years - stepYears)) / stepYears;
      equityPct = startEq - (startEq - finalEq) * progress;
    }
    const defensivePct = 100 - equityPct;

    const glideAnnualRate = (equityPct / 100) * equityRatePct + (defensivePct / 100) * defensiveRatePct;
    const staticAnnualRate = (startEq / 100) * equityRatePct + ((100 - startEq) / 100) * defensiveRatePct;
    const gM = glideAnnualRate / 100 / 12;
    const sM = staticAnnualRate / 100 / 12;

    for (let m = 0; m < 12; m++) {
      glideBalance = (glideBalance + safeSIP) * (1 + gM);
      staticBalance = (staticBalance + safeSIP) * (1 + sM);
    }

    const roundedEq = Number(equityPct.toFixed(0));
    schedule.push({
      year,
      label: `Y${year}`,
      equityPct: roundedEq,
      defensivePct: 100 - roundedEq,
      glideValue: Math.round(glideBalance),
      staticValue: Math.round(staticBalance),
    });
  }

  const last = schedule[schedule.length - 1];
  const staticCrashLoss = last.staticValue * (startEq / 100) * 0.35;
  const glideCrashLoss = last.glideValue * (last.equityPct / 100) * 0.35;
  const crashLossSaved = Math.max(0, staticCrashLoss - glideCrashLoss);

  return {
    schedule,
    finalStaticValue: last.staticValue,
    finalGlideValue: last.glideValue,
    staticCrashLoss: Math.round(staticCrashLoss),
    glideCrashLoss: Math.round(glideCrashLoss),
    crashLossSaved: Math.round(crashLossSaved),
  };
}

/**
 * Tax-efficient rebalancing planner using ONLY fresh SIP inflows (zero selling, zero tax/exit load).
 */
export function computeFreshSIPRebalance({
  funds = [],
  currentWeights = {},
  targetWeights = {},
  totalPortfolioValue = 500_000,
  monthlySIP = 15_000,
}) {
  if (!Array.isArray(funds) || funds.length === 0) {
    return { rows: [], totalShortfall: 0, monthsToRebalance: 0 };
  }

  const value = Math.max(0, Number(totalPortfolioValue ?? 0) || 0);
  const rawSip = Number(monthlySIP ?? 15_000);
  const sip = Number.isFinite(rawSip) ? Math.max(0, rawSip) : 15_000;
  if (sip <= 0) {
    return { rows: [], totalShortfall: 0, monthsToRebalance: 0 };
  }
  const curNorm = normalizeWeights(funds, currentWeights);
  const tgtNorm = normalizeWeights(funds, targetWeights);

  let totalShortfall = 0;
  const rows = funds.map(f => {
    const code = getSchemeCode(f);
    const curPct = curNorm[code] || 0;
    const tgtPct = tgtNorm[code] || 0;
    const currentAmount = (value * curPct) / 100;
    const targetAmount = (value * tgtPct) / 100;
    const diffAmount = targetAmount - currentAmount; // >0 = underweight (needs fresh SIP)
    const driftPct = curPct - tgtPct; // >0 = overweight

    if (diffAmount > 0) totalShortfall += diffAmount;
    return {
      code,
      name: f?.meta?.scheme_name || code,
      curPct,
      tgtPct,
      driftPct,
      currentAmount,
      targetAmount,
      diffAmount,
      status: driftPct > 3 ? 'overweight' : driftPct < -3 ? 'underweight' : 'on-target',
    };
  });

  // Allocate fresh monthly SIP proportionally across underweight funds
  const withSipPlan = rows.map(r => ({
    ...r,
    suggestedMonthlySIP: totalShortfall > 0 && r.diffAmount > 0
      ? Math.round((r.diffAmount / totalShortfall) * sip)
      : 0,
  }));

  return {
    rows: withSipPlan,
    totalShortfall: Math.round(totalShortfall),
    monthsToRebalance: totalShortfall > 0 ? Math.ceil(totalShortfall / sip) : 0,
  };
}
