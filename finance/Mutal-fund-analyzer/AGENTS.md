# AGENTS.md — FundLens Mutual Fund Analyzer

Start here before making changes. This file is the single entry point for any coding agent (Claude Code, Codex, Copilot, Gemini CLI, Cursor, Antigravity) continuing work in `finance/Mutal-fund-analyzer`.

## Quick Commands

Run from `finance/Mutal-fund-analyzer/`:

```bash
npm install
npm run proxy        # Express proxy/API server on http://localhost:3002
npm run dev          # Vite dev server (use -- --port 5174 to match start.sh)
npm run bridge       # Local Copilot CLI Bridge on http://127.0.0.1:3010 (for Render/cloud UIs)
npm run test:spec    # Backend, bridge security & live proxy spec tests (node:test)
npm test             # Vitest frontend tests (note: 1 pre-existing failure in src/data/categories.test.js)
npm run lint         # ESLint
npm run build        # Production Vite build
openspec validate --all --strict   # Validate all canonical OpenSpec specs
```

Run a single Vitest suite:

```bash
npx vitest run src/utils/portfolioBuilderEngine.test.js
npx vitest run src/services/aiService.test.js src/context/AssistantContext.test.jsx
```

Run live proxy spec checks (with `npm run proxy` running):

```powershell
$env:REQUIRE_LIVE_PROXY='1'; npm run test:spec
```

## Source of Truth (OpenSpec)

Specs are managed with `@fission-ai/openspec` (`schema: spec-driven`):

- [openspec/config.yaml](openspec/config.yaml) — project stack, security, and test constraints
- [openspec/specs/ai-assistant/spec.md](openspec/specs/ai-assistant/spec.md) — global ON/OFF toggle, `/assistant` redirect hub, 6-provider backend, Local Copilot CLI Bridge
- [openspec/specs/portfolio-builder/spec.md](openspec/specs/portfolio-builder/spec.md) — tabbed category explorer, 7-metric ranking, custom weights, step-up SIP + CPI + LTCG tax harvesting, crash stress test
- [openspec/specs/ui-ux/spec.md](openspec/specs/ui-ux/spec.md) — non-overlapping navbar, `Ctrl+K` global search modal, layered CSS/focus rules, AI route aliases, `NAVChart` CAGR rules
- Archived changes: `openspec/changes/archive/`

**Workflow for new features:**
1. Create a change: `openspec new change <name>`
2. Author `proposal.md`, `design.md`, `specs/<cap>/spec.md`, and `tasks.md`
3. Implement and verify with `npm run test:spec`, Vitest, `eslint`, and `npm run build`
4. Validate strictly (`openspec validate <name> --strict`), archive (`openspec archive <name> -y`), update `## Purpose` if a new capability was created, and run `openspec validate --all --strict`

## Architecture Map

| Area | Key Files |
|------|-----------|
| **App & Routing** | `src/main.jsx` (`GoogleOAuthProvider`, `AuthProvider`, `AssistantProvider`), `src/App.jsx` (`ProtectedRoute`, all routes incl. `/assistant`, `/build-portfolio`, `/tools/sip`, `/tools/ter`) |
| **Navbar & Global Search** | `src/components/ui/Navbar.jsx` (text-only desktop links, responsive `Ctrl+K` search modal, AI On/Off toggle, mobile active nested routes) |
| **AI Assistant (Frontend)** | `src/context/AssistantContext.jsx`, `src/pages/AssistantSetup.jsx`, `src/components/ai/LazyAIChat.jsx`, `src/components/ai/AIChat.jsx`, `src/services/aiService.js`, `src/services/pageAI.js`, `src/hooks/useAIActions.js` |
| **AI Assistant (Backend)** | `server/proxy.js` (`/api/ai/providers`, `/api/ai/providers/test`, `/api/ai/models`, unified `/api/ai/chat`), `server/aiProviders.js` (6 providers), `server/aiPrompts.js` (shared prompt/mode/ranking helpers), `server/copilotClient.js`, `server/copilotBridge.js` |
| **Portfolio Builder Pro** | `src/pages/BuildPortfolio.jsx` (6 one-click Strategy Blueprints, tabbed category grid, full-width Top 5 panel, sticky plan sidebar, slim `localStorage` + lazy NAV hydration), `src/data/strategyBlueprints.js`, `src/components/portfolio/PortfolioAnalyticsPanel.jsx` (5 tabs: Scorecard & Weights, Real Backtest, Step-Up/Inflation/Tax, Crash Stress Test, Glide Path & Rebalance), `src/utils/portfolioBuilderEngine.js`, `src/services/portfolioWizardContext.js` |
| **Charts & Metrics** | `src/components/charts/NAVChart.jsx` (absolute return + CAGR for `>= 360` days in header, drag badge, and hover tooltip) |
| **Spec & Unit Tests** | `server/assistant.spec.test.js`, `src/services/aiService.test.js`, `src/context/AssistantContext.test.jsx`, `src/utils/portfolioBuilderEngine.test.js` |

