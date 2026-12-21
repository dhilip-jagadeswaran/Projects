# Portfolio Builder Delta Specification

## ADDED Requirements

### Requirement: One-Click Strategy Blueprints
The Portfolio Builder SHALL provide 6 multi-fund Strategy Blueprints (each with 3–5 sleeves summing to `100%`) that auto-fetch real Direct Growth funds with AMC-diversification preference, load them into `Your Plan` with target weights, and explain each blueprint's rationale, rebalance rule, and downside protection.

#### Scenario: Blueprint weights sum to 100 and avoid duplicate AMCs when possible
- **WHEN** `pickDiversifiedBlueprintFunds` selects candidates for multi-sleeve blueprints
- **THEN** it prefers unique `fund_house` values across sleeves when an alternative exists
- **AND** every blueprint's sleeve weights sum strictly to `100`

### Requirement: Real Historical Monthly SIP Backtest
The Portfolio Analytics Lab SHALL backtest a real monthly SIP across the shortlisted funds' actual overlapping historical NAVs (without mock curves), computing total invested, actual value, absolute return %, Newton-Raphson `XIRR`, worst portfolio value drawdown, and a chronological chart across `1Y`, `3Y`, `5Y`, and `Max` lookbacks.

#### Scenario: Real units and XIRR computed accurately from NAV series
- **WHEN** a user backtests a flat monthly SIP over ascending or descending `{ date, nav }` arrays
- **THEN** `computePortfolioBacktest` buys units at each month's real NAV
- **AND** returns a finite `xirrPct`, exact `totalInvested`, `finalValue`, `maxDropPct`, and chronological `series`

#### Scenario: Slim localStorage persistence avoids quota bloat
- **WHEN** `plannedFunds` are saved to `localStorage`
- **THEN** `slimFundForStorage` removes bulky daily `data` arrays and retains only `meta` and `metrics`

### Requirement: Goal-Based Glide Path Simulator
The Portfolio Analytics Lab SHALL model shifting portfolio Equity % down toward Defensive assets over the final years before a goal and compare late-stage `-35%` equity crash loss against a static allocation.

#### Scenario: Glide path lowers final-year equity risk
- **WHEN** `currentEquityPct` is `80`, `horizonYears` is `10`, and `deRiskYears` is `3`
- **THEN** early years hold `80%` equity while the final year steps down toward the defensive floor
- **AND** `crashLossSaved` is strictly positive compared to holding `80%` equity until maturity

### Requirement: Tax-Efficient Fresh-SIP Rebalancing Planner
The Portfolio Analytics Lab SHALL compute per-fund rupee shortfall/surplus between current drifted weights and target weights and estimate months of fresh SIP redirection required to rebalance without selling units (avoiding STCG/LTCG tax and exit load).

#### Scenario: Underweight sleeves receive fresh SIP priority
- **WHEN** a ₹10,00,000 portfolio drifts from `50/50` to `70/30` and monthly SIP is `₹25,000`
- **THEN** `computeFreshSIPRebalance` marks the `30%` sleeve underweight by `₹2,00,000`
- **AND** estimates `monthsToRebalance` based on redirecting fresh SIPs strictly to underweight funds
