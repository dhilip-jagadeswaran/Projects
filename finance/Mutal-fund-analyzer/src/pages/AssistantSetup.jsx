import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Sparkles,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Eye,
  EyeOff,
  ArrowLeft,
  Power,
  RefreshCw,
  ShieldCheck,
  Terminal,
  Trash2,
  Plug,
  Cpu,
  Globe,
  Copy,
  Check,
  Laptop,
} from 'lucide-react';
import { useAssistant } from '../context/AssistantContext';
import { testAIProviderConnection, testCopilotBridge } from '../services/aiService';
import usePageTitle from '../hooks/usePageTitle';

const PROVIDER_ACCENTS = {
  gemini: { ring: 'border-accent-blue/40', bg: 'bg-accent-blue/10', text: 'text-accent-blue' },
  openai: { ring: 'border-accent-teal/40', bg: 'bg-accent-teal/10', text: 'text-accent-teal' },
  anthropic: { ring: 'border-accent-amber/40', bg: 'bg-accent-amber/10', text: 'text-accent-amber' },
  groq: { ring: 'border-metric-poor/40', bg: 'bg-metric-poor/10', text: 'text-metric-poor' },
  openrouter: { ring: 'border-accent-indigo/40', bg: 'bg-accent-indigo/10', text: 'text-accent-indigo' },
  copilot: { ring: 'border-accent-cyan/40', bg: 'bg-accent-cyan/10', text: 'text-accent-cyan' },
};

function isSafeReturnPath(path) {
  return typeof path === 'string' && path.startsWith('/') && !path.startsWith('//') && path !== '/assistant';
}

