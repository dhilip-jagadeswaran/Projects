# portfolio-builder Specification

## Purpose

Defines FundLens's Portfolio Builder Pro experience: unbiased Direct Growth fund ranking across real return/risk/drawdown/consistency metrics, customizable allocation weights with real weighted scorecards, AMC/category/weight concentration diagnostics, step-up SIP projections with CPI inflation and illustrative India LTCG tax harvesting, and a market-crash drawdown stress-test simulator.

## Requirements

### Requirement: Multi-Metric Direct Growth Fund Explorer
The Portfolio Builder SHALL display real risk, return, drawdown, and consistency metrics for every ranked Direct Growth fund (`5Y`, `3Y`, `1Y`, `Sharpe`, `Sortino`, `Calmar`, `Max Drawdown`, `Volatility`, `Positive Months %`, `Fund Age`) and SHALL allow sorting by `5Y`, `3Y`, `Sharpe`, `Sortino`, `Calmar`, lowest `Max Drawdown`, and `Positive Months %`.

#### Scenario: Sorting by lowest drawdown
- **WHEN** the user selects `Low Drawdown` in the sort bar
- **THEN** funds are ranked ascending by `maxDrawdown` (smallest historical fall first)
- **AND** funds missing `maxDrawdown` sort to the end

#### Scenario: Zero percent return is formatted accurately
- **WHEN** a fund has a `0` return metric
- **THEN** the UI renders `+0.0%` instead of `N/A`

### Requirement: Custom Allocation Weights & Real Weighted Scorecard
The Portfolio Builder SHALL allow users to customize percentage weights across up to 5 shortlisted funds (with one-click equal weighting), persist weights and planner settings in `localStorage`, and compute weighted portfolio averages solely from real scheme metrics re-normalized over available data.

#### Scenario: Weighted metric re-normalization
- **WHEN** Fund A (60% weight) has `5Y: 20%` and Fund B (40% weight) has `5Y: 10%`
- **THEN** the weighted `5Y` portfolio return equals `16.0%`
- **WHEN** one fund lacks `5Y` data
- **THEN** the engine re-normalizes across funds that have `5Y` data rather than treating missing data as zero

#### Scenario: Legacy localStorage compatibility
- **WHEN** `fundlens_planned_portfolio` stores the older plain array of funds
- **THEN** `BuildPortfolio` loads those funds safely with equal weights and default SIP controls

### Requirement: Diversification & Concentration Diagnostics
The Portfolio Builder SHALL analyze shortlisted funds for asset-class mix, single-fund concentration (`> 40%`), AMC/fund-house concentration (`>= 2` funds from the same AMC), and category redundancy (`>= 2` funds in the same `scheme_category`), displaying actionable non-advice observations.

#### Scenario: Same-AMC concentration flagged
- **WHEN** 2 or more shortlisted funds share the same `fund_house`
- **THEN** `analyzeDiversification` emits a warning naming the AMC and combined weight

### Requirement: Step-Up SIP, Inflation Adjustment & Illustrative LTCG Tax Harvesting
The Portfolio Builder SHALL compute a year-by-year SIP projection supporting annual step-up (`0%`–`20%`), optional CPI inflation adjustment (nominal vs. real corpus in today's rupees), and an illustrative India equity LTCG tax-harvesting comparison (`12.5%` above `₹1,25,000` annual exemption), clearly marked as an estimate.

#### Scenario: Step-up increases corpus over flat SIP
- **WHEN** `stepUpPct` is set to `10` with positive CAGR and horizon `>= 2` years
- **THEN** `projectStepUpSIP` produces strictly higher `totalInvested` and `projectedValue` than `stepUpPct = 0`

#### Scenario: Inflation toggle computes real value
- **WHEN** `inflationPct` is `6` and `horizonYears` is `10`
- **THEN** `realValue` equals `projectedValue / (1.06 ^ 10)`

#### Scenario: LTCG tax harvesting exemption
- **WHEN** total gains exceed `₹1,25,000`
- **THEN** estimated lump-sum LTCG tax equals `(gains - 125000) * 0.125`
- **AND** harvesting savings accounts for up to `₹1,25,000` exempted per financial year (capped at total lump-sum tax)

### Requirement: Tabbed Category Explorer & Full-Width Fund Panel
The Portfolio Builder SHALL organize SEBI categories using horizontal category tabs and a flat 2-column sub-category card grid (hairline-separated `Risk`, `Horizon`, `Tax` strip, experience dot, and compact `Top Funds` trigger) using FundLens dark design tokens. Selecting a sub-category SHALL open a full-width Top 5 Direct Growth panel below the grid so all metric columns render without crowding.

#### Scenario: Filtering across categories
- **WHEN** the user types a keyword in the category filter input
- **THEN** matching sub-categories appear across all SEBI categories with their parent category label

#### Scenario: Goal quick-start cards
- **WHEN** the user clicks a goal quick-start card (Long-Term Wealth, Balanced Growth, Tax Saving ELSS, Low-Risk Parking)
- **THEN** the page selects the corresponding category, experience/search filter, horizon, SIP, and step-up defaults

### Requirement: Market Crash & Drawdown Stress-Test Simulator
The Portfolio Builder SHALL simulate portfolio impact across the portfolio's historical weighted `maxDrawdown` and fixed shock scenarios (`-10%`, `-25%`, `-35%`, `-50%`), showing estimated rupee drop on the projected corpus, remaining value, and exact breakeven recovery gain required.

#### Scenario: Exact breakeven recovery formula
- **WHEN** a shock scenario drops the portfolio by `50%`
- **THEN** `recoveryGainPct` equals `100.0`
- **WHEN** a shock drops a `₹10,00,000` corpus by `25%`
- **THEN** `lossAmount` equals `250000`, `remainingValue` equals `750000`, and `recoveryGainPct` equals `33.3`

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
