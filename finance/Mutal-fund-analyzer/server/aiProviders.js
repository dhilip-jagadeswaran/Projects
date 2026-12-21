/**
 * Multi-provider AI registry and dispatch helpers for FundLens.
 *
 * Security notes:
 * - Only allowlisted official provider HTTPS endpoints are called (no arbitrary base URLs).
 * - User-supplied API keys are used strictly in-memory for the single request and never logged.
 * - Server-side environment keys are never returned to clients — only boolean flags.
 */

import { copilotChat, isCopilotAvailable, listCopilotModels } from './copilotClient.js';

export const PROVIDERS = {
  gemini: {
    id: 'gemini',
    name: 'Google Gemini',
    shortName: 'Gemini',
    tagline: 'Fast, generous free tier for mutual fund analysis',
    authType: 'apikey',
    envKey: 'GEMINI_API_KEY',
    keyPlaceholder: 'AIza...',
    portalUrl: 'https://aistudio.google.com/app/apikey',
    portalLabel: 'Get Gemini API Key',
    webChatUrl: 'https://gemini.google.com/app',
    defaultModel: 'gemini-2.5-flash',
    models: [
      { id: 'gemini-2.5-flash', name: 'Gemini 2.5 Flash', badge: 'Fast' },
      { id: 'gemini-2.5-flash-lite', name: 'Gemini 2.5 Flash Lite', badge: 'Light' },
      { id: 'gemini-2.0-flash', name: 'Gemini 2.0 Flash', badge: 'Stable' },
    ],
  },
  openai: {
    id: 'openai',
    name: 'OpenAI',
    shortName: 'OpenAI',
    tagline: 'GPT-4o & GPT-4.1 models via OpenAI API',
    authType: 'apikey',
    envKey: 'OPENAI_API_KEY',
    keyPlaceholder: 'sk-...',
    portalUrl: 'https://platform.openai.com/api-keys',
    portalLabel: 'Get OpenAI API Key',
    webChatUrl: 'https://chatgpt.com/',
    defaultModel: 'gpt-4o-mini',
    models: [
      { id: 'gpt-4o-mini', name: 'GPT-4o mini', badge: 'Fast' },
      { id: 'gpt-4.1-mini', name: 'GPT-4.1 mini', badge: 'Balanced' },
      { id: 'gpt-4o', name: 'GPT-4o', badge: 'Smart' },
    ],
  },
  anthropic: {
    id: 'anthropic',
    name: 'Anthropic Claude',
    shortName: 'Claude',
    tagline: 'Clear, structured financial reasoning with Claude',
    authType: 'apikey',
    envKey: 'ANTHROPIC_API_KEY',
    keyPlaceholder: 'sk-ant-...',
    portalUrl: 'https://console.anthropic.com/settings/keys',
    portalLabel: 'Get Anthropic API Key',
    webChatUrl: 'https://claude.ai/',
    defaultModel: 'claude-3-5-haiku-latest',
    models: [
      { id: 'claude-3-5-haiku-latest', name: 'Claude 3.5 Haiku', badge: 'Fast' },
      { id: 'claude-sonnet-4-20250514', name: 'Claude Sonnet 4', badge: 'Smart' },
    ],
  },
  groq: {
    id: 'groq',
    name: 'Groq',
    shortName: 'Groq',
    tagline: 'Ultra-low-latency Llama models with free tier',
    authType: 'apikey',
    envKey: 'GROQ_API_KEY',
    keyPlaceholder: 'gsk_...',
    portalUrl: 'https://console.groq.com/keys',
    portalLabel: 'Get Groq API Key',
    webChatUrl: 'https://groq.com/',
    defaultModel: 'llama-3.3-70b-versatile',
    models: [
      { id: 'llama-3.3-70b-versatile', name: 'Llama 3.3 70B', badge: 'Fast' },
      { id: 'llama-3.1-8b-instant', name: 'Llama 3.1 8B Instant', badge: 'Ultra Fast' },
    ],
  },
  openrouter: {
    id: 'openrouter',
    name: 'OpenRouter',
    shortName: 'OpenRouter',
    tagline: 'One key to switch between Gemini, GPT, Claude & Llama',
    authType: 'apikey',
    envKey: 'OPENROUTER_API_KEY',
    keyPlaceholder: 'sk-or-...',
    portalUrl: 'https://openrouter.ai/workspaces/default/keys',
    portalLabel: 'Get OpenRouter Key',
    webChatUrl: 'https://openrouter.ai/chat',
    defaultModel: 'google/gemini-2.5-flash',
    models: [
      { id: 'google/gemini-2.5-flash', name: 'Gemini 2.5 Flash', badge: 'Fast' },
      { id: 'openai/gpt-4o-mini', name: 'GPT-4o mini', badge: 'Balanced' },
      { id: 'anthropic/claude-3.5-haiku', name: 'Claude 3.5 Haiku', badge: 'Sharp' },
      { id: 'meta-llama/llama-3.3-70b-instruct', name: 'Llama 3.3 70B', badge: 'Open' },
    ],
  },
  copilot: {
    id: 'copilot',
    name: 'GitHub Copilot CLI',
    shortName: 'Copilot',
    tagline: 'Connect locally via authenticated GitHub Copilot CLI',
    authType: 'cli',
    envKey: null,
    keyPlaceholder: '',
    portalUrl: 'https://github.com/features/copilot',
    portalLabel: 'GitHub Copilot Info',
    webChatUrl: 'https://github.com/copilot',
    defaultModel: 'copilot-default',
    models: [
      { id: 'copilot-default', name: 'Copilot Default', badge: 'CLI' },
    ],
  },
};

