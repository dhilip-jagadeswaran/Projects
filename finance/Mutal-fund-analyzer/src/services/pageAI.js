const AI_MODE_OPTIONS = [
  { id: 'analyze', label: 'Analyze' },
  { id: 'explain', label: 'Explain' },
  { id: 'write', label: 'Write' },
  { id: 'act', label: 'Act' },
];

const MAX_LIST_ITEMS = 8;

const CATEGORY_FUND_SORT_META = {
  name: { label: 'Fund Name', metricKey: 'schemeName', direction: 'asc', supportsSortAction: true },
  '1y': { label: '1Y Return', metricKey: '1Y', direction: 'desc', supportsSortAction: true },
  '3y': { label: '3Y CAGR', metricKey: '3Y', direction: 'desc', supportsSortAction: true },
  '5y': { label: '5Y CAGR', metricKey: '5Y', direction: 'desc', supportsSortAction: true },
  risk: { label: 'Volatility', metricKey: 'volatility', direction: 'asc', supportsSortAction: true },
  nav: { label: 'NAV', metricKey: 'nav', direction: 'desc', supportsSortAction: true },
};

const CATEGORY_FUND_RANKING_SORTS = ['1y', '3y', '5y', 'risk', 'nav'];

const toCleanText = (value) => String(value || '').replace(/\s+/g, ' ').trim();

const toNumericValue = (value) => {
  if (value === null || value === undefined || value === '' || typeof value === 'boolean') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
};

const toPercent = (value, digits = 2) => {
  const num = toNumericValue(value);
  return num !== null ? `${num.toFixed(digits)}%` : 'N/A';
};

const toNumber = (value, digits = 2) => {
  const num = toNumericValue(value);
  return num !== null ? num.toFixed(digits) : 'N/A';
};

const toCurrency = (value, suffix = '') => {
  const num = toNumericValue(value);
  return num !== null
    ? `₹${num.toLocaleString('en-IN', { maximumFractionDigits: 0 })}${suffix}`
    : 'N/A';
};

const toCurrencyValue = (value, digits = 2) => {
  const num = toNumericValue(value);
  return num !== null ? `₹${num.toFixed(digits)}` : 'N/A';
};

const truncateList = (items = [], max = MAX_LIST_ITEMS) => items.filter(Boolean).slice(0, max);

const normalizeSchemeCode = (value) => String(value ?? '');

