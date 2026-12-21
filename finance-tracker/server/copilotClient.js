/**
 * CopilotService — GitHub Copilot SDK-based AI service for Finance Tracker
 *
 * Uses the official @github/copilot-sdk to access models through the
 * Copilot subscription. Mirrors the exact pattern from FundLens.
 */

import { CopilotClient, approveAll } from '@github/copilot-sdk';

const RESPONSE_TIMEOUT = 120_000; // 2 minutes for large transaction batches

let _client = null;
let _started = false;

function getClient() {
  if (!_client) {
    _client = new CopilotClient();
  }
  return _client;
}

async function ensureStarted() {
  const client = getClient();
  if (!_started) {
    await client.start();
    _started = true;
    console.log('[Copilot SDK] Client started');
  }
  return client;
}

export async function stopCopilot() {
  if (_client && _started) {
    try {
      await _client.stop();
    } catch (err) {
      console.warn(`[Copilot SDK] stop() raised: ${err.message}`);
    }
    _started = false;
    _client = null;
    console.log('[Copilot SDK] Client stopped');
  }
}

/**
 * Send a message to GitHub Copilot and get a response.
 * @param {string} systemPrompt - System instructions
 * @param {string} userMessage - User message with transaction data
 * @param {Object} options - { timeoutMs, model }
 */
export async function copilotChat(systemPrompt, userMessage, options = {}) {
  const { timeoutMs = RESPONSE_TIMEOUT, model } = options;

  const client = await ensureStarted();

  const sessionConfig = {
    onPermissionRequest: approveAll,
  };

  if (model) {
    sessionConfig.model = model;
  }

  const session = await client.createSession(sessionConfig);

  try {
    const fullPrompt = `${systemPrompt}\n\n---\n\n${userMessage}`;

    const response = await session.sendAndWait(
      { prompt: fullPrompt },
      timeoutMs,
    );

    let reply = '';
    if (response && response.data && response.data.content) {
      reply = response.data.content;
    } else {
      const messages = await session.getMessages();
      for (let i = messages.length - 1; i >= 0; i--) {
        const msg = messages[i];
        if (msg.type === 'assistant.message' && msg.data?.content) {
          reply = msg.data.content;
          break;
        }
      }
    }

    if (!reply) {
      throw new Error('Copilot returned empty response');
    }

    return {
      reply,
      model: model || 'copilot-default',
    };
  } finally {
    session.disconnect().catch(err =>
      console.warn(`[Copilot SDK] Session disconnect error: ${err.message}`)
    );
  }
}

export async function isCopilotAvailable() {
  try {
    const client = await ensureStarted();
    const result = await client.ping();
    return !!result;
  } catch (err) {
    console.warn(`[Copilot SDK] Availability check failed: ${err.message}`);
    return false;
  }
}
