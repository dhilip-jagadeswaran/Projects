import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { AssistantProvider, useAssistant } from './AssistantContext';

vi.mock('../services/aiService', () => ({
  fetchAIProviders: vi.fn().mockResolvedValue({ success: false }),
}));

function wrapper({ children }) {
  return <AssistantProvider>{children}</AssistantProvider>;
}

describe('AssistantContext', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('starts disabled and disconnected with no stored settings', async () => {
    const { result } = renderHook(() => useAssistant(), { wrapper });
    await waitFor(() => expect(result.current.loadingProviders).toBe(false));
    expect(result.current.enabled).toBe(false);
    expect(result.current.isConnected).toBe(false);
    expect(result.current.activeProviderId).toBe('gemini');
    expect(result.current.providers.length).toBeGreaterThanOrEqual(6);
  });

  it('requests redirect to /assistant when toggled ON without a connected provider', async () => {
    const { result } = renderHook(() => useAssistant(), { wrapper });
    await waitFor(() => expect(result.current.loadingProviders).toBe(false));
    let outcome;
    act(() => {
      outcome = result.current.toggleAssistant();
    });
    expect(outcome).toEqual({ enabled: true, shouldRedirect: true });
    expect(result.current.enabled).toBe(true);
  });

  it('connects a provider, persists settings, and skips redirect on subsequent toggle ON', async () => {
    const { result } = renderHook(() => useAssistant(), { wrapper });
    await waitFor(() => expect(result.current.loadingProviders).toBe(false));

    act(() => {
      result.current.saveProviderConnection({
        providerId: 'openai',
        apiKey: 'sk-test-1234',
        model: 'gpt-4o-mini',
        source: 'browser',
        latencyMs: 120,
      });
    });

    expect(result.current.enabled).toBe(true);
    expect(result.current.isConnected).toBe(true);
    expect(result.current.activeProviderId).toBe('openai');
    expect(result.current.activeApiKey).toBe('sk-test-1234');
    expect(result.current.activeModel.id).toBe('gpt-4o-mini');

    // Turn off, then back on — should NOT redirect now
    act(() => {
      result.current.toggleAssistant();
    });
    expect(result.current.enabled).toBe(false);

    let onAgain;
    act(() => {
      onAgain = result.current.toggleAssistant();
    });
    expect(onAgain).toEqual({ enabled: true, shouldRedirect: false });
  });

  it('disconnects a provider and clears its saved key', async () => {
    const { result } = renderHook(() => useAssistant(), { wrapper });
    await waitFor(() => expect(result.current.loadingProviders).toBe(false));

    act(() => {
      result.current.saveProviderConnection({
        providerId: 'groq',
        apiKey: 'gsk_test_key',
        model: 'llama-3.3-70b-versatile',
        source: 'browser',
      });
    });
    expect(result.current.isConnected).toBe(true);

    act(() => {
      result.current.disconnectProvider('groq');
    });
    expect(result.current.isConnected).toBe(false);
    expect(result.current.activeApiKey).toBe('');
  });

  it('connects and disconnects the local Copilot CLI bridge', async () => {
    const { result } = renderHook(() => useAssistant(), { wrapper });
    await waitFor(() => expect(result.current.loadingProviders).toBe(false));

    act(() => {
      result.current.saveBridgeConnection({
        bridgeUrl: 'http://127.0.0.1:3010',
        bridgeToken: 'bridge-secret-token',
        models: [{ id: 'gpt-4.1', name: 'GPT-4.1', badge: 'CLI' }],
        model: 'gpt-4.1',
        latencyMs: 42,
      });
    });

    expect(result.current.enabled).toBe(true);
    expect(result.current.isConnected).toBe(true);
    expect(result.current.activeProviderId).toBe('copilot');
    expect(result.current.activeProvider.connectionSource).toBe('bridge');
    expect(result.current.activeModel.id).toBe('gpt-4.1');
    expect(result.current.bridgeConfig.token).toBe('bridge-secret-token');

    act(() => {
      result.current.disconnectProvider('copilot');
    });
    expect(result.current.isConnected).toBe(false);
    expect(result.current.bridgeConfig.token).toBe('');
  });

  it('recovers gracefully from corrupt localStorage', async () => {
    localStorage.setItem('fundlens_assistant_settings', '{invalid-json!!!');
    const { result } = renderHook(() => useAssistant(), { wrapper });
    await waitFor(() => expect(result.current.loadingProviders).toBe(false));
    expect(result.current.enabled).toBe(false);
    expect(result.current.isConnected).toBe(false);
    expect(result.current.activeProviderId).toBe('gemini');
  });
});