const sanitizeInline = (str) => String(str ?? '').replace(/[\r\n]+/g, ' ').replace(/^#+\s*/g, '').trim();

const formatInlineValue = (value) => {
  if (Array.isArray(value)) {
    return value
      .map(v => (v && typeof v === 'object' ? JSON.stringify(v) : sanitizeInline(v)))
      .join(', ');
  }
  if (value && typeof value === 'object') return JSON.stringify(value);
  return sanitizeInline(value);
};

function appendListSection(lines, title, items = []) {
  const entries = truncateList(items);
  if (entries.length === 0) return;
  lines.push('', `## ${title}`);
  entries.forEach((item) => {
    lines.push(`- ${typeof item === 'string' ? item : formatInlineValue(item)}`);
  });
}

function appendKeyValueSection(lines, title, data = {}) {
  const entries = Object.entries(data).filter(([, value]) => value !== undefined && value !== null && value !== '');
  if (entries.length === 0) return;
  lines.push('', `## ${title}`);
  entries.forEach(([key, value]) => {
    lines.push(`- ${key}: ${formatInlineValue(value)}`);
  });
}

function appendTextSection(lines, title, text = '') {
  if (!text) return;
  lines.push('', `## ${title}`, text);
}

function appendRankingSection(lines, rankingSnapshots = []) {
  const snapshots = truncateList(rankingSnapshots, 6);
  if (snapshots.length === 0) return;

  lines.push('', '## Authoritative ranking snapshots');

  snapshots.forEach((snapshot) => {
    const scope = snapshot.scopeLabel || 'current page scope';
    const metricLabel = snapshot.metricLabel || snapshot.label || 'Ranking';
    const direction = snapshot.direction === 'asc' ? 'lowest first' : 'highest first';

    lines.push(`- ${snapshot.label || metricLabel}: ${metricLabel} (${direction}) within ${scope}`);

    if (snapshot.currentLeader) {
      lines.push(`  - Current leader: #${snapshot.currentLeader.rank} ${snapshot.currentLeader.name} — ${snapshot.currentLeader.displayValue}`);
    }

    if (snapshot.status) {
      lines.push(`  - Snapshot status: ${snapshot.status}`);
    }

    if (snapshot.relativeOnly) {
      lines.push('  - Scope note: relative ranking only within the current compared set or page scope');
    }

    if (snapshot.approximate) {
      lines.push('  - Precision note: approximate ranking, not a full-market rank');
    }

    truncateList(snapshot.topRows, 5).forEach((row) => {
      lines.push(`  - #${row.rank} ${row.name} — ${row.displayValue}`);
    });

    truncateList(snapshot.limitations, 3).forEach((item) => {
      lines.push(`  - Limitation: ${item}`);
    });
  });
}

function createPageAIContext({
  pageId,
  pageTitle,
  route = '',
  summary = '',
  quickFacts = [],
  visibleSections = [],
  primaryEntities = [],
  filters = {},
  availableActions = [],
  writingTasks = [],
  dataPoints = {},
  rankingSnapshots = [],
  guidance = '',
  contextRules = [],
}) {
  return {
    pageId,
    pageTitle,
    route,
    summary: toCleanText(summary),
    quickFacts: truncateList(quickFacts, 12).map(toCleanText),
    visibleSections: truncateList(visibleSections, 12).map(toCleanText),
    primaryEntities: truncateList(primaryEntities, 12).map(toCleanText),
    filters,
    availableActions: truncateList(availableActions, 12).map(toCleanText),
    writingTasks: truncateList(writingTasks, 8).map(toCleanText),
    dataPoints,
    rankingSnapshots,
    guidance,
    contextRules: truncateList(contextRules, 8).map(toCleanText),
  };
}

function getCategoryFundSortMeta(sortBy = 'name') {
  return CATEGORY_FUND_SORT_META[sortBy] || CATEGORY_FUND_SORT_META.name;
}

function getCategoryFundMetric(metrics = {}, schemeCode, metricKey) {
  return metrics[normalizeSchemeCode(schemeCode)]?.[metricKey];
}

function getCategoryFundSortValue(fund = {}, sortBy = 'name', metrics = {}) {
  if (sortBy === 'name') return toCleanText(fund.schemeName || '').toLowerCase();
  if (sortBy === 'nav') return toNumericValue(fund.nav);
  if (sortBy === 'risk') return toNumericValue(getCategoryFundMetric(metrics, fund.schemeCode, 'volatility'));
  if (sortBy === '1y' || sortBy === '3y' || sortBy === '5y') {
    const metricKey = getCategoryFundSortMeta(sortBy).metricKey;
    return toNumericValue(getCategoryFundMetric(metrics, fund.schemeCode, metricKey));
  }
  return null;
}

function hasCategoryFundRankingValue(fund = {}, sortBy = 'name', metrics = {}) {
  const value = getCategoryFundSortValue(fund, sortBy, metrics);
  return typeof value === 'string' ? value.length > 0 : value !== null;
}

function formatCategoryFundSortValue(fund = {}, sortBy = 'name', metrics = {}) {
  const value = getCategoryFundSortValue(fund, sortBy, metrics);
  if (sortBy === 'name') return fund.schemeName || 'N/A';
  if (sortBy === 'nav') return toCurrencyValue(value);
  if (sortBy === 'risk') return value !== null ? toPercent(value) : 'N/A';
  return value !== null ? toPercent(value) : 'N/A';
}

export function sortCategoryFunds(funds = [], sortBy = 'name', metrics = {}) {
  const meta = getCategoryFundSortMeta(sortBy);
  return [...funds].sort((a, b) => {
    const aValue = getCategoryFundSortValue(a, sortBy, metrics);
    const bValue = getCategoryFundSortValue(b, sortBy, metrics);

    if (sortBy === 'name') {
      return String(aValue || '').localeCompare(String(bValue || ''));
    }

    if (aValue === null && bValue === null) {
      return (a.schemeName || '').localeCompare(b.schemeName || '');
    }

    if (aValue === null) return 1;
    if (bValue === null) return -1;

    const delta = meta.direction === 'asc' ? aValue - bValue : bValue - aValue;
    if (delta !== 0) return delta;

    return (a.schemeName || '').localeCompare(b.schemeName || '');
  });
}

function buildRankedRows(items = [], limit = 5, startRank = 1) {
  return items.slice(0, limit).map((item, index) => ({
    ...item,
    rank: startRank + index,
  }));
}

function createRankingSnapshot({
  id,
  label,
  metricKey,
  metricLabel,
  direction = 'desc',
  scopeLabel,
  totalCount = 0,
  rankedCount = 0,
  topRows = [],
  visibleRows = [],
  relativeOnly = false,
  approximate = false,
  currentSortAligned = false,
  sortAction = null,
  limitations = [],
}) {
  const status = rankedCount === totalCount
    ? `complete (${rankedCount}/${totalCount} ranked)`
    : rankedCount > 0
      ? `partial (${rankedCount}/${totalCount} ranked)`
      : `insufficient data (0/${totalCount} ranked)`;

  return {
    id,
    label,
    metricKey,
    metricLabel,
    direction,
    scopeLabel,
    totalCount,
    rankedCount,
    relativeOnly,
    approximate,
    currentSortAligned,
    sortAction,
    sourceOfTruth: true,
    status,
    currentLeader: topRows[0] || null,
    topRows,
    visibleRows,
    limitations: truncateList(limitations, 5),
  };
}

function buildCategoryRankingRows(funds = [], sortBy = 'name', metrics = {}, limit = 5, startRank = 1) {
  const sortableFunds = funds
    .filter((fund) => hasCategoryFundRankingValue(fund, sortBy, metrics))
    .map((fund) => ({
      schemeCode: normalizeSchemeCode(fund.schemeCode),
      name: fund.schemeName,
      amc: fund.amc,
      category: fund.category || null,
      value: getCategoryFundSortValue(fund, sortBy, metrics),
      displayValue: formatCategoryFundSortValue(fund, sortBy, metrics),
    }));

  return buildRankedRows(sortableFunds, limit, startRank);
}

function buildCategoryRankingSnapshot({
  sortBy,
  filteredFunds = [],
  visibleFunds = [],
  metrics = {},
  filters = {},
  visibleStartRank = 1,
}) {
  const meta = getCategoryFundSortMeta(sortBy);
  const sortedFunds = sortCategoryFunds(filteredFunds, sortBy, metrics);
  const rankedFunds = sortedFunds.filter((fund) => hasCategoryFundRankingValue(fund, sortBy, metrics));
  const visibleRows = buildCategoryRankingRows(visibleFunds, sortBy, metrics, 5, visibleStartRank);

  const limitations = [];
  if (rankedFunds.length < filteredFunds.length) {
    limitations.push(`${filteredFunds.length - rankedFunds.length} funds do not currently have ${meta.label} data in the live page state.`);
  }

  return createRankingSnapshot({
    id: `category-${sortBy}`,
    label: `${meta.label} ranking`,
    metricKey: meta.metricKey,
    metricLabel: meta.label,
    direction: meta.direction,
    scopeLabel: `the ${filteredFunds.length} funds matching the current category filters`,
    totalCount: filteredFunds.length,
    rankedCount: rankedFunds.length,
    topRows: buildCategoryRankingRows(sortedFunds, sortBy, metrics, 5, 1),
    visibleRows,
    currentSortAligned: filters.sortBy === sortBy,
    sortAction: meta.supportsSortAction ? sortBy : null,
    limitations,
  });
}

export function scoreCompareAttractiveness(metrics = {}) {
  let score = 0;

  if (metrics['1Y'] !== undefined) score += Math.min(Math.max(metrics['1Y'], -10), 40) * 0.6;
  if (metrics['3Y'] !== undefined) score += Math.min(Math.max(metrics['3Y'], -5), 35) * 0.4;
  if (metrics.sharpe !== undefined) score += metrics.sharpe * 8;
  if (metrics.sortino !== undefined) score += metrics.sortino * 4;
  if (metrics.alpha !== undefined) score += metrics.alpha * 0.5;
  if (metrics.positiveMonthsPct !== undefined) score += (metrics.positiveMonthsPct - 50) * 0.15;
  if (metrics.maxDrawdown !== undefined) score -= metrics.maxDrawdown * 0.1;

  return parseFloat(score.toFixed(2));
}

function buildCompareRankingSnapshot({ funds = [], id, label, metricKey, metricLabel, direction = 'desc', valueSelector, displayValue }) {
  const rankedFunds = funds
    .map((fund) => {
      const value = valueSelector(fund);
      return {
        schemeCode: normalizeSchemeCode(fund.code || fund.meta?.scheme_code),
        name: fund.meta?.scheme_name || `Fund ${fund.code}`,
        category: fund.meta?.scheme_category || 'N/A',
        value,
        displayValue: displayValue(value),
      };
    })
    .filter((fund) => fund.value !== null)
    .sort((a, b) => (direction === 'asc' ? a.value - b.value : b.value - a.value));

  return createRankingSnapshot({
    id,
    label,
    metricKey,
    metricLabel,
    direction,
    scopeLabel: `${funds.length} funds currently loaded on the Compare page`,
    totalCount: funds.length,
    rankedCount: rankedFunds.length,
    topRows: buildRankedRows(rankedFunds, 5, 1),
    relativeOnly: true,
    limitations: ['Relative ranking only inside the current compared set, not across all mutual funds.'],
  });
}

function buildPortfolioBuilderRankingSnapshot({ activeSubCategory, subCategoryFunds = [] }) {
  if (!activeSubCategory || subCategoryFunds.length === 0) return null;

  const rankedFunds = subCategoryFunds
    .map((fund) => {
      const cagr5Y = toNumericValue(fund.metrics?.['5Y']);
      const cagr3Y = toNumericValue(fund.metrics?.['3Y']);
      return {
        schemeCode: normalizeSchemeCode(fund.meta?.scheme_code),
        name: sanitizeInline(fund.meta?.scheme_name || 'N/A'),
        category: sanitizeInline(fund.meta?.scheme_category || activeSubCategory.name),
        value: cagr5Y ?? cagr3Y,
        _tieBreak: cagr3Y ?? -Infinity,
        displayValue: cagr5Y !== null
          ? `${toPercent(cagr5Y)} · 3Y ${toPercent(cagr3Y)}`
          : `3Y ${toPercent(cagr3Y)}`,
      };
    })
    .filter(f => f.value !== null)
    .sort((a, b) => (b.value - a.value) || (b._tieBreak - a._tieBreak));

  return createRankingSnapshot({
    id: 'portfolio-builder-top-funds',
    label: `${activeSubCategory.name} top funds`,
    metricKey: '5Y',
    metricLabel: '5Y CAGR (tie-break: 3Y CAGR)',
    direction: 'desc',
    scopeLabel: `the active ${activeSubCategory.name} direct-growth explorer results`,
    totalCount: subCategoryFunds.length,
    rankedCount: subCategoryFunds.length,
    topRows: buildRankedRows(rankedFunds, 5, 1),
    limitations: ['This explorer ranks only the direct-growth funds fetched for the currently opened sub-category.'],
  });
}

export function buildPeerRankingSnapshots({ schemeCode, schemeCategory, peers = [], total = 0, peerLimit = null }) {
  const metricConfigs = [
    { id: 'peer-1y', key: 'return1Y', metricKey: '1Y', label: 'Peer 1Y return ranking', metricLabel: '1Y Return', unit: '%' },
    { id: 'peer-3y', key: 'return3Y', metricKey: '3Y', label: 'Peer 3Y CAGR ranking', metricLabel: '3Y CAGR', unit: '%' },
    { id: 'peer-sharpe', key: 'sharpe', metricKey: 'sharpe', label: 'Peer Sharpe ranking', metricLabel: 'Sharpe Ratio', unit: '' },
    { id: 'peer-sortino', key: 'sortino', metricKey: 'sortino', label: 'Peer Sortino ranking', metricLabel: 'Sortino Ratio', unit: '' },
  ];

  return metricConfigs.map((config) => {
    const rankedPeers = peers
      .map((peer) => ({
        schemeCode: normalizeSchemeCode(peer.code),
        name: peer.name,
        value: toNumericValue(peer[config.key]),
      }))
      .filter((peer) => peer.value !== null)
      .sort((a, b) => b.value - a.value);

    const currentIndex = rankedPeers.findIndex((peer) => peer.schemeCode === normalizeSchemeCode(schemeCode));
    if (currentIndex === -1) return null;

    const topRows = buildRankedRows(
      rankedPeers.map((peer) => ({
        ...peer,
        displayValue: config.unit ? toPercent(peer.value) : toNumber(peer.value, 3),
      })),
      5,
      1,
    );

    const limitations = ['Peer ranking is limited to the peer set fetched for this page.'];
    if (peerLimit) limitations.push(`Peer fetches are capped to roughly ${peerLimit} schemes, so this is approximate.`);

    return createRankingSnapshot({
      id: config.id,
      label: config.label,
      metricKey: config.metricKey,
      metricLabel: config.metricLabel,
      direction: 'desc',
      scopeLabel: `${schemeCategory || 'current category'} peers fetched for this page`,
      totalCount: total || rankedPeers.length,
      rankedCount: rankedPeers.length,
      topRows,
      relativeOnly: true,
      approximate: Boolean(peerLimit),
      limitations,
    });
  }).filter(Boolean);
}

export function serializeAIContext(context) {
  if (!context) return '';
  if (typeof context === 'string') return context;

  const lines = [
    `Page ID: ${context.pageId || 'unknown'}`,
    `Page Title: ${context.pageTitle || 'Unknown Page'}`,
  ];

  if (context.route) lines.push(`Route: ${context.route}`);
  if (context.summary) lines.push('', `Summary: ${context.summary}`);

  appendListSection(lines, 'Primary entities on screen', context.primaryEntities);
  appendListSection(lines, 'Quick facts', context.quickFacts);
  appendListSection(lines, 'Visible sections', context.visibleSections);
  appendKeyValueSection(lines, 'Active filters', context.filters);
  appendRankingSection(lines, context.rankingSnapshots);
  appendKeyValueSection(lines, 'Data snapshot', context.dataPoints);
  appendListSection(lines, 'AI context rules', context.contextRules);
  appendTextSection(lines, 'Response guidance', context.guidance);
  appendListSection(lines, 'Available actions in this page', context.availableActions);
  appendListSection(lines, 'Useful writing tasks for this page', context.writingTasks);

  return lines.join('\n');
}

export function getSuggestionsForMode(suggestions, mode) {
  if (Array.isArray(suggestions)) return suggestions;
  if (!suggestions || typeof suggestions !== 'object') return [];
  return suggestions[mode] || suggestions.analyze || [];
}

export function getInputPlaceholder(mode, pageName = '') {
  const target = pageName ? ` on ${pageName}` : '';
  if (mode === 'write') return `Ask me to write content${target}...`;
  if (mode === 'explain') return `Ask me to explain something${target}...`;
  if (mode === 'act') return `Ask me what to do next${target}...`;
  return `Ask for analysis${target}...`;
}

function buildFundSummary(meta = {}, metrics = {}, growwInfo = {}, options = {}) {
  return createPageAIContext({
    pageId: 'fund-detail',
    pageTitle: meta.scheme_name || 'Fund Detail',
    route: meta.scheme_code ? `/fund/${meta.scheme_code}` : '/fund/:code',
    summary: `${meta.fund_house || 'This'} ${meta.scheme_category || 'mutual fund'} page shows returns, risk, benchmark, portfolio characteristics, cost, and fund information for a single scheme.`,
    primaryEntities: [meta.scheme_name, meta.scheme_category, meta.fund_house],
    quickFacts: [
      `1Y return: ${toPercent(metrics['1Y'])}`,
      `3Y CAGR: ${toPercent(metrics['3Y'])}`,
      `5Y CAGR: ${toPercent(metrics['5Y'])}`,
      `Sharpe ratio: ${toNumber(metrics.sharpe, 3)}`,
      `Volatility: ${toPercent(metrics.volatility)}`,
      `Expense ratio: ${toPercent(metrics.expenseRatio ?? growwInfo.expenseRatio)}`,
      `AUM: ${toCurrency(growwInfo.aum, ' Cr')}`,
    ],
    visibleSections: [
      'Returns',
      'Risk Metrics',
      'Risk-Adjusted Ratios',
      'Benchmark Comparison',
      'Portfolio Characteristics',
      'Consistency & Behaviour',
      'Cost & Size',
      'Fund Information',
    ],
    availableActions: ['Compare this fund', 'Add or remove from watchlist', 'Explain metrics', 'Navigate to compare page'],
    writingTasks: ['Write a concise fund summary', 'Write a risk-return snapshot', 'Write plain-English notes for a retail investor'],
    dataPoints: {
      category: meta.scheme_category || 'N/A',
      type: meta.scheme_type || 'N/A',
      latestNAV: metrics.latestNAV ? `₹${metrics.latestNAV}` : 'N/A',
      maxDrawdown: toPercent(metrics.maxDrawdown),
      currentDrawdown: toPercent(metrics.currentDrawdown),
      alpha: metrics.alpha ?? 'N/A',
      beta: metrics.beta ?? 'N/A',
      rSquared: metrics.rSquared ? `${metrics.rSquared}%` : 'N/A',
      fundManager: growwInfo.fundManager || 'N/A',
    },
    rankingSnapshots: options.peerRankingSnapshot ? [options.peerRankingSnapshot] : [],
    contextRules: [
      'Use server-computed metrics on this page as authoritative.',
      'If peer ranking is present, treat it as category-contextual rather than a full-market rank.',
    ],
    guidance: options.peerRankingSnapshot
      ? 'When the user asks where this fund ranks, use the peer-ranking snapshot first and state that the scope is the currently fetched peer set.'
      : '',
  });
}

function buildCompareSummary(funds = [], options = {}) {
  const comparedFunds = truncateList(funds, 5).map((fund) => ({
    name: fund.meta?.scheme_name || `Fund ${fund.code}`,
    category: fund.meta?.scheme_category || 'N/A',
    oneYear: toPercent(fund.metrics?.['1Y']),
    threeYear: toPercent(fund.metrics?.['3Y']),
    fiveYear: toPercent(fund.metrics?.['5Y']),
    sharpe: toNumber(fund.metrics?.sharpe, 3),
    volatility: toPercent(fund.metrics?.volatility),
  }));

  const rankingSnapshots = funds.length > 0
    ? [
        buildCompareRankingSnapshot({
          funds,
          id: 'compare-1y',
          label: '1Y return ranking',
          metricKey: '1Y',
          metricLabel: '1Y Return',
          direction: 'desc',
          valueSelector: (fund) => toNumericValue(fund.metrics?.['1Y']),
          displayValue: (value) => value !== null ? toPercent(value) : 'N/A',
        }),
        buildCompareRankingSnapshot({
          funds,
          id: 'compare-3y',
          label: '3Y CAGR ranking',
          metricKey: '3Y',
          metricLabel: '3Y CAGR',
          direction: 'desc',
          valueSelector: (fund) => toNumericValue(fund.metrics?.['3Y']),
          displayValue: (value) => value !== null ? toPercent(value) : 'N/A',
        }),
        buildCompareRankingSnapshot({
          funds,
          id: 'compare-5y',
          label: '5Y CAGR ranking',
          metricKey: '5Y',
          metricLabel: '5Y CAGR',
          direction: 'desc',
          valueSelector: (fund) => toNumericValue(fund.metrics?.['5Y']),
          displayValue: (value) => value !== null ? toPercent(value) : 'N/A',
        }),
        buildCompareRankingSnapshot({
          funds,
          id: 'compare-sharpe',
          label: 'Sharpe ranking',
          metricKey: 'sharpe',
          metricLabel: 'Sharpe Ratio',
          direction: 'desc',
          valueSelector: (fund) => toNumericValue(fund.metrics?.sharpe),
          displayValue: (value) => value !== null ? toNumber(value, 3) : 'N/A',
        }),
        buildCompareRankingSnapshot({
          funds,
          id: 'compare-attractiveness',
          label: 'Relative attractiveness ranking',
          metricKey: 'attractiveness',
          metricLabel: 'Composite attractiveness score',
          direction: 'desc',
          valueSelector: (fund) => scoreCompareAttractiveness(fund.metrics),
          displayValue: (value) => value !== null ? `${value}/raw` : 'N/A',
        }),
      ].filter(Boolean)
    : [];

  return createPageAIContext({
    pageId: 'compare',
    pageTitle: 'Fund Compare',
    route: '/compare',
    summary: funds.length > 0
      ? `This page compares ${funds.length} selected funds side by side across returns, risk, risk-adjusted metrics, overlap, sector allocation, and growth charts.`
      : 'This compare page is ready to compare up to five mutual funds, but no funds are selected yet.',
    primaryEntities: comparedFunds.map((fund) => fund.name),
    quickFacts: comparedFunds.map((fund) => `${fund.name}: 1Y ${fund.oneYear}, 3Y ${fund.threeYear}, Sharpe ${fund.sharpe}`),
    visibleSections: [
      'Search and add funds',
      'Performance comparison chart',
      'Smart insights',
      'Fund DNA radar',
      'Fund info comparison',
      'SIP returns comparison',
      'Holdings overlap',
      'Comparison table',
    ],
    availableActions: ['Compare searched funds', 'Navigate to fund detail', 'Export PDF', 'Search and add more funds'],
    writingTasks: ['Write a winner-vs-tradeoff summary', 'Write comparison notes for a shortlist', 'Write a plain-English comparison brief'],
    dataPoints: {
      selectedFunds: funds.length,
      comparedFunds,
      activeChartPeriod: options.chartPeriod || 'N/A',
    },
    rankingSnapshots,
    contextRules: [
      'Any ranking on this page is relative only within the currently compared set.',
      'Use the ranking snapshot first when the user asks for best, top, highest, lowest, winner, or strongest fund here.',
    ],
    guidance: 'When answering ranking questions on Compare, prefer the explicit ranking snapshots over older chat history or generic fund reputations.',
  });
}

function buildPortfolioSummary(holdings = [], liveNavs = {}, summary = {}) {
  const topHoldings = truncateList(holdings, 8).map((holding) => {
    const units = Number(holding.units) || 0;
    const invested = Number(holding.investedAmount) || 0;
    const liveNav = liveNavs[holding.schemeCode] || 0;
    const currentValue = liveNav > 0 ? units * liveNav : invested;
    return `${holding.schemeName}: invested ${toCurrency(invested)}, current ${toCurrency(currentValue)}`;
  });

  return createPageAIContext({
    pageId: 'portfolio',
    pageTitle: 'My Portfolio',
    route: '/portfolio',
    summary: holdings.length > 0
      ? `This page tracks the user's holdings, current value, P&L, XIRR, and allocation breakdown across ${holdings.length} mutual fund holdings.`
      : 'This portfolio page is empty right now and is ready for the user to add holdings.',
    primaryEntities: holdings.map((holding) => holding.schemeName),
    quickFacts: [
      `Total invested: ${toCurrency(summary.totalInvested)}`,
      `Current value: ${toCurrency(summary.totalCurrent)}`,
      `Portfolio P&L: ${toCurrency(summary.pnl)}`,
      `Portfolio return: ${Number.isFinite(summary.pnlPercent) ? `${summary.pnlPercent.toFixed(2)}%` : 'N/A'}`,
    ],
    visibleSections: ['Summary cards', 'Portfolio allocation', 'Holdings table', 'Add or edit holding modal'],
    availableActions: ['Add holding', 'Edit holding', 'Delete holding', 'Export or import portfolio', 'Navigate to a held fund'],
    writingTasks: ['Write a portfolio health summary', 'Write rebalancing notes', 'Write a diversification snapshot'],
    dataPoints: {
      holdingCount: holdings.length,
      topHoldings,
    },
  });
}

export function buildHomeContext({ totalSchemes, categories = [], presets = [] }) {
  return createPageAIContext({
    pageId: 'home',
    pageTitle: 'Home',
    route: '/',
    summary: 'This landing page helps users search mutual funds, explore categories, open calculators, compare funds, and start building a portfolio.',
    quickFacts: [
      `Search universe: ${totalSchemes ? `${totalSchemes.toLocaleString('en-IN')}+ schemes` : 'Loading scheme count'}`,
      `Category groups shown: ${categories.length}`,
      `Quick search presets available: ${presets.length}`,
    ],
    visibleSections: ['Hero search', 'Explore by Category', 'Financial Tools', 'Build Your Portfolio', 'Ready to Compare'],
    availableActions: ['Search for a fund', 'Navigate to categories', 'Open compare page', 'Open SIP calculator', 'Open TER calculator', 'Open portfolio builder'],
    writingTasks: ['Write onboarding guidance', 'Write a quick-start plan', 'Write a plain-English feature overview'],
    dataPoints: {
      featuredCategories: truncateList(categories.map((category) => category.name), 6),
      quickSearchPresets: truncateList(presets, 7),
    },
  });
}

export function buildCategoriesContext(categories = []) {
  return createPageAIContext({
    pageId: 'categories',
    pageTitle: 'SEBI Categories',
    route: '/categories',
    summary: 'This page lists SEBI mutual fund categories and their sub-categories so the user can explore fund universes by risk and mandate.',
    quickFacts: [
      `Top-level categories: ${categories.length}`,
      `Sub-categories shown: ${categories.reduce((total, category) => total + (category.subCategories?.length || 0), 0)}`,
    ],
    visibleSections: ['Category cards', 'Sub-category grid'],
    availableActions: ['Navigate to a sub-category', 'Explain category differences', 'Guide users to a suitable category'],
    writingTasks: ['Write a category overview', 'Write beginner-friendly category explanations', 'Write shortlist guidance by goal'],
    dataPoints: {
      categories: truncateList(categories.map((category) => `${category.name} (${category.subCategories.length} sub-categories)`), 10),
    },
  });
}

export function buildCategoryFundsContext({ category, subCategory, filteredFunds = [], visibleFunds = [], filters = {}, metrics = {}, currentPage = 1, totalPages = 1, visibleStartRank = 1 }) {
  const topFunds = truncateList(visibleFunds, 8).map((fund) => {
    const fundMetrics = metrics[fund.schemeCode] || {};
    return {
      name: fund.schemeName,
      amc: fund.amc,
      oneYear: fundMetrics['1Y'] !== undefined ? `${fundMetrics['1Y']}%` : 'N/A',
      threeYear: fundMetrics['3Y'] !== undefined ? `${fundMetrics['3Y']}%` : 'N/A',
      fiveYear: fundMetrics['5Y'] !== undefined ? `${fundMetrics['5Y']}%` : 'N/A',
    };
  });

  const activeSortMeta = getCategoryFundSortMeta(filters.sortBy || 'name');
  const rankingSnapshots = CATEGORY_FUND_RANKING_SORTS
    .map((sortId) => buildCategoryRankingSnapshot({
      sortBy: sortId,
      filteredFunds,
      visibleFunds,
      metrics,
      filters,
      visibleStartRank,
    }))
    .filter((snapshot) => snapshot.rankedCount > 0 || snapshot.currentSortAligned);

  return createPageAIContext({
    pageId: 'category-funds',
    pageTitle: `${subCategory?.name || 'Category'} Funds`,
    route: category && subCategory ? `/categories/${category.id}/${subCategory.id}` : '/categories/:categoryId/:subCategoryId',
    summary: `This page lists mutual funds inside ${subCategory?.name || 'the selected sub-category'} with filters, authoritative live sorting, and paginated results.`,
    primaryEntities: [category?.name, subCategory?.name],
    quickFacts: [
      `Filtered results: ${filteredFunds.length}`,
      `Visible rows on page: ${visibleFunds.length}`,
      `Current page: ${currentPage} of ${totalPages}`,
      `Category risk: ${subCategory?.risk || 'N/A'}`,
      `Recommended horizon: ${subCategory?.horizon || 'N/A'}`,
      `Active ranking: ${activeSortMeta.label} (${activeSortMeta.direction === 'asc' ? 'lowest first' : 'highest first'})`,
    ],
    visibleSections: ['Category details modal', 'Filters', 'Fund list table', 'Pagination'],
    availableActions: ['Sort funds', 'Filter by AMC', 'Filter by plan type', 'Navigate to fund detail'],
    writingTasks: ['Write a shortlist summary', 'Write category-specific screening notes', 'Write a comparison intro for this category'],
    filters: {
      query: filters.filterQuery || 'none',
      planType: filters.planType || 'all',
      optionType: filters.optionType || 'all',
      selectedAmc: filters.selectedAmc || 'all',
      sortBy: filters.sortBy || 'name',
    },
    dataPoints: {
      topFunds,
      visibleFundNames: truncateList(visibleFunds.map((fund) => fund.schemeName), 10),
      rankedUniverseCount: filteredFunds.length,
    },
    rankingSnapshots,
    contextRules: [
      'For best/top/highest/lowest questions, answer from the ranking snapshot before using any older conversation context.',
      'The ranking scope is the currently filtered category list, not the whole market.',
      'If the active sort is not the requested metric, use the matching ranking snapshot instead of guessing.',
    ],
    guidance: 'Treat these ranking snapshots as the source of truth for this category page. Name the current leader directly when the user asks for the best or top fund by a visible metric.',
  });
}

export function buildWatchlistContext(watchlist = []) {
  return createPageAIContext({
    pageId: 'watchlist',
    pageTitle: 'Watchlist',
    route: '/watchlist',
    summary: watchlist.length > 0
      ? `This page tracks ${watchlist.length} watched mutual funds for quick revisit and comparison.`
      : 'This watchlist page is empty and ready for the user to add funds from detail pages.',
    primaryEntities: watchlist.map((fund) => fund.schemeName),
    quickFacts: [`Watched funds: ${watchlist.length}`],
    visibleSections: ['Watchlist cards', 'Compare all action', 'Clear all action'],
    availableActions: ['Navigate to fund detail', 'Compare watched funds', 'Remove a watched fund', 'Clear all watched funds'],
    writingTasks: ['Write a watchlist review', 'Write red-flag notes', 'Write a next-step shortlist summary'],
    dataPoints: {
      funds: truncateList(watchlist.map((fund) => `${fund.schemeName} (${fund.schemeCode})`), 10),
    },
  });
}

export function buildGuideContext() {
  return createPageAIContext({
    pageId: 'guide',
    pageTitle: 'Investment Guide',
    route: '/guide',
    summary: 'This page teaches how to read mutual fund performance, risk, and cost metrics in plain English.',
    visibleSections: ['Performance Parameters', 'Risk Parameters', 'Cost & Management Parameters', 'Summary Table'],
    availableActions: ['Explain a metric', 'Summarize a concept', 'Write study notes'],
    writingTasks: ['Write a learner-friendly summary', 'Write revision notes', 'Write a beginner explainer'],
    quickFacts: ['Covers returns, benchmark, alpha, beta, volatility, Sharpe, expense ratio, AUM, and exit load'],
  });
}

export function buildSIPCalculatorContext({ monthly, years, rate, result }) {
  return createPageAIContext({
    pageId: 'sip-calculator',
    pageTitle: 'SIP Calculator',
    route: '/tools/sip',
    summary: 'This calculator estimates SIP wealth growth using a monthly contribution, time horizon, and projected annual return.',
    quickFacts: [
      `Monthly SIP: ${toCurrency(monthly)}`,
      `Horizon: ${years} years`,
      `Expected annual return: ${rate}%`,
      `Total invested: ${toCurrency(result?.invested)}`,
      `Projected value: ${toCurrency(result?.fv)}`,
      `Projected wealth gained: ${toCurrency(result?.wealthGained)}`,
    ],
    visibleSections: ['SIP inputs', 'Result cards', 'Growth over time chart'],
    availableActions: ['Adjust SIP amount', 'Adjust horizon', 'Adjust return assumption'],
    writingTasks: ['Write a result interpretation', 'Write a savings plan summary', 'Write a plain-English explanation of compounding'],
  });
}

export function buildTERCalculatorContext({ lumpsum, returnRate, terDirect, terRegular, result = [] }) {
  const latest = result[result.length - 1];

  return createPageAIContext({
    pageId: 'ter-calculator',
    pageTitle: 'TER Calculator',
    route: '/tools/ter',
    summary: 'This calculator shows how direct and regular plan TER differences affect long-term corpus outcomes.',
    quickFacts: [
      `Investment amount: ${toCurrency(lumpsum)}`,
      `Expected pre-TER return: ${returnRate}%`,
      `Direct TER: ${terDirect}%`,
      `Regular TER: ${terRegular}%`,
      `Longest horizon TER drag: ${latest ? toCurrency(latest.diff) : 'N/A'}`,
    ],
    visibleSections: ['TER inputs', 'Bar chart of TER drag', 'Comparison table'],
    availableActions: ['Adjust TER assumptions', 'Explain direct vs regular drag', 'Write cost-impact notes'],
    writingTasks: ['Write a TER impact summary', 'Write a direct vs regular explanation', 'Write a long-term cost breakdown'],
  });
}

export function buildLoginContext(features = []) {
  return createPageAIContext({
    pageId: 'login',
    pageTitle: 'Login',
    route: '/login',
    summary: 'This page introduces FundLens features and allows the user to sign in with Google OAuth.',
    visibleSections: ['Branding panel', 'Feature highlights', 'Google sign-in card'],
    availableActions: ['Explain the product', 'Describe available features', 'Guide the user after sign-in'],
    writingTasks: ['Write a short product intro', 'Write onboarding guidance', 'Write a feature summary'],
    dataPoints: {
      features: truncateList(features.map((feature) => `${feature.title}: ${feature.desc}`), 8),
    },
  });
}

export function buildPortfolioBuilderPageContext({
  wizardContext,
  plannedFunds = [],
  weights = {},
  weightedMetrics = null,
  diversification = null,
  monthlySIP = 10000,
  stepUpPct = 0,
  horizonYears = 10,
  inflationPct = 6,
  adjustInflation = false,
  sortBy = '5Y',
  aiPlan = null,
  activeSubCategory = null,
  subCategoryFunds = [],
}) {
  const rankingSnapshot = buildPortfolioBuilderRankingSnapshot({ activeSubCategory, subCategoryFunds });
  const weightedSummary = weightedMetrics
    ? {
        return5Y: weightedMetrics.return5Y?.value != null ? `${weightedMetrics.return5Y.value.toFixed(1)}%` : 'N/A',
        return3Y: weightedMetrics.return3Y?.value != null ? `${weightedMetrics.return3Y.value.toFixed(1)}%` : 'N/A',
        sharpe: weightedMetrics.sharpe?.value != null ? weightedMetrics.sharpe.value.toFixed(2) : 'N/A',
        sortino: weightedMetrics.sortino?.value != null ? weightedMetrics.sortino.value.toFixed(2) : 'N/A',
        calmar: weightedMetrics.calmar?.value != null ? weightedMetrics.calmar.value.toFixed(2) : 'N/A',
        maxDrawdown: weightedMetrics.maxDrawdown?.value != null ? `-${weightedMetrics.maxDrawdown.value.toFixed(1)}%` : 'N/A',
        volatility: weightedMetrics.volatility?.value != null ? `${weightedMetrics.volatility.value.toFixed(1)}%` : 'N/A',
        positiveMonthsPct: weightedMetrics.positiveMonthsPct?.value != null ? `${weightedMetrics.positiveMonthsPct.value.toFixed(0)}%` : 'N/A',
      }
    : null;

  return createPageAIContext({
    pageId: 'portfolio-builder',
    pageTitle: 'Build Portfolio',
    route: '/build-portfolio',
    summary: 'Interactive DIY Portfolio Lab with tabbed SEBI categories, 7-metric Direct Growth fund ranking, custom allocation weights, weighted scorecard, step-up SIP + CPI inflation + LTCG tax-harvesting projector, and crash stress-test simulator.',
    quickFacts: [
      `Selected candidate funds: ${plannedFunds.length}/5`,
      `SIP plan: ₹${Number(monthlySIP).toLocaleString('en-IN')}/mo · ${stepUpPct}% annual step-up · ${horizonYears}Y horizon · ${inflationPct}% CPI (${adjustInflation ? 'real' : 'nominal'} view)`,
      `Explorer rank metric: ${sortBy}`,
      `AI plan already generated: ${aiPlan ? 'yes' : 'no'}`,
      `Active explored sub-category: ${activeSubCategory?.name || 'none'}`,
      weightedSummary ? `Weighted 5Y: ${weightedSummary.return5Y}, Sharpe: ${weightedSummary.sharpe}, MaxDD: ${weightedSummary.maxDrawdown}` : 'Weighted metrics: add funds to compute',
    ],
    visibleSections: [
      'Goal quick-start cards',
      'Tabbed SEBI category grid (2-column cards)',
      'Full-width Top 5 Direct Growth explorer (7-metric sort)',
      'Sticky Your Plan & SIP estimator sidebar',
      'Portfolio Analytics Lab (Scorecard & Weights, Step-Up/Inflation/Tax, Crash Stress Test)',
      'AI portfolio builder wizard',
    ],
    availableActions: [
      'Apply goal template',
      'Filter by experience level or keyword',
      'Explore & rank top 5 Direct Growth funds',
      'Add/remove fund and adjust custom weight %',
      'Simulate step-up SIP, inflation, and LTCG harvesting',
      'Stress-test crash drawdowns',
      'Compare selected funds',
      'Generate an illustrative AI portfolio plan',
    ],
    writingTasks: [
      'Write an illustrative allocation summary using the user weights',
      'Explain diversification warnings and crash recovery risk',
      'Write goal-based step-up SIP notes',
    ],
    dataPoints: {
      selectedFunds: truncateList(plannedFunds.map((fund) => {
        const code = String(fund.meta?.scheme_code || '');
        const pct = weights[code] != null ? `${Math.round(weights[code])}%` : 'equal';
        return `${fund.meta?.scheme_name} (${pct})`;
      }), 5),
      weightedMetrics: weightedSummary,
      diversificationWarnings: truncateList((diversification?.warnings || []).map(w => w.message), 6),
      assetClasses: (diversification?.assetClasses || []).map(a => `${a.id}: ${a.pct.toFixed(0)}%`),
      aiPlanRiskLevel: aiPlan?.riskLevel || 'N/A',
      aiPlanDiversificationScore: aiPlan?.diversificationScore || 'N/A',
      exploredFunds: truncateList(subCategoryFunds.map((fund) => fund.meta?.scheme_name), 5),
    },
    rankingSnapshots: rankingSnapshot ? [rankingSnapshot] : [],
    contextRules: [
      'Use the active top-funds explorer ranking when the user asks which fund currently leads this builder view.',
      'Reference the user custom weights, weightedMetrics, and diversificationWarnings directly when analyzing their shortlisted plan.',
      'Do not generalize the builder ranking to all categories or all funds unless the scope says so.',
    ],
    guidance: `If the user asks for the best or top fund on the active explorer, answer from the builder ranking snapshot and mention that the scope is the currently explored direct-growth shortlist.\n\nPortfolio builder guidance:\n${wizardContext}`,
  });
}

export const SUGGESTIONS = {
  fundDetail: {
    analyze: [
      'Analyze this fund’s strengths and weaknesses from the visible data',
      'What are the biggest red flags on this fund page?',
      'How strong is this fund on risk-adjusted returns?',
      'Summarize this fund in 5 bullet points',
    ],
    explain: [
      'Explain the Sharpe ratio and Sortino ratio on this page',
      'Explain alpha, beta, and R-squared in simple English',
      'Explain what max drawdown means for this fund',
      'Explain whether the expense ratio is high or low',
    ],
    write: [
      'Write a concise fund summary based on this page',
      'Write a plain-English risk and return note for this fund',
      'Write a short investment committee style snapshot for this fund',
      'Write a simple explanation a beginner could understand',
    ],
    act: [
      'Compare this fund with a similar fund',
      'Suggest what I should inspect next on FundLens',
      'Take me to compare this fund',
      'Search for an alternative fund in the same category',
    ],
  },
  compare: {
    analyze: [
      'Which fund looks strongest on risk-adjusted returns?',
      'Summarize the biggest differences among these funds',
      'Which fund has the best long-term return profile here?',
      'What are the key tradeoffs in this comparison?',
    ],
    explain: [
      'Explain how to read this comparison table',
      'Explain what holdings overlap means here',
      'Explain which metrics matter most in this comparison',
      'Explain why one fund can have lower return but better quality',
    ],
    write: [
      'Write a winner-vs-tradeoff comparison summary',
      'Write a short comparison note for these funds',
      'Write a plain-English summary for a beginner',
      'Write a recommendation-style brief without giving advice',
    ],
    act: [
      'Compare a large cap fund with a flexi cap fund',
      'Search and add a good fund to compare',
      'Take me to one of these fund detail pages',
      'Suggest the next comparison to run in FundLens',
    ],
  },
  portfolio: {
    analyze: [
      'Analyze my portfolio diversification from this page',
      'Which holding is dragging overall portfolio quality?',
      'What stands out in my portfolio performance?',
      'Summarize my portfolio health in bullets',
    ],
    explain: [
      'Explain my P&L and XIRR in simple English',
      'Explain whether my portfolio looks concentrated',
      'Explain how to interpret the allocation chart',
      'Explain what rebalancing means for this portfolio',
    ],
    write: [
      'Write a portfolio review based on this page',
      'Write a short client-style portfolio summary',
      'Write a diversification note for my holdings',
      'Write a monthly review update from these numbers',
    ],
    act: [
      'Suggest what to inspect next on FundLens for this portfolio',
      'Take me to a fund detail page from my holdings',
      'Suggest a compare workflow for my top holdings',
      'Show me which holding I should review next',
    ],
  },
  general: {
    analyze: [
      'Analyze what I can do on this page',
      'Summarize this page for me',
      'What should I focus on first here?',
      'How does this page fit into FundLens?',
    ],
    explain: [
      'Explain this page in simple terms',
      'Explain the key concepts shown here',
      'What does this page help me do?',
      'Explain the most important thing on this page',
    ],
    write: [
      'Write a short summary of this page',
      'Write a beginner-friendly explanation of this page',
      'Write notes I can save from this page',
      'Write a checklist for using this page',
    ],
    act: [
      'Tell me what to do next in FundLens',
      'Take me to a useful page from here',
      'Suggest a next action in the app',
      'Help me navigate to the right tool',
    ],
  },
  home: {
    analyze: [
      'What is the fastest way to use FundLens from this home page?',
      'Analyze which FundLens feature I should start with',
      'What can I do from this page right now?',
      'Summarize the main workflows available from home',
    ],
    explain: [
      'Explain how to search and compare funds using FundLens',
      'Explain what each home page section is for',
      'Explain the difference between categories, compare, and calculators',
      'Explain how FundLens can help a beginner',
    ],
    write: [
      'Write a quick-start guide for using FundLens',
      'Write a 5-step onboarding plan from this page',
      'Write a plain-English intro to the platform',
      'Write what I should do first if I am new here',
    ],
    act: [
      'Search for Parag Parikh Flexi Cap Fund',
      'Take me to the compare page',
      'Open the SIP calculator',
      'Take me to build my portfolio',
    ],
  },
  categories: {
    analyze: [
      'Which category types matter most for different investor profiles?',
      'Analyze how these categories are organized',
      'What are the most important category differences here?',
      'Summarize the category universe on this page',
    ],
    explain: [
      'Explain large cap vs flexi cap vs mid cap',
      'Explain how to choose a fund category by time horizon',
      'Explain equity vs debt vs hybrid categories',
      'Explain SEBI categories in simple English',
    ],
    write: [
      'Write a beginner-friendly category overview',
      'Write a short guide to choosing a category',
      'Write notes on the main category types',
      'Write a category shortlist plan by goal',
    ],
    act: [
      'Take me to a large cap category page',
      'Suggest which category page I should inspect next',
      'Navigate to a category relevant for beginners',
      'Help me choose the next category to open',
    ],
  },
  categoryFunds: {
    analyze: [
      'Analyze the top funds visible in this category',
      'What patterns stand out in this category fund list?',
      'Which visible funds look strongest on return and risk?',
      'Summarize this category shortlist from the table',
    ],
    explain: [
      'Explain how to filter and sort this category list',
      'Explain what makes this category different',
      'Explain how to shortlist funds from this page',
      'Explain which metrics I should prioritize here',
    ],
    write: [
      'Write a shortlist summary for this category',
      'Write a category screening note based on this list',
      'Write a plain-English guide to this category page',
      'Write a quick note on the top visible funds',
    ],
    act: [
      'Take me to one of the top visible fund detail pages',
      'Suggest the next filter I should apply',
      'Help me compare funds from this category',
      'Navigate me to a specific fund from this list',
    ],
  },
  watchlist: {
    analyze: [
      'Analyze my watchlist and tell me what stands out',
      'Summarize my current watchlist',
      'How should I use this watchlist inside FundLens?',
      'What is the best next step for these watched funds?',
    ],
    explain: [
      'Explain how to use a watchlist effectively',
      'Explain what I should compare among these watched funds',
      'Explain what a good watchlist workflow looks like',
      'Explain what I should do when the watchlist is empty',
    ],
    write: [
      'Write a watchlist review note',
      'Write a shortlist summary from my watchlist',
      'Write a next-step checklist for my watched funds',
      'Write a brief on what to investigate next',
    ],
    act: [
      'Compare all watched funds',
      'Take me to one watched fund detail page',
      'Suggest which watched fund I should inspect next',
      'Help me turn this watchlist into a compare workflow',
    ],
  },
  guide: {
    analyze: [
      'What are the most important ideas on this guide page?',
      'Summarize the whole guide in a few bullets',
      'Which metrics should a beginner focus on first?',
      'What does this guide say matters most?',
    ],
    explain: [
      'Explain Sharpe ratio like I am a beginner',
      'Explain alpha, beta, and volatility simply',
      'Explain expense ratio and why it matters',
      'Explain what risk-adjusted return means',
    ],
    write: [
      'Write study notes from this guide page',
      'Write a beginner cheat sheet from this guide',
      'Write a one-page summary of the key metrics',
      'Write revision notes in plain English',
    ],
    act: [
      'Tell me which FundLens page to open after this guide',
      'Take me to the compare page so I can apply this guide',
      'Help me move from theory to a real fund analysis',
      'Suggest a next page to practice with',
    ],
  },
  sipCalculator: {
    analyze: [
      'Analyze this SIP projection and summarize the result',
      'What does this SIP output imply over the long term?',
      'How much of the final value is wealth gained?',
      'Summarize the compounding effect shown here',
    ],
    explain: [
      'Explain how this SIP calculator works',
      'Explain the effect of time on SIP compounding',
      'Explain why changing return rate affects outcomes so much',
      'Explain this result in beginner-friendly language',
    ],
    write: [
      'Write a simple interpretation of this SIP result',
      'Write a savings plan summary from these inputs',
      'Write a compounding explanation using these numbers',
      'Write a plain-English SIP projection note',
    ],
    act: [
      'Tell me what assumption to test next in this calculator',
      'Suggest how to compare this with real mutual funds in FundLens',
      'Take me to the compare page after this calculation',
      'Help me turn this SIP target into a fund research workflow',
    ],
  },
  terCalculator: {
    analyze: [
      'Analyze the TER drag shown here',
      'Summarize how much regular plan TER is costing here',
      'What stands out most in this TER result?',
      'Explain the long-term cost impact from this chart',
    ],
    explain: [
      'Explain direct vs regular plans using this example',
      'Explain why TER compounds into a big difference',
      'Explain this TER table in simple English',
      'Explain how to interpret the cost of higher TER',
    ],
    write: [
      'Write a TER impact summary using these inputs',
      'Write a simple direct-vs-regular explanation',
      'Write a long-term fee impact note',
      'Write a plain-English summary of this chart',
    ],
    act: [
      'Tell me what TER assumption to test next',
      'Help me move from this calculator to actual fund comparison',
      'Take me to compare funds after this TER analysis',
      'Suggest the next FundLens workflow from here',
    ],
  },
  login: {
    analyze: [
      'What can I do in FundLens after signing in?',
      'Summarize the key features shown on this login page',
      'What is FundLens useful for?',
      'Explain the product at a high level',
    ],
    explain: [
      'Explain what each highlighted FundLens feature does',
      'Explain how FundLens differs from generic fund search',
      'Explain what I can learn with this platform',
      'Explain how to get started after login',
    ],
    write: [
      'Write a short onboarding message for new users',
      'Write a quick-start guide after login',
      'Write a summary of FundLens features',
      'Write what a beginner should do first after signing in',
    ],
    act: [
      'Tell me which page I should open first after login',
      'Take me to the compare page after I sign in',
      'Suggest the best first workflow for a new user',
      'Help me plan my first FundLens session',
    ],
  },
  buildPortfolio: {
    analyze: [
      'Analyze this portfolio builder page and tell me how to use it best',
      'What kind of diversification should I aim for here?',
      'Summarize the current plan state on this page',
      'What are the next best steps in this builder?',
    ],
    explain: [
      'Explain how to build a diversified illustrative portfolio here',
      'Explain overlap risk in simple terms',
      'Explain how to choose categories in this builder',
      'Explain how gold, debt, and equity fit together',
    ],
    write: [
      'Write an illustrative portfolio summary from this page',
      'Write a diversification note for the selected funds',
      'Write a goal-based portfolio explanation',
      'Write a simple all-weather portfolio note',
    ],
    act: [
      'Help me build a balanced illustrative portfolio',
      'Compare the funds I already selected here',
      'Suggest what category I should explore next',
      'Guide me to a diversified mock allocation',
    ],
  },
};

export { AI_MODE_OPTIONS, buildFundSummary as buildFundDetailContext, buildCompareSummary as buildCompareContext, buildPortfolioSummary as buildPortfolioContext };
