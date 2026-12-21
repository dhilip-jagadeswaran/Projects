/**
 * AI Chat Service — connects to the multi-provider proxy AI endpoints,
 * OR directly to a user's local Copilot CLI Bridge when running in the cloud.
 */

import {
  SUGGESTIONS,
  serializeAIContext,
  buildFundDetailContext,
  buildCompareContext,
  buildPortfolioContext,
} from './pageAI';

const API_BASE = import.meta.env.VITE_API_URL || '/api';

export function normalizeBridgeUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return '';
    }
    return parsed.origin + parsed.pathname.replace(/\/+$/, '');
  } catch {
    return '';
  }
}

export function createAIRequestPayload({
  message,
  context = '',
  history = [],
  model = 'gemini-2.5-flash',
  provider = 'gemini',
  mode = 'analyze',
  pageId = 'general',
  pageName = '',
}) {
  return {
    message,
    context: serializeAIContext(context),
    contextData: typeof context === 'string' ? null : context,
    history,
    model,
    provider,
    mode,
    pageId,
    pageName,
  };
}

/**
 * Fetch supported AI providers and whether server-side credentials are configured.
 */
export async function fetchAIProviders() {
  const res = await fetch(`${API_BASE}/ai/providers`);
  if (!res.ok) {
    throw new Error(`Failed to fetch AI providers (${res.status})`);
  }
  return res.json();
}

/**
 * Test connectivity to a user's local Copilot CLI Bridge (used when hosted on Render/cloud).
 */
export async function testCopilotBridge({ bridgeUrl, bridgeToken }) {
  const cleanUrl = normalizeBridgeUrl(bridgeUrl);
  if (!cleanUrl) {
    throw new Error('Enter a valid bridge URL (for example, http://127.0.0.1:3010).');
  }
  if (!bridgeToken || !bridgeToken.trim()) {
    throw new Error('Enter the Bridge Token printed by "npm run bridge".');
  }

  let res;
  try {
    res = await fetch(`${cleanUrl}/api/copilot/models`, {
      method: 'GET',
      headers: { 'x-bridge-token': bridgeToken.trim() },
    });
  } catch {
    throw new Error(
      `Could not reach ${cleanUrl}. Make sure "npm run bridge" is running on this computer and your browser allows localhost access.`
    );
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) {
    throw new Error(data.error || `Bridge connection failed (${res.status})`);
  }
  return {
    ...data,
    bridgeUrl: cleanUrl,
  };
}

/**
 * Test connectivity to a provider using either a user-supplied API key or the server key.
 */
export async function testAIProviderConnection({ provider, apiKey = '', model = '' }) {
  const headers = { 'Content-Type': 'application/json' };
  if (apiKey && apiKey.trim()) {
    headers['x-ai-api-key'] = apiKey.trim();
  }

  const res = await fetch(`${API_BASE}/ai/providers/test`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ provider, model }),
    signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(30000) : undefined,
  });

  const data = await res.json().catch(() => null);
  if (!res.ok || !data || !data.success) {
    throw new Error(data?.error || `Connection test failed (${res.status})`);
  }
  return data;
}

/**
 * Send a message to FundLens AI via the selected provider (or directly to the local Copilot Bridge).
 * @param {string} message — User's question
 * @param {string|Object} context — Serialized page context or structured page context
 * @param {Array} history — [{role: 'user'|'model', text: '...'}]
 * @param {string} model — Model ID
 * @param {Object} options — { provider, apiKey, bridgeUrl, bridgeToken, signal, mode, pageId, pageName }
 * @returns {Promise<string>} — AI reply text
 */
export async function sendAIMessage(message, context = '', history = [], model = 'gemini-2.5-flash', options = {}) {
  const provider = options.provider || 'gemini';
  const payload = createAIRequestPayload({
    message,
    context,
    history,
    model,
    provider,
    mode: options.mode,
    pageId: options.pageId,
    pageName: options.pageName,
  });

  // Direct route to user's local Copilot CLI bridge (works from cloud-hosted Render frontend)
  const cleanBridgeUrl = provider === 'copilot' ? normalizeBridgeUrl(options.bridgeUrl) : '';
  const cleanBridgeToken = typeof options.bridgeToken === 'string' ? options.bridgeToken.trim() : '';
  if (cleanBridgeUrl && cleanBridgeToken) {
    let res;
    try {
      res = await fetch(`${cleanBridgeUrl}/api/copilot/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-bridge-token': cleanBridgeToken,
        },
        body: JSON.stringify(payload),
        signal: options.signal || (typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(45000) : undefined),
      });
    } catch (err) {
      if (err.name === 'AbortError') throw err;
      throw new Error(`Could not reach your local Copilot Bridge at ${cleanBridgeUrl}. Is "npm run bridge" running?`);
    }

    const data = await res.json().catch(() => null);
    if (!res.ok || !data || !data.success || typeof data.reply !== 'string') {
      throw new Error(data?.error || `Copilot Bridge request failed (${res.status})`);
    }
    return data.reply;
  }

  const headers = { 'Content-Type': 'application/json' };
  if (options.apiKey && options.apiKey.trim()) {
    headers['x-ai-api-key'] = options.apiKey.trim();
  }

  const res = await fetch(`${API_BASE}/ai/chat`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
    signal: options.signal || (typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(45000) : undefined),
  });

  const data = await res.json().catch(() => null);
  if (!res.ok || !data || !data.success || typeof data.reply !== 'string') {
    throw new Error(data?.error || `AI request failed (${res.status})`);
  }
  return data.reply;
}

export { SUGGESTIONS, serializeAIContext, buildFundDetailContext, buildCompareContext, buildPortfolioContext };
