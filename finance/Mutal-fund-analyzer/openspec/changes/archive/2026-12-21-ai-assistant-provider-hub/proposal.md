# Proposal: AI Assistant Toggle, Multi-Provider Hub & Local Copilot CLI Bridge

## Why

FundLens previously showed the AI chat bubble on every page and relied on a single startup-configured provider (`AI_PROVIDER=gemini|copilot`). In addition, `server/proxy.js` had a duplicate `POST /api/ai/chat` route bug that caused Gemini requests to hang without responding, and there was no way for a user viewing a cloud-hosted (Render) deployment to use their own local GitHub Copilot CLI.

## What Changes

- **Global AI Assistant Toggle (ON/OFF):** Add a persisted toggle in `Navbar`, `/assistant`, and the chat panel header. Default to `OFF` so no floating bubble or network requests appear until opted in.
- **Provider Redirect & Setup Hub (`/assistant`):** Automatically redirect users to `/assistant?from=<page>` when toggling `ON` without a connected provider. Support 6 providers (`gemini`, `openai`, `anthropic`, `groq`, `openrouter`, `copilot`) with official API key/portal links, masked browser-local API key entry, model selection, live `Test & Connect`, `Use Server Key`, `Disconnect`, and external web-chat quick-launch links.
- **Multi-Provider Backend:** Extract provider dispatch and connection testing into `server/aiProviders.js`, extract shared prompt/mode/ranking helpers into `server/aiPrompts.js`, and replace the duplicate `POST /api/ai/chat` routes with a single unified endpoint plus `GET /api/ai/providers` and `POST /api/ai/providers/test`.
- **Local Copilot CLI Bridge (`npm run bridge`):** Add `server/copilotBridge.js` bound to `127.0.0.1:3010` with timing-safe `x-bridge-token` auth, restricted CORS (`localhost`, `127.0.0.1`, `https://*.onrender.com`), and Chrome Private Network Access preflight support so Render-hosted UIs can chat directly with the user's local Copilot CLI. Collapse the bridge panel by default when the server already has Copilot CLI authenticated to avoid local setup confusion.

## Out of Scope

- Sharing a personal Copilot CLI subscription publicly across untrusted multi-user traffic.
- Server-side database storage of user API keys.
- Custom user-supplied cloud API base URLs (SSRF prevention).

## Impact

- New files: `server/aiProviders.js`, `server/aiPrompts.js`, `server/copilotBridge.js`, `server/assistant.spec.test.js`, `src/context/AssistantContext.jsx`, `src/context/AssistantContext.test.jsx`, `src/pages/AssistantSetup.jsx`, `src/services/aiService.test.js`.
- Modified files: `server/proxy.js`, `src/services/aiService.js`, `src/components/ai/LazyAIChat.jsx`, `src/components/ai/AIChat.jsx`, `src/components/ui/Navbar.jsx`, `src/App.jsx`, `src/main.jsx`, `package.json`.
