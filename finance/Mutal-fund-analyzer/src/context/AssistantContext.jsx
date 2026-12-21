import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { fetchAIProviders } from '../services/aiService';

const STORAGE_KEY = 'fundlens_assistant_settings';

export const DEFAULT_PROVIDERS = [
  {
    id: 'gemini',
    name: 'Google Gemini',
    shortName: 'Gemini',
    tagline: 'Fast, generous free tier for mutual fund analysis',
    authType: 'apikey',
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
    serverConfigured: false,
  },
  {
    id: 'openai',
    name: 'OpenAI',
    shortName: 'OpenAI',
    tagline: 'GPT-4o & GPT-4.1 models via OpenAI API',
    authType: 'apikey',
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
    serverConfigured: false,
  },
  {
    id: 'anthropic',
    name: 'Anthropic Claude',
    shortName: 'Claude',
    tagline: 'Clear, structured financial reasoning with Claude',
    authType: 'apikey',
    keyPlaceholder: 'sk-ant-...',
    portalUrl: 'https://console.anthropic.com/settings/keys',
    portalLabel: 'Get Anthropic API Key',
    webChatUrl: 'https://claude.ai/',
    defaultModel: 'claude-3-5-haiku-latest',
    models: [
      { id: 'claude-3-5-haiku-latest', name: 'Claude 3.5 Haiku', badge: 'Fast' },
      { id: 'claude-sonnet-4-20250514', name: 'Claude Sonnet 4', badge: 'Smart' },
    ],
    serverConfigured: false,
  },
  {
    id: 'groq',
    name: 'Groq',
    shortName: 'Groq',
    tagline: 'Ultra-low-latency Llama models with free tier',
    authType: 'apikey',
    keyPlaceholder: 'gsk_...',
    portalUrl: 'https://console.groq.com/keys',
    portalLabel: 'Get Groq API Key',
    webChatUrl: 'https://groq.com/',
    defaultModel: 'llama-3.3-70b-versatile',
    models: [
      { id: 'llama-3.3-70b-versatile', name: 'Llama 3.3 70B', badge: 'Fast' },
      { id: 'llama-3.1-8b-instant', name: 'Llama 3.1 8B Instant', badge: 'Ultra Fast' },
    ],
    serverConfigured: false,
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    shortName: 'OpenRouter',
    tagline: 'One key to switch between Gemini, GPT, Claude & Llama',
    authType: 'apikey',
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
    serverConfigured: false,
  },
  {
    id: 'copilot',
    name: 'GitHub Copilot CLI',
    shortName: 'Copilot',
    tagline: 'Connect locally via authenticated GitHub Copilot CLI',
    authType: 'cli',
    keyPlaceholder: '',
    portalUrl: 'https://github.com/features/copilot',
    portalLabel: 'GitHub Copilot Info',
    webChatUrl: 'https://github.com/copilot',
    defaultModel: 'copilot-default',
    models: [
      { id: 'copilot-default', name: 'Copilot Default', badge: 'CLI' },
    ],
    serverConfigured: false,
  },
];

const DEFAULT_BRIDGE = {
  url: 'http://127.0.0.1:3010',
  token: '',
  models: [],
};

const DEFAULT_STATE = {
  enabled: false,
  activeProviderId: 'gemini',
  apiKeys: {},
  selectedModels: {},
  connections: {},
  bridge: DEFAULT_BRIDGE,
};

function loadInitialSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw);
    const savedBridge = parsed.bridge && typeof parsed.bridge === 'object' ? parsed.bridge : {};
    return {
      enabled: Boolean(parsed.enabled),
      activeProviderId: typeof parsed.activeProviderId === 'string' ? parsed.activeProviderId : 'gemini',
      apiKeys: parsed.apiKeys && typeof parsed.apiKeys === 'object' ? parsed.apiKeys : {},
      selectedModels: parsed.selectedModels && typeof parsed.selectedModels === 'object' ? parsed.selectedModels : {},
      connections: parsed.connections && typeof parsed.connections === 'object' ? parsed.connections : {},
      bridge: {
        url: typeof savedBridge.url === 'string' && savedBridge.url.trim() ? savedBridge.url.trim() : DEFAULT_BRIDGE.url,
        token: typeof savedBridge.token === 'string' ? savedBridge.token : '',
        models: Array.isArray(savedBridge.models) ? savedBridge.models : [],
      },
    };
  } catch {
    return DEFAULT_STATE;
  }
}