export const PROVIDER_IDS = Object.keys(PROVIDERS);

const OPENAI_COMPAT_ENDPOINTS = {
  openai: 'https://api.openai.com/v1/chat/completions',
  groq: 'https://api.groq.com/openai/v1/chat/completions',
  openrouter: 'https://openrouter.ai/api/v1/chat/completions',
};

function sanitizeErrorText(raw, apiKey) {
  let msg = String(raw || 'Provider request failed');
  if (apiKey && typeof apiKey === 'string' && apiKey.length >= 4) {
    msg = msg.split(apiKey).join('[REDACTED]');
  }
  return msg.slice(0, 220);
}

export function getProviderConfig(providerId) {
  const id = String(providerId || '').toLowerCase();
  return PROVIDERS[id] || null;
}

export function resolveApiKey(providerId, requestApiKey) {
  const cfg = getProviderConfig(providerId);
  if (!cfg || cfg.authType !== 'apikey') return '';
  if (typeof requestApiKey === 'string' && requestApiKey.trim()) {
    return requestApiKey.trim();
  }
  if (cfg.envKey && process.env[cfg.envKey]) {
    return process.env[cfg.envKey].trim();
  }
  return '';
}

export function resolveModel(providerId, requestedModel) {
  const cfg = getProviderConfig(providerId);
  if (!cfg) return '';
  if (requestedModel && cfg.models.some(m => m.id === requestedModel)) {
    return requestedModel;
  }
  return cfg.defaultModel;
}

export async function getProviderStatusList(defaultProviderId = 'gemini') {
  let copilotReady = false;
  let copilotModels = PROVIDERS.copilot.models;
  try {
    copilotReady = await isCopilotAvailable();
    if (copilotReady) {
      const discovered = await listCopilotModels();
      if (Array.isArray(discovered) && discovered.length > 0) {
        copilotModels = discovered.map(m => ({
          id: m.id,
          name: m.name || m.id,
          badge: 'CLI',
        }));
      }
    }
  } catch {
    copilotReady = false;
  }

  return PROVIDER_IDS.map((id) => {
    const p = PROVIDERS[id];
    const serverConfigured = p.authType === 'cli'
      ? copilotReady
      : Boolean(p.envKey && process.env[p.envKey] && process.env[p.envKey].trim());

    return {
      id: p.id,
      name: p.name,
      shortName: p.shortName,
      tagline: p.tagline,
      authType: p.authType,
      keyPlaceholder: p.keyPlaceholder,
      portalUrl: p.portalUrl,
      portalLabel: p.portalLabel,
      webChatUrl: p.webChatUrl,
      defaultModel: p.defaultModel,
      models: id === 'copilot' ? copilotModels : p.models,
      serverConfigured,
      isDefault: id === defaultProviderId,
    };
  });
}

