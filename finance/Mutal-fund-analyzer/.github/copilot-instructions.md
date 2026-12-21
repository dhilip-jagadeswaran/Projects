# Copilot Instructions for FundLens

## Build, test, and lint commands

Run from repository root:

```bash
npm install
npm run dev          # Vite app (default port 5173)
npm run proxy        # Express proxy/API server (port 3002)
npm run build
npm run lint
npm test
```

Single-test workflows (Vitest):

```bash
npm test -- src/hooks/useSearchSchemes.test.js
npm test -- src/hooks/useSearchSchemes.test.js -t "clearSearch"
```

Notes:
- The frontend expects the proxy at `/api`; run `npm run proxy` alongside `npm run dev`.
- `start.sh` is an alternative local runner that starts both servers and uses Vite port `5174`.
- AI provider can be switched: `./start.sh` (Gemini, default) or `./start.sh copilot` (GitHub Copilot SDK).
- The Copilot provider uses `@github/copilot-sdk` via `server/copilotClient.js`. Requires `copilot login` first.

## High-level architecture

- **Two-process app:** React SPA (`src/`, Vite) + Express proxy (`server/proxy.js`). The browser should call only `/api/*`; upstream market-data calls and heavy calculations are handled in the proxy.
- **Data path:** UI components/pages call `src/services/mfService.js` → proxy endpoints (`/api/search`, `/api/scheme/:code`, `/api/compare`, `/api/category-funds`, `/api/nav-all`, `/api/scheme-info/:code`) → mfapi/AMFI/Groww sources.
- **Server-side analytics:** core fund metrics are computed on the server (`computeMetrics`, benchmark metrics like alpha/beta/R², and optional Groww enrichment). Frontend pages consume returned `metrics` instead of recomputing.
- **Resilience layer in proxy:** LRU cache + stale reads, request coalescing, inbound per-IP throttling, outbound rate limiting, circuit breaker, and cache snapshot persistence (`server/.cache-snapshot.json`).
- **Routing/auth shell:** `src/main.jsx` wires `GoogleOAuthProvider` + `AuthProvider`; `src/App.jsx` gates most routes behind `ProtectedRoute`, with `/login` as the public route.
- **AI feature wiring:** `src/services/aiService.js` calls `/api/ai/chat`; proxy enforces model allowlist, per-IP AI rate limit, and a strict system prompt style.

## Key repository conventions

- **Use service modules for HTTP calls:** keep network access in `src/services/*` (especially `mfService.js` and `aiService.js`). Do not scatter raw `fetch('/api/...')` in page/components unless following existing service abstraction.
- **API response envelope:** proxy endpoints typically return `{ success, data, error? }`; `fetchJSON` in `mfService.js` unwraps `data` and throws on failures. Keep new endpoints compatible with this shape.
- **Search behavior is centralized:** use `useSearchSchemes` for typeahead UX (debounce + min chars + stale-request guard) instead of duplicating search logic in pages.
- **Scheme code normalization:** treat `schemeCode` comparisons as string-safe (`String(...)`) because values can arrive as either number or string across sources.
- **Category flow contract:** route params (`:categoryId/:subCategoryId`) must resolve against `src/data/categories.js`; category fund fetching uses sub-category display names.
- **Batch limits matter:** server `/api/compare` enforces max 25 scheme codes/request; client batching (e.g., `CategoryFunds`) is structured around this limit.
- **Local persistence keys are fixed:** auth/session and watchlist use `fundlens_user` and `fundlens_watchlist` in localStorage.
- **Theme tokens over ad-hoc colors:** UI styling relies on Tailwind v4 tokens defined in `src/index.css` (`bg-*`, `text-*`, `metric-*`, category colors); prefer these semantic classes.

