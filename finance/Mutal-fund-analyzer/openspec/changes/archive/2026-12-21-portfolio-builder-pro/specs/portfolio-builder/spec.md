# Portfolio Builder Pro Specification

## ADDED Requirements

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

### Requirement: Market Crash & Drawdown Stress-Test Simulator
The Portfolio Builder SHALL simulate portfolio impact across the portfolio's historical weighted `maxDrawdown` and fixed shock scenarios (`-10%`, `-25%`, `-35%`, `-50%`), showing estimated rupee drop on the projected corpus, remaining value, and exact breakeven recovery gain required.

#### Scenario: Exact breakeven recovery formula
- **WHEN** a shock scenario drops the portfolio by `50%`
- **THEN** `recoveryGainPct` equals `100.0`
- **WHEN** a shock drops a `₹10,00,000` corpus by `25%`
- **THEN** `lossAmount` equals `250000`, `remainingValue` equals `750000`, and `recoveryGainPct` equals `33.3`
