/**
 * SEBI Fund Category Definitions
 * All 36+ sub-categories organized by major category
 */

export const CATEGORY_COLORS = {
  equity:  { bg: 'rgba(59, 130, 246, 0.12)', text: '#3b82f6', border: 'rgba(59, 130, 246, 0.25)' },
  debt:    { bg: 'rgba(245, 158, 11, 0.12)', text: '#f59e0b', border: 'rgba(245, 158, 11, 0.25)' },
  hybrid:  { bg: 'rgba(34, 197, 94, 0.12)', text: '#22c55e', border: 'rgba(34, 197, 94, 0.25)' },
  index:   { bg: 'rgba(249, 115, 22, 0.12)', text: '#f97316', border: 'rgba(249, 115, 22, 0.25)' },
  solution:{ bg: 'rgba(244, 63, 94, 0.12)', text: '#f43f5e', border: 'rgba(244, 63, 94, 0.25)' },
  fof:     { bg: 'rgba(168, 85, 247, 0.12)', text: '#a855f7', border: 'rgba(168, 85, 247, 0.25)' },
};

export const CATEGORIES = [
  {
    id: 'equity',
    name: 'Equity Funds',
    emoji: '🔵',
    color: CATEGORY_COLORS.equity,
    description: 'Invest primarily in stocks. Higher risk, higher potential returns over long term.',
    subCategories: [
      { id: 'large-cap',        name: 'Large Cap Fund',          description: 'Top 100 companies by market cap. Most stable among equity.' },
      { id: 'mid-cap',          name: 'Mid Cap Fund',            description: 'Companies ranked 101-250 by market cap. Growth-oriented.' },
      { id: 'small-cap',        name: 'Small Cap Fund',          description: 'Companies ranked 251+ by market cap. Highest growth & risk.' },
      { id: 'large-mid-cap',    name: 'Large & Mid Cap Fund',    description: 'Blend of top 100 and 101-250 ranked companies.' },
      { id: 'multi-cap',        name: 'Multi Cap Fund',          description: 'Mandatory 25% each in large, mid, small cap.' },
      { id: 'flexi-cap',        name: 'Flexi Cap Fund',          description: 'No fixed allocation — manager decides market cap mix.' },
      { id: 'dividend-yield',   name: 'Dividend Yield Fund',     description: 'Stocks with high dividend payouts.' },
      { id: 'value-contra',     name: 'Value Fund',              description: 'Undervalued or out-of-favour stocks.' },
      { id: 'focused',          name: 'Focused Fund',            description: 'Maximum 30 stocks — concentrated portfolio.' },
      { id: 'sectoral-thematic',name: 'Sectoral/ Thematic',      description: 'Specific sector (IT, Pharma) or theme (ESG, Manufacturing).' },
    ],
  },
  {
    id: 'debt',
    name: 'Debt Funds',
    emoji: '🟡',
    color: CATEGORY_COLORS.debt,
    description: 'Invest in bonds and fixed-income instruments. Lower risk than equity.',
    subCategories: [
      { id: 'overnight',       name: 'Overnight Fund',                             description: 'Overnight securities — virtually zero risk.' },
      { id: 'liquid',          name: 'Liquid Fund',                                description: 'Up to 91-day instruments. Emergency fund parking.' },
      { id: 'ultra-short',     name: 'Ultra Short Duration Fund',                  description: '3-6 month Macaulay duration.' },
      { id: 'low-duration',    name: 'Low Duration Fund',                          description: '6-12 month Macaulay duration.' },
      { id: 'money-market',    name: 'Money Market Fund',                          description: 'Up to 1-year instruments.' },
      { id: 'short-duration',  name: 'Short Duration Fund',                        description: '1-3 year Macaulay duration.' },
      { id: 'medium-duration', name: 'Medium Duration Fund',                       description: '3-4 year Macaulay duration.' },
      { id: 'medium-long',     name: 'Medium to Long Duration Fund',               description: '4-7 year Macaulay duration.' },
      { id: 'long-duration',   name: 'Long Duration Fund',                         description: '7+ year Macaulay duration.' },
      { id: 'dynamic-bond',    name: 'Dynamic Bond',                               description: 'Manager dynamically adjusts duration based on rate view.' },
      { id: 'corporate-bond',  name: 'Corporate Bond',                             description: 'Min 80% in AA+ and above corporate bonds.' },
      { id: 'credit-risk',     name: 'Credit Risk Fund',                           description: 'Min 65% in below AA rated bonds. Higher yield, higher risk.' },
      { id: 'banking-psu',     name: 'Banking and PSU Fund',                       description: 'Min 80% in bank/PSU/PFI debt.' },
      { id: 'gilt',            name: 'Gilt Fund',                                  description: 'Min 80% in government securities across maturities.' },
      { id: 'gilt-10y',        name: 'Gilt Fund with 10 year constant duration',   description: 'Government securities with 10-year constant duration.' },
      { id: 'floater',         name: 'Floater Fund',                               description: 'Min 65% in floating rate instruments.' },
    ],
  },
  {
    id: 'hybrid',
    name: 'Hybrid Funds',
    emoji: '🟢',
    color: CATEGORY_COLORS.hybrid,
    description: 'Mix of equity and debt. Balance between growth and stability.',
    subCategories: [
      { id: 'conservative-hybrid', name: 'Conservative Hybrid Fund',   description: '75-90% debt, 10-25% equity.' },
      { id: 'balanced-hybrid',     name: 'Balanced Hybrid Fund',        description: '40-60% equity, 40-60% debt. No arbitrage.' },
      { id: 'aggressive-hybrid',   name: 'Aggressive Hybrid Fund',      description: '65-80% equity, 20-35% debt.' },
      { id: 'dynamic-allocation',  name: 'Dynamic Asset Allocation',    description: 'Manager varies equity 0-100% based on model.' },
      { id: 'multi-asset',         name: 'Multi Asset Allocation',      description: 'Min 10% each in 3+ asset classes.' },
      { id: 'arbitrage',           name: 'Arbitrage Fund',              description: 'Min 65% in arbitrage. Equity taxation benefit.' },
      { id: 'equity-savings',      name: 'Equity Savings',              description: 'Equity + debt + arbitrage blend.' },
    ],
  },
  {
    id: 'index',
    name: 'Index Funds & ETFs',
    emoji: '🟠',
    color: CATEGORY_COLORS.index,
    description: 'Passively track an index. Lowest cost, no active management.',
    subCategories: [
      { id: 'all-index',     name: 'Index Funds',  description: 'All passively managed index funds — Nifty 50, Sensex, Midcap, Smallcap and more.' },
      { id: 'gold-etf',      name: 'Gold ETF',     description: 'Indian ETFs that track physical gold prices. Commodity exposure.' },
      { id: 'international', name: 'FoF Overseas', description: 'Indian AMCs investing in global markets — NASDAQ 100, S&P 500, US Bluechip, global equity funds.' },
    ],
  },
  {
    id: 'solution',
    name: 'Solution-Oriented Funds',
    emoji: '🔴',
    color: CATEGORY_COLORS.solution,
    description: 'Goal-specific funds with lock-in periods. Tax benefits for ELSS.',
    subCategories: [
      { id: 'elss',       name: 'ELSS',              description: '3-year lock-in. 80C tax deduction up to ₹1.5L.' },
      { id: 'retirement', name: 'Retirement Fund',   description: '5-year lock-in or till retirement. Long-term wealth.' },
      { id: 'childrens',  name: "Children's Fund",   description: '5-year lock-in or till child is major.' },
    ],
  },
  {
    id: 'fof',
    name: 'Fund of Funds',
    emoji: '🟣',
    color: CATEGORY_COLORS.fof,
    description: 'Invest in other mutual funds. Double-layered expense ratio.',
    subCategories: [
      { id: 'domestic-fof', name: 'FoF Domestic',  description: 'Invest in other domestic mutual fund schemes.' },
      { id: 'overseas-fof', name: 'FoF Overseas',   description: 'Invest in international fund schemes. Currency risk.' },
    ],
  },
];

