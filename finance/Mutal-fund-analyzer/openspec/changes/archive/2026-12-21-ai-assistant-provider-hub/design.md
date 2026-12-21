# Design: AI Assistant Toggle, Multi-Provider Hub & Local Copilot CLI Bridge

## Architecture

```
Browser (localhost:5174 OR https://<app>.onrender.com)
  ├── AssistantContext (localStorage: fundlens_assistant_settings)
  │     ├── enabled (default: false)
  │     ├── activeProviderId, selectedModels, apiKeys, connections
  │     └── bridge { url, token, models }
  ├── Navbar toggle ──(ON & !isConnected)──▶ /assistant?from=<path>
  ├── LazyAIChat ──(!enabled)──▶ null
  └── AIChat / aiService.sendAIMessage()
        ├── Cloud / Server CLI ──▶ /api/ai/chat (header: x-ai-api-key)
        │                           └── server/aiProviders.js ──▶ official HTTPS endpoints / copilotClient.js
        └── Copilot Bridge Mode ──▶ http://127.0.0.1:3010/api/copilot/chat (header: x-bridge-token)
                                      └── server/copilotBridge.js ──▶ copilotClient.js (local CLI)
```

## Key Decisions

1. **Shared prompt module (`server/aiPrompts.js`):** Keeps `SYSTEM_PROMPT`, response mode instructions (`analyze`, `explain`, `write`, `act`), `rankingSnapshots` rules, and `json:action` blocks identical across both `server/proxy.js` and `server/copilotBridge.js`.
2. **Allowlisted provider endpoints (`server/aiProviders.js`):** Hardcodes HTTPS endpoints for Gemini, OpenAI, Anthropic, Groq, and OpenRouter. Keys are passed per request via `x-ai-api-key`, never written to disk, and redacted from error strings.
3. **Direct browser-to-bridge routing for Render:** Modern Chromium treats `http://127.0.0.1` as a secure context even from `https://*.onrender.com`, provided the local server answers CORS Private Network Access preflights with `Access-Control-Allow-Private-Network: true`. Binding to `127.0.0.1` and requiring `x-bridge-token` (`crypto.timingSafeEqual`) prevents unauthorized local or cross-origin access.
4. **Progressive disclosure in `/assistant`:** When `provider.serverConfigured === true` for Copilot CLI (local dev), the bridge panel collapses behind a toggle button so users aren't prompted for a bridge token they don't need. When running on Render (`serverConfigured === false`), the bridge panel auto-expands.
5. **Safe URL & return-path validation:** `normalizeBridgeUrl` accepts only `http:` and `https:` URLs and prevents leaking `x-bridge-token` to `/api/ai/chat`. `isSafeReturnPath` allows only single-slash relative routes to prevent open redirects.

## Risks & Mitigations

- **Exposed local CLI:** Mitigated by loopback-only binding, random session token (or `COPILOT_BRIDGE_TOKEN`), origin allowlist, and 20 req/min rate limiting.
- **Stale/corrupt `localStorage`:** `loadInitialSettings()` falls back cleanly to defaults (`enabled: false`, `gemini`).
- **Pre-existing unrelated test failure:** `src/data/categories.test.js` expects 6 categories while `CATEGORIES` has 7; tracked outside this change.
