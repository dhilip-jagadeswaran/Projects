/**
 * Autopilot Spec Validation Suite for openspec/specs/ai-assistant/spec.md
 * Runs with Node's built-in test runner:
 *   node --test server/assistant.spec.test.js
 */

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  PROVIDERS,
  PROVIDER_IDS,
  resolveApiKey,
  resolveModel,
  dispatchAIChat,
  testProviderConnection,
} from './aiProviders.js';
import {
  SYSTEM_PROMPT,
  buildAIModeInstruction,
  buildUserMessage,
} from './aiPrompts.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const BRIDGE_PORT = 3012;
const BRIDGE_TOKEN = 'spec-validation-token-987654';
const BRIDGE_URL = `http://127.0.0.1:${BRIDGE_PORT}`;
const PROXY_URL = process.env.SPEC_PROXY_URL || 'http://127.0.0.1:3002';

async function waitForHealth(url, timeoutMs = 6000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${url}/health`);
      if (res.ok) return true;
    } catch {
      // retry until ready
    }
    await new Promise(r => setTimeout(r, 150));
  }
  return false;
}

describe('Spec FR-4 / SR-4: aiProviders module', () => {
  it('registers all 6 expected providers with portal URLs and models', () => {
    const expected = ['gemini', 'openai', 'anthropic', 'groq', 'openrouter', 'copilot'];
    for (const id of expected) {
      assert.ok(PROVIDER_IDS.includes(id), `Missing provider: ${id}`);
      const p = PROVIDERS[id];
      assert.ok(p.name && p.shortName && p.defaultModel);
      assert.ok(Array.isArray(p.models) && p.models.length >= 1);
      assert.ok(p.portalUrl.startsWith('https://'), `Non-HTTPS portalUrl for ${id}`);
      assert.ok(p.webChatUrl.startsWith('https://'), `Non-HTTPS webChatUrl for ${id}`);
    }
  });

  it('prefers request API key over environment variable and falls back safely', () => {
    const prev = process.env.OPENAI_API_KEY;
    process.env.OPENAI_API_KEY = 'env-openai-key';
    try {
      assert.equal(resolveApiKey('openai', '  user-key  '), 'user-key');
      assert.equal(resolveApiKey('openai', ''), 'env-openai-key');
      assert.equal(resolveApiKey('copilot', 'ignored'), '');
    } finally {
      if (prev === undefined) delete process.env.OPENAI_API_KEY;
      else process.env.OPENAI_API_KEY = prev;
    }
  });

  it('falls back to default model for invalid model IDs', () => {
    assert.equal(resolveModel('gemini', 'gemini-2.0-flash'), 'gemini-2.0-flash');
    assert.equal(resolveModel('gemini', 'does-not-exist'), PROVIDERS.gemini.defaultModel);
    assert.equal(resolveModel('invalid-provider', 'x'), '');
  });

  it('rejects unsupported providers with status 400 and missing keys with status 401', async () => {
    await assert.rejects(
      () => dispatchAIChat({ providerId: 'unknown', systemPrompt: 's', userMessage: 'u' }),
      (err) => err.status === 400
    );

    const prev = process.env.ANTHROPIC_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
    try {
      await assert.rejects(
        () => dispatchAIChat({ providerId: 'anthropic', apiKey: '', systemPrompt: 's', userMessage: 'u' }),
        (err) => err.status === 401
      );
      const testRes = await testProviderConnection({ providerId: 'anthropic', apiKey: '' });
      assert.equal(testRes.success, false);
      assert.equal(testRes.status, 400);
    } finally {
      if (prev !== undefined) process.env.ANTHROPIC_API_KEY = prev;
    }
  });
});

describe('Spec FR-6: shared aiPrompts helpers', () => {
  it('defines non-advice guardrails and action block instructions', () => {
    assert.match(SYSTEM_PROMPT, /NOT a financial advisor/i);
    assert.match(SYSTEM_PROMPT, /json:action/);
  });

  it('builds distinct mode instructions for analyze, explain, write, act', () => {
    assert.match(buildAIModeInstruction('write'), /MODE: WRITE/);
    assert.match(buildAIModeInstruction('explain'), /MODE: EXPLAIN/);
    assert.match(buildAIModeInstruction('act'), /MODE: ACT/);
    assert.match(buildAIModeInstruction('analyze'), /MODE: ANALYZE/);
  });

  it('injects rankingSnapshot instructions when structured context includes rankingSnapshots', () => {
    const msg = buildUserMessage({
      message: 'Which fund leads 3Y CAGR?',
      context: 'Sample context',
      contextData: { rankingSnapshots: [{ metricLabel: '3Y CAGR', currentLeader: 'Fund X' }] },
      pageId: 'compare',
      pageName: 'Compare',
      mode: 'analyze',
    });
    assert.match(msg, /\[PAGE\] Compare/);
    assert.match(msg, /\[RANKING_INSTRUCTION\]/);
    assert.match(msg, /Fund X/);
  });
});

describe('Spec SR-1 / SR-2 / SR-3 / FR-7: Local Copilot CLI Bridge', () => {
  let bridgeProc;

  before(async () => {
    const scriptPath = path.join(__dirname, 'copilotBridge.js');
    const source = readFileSync(scriptPath, 'utf8');
    // SR-1: ensure default host binding is strictly loopback
    assert.match(source, /const HOST = '127\.0\.0\.1';/);

    bridgeProc = spawn(process.execPath, [scriptPath], {
      env: {
        ...process.env,
        COPILOT_BRIDGE_PORT: String(BRIDGE_PORT),
        COPILOT_BRIDGE_TOKEN: BRIDGE_TOKEN,
      },
      stdio: 'ignore',
    });

    const ready = await waitForHealth(BRIDGE_URL);
    assert.ok(ready, 'Copilot bridge failed to become healthy within 6s');
  });

  after(() => {
    if (bridgeProc && !bridgeProc.killed) {
      bridgeProc.kill('SIGTERM');
    }
  });

  it('GET /health responds without leaking token or model info', async () => {
    const res = await fetch(`${BRIDGE_URL}/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(body.service, 'fundlens-copilot-bridge');
    assert.equal(body.authRequired, true);
    assert.equal(body.token, undefined);
  });

  it('SR-2: rejects missing and wrong x-bridge-token with 401', async () => {
    const r1 = await fetch(`${BRIDGE_URL}/api/copilot/models`);
    assert.equal(r1.status, 401);

    const r2 = await fetch(`${BRIDGE_URL}/api/copilot/models`, {
      headers: { 'x-bridge-token': 'wrong-token' },
    });
    assert.equal(r2.status, 401);

    const r3 = await fetch(`${BRIDGE_URL}/api/copilot/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-bridge-token': 'wrong-token' },
      body: JSON.stringify({ message: 'hi' }),
    });
    assert.equal(r3.status, 401);
  });

  it('SR-3: rejects disallowed origins with 403', async () => {
    const res = await fetch(`${BRIDGE_URL}/api/copilot/chat`, {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://malicious.example.com',
        'Access-Control-Request-Method': 'POST',
      },
    });
    assert.equal(res.status, 403);
  });

  it('SR-3: allows Render HTTPS and localhost origins with Chrome PNA preflight header', async () => {
    for (const origin of ['https://fundlens-demo.onrender.com', 'http://localhost:5174']) {
      const res = await fetch(`${BRIDGE_URL}/api/copilot/chat`, {
        method: 'OPTIONS',
        headers: {
          Origin: origin,
          'Access-Control-Request-Method': 'POST',
          'Access-Control-Request-Private-Network': 'true',
        },
      });
      assert.equal(res.status, 204, `Preflight failed for ${origin}`);
      assert.equal(res.headers.get('access-control-allow-origin'), origin);
      assert.equal(res.headers.get('access-control-allow-private-network'), 'true');
    }
  });

  it('validates chat payload length and returns 400 on invalid message', async () => {
    const rEmpty = await fetch(`${BRIDGE_URL}/api/copilot/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-bridge-token': BRIDGE_TOKEN },
      body: JSON.stringify({ message: '' }),
    });
    assert.equal(rEmpty.status, 400);

    const rLong = await fetch(`${BRIDGE_URL}/api/copilot/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-bridge-token': BRIDGE_TOKEN },
      body: JSON.stringify({ message: 'a'.repeat(1001) }),
    });
    assert.equal(rLong.status, 400);
  });

  it('FR-7: authenticated GET /api/copilot/models reports live bridge status', async () => {
    const res = await fetch(`${BRIDGE_URL}/api/copilot/models`, {
      headers: { 'x-bridge-token': BRIDGE_TOKEN },
    });
    // 200 if Copilot CLI is authenticated on this machine, 503 if not logged in
    assert.ok([200, 503].includes(res.status), `Unexpected status: ${res.status}`);
    const body = await res.json();
    if (res.status === 200) {
      assert.equal(body.success, true);
      assert.equal(body.source, 'bridge');
      assert.ok(Array.isArray(body.models) && body.models.length >= 1);
    } else {
      assert.equal(body.success, false);
      assert.match(body.error, /copilot login/i);
    }
  });
});

describe('Spec FR-4 / FR-6 / SR-4: live main proxy endpoints', () => {
  let proxyReachable = false;

  before(async () => {
    try {
      const res = await fetch(`${PROXY_URL}/api/health`);
      proxyReachable = res.ok;
    } catch {
      proxyReachable = false;
    }
    if (!proxyReachable && process.env.REQUIRE_LIVE_PROXY === '1') {
      assert.fail(`Live proxy required at ${PROXY_URL} but unreachable`);
    }
  });

  it('GET /api/ai/providers exposes all 6 providers without leaking API keys', async (t) => {
    if (!proxyReachable) return t.skip('Main proxy not running');
    const res = await fetch(`${PROXY_URL}/api/ai/providers`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.equal(body.providers.length, 6);
    for (const p of body.providers) {
      assert.equal(typeof p.serverConfigured, 'boolean');
      assert.equal(p.apiKey, undefined);
      assert.equal(p.envKey, undefined);
    }
  });

  it('GET /api/ai/models validates provider query parameter', async (t) => {
    if (!proxyReachable) return t.skip('Main proxy not running');
    const okRes = await fetch(`${PROXY_URL}/api/ai/models?provider=openai`);
    assert.equal(okRes.status, 200);
    const okBody = await okRes.json();
    assert.equal(okBody.provider, 'openai');
    assert.ok(okBody.models.length >= 1);

    const badRes = await fetch(`${PROXY_URL}/api/ai/models?provider=nope`);
    assert.equal(badRes.status, 400);
  });

  it('POST /api/ai/providers/test and /api/ai/chat enforce validation and auth', async (t) => {
    if (!proxyReachable) return t.skip('Main proxy not running');

    const rTest = await fetch(`${PROXY_URL}/api/ai/providers/test`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider: 'openai', apiKey: '' }),
    });
    assert.equal(rTest.status, 400);

    const rBadMsg = await fetch(`${PROXY_URL}/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider: 'gemini', message: '' }),
    });
    assert.equal(rBadMsg.status, 400);

    const rBadProvider = await fetch(`${PROXY_URL}/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider: 'invalid-xyz', message: 'hi' }),
    });
    assert.equal(rBadProvider.status, 400);

    const rNoKey = await fetch(`${PROXY_URL}/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider: 'groq', message: 'hello' }),
    });
    assert.equal(rNoKey.status, 401);
  });
});