export default function AssistantSetup() {
  usePageTitle('AI Assistant & Providers');
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const returnToParam = searchParams.get('from');
  const returnTo = isSafeReturnPath(returnToParam) ? returnToParam : '/';

  const {
    enabled,
    providers,
    activeProviderId,
    activeProvider,
    apiKeys,
    bridgeConfig,
    isConnected,
    loadingProviders,
    refreshProviders,
    enableAssistant,
    disableAssistant,
    setActiveProvider,
    setProviderModel,
    saveProviderConnection,
    saveBridgeConnection,
    disconnectProvider,
  } = useAssistant();

  const [draftKeys, setDraftKeys] = useState({});
  const [showKey, setShowKey] = useState({});
  const [testingId, setTestingId] = useState(null);
  const [testingBridge, setTestingBridge] = useState(false);
  const [bridgeUrlDraft, setBridgeUrlDraft] = useState(bridgeConfig?.url || 'http://127.0.0.1:3010');
  const [bridgeTokenDraft, setBridgeTokenDraft] = useState(bridgeConfig?.token || '');
  const [showBridgeToken, setShowBridgeToken] = useState(false);
  const [showBridgePanel, setShowBridgePanel] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [feedback, setFeedback] = useState({});

  useEffect(() => {
    refreshProviders();
  }, [refreshProviders]);

  const getKeyValue = (providerId) => {
    if (Object.prototype.hasOwnProperty.call(draftKeys, providerId)) {
      return draftKeys[providerId];
    }
    return apiKeys[providerId] || '';
  };

  const handleTestAndConnect = async (provider, { useServerKey = false } = {}) => {
    const submittedKey = useServerKey ? '' : getKeyValue(provider.id).trim();
    const model = provider.selectedModelId || provider.defaultModel;

    if (provider.authType === 'apikey' && !submittedKey && !provider.serverConfigured) {
      setFeedback(prev => ({
        ...prev,
        [provider.id]: { type: 'error', message: `Enter your ${provider.shortName} API key or click "${provider.portalLabel}" to create one.` },
      }));
      return;
    }

    setTestingId(provider.id);
    setFeedback(prev => ({ ...prev, [provider.id]: null }));

    try {
      const result = await testAIProviderConnection({
        provider: provider.id,
        apiKey: submittedKey,
        model,
      });

      saveProviderConnection({
        providerId: provider.id,
        apiKey: useServerKey ? undefined : submittedKey,
        model: result.model || model,
        source: result.source || (submittedKey ? 'browser' : 'server'),
        latencyMs: result.latencyMs,
      });

      setDraftKeys(prev => {
        const next = { ...prev };
        delete next[provider.id];
        return next;
      });

      setFeedback(prev => ({
        ...prev,
        [provider.id]: {
          type: 'success',
          message: `Connected via ${result.source === 'server' ? 'server config' : 'your API key'} (${result.latencyMs ?? 0}ms).`,
        },
      }));
    } catch (err) {
      setFeedback(prev => ({
        ...prev,
        [provider.id]: { type: 'error', message: err.message || 'Connection failed.' },
      }));
    } finally {
      setTestingId(null);
    }
  };

  const handleDisconnect = (providerId) => {
    disconnectProvider(providerId);
    setDraftKeys(prev => {
      const next = { ...prev };
      delete next[providerId];
      return next;
    });
    if (providerId === 'copilot') {
      setBridgeTokenDraft('');
    }
    setFeedback(prev => ({
      ...prev,
      [providerId]: { type: 'info', message: 'Disconnected and removed local credentials.' },
    }));
  };

  const handleConnectBridge = async (provider) => {
    setTestingBridge(true);
    setFeedback(prev => ({ ...prev, copilot: null }));
    try {
      const result = await testCopilotBridge({
        bridgeUrl: bridgeUrlDraft,
        bridgeToken: bridgeTokenDraft,
      });

      const discoveredModels = Array.isArray(result.models) && result.models.length > 0
        ? result.models
        : provider.models;
      const chosenModel = discoveredModels.some(m => m.id === provider.selectedModelId)
        ? provider.selectedModelId
        : discoveredModels[0]?.id;

      saveBridgeConnection({
        bridgeUrl: result.bridgeUrl,
        bridgeToken: bridgeTokenDraft.trim(),
        models: discoveredModels,
        model: chosenModel,
        latencyMs: result.latencyMs,
      });
      setBridgeUrlDraft(result.bridgeUrl);

      setFeedback(prev => ({
        ...prev,
        copilot: {
          type: 'success',
          message: `Connected to your local Copilot Bridge (${discoveredModels.length} models, ${result.latencyMs ?? 0}ms). Works even when hosted on Render!`,
        },
      }));
    } catch (err) {
      setFeedback(prev => ({
        ...prev,
        copilot: { type: 'error', message: err.message || 'Could not connect to local Copilot Bridge.' },
      }));
    } finally {
      setTestingBridge(false);
    }
  };

  const handleCopyBridgeCmd = async () => {
    try {
      await navigator.clipboard.writeText('npm run bridge');
      setCopiedCmd(true);
      setTimeout(() => setCopiedCmd(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleMasterToggle = () => {
    if (enabled) disableAssistant();
    else enableAssistant();
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
        <div>
          <Link
            to={returnTo}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-text-muted hover:text-accent-amber transition-colors mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to {returnTo === '/' ? 'Discover' : returnTo}
          </Link>
          <h1 className="text-2xl sm:text-3xl font-bold text-text-highlight flex items-center gap-2.5">
            <Sparkles className="w-7 h-7 text-accent-amber" />
            AI Assistant & Providers
          </h1>
          <p className="text-sm text-text-secondary mt-1">
            Toggle FundLens AI on or off and connect the provider you want to power your analysis chat.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={refreshProviders}
            disabled={loadingProviders}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-bg-card border border-border text-text-secondary hover:text-text-primary hover:border-border-hover transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingProviders ? 'animate-spin' : ''}`} />
            Refresh Status
          </button>
          {enabled && isConnected && (
            <button
              type="button"
              onClick={() => navigate(returnTo)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-accent-amber text-bg-primary hover:bg-accent-amber-dim transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Continue to App
            </button>
          )}
        </div>
      </div>

      {/* Master Toggle Card */}
      <div className={`glass-card p-5 sm:p-6 mb-6 border ${enabled ? 'border-accent-amber/30' : 'border-border'}`}>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${enabled ? 'bg-accent-amber/20 text-accent-amber' : 'bg-bg-surface text-text-muted'}`}>
              <Power className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-bold text-text-highlight">
                  FundLens AI Assistant is {enabled ? 'ON' : 'OFF'}
                </h2>
                {enabled && isConnected && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-accent-green/15 text-accent-green border border-accent-green/30">
                    <CheckCircle2 className="w-3 h-3" />
                    Connected · {activeProvider?.shortName}
                  </span>
                )}
                {enabled && !isConnected && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-accent-amber/15 text-accent-amber border border-accent-amber/30">
                    <AlertCircle className="w-3 h-3" />
                    Choose & connect a provider below
                  </span>
                )}
                {!enabled && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-bg-surface text-text-muted border border-border">
                    Hidden across all pages
                  </span>
                )}
              </div>
              <p className="text-xs text-text-secondary mt-1">
                {enabled
                  ? isConnected
                    ? `Using ${activeProvider?.name} (${activeProvider?.selectedModel?.name || activeProvider?.defaultModel}). Switch providers anytime below.`
                    : 'Pick any provider below to get a key, test the connection, and start chatting inside FundLens.'
                  : 'Turn on the assistant to connect a provider and unlock the in-app analysis chat.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            aria-label="Toggle AI Assistant"
            onClick={handleMasterToggle}
            className={`relative inline-flex h-8 w-16 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
              enabled
                ? 'bg-accent-amber border-accent-amber'
                : 'bg-bg-input border-border'
            }`}
          >
            <span
              className={`inline-block h-6 w-6 rounded-full bg-white shadow transform transition-transform ${
                enabled ? 'translate-x-9' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        <div className="mt-4 pt-4 border-t border-border/50 flex items-center gap-2 text-[11px] text-text-muted">
          <ShieldCheck className="w-4 h-4 text-accent-teal shrink-0" />
          <span>
            API keys you paste here are saved only in your browser&apos;s <code className="text-text-secondary">localStorage</code> and sent per request via the <code className="text-text-secondary">x-ai-api-key</code> header to the local FundLens proxy (never written to disk or logged).
          </span>
        </div>
      </div>

      {/* Providers Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
        {providers.map((provider) => {
          const accent = PROVIDER_ACCENTS[provider.id] || PROVIDER_ACCENTS.gemini;
          const isActive = activeProviderId === provider.id && provider.isConnected;
          const isTesting = testingId === provider.id;
          const statusMsg = feedback[provider.id];
          const keyVisible = Boolean(showKey[provider.id]);
          const keyValue = getKeyValue(provider.id);

          return (
            <div
              key={provider.id}
              className={`rounded-2xl p-5 bg-bg-card/80 border transition-all flex flex-col ${
                isActive
                  ? `${accent.ring} shadow-lg shadow-black/30`
                  : 'border-border hover:border-border-hover'
              }`}
            >
              {/* Card Header */}
              <div className="flex items-start justify-between gap-3 mb-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${accent.bg} ${accent.text}`}>
                    {provider.authType === 'cli' ? <Terminal className="w-5 h-5" /> : <Cpu className="w-5 h-5" />}
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-text-highlight truncate">{provider.name}</h3>
                    <p className="text-[11px] text-text-secondary line-clamp-1">{provider.tagline}</p>
                  </div>
                </div>

                <div className="flex flex-col items-end gap-1 shrink-0">
                  {isActive && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-accent-green/15 text-accent-green border border-accent-green/30">
                      ACTIVE
                    </span>
                  )}
                  {!isActive && provider.isConnected && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-accent-teal/15 text-accent-teal border border-accent-teal/30">
                      CONNECTED
                    </span>
                  )}
                  {provider.serverConfigured && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-bg-surface text-accent-teal border border-border">
                      {provider.authType === 'cli' ? 'CLI Ready' : 'Server Key Ready'}
                    </span>
                  )}
                  {provider.connectionSource === 'bridge' && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-accent-cyan/15 text-accent-cyan border border-accent-cyan/30">
                      Local Bridge
                    </span>
                  )}
                </div>
              </div>

              {/* Redirect to Provider Portal */}
              <a
                href={provider.portalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mb-3 inline-flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold bg-bg-surface border border-border text-text-primary hover:border-accent-amber/40 hover:text-accent-amber transition-colors"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Plug className="w-3.5 h-3.5" />
                  {provider.portalLabel}
                </span>
                <ExternalLink className="w-3.5 h-3.5 opacity-75" />
              </a>

              {/* Credentials Input */}
              {provider.authType === 'apikey' ? (
                <div className="mb-3">
                  <label className="block text-[11px] font-medium text-text-muted mb-1">
                    API Key {provider.serverConfigured ? '(optional — overrides server key)' : ''}
                  </label>
                  <div className="relative">
                    <input
                      type={keyVisible ? 'text' : 'password'}
                      value={keyValue}
                      onChange={(e) => setDraftKeys(prev => ({ ...prev, [provider.id]: e.target.value }))}
                      placeholder={provider.keyPlaceholder}
                      autoComplete="off"
                      spellCheck={false}
                      className="w-full bg-bg-input border border-border rounded-xl pl-3 pr-9 py-2 text-xs text-text-primary placeholder:text-text-muted outline-none focus:border-accent-amber/50"
                    />
                    <button
                      type="button"
                      onClick={() => setShowKey(prev => ({ ...prev, [provider.id]: !prev[provider.id] }))}
                      aria-label={keyVisible ? 'Hide API key' : 'Show API key'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary"
                    >
                      {keyVisible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mb-3 space-y-2.5">
                  <div className="px-3 py-2.5 rounded-xl bg-bg-input border border-border text-[11px] text-text-secondary">
                    {provider.serverConfigured ? (
                      <span className="text-accent-green">
                        Authenticated GitHub Copilot CLI detected on this server — click <strong className="text-text-highlight">{provider.isConnected ? 'Re-test & Save' : 'Test & Connect'}</strong> below to use it directly (no bridge token needed here).
                      </span>
                    ) : (
                      <span>
                        Copilot CLI is not available on this server. Use the <strong className="text-text-primary">Local CLI Bridge</strong> below so this cloud-hosted app talks straight to your PC.
                      </span>
                    )}
                  </div>

                  {/* Local CLI Bridge (auto-collapsed when server CLI is already ready) */}
                  {provider.serverConfigured && provider.connectionSource !== 'bridge' && !showBridgePanel ? (
                    <button
                      type="button"
                      onClick={() => setShowBridgePanel(true)}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-bg-surface/40 border border-dashed border-accent-cyan/30 text-[11px] font-medium text-accent-cyan hover:bg-accent-cyan/10 transition-colors"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Laptop className="w-3.5 h-3.5" />
                        Configure Local CLI Bridge (only needed for Render / Cloud)
                      </span>
                      <span className="text-[10px] opacity-80">Show</span>
                    </button>
                  ) : (
                    <div className="p-3 rounded-xl bg-bg-surface/60 border border-accent-cyan/25 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-accent-cyan">
                          <Laptop className="w-3.5 h-3.5" />
                          Local CLI Bridge (for Render / Cloud)
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={handleCopyBridgeCmd}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-bg-input border border-border text-text-secondary hover:text-accent-amber transition-colors"
                            title="Copy command"
                          >
                            {copiedCmd ? <Check className="w-3 h-3 text-accent-green" /> : <Copy className="w-3 h-3" />}
                            npm run bridge
                          </button>
                          {provider.serverConfigured && provider.connectionSource !== 'bridge' && (
                            <button
                              type="button"
                              onClick={() => setShowBridgePanel(false)}
                              className="text-[10px] text-text-muted hover:text-text-primary px-1"
                            >
                              Hide
                            </button>
                          )}
                        </div>
                      </div>

                      <p className="text-[10px] text-text-muted leading-relaxed">
                        Only needed when FundLens is hosted in the cloud (e.g. Render). Run <code className="text-text-secondary">npm run bridge</code> on your PC, then paste the printed token below.
                      </p>

                      <div className="grid grid-cols-1 gap-2">
                        <div>
                          <label className="block text-[10px] font-medium text-text-muted mb-0.5">
                            Bridge URL
                          </label>
                          <input
                            type="url"
                            value={bridgeUrlDraft}
                            onChange={(e) => setBridgeUrlDraft(e.target.value)}
                            placeholder="http://127.0.0.1:3010"
                            spellCheck={false}
                            className="w-full bg-bg-input border border-border rounded-lg px-2.5 py-1.5 text-xs text-text-primary placeholder:text-text-muted outline-none focus:border-accent-cyan/50"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-medium text-text-muted mb-0.5">
                            Bridge Token (printed by <code className="text-text-secondary">npm run bridge</code>)
                          </label>
                          <div className="relative">
                            <input
                              type={showBridgeToken ? 'text' : 'password'}
                              value={bridgeTokenDraft}
                              onChange={(e) => setBridgeTokenDraft(e.target.value)}
                              placeholder="Paste token from terminal…"
                              autoComplete="off"
                              spellCheck={false}
                              className="w-full bg-bg-input border border-border rounded-lg pl-2.5 pr-8 py-1.5 text-xs text-text-primary placeholder:text-text-muted outline-none focus:border-accent-cyan/50"
                            />
                            <button
                              type="button"
                              onClick={() => setShowBridgeToken(v => !v)}
                              aria-label={showBridgeToken ? 'Hide bridge token' : 'Show bridge token'}
                              className="absolute right-2 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary"
                            >
                              {showBridgeToken ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            </button>
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={testingBridge}
                        onClick={() => handleConnectBridge(provider)}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-accent-cyan text-bg-primary hover:opacity-90 transition-opacity disabled:opacity-60"
                      >
                        {testingBridge ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Laptop className="w-3.5 h-3.5" />}
                        {testingBridge ? 'Connecting to Bridge…' : provider.connectionSource === 'bridge' ? 'Re-test Local Bridge' : 'Connect Local Bridge'}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Model Selection */}
              <div className="mb-4">
                <label className="block text-[11px] font-medium text-text-muted mb-1">Default Model</label>
                <select
                  value={provider.selectedModelId || provider.defaultModel}
                  onChange={(e) => setProviderModel(provider.id, e.target.value)}
                  className="w-full bg-bg-input border border-border rounded-xl px-3 py-2 text-xs text-text-primary outline-none focus:border-accent-amber/50"
                >
                  {provider.models.map(m => (
                    <option key={m.id} value={m.id}>
                      {m.name} {m.badge ? `(${m.badge})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              {/* Feedback Banner */}
              {statusMsg && (
                <div
                  className={`mb-3 px-3 py-2 rounded-xl text-[11px] flex items-start gap-1.5 border ${
                    statusMsg.type === 'success'
                      ? 'bg-accent-green/10 border-accent-green/25 text-accent-green'
                      : statusMsg.type === 'error'
                      ? 'bg-accent-rose/10 border-accent-rose/25 text-accent-rose'
                      : 'bg-bg-surface border-border text-text-secondary'
                  }`}
                >
                  {statusMsg.type === 'success' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  )}
                  <span className="break-words">{statusMsg.message}</span>
                </div>
              )}

              {/* Actions */}
              <div className="mt-auto flex flex-wrap items-center gap-2">
                {provider.isConnected && !isActive && (
                  <button
                    type="button"
                    onClick={() => {
                      enableAssistant();
                      setActiveProvider(provider.id);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-accent-teal text-bg-primary hover:bg-accent-teal-dim transition-colors"
                  >
                    Use Active
                  </button>
                )}

                <button
                  type="button"
                  disabled={isTesting}
                  onClick={() => handleTestAndConnect(provider)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-accent-amber text-bg-primary hover:bg-accent-amber-dim transition-colors disabled:opacity-60"
                >
                  {isTesting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                  {isTesting ? 'Testing…' : provider.isConnected ? 'Re-test & Save' : 'Test & Connect'}
                </button>

                {provider.authType === 'apikey' && provider.serverConfigured && (
                  <button
                    type="button"
                    disabled={isTesting}
                    onClick={() => handleTestAndConnect(provider, { useServerKey: true })}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-bg-surface border border-border text-text-primary hover:border-accent-teal/40 hover:text-accent-teal transition-colors"
                  >
                    Use Server Key
                  </button>
                )}

                {(provider.isConnected || provider.hasLocalKey) && (
                  <button
                    type="button"
                    onClick={() => handleDisconnect(provider.id)}
                    className="ml-auto inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-xs font-medium text-text-muted hover:text-accent-rose hover:bg-accent-rose/10 transition-colors"
                    title="Disconnect and clear saved key"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Disconnect
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Quick Launch External Web Assistants */}
      <div className="glass-card p-5 border border-border">
        <div className="flex items-center gap-2 mb-3">
          <Globe className="w-4 h-4 text-accent-amber" />
          <h2 className="text-sm font-bold text-text-highlight">Quick Launch External Assistants</h2>
        </div>
        <p className="text-xs text-text-secondary mb-3">
          Prefer using your existing web subscription instead of an API key? Open any provider directly in a new tab:
        </p>
        <div className="flex flex-wrap gap-2">
          {providers.filter(p => p.webChatUrl).map(p => (
            <a
              key={p.id}
              href={p.webChatUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-bg-surface border border-border text-text-primary hover:border-accent-amber/40 hover:text-accent-amber transition-colors"
            >
              {p.name}
              <ExternalLink className="w-3 h-3 opacity-70" />
            </a>
          ))}
        </div>
      </div>
    </div>
  );
}
