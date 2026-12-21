# Simplify Stock Analyzer

Simplify is a React + Vite stock analysis app focused on Indian markets. It turns live quotes, chart data, derivatives context, and company metrics into plain-English insights for stocks, ETFs, and indices.

The app mixes public market data with a local Groww MCP proxy. Logged-in users can explore live NSE and Yahoo Finance data immediately, while admin users keep the Groww MCP server enabled for supported modules so account-linked and Groww-backed flows stay faster and richer instead of falling back to slower public-only paths.

## Highlights

- Google sign-in gated dashboard with protected routes.
- Unified search for NSE stocks, ETFs, and indices.
- Instrument-aware detail page for stocks, ETFs, and indices.
- Combined scoring model that merges fundamentals and technicals into one narrative.
- Full technical chart workspace with overlays, RSI, MACD, volume, support/resistance, Fibonacci, and trade setup ideas.
- Dedicated candlestick pattern page with local pattern detection and explanations.
- F&O page with NSE option-chain summary plus Groww-backed OI and curated movers for admins.
- Portfolio page with manual holdings for everyone and Groww portfolio sync for admins.
- Plain-English IPO center and natural-language screener for admin users.
- Admin mode is intended to run with the Groww MCP proxy active and authenticated.

## What Each Module Does

### Home

- Search bar with autocomplete and type filters for stocks, ETFs, and indices.
- Live market status.
- NSE top gainers and losers.
- Quick entry points to Screener, IPO Center, F&O Insights, and Portfolio.

### Stock, ETF, and Index Detail

The detail page changes its data pipeline based on the instrument type:

- Stocks use NSE quote, trade info, corporate actions, Yahoo chart data, and Groww-backed fundamentals and patterns when enabled.
- ETFs use NSE ETF and iNAV data plus Yahoo chart and technical calculations.
- Indices use NSE index metrics and constituents plus Yahoo chart data.

The page surfaces:

- Live price, daily change, OHLC, VWAP, 52-week range, volume, and delivery percentage.
- Fundamental and technical sub-scores.
- A combined score and plain-English summary.
- Market depth, trade statistics, corporate actions, board meetings, and recent news.

### Technical Analysis

- Multi-range candle chart.
- Computed SMA, EMA, RSI, MACD, Bollinger Bands, ATR, SuperTrend, support/resistance, Fibonacci levels, and market structure.
- Trade setup section with stop-loss, targets, and risk/reward context.

### Candlestick Patterns

- Detects common reversal, continuation, and indecision patterns directly from candle data.
- Annotates the chart and explains what each pattern means.

### Screener

- Natural-language stock screening powered by Groww MCP.
- Includes preset themes such as value, quality, growth, income, technical, and sector-based ideas.
- Admin only.

### F&O Insights

- NSE option-chain summary with PCR, support/resistance from OI, and strike-level view.
- Groww-backed OI analytics and curated FnO gainers/losers for admins.

### IPO Center

- Open, upcoming, and recently closed IPOs.
- Plain-English explanation of price band, lot size, subscription, and listing timeline.
- Admin only.

### Portfolio

- Manual holdings mode stored in local storage for all users.
- Live Groww holdings, positions, and margin for admin users.
- Per-holding P&L, current value, and live LTP refresh.

## Route Map

| Route | Purpose |
| --- | --- |
| `/login` | Google OAuth login page |
| `/` | Home dashboard |
| `/stock/:symbol` | Unified detail page for stock, ETF, or index |
| `/stock/:symbol/technical` | Full technical analysis workspace |
| `/stock/:symbol/patterns` | Candlestick pattern analysis page |
| `/screener` | Natural-language screener |
| `/ipo` | IPO center |
| `/fno` | F&O insights |
| `/portfolio` | Portfolio view |

## Data Sources

| Source | Used For | Availability |
| --- | --- | --- |
| NSE India | Search, quotes, ETF info, iNAV, index metrics, constituents, market status, pre-open, gainers/losers, trade info, corporate actions, option chain | All logged-in users |
| Yahoo Finance | Chart candles and computed technical indicators for stocks, ETFs, and indices | All logged-in users |
| Google News RSS | Latest stock news | All logged-in users |
| Groww MCP via local proxy | Fundamentals, patterns, market movers, screener, curated F&O data, IPOs, portfolio, positions, margin, search fallback, and faster admin-side data retrieval | Admin users |
| Local sample data | Fallback fundamentals, patterns, and movers when Groww is unavailable or disabled | Used automatically when needed |

## Admin Gating and Fallback Behavior

