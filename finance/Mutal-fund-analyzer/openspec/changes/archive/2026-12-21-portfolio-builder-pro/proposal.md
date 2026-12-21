# Proposal: Portfolio Builder Pro (Deep Analytics, Stress Test, Step-Up & Tax-Aware Planner)

## Why

Retail Indian mutual fund platforms (Groww, Kuvera, ET Money, Value Research) each leave major analytical gaps when building a portfolio:
- **Groww** surfaces only basic trailing returns and XIRR without downside/stress analytics or unbiased rebalancing tools.
- **Kuvera** focuses on execution/tax harvesting but lacks scenario stress testing and multi-metric portfolio diagnostics.
- **ET Money** paywalls dynamic allocation diagnostics and steers users toward proprietary models.
- **Value Research** offers deep historical research but clunky portfolio-building UX without interactive step-up, inflation, and crash-impact simulation.

FundLens already computes 20+ real metrics per scheme from AMFI/`mfapi.in` (`1M`–`5Y`, `sinceInception`, `maxDrawdown`, `currentDrawdown`, `volatility`, `volatility3Y`, `sharpe`, `sortino`, `calmar`, `positiveMonthsPct`, `bestMonth`, `worstMonth`, `ath`, `fundAgeYears`). Exposing these inside an interactive, zero-paywall Portfolio Builder fills the exact gap DIY investors currently solve with spreadsheets.

## What Changes

- **Pure Portfolio Analytics Engine (`src/utils/portfolioBuilderEngine.js`):**
  - Weight normalization (custom % weights summing to 100%, auto-equalize helper).
  - Asset-class classifier inferred from `meta.scheme_category`.
  - Weighted portfolio metrics (1Y/3Y/5Y/Since-Inception CAGR, Sharpe, Sortino, Calmar, Volatility, Max Drawdown, Current Drawdown, Positive Months %, Fund Age).
  - Concentration & diversification diagnostics (AMC concentration, single-fund concentration, category redundancy, asset-class spread).
  - **Step-Up SIP + Inflation-Adjusted + Illustrative India LTCG Tax Harvesting Projector** (year-by-year schedule, FY24-25+ equity LTCG 12.5% above ₹1.25L annual exemption).
  - **Market Crash / Drawdown Stress-Test Simulator** (historical weighted max drawdown, `-10%`, `-25%`, `-35%`, `-50%` shock scenarios, rupee loss on projected corpus, and breakeven recovery gain required).
- **Interactive Portfolio Analytics Lab (`src/components/portfolio/PortfolioAnalyticsPanel.jsx`):**
  - Weighted Health Scorecard (all real metrics, zero fabricated scores).
  - Custom Allocation Weight Sliders + Auto-Equalize + Asset-Class Bar.
  - Diversification Warnings (AMC/category/single-fund concentration).
  - Recharts Area/Stacked Growth Chart (`Invested` vs `Step-Up Extra` vs `Returns` year-by-year).
  - Step-Up %, Inflation CPI %, and LTCG Tax Harvesting interactive comparison.
  - Interactive Crash Stress-Test Simulator table.
- **Upgraded Fund Explorer (`src/pages/BuildPortfolio.jsx`):**
  - 7 sort options for Top 5 Direct Growth funds: `5Y`, `3Y`, `Sharpe`, `Sortino`, `Calmar`, `Low Drawdown`, and `Consistency (% +Months)`.
  - Expanded metric strip on every ranked fund (`5Y`, `3Y`, `1Y`, `Sharpe`, `Sortino`, `MaxDD`, `Vol`, `+Months%`, `Age`).
  - Persist custom weights, step-up %, inflation %, monthly SIP, and horizon alongside shortlisted funds in `localStorage`.

## Out of Scope

- Live CAMS/KFintech CAS PDF import (belongs to `/portfolio`).
- Broker order execution or SEBI-registered personalized investment advice.
- Fabricated future return guarantees or unbacked stock-level look-through weights when holdings data isn't returned by `batchCompare`.

## Impact

- New files: `src/utils/portfolioBuilderEngine.js`, `src/utils/portfolioBuilderEngine.test.js`, `src/components/portfolio/PortfolioAnalyticsPanel.jsx`.
- Modified files: `src/pages/BuildPortfolio.jsx`.
