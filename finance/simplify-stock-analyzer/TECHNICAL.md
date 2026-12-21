# Technical Architecture — Simplify Stock Analyzer

This document covers the internal design, data flow, and implementation patterns behind Simplify. It is intended for contributors and anyone curious about how the system is put together.

---

## Table of Contents

1. [Tech Stack](#tech-stack)
2. [Project Layout](#project-layout)
3. [Frontend Architecture](#frontend-architecture)
4. [Backend Proxy](#backend-proxy)
5. [Data Flow](#data-flow)
6. [Caching Architecture](#caching-architecture)
7. [Scoring Engine](#scoring-engine)
8. [Authentication & Authorization](#authentication--authorization)
9. [Styling & Design System](#styling--design-system)
10. [Charting & Visualization](#charting--visualization)
11. [Developer Tooling](#developer-tooling)
12. [Startup & Dev Workflow](#startup--dev-workflow)

---

## Tech Stack

| Layer | Technology | Version |
| :--- | :--- | :--- |
| UI Framework | React | 19 |
| Build Tool | Vite | 7 |
| Routing | React Router | 7 |
| CSS | Tailwind CSS (v4, CSS-first config) | 4 |
| Animation | Framer Motion | 12 |
| Icons | Lucide React | 0.575 |
| Charts | Recharts + Custom SVG | 3.7 |
| Auth | Google OAuth 2.0 via `@react-oauth/google` | — |
| JWT | `jwt-decode` | 4 |
| Server | Express | 5 |
| Groww MCP | `@anthropic-ai/sdk` + `mcp-remote` (stdio transport) | — |
| Linting | ESLint (Flat Config) | 9 |

All dependencies are listed in `package.json`. The project uses ES modules (`"type": "module"`).

---

## Project Layout

```
├── index.html                  Vite HTML shell (loads Inter font, #root mount)
├── vite.config.js              Vite + React + Tailwind plugin, /api proxy to :3001
├── eslint.config.js            Flat ESLint config (react-hooks, react-refresh)
├── start.bat                   Windows convenience script (proxy → wait → vite → browser)
│
├── server/
│   └── proxy.js                Express backend — Groww MCP bridge, NSE/BSE/Yahoo proxy
│
├── src/
│   ├── main.jsx                Entry — GoogleOAuthProvider → AuthProvider → App
│   ├── App.jsx                 Router — lazy-loaded routes, ProtectedRoute wrapper
│   ├── index.css               Tailwind v4 @theme tokens, glassmorphism utilities
│   │
│   ├── context/
│   │   └── AuthContext.jsx     Google login, admin detection, session persistence
│   │
│   ├── services/
│   │   └── growwService.js     Frontend data layer — all API calls + sessionStorage cache
│   │
│   ├── engine/
│   │   ├── fundamentalScorer.js    Weighted fundamental scoring (5 buckets → 0–100)
│   │   ├── technicalScorer.js      Weighted technical scoring (4 buckets → 0–100)
│   │   ├── insightCombiner.js      Merges scores into quadrant-based narrative
│   │   └── termsDictionary.js      Plain-English definitions for financial jargon
│   │
│   ├── data/
│   │   └── sampleData.js      Fallback fundamentals, technicals, and patterns
│   │
│   ├── components/ui/
│   │   ├── ScoreGauge.jsx      SVG 0–100 radial gauge with motion animation
│   │   ├── SubScoreBar.jsx     Horizontal progress bar for score breakdowns
│   │   ├── MetricCard.jsx      Financial ratio card with threshold-based ratings
│   │   ├── LearnTooltip.jsx    Hover tooltip powered by termsDictionary
│   │   └── PageFooter.jsx      Disclaimer footer
│   │
│   └── pages/
│       ├── Login.jsx           Google sign-in with animated feature showcase
│       ├── Home.jsx            Search, market status, gainers/losers, navigation
│       ├── StockDetail.jsx     Unified detail page (Stock / ETF / Index pipelines)
│       ├── TechnicalAnalysis.jsx   Multi-panel candle chart + indicators
│       ├── CandlestickPatterns.jsx Pattern detection and annotation
│       ├── Screener.jsx        Natural-language screening (admin only)
│       ├── IPOCenter.jsx       IPO listings and analysis (admin only)
│       ├── FnOInsights.jsx     Option chain, PCR, OI analytics
│       └── Portfolio.jsx       Manual holdings + Groww sync for admins
```

---

## Frontend Architecture

### Entry & Routing

The app bootstraps in `main.jsx` with three nested providers:

```
StrictMode → GoogleOAuthProvider → AuthProvider → App
```

`App.jsx` uses **React.lazy** for every page route, wrapped in a `Suspense` boundary that shows a pulsing loader. A `ProtectedRoute` HOC checks `useAuth()` and redirects unauthenticated users to `/login`.

All `/api` calls are proxied through Vite's dev server to `http://localhost:3001` via `vite.config.js`, avoiding CORS issues in development.

### Page Architecture

Each page is a self-contained module that:

1. Fetches its own data using functions from `growwService.js`.
2. Manages local state with `useState` and `useEffect`.
3. Renders loading skeletons while data is in flight.
4. Falls back to cached or sample data when APIs fail.

The heaviest page is `StockDetail.jsx`, which branches into three data pipelines based on instrument type (Stock, ETF, or Index) and orchestrates 5–10 parallel API calls depending on the instrument.

### Component Library

Reusable UI components live in `src/components/ui/`:

| Component | What It Does |
| :--- | :--- |
| `ScoreGauge` | SVG radial arc that animates from 0 to the target score. Color-coded: green (>80), yellow (40–80), red (<35). |
| `SubScoreBar` | Horizontal progress bar with label, percentage, and explanatory bullet points for each scoring dimension. |
| `MetricCard` | Displays a single financial metric (e.g., P/E, ROE) with a threshold-based rating system (Strongly Attractive → High Risk). |
| `LearnTooltip` | Hover-activated tooltip that pulls plain-English definitions, "why it matters" context, and category tags from `termsDictionary.js`. |
| `PageFooter` | Standard disclaimer about educational content. |

---

## Backend Proxy

`server/proxy.js` is an Express 5 server running on port 3001. It serves three purposes:

### 1. Groww MCP Bridge

The proxy spawns an external `mcp-remote` process using Node's `child_process.spawn` and communicates over **JSON-RPC 2.0 via stdio transport**. Frontend tool calls are serialized into JSON-RPC requests, piped to the MCP process, and responses are streamed back.

This bridge is only active for admin users and powers fundamentals, patterns, screener, IPOs, and portfolio sync.

### 2. NSE/BSE API Proxy

Direct calls to NSE India and BSE India APIs require specific headers and cookie/session management that browsers can't handle. The proxy:

- Sets appropriate `User-Agent` and `Accept` headers to mimic browser requests.
- Manages NSE session cookies server-side.
- Handles rate limiting and retries.
- Normalizes response shapes for the frontend.

### 3. Yahoo Finance & News Aggregation

- Pulls OHLCV candle data from Yahoo Finance for technical indicator computation.
- Fetches Google News RSS for stock-specific headlines.

### API Endpoints

| Endpoint | Source | Purpose |
| :--- | :--- | :--- |
| `/api/nse/quote/:symbol` | NSE India | Live quote, OHLC, volume, delivery % |
| `/api/nse/trade-info/:symbol` | NSE India | Market depth, trade statistics |
| `/api/nse/corporate-info/:symbol` | NSE India | Corporate actions, board meetings |
| `/api/nse/etf/:symbol` | NSE India | ETF-specific data, NAV, tracking |
| `/api/nse/index-info/:symbol` | NSE India | Index value, advances/declines |
| `/api/nse/index-constituents/:symbol` | NSE India | Index component stocks |
| `/api/nse/option-chain/:symbol` | NSE India | Full option chain for F&O |
| `/api/nse/market-status` | NSE India | Market open/closed status |
| `/api/nse/gainers-losers` | NSE India | Top movers for an index |
| `/api/nse/search/autocomplete` | NSE India | Symbol search |
| `/api/bse/index/:indexId` | BSE India | BSE index data (SENSEX, etc.) |
| `/api/inav/:symbol` | NSE India | Intraday NAV for ETFs |
| `/api/candles` | Yahoo Finance | OHLCV time series |
| `/api/etf-technicals` | Yahoo Finance | Chart data for ETF technical analysis |
| `/api/ltp` | Groww / Yahoo | Last traded price |
| `/api/news/:symbol` | Google News RSS | Latest headlines |
| `/api/groww/*` | Groww MCP | Admin-only tool calls |

---

## Data Flow

### Stock Detail — Three Pipelines

```
URL: /stock/:symbol
        │
        ▼
  resolveInstrument(symbol)
        │
        ├─── type: "STOCK"
        │       ├── getNseQuote(symbol)
        │       ├── getNseTradeInfo(symbol)
        │       ├── getNseCorporateInfo(symbol)
        │       ├── getYahooTechnicals(symbol, "NSE")
        │       ├── getFundamentals(symbol)        ← Groww MCP or sample fallback
        │       └── getPatterns(symbol)             ← Groww MCP or sample fallback
        │
        ├─── type: "ETF"
        │       ├── getNseEtfInfo(symbol)
        │       ├── getNseInav(symbol)
        │       ├── getYahooTechnicals(symbol, "NSE")
        │       └── getNseQuote(symbol)
        │
        └─── type: "INDEX"
                ├── getNseIndexInfo(symbol)
                ├── getNseIndexConstituents(symbol)
                └── getYahooTechnicals(symbol, "NSE")

        │
        ▼
  Score Computation (for stocks with fundamentals)
        │
        ├── fundamentalScorer(fundamentals) → { score, subScores, grade, explanations }
        ├── technicalScorer(indicators)     → { score, subScores, details }
        └── insightCombiner(fScore, tScore) → { combined, narrative, quadrant }
```

### Search Flow

```
User types query → debounce(200ms) → searchStocks(query, type)
        │
        ├── fetchGrowwSearch(query, type)    ← if admin + Groww enabled
        ├── fetchNseSearch(query)            ← public fallback
        │
        └── Client-side type filter          ← filters by Stock/ETF/Index
                                                when a filter tab is active
```

### Pre-Population Pattern

When a user navigates to a stock detail page, the app:

1. **Immediately** reads `sessionStorage` via `peekCache()` and populates state with any previously cached data — this gives instant rendering.
2. **Then** fires all API calls in parallel.
3. **On success**, updates state with fresh data and writes back to `sessionStorage`.
4. **On failure**, keeps the pre-populated cache data visible instead of showing blank sections.

---

## Caching Architecture

The app uses a **three-tier caching strategy** to maximize responsiveness and resilience:

### Tier 1 — Backend In-Memory Cache (proxy.js)

```
┌─────────────────────────────────────────────────┐
│  In-Memory Map: _cache                           │
│                                                   │
│  cacheSet(key, data, ttlMs)                       │
│    → stores { data, exp: now + ttl, ttl }        │
│                                                   │
│  cacheGet(key)                                    │
│    → returns data if within 5× TTL (stale OK)    │
│                                                   │
│  cacheGetStale(key)                               │
│    → returns data regardless of expiry            │
│    → used as fallback when upstream API fails     │
│                                                   │
│  Auto-prune: evicts oldest entries at 500 items   │
└─────────────────────────────────────────────────┘
```

**TTLs by endpoint:**

| Data | TTL | Stale Window |
| :--- | :--- | :--- |
| NSE Quote | 60s | 5 min |
| Trade Info | 120s | 10 min |
| Corporate Info | 600s | 50 min |
| ETF Info | 300s | 25 min |
| Index Info | 300s | 25 min |
| Index Constituents | 300s | 25 min |
| ETF Technicals | 300s | 25 min |
| iNAV | 30s | 2.5 min |
| BSE Index | 60s | 5 min |

### Tier 2 — Frontend SessionStorage Cache (growwService.js)

```
┌─────────────────────────────────────────────────┐
│  sessionStorage with "ssa:" prefix               │
│                                                   │
│  _sSet(key, data, ttlSeconds)                     │
│    → JSON.stringify({ d: data, x: expiry })      │
│                                                   │
│  _sGet(key)                                       │
│    → returns parsed data if not expired           │
│                                                   │
│  peekCache(key)                                   │
│    → returns data even if expired (for pre-pop)  │
│                                                   │
│  Scoped to browser tab — auto-clears on close    │
└─────────────────────────────────────────────────┘
```

**TTLs by function:**

| Function | Cache Key | TTL |
| :--- | :--- | :--- |
| `resolveInstrument` | `resolve:<symbol>` | 10 min |
| `getYahooTechnicals` | `yahoo:<symbol>:<exchange>` | 5 min |
| `getFundamentals` | `fund:<symbol>` | 5 min |
| `getNseEtfInfo` | `etf:<symbol>` | 5 min |
| `getNseInav` | `inav:<symbol>` | 1 min |
| `getNseQuote` | `quote:<symbol>` | 2 min |
| `getNseIndexInfo` | `idxInfo:<symbol>` | 5 min |
| `getNseIndexConstituents` | `idxConst:<symbol>` | 5 min |
| `getNseTradeInfo` | `trade:<symbol>` | 5 min |
| `getNseCorporateInfo` | `corp:<symbol>` | 10 min |

### Tier 3 — Pre-Population from Cache (StockDetail.jsx)

On page mount, before any API call fires, the component reads `peekCache()` for known keys and hydrates state immediately. This means:

- Revisiting a symbol shows data **instantly** from the previous visit.
- If APIs fail, the UI still displays the last known good data.
- Fresh data overwrites cache data once APIs respond.

### Failure Cascade

```
API Call → Success? → Update state + cache
              │
              No
              ▼
     Backend stale cache available? → Return stale data
              │
              No
              ▼
     Frontend sessionStorage cache? → Return cached data
              │
              No
              ▼
     Sample/fallback data available? → Return sample data
              │
              No
              ▼
     Render section as empty/hidden
```

---

## Scoring Engine

### Fundamental Scorer (`src/engine/fundamentalScorer.js`)

Computes a 0–100 score from five weighted buckets:

| Bucket | Weight | Metrics |
| :--- | :--- | :--- |
| Profitability | 25% | ROE, Net Margin, Operating Margin |
| Valuation | 20% | P/E vs Industry P/E, P/B, PEG Ratio |
| Safety | 20% | Debt-to-Equity, Current Ratio |
| Growth | 20% | EPS Growth |
| Cash Flow | 15% | ROIC, margin-based proxies |

Each metric is scored independently using heuristic thresholds (e.g., ROE > 20% scores high, D/E > 2 scores low). Bucket sub-scores are weighted-averaged into the final score.

**Output:** `{ score, grade, subScores[], explanations[] }`

Grades: Excellent (≥80), Good (≥60), Average (≥40), Below Average (≥20), Poor (<20).

### Technical Scorer (`src/engine/technicalScorer.js`)

Computes a 0–100 score from four weighted buckets:

| Bucket | Weight | Signals |
| :--- | :--- | :--- |
| Trend | 30% | Price vs SMA20/EMA20, SuperTrend direction |
| Momentum | 25% | RSI (overbought/oversold zones), MACD crossovers |
| Volatility | 20% | Bollinger Band width, price position within bands |
| Volume | 15% | Current volume vs 20-day average ratio |

**Output:** `{ score, subScores[], details[] }`

### Insight Combiner (`src/engine/insightCombiner.js`)

Merges both scores using a **quadrant matrix**:

$$\text{Combined Score} = 0.55 \times F_{\text{score}} + 0.45 \times T_{\text{score}}$$

| Quadrant | Fundamental | Technical | Interpretation |
| :--- | :--- | :--- | :--- |
| Q1 | High (≥60) | High (≥60) | Quality + momentum alignment — strong conviction |
| Q2 | High (≥60) | Low (<60) | Value trap warning or potential recovery |
| Q3 | Low (<60) | High (≥60) | Speculative hype — caution for momentum chasers |
| Q4 | Low (<60) | Low (<60) | High risk — weak on both fronts |

The combiner generates a plain-English narrative paragraph tailored to the quadrant, citing specific strengths and weaknesses.

---

## Authentication & Authorization

### Login Flow

```
User clicks "Sign in with Google"
        │
        ▼
  GoogleLogin component → Google OAuth popup
        │
        ▼
  Receives JWT credential response
        │
        ▼
  AuthContext.login() → jwt_decode → extract email, name, picture
        │
        ▼
  Store in localStorage("simplify_user") with expiry
        │
        ▼
  Check email against ADMIN_EMAILS array
        │
        ├── Admin? → setGrowwEnabled(true) → unlock MCP tools
        └── Regular? → setGrowwEnabled(false) → public data only
```

### Session Persistence

- User profile and token are stored in `localStorage` under `simplify_user`.
- On app mount, `AuthContext` checks for a stored session and validates token expiry.
- Expired sessions are cleared automatically.

### Admin Gating

- `ADMIN_EMAILS` is a hardcoded allowlist in `AuthContext.jsx`.
- Admin status controls `isGrowwEnabled` in `growwService.js`.
- Admin-only pages (Screener, IPO Center) are hidden from the nav for non-admins.
- The Groww MCP bridge in the proxy only processes requests when the caller has admin context.

---

## Styling & Design System

### Tailwind CSS v4 — CSS-First Configuration

The project uses Tailwind v4's new `@theme` directive in `src/index.css` instead of `tailwind.config.js`. Custom design tokens are defined as CSS custom properties:

```css
@theme {
  --color-bg-primary: #0a0a14;
  --color-bg-card: #12121e;
  --color-accent-green: #00ff87;
  --color-accent-red: #ff4757;
  --color-accent-purple: #a855f7;
  --color-accent-cyan: #06b6d4;
  /* ... */
}
```

### Design Language

- **Dark theme** with deep navy/purple backgrounds.
- **Glassmorphism** cards using `backdrop-blur`, semi-transparent backgrounds, and subtle borders.
- **Gradient text** for branding elements (`bg-gradient-to-r from-accent-green via-accent-cyan to-accent-purple`).
- **Framer Motion** for page transitions, staggered list animations, and gauge entries.
- **Custom keyframes** for shimmer loading effects and glow animations.

### Typography

- Primary font: **Inter** (loaded from Google Fonts, weights 300–800).
- Responsive sizing using Tailwind's utility classes.

---

## Charting & Visualization

### Technical Analysis Page

The technical analysis workspace uses a **multi-panel layout**:

```
┌─────────────────────────────────┐
│   Candle Chart + Overlays       │  ← SMA, EMA, Bollinger, SuperTrend
│   (Custom SVG rendering)        │
├─────────────────────────────────┤
│   RSI Panel                     │  ← With overbought/oversold zones
├─────────────────────────────────┤
│   MACD Panel                    │  ← Signal line + histogram
├─────────────────────────────────┤
│   Volume Panel                  │  ← Color-coded by up/down days
└─────────────────────────────────┘
```

Indicators are computed locally from raw OHLCV data using utility functions (`computeEma`, `computeSma`, etc.) — no server-side computation required.

Additional overlays: Support/Resistance levels, Fibonacci retracement, and market structure annotations.

### Score Visualization

- `ScoreGauge`: SVG-based radial arc gauge with animated fill.
- `SubScoreBar`: Horizontal progress bars with color transitions.
- Both use Framer Motion for entry animations.

### Recharts Integration

Used selectively for simpler charts (line charts, bar charts) where custom SVG rendering isn't needed, such as the ETF price-vs-PE toggle chart.

---

## Developer Tooling

### ESLint

Flat config (`eslint.config.js`) with:

- `@eslint/js` recommended rules.
- `eslint-plugin-react-hooks` for hook dependency linting.
- `eslint-plugin-react-refresh` to warn on non-exportable components.
- Custom rule: `no-unused-vars` ignores variables starting with uppercase or `_` (allows unused component imports and intentional placeholders).

### Vite Configuration

```js
// vite.config.js
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      '/api': { target: 'http://localhost:3001', changeOrigin: true }
    }
  }
})
```

The `/api` proxy eliminates CORS issues during development by forwarding all API requests to the Express backend.

---

## Startup & Dev Workflow

### Two-Terminal Setup (Recommended)

```bash
# Terminal 1 — Backend proxy
npm run proxy          # Starts Express on :3001

# Terminal 2 — Frontend dev server
npm run dev            # Starts Vite on :5173
```

### Windows Convenience Script

`start.bat` automates both:

1. Opens a new terminal window for the proxy server.
2. Waits 3 seconds for the proxy to initialize.
3. Opens another terminal for the Vite dev server.
4. Waits 5 seconds and launches the browser to `http://localhost:5173`.

### Build

```bash
npm run build          # Production bundle via Vite
npm run preview        # Serve production build locally
```

### Environment Variables

| Variable | Where | Purpose |
| :--- | :--- | :--- |
| `VITE_GOOGLE_CLIENT_ID` | `.env` | Google OAuth client ID for frontend login |

---

## Key Design Decisions

1. **No external charting library for candles.** Technical analysis uses custom SVG paths for maximum control over candle rendering, overlays, and interaction. Recharts is only used for simpler secondary charts.

2. **SessionStorage over localStorage for API cache.** Cache scoped to a browser tab ensures stale data doesn't persist across sessions. Each new tab starts fresh, while the same tab benefits from instant data for revisited symbols.

3. **Stale-while-revalidate on the backend.** Indian market APIs (NSE, BSE) are frequently rate-limited or temporarily unavailable. Serving stale data instead of errors keeps the UI functional during upstream outages.

4. **Lazy-loaded routes.** Every page is `React.lazy()` loaded, keeping the initial bundle small. The home page loads fast; heavy pages like Technical Analysis only load when navigated to.

5. **Groww MCP over stdio, not HTTP.** The MCP integration uses JSON-RPC over stdin/stdout rather than an HTTP bridge. This avoids opening additional ports and leverages the MCP protocol's native transport.

6. **Scoring engine runs client-side.** Fundamental and technical scores are computed in the browser from raw data. This keeps the backend stateless and allows instant recalculation when indicator parameters change.

7. **Sample data as a first-class fallback.** `sampleData.js` contains realistic mock data for major stocks. When Groww MCP is unavailable (non-admin users), the app degrades gracefully rather than showing empty states.
