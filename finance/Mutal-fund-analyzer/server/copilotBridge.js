/**
 * FundLens Local Copilot CLI Bridge
 *
 * Lets a cloud-hosted FundLens UI (e.g. on Render) chat directly with YOUR
 * local GitHub Copilot CLI running on your computer.
 *
 * Security defaults:
 * - Binds strictly to 127.0.0.1 (never exposed publicly by default)
 * - Requires a shared secret token (x-bridge-token header) verified with timingSafeEqual
 * - Restricts CORS origins to localhost / 127.0.0.1 / *.onrender.com (override with COPILOT_BRIDGE_ORIGINS)
 * - Supports Chrome Private Network Access preflight (Access-Control-Allow-Private-Network: true)
 *
 * Run:
 *   npm run bridge
 *   # or with a fixed token & custom allowed origin:
 *   COPILOT_BRIDGE_TOKEN=my-secret COPILOT_BRIDGE_ORIGINS=https://your-app.onrender.com npm run bridge
 */

import crypto from 'crypto';
import express from 'express';
import { copilotChat, isCopilotAvailable, listCopilotModels, stopCopilot } from './copilotClient.js';
import { SYSTEM_PROMPT, buildAIModeInstruction, buildUserMessage } from './aiPrompts.js';

const HOST = '127.0.0.1';
const PORT = parseInt(process.env.COPILOT_BRIDGE_PORT || '3010', 10);
const ENV_TOKEN = (process.env.COPILOT_BRIDGE_TOKEN || '').trim();
const GENERATED_TOKEN = !ENV_TOKEN;
const BRIDGE_TOKEN = ENV_TOKEN || crypto.randomBytes(24).toString('hex');

const EXTRA_ORIGINS = (process.env.COPILOT_BRIDGE_ORIGINS || '')
  .split(',')
  .map(o => o.trim())
  .filter(Boolean);

function isOriginAllowed(origin) {
  if (!origin) return true; // curl / non-browser local clients
  if (EXTRA_ORIGINS.includes('*') || EXTRA_ORIGINS.includes(origin)) return true;

  try {
    const parsed = new URL(origin);
    const host = parsed.hostname.toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1') return true;
    if (parsed.protocol === 'https:' && host.endsWith('.onrender.com')) return true;
    return false;
  } catch {
    return false;
  }
}

function tokensMatch(provided, expected) {
  if (typeof provided !== 'string' || !provided.trim() || !expected) return false;
  const a = Buffer.from(provided.trim(), 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '512kb' }));
app.use((err, _req, res, next) => {
  if (err && (err.type === 'entity.parse.failed' || err.type === 'entity.too.large' || err instanceof SyntaxError)) {
    return res.status(err.status || 400).json({ success: false, error: 'Invalid or oversized JSON payload.' });
  }
  return next(err);
});

// CORS + Chrome Private Network Access (allows HTTPS Render -> http://127.0.0.1:3010)
app.use((req, res, next) => {
  const origin = req.get('origin');
  if (origin && !isOriginAllowed(origin)) {
    return res.status(403).json({ success: false, error: `Origin not allowed by Copilot Bridge: ${origin}` });
  }

  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-bridge-token');
  res.setHeader('Access-Control-Max-Age', '86400');

  if (req.get('access-control-request-private-network') === 'true') {
    res.setHeader('Access-Control-Allow-Private-Network', 'true');
  }

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  return next();
});

// Simple per-IP rate limiter (20 requests / minute)
const rateBuckets = new Map();
function allowRequest(ip) {
  const now = Date.now();
  let bucket = rateBuckets.get(ip);
  if (!bucket || now - bucket.start > 60_000) {
    bucket = { start: now, count: 0 };
    rateBuckets.set(ip, bucket);
  }
  bucket.count++;
  if (rateBuckets.size > 500) {
    for (const [k, v] of rateBuckets.entries()) {
      if (now - v.start > 120_000) rateBuckets.delete(k);
    }
  }
  return bucket.count <= 20;
}

function rateLimitMiddleware(req, res, next) {
  const ip = req.ip || req.socket.remoteAddress || '127.0.0.1';
  if (!allowRequest(ip)) {
    return res.status(429).json({ success: false, error: 'Bridge rate limit reached. Try again in a minute.' });
  }
  return next();
}

