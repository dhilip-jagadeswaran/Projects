# Portfolio Diversification Analysis & Changes

## Problem Statement

The Build Portfolio page's AI-generated plans were not robust — they often produced pure-equity portfolios without gold, debt, or international diversification. The PortfolioPlanCard also had an infinite render loop caused by a nested React component.

---

## Bug Fix: Infinite Render Loop

**Root cause:** `RichReply` was defined as a nested function component inside `AIChat`. React treated it as a new component type on every render, causing its `useEffect` (which calls `onPlanGenerated`) to re-fire, triggering a state update in `BuildPortfolio`, which re-rendered `AIChat`, and so on — infinite loop.

**Fix:**
- Moved `RichReply` outside `AIChat` to maintain a stable component identity
- Wrapped `onPlanGenerated` callback in `BuildPortfolio` with `useCallback` for a stable reference
- Passed `onPlanGenerated` as an explicit prop to `RichReply`

**Files changed:** `src/components/ai/AIChat.jsx`, `src/pages/BuildPortfolio.jsx`

---

## Research: Optimal Asset Allocation

### Sources Consulted

1. **World Gold Council — "Gold as a Strategic Asset: 2026 Edition"**
   - Gold delivers long-term returns, improves diversification (low/negative correlation with equity), and provides liquidity during market stress
   - Gold benefits from diverse demand sources: investment, reserve asset, jewellery, technology
   - Counter-cyclical investment demand drives gold during uncertainty; pro-cyclical consumer demand supports it during expansion

2. **Portfolio Visualizer — Backtested Asset Class Allocation (Jan 1987 – Mar 2026)**
   - 60/40 US Stock/Bond portfolio: 8.79% CAGR, 9.64% StdDev, -30.72% max drawdown, 0.61 Sharpe
   - Adding gold historically reduces max drawdown and improves risk-adjusted returns

3. **Indian Market Data (AdvisorKhoj, AMFI, industry sources)**
   - Indian gold CAGR: ~11-13% over 10-year periods in INR terms (partly due to INR depreciation vs USD)
   - Gold ETFs/Savings Funds: expense ratios 0.1-0.5%, SIP-friendly via Gold Savings Fund FoFs
   - Top Gold funds: SBI Gold Fund, HDFC Gold Fund, Nippon India Gold Savings Fund, Kotak Gold Fund
   - International funds: Motilal Oswal S&P 500/NASDAQ 100, ICICI US Bluechip — 12-16% CAGR range

### Key Finding: Gold's Role in Indian Portfolios

| Metric | Equity Only | Equity + 10% Gold | Equity + Debt + Gold |
|--------|-------------|-------------------|---------------------|
| Volatility | High | Reduced | Significantly reduced |
| Max Drawdown | Severe (-40%+) | Cushioned | Well-cushioned |
| Inflation Hedge | None | Strong | Strong |
| Correlation with Nifty | 1.0 | Low/Negative | Low/Negative |

Gold's low correlation with equity (~0.1 to -0.2) makes it an effective portfolio stabiliser even at small allocations (5-15%).

---

## Research-Backed Allocation Models Implemented

### Risk-to-Allocation Mapping

| Risk Profile | Equity | Debt/Hybrid | Gold | International |
|-------------|--------|-------------|------|---------------|
| Low | 20-40% | 40-55% | 10-15% | 0% |
| Moderate | 50-65% | 15-25% | 5-10% | 0-5% |
| High | 70-85% | 5-10% | 5% | 5-10% |

### Model Portfolios

#### 1. Conservative Portfolio (Low Risk, 3-5yr horizon)
- Debt (Short Duration/Corporate Bond): 40-50%
- Hybrid (Conservative/Balanced Advantage): 20-25%
- Large Cap / Index Fund: 15-20%
- Gold (Gold Savings Fund): 10-15%
- **Expected blended CAGR: ~9-11%**

#### 2. Balanced Portfolio (Moderate Risk, 5-10yr horizon)
- Large Cap / Flexi Cap: 30-35%
- Mid Cap: 15-20%
- Hybrid (Balanced Advantage): 15-20%
- Debt (Short Duration): 10-15%
- Gold (Gold Savings Fund): 5-10%
- International (optional): 5%
- **Expected blended CAGR: ~12-14%**