## Non-Negotiable Conventions & Security Guardrails

1. **Secrets & Keys:** Never return raw server API keys from `/api/ai/providers` (boolean `serverConfigured` only). User API keys are passed via `x-ai-api-key` and redacted from errors. Never log tokens or keys.
2. **Local Copilot CLI Bridge:** `server/copilotBridge.js` MUST bind strictly to `127.0.0.1`, require `x-bridge-token` (`crypto.timingSafeEqual`), restrict CORS (`localhost`, `127.0.0.1`, `https://*.onrender.com`, `COPILOT_BRIDGE_ORIGINS`), and respond to Chrome Private Network Access preflights (`Access-Control-Allow-Private-Network: true`).
3. **No Arbitrary Cloud Base URLs:** `server/aiProviders.js` calls only allowlisted official HTTPS provider endpoints. `normalizeBridgeUrl` in `src/services/aiService.js` allows only `http:` / `https:` and never forwards `x-bridge-token` to `/api/ai/chat`.
4. **Tailwind v4 CSS Layering:** Always keep custom component classes (`.search-input`, `.glass-card`, `.fund-card`, `.compare-table`, etc.) inside `@layer components` in `src/index.css`, and keep `:focus-visible` inside `@layer base` scoped away from text inputs so styled inputs don't get stray outer amber rectangles.
5. **Non-Advice Guardrail:** Every AI prompt and portfolio analytics view must clearly state outputs are educational/data analysis, not SEBI investment advice.
6. **AI Route Paths:** Valid routes in `server/aiPrompts.js` must match `src/App.jsx` (`/build-portfolio`, `/tools/sip`, `/tools/ter`, `/assistant`). `src/hooks/useAIActions.js` keeps aliases for `/build`, `/sip-calculator`, and `/ter-calculator`.
7. **Theme Tokens:** Always use dark design tokens from `src/index.css` (`bg-bg-primary`, `bg-bg-card`, `bg-bg-surface`, `border-border`, `accent-amber`, `accent-teal`) — do not use light-mode `bg-white dark:bg-gray-900` classes.
8. **Data Integrity:** Use real scheme metrics from `/api/compare` (never fabricate scores). When a metric is missing on a fund, re-normalize weights across funds that have data and format `0%` returns as `+0.0%` (not `N/A`).
9. **Fixed `localStorage` Keys:** `fundlens_user`, `fundlens_watchlist`, `fundlens_assistant_settings`, `fundlens_planned_portfolio` (supports legacy plain-array or `{ funds, weights, monthlySIP, stepUpPct, horizonYears, inflationPct, adjustInflation }`).

## Current State & Known Items

- **All 3 OpenSpecs pass strict validation:** `ai-assistant`, `portfolio-builder`, `ui-ux`.
- **Known pre-existing unrelated failure:** `src/data/categories.test.js` expects 6 top-level categories while `CATEGORIES` currently has 7.
- **Suggested next feature to spec:** **Client-side CAMS/KFintech CAS PDF import** in `/portfolio` (zero-upload browser parsing so users can import real holdings and run the same overlap, drawdown, glide path, and fresh-SIP rebalancing diagnostics).
- **Git status note:** Recent changes may be uncommitted in the working tree — check `git status` before starting a new change.