const AssistantContext = createContext(null);

export function useAssistant() {
  const ctx = useContext(AssistantContext);
  if (!ctx) {
    throw new Error('useAssistant must be used within an AssistantProvider');
  }
  return ctx;
}

export function AssistantProvider({ children }) {
  const [settings, setSettings] = useState(() => loadInitialSettings());
  const [serverProviders, setServerProviders] = useState(DEFAULT_PROVIDERS);
  const [loadingProviders, setLoadingProviders] = useState(false);

  // Persist user settings in localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage quota errors
    }
  }, [settings]);

  const refreshProviders = useCallback(async () => {
    setLoadingProviders(true);
    try {
      const data = await fetchAIProviders();
      if (data?.success && Array.isArray(data.providers) && data.providers.length > 0) {
        setServerProviders(data.providers);
      }
    } catch {
      // Keep fallback metadata when backend is unreachable
    } finally {
      setLoadingProviders(false);
    }
  }, []);

  useEffect(() => {
    refreshProviders();
  }, [refreshProviders]);

  const providers = useMemo(() => {
    return serverProviders.map((provider) => {
      const rawKey = settings.apiKeys[provider.id];
      const localKey = typeof rawKey === 'string' ? rawKey.trim() : '';
      const conn = settings.connections[provider.id];
      const hasLocalKey = Boolean(localKey);
      const isServerReady = Boolean(provider.serverConfigured);
      const isBridgeReady =
        provider.id === 'copilot' &&
        conn?.source === 'bridge' &&
        Boolean(settings.bridge?.url?.trim()) &&
        Boolean(settings.bridge?.token?.trim());

      const models =
        provider.id === 'copilot' && isBridgeReady && settings.bridge.models.length > 0
          ? settings.bridge.models
          : provider.models;

      const isConnected =
        conn?.connected === true && (isBridgeReady || hasLocalKey || isServerReady);

      const selectedModelId = settings.selectedModels[provider.id] || conn?.model || provider.defaultModel;
      const selectedModel = models.find(m => m.id === selectedModelId) || models[0];
      const connectionSource = isConnected
        ? (isBridgeReady ? 'bridge' : hasLocalKey ? 'browser' : 'server')
        : null;

      return {
        ...provider,
        models,
        hasLocalKey,
        isConnected,
        connectionSource,
        connectionLatencyMs: conn?.latencyMs ?? null,
        testedAt: conn?.testedAt ?? null,
        selectedModelId: selectedModel?.id || provider.defaultModel,
        selectedModel,
      };
    });
  }, [serverProviders, settings.apiKeys, settings.connections, settings.selectedModels, settings.bridge]);

  const activeProvider = useMemo(() => {
    return providers.find(p => p.id === settings.activeProviderId) || providers[0] || DEFAULT_PROVIDERS[0];
  }, [providers, settings.activeProviderId]);

  const connectedProviders = useMemo(() => {
    return providers.filter(p => p.isConnected);
  }, [providers]);

  const isConnected = Boolean(activeProvider?.isConnected);
  const activeApiKey = settings.apiKeys[activeProvider?.id] || '';
  const activeModel = activeProvider?.selectedModel || { id: 'gemini-2.5-flash', name: 'Gemini 2.5 Flash', badge: 'Fast' };

  const enableAssistant = useCallback(() => {
    setSettings(prev => ({ ...prev, enabled: true }));
  }, []);

  const disableAssistant = useCallback(() => {
    setSettings(prev => ({ ...prev, enabled: false }));
  }, []);

  const toggleAssistant = useCallback(() => {
    if (settings.enabled) {
      setSettings(prev => ({ ...prev, enabled: false }));
      return { enabled: false, shouldRedirect: false };
    }
    setSettings(prev => ({ ...prev, enabled: true }));
    return { enabled: true, shouldRedirect: !isConnected };
  }, [settings.enabled, isConnected]);

  const setActiveProvider = useCallback((providerId) => {
    setSettings(prev => ({ ...prev, activeProviderId: providerId }));
  }, []);

  const setProviderModel = useCallback((providerId, modelId) => {
    setSettings(prev => ({
      ...prev,
      selectedModels: { ...prev.selectedModels, [providerId]: modelId },
    }));
  }, []);

  const saveProviderConnection = useCallback(({ providerId, apiKey, model, source, latencyMs }) => {
    setSettings(prev => {
      const nextKeys = { ...prev.apiKeys };
      const effectiveSource = source || (typeof apiKey === 'string' && apiKey.trim() ? 'browser' : 'server');
      if (effectiveSource === 'server' || apiKey === '') {
        delete nextKeys[providerId];
      } else if (typeof apiKey === 'string' && apiKey.trim()) {
        nextKeys[providerId] = apiKey.trim();
      }
      const nextModels = model
        ? { ...prev.selectedModels, [providerId]: model }
        : prev.selectedModels;

      return {
        ...prev,
        enabled: true,
        activeProviderId: providerId,
        apiKeys: nextKeys,
        selectedModels: nextModels,
        connections: {
          ...prev.connections,
          [providerId]: {
            connected: true,
            source: effectiveSource,
            model: model || prev.selectedModels[providerId] || null,
            latencyMs: latencyMs ?? null,
            testedAt: new Date().toISOString(),
          },
        },
      };
    });
  }, []);

  const saveBridgeConnection = useCallback(({ bridgeUrl, bridgeToken, models = [], model, latencyMs }) => {
    setSettings(prev => {
      const nextModel = model || models[0]?.id || prev.selectedModels.copilot || 'copilot-default';
      return {
        ...prev,
        enabled: true,
        activeProviderId: 'copilot',
        bridge: {
          url: String(bridgeUrl || '').trim(),
          token: String(bridgeToken || '').trim(),
          models: Array.isArray(models) ? models : [],
        },
        selectedModels: { ...prev.selectedModels, copilot: nextModel },
        connections: {
          ...prev.connections,
          copilot: {
            connected: true,
            source: 'bridge',
            model: nextModel,
            latencyMs: latencyMs ?? null,
            testedAt: new Date().toISOString(),
          },
        },
      };
    });
  }, []);

  const disconnectProvider = useCallback((providerId) => {
    setSettings(prev => {
      const nextKeys = { ...prev.apiKeys };
      delete nextKeys[providerId];
      const nextConnections = { ...prev.connections };
      delete nextConnections[providerId];
      const nextBridge = providerId === 'copilot'
        ? { ...prev.bridge, token: '', models: [] }
        : prev.bridge;
      return {
        ...prev,
        apiKeys: nextKeys,
        connections: nextConnections,
        bridge: nextBridge,
      };
    });
  }, []);

  const value = useMemo(() => ({
    enabled: settings.enabled,
    providers,
    connectedProviders,
    activeProviderId: activeProvider?.id || 'gemini',
    activeProvider,
    activeApiKey,
    activeModel,
    apiKeys: settings.apiKeys,
    bridgeConfig: settings.bridge,
    isConnected,
    loadingProviders,
    refreshProviders,
    enableAssistant,
    disableAssistant,
    toggleAssistant,
    setActiveProvider,
    setProviderModel,
    saveProviderConnection,
    saveBridgeConnection,
    disconnectProvider,
  }), [
    settings.enabled,
    settings.apiKeys,
    settings.bridge,
    providers,
    connectedProviders,
    activeProvider,
    activeApiKey,
    activeModel,
    isConnected,
    loadingProviders,
    refreshProviders,
    enableAssistant,
    disableAssistant,
    toggleAssistant,
    setActiveProvider,
    setProviderModel,
    saveProviderConnection,
    saveBridgeConnection,
    disconnectProvider,
  ]);

  return (
    <AssistantContext.Provider value={value}>
      {children}
    </AssistantContext.Provider>
  );
}
