# Tasks: Strategy Blueprints, Real SIP Backtest, Glide Path & Tax-Free Rebalancing

## 1. Blueprints & Engine Functions
- [x] 1.1 Create `src/data/strategyBlueprints.js` with 6 research-backed blueprints (all summing to 100%, <=5 sleeves)
- [x] 1.2 Add `slimFundForStorage`, `pickDiversifiedBlueprintFunds`, `computePortfolioBacktest`, `computeGlidePath`, and `computeFreshSIPRebalance` to `src/utils/portfolioBuilderEngine.js`
- [x] 1.3 Add unit tests for all new functions in `src/utils/portfolioBuilderEngine.test.js`

## 2. UI Integration
- [x] 2.1 Add `Real Backtest` and `Glide Path & Rebalance` tabs to `src/components/portfolio/PortfolioAnalyticsPanel.jsx`
- [x] 2.2 Add Strategy Blueprints loader grid, slim persistence + lazy NAV hydration, and "How You Benefit" value strip to `src/pages/BuildPortfolio.jsx`

## 3. Verification & Archive
- [x] 3.1 Run Vitest, ESLint, `npm run build`, and `openspec validate strategy-blueprints-and-backtest --strict`
- [x] 3.2 Archive change into `openspec/specs/portfolio-builder/spec.md` and run `openspec validate --all --strict`
