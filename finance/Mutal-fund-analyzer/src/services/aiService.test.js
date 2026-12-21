import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  normalizeBridgeUrl,
  createAIRequestPayload,
  testCopilotBridge,
  sendAIMessage,
} from './aiService';

describe('aiService — Spec SR-5 / FR-4 / FR-7', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('normalizeBridgeUrl', () => {
    it('accepts valid http/https URLs and strips trailing slashes', () => {
      expect(normalizeBridgeUrl('http://127.0.0.1:3010/')).toBe('http://127.0.0.1:3010');
      expect(normalizeBridgeUrl('  https://bridge.example.com/sub///  ')).toBe('https://bridge.example.com/sub');
    });

    it('rejects non-http(s) protocols and malformed URLs', () => {
      expect(normalizeBridgeUrl('javascript:alert(1)')).toBe('');
      expect(normalizeBridgeUrl('file:///etc/passwd')).toBe('');
      expect(normalizeBridgeUrl('ftp://127.0.0.1:3010')).toBe('');
      expect(normalizeBridgeUrl('not a url')).toBe('');
      expect(normalizeBridgeUrl('')).toBe('');
    });
  });

  describe('createAIRequestPayload', () => {
    it('includes provider, model, mode, pageId, pageName, and serialized context', () => {
      const payload = createAIRequestPayload({
        message: 'Compare Sharpe ratios',
        context: { fund: 'SBI Bluechip' },
        history: [{ role: 'user', text: 'hi' }],
        model: 'gpt-4o-mini',
        provider: 'openai',
        mode: 'act',
        pageId: 'compare',
        pageName: 'Compare',
      });
      expect(payload.provider).toBe('openai');
      expect(payload.model).toBe('gpt-4o-mini');
      expect(payload.mode).toBe('act');
      expect(payload.pageId).toBe('compare');
      expect(payload.pageName).toBe('Compare');
      expect(payload.contextData).toEqual({ fund: 'SBI Bluechip' });
      expect(typeof payload.context).toBe('string');
    });
  });

  describe('testCopilotBridge', () => {
    it('rejects invalid URL and missing token before making a network call', async () => {
      const fetchSpy = vi.spyOn(globalThis, 'fetch');
      await expect(testCopilotBridge({ bridgeUrl: 'javascript:alert(1)', bridgeToken: 'abc' }))
        .rejects.toThrow(/valid bridge URL/i);
      await expect(testCopilotBridge({ bridgeUrl: 'http://127.0.0.1:3010', bridgeToken: '   ' }))
        .rejects.toThrow(/Bridge Token/i);
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('calls /api/copilot/models with x-bridge-token and returns normalized bridgeUrl', async () => {
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          success: true,
          provider: 'copilot',
          source: 'bridge',
          models: [{ id: 'auto', name: 'Auto', badge: 'CLI' }],
        }),
      });

      const res = await testCopilotBridge({
        bridgeUrl: 'http://127.0.0.1:3010/',
        bridgeToken: ' secret-tok ',
      });

      expect(fetchSpy).toHaveBeenCalledWith('http://127.0.0.1:3010/api/copilot/models', {
        method: 'GET',
        headers: { 'x-bridge-token': 'secret-tok' },
      });
      expect(res.bridgeUrl).toBe('http://127.0.0.1:3010');
      expect(res.models).toHaveLength(1);
    });
  });

  describe('sendAIMessage routing', () => {
    it('routes directly to the local Copilot CLI bridge with x-bridge-token when configured', async () => {
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: true, reply: 'Hello from local CLI' }),
      });

      const reply = await sendAIMessage('Hi', '', [], 'auto', {
        provider: 'copilot',
        bridgeUrl: 'http://127.0.0.1:3010/',
        bridgeToken: 'bridge-xyz',
      });

      expect(reply).toBe('Hello from local CLI');
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      const [url, init] = fetchSpy.mock.calls[0];
      expect(url).toBe('http://127.0.0.1:3010/api/copilot/chat');
      expect(init.headers['x-bridge-token']).toBe('bridge-xyz');
    });

    it('routes cloud providers through /api/ai/chat with x-ai-api-key header', async () => {
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: true, reply: 'Hello from Gemini' }),
      });

      const reply = await sendAIMessage('Analyze NAV', '', [], 'gemini-2.5-flash', {
        provider: 'gemini',
        apiKey: 'AIza-demo-key',
      });

      expect(reply).toBe('Hello from Gemini');
      const [url, init] = fetchSpy.mock.calls[0];
      expect(url).toBe('/api/ai/chat');
      expect(init.headers['x-ai-api-key']).toBe('AIza-demo-key');
      const body = JSON.parse(init.body);
      expect(body.provider).toBe('gemini');
      expect(body.model).toBe('gemini-2.5-flash');
    });

    it('does not leak bridge token to /api/ai/chat if bridgeUrl is invalid', async () => {
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: true, reply: 'Proxy reply' }),
      });

      await sendAIMessage('Hi', '', [], 'auto', {
        provider: 'copilot',
        bridgeUrl: 'javascript:alert(1)',
        bridgeToken: 'should-not-leak',
      });

      const [url, init] = fetchSpy.mock.calls[0];
      expect(url).toBe('/api/ai/chat');
      expect(init.headers['x-bridge-token']).toBeUndefined();
    });
  });
});
