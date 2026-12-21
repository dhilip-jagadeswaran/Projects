# Copilot Instructions for FundLens

See [AGENTS.md](../AGENTS.md) for the complete cross-agent handoff guide, architecture map, OpenSpec workflow, and current project state.

## Build, test, and lint commands

Run from `finance/Mutal-fund-analyzer/`:

```bash
npm install
npm run dev          # Vite app (default port 5173; start.sh uses 5174)
npm run proxy        # Express proxy/API server (port 3002)
npm run bridge       # Local Copilot CLI Bridge (127.0.0.1:3010 for Render/cloud UIs)
npm run test:spec    # Backend, bridge security & live proxy spec tests (node:test)
npm test             # Vitest frontend tests
npm run lint
npm run build
openspec validate --all --strict
```

Single-test workflows (Vitest):

```bash
npx vitest run src/hooks/useSearchSchemes.test.js
npx vitest run src/utils/portfolioBuilderEngine.test.js
npx vitest run src/services/aiService.test.js src/context/AssistantContext.test.jsx
```

## Key Architecture & Conventions

- **Two-process app (+ optional bridge):** React SPA (`src/`, Vite) + Express proxy (`server/proxy.js`, port `3002`) + optional `server/copilotBridge.js` (`127.0.0.1:3010`) so Render/cloud deployments can chat directly with a user's local GitHub Copilot CLI via `x-bridge-token` + Chrome Private Network Access preflight headers.
- **OpenSpec specs:** Canonical specs live in `openspec/specs/{ai-assistant,portfolio-builder,ui-ux}/spec.md`. Config and constraints live in `openspec/config.yaml`.
- **Multi-provider AI:** Global ON/OFF toggle (`AssistantContext.jsx`, default OFF) with redirect to `/assistant` when disconnected. Supports `gemini`, `openai`, `anthropic`, `groq`, `openrouter`, and `copilot` via `server/aiProviders.js` + shared prompts/ranking rules in `server/aiPrompts.js`. Never expose raw server keys or allow arbitrary base URLs.
- **Portfolio Builder Pro:** `src/pages/BuildPortfolio.jsx` (tabbed category grid + full-width Top 5 panel + sticky plan sidebar), `src/components/portfolio/PortfolioAnalyticsPanel.jsx` (weighted scorecard, custom weights, step-up SIP + CPI + LTCG tax harvesting, crash stress test), and pure engine `src/utils/portfolioBuilderEngine.js`.
- **Theme & CSS layering:** Always use dark design tokens in `src/index.css` (`bg-bg-primary`, `bg-bg-card`, `bg-bg-surface`, `border-border`, `accent-amber`, `accent-teal`). Keep component rules inside `@layer components` and `:focus-visible` inside `@layer base` scoped away from text inputs.
- **Use service modules for HTTP calls:** keep network access in `src/services/*` (`mfService.js`, `aiService.js`), typeahead search in `useSearchSchemes`, and string-safe `schemeCode` comparisons (`String(...)`).
- **Fixed `localStorage` keys:** `fundlens_user`, `fundlens_watchlist`, `fundlens_assistant_settings`, `fundlens_planned_portfolio`.
- **Batch limits:** `/api/compare` enforces max 25 scheme codes/request.
- **Known pre-existing failure:** `src/data/categories.test.js` expects 6 top-level categories while `CATEGORIES` has 7.
