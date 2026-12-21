# Proposal: Strategy Blueprints, Real SIP Backtest, Glide Path & Tax-Free Rebalancing

## Why

Retail Indian mutual fund investors struggle to move from browsing individual funds to owning a cohesive, resilient strategy. Existing apps either show static model portfolios behind paywalls (`ET Money Genius`), lack real multi-fund SIP backtesting against historical NAVs (`Groww`, `Kuvera`), or force taxable sell-and-buy rebalancing without teaching glide-path de-risking or fresh-SIP redirection.

## What Changes

- **One-Click Strategy Blueprints (`src/data/strategyBlueprints.js`):** 6 research-backed multi-fund blueprints (*Core & Satellite*, *All-Weather Resilient*, *Aggressive Wealth Builder*, *Passive Index Core*, *Conservative Protector*, *Tax-Smart 80C + Core*) that auto-fetch real top Direct Growth funds with AMC-diversification preference and apply target sleeve weights into `Your Plan`.
- **Real Historical Monthly SIP Backtest (`computePortfolioBacktest`):** Replays monthly SIP purchases against actual daily AMFI/`mfapi.in` NAV arrays for shortlisted funds, computing real invested capital, real current value, exact Newton-Raphson `XIRR`, worst combined portfolio value drawdown, and a Recharts historical curve (`1Y`, `3Y`, `5Y`, `Max`).
- **Goal-Based Glide Path Simulator (`computeGlidePath`):** Models stepping down Equity % toward Defensive (Debt/Hybrid/Gold) in the final years before a goal and quantifies late-stage `-35%` crash exposure saved vs. a static portfolio.
- **Tax-Efficient Fresh-SIP Rebalancing Planner (`computeFreshSIPRebalance`):** Calculates exact rupee shortfall/surplus per fund and months of fresh SIP redirection needed to restore target weights without selling units (avoiding STCG/LTCG taxes and exit loads). Includes a one-click bull-rally drift simulator.
- **Slim `localStorage` Persistence & Lazy Hydration:** Strips bulky daily `data` arrays (~150KB/fund) before saving to `localStorage` (`slimFundForStorage`), and transparently hydrates NAV history on demand via `batchCompare` for backtesting.
- **"How You Benefit" Value Strip:** Clear, honest summary on `/build-portfolio` highlighting real-data advantages and non-advice educational framing.

## Out of Scope

- Automated brokerage order execution or personalized SEBI investment advice.
- Historical tax-lot simulation on backtest units (backtest shows pre-tax NAV XIRR; tax harvesting remains in the Step-Up & Tax tab).

## Impact

- New files: `src/data/strategyBlueprints.js`.
- Modified files: `src/utils/portfolioBuilderEngine.js`, `src/utils/portfolioBuilderEngine.test.js`, `src/components/portfolio/PortfolioAnalyticsPanel.jsx`, `src/pages/BuildPortfolio.jsx`.
