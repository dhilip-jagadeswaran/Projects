/**
 * Category-specific metric configuration
 * Defines which metrics to show for each fund category
 */

export const METRIC_DEFINITIONS = {
  // === Universal Metrics (all categories) ===
  returns_1m: { key: 'returns_1m', label: '1M Return', unit: '%', description: 'Fund return over the last 1 month.', universal: true },
  returns_3m: { key: 'returns_3m', label: '3M Return', unit: '%', description: 'Fund return over the last 3 months.', universal: true },
  returns_6m: { key: 'returns_6m', label: '6M Return', unit: '%', description: 'Fund return over the last 6 months.', universal: true },
  returns_1y: { key: 'returns_1y', label: '1Y Return', unit: '%', description: 'Fund return over the last 1 year.', universal: true },
  returns_3y: { key: 'returns_3y', label: '3Y CAGR', unit: '%', description: 'Compound Annual Growth Rate over 3 years.', universal: true },
  returns_5y: { key: 'returns_5y', label: '5Y CAGR', unit: '%', description: 'Compound Annual Growth Rate over 5 years.', universal: true },
  max_drawdown: { key: 'max_drawdown', label: 'Max Drawdown', unit: '%', description: 'Worst peak-to-trough fall. Shows tail risk — how much an investor could have lost at the worst point.', universal: true },
  volatility: { key: 'volatility', label: 'Volatility (1Y)', unit: '%', description: 'Annualized standard deviation of daily returns. Higher means more unpredictable.', universal: true },

  // === Equity-Specific ===
  sharpe: { key: 'sharpe', label: 'Sharpe Ratio', unit: '', description: 'Risk-adjusted return: (Return − Risk-Free Rate) / Std Dev. Higher = better return per unit of risk.', categories: ['equity', 'hybrid', 'solution'] },
  sortino: { key: 'sortino', label: 'Sortino Ratio', unit: '', description: 'Like Sharpe but only penalises downside volatility. More relevant for loss-averse investors.', categories: ['equity', 'hybrid'] },

  // === Debt-Specific (Phase 2 — placeholders) ===
  ytm: { key: 'ytm', label: 'YTM', unit: '%', description: 'Yield to Maturity — expected annual return if portfolio held to maturity with no defaults.', categories: ['debt'] },
  modified_duration: { key: 'modified_duration', label: 'Modified Duration', unit: 'yrs', description: 'Interest rate sensitivity. Duration of 5 means 1% rate rise ≈ 5% NAV fall.', categories: ['debt'] },

  // === Index/ETF-Specific (Phase 2 — placeholders) ===
  tracking_error: { key: 'tracking_error', label: 'Tracking Error', unit: '%', description: 'Std dev of difference between fund return and index return. Lower = better replication.', categories: ['index'] },
  tracking_diff: { key: 'tracking_diff', label: 'Tracking Difference', unit: '%', description: 'Annual return gap vs index. Shows total cost of indexing.', categories: ['index'] },
};

// NOTE: Functions getMetricsForCategory, getUniversalMetrics, formatMetricValue,
// getMetricColorClass, isHigherBetter were removed — unused dead code.
// METRIC_DEFINITIONS is kept as reference data for future category-aware features.
