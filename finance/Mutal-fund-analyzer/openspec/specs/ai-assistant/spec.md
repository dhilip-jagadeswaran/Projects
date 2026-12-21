# ai-assistant Specification

## Purpose

Defines FundLens's optional AI assistant experience: global ON/OFF toggle with persisted user preference, automatic redirect to `/assistant` when disconnected, multi-provider cloud and local CLI dispatch without leaking secrets, and a token-authenticated Local Copilot CLI Bridge for cloud-hosted (Render) deployments.

## Requirements

### Requirement: Global AI Assistant Toggle
The application SHALL provide a persistent global ON/OFF toggle for the AI Assistant (`fundlens_assistant_settings` in `localStorage`) defaulting to `false` (OFF). When OFF, the floating AI chat bubble and chat drawer MUST NOT render or perform model network requests.

#### Scenario: Initial state is OFF
- **WHEN** a user visits FundLens with no saved assistant settings
- **THEN** the assistant is disabled (`enabled === false`)
- **AND** `LazyAIChat` renders nothing

#### Scenario: Corrupt localStorage recovery
- **WHEN** `fundlens_assistant_settings` contains invalid JSON
- **THEN** the assistant initializes safely to `enabled: false`, disconnected, and default provider `gemini`

### Requirement: Redirect to Provider Setup When Turning ON Without Connection
When a user toggles the assistant ON while no active provider is connected, the application SHALL redirect the user to `/assistant?from=<encoded-current-path>`. When an active provider is already connected, toggling ON SHALL enable the assistant without redirecting.

#### Scenario: Toggle ON while disconnected
- **WHEN** the user toggles the assistant ON with no connected provider
- **THEN** `toggleAssistant()` returns `{ enabled: true, shouldRedirect: true }`
- **AND** the Navbar navigates to `/assistant?from=<encoded-path>`

#### Scenario: Toggle ON while connected
- **WHEN** the user previously connected a provider, toggles OFF, and toggles ON again
- **THEN** `toggleAssistant()` returns `{ enabled: true, shouldRedirect: false }`
- **AND** the user stays on the current page with the chat bubble restored

### Requirement: Multi-Provider Registry & Unified Chat API
The backend SHALL expose a registry of 6 providers (`gemini`, `openai`, `anthropic`, `groq`, `openrouter`, `copilot`) via `GET /api/ai/providers`, validate credentials via `POST /api/ai/providers/test`, expose provider-scoped models via `GET /api/ai/models?provider=<id>`, and route chat through a single unified `POST /api/ai/chat` endpoint using shared prompt and ranking-snapshot helpers.

#### Scenario: Provider listing never leaks secrets
- **WHEN** a client requests `GET /api/ai/providers`
- **THEN** the server returns all 6 providers with HTTPS `portalUrl` and `webChatUrl`
- **AND** each provider exposes only boolean `serverConfigured` with no raw API key or `envKey`

#### Scenario: Validation and auth errors
- **WHEN** a client sends an unsupported provider to `GET /api/ai/models` or `POST /api/ai/chat`
- **THEN** the server responds with HTTP `400`
- **WHEN** a client sends a chat request for a cloud provider without a browser or server API key
- **THEN** the server responds with HTTP `401`

#### Scenario: API key precedence and model fallback
- **WHEN** both a request `x-ai-api-key` and a server environment key are present
- **THEN** the request key takes precedence for that request only
- **WHEN** an unrecognized model ID is requested
- **THEN** the backend falls back to the provider's default model

#### Scenario: Shared non-advice guardrails and ranking snapshots
- **WHEN** `buildUserMessage` receives structured context with `rankingSnapshots`
- **THEN** the prompt includes `[RANKING_INSTRUCTION]` and authoritative snapshot details
- **AND** `SYSTEM_PROMPT` enforces non-advice disclaimers and `json:action` formatting

### Requirement: Local Copilot CLI Bridge for Cloud Deployments
The repository SHALL include a standalone bridge (`server/copilotBridge.js`, invoked via `npm run bridge`) allowing a cloud-hosted FundLens UI (such as Render) to send chat requests directly from the user's browser to the user's local GitHub Copilot CLI.

#### Scenario: Loopback-only binding and safe health check
- **WHEN** `copilotBridge.js` starts
- **THEN** it binds strictly to `127.0.0.1`
- **AND** `GET /health` returns `{ ok: true, service: "fundlens-copilot-bridge", authRequired: true }` without exposing tokens or models

#### Scenario: Token authentication enforcement
- **WHEN** a client calls `/api/copilot/models` or `/api/copilot/chat` with a missing or incorrect `x-bridge-token`
- **THEN** the bridge responds with HTTP `401`

#### Scenario: Origin allowlist and Private Network Access preflight
- **WHEN** an `OPTIONS` preflight arrives from a disallowed origin (such as `https://malicious.example.com`)
- **THEN** the bridge responds with HTTP `403`
- **WHEN** an `OPTIONS` preflight arrives from `https://*.onrender.com` or `http://localhost:5174` with `Access-Control-Request-Private-Network: true`
- **THEN** the bridge responds with HTTP `204`, mirrors the origin in `Access-Control-Allow-Origin`, and sets `Access-Control-Allow-Private-Network: true`

#### Scenario: Direct browser routing and URL validation
- **WHEN** `copilot` is connected with `source: "bridge"` and a valid `http:`/`https:` `bridgeUrl`
- **THEN** `sendAIMessage` posts directly to `<bridgeUrl>/api/copilot/chat` with `x-bridge-token`
- **WHEN** `bridgeUrl` uses an invalid protocol (such as `javascript:` or `file:`)
- **THEN** `normalizeBridgeUrl` rejects it and `x-bridge-token` MUST NOT be forwarded to `/api/ai/chat`

#### Scenario: Progressive disclosure on local servers
- **WHEN** the server already reports `serverConfigured: true` for `copilot` and bridge mode is not active
- **THEN** `/assistant` collapses the Local CLI Bridge panel behind a toggle button so users use the server CLI directly without being prompted for a bridge token
