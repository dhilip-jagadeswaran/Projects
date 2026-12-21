/**
 * CopilotService — GitHub Copilot SDK-based AI service for FundLens
 *
 * Uses the official @github/copilot-sdk to access models through the
 * Copilot subscription. The SDK handles:
 *   - Model access via Copilot CLI (JSON-RPC)
 *   - Session management and conversation history
 *   - Authentication via GitHub (copilot login)
 *
 * Adapts the Python CopilotService pattern to Node.js/Express.
 */

import { CopilotClient, approveAll } from '@github/copilot-sdk';

// Maximum wait time (ms) for a Copilot session response
const RESPONSE_TIMEOUT = 60_000;

// Singleton client — reused across requests
let _client = null;
let _started = false;
let _startPromise = null;

function getClient() {
  if (!_client) {
    _client = new CopilotClient();
  }
  return _client;
}

/**
 * Ensure the CopilotClient is started (idempotent, single-flight).
 */
async function ensureStarted() {
  if (_started && _client) return _client;
  if (!_startPromise) {
    const client = getClient();
    _startPromise = client.start()
      .then(() => {
        _started = true;
        console.log('[Copilot SDK] Client started');
        return client;
      })
      .catch((err) => {
        _startPromise = null;
        throw err;
      });
  }
  return _startPromise;
}

/**
 * Stop the CopilotClient gracefully.
 */
export async function stopCopilot() {
  _startPromise = null;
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
 *
 * Creates a session, sends the prompt with system instructions,
 * waits for the complete response, then cleans up the session.
 *
 * @param {string} systemPrompt - System instructions for the AI
 * @param {string} userMessage - The user's question with context
 * @param {Object} options - Additional options
 * @param {number} options.timeoutMs - Timeout in milliseconds (default: 60000)
 * @param {string} options.model - Model to use (optional, uses Copilot's default)
 * @returns {Promise<{reply: string, model: string}>} - The AI's reply and model used
 */
export async function copilotChat(systemPrompt, userMessage, options = {}) {
  const { timeoutMs = RESPONSE_TIMEOUT, model } = options;

  const client = await ensureStarted();

  // Build session config
  const sessionConfig = {
    onPermissionRequest: approveAll, // Auto-approve for AI chat (no file/shell tools)
  };

  if (model) {
    sessionConfig.model = model;
  }

  // Create a fresh session for this request
  const session = await client.createSession(sessionConfig);

  try {
    // Build the full prompt: system prompt + user message
    const fullPrompt = `${systemPrompt}\n\n---\n\n${userMessage}`;

    // Send and wait for the complete response
    const response = await session.sendAndWait(
      { prompt: fullPrompt },
      timeoutMs,
    );

    // Extract the reply text
    let reply = '';
    if (response && response.data && response.data.content) {
      reply = response.data.content;
    } else {
      // Fallback: try to get messages from session history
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
    // Clean up session (don't await — fire and forget)
    session.disconnect().catch(err =>
      console.warn(`[Copilot SDK] Session disconnect error: ${err.message}`)
    );
  }
}

/**
 * List available models from the Copilot SDK.
 * @returns {Promise<Array<{id: string, name: string}>>}
 */
export async function listCopilotModels() {
  const client = await ensureStarted();
  const models = await client.listModels();
  return models.map(m => ({
    id: m.id || m.name,
    name: m.name || m.id,
  }));
}

/**
 * Check if the Copilot SDK can connect (with 5s timeout).
 * @returns {Promise<boolean>}
 */
export async function isCopilotAvailable() {
  try {
    const check = (async () => {
      const client = await ensureStarted();
      const result = await client.ping();
      return !!result;
    })();
    const timeout = new Promise((resolve) => setTimeout(() => resolve(false), 5000));
    return await Promise.race([check, timeout]);
  } catch (err) {
    console.warn(`[Copilot SDK] Availability check failed: ${err.message}`);
    return false;
  }
}