async function callGemini({ apiKey, model, systemPrompt, history, userMessage, maxOutputTokens = 800 }) {
  const cfg = PROVIDERS.gemini;
  const fallbackChain = [model, ...cfg.models.map(m => m.id).filter(m => m !== model)];

  const contents = [];
  if (Array.isArray(history)) {
    for (const h of history.slice(-6)) {
      contents.push({
        role: h.role === 'user' ? 'user' : 'model',
        parts: [{ text: String(h.text || '') }],
      });
    }
  }
  contents.push({ role: 'user', parts: [{ text: userMessage }] });

  const body = JSON.stringify({
    system_instruction: { parts: [{ text: systemPrompt }] },
    contents,
    generationConfig: {
      temperature: 0.7,
      maxOutputTokens,
      topP: 0.9,
    },
  });

  let lastError = '';
  for (const tryModel of fallbackChain) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(tryModel)}:generateContent?key=${encodeURIComponent(apiKey)}`;

    for (let attempt = 0; attempt < 2; attempt++) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 30000);
      try {
        if (attempt > 0) await new Promise(r => setTimeout(r, 800 * attempt));

        const response = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body,
          signal: controller.signal,
        });

        if (response.ok) {
          const data = await response.json();
          const reply = data.candidates?.[0]?.content?.parts?.[0]?.text || 'I could not generate a response.';
          return { reply, model: tryModel, provider: 'gemini' };
        }

        const status = response.status;
        const errText = await response.text().catch(() => '');
        let detail = errText;
        try {
          const parsed = JSON.parse(errText);
          detail = parsed?.error?.message || errText;
        } catch { /* keep raw */ }

        if (status === 401 || status === 403 || (status === 400 && /api key/i.test(detail))) {
          const authErr = new Error(sanitizeErrorText(`Invalid Gemini API key: ${detail}`, apiKey));
          authErr.status = 401;
          throw authErr;
        }

        if (status === 503 || status === 429) {
          lastError = `${tryModel} overloaded (${status})`;
          continue;
        }

        lastError = sanitizeErrorText(`${tryModel} error ${status}: ${detail}`, apiKey);
        break;
      } catch (err) {
        if (err.status === 401) throw err;
        lastError = sanitizeErrorText(err.message, apiKey);
        break;
      } finally {
        clearTimeout(timeout);
      }
    }
  }

  throw new Error(lastError || 'All Gemini models are temporarily unavailable.');
}

async function callOpenAICompatible({ providerId, apiKey, model, systemPrompt, history, userMessage, maxTokens = 800 }) {
  const endpoint = OPENAI_COMPAT_ENDPOINTS[providerId];
  const cfg = PROVIDERS[providerId];

  const messages = [{ role: 'system', content: systemPrompt }];
  if (Array.isArray(history)) {
    for (const h of history.slice(-6)) {
      messages.push({
        role: h.role === 'user' ? 'user' : 'assistant',
        content: String(h.text || ''),
      });
    }
  }
  messages.push({ role: 'user', content: userMessage });

  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${apiKey}`,
  };
  if (providerId === 'openrouter') {
    headers['HTTP-Referer'] = 'http://localhost:5174';
    headers['X-Title'] = 'FundLens Mutual Fund Analyzer';
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model,
        messages,
        temperature: 0.7,
        max_tokens: maxTokens,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      let detail = errText;
      try {
        const parsed = JSON.parse(errText);
        detail = parsed?.error?.message || parsed?.message || errText;
      } catch { /* keep raw */ }

      const err = new Error(sanitizeErrorText(`${cfg.shortName} error (${response.status}): ${detail}`, apiKey));
      err.status = response.status === 401 || response.status === 403 ? 401 : 502;
      throw err;
    }

    const data = await response.json();
    const reply = data.choices?.[0]?.message?.content || 'I could not generate a response.';
    return { reply, model: data.model || model, provider: providerId };
  } catch (err) {
    if (err.status) throw err;
    throw new Error(sanitizeErrorText(err.message, apiKey));
  } finally {
    clearTimeout(timeout);
  }
}

async function callAnthropic({ apiKey, model, systemPrompt, history, userMessage, maxTokens = 800 }) {
  const messages = [];
  if (Array.isArray(history)) {
    for (const h of history.slice(-6)) {
      const role = h.role === 'user' ? 'user' : 'assistant';
      const content = String(h.text || '');
      if (content.trim()) {
        messages.push({ role, content });
      }
    }
  }
  messages.push({ role: 'user', content: userMessage });

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);
  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model,
        system: systemPrompt,
        messages,
        max_tokens: maxTokens,
        temperature: 0.7,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      let detail = errText;
      try {
        const parsed = JSON.parse(errText);
        detail = parsed?.error?.message || errText;
      } catch { /* keep raw */ }

      const err = new Error(sanitizeErrorText(`Claude error (${response.status}): ${detail}`, apiKey));
      err.status = response.status === 401 || response.status === 403 ? 401 : 502;
      throw err;
    }

    const data = await response.json();
    const reply = data.content?.map(c => c.text || '').join('').trim() || 'I could not generate a response.';
    return { reply, model: data.model || model, provider: 'anthropic' };
  } catch (err) {
    if (err.status) throw err;
    throw new Error(sanitizeErrorText(err.message, apiKey));
  } finally {
    clearTimeout(timeout);
  }
}

