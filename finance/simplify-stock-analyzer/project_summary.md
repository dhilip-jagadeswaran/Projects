# Simplify Stock Analyzer: Project Overview

Simplify Stock Analyzer is a modern, responsive React + Vite web application tailored for analyzing the Indian stock market (NSE & BSE). It translates live market data, chart patterns, and fundamental metrics into easily understandable, plain-English insights for stocks, ETFs, and indices.

## 🌟 Key Features

### 1. Unified Dashboard & Search
*   Provides autocomplete search for NSE stocks, indices, and ETFs.
*   Displays live market status, top gainers, losers, and quick navigation.

### 2. Instrument-Aware Detail Pages
*   **Stocks:** Fuses NSE quote, trade info, Yahoo chart data, and Groww-backed fundamentals/patterns (when enabled) into a holistic view.
*   **ETFs:** Leverages NSE ETF and live iNAV data mixed with Yahoo charting.
*   **Indices:** Showcases NSE index metrics, advancing/declining components, and Yahoo charting.

### 3. Integrated Scoring Engine
The application combines two main models to create a holistic narrative:
*   **Fundamental Score (55%):** Assesses profitability (25%), valuation (20%), safety (20%), growth (20%), and cash flow/capital efficiency (15%).
*   **Technical Score (45%):** Analyzes trend (30%), momentum (25%), volatility (20%), volume (15%), and chart patterns (10%).
*   **Plain-English Narrative:** Uses a quadrant matrix to translate the combined scores into actionable summaries (e.g., "Quality + moment alignment" vs. "Value trap warning").

### 4. Advanced Technicals & Charting
*   A dedicated charting workspace rendering multi-range candles through custom SVG paths (no external complex charting libs).
*   Built-in calculations for SMA, EMA, RSI, MACD, Bollinger Bands, ATR, SuperTrend, Support/Resistance, and Fibonacci.
*   Provides automated detection of candlestick patterns (reversal, continuation, indecision) with localized chart annotations and explanations.

### 5. Admin Capabilities (Groww MCP)
*   **Groww MCP Proxy:** Authenticated users (via `ADMIN_EMAILS` allowlist) receive enhanced, localized queries to a Groww MCP proxy via `stdio` transport.
*   **Admin-Only Features:** Includes a natural-language screener, deep F&O option chain insights, IPO center tracking, and portfolio sync.
*   **Fallback Logic:** When admin credentials or the Groww MCP path fails over, the system automatically falls back on public data and locally cached sample data.

## 🛠️ Technology Stack & Architecture

### Frontend Layer
*   **Frameworks:** React 19, Vite 7, React Router 7.
*   **Styling & UI:** Tailwind CSS v4 (using the newest CSS-first `@theme` configuration), Framer Motion for sophisticated animations (like the SVG radial score gauges and list transitions), and Lucide React icons.
*   **Data Fetching & State:** Uses `sessionStorage` for instantaneous page hydration and local memory to prevent API layout shifts.

### Backend Proxy Layer (`server/proxy.js`)
*   **Express 5 Server:** Runs concurrently on port `3001` bridging client requests.
*   **Groww MCP Bridge:** Spawns an `mcp-remote` child-process to exchange data in JSON-RPC 2.0 format over standard I/O streams directly.
*   **NSE/BSE/Yahoo API Wrapper:** Deals with required cookies, rate limitations, circuit breaking mechanisms, and masks CORS requirements for the browser. Aggregates RSS feeds (Google News).

### Caching Strategy
*   **Tier 1 (Proxy Backend Cache):** In-memory Map applying stale-while-revalidate methodologies and separate TTL lengths per data source (NSE, Trade Info, ETF, iNAV).
*   **Tier 2 (Browser SessionStorage):** Stores API responses tab-specifically.
*   **Tier 3 (Instant Pre-Population):** React components instantly display known cache values on routing before executing fresh remote fetch calls, securing a vastly responsive UX.

## 🚀 Development Workflow
*   Install dependencies using `npm install`.
*   Establish Google OAuth (`VITE_GOOGLE_CLIENT_ID`) in `.env` for access capabilities.
*   Startup via **two terminals** (Proxy background process: `npm run proxy`, Frontend: `npm run dev`) or alternatively `npm run dev:all`.
*   Admin users authorize the Groww MCP server within the proxy terminal to empower feature completeness.

---
**Note:** This application computes and normalizes complex insights primarily on the client-side while protecting API secrets, simulating a seamless analytical UI designed solely for educational/research purposes rather than direct trade execution.