#### 3. Growth Portfolio (High Risk, 10+ yr horizon)
- Large Cap / Flexi Cap: 25-30%
- Mid Cap: 20-25%
- Small Cap: 15-20%
- Hybrid (Aggressive): 10-15%
- Gold (Gold Savings Fund): 5%
- International: 5-10%
- **Expected blended CAGR: ~14-17%**

#### 4. All-Weather Portfolio (Any risk, 7+ yr horizon)
- Flexi Cap (domestic + international): 30%
- Mid Cap: 20%
- Balanced Advantage / Dynamic Asset Allocation: 20%
- Gold Savings Fund: 10%
- Short Duration Debt: 10%
- International (S&P 500 / NASDAQ): 10%
- **Expected blended CAGR: ~13-15%**

---

## Assumed CAGR Ranges by Category

| Category | 5Y CAGR Range |
|----------|--------------|
| Large Cap | 12-16% |
| Mid Cap | 16-22% |
| Small Cap | 18-28% |
| Flexi Cap | 14-19% |
| Hybrid | 10-14% |
| ELSS | 14-18% |
| Index (Nifty/Sensex) | 12-15% |
| Debt (Short Duration) | 6-9% |
| Gilt | 7-8% |
| Liquid | 5-7% |
| **Gold** | **10-13%** |
| **International** | **12-16%** |

---

## Diversification Rules Enforced

1. **Initial plans MUST span ≥2 asset classes** — pure-equity blocked on first plan (allowed only if user explicitly requests after risk explanation)
2. **No single fund >40%** allocation
3. **No single sub-category >50%** within equity
4. **Gold always included** at 5-15% depending on risk profile
5. **Overlap detection** — AI warns against pairing Large Cap + Flexi Cap or Mid Cap + Large & Mid Cap
6. **AMC diversification** — avoid all funds from same AMC
7. **Diversification score** (1-10) computed and shown in UI

---

## Code Changes Summary

### `src/services/aiService.js`
- Added gold & alternative asset allocation guidelines with research backing
- Added 4 model portfolio templates
- Updated risk-to-allocation mapping to include gold and international columns
- Updated JSON example to show 6-fund diversified plan with gold + international
- Added gold and international fund name references
- Updated CAGR ranges for gold (10-13%) and international (12-16%)
- Updated suggested questions to include gold and all-weather portfolio queries

### `src/components/ai/PortfolioPlanCard.jsx`
- Added `riskLevel` and `diversificationScore` display badges in header
- Added `assetClass` badge per fund with color coding (gold=yellow, international=cyan)
- Added `rationale` display per fund
- Added asset class split summary section
- Imported `Shield` and `Layers` icons

### `src/components/ai/AIChat.jsx`
- Moved `RichReply` outside `AIChat` to fix infinite render loop
- `RichReply` now receives `onPlanGenerated` as prop

### `src/pages/BuildPortfolio.jsx`
- Wrapped `onPlanGenerated` in `useCallback` to prevent re-render cascades
- Added `useCallback` import

---

## Gold Fund Options Referenced

| Fund Name | Type | Notes |
|-----------|------|-------|
| SBI Gold Fund Direct Plan Growth | Gold Savings FoF | SIP-friendly, no demat needed |
| HDFC Gold Fund Direct Plan Growth | Gold Savings FoF | SIP-friendly |
| Nippon India Gold Savings Fund Direct Growth | Gold Savings FoF | SIP-friendly |
| Kotak Gold Fund Direct Plan Growth | Gold Savings FoF | SIP-friendly |
| Axis Gold Fund Direct Plan Growth | Gold Savings FoF | SIP-friendly |
| Nippon India ETF Gold BeES | Gold ETF | Requires demat account |
| SBI Gold ETF | Gold ETF | Requires demat account |

Gold Savings Fund FoFs are preferred over Gold ETFs for SIP-based portfolios since they don't require a demat account.
