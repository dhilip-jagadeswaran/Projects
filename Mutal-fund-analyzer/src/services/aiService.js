/**
 * AI Chat Service — connects to the proxy AI endpoint.
 */

import {
  SUGGESTIONS,
  serializeAIContext,
  buildFundDetailContext,
  buildCompareContext,
  buildPortfolioContext,
} from './pageAI';

const API_BASE = import.meta.env.VITE_API_URL || '/api';

export function createAIRequestPayload({
  message,
  context = '',
  history = [],
  model = 'gemini-2.5-flash',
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
    mode,
    pageId,
    pageName,
  };
}

/**
 * Send a message to FundLens AI.
 * @param {string} message — User's question
 * @param {string|Object} context — Serialized page context or structured page context
 * @param {Array} history — [{role: 'user'|'model', text: '...'}]
 * @returns {Promise<string>} — AI reply text
 */
export async function sendAIMessage(message, context = '', history = [], model = 'gemini-2.5-flash', options = {}) {
  const payload = createAIRequestPayload({
    message,
    context,
    history,
    model,
    mode: options.mode,
    pageId: options.pageId,
    pageName: options.pageName,
  });

  const res = await fetch(`${API_BASE}/ai/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: options.signal,
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `AI request failed (${res.status})`);
  }

  const data = await res.json();
  if (!data.success) throw new Error(data.error || 'AI returned no response');
  return data.reply;
}

export { SUGGESTIONS, serializeAIContext, buildFundDetailContext, buildCompareContext, buildPortfolioContext };
