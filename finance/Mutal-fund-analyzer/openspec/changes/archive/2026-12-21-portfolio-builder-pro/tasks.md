# Tasks: Portfolio Builder Pro

## 1. Analytics Engine & Tests
- [x] 1.1 Create `src/utils/portfolioBuilderEngine.js` with pure functions for weights, asset-class mix, weighted metrics, diversification diagnostics, step-up SIP + inflation + LTCG tax harvesting, and crash stress testing
- [x] 1.2 Create `src/utils/portfolioBuilderEngine.test.js` covering all formulas and edge cases

## 2. Portfolio Analytics Panel & BuildPortfolio Upgrade
- [x] 2.1 Create `src/components/portfolio/PortfolioAnalyticsPanel.jsx` with 3 interactive tabs (Overview & Scorecard, Growth/Step-Up/Tax chart with Recharts, Crash Stress Test)
- [x] 2.2 Upgrade `src/pages/BuildPortfolio.jsx` with 7-metric sorting, rich fund metric strips, custom weight controls, backward-compatible `localStorage` persistence, and integrated analytics panel

## 3. Validation & Archive
- [x] 3.1 Run Vitest unit tests, ESLint, and `npm run build`
- [x] 3.2 Run `openspec validate portfolio-builder-pro --strict`, archive change, add `## Purpose`, and verify `openspec validate --all --strict`
