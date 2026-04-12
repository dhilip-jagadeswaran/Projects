# FundLens

Category-aware mutual fund analyzer for Indian mutual funds. Every fund, every metric, zero advice.

## What It Does

- **Search** 10,000+ Indian mutual funds by name or AMC
- **Compare** up to 5 funds side-by-side with normalized NAV charts and 25+ metrics
- **Browse** all 36+ SEBI fund categories with category-specific metrics
- **Analyze** returns, risk, risk-adjusted ratios, consistency, and drawdowns
- **Calculate** SIP projections and TER drag impact (Direct vs Regular)
- **Watch** funds with a localStorage-backed watchlist

## Tech Stack

| Layer | Tech |
|-------|------|
| Frontend | React 19, Vite 7, Tailwind CSS 4, Recharts 3, Framer Motion 12 |
| Backend | Express 5 proxy server |
| Data | [mfapi.in](https://www.mfapi.in/) (NAV history) + AMFI NAVAll.txt (daily NAV) |
| Testing | Vitest 4, @testing-library/react |
| Linting | ESLint 9 (flat config), Prettier |

## Quick Start

```bash
# Install dependencies
npm install

# Start the proxy server (port 3002)
npm run proxy

# In another terminal — start dev server (port 5173)
npm run dev
```

Open [http://localhost:5173](http://localhost:5173).

## Scripts

| Script | Description |
|--------|-------------|
| `npm run dev` | Vite dev server with HMR |
| `npm run proxy` | Express proxy server |
| `npm run build` | Production build |
| `npm run preview` | Preview production build |
| `npm test` | Run tests (Vitest) |
| `npm run test:watch` | Run tests in watch mode |
| `npm run lint` | ESLint check |
| `npm start` | Alias for `npm run proxy` |

## Project Structure

```
src/
├── pages/               # Route pages
│   ├── Home.jsx         # Search + category cards
│   ├── FundDetail.jsx   # Individual fund analysis
│   ├── Compare.jsx      # Side-by-side comparison (period selector)
│   ├── Categories.jsx   # SEBI fund categories (clickable sub-categories)
│   ├── CategoryFunds.jsx# Browse funds within a category
│   ├── SIPCalculator.jsx# SIP projection tool
│   └── TERCalculator.jsx# TER drag calculator
├── components/
│   ├── ui/              # Navbar, FundCard, CategoryBadge, Disclaimer
│   ├── charts/          # NAVChart, ReturnsBars
│   └── common/          # ErrorBoundary
├── hooks/               # Shared hooks
│   ├── useSearchSchemes.js  # Debounced search with request coalescing
│   ├── usePageTitle.js      # Per-page document title
│   └── useWatchlist.js      # localStorage-backed watchlist
├── utils/               # Shared utilities
│   ├── dateUtils.js     # Date parsing (dd-MM-yyyy → Date/ISO)
│   └── formatUtils.js   # INR formatting, return colors, axis formatting
├── services/
│   └── mfService.js     # API client
├── data/
│   └── categories.js    # SEBI category definitions + classification
├── test/
│   └── setup.js         # Vitest + @testing-library setup
├── App.jsx              # Router + ErrorBoundary + skip-to-content
├── main.jsx             # Entry point
└── index.css            # Tailwind 4 theme tokens + custom styles

server/
└── proxy.js             # Express 5 proxy with caching, rate limiting, security
```

## Comparison Metrics (25+)

**Returns**: 1M, 3M, 6M, 1Y, 2Y CAGR, 3Y CAGR, 5Y CAGR, Since Inception CAGR

**Risk**: Volatility (1Y/3Y), Max Drawdown, Current Drawdown, Best/Worst Day, Best/Worst Month

**Risk-Adjusted**: Sharpe Ratio, Sortino Ratio, Calmar Ratio

**Consistency**: Positive Months %, Avg Monthly Return, Fund Age, Latest NAV, ATH

## Server Features

The Express proxy (`server/proxy.js`) includes:

- **LRU cache** with O(1) eviction (via Map insertion order)
- **Request coalescing** — duplicate in-flight requests share one fetch
- **Circuit breaker** — backs off on repeated upstream failures
- **Rate limiting** — per-IP request throttling
- **Cache persistence** — survives restarts via disk serialization
- **Security** — input validation, CORS restrictions, shell injection prevention (`execFileSync`)
- **Production** — gzip compression, static file serving, graceful shutdown

## Accessibility

- Skip-to-content link
- ARIA roles on all search dropdowns (`combobox`, `listbox`, `option`)
- Keyboard navigation (Arrow Up/Down, Enter, Escape) on all search dropdowns
- `focus-visible` outline styling
- Semantic `<main>` landmark
- `aria-label` on all interactive controls (sliders, inputs, buttons)

## Data Source

All fund data comes from [mfapi.in](https://www.mfapi.in/) (open API) and AMFI's daily NAV file. No account required. No personal data collected.

## License

MIT
