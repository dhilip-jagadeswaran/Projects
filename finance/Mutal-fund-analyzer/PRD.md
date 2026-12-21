# FundLens — Product Requirements Document

**Version:** 3.0  
**Date:** April 2026  
**Status:** Living Document  
**Tagline:** *Every fund, every metric, zero advice.*

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Problem Statement](#2-problem-statement)
3. [Target Users](#3-target-users)
4. [Product Architecture](#4-product-architecture)
5. [Core Features (Implemented)](#5-core-features-implemented)
6. [Fund Categories & Metrics Engine](#6-fund-categories--metrics-engine)
7. [AI Agent — FundLens AI](#7-ai-agent--fundlens-ai)
8. [Comparison Engine](#8-comparison-engine)
9. [Data Sources & APIs](#9-data-sources--apis)
10. [Business Model & Monetization](#10-business-model--monetization)
11. [Competitive Landscape](#11-competitive-landscape)
12. [Roadmap](#12-roadmap)
13. [Non-Functional Requirements](#13-non-functional-requirements)
14. [Risks & Mitigations](#14-risks--mitigations)
15. [Testing Strategy](#15-testing-strategy)
16. [Legal & Compliance](#16-legal--compliance)

---

## 1. Executive Summary

FundLens is a **data-only mutual fund comparison platform** for Indian investors. It covers all 36+ SEBI-defined fund categories and surfaces the metrics that actually matter for each category type — equity, debt, hybrid, solution-oriented, index/ETF, and Fund of Funds.

All data is sourced from free, publicly available APIs (mfapi.in, AMFI, Groww public endpoints). No brokerage tie-up, no SEBI RA licence, no transaction plumbing. The platform educates through data and lets investors draw their own conclusions.

### Core Principle

> FundLens never says "buy this" or "this is better." It says "here is how these funds differ across these dimensions, for this category." The investor owns the decision entirely.

### What Makes This Different

- **Category-aware metrics** — a liquid fund is never compared on the same axes as a small-cap equity fund
- **Fund DNA Radar** — proprietary 5-axis fingerprint (Returns, Risk, Alpha, Consistency, Cost) creating a unique visual identity per fund
- **AI agent that explains but never advises** — Gemini-powered chat with hard-coded SEBI compliance guardrails
- **100% open data** — zero vendor lock-in, zero licensing cost
- **All 36+ SEBI sub-categories** — not just popular equity funds
- **25+ computed metrics** per fund including Sharpe, Sortino, Calmar, Alpha, Beta, R², Treynor, Information Ratio, rolling returns, max drawdown, and more

---

## 2. Problem Statement

### What's Broken Today

Existing platforms either show too little (just trailing returns and star ratings) or too much (jargon-heavy dashboards designed for professionals). The deeper problem is that most platforms use the **same metrics regardless of fund type**.

> **Critical Gap:** Comparing a liquid fund to a small-cap fund using the same metrics (1Y / 3Y / 5Y returns) is meaningless and misleading. Different fund types require categorically different analytical lenses.

### Key Pain Points

- Debt fund investors can't easily compare credit quality, modified duration, or YTM across schemes
- Index fund / ETF investors can't compare tracking error, tracking difference, or impact cost
- Hybrid fund investors can't see dynamic asset allocation history or equity-debt split over time
- No platform explains *why* a metric matters for a given category in plain language
- Existing tools don't surface solution-oriented fund (ELSS, retirement, children's) specific data like lock-in, tax benefit, and maturity profile
- No competitor offers a visual "DNA fingerprint" of a fund for instant pattern recognition

---

## 3. Target Users

### Persona 1: Vikram Nair — Self-Directed Retail Investor (Kochi)

- Researches before investing, reads scheme documents
- Wants to compare 2–3 funds before starting SIP
- Needs plain-language metric explanations
- Interested in ELSS for tax saving under 80C
- Doesn't want to be told what to buy

### Persona 2: Sneha Kulkarni — Fixed Income Investor (Pune)

- Invests primarily in debt funds for stability
- Wants to compare credit quality and YTM across schemes
- Needs modified duration data to manage interest rate risk
- Compares liquid vs ultra-short for emergency corpus
- Not served by equity-centric tools

### Persona 3: Ankit Shah — DIY Passive Investor (Ahmedabad)

- Only invests in index funds and ETFs
- Needs tracking error, tracking difference comparison
- Cares deeply about expense ratio differences
- Wants to compare Nifty 50 index funds across all AMCs
- Impact cost matters for ETF liquidity assessment

---

## 4. Product Architecture

### Actual Tech Stack (as built)

| Layer | Technology | Version | Purpose |
|-------|-----------|---------|---------|
| **Frontend** | React | 19.2 | UI framework |
| | React Router | 7.13 | Client-side routing |
| | Vite | 7.3 | Build tool & dev server |
| | Tailwind CSS | 4.2 | Utility-first styling |
| | Recharts | 3.7 | Charts (NAV, rolling returns, scatter plots) |
| | Framer Motion | 12.34 | Animations & transitions |
| | Lucide React | 0.575 | Icon system |
| **Backend** | Express | 5.2 | Proxy server & API layer |
| | Node.js | — | Runtime |
| **AI** | Gemini 2.5 Flash | — | AI chat (primary model) |
| | Gemini 2.5 Flash-Lite | — | AI chat (fallback) |
| | Gemini 2.0 Flash | — | AI chat (fallback) |
| **Auth** | Google OAuth 2.0 | — | `@react-oauth/google` |
| **Storage** | IndexedDB | — | Client-side portfolio storage |
| **Export** | html2canvas + jsPDF | — | PDF report generation |
| **Testing** | Vitest | 4.1 | Unit & integration tests |
| | Testing Library | — | React component testing |
| **PWA** | vite-plugin-pwa | 1.2 | Installable mobile app |

### Architecture Diagram

```
┌─────────────────────────────────────────────────────────┐
│                    Client (Browser)                       │
│  React 19 + Vite 7 + Tailwind 4 + Recharts + Framer    │
│                                                          │
│  Pages: Home, FundDetail, Compare, Categories,           │
│         CategoryFunds, Portfolio, Watchlist, Guide,       │
│         SIPCalculator, TERCalculator, Login               │
│                                                          │
│  Services: mfService.js, aiService.js, portfolioService  │
│  Engine: categoryConfig.js (metric definitions)          │
│  Components: FundDNARadar, AIChat, Navbar, charts/*      │
│  Storage: IndexedDB (portfolio holdings)                 │
└──────────────────────┬──────────────────────────────────┘
                       │ HTTP (fetch)
                       ▼
┌─────────────────────────────────────────────────────────┐
│               Express 5 Proxy Server                     │
│               (server/proxy.js)                          │
│                                                          │
│  Features:                                               │
│  • LRU in-memory cache (10K entries, stale-while-rev.)  │
│  • Request coalescing (dedup concurrent fetches)         │
│  • Circuit breaker (auto-fallback on API failure)        │
│  • Rate limiting (client + outbound)                     │
│  • Cache persistence (snapshot to disk on shutdown)      │
│  • Server-side metric computation (25+ metrics)          │
│  • Benchmark comparison (Alpha, Beta, R², Treynor)      │
│  • Groww enrichment (TER, AUM, holdings, fund manager)  │
│  • AI chat proxy (Gemini API with model fallback chain) │
│  • Graceful shutdown with cache save                     │
│                                                          │
│  Endpoints:                                              │
│  GET  /api/health                                        │
│  GET  /api/schemes           (AMFI master list)          │
│  GET  /api/search?q=...      (fuzzy search)              │
│  GET  /api/scheme/:code      (NAV + metrics + Groww)     │
│  GET  /api/compare?codes=... (batch up to 25)            │
│  GET  /api/category-funds    (by SEBI category)          │
│  GET  /api/scheme-info/:code (Groww TER/AUM)             │
│  GET  /api/nav-all           (parsed AMFI NAV file)      │
│  GET  /api/cache-stats       (diagnostics)               │
│  POST /api/ai/chat           (Gemini AI)                 │
└──────────────────────┬──────────────────────────────────┘
                       │ curl (execFileSync — no shell injection)
                       ▼
┌─────────────────────────────────────────────────────────┐
│               External Data Sources                      │
│                                                          │
│  mfapi.in        — NAV history for all schemes (JSON)   │
│  amfiindia.com   — Daily NAV file (pipe-delimited TXT)  │
│  Groww API       — TER, AUM, holdings, fund manager     │
│  Google Gemini   — AI chat responses                     │
└─────────────────────────────────────────────────────────┘
```

### Key Architectural Decisions

| Decision | Choice | Why |
|----------|--------|-----|
| **No database** | In-memory cache + mfapi.in | Zero infra cost at launch. Cache persistence via JSON snapshot handles restarts. |
| **Server-side metrics** | Express computes all 25+ metrics | Client doesn't need heavy math. Metrics cached with NAV data for 24hrs. |
| **curl via execFileSync** | Not fetch/axios | Prevents shell injection (array args). More reliable for external API calls in Node. |
| **No SSR** | Client-side SPA | Simpler architecture. SEO can be added later with pre-rendering. |
| **IndexedDB for portfolio** | Not a backend DB | Zero backend complexity for portfolio. Data stays on user's device. Privacy-first. |
| **Google OAuth only** | No email/password | Zero auth complexity. Secure. One-click login. |

---

## 5. Core Features (Implemented)

### 5.1 Fund Discovery & Search (`Home.jsx`)

- Search across all AMFI-registered schemes by name or AMC
- Fuzzy matching with smart scoring (Direct Growth plans prioritized)
- Keyboard navigation (Arrow keys + Enter) in search dropdown
- Real-time search with debouncing

### 5.2 Fund Detail Page (`FundDetail.jsx`)

- Full NAV history chart with configurable timeframes (1M / 3M / 6M / 1Y / 3Y / 5Y / Max)
- **25+ computed metrics** displayed in organized sections:
  - **Returns:** 1M, 3M, 6M, 1Y, 2Y, 3Y, 5Y, Since Inception CAGR
  - **Risk:** Volatility (1Y & 3Y), Max Drawdown, Current Drawdown from ATH
  - **Risk-Adjusted:** Sharpe Ratio, Sortino Ratio, Calmar Ratio
  - **Benchmark:** Alpha (Jensen's), Beta, R-Squared, Treynor Ratio, Information Ratio
  - **Consistency:** Positive Months %, Avg Monthly Return, Best/Worst Month, Best/Worst Day
  - **Cost & Size:** Expense Ratio, AUM, Fund Manager, Exit Load, Min Investment, Min SIP
  - **Holdings:** Top 20 holdings with sector allocation, Top-5/Top-10 concentration %
- **Fund DNA Radar** — 5-axis visual fingerprint with interactive methodology explainer
- Groww data enrichment (expense ratio, AUM, holdings, benchmark, risk rating)
- Peer ranking context within SEBI category
- AI chat integration with fund-specific context

### 5.3 Fund Comparison (`Compare.jsx`)

- Compare up to 5 funds side-by-side
- Shareable comparison via URL parameters
- Side-by-side metric table with visual highlighting
- Fund DNA Radar overlay (hover to isolate each fund's shape)
- Batch API with concurrent fetching (5 at a time)
- AI chat integration with comparison context

### 5.4 Category Explorer (`Categories.jsx` + `CategoryFunds.jsx`)

- Browse all 36+ SEBI fund categories organized by type (Equity, Debt, Hybrid, etc.)
- Drill into any sub-category to see all funds
- Smart sorting (Direct Growth plans first)
- Category-aware metric display

### 5.5 Portfolio Tracker (`Portfolio.jsx`)

- Add/edit/delete holdings with scheme code, units, invested amount
- Live NAV fetching for current value calculation
- P&L calculation (absolute + percentage)
- Portfolio summary (total invested, current value, overall P&L)
- Import/export as JSON
- IndexedDB storage (client-side, per-user)
- AI chat integration with portfolio context

### 5.6 Watchlist (`Watchlist.jsx`)

- Save funds for periodic monitoring
- Quick access to fund detail pages

### 5.7 Tools

- **SIP Return Calculator** (`SIPCalculator.jsx`) — model future corpus at various return rates
- **TER Impact Calculator** (`TERCalculator.jsx`) — visualize expense ratio drag over 10/15/20 years

### 5.8 Guide (`Guide.jsx`)

- Educational content on mutual fund concepts
- Metric explanations
- How to use the platform

### 5.9 Authentication

- Google OAuth 2.0 sign-in (one-click)
- Protected routes — all features require login
- User avatar in navbar with logout
- JWT-based session management

### 5.10 Progressive Web App (PWA)

- Installable on mobile devices
- `vite-plugin-pwa` configured

---

## 6. Fund Categories & Metrics Engine

### Category-Specific Metric Configuration (`categoryConfig.js`)

The engine defines metrics with category awareness:

| Metric | Applies To | Description |
|--------|-----------|-------------|
| **Returns (1M–5Y)** | All | Trailing returns at various horizons |
| **Max Drawdown** | All | Worst peak-to-trough fall |
| **Volatility (1Y)** | All | Annualized std dev of daily returns |
| **Sharpe Ratio** | Equity, Hybrid, Solution | Risk-adjusted return using 91-day T-Bill rate |
| **Sortino Ratio** | Equity, Hybrid | Sharpe variant penalizing only downside volatility |
| **YTM** | Debt | Yield to Maturity (Phase 2 placeholder) |
| **Modified Duration** | Debt | Interest rate sensitivity (Phase 2 placeholder) |
| **Tracking Error** | Index/ETF | Std dev of fund vs index return difference (Phase 2 placeholder) |
| **Tracking Difference** | Index/ETF | Annual return gap vs index (Phase 2 placeholder) |

### Server-Side Computed Metrics (proxy.js `computeMetrics`)

The Express proxy computes these metrics from raw NAV data on every scheme fetch:

| Metric | Computation | Data Points Required |
|--------|------------|---------------------|
| Trailing Returns (1M–5Y) | `(currentNAV/pastNAV - 1) × 100` or CAGR for >1Y | ≥ relevant period |
| Max Drawdown | Peak-to-trough on full history | ≥ 2 |
| Current Drawdown | `(ATH - currentNAV) / ATH × 100` | ≥ 2 |
| Volatility (1Y) | `stdDev(dailyReturns) × √252 × 100` | ≥ 30 daily points |
| Volatility (3Y) | Same as 1Y over 756 days | ≥ 200 daily points |
| Sharpe Ratio | `(1Y return - 6.5%) / volatility` | 1Y return + volatility |
| Sortino Ratio | `(1Y return - 6.5%) / downsideDev` | ≥ 30 daily points |
| Calmar Ratio | `3Y CAGR / maxDrawdown` | 3Y return + maxDrawdown |
| Fund Age | First NAV date to latest | ≥ 2 |
| Since Inception CAGR | Annualized from first NAV | ≥ 1 year |
| Monthly Stats | Positive months %, avg/best/worst month | ≥ 60 daily points |
| Daily Stats | Best/worst day, avg daily return | ≥ 30 daily points |

### Benchmark Metrics (`computeBenchmarkMetrics`)

Computed by aligning fund and benchmark (UTI Nifty 50 Index Fund) daily returns:

| Metric | Formula |
|--------|---------|
| **Alpha (Jensen's)** | `fundReturn - [Rf + β × (benchReturn - Rf)]` |
| **Beta** | `Cov(fund, bench) / Var(bench)` |
| **R-Squared** | `Correlation(fund, bench)²` |
| **Treynor Ratio** | `(fundReturn - Rf) / Beta` |
| **Information Ratio** | `(fundReturn - benchReturn) / TrackingError` |

> Note: Benchmark metrics are **not computed for debt funds** (equity benchmark is not applicable).

### Fund DNA Radar (`FundDNARadar.jsx`)

The signature visualization — a 5-axis radar chart creating a unique "fingerprint" per fund:

| Axis | Inputs | Weights | Normalization Range |
|------|--------|---------|-------------------|
| **Returns** | 1Y Return, 3Y CAGR | 50/50 | -10% → 35%, -5% → 25% |
| **Risk Management** | Inverted Volatility, Inverted Max Drawdown | 50/50 | 60 → 100, 50 → 100 |
| **Alpha** | Jensen's Alpha, Sharpe Ratio | 60/40 | -5 → 10, -0.5 → 2.5 |
| **Consistency** | Positive Months %, Sortino Ratio | 60/40 | 40% → 75%, -0.5 → 2.5 |
| **Cost Efficiency** | Inverted Expense Ratio | 100 | 0% → 2.5% |

- **Overall Score** = Simple average of all 5 axes (0–100)
- Rating: Excellent (80+), Good (60+), Average (40+), Below Avg (20+), Poor (<20)
- Requires ≥ 3 of 5 axes to have real data
- Missing axes default to 50 (neutral)
- Supports multi-fund overlay with hover-to-isolate interaction
- Full methodology transparency panel built into the component

---

## 7. AI Agent — FundLens AI

### Architecture

```
User Question → Client builds context (page data as JSON)
    → POST /api/ai/chat (Express proxy)
    → Gemini API (with system prompt + context + history)
    → Response rendered in chat UI with markdown
```

### System Prompt (Non-Negotiable Rules)

1. Never say "buy", "sell", "invest in", or "recommend"
2. Use phrases like "the data suggests", "historically", "based on metrics"
3. Always end with SEBI disclaimer
4. Maximum 200 words unless user asks for detail
5. Reference specific metrics when comparing
6. Explain financial terms simply
7. Honest about limitations

### Context Building

The AI receives structured context from whichever page the user is viewing:

| Page | Context Includes |
|------|-----------------|
| **Fund Detail** | Fund name, category, AMC, all returns, risk metrics, risk-adjusted ratios, cost, AUM, fund manager |
| **Compare** | All compared funds with full metric sets side-by-side |
| **Portfolio** | All holdings with invested amount, current value, P&L per holding, total summary |
| **General** | No context — educational questions |

### Suggested Questions

Pre-populated per page context:
- **Fund Detail:** "Is this fund performing well?", "What do risk metrics tell me?", "Explain Sharpe ratio"
- **Compare:** "Which fund has best risk-adjusted returns?", "Any red flags?", "Summarize differences"
- **Portfolio:** "Am I diversified enough?", "Which holding is dragging?", "Portfolio health?"

### Model Fallback Chain

1. User's selected model (default: `gemini-2.5-flash`)
2. Other allowed models in order
3. Each model gets 2 attempts with exponential backoff
4. 30-second timeout per request

### Rate Limiting

- 15 AI queries per minute per IP
- Model selection restricted to allowlist: `gemini-2.5-flash`, `gemini-2.5-flash-lite`, `gemini-2.0-flash`

### Cost Analysis

| Model | Cost/Query | At 1K Users (15 q/day) |
|-------|-----------|----------------------|
| Gemini 2.5 Flash-Lite | ~₹0.03 | ~₹13,500/mo |
| Gemini 2.5 Flash | ~₹0.15 | ~₹67,500/mo |

---

## 8. Comparison Engine

### Design Rules

1. **No cross-category comparison enforcement** — The UI guides users toward same-category comparisons, but doesn't hard-block cross-category (users may have valid reasons)
2. **Relative ranking, not absolute judgment** — Green/amber/red = rank within compared set, not "best fund in India"
3. **Persistent disclaimer** — Every comparison includes regulatory disclaimer

### Technical Implementation

- Batch API: `GET /api/compare?codes=119551,120503,...` (max 25)
- Server fetches in batches of 5 with 200ms pauses between batches
- Each fund gets full metric computation
- Results cached for 15 minutes
- Fund DNA Radar overlay for visual comparison

### Metric Coverage in Comparison

| Category | Universal Metrics | Category-Specific |
|----------|------------------|-------------------|
| All | Returns (1M–5Y), Max Drawdown, Volatility, TER, AUM, Fund Age | — |
| Equity | — | Sharpe, Sortino, Alpha, Beta, R², Treynor, Calmar |
| Debt | — | YTM, Modified Duration, Credit Quality (Phase 2) |
| Index/ETF | — | Tracking Error, Tracking Difference (Phase 2) |

---

## 9. Data Sources & APIs

### Primary Sources (All Free)

| Source | Data | Endpoint | Frequency | Cache TTL |
|--------|------|----------|-----------|-----------|
| **mfapi.in** | Full NAV history per scheme | `api.mfapi.in/mf/{code}` | Daily (~6 PM IST) | 24 hours |
| **AMFI NAV File** | All schemes, NAV, categories, AMCs | `amfiindia.com/spages/NAVAll.txt` | Daily (5:30 PM IST) | 24 hours |
| **Groww Public API** | TER, AUM, fund manager, holdings, exit load, benchmark | `groww.in/v1/api/...` | On-demand | 24 hours |
| **Google Gemini** | AI chat responses | `generativelanguage.googleapis.com` | Real-time | None |

### Data Pipeline

1. **On first request / cache miss:** Fetch AMFI NAV file → parse pipe-delimited format → build scheme master (code → name/category/AMC/NAV mapping)
2. **On scheme detail request:** Fetch mfapi.in NAV history → compute 25+ metrics server-side → enrich with Groww data (TER, AUM, holdings) → cache entire result for 24hrs
3. **Benchmark comparison:** Fetch UTI Nifty 50 Index Fund NAV → align daily returns → compute Alpha/Beta/R²/Treynor
4. **Cache persistence:** On server shutdown (SIGTERM/SIGINT), snapshot cache to `.cache-snapshot.json` → restore on restart

### Resilience

| Mechanism | Implementation |
|-----------|---------------|
| **Circuit Breaker** | 5 failures → OPEN state → 30s cooldown → HALF_OPEN → test request |
| **Request Coalescing** | Deduplicates concurrent identical fetches |
| **Stale-While-Revalidate** | Serves expired cache up to 4× TTL while refetching |
| **Rate Limiting (outbound)** | 10 req/sec + 200 req/min to mfapi.in |
| **Rate Limiting (inbound)** | 120 req/min per IP to API endpoints |
| **Retry with AMFI** | Automatic retry on first failure of NAV file fetch |

---

## 10. Business Model & Monetization

### Revenue Streams

| Stream | Target Audience | Pricing | Phase |
|--------|---------------|---------|-------|
| **Display Ads** | All users | ₹3–5 RPM | Phase 2+ |
| **FundLens Pro** | Power investors | ₹199/mo or ₹1,499/yr | Phase 3+ |
| **White-Label Reports** | RIAs & distributors | ₹999/mo per adviser | Phase 4+ |
| **Data API** | Fintechs & robo-advisors | Free (100/day) → ₹4,999/mo (10K/day) | Phase 4+ |

### Pro Features (Planned)

- Advanced charting (custom date ranges for rolling returns)
- Priority real-time data updates
- PDF export of comparison reports
- Comparison history
- Basic API access for personal scripts
- Ad-free experience

### Unit Economics at 10K MAU

| Metric | Value |
|--------|-------|
| Monthly infra cost | ~₹15,000 |
| Cost per MAU | ₹1.50 |
| Projected revenue | ~₹65,000/mo |
| Gross margin | ~75% |
| Break-even target | Month 8 |

### Revenue Breakdown at 10K MAU

- Display ads (100K pageviews × ₹3–5 RPM): ₹3,000–5,000
- Pro subscriptions (200 users × ₹199): ~₹40,000
- White-label (20 advisers × ₹999): ~₹20,000

---

## 11. Competitive Landscape

| Capability | FundLens | Value Research | Morningstar India | Groww / ET Money | Kuvera |
|-----------|---------|---------------|-------------------|-----------------|--------|
| Category-specific metrics | **Deep** | Partial | Partial | Basic | Basic |
| Debt fund deep analytics | **Full** (Phase 2) | Yes | Yes | No | No |
| Index/ETF tracking analysis | **Full** (Phase 2) | Limited | Partial | No | No |
| Fund DNA Radar fingerprint | **Unique** | No | No | No | No |
| AI chat (explains, no advice) | **Yes** | No | No | No | No |
| Zero investment advice/ratings | **By design** | Star ratings | Star ratings | Recommendations | Recommendations |
| 100% open/free data | **Yes** | Proprietary | Proprietary | No | No |
| Transaction capability | No (by design) | No | No | Yes | Yes |
| Portfolio overlap analysis | **Yes** (planned) | No | No | No | Basic |
| All 36+ SEBI sub-categories | **Yes** | Partial | Partial | Popular only | Popular only |

### Strategic Moat

FundLens doesn't compete with transaction platforms. It competes with the **"research step"** that happens before an investor opens Groww, Zerodha, or Kuvera. The moat is:

1. **Depth** across debt, index, and hybrid categories that transaction-first platforms deprioritize
2. **Fund DNA Radar** — unique visual fingerprint no competitor offers
3. **AI that explains without advising** — SEBI-compliant by design
4. **Category-aware analysis** — right metrics for the right fund type

---

## 12. Roadmap

### Phase 1 — MVP (Complete)

- [x] AMFI data ingestion pipeline (mfapi.in + NAV file)
- [x] Fund search with fuzzy matching
- [x] Fund detail page — NAV chart + 25+ metrics + Fund DNA Radar
- [x] Fund comparison (up to 5 side-by-side)
- [x] Category explorer (36+ SEBI categories)
- [x] Portfolio tracker (IndexedDB, import/export)
- [x] Watchlist
- [x] SIP return calculator
- [x] TER impact calculator
- [x] AI chat agent (Gemini, 3 model fallback chain)
- [x] Google OAuth authentication
- [x] PWA support
- [x] Groww data enrichment (TER, AUM, holdings, fund manager)
- [x] Benchmark comparison (Alpha, Beta, R², Treynor, Information Ratio)
- [x] Server-side caching with circuit breaker + request coalescing

### Phase 2 — Debt & Passive Analytics (Planned)

- [ ] AMFI monthly portfolio PDF parser (credit ratings, YTM, duration)
- [ ] Debt fund metrics: YTM, Modified Duration, Credit Quality Score
- [ ] Index fund metrics: Tracking Error, Tracking Difference
- [ ] ETF premium/discount to iNAV (NSE/BSE data)
- [ ] Risk-return scatter plot in Category Explorer
- [ ] RBI DBIE integration for live T-Bill yield

### Phase 3 — Monetization & Advanced Features

- [ ] FundLens Pro subscription (Razorpay integration)
- [ ] Portfolio Overlap Detector
- [ ] Sector/Market-Cap Allocation Chart
- [ ] XIRR Calculator per holding
- [ ] Portfolio Health Score (0–100)
- [ ] Fund vs. Index overlay chart
- [ ] PDF report export (branded)
- [ ] Comparison history (saved)

### Phase 4 — Scale & B2B

- [ ] Data API for fintechs (REST, tiered pricing)
- [ ] White-label reports for RIAs
- [ ] CAS Import (CAMS/KFintech statement parser)
- [ ] WhatsApp/Email alerts (NAV crossed ATH, Drawdown > 10%)
- [ ] Hindi UI localization
- [ ] SEO-optimized fund pages (pre-rendering)

---

## 13. Non-Functional Requirements

### Performance

| Metric | Target |
|--------|--------|
| Page load (P95) | < 2 seconds |
| API response (P95) | < 300ms (cached), < 3s (cold) |
| Search autocomplete | < 150ms (debounced) |
| Comparison table render | < 1 second |
| AI chat response | < 5 seconds |

### Caching

| Resource | TTL | Strategy |
|----------|-----|----------|
| Scheme NAV data | 24 hours | LRU (max 10K entries, evict to 8K) |
| AMFI master list | 24 hours | Coalesced fetch |
| Groww scheme info | 24 hours | Per-scheme |
| API responses (HTTP) | 5–60 minutes | `Cache-Control` + `stale-while-revalidate` |

### Scalability

- LRU cache with configurable max size (env: `CACHE_MAX_SIZE`)
- Request coalescing prevents thundering herd
- Batch comparison in groups of 5 with rate limiting
- Static asset serving via Vite build (production)

### Security

- **No shell injection:** All external commands use `execFileSync` with array arguments
- **Input validation:** Scheme codes must be numeric; queries sanitized and length-limited
- **Rate limiting:** 120 req/min per IP (API), 15 req/min per IP (AI)
- **CORS:** Configurable origin restriction
- **Google OAuth:** No password storage
- **API keys:** Environment variables only, never in source

---

## 14. Risks & Mitigations

| Risk | Severity | Mitigation |
|------|----------|-----------|
| **mfapi.in downtime** | High | AMFI NAV file as fallback; cache persistence survives restarts; stale-while-revalidate serves expired data |
| **Groww API changes** | Medium | Graceful degradation — fund detail works without Groww data; enrichment is non-blocking |
| **Perceived as investment advice** | High | Hard-coded AI guardrails; persistent disclaimers; no "buy/sell" language anywhere; color coding explained as relative ranking |
| **Metric computation errors** | High | Cross-validate against Value Research/Morningstar; automated tests on metric functions; transparent methodology in Fund DNA explainer |
| **Gemini API outage** | Low | 3-model fallback chain with 2 retries each; graceful error message |
| **Cache memory pressure** | Medium | LRU eviction; configurable max size; stale data cleanup |
| **SEBI regulatory scrutiny** | Medium | No transactions, no advice, no RA registration needed; legal disclaimer on every page |
| **Competitive response** | Low | Moat is analytical depth + Fund DNA + AI. Transaction platforms have misaligned incentives. |

---

## 15. Testing Strategy

### Current Setup

- **Framework:** Vitest 4.1 + Testing Library (React)
- **Config:** `vitest run` (CI), `vitest` (watch mode)
- **DOM:** jsdom

### Test Priorities

| Priority | Area | Approach |
|----------|------|----------|
| **P0** | Metric computation (`computeMetrics`, `computeBenchmarkMetrics`) | Unit tests with known test vectors; cross-validate against published data |
| **P0** | Fund DNA normalization (`computeDNA`) | Unit tests covering edge cases (null values, extreme ranges, <3 valid axes) |
| **P1** | AMFI NAV parser (`parseAMFIText`) | Integration tests with historical file snapshots |
| **P1** | Search ranking (`/api/search`) | Tests for fuzzy matching, Direct Growth prioritization |
| **P2** | API endpoints | Integration tests for all 10 endpoints including error cases |
| **P2** | Component rendering | React Testing Library for key components |
| **P3** | AI system prompt compliance | Manual testing for advisory language leakage |

### Metric Validation Strategy

- Sharpe/Sortino validated against known Nifty 50 historical data
- Alpha/Beta cross-validated against published Value Research values for 3 popular funds
- Rolling returns boundary tests for short-history funds (< 1Y, < 3Y)
- Max drawdown verified against known market events (COVID crash, etc.)

---

## 16. Legal & Compliance

### Regulatory Position

FundLens is an **information platform**, not a financial intermediary:

- **Not** a SEBI-registered Research Analyst (RA)
- **Not** a SEBI-registered Investment Adviser (IA)
- **Not** a Mutual Fund Distributor (MFD)
- **No transactions** — users cannot buy/sell through the platform
- **No personalized advice** — AI agent explains data, never recommends

### Required Disclaimer (displayed in app)

> Mutual Fund investments are subject to market risks. FundLens displays publicly available data from AMFI, NSE, and BSE for informational and comparison purposes only. Nothing on this platform constitutes investment advice, a recommendation to buy or sell any security, or a solicitation of any offer. Past performance is not indicative of future returns. Please read all scheme-related documents carefully before investing. FundLens is not registered as a Research Analyst or Investment Adviser under SEBI regulations.

### Data Privacy (DPDPA 2023)

- **Minimal data collection:** Only Google profile (name, email, picture) stored via OAuth
- **No financial data stored server-side:** Portfolio data stays in client IndexedDB
- **No PAN, Aadhaar, or bank details** ever collected
- **Right to delete:** User can clear all data by clearing browser storage
- **Cookie consent:** Required for any analytics cookies

### AI Compliance

- System prompt hard-blocks advisory language
- Every AI response includes SEBI disclaimer
- No "buy/sell/invest in/recommend" in AI vocabulary
- Temperature 0.7 to reduce hallucination risk
- Max 800 output tokens to prevent rambling

---

*End of PRD v3.0*

*Data sources: AMFI · mfapi.in · Groww · Google Gemini*  
*No transactions · No investment advice · Category-aware analysis*
