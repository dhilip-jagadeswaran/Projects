# Design: Strategy Blueprints, Real SIP Backtest, Glide Path & Tax-Free Rebalancing

## Architecture

- **Blueprints (`src/data/strategyBlueprints.js`):** Each blueprint defines `id`, `name`, `tagline`, `riskLevel`, `horizonYears`, `defaultSIP`, `defaultStepUp`, `rebalanceRule`, `protectsAgainst`, `whyItWorks`, and `sleeves[]` (`{ label, query, weightPct, assetClass }`). Every blueprint has `<= 5` sleeves summing strictly to `100%` so it always fits FundLens's Compare limit.
- **AMC-Diversified Selection (`pickDiversifiedBlueprintFunds`):** Ranks each sleeve's Direct Growth candidates by composite risk-adjusted score (5Y CAGR + Sharpe bonus, min 3Y data) and prefers funds from AMCs not already chosen in earlier sleeves.
- **Real SIP Backtest (`computePortfolioBacktest`):**
  1. Parses and sorts each fund's `data` array chronologically (`parseDate`), building a fast lookup map for the first available trading day of each `YYYY-MM` month.
  2. Finds the common overlapping month range across all selected funds (capped to `lookbackYears` when specified).
  3. On each month, invests `monthlySIP * (weight / 100)` into each fund at that month's real NAV, accumulates real units, and tracks combined portfolio value and peak-to-trough portfolio value drawdown.
  4. Computes exact annualized `XIRR` using existing `calculateXIRR` from `src/utils/xirrUtils.js` (negative monthly cashflows + positive terminal value on final NAV date).
- **Storage Efficiency (`slimFundForStorage`):** Daily `data` arrays (~3,373 rows/fund) are NEVER persisted to `localStorage`. Only `{ meta, metrics }` is saved; `BuildPortfolio` hydrates `data` via `batchCompare(codes)` when needed for backtesting.
- **Glide Path (`computeGlidePath`):** Keeps `currentEquityPct` constant during accumulation, then linearly steps equity down toward `targetFinalEquityPct` (default `20%`) over the final `deRiskYears` (default `3`, capped at `horizonYears - 1`). Computes rupee exposure drop under a `-35%` equity shock on the final year for both static and glide-path allocations.
- **Fresh-SIP Rebalancing (`computeFreshSIPRebalance`):** For each fund, compares `currentValue` against `targetValue`. Underweight funds receive positive `shortfall` values; `monthsToRebalance` approximates `totalShortfall / monthlySIP` using fresh inflows with zero selling.