- All routes except `/login` require Google sign-in.
- Admin access is controlled by an email allowlist in `src/context/AuthContext.jsx`.
- Admin users should keep the Groww MCP proxy running and authenticated. Admin-only flows are meant to use that server as the preferred path.
- When the signed-in user is not an admin, the Groww service layer is disabled.
- Non-admin users still get live public-market functionality through NSE and Yahoo Finance.
- Groww-dependent modules are hidden or fall back to sample/demo data where the app supports it.
- Some pages can feel slower without the Groww MCP path because they rely on public-source calls and fallback logic.
- Portfolio manual holdings are stored locally under `simplify-portfolio-manual-holdings`.
- User session data is stored locally under `simplify_user`.

## Scoring Model

### Fundamental Health

The fundamental engine scores five weighted buckets:

- Profitability: 25%
- Valuation: 20%
- Safety: 20%
- Growth: 20%
- Cash Flow / capital efficiency proxy: 15%

### Technical Momentum

The technical engine scores five weighted buckets:

- Trend: 30%
- Momentum: 25%
- Volatility: 20%
- Volume: 15%
- Patterns: 10%

### Combined Score

- Final combined score = 55% fundamental score + 45% technical score.
- The insight combiner then generates a plain-English narrative based on strong/weak fundamentals versus bullish/bearish technicals.

## Architecture

### Frontend

- React 19
- Vite 7
- React Router 7
- Tailwind CSS 4
- Framer Motion
- Lucide React

Key frontend areas:

- `src/pages`: product pages and route-level views.
- `src/services/growwService.js`: main frontend data access layer.
- `src/engine`: scoring and narrative logic.
- `src/context/AuthContext.jsx`: login state, admin detection, session restore.

### Backend Proxy

`server/proxy.js` runs an Express server on port `3001` and does three things:

1. Bridges the frontend to Groww MCP tools over stdio.
2. Wraps NSE India endpoints with server-side cookie/session handling.
3. Pulls chart data and news from Yahoo Finance and Google News.

The proxy intentionally does not expose trading actions such as place, modify, or cancel order.

## Getting Started

### Prerequisites

- Node.js 20+ recommended.
- Internet access for NSE, Yahoo Finance, Google News, and Groww MCP.
- A Google OAuth client ID for the frontend login flow.
- A Groww account if you want admin-only features and the faster Groww-backed fetch path.

### Install

```bash
npm install
```

### Configure Google OAuth

Create a `.env` file in the project root:

```bash
VITE_GOOGLE_CLIENT_ID=your_google_oauth_client_id
```

### Configure Admin Access

Update the `ADMIN_EMAILS` list in `src/context/AuthContext.jsx` if you want specific accounts to unlock Groww-backed features.

### Run the App

Start the proxy in one terminal:

```bash
npm run proxy
```

Then start the frontend in another terminal:

```bash
npm run dev
```

Open the app at `http://localhost:5173`.

If you are using an admin account, keep the proxy running before opening the app. Watch the proxy terminal for the authentication URL and complete the Groww login flow there. That is the intended path for admin users and helps avoid slower fallback behavior.

### Optional Convenience Script

There is also a combined development script:

```bash
npm run dev:all
```

If that does not keep both processes running in your shell, use the two-terminal setup above.

## Available Scripts

| Script | What It Does |
| --- | --- |
| `npm run dev` | Starts the Vite frontend |
| `npm run proxy` | Starts the Express + Groww MCP proxy on port 3001 |
| `npm run dev:all` | Attempts to start proxy and frontend together |
| `npm run build` | Builds the production frontend bundle |
| `npm run preview` | Serves the production build locally |
| `npm run lint` | Runs ESLint |

## Project Structure

```text
src/
	components/ui/        Reusable UI blocks such as gauges, metric cards, footers
	context/              Auth provider and admin gating
	data/                 Local sample fallback data
	engine/               Fundamental, technical, and narrative scoring
	pages/                Home, detail, technical, patterns, screener, IPO, F&O, portfolio, login
	services/             Frontend market-data service layer
server/
	proxy.js              Express proxy for Groww MCP, NSE, Yahoo Finance, and news
```

## Notes and Caveats

- This app is designed for analysis and research, not trade execution.
- Some admin-only features depend on successful Groww MCP authentication and availability.
- For admin users, the recommended setup is to leave the Groww MCP server running and authenticated instead of relying on fallback behavior.
- Public data providers can throttle, change response shapes, or temporarily fail, so the app includes fallbacks where possible.
- For non-admin users, some fundamentals and pattern-based summaries may use sample data when Groww-backed data is unavailable by design.
- This project focuses on plain-English interpretation of market data and does not constitute investment advice.