function requireToken(req, res, next) {
  const provided = req.get('x-bridge-token') || '';
  if (!tokensMatch(provided, BRIDGE_TOKEN)) {
    return res.status(401).json({
      success: false,
      error: 'Invalid or missing bridge token. Copy the token printed in your local bridge terminal.',
    });
  }
  return next();
}

// Public liveness check (does not reveal models or run prompts)
app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'fundlens-copilot-bridge',
    authRequired: true,
  });
});

// Authenticated model discovery + CLI readiness test
app.get('/api/copilot/models', rateLimitMiddleware, requireToken, async (_req, res) => {
  const startedAt = Date.now();
  try {
    const available = await isCopilotAvailable();
    if (!available) {
      return res.status(503).json({
        success: false,
        error: 'GitHub Copilot CLI is not authenticated on this machine. Run "copilot login" and retry.',
      });
    }
    const rawModels = await listCopilotModels();
    const models = rawModels.map(m => ({
      id: m.id,
      name: m.name || m.id,
      badge: 'CLI',
    }));
    return res.json({
      success: true,
      provider: 'copilot',
      source: 'bridge',
      latencyMs: Date.now() - startedAt,
      models,
    });
  } catch (err) {
    return res.status(502).json({
      success: false,
      error: err.message || 'Failed to reach local Copilot CLI.',
    });
  }
});

// Authenticated chat endpoint routed directly to the local Copilot CLI
app.post('/api/copilot/chat', requireToken, async (req, res) => {
  const ip = req.ip || req.socket.remoteAddress || 'local';
  if (!allowRequest(ip)) {
    return res.status(429).json({ success: false, error: 'Bridge rate limit reached. Try again in a minute.' });
  }

  const {
    message,
    context = '',
    contextData = null,
    history = [],
    model,
    mode = 'analyze',
    pageId = 'general',
    pageName = '',
  } = req.body || {};

  if (!message || typeof message !== 'string' || message.length > 1000) {
    return res.status(400).json({ success: false, error: 'Invalid message' });
  }

  try {
    const modeInstruction = buildAIModeInstruction(mode);
    const userMsg = buildUserMessage({ message, context, contextData, pageId, pageName, mode });

    let historyText = '';
    if (Array.isArray(history) && history.length > 0) {
      historyText = '\n[CONVERSATION HISTORY]\n' +
        history.slice(-4).map(h => `${h.role === 'user' ? 'User' : 'Assistant'}: ${h.text}`).join('\n') +
        '\n\n';
    }

    console.log(`[Copilot Bridge] Chat (${message.substring(0, 50)}${message.length > 50 ? '…' : ''})`);
    const { reply, model: usedModel } = await copilotChat(
      `${SYSTEM_PROMPT}\n\n${modeInstruction}`,
      historyText + userMsg,
      {
        timeoutMs: 45_000,
        model: model && model !== 'copilot-default' ? model : undefined,
      },
    );

    return res.json({ success: true, reply, model: usedModel, provider: 'copilot', source: 'bridge' });
  } catch (err) {
    console.error(`[Copilot Bridge] Error: ${err.message}`);
    return res.status(502).json({
      success: false,
      error: `Local Copilot Bridge error: ${String(err.message || 'Unknown error').slice(0, 200)}`,
    });
  }
});

const server = app.listen(PORT, HOST, () => {
  console.log('\n╔══════════════════════════════════════════════════════════════╗');
  console.log('║        FundLens Local Copilot CLI Bridge is running          ║');
  console.log('╚══════════════════════════════════════════════════════════════╝');
  console.log(`  Bridge URL:   http://${HOST}:${PORT}`);
  console.log(`  Bridge Token: ${BRIDGE_TOKEN}`);
  if (GENERATED_TOKEN) {
    console.log('  (Generated for this session. Set COPILOT_BRIDGE_TOKEN to keep it fixed.)');
  }
  console.log('  Allowed origins: localhost, 127.0.0.1, https://*.onrender.com' +
    (EXTRA_ORIGINS.length ? `, ${EXTRA_ORIGINS.join(', ')}` : ''));
  console.log('\n  Paste the Bridge URL & Token into FundLens → /assistant → GitHub Copilot CLI.\n');

  isCopilotAvailable().then((ok) => {
    if (ok) console.log('  Copilot CLI status: Ready ✅');
    else console.warn('  Copilot CLI status: Not ready ⚠️  Run "copilot login" in your terminal.');
  });
});

function shutdown(signal) {
  console.log(`\n${signal} — stopping Copilot Bridge…`);
  stopCopilot().catch(() => {});
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