export async function dispatchAIChat({
  providerId,
  apiKey: requestApiKey,
  model: requestedModel,
  systemPrompt,
  history = [],
  userMessage,
  maxOutputTokens = 800,
}) {
  const cfg = getProviderConfig(providerId);
  if (!cfg) {
    const err = new Error(`Unsupported AI provider: ${providerId}`);
    err.status = 400;
    throw err;
  }

  const model = resolveModel(cfg.id, requestedModel);

  if (cfg.id === 'copilot') {
    let historyText = '';
    if (Array.isArray(history) && history.length > 0) {
      historyText = '\n[CONVERSATION HISTORY]\n' +
        history.slice(-4).map(h => `${h.role === 'user' ? 'User' : 'Assistant'}: ${String(h.text || '').slice(0, 1500)}`).join('\n') +
        '\n\n';
    }
    const safeModel = (typeof requestedModel === 'string' && requestedModel !== 'copilot-default' && /^[a-zA-Z0-9._:/-]{1,80}$/.test(requestedModel.trim()))
      ? requestedModel.trim()
      : undefined;
    const { reply, model: usedModel } = await copilotChat(systemPrompt, historyText + String(userMessage || '').slice(0, 16000), {
      timeoutMs: 45000,
      model: safeModel,
    });
    return { reply, model: usedModel, provider: 'copilot' };
  }

  const apiKey = resolveApiKey(cfg.id, requestApiKey);
  if (!apiKey) {
    const err = new Error(`${cfg.name} is not connected yet. Add an API key in AI Assistant settings.`);
    err.status = 401;
    throw err;
  }

  if (cfg.id === 'gemini') {
    return callGemini({ apiKey, model, systemPrompt, history, userMessage, maxOutputTokens });
  }

  if (cfg.id === 'anthropic') {
    return callAnthropic({ apiKey, model, systemPrompt, history, userMessage, maxTokens: maxOutputTokens });
  }

  return callOpenAICompatible({
    providerId: cfg.id,
    apiKey,
    model,
    systemPrompt,
    history,
    userMessage,
    maxTokens: maxOutputTokens,
  });
}

export async function testProviderConnection({ providerId, apiKey, model }) {
  const cfg = getProviderConfig(providerId);
  if (!cfg) {
    return { success: false, status: 400, error: `Unsupported AI provider: ${providerId}` };
  }

  const startedAt = Date.now();
  let effectiveKey = '';
  try {
    if (cfg.id === 'copilot') {
      const available = await isCopilotAvailable();
      if (!available) {
        return {
          success: false,
          status: 503,
          error: 'GitHub Copilot CLI is not authenticated. Run "copilot login" in your terminal and try again.',
        };
      }
      return {
        success: true,
        provider: 'copilot',
        model: model || cfg.defaultModel,
        latencyMs: Date.now() - startedAt,
        source: 'server',
      };
    }

    effectiveKey = resolveApiKey(cfg.id, apiKey);
    if (!effectiveKey) {
      return {
        success: false,
        status: 400,
        error: `Please enter your ${cfg.name} API key first.`,
      };
    }

    const source = apiKey && apiKey.trim() ? 'browser' : 'server';
    const result = await dispatchAIChat({
      providerId: cfg.id,
      apiKey: effectiveKey,
      model,
      systemPrompt: 'Reply with OK only.',
      history: [],
      userMessage: 'Connection test. Reply with OK.',
      maxOutputTokens: 16,
    });

    return {
      success: true,
      provider: result.provider,
      model: result.model,
      latencyMs: Date.now() - startedAt,
      source,
    };
  } catch (err) {
    return {
      success: false,
      status: err.status || 502,
      error: sanitizeErrorText(err.message, effectiveKey || apiKey),
      latencyMs: Date.now() - startedAt,
    };
  }
}
