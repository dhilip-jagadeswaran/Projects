# Tasks: AI Assistant Toggle, Multi-Provider Hub & Local Copilot CLI Bridge

## 1. Backend Multi-Provider & Shared Prompts
- [x] 1.1 Create `server/aiPrompts.js` with shared `SYSTEM_PROMPT`, `buildAIModeInstruction`, and `buildUserMessage` (including `rankingSnapshots` support)
- [x] 1.2 Create `server/aiProviders.js` supporting `gemini`, `openai`, `anthropic`, `groq`, `openrouter`, and `copilot` with key redaction and allowlisted endpoints
- [x] 1.3 Refactor `server/proxy.js` to remove duplicate `POST /api/ai/chat` route and expose `GET /api/ai/providers`, `POST /api/ai/providers/test`, provider-scoped `GET /api/ai/models`, and unified `POST /api/ai/chat`

## 2. Local Copilot CLI Bridge (Render / Cloud Support)
- [x] 2.1 Create `server/copilotBridge.js` bound to `127.0.0.1:3010` with `x-bridge-token` (`crypto.timingSafeEqual`), origin allowlist, and Chrome Private Network Access preflight headers
- [x] 2.2 Add `"bridge": "node server/copilotBridge.js"` and `"test:spec": "node --test server/assistant.spec.test.js"` to `package.json`

## 3. Frontend State, Service & UI
- [x] 3.1 Create `src/context/AssistantContext.jsx` and wrap `<App />` in `src/main.jsx`
- [x] 3.2 Update `src/services/aiService.js` with `normalizeBridgeUrl`, `fetchAIProviders`, `testAIProviderConnection`, `testCopilotBridge`, and direct bridge routing
- [x] 3.3 Create `src/pages/AssistantSetup.jsx` and register `/assistant` in `src/App.jsx`
- [x] 3.4 Collapse Local CLI Bridge panel by default when server Copilot CLI is already authenticated (`serverConfigured: true`)
- [x] 3.5 Add global ON/OFF toggle and settings link to `src/components/ui/Navbar.jsx` (desktop + mobile)
- [x] 3.6 Gate `src/components/ai/LazyAIChat.jsx` on `enabled` and wire `src/components/ai/AIChat.jsx` to active provider, model, bridge indicator, and `/assistant` redirect

## 4. Autopilot Validation
- [x] 4.1 Write `server/assistant.spec.test.js` (16/16 passing against live proxy + bridge)
- [x] 4.2 Write `src/services/aiService.test.js` (8/8 passing) and `src/context/AssistantContext.test.jsx` (6/6 passing)
- [x] 4.3 Run ESLint on modified/new frontend files (0 errors) and `npm run build` (passed)
- [x] 4.4 Validate OpenSpec artifacts with `openspec validate --strict` and archive into canonical `openspec/specs/ai-assistant/spec.md`
