# Design: Portfolio Builder Pro

## Data Flow

```
BuildPortfolio.jsx
  ├── Explorer (getCategoryFunds -> batchCompare)
  │     └── Sort by: 5Y | 3Y | Sharpe | Sortino | Calmar | Low MaxDD | Positive Months %
  │     └── Every fund card renders real metrics from /api/compare
  ├── Plan State (localStorage: fundlens_planned_portfolio)
  │     ├── funds[] (max 5 Direct Growth schemes)
  │     ├── weights { [schemeCode]: number }
  │     └── controls { monthlySIP, stepUpPct, horizonYears, inflationPct, adjustInflation }
  ├── portfolioBuilderEngine.js (pure functions, unit-tested)
  │     ├── normalizeWeights()
  │     ├── classifyAssetClass()
  │     ├── computeWeightedMetrics()
  │     ├── analyzeDiversification()
  │     ├── projectStepUpSIP()
  │     ├── estimateLTCGTax()
  │     └── runStressTests()
  └── PortfolioAnalyticsPanel.jsx
        ├── Tab 1: Overview & Scorecard (real weighted metrics + weight sliders + diagnostics)
        ├── Tab 2: Growth, Step-Up & Tax (Recharts year-by-year + CPI real value + LTCG harvesting)
        └── Tab 3: Crash Stress Test (historical DD + -10%/-25%/-35%/-50% + breakeven % math)
```

## Key Decisions

1. **Zero fabricated numbers:** Every metric in the Health Scorecard comes directly from weighted averages of real scheme metrics returned by `/api/compare`. When a metric is missing on a scheme, weight re-normalizes across the schemes that *do* have that metric (and displays coverage count when partial).
2. **Exact recovery math:** A drawdown of $d\%$ requires $\frac{1}{1 - d/100} - 1$ gain to break even (e.g., `-50%` requires `+100%`, `-33.3%` requires `+50%`).
3. **Illustrative LTCG Tax Harvesting (FY24-25+ India rule):** Uses `12.5%` tax on equity LTCG gains above `₹1,25,000` per financial year. Clearly displays as an *illustrative estimate* comparing lump-sum redemption at maturity vs. harvesting up to `₹1.25L` annually.
4. **Pure engine separated from UI:** Keeping math inside `src/utils/portfolioBuilderEngine.js` allows exhaustive Vitest testing with zero DOM overhead.
5. **Backward-compatible `localStorage`:** Reads either the legacy array format (`plannedFunds[]`) from the previous version or the new `{ funds, weights, controls }` object cleanly.