/**
 * Find main category by AMFI scheme type string
 */
export function classifyScheme(schemeType = '', schemeName = '') {
  const type = schemeType.toLowerCase();
  const name = schemeName.toLowerCase();

  if (type.includes('equity') || type.includes('elss')) {
    if (name.includes('index') || name.includes('nifty') || name.includes('sensex') || name.includes('etf')) return 'index';
    if (name.includes('elss') || name.includes('tax')) return 'solution';
    return 'equity';
  }
  if (type.includes('gilt') || type.includes('bond') || type.includes('credit risk') || type.includes('banking and psu') || type.includes('floater')) return 'debt';
  if (type.includes('debt') || type.includes('liquid') || type.includes('money market')) return 'debt';
  if (type.includes('hybrid') || type.includes('balanced') || type.includes('arbitrage')) return 'hybrid';
  if (type.includes('solution') || type.includes('retirement') || type.includes('children')) return 'solution';
  if (type.includes('fof') || type.includes('fund of fund') || type.includes('overseas')) return 'fof';
  if (type.includes('index') || type.includes('etf')) return 'index';

  // Fallback heuristics from name
  if (name.includes('gilt') || name.includes('corporate bond') || name.includes('credit risk') || name.includes('floater')) return 'debt';
  if (name.includes('liquid') || name.includes('overnight')) return 'debt';
  if (name.includes('hybrid') || name.includes('balanced') || name.includes('arbitrage')) return 'hybrid';
  if (name.includes('index') || name.includes('nifty') || name.includes('sensex') || name.includes('etf')) return 'index';
  if (name.includes('elss') || name.includes('tax saver')) return 'solution';

  return 'equity'; // default
}

/**
 * Get category color object
 */
export function getCategoryColor(categoryId) {
  return CATEGORY_COLORS[categoryId] || CATEGORY_COLORS.equity;
}
