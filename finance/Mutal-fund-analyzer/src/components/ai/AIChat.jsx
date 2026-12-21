import { useState, useRef, useEffect, memo, useCallback, useMemo } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Send, Sparkles, AlertTriangle, RotateCcw, Minimize2, Expand, ChevronDown, Trash2, Plus, History, MessageSquare, StopCircle, Play, ArrowRight, GitCompare, Search as SearchIcon, Navigation, Wand2, Brain, Lightbulb, Zap, Settings2, Power } from 'lucide-react';
import { sendAIMessage } from '../../services/aiService';
import { useAssistant } from '../../context/AssistantContext';
import PortfolioPlanCard from './PortfolioPlanCard';
import {
  getAllSessions, createSession, loadSession,
  saveSession, deleteSession,
} from '../../services/chatSessionManager';
import { AI_MODE_OPTIONS, getInputPlaceholder, getSuggestionsForMode } from '../../services/pageAI';

// ── ActionButton: renders a clickable action the AI suggested ───────────
function ActionButton({ action, onAction }) {
  const [executed, setExecuted] = useState(false);
  const [executing, setExecuting] = useState(false);

  const handleClick = async () => {
    if (executed || executing || !onAction) return;
    setExecuting(true);
    try {
      await onAction(action);
      setExecuted(true);
    } catch (e) {
      console.error('Action failed:', e);
    } finally {
      setExecuting(false);
    }
  };

  const icon = action.type === 'compare' ? <GitCompare className="w-3.5 h-3.5" /> :
               action.type === 'navigate' ? <Navigation className="w-3.5 h-3.5" /> :
               action.type === 'search' ? <SearchIcon className="w-3.5 h-3.5" /> :
               <Play className="w-3.5 h-3.5" />;

  const label = action.type === 'compare' ? `Compare ${action.funds?.length || 0} funds` :
                action.type === 'navigate' ? `Go to ${action.to?.replace('/', '') || 'page'}` :
                action.type === 'search' ? `Search: ${action.query}` :
                'Run action';

  return (
    <button
      onClick={handleClick}
      disabled={executed || executing || !onAction}
      className={`mt-2 inline-flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold transition-all ${
        executed
          ? 'bg-green-500/15 text-green-400 cursor-default'
          : executing
          ? 'bg-accent-amber/15 text-accent-amber animate-pulse cursor-wait'
          : onAction
          ? 'bg-accent-amber/15 text-accent-amber hover:bg-accent-amber/25 cursor-pointer border border-accent-amber/30'
          : 'bg-bg-surface text-text-muted cursor-not-allowed'
      }`}
    >
      {icon}
      {executed ? '✓ Done' : executing ? 'Running...' : label}
      {!executed && !executing && onAction && <ArrowRight className="w-3 h-3" />}
    </button>
  );
}

// ── RichReply: splits AI text into prose + PortfolioPlanCard + ActionButton blocks ─────
// Defined outside AIChat to maintain a stable component identity across renders.
function RichReply({ text, formatReply: fmt, onPlanGenerated, onAction }) {
  // Combined regex to find both plan and action blocks
  const blockRegex = /```json:(portfolio-plan|action)\s*([\s\S]*?)```/g;
  const parts = [];
  let lastIndex = 0;
  let match;
  let foundPlan = null;

  while ((match = blockRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push({ type: 'text', content: text.slice(lastIndex, match.index) });
    }
    try {
      const parsed = JSON.parse(match[2].trim());
      if (match[1] === 'portfolio-plan') {
        parts.push({ type: 'plan', content: parsed });
        foundPlan = parsed;
      } else if (match[1] === 'action') {
        parts.push({ type: 'action', content: parsed });
      }
    } catch { parts.push({ type: 'text', content: match[0] }); }
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < text.length) parts.push({ type: 'text', content: text.slice(lastIndex) });
  if (parts.length === 0) parts.push({ type: 'text', content: text });

  const planString = foundPlan ? JSON.stringify(foundPlan) : null;
  useEffect(() => {
    if (planString && onPlanGenerated) {
      onPlanGenerated(JSON.parse(planString));
    }
  }, [planString, onPlanGenerated]);

  return (
    <>
      {parts.map((p, i) =>
        p.type === 'plan'
          ? <PortfolioPlanCard key={i} plan={p.content} />
          : p.type === 'action'
          ? <ActionButton key={i} action={p.content} onAction={onAction} />
          : <div key={i} className="ai-reply" dangerouslySetInnerHTML={{ __html: fmt(p.content) }} />
      )}
    </>
  );
}

function createInitialMessages(initialMessage) {
  return initialMessage ? [{ role: 'model', text: initialMessage, time: new Date() }] : [];
}

const MODE_META = {
  analyze: { icon: Brain, accent: 'text-accent-amber' },
  explain: { icon: Lightbulb, accent: 'text-accent-teal' },
  write: { icon: Wand2, accent: 'text-accent-indigo' },
  act: { icon: Zap, accent: 'text-accent-rose' },
};

/**
 * AI Chat Widget — floating, split-screen, or full-screen modes.
 * Includes a session manager sidebar to create/switch/delete named sessions.
 * @param {string} context — Serialized page data for AI context
 * @param {Array} suggestions — Suggested questions for this page
 * @param {string} pageName — 'Fund Detail' | 'Compare' | 'Portfolio' etc.
 * @param {boolean} autoOpen — Automatically open the chat window on mount
 * @param {string} initialMessage — Initial AI greeting shown on new sessions
 * @param {function} onPlanGenerated — Callback when AI generates a portfolio plan
 * @param {function} onAction — Callback when user clicks an AI-suggested action button
 */
function AIChat({ context = '', suggestions = [], pageName = '', autoOpen = false, initialMessage = '', onPlanGenerated = null, onAction = null, pageId = 'general', defaultMode = 'analyze' }) {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    activeProvider,
    activeApiKey,
    activeModel,
    bridgeConfig,
    connectedProviders,
    isConnected,
    setActiveProvider,
    setProviderModel,
    disableAssistant,
  } = useAssistant();

  // ── Session Manager ───────────────────────────────────────────────────────
  const [sessions, setSessions] = useState([]);
  const [activeSessionId, setActiveSessionId] = useState(null);
  const [showSessions, setShowSessions] = useState(false);

  // ── Chat state ────────────────────────────────────────────────────────────
  const [isOpen, setIsOpen] = useState(autoOpen);
  const [mode, setMode] = useState('split');
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [selectedMode, setSelectedMode] = useState(defaultMode);
  const [showModelPicker, setShowModelPicker] = useState(false);
  const [panelWidth, setPanelWidth] = useState(420);
  const [chatReady, setChatReady] = useState(false);
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const isDragging = useRef(false);
  const abortRef = useRef(null);
  const sendingRef = useRef(false);
  const activeSessionRef = useRef(activeSessionId);
  useEffect(() => {
    activeSessionRef.current = activeSessionId;
  }, [activeSessionId]);
  const sessionNamespace = useMemo(
    () => `${pageId || pageName || 'global'}:${location.pathname}`,
    [pageId, pageName, location.pathname]
  );

  useEffect(() => {
    abortRef.current?.abort();
    setChatReady(false);
  }, [sessionNamespace]);

  useEffect(() => () => {
    abortRef.current?.abort();
  }, []);

  const availableModels = useMemo(() => {
    const models = activeProvider?.models || [];
    return models.map(m => ({
      id: m.id,
      label: m.name || m.id,
      badge: m.badge || activeProvider?.shortName || 'AI',
    }));
  }, [activeProvider]);

  const selectedModel = useMemo(() => ({
    id: activeModel?.id || availableModels[0]?.id || 'gemini-2.5-flash',
    label: activeModel?.name || availableModels[0]?.label || 'Gemini 2.5 Flash',
    badge: activeModel?.badge || activeProvider?.shortName || 'AI',
  }), [activeModel, availableModels, activeProvider]);

  const goToProviderSettings = useCallback(() => {
    setShowModelPicker(false);
    setIsOpen(false);
    setMode('split');
    const from = encodeURIComponent(`${location.pathname}${location.search}`);
    navigate(`/assistant?from=${from}`);
  }, [location.pathname, location.search, navigate]);

  const activeSuggestions = useMemo(() => getSuggestionsForMode(suggestions, selectedMode), [suggestions, selectedMode]);
  const inputPlaceholder = useMemo(() => getInputPlaceholder(selectedMode, pageName), [selectedMode, pageName]);
  const selectedModeMeta = MODE_META[selectedMode] || MODE_META.analyze;

  const initializeChat = useCallback(() => {
    const allSessions = getAllSessions(sessionNamespace);
    const nextSessionId = allSessions[0]?.id || createSession('', sessionNamespace);
    const nextSessions = allSessions.length > 0 ? allSessions : getAllSessions(sessionNamespace);
    const savedMessages = loadSession(nextSessionId, sessionNamespace);

    setSessions(nextSessions);
    setActiveSessionId(nextSessionId);
    setMessages(savedMessages.length > 0 ? savedMessages : createInitialMessages(initialMessage));
    setChatReady(true);
  }, [initialMessage, sessionNamespace]);

  useEffect(() => {
    if (isOpen && !chatReady) {
      initializeChat();
    }
  }, [isOpen, chatReady, initializeChat]);

  // Persist messages when they change
  useEffect(() => {
    if (chatReady && activeSessionId) {
      saveSession(activeSessionId, messages, sessionNamespace);
      setSessions(getAllSessions(sessionNamespace));
    }
  }, [messages, activeSessionId, chatReady, sessionNamespace]);

  // ── Session actions ───────────────────────────────────────────────────────
  const switchSession = (id) => {
    abortRef.current?.abort();
    setActiveSessionId(id);
    setMessages(loadSession(id, sessionNamespace));
    setShowSessions(false);
    setError(null);
  };

  const newSession = () => {
    abortRef.current?.abort();
    const id = createSession('', sessionNamespace);
    setActiveSessionId(id);
    setMessages(createInitialMessages(initialMessage));
    setSessions(getAllSessions(sessionNamespace));
    setShowSessions(false);
    setError(null);
    setChatReady(true);
  };

  const removeSession = (e, id) => {
    e.stopPropagation();
    deleteSession(id, sessionNamespace);
    const remaining = getAllSessions(sessionNamespace);
    setSessions(remaining);
    if (id === activeSessionId) {
      if (remaining.length > 0) {
        switchSession(remaining[0].id);
      } else {
        const newId = createSession('', sessionNamespace);
        setSessions(getAllSessions(sessionNamespace));
        setActiveSessionId(newId);
        setMessages(createInitialMessages(initialMessage));
      }
    }
  };

  // ── Layout effects ────────────────────────────────────────────────────────
  useEffect(() => {
    const root = document.getElementById('root');
    if (!root) return;
    root.style.transition = 'margin-right 0.3s ease';
    root.style.marginRight = mode === 'split' && isOpen ? `${panelWidth}px` : '0';
    return () => { root.style.marginRight = '0'; };
  }, [mode, isOpen, panelWidth]);

  useEffect(() => {
    document.body.style.overflow = mode === 'full' && isOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [mode, isOpen]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  useEffect(() => {
    if (isOpen) setTimeout(() => inputRef.current?.focus(), 200);
  }, [isOpen]);

  useEffect(() => {
    const handler = (e) => {
      if (e.key === 'Escape' && isOpen) {
        if (mode === 'full') setMode('split');
        else setIsOpen(false);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [isOpen, mode]);

  // ── Messaging ─────────────────────────────────────────────────────────────
  const sendMessage = useCallback(async (text) => {
    if (!text.trim() || sendingRef.current || loading) return;
    if (!isConnected) {
      setError('Connect an AI provider first to send messages.');
      return;
    }
    sendingRef.current = true;
    const originSessionId = activeSessionRef.current;
    const userMsg = { role: 'user', text: text.trim(), time: new Date() };
    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setLoading(true);
    setError(null);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
       const history = messages.map(m => ({ role: m.role, text: m.text }));
       const useLocalBridge = activeProvider?.id === 'copilot' && activeProvider?.connectionSource === 'bridge';
       const reply = await sendAIMessage(text.trim(), context, history, selectedModel.id, {
         provider: activeProvider?.id || 'gemini',
         apiKey: activeApiKey,
         bridgeUrl: useLocalBridge ? bridgeConfig?.url : '',
         bridgeToken: useLocalBridge ? bridgeConfig?.token : '',
         signal: controller.signal,
         mode: selectedMode,
         pageId,
         pageName,
       });
       if (!controller.signal.aborted && activeSessionRef.current === originSessionId) {
         setMessages(prev => [...prev, { role: 'model', text: reply, time: new Date() }]);
       }
    } catch (err) {
      if (err.name === 'AbortError') {
        // User clicked stop or switched session — don't show error
      } else if (!controller.signal.aborted) {
        setError(err.message || 'Failed to get AI response');
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        sendingRef.current = false;
        setLoading(false);
      }
    }
  }, [loading, isConnected, context, messages, selectedModel, activeProvider, activeApiKey, bridgeConfig, selectedMode, pageId, pageName]);

  const stopGeneration = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
  }, []);

  const handleSubmit = (e) => { e.preventDefault(); sendMessage(input); };
  const handleSuggestion = (q) => sendMessage(q);
  const clearChat = () => { setMessages([]); setError(null); };
  const cycleMode = () => setMode(prev => prev === 'split' ? 'full' : 'split');

  // ── Markdown formatting ───────────────────────────────────────────────────
  const formatReply = (text) => {
    const lines = text.split('\n');
    const html = [];
    let inList = false, inSubList = false, inTable = false;
    
    for (const line of lines) {
      const trimmed = line.trim();
      
      // Close table if we are no longer in a table row
      if (inTable && (!trimmed.startsWith('|') || !trimmed.endsWith('|'))) {
        html.push('</tbody></table></div>');
        inTable = false;
      }

      if (!trimmed) {
        if (inSubList) { html.push('</ul>'); inSubList = false; }
        if (inList) { html.push('</ul>'); inList = false; }
        html.push('<div class="h-2"></div>');
        continue;
      }
      
      // Detect markdown tables
      if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
        if (inSubList) { html.push('</ul>'); inSubList = false; }
        if (inList) { html.push('</ul>'); inList = false; }
        
        // Skip markdown table separator rows (e.g. |---|---|)
        if (/^\|[-|: ]+\|$/.test(trimmed) && trimmed.includes('---')) continue;
        
        const cells = trimmed.slice(1, -1).split('|').map(c => inlineFmt(c.trim()));
        
        if (!inTable) {
          inTable = true;
          html.push('<div class="overflow-x-auto my-3 rounded-xl border border-border/40 bg-bg-surface/20">');
          html.push('<table class="w-full text-left border-collapse text-[0.75rem]">');
          html.push('<thead class="bg-bg-surface text-text-primary"><tr>');
          cells.forEach(c => html.push(`<th class="p-2.5 border-b border-border/40 font-bold whitespace-nowrap">${c}</th>`));
          html.push('</tr></thead><tbody class="divide-y divide-border/20">');
        } else {
          html.push('<tr class="hover:bg-bg-surface/40 transition-colors">');
          cells.forEach((c, i) => html.push(`<td class="p-2.5 text-text-secondary ${i === 0 ? 'font-medium text-text-primary' : ''}">${c}</td>`));
          html.push('</tr>');
        }
        continue;
      }

      if (trimmed.startsWith('### ')) {
        if (inSubList) { html.push('</ul>'); inSubList = false; }
        if (inList) { html.push('</ul>'); inList = false; }
        html.push(`<h4 class="text-text-highlight font-bold mt-3 mb-1">${inlineFmt(trimmed.slice(4))}</h4>`);
        continue;
      }
      if (trimmed.startsWith('## ')) {
        if (inSubList) { html.push('</ul>'); inSubList = false; }
        if (inList) { html.push('</ul>'); inList = false; }
        html.push(`<h3 class="text-text-highlight font-bold mt-3 mb-1">${inlineFmt(trimmed.slice(3))}</h3>`);
        continue;
      }
      if (/^\s{2,}[*\-•]\s+/.test(line)) {
        const content = trimmed.replace(/^[*\-•]\s+/, '');
        if (!inSubList) { html.push('<ul class="list-[circle] ml-6 space-y-0.5">'); inSubList = true; }
        html.push(`<li class="text-text-secondary">${inlineFmt(content)}</li>`);
        continue;
      }
      if (/^[*\-•]\s+/.test(trimmed)) {
        if (inSubList) { html.push('</ul>'); inSubList = false; }
        const content = trimmed.replace(/^[*\-•]\s+/, '');
        if (!inList) { html.push('<ul class="list-disc ml-4 space-y-1 my-1">'); inList = true; }
        html.push(`<li>${inlineFmt(content)}</li>`);
        continue;
      }
      if (/^[-—─═]{3,}$/.test(trimmed)) {
        if (inSubList) { html.push('</ul>'); inSubList = false; }
        if (inList) { html.push('</ul>'); inList = false; }
        html.push('<hr class="border-border/30 my-2" />');
        continue;
      }
      if (inSubList) { html.push('</ul>'); inSubList = false; }
      if (inList) { html.push('</ul>'); inList = false; }
      html.push(`<p class="mb-1">${inlineFmt(trimmed)}</p>`);
    }
    
    if (inSubList) html.push('</ul>');
    if (inList) html.push('</ul>');
    if (inTable) html.push('</tbody></table></div>');
    return html.join('\n');
  };

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function inlineFmt(s) {
    return escapeHtml(s)
      .replace(/\*\*(.*?)\*\*/g, '<strong class="text-text-highlight">$1</strong>')
      .replace(/\*(.*?)\*/g, '<em>$1</em>')
      .replace(/`([^`]+)`/g, '<code class="px-1 py-0.5 rounded bg-bg-primary text-accent-amber text-[0.7rem]">$1</code>');
  }

  // RichReply moved outside AIChat to avoid re-creation on every render

  // ── Layout classes ────────────────────────────────────────────────────────
  const panelClasses = {
    split: `fixed top-0 right-0 z-[60] h-screen bg-bg-card border-l border-border shadow-2xl shadow-black/50 flex flex-col`,
    full: 'fixed inset-0 z-[60] bg-bg-primary flex flex-col',
  };

  // Drag-to-resize handler
  const startResize = (e) => {
    e.preventDefault();
    isDragging.current = true;
    const startX = e.clientX;
    const startW = panelWidth;
    const onMove = (ev) => {
      if (!isDragging.current) return;
      const delta = startX - ev.clientX;
      const newW = Math.min(Math.max(startW + delta, 320), window.innerWidth - 200);
      setPanelWidth(newW);
    };
    const onUp = () => {
      isDragging.current = false;
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
    };
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  };
  const modeIcons = {
    split: { icon: <Expand className="w-3.5 h-3.5" />, title: 'Full screen' },
    full: { icon: <Minimize2 className="w-3.5 h-3.5" />, title: 'Split screen' },
  };

  const activeSession = sessions.find(s => s.id === activeSessionId);

  return (
    <>
      {/* Floating Bubble */}
      <AnimatePresence>
        {!isOpen && (
          <motion.button
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0, opacity: 0 }}
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.9 }}
            onClick={() => setIsOpen(true)}
            className="fixed bottom-6 right-6 z-50 w-14 h-14 rounded-full bg-gradient-to-br from-accent-amber to-amber-600 text-bg-primary shadow-xl shadow-accent-amber/30 flex items-center justify-center hover:shadow-accent-amber/50 transition-shadow"
            title="Ask FundLens AI"
          >
            <Sparkles className="w-6 h-6" />
            <span className="absolute inset-0 rounded-full border-2 border-accent-amber/40 animate-ping" />
          </motion.button>
        )}
      </AnimatePresence>

      {/* Chat Panel */}
      <AnimatePresence>
        {isOpen && (
          <>
            {mode === 'full' && (
              <motion.div
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                className="fixed inset-0 z-[59] bg-black/60"
              />
            )}
            <motion.div
              key={mode}
              initial={mode === 'full' ? { opacity: 0, scale: 0.95 } : { x: panelWidth }}
              animate={mode === 'full' ? { opacity: 1, scale: 1 } : { x: 0 }}
              exit={mode === 'full' ? { opacity: 0, scale: 0.95 } : { x: panelWidth }}
              transition={{ type: 'spring', damping: 25, stiffness: 300 }}
              className={panelClasses[mode]}
              style={mode === 'split' ? { width: `${panelWidth}px` } : undefined}
            >
              {/* Resize handle (split mode only) */}
              {mode === 'split' && (
                <div
                  onMouseDown={startResize}
                  className="absolute top-0 left-0 w-1.5 h-full cursor-col-resize z-10 hover:bg-accent-amber/30 active:bg-accent-amber/50 transition-colors"
                  title="Drag to resize"
                />
              )}
              {/* Header */}
              <div className="flex items-center justify-between px-4 py-3 bg-gradient-to-r from-accent-amber/10 to-transparent border-b border-border shrink-0">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-accent-amber/20 flex items-center justify-center">
                    <Sparkles className="w-4 h-4 text-accent-amber" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-text-highlight">FundLens AI</h3>
                    <p className="text-[0.6rem] text-text-muted truncate max-w-[140px]" title={activeSession?.title}>
                      {activeSession?.title || (pageName ? `${selectedMode.charAt(0).toUpperCase() + selectedMode.slice(1)} ${pageName}` : 'Ask me anything')}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  {/* Provider & Model Selector */}
                  <div className="relative">
                    <button
                      onClick={() => setShowModelPicker(!showModelPicker)}
                      className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[0.65rem] font-semibold bg-bg-surface border border-border/50 text-text-secondary hover:text-accent-amber hover:border-accent-amber/30 transition-colors"
                      title="Switch model or provider"
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${isConnected ? 'bg-accent-green' : 'bg-accent-amber animate-pulse'}`} />
                      <span className="text-accent-amber">
                        {activeProvider?.shortName || 'AI'}
                        {activeProvider?.connectionSource === 'bridge' ? ' · Bridge' : ''}
                      </span>
                      <span className="hidden sm:inline max-w-[90px] truncate">{selectedModel.label.replace('Gemini ', '')}</span>
                      <ChevronDown className="w-3 h-3 opacity-50" />
                    </button>
                    {showModelPicker && (
                      <div className="absolute right-0 top-full mt-1 w-60 bg-bg-surface border border-border rounded-xl shadow-xl z-50 p-1.5 space-y-1">
                        {connectedProviders.length > 1 && (
                          <div className="pb-1.5 mb-1 border-b border-border/60">
                            <p className="px-2.5 py-1 text-[0.6rem] uppercase tracking-wider text-text-muted font-semibold">Connected Providers</p>
                            {connectedProviders.map(p => (
                              <button
                                key={p.id}
                                onClick={() => { setActiveProvider(p.id); setShowModelPicker(false); }}
                                className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center justify-between transition-all ${
                                  activeProvider?.id === p.id
                                    ? 'bg-accent-teal/15 text-accent-teal'
                                    : 'text-text-secondary hover:text-text-primary hover:bg-bg-card'
                                }`}
                              >
                                <span>{p.name}</span>
                                {activeProvider?.id === p.id && <span className="text-[0.6rem] font-bold">Active</span>}
                              </button>
                            ))}
                          </div>
                        )}
                        <p className="px-2.5 py-1 text-[0.6rem] uppercase tracking-wider text-text-muted font-semibold">
                          {activeProvider?.shortName || 'AI'} Models
                        </p>
                        {availableModels.map(m => (
                          <button
                            key={m.id}
                            onClick={() => { setProviderModel(activeProvider.id, m.id); setShowModelPicker(false); }}
                            className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all ${selectedModel.id === m.id
                                ? 'bg-accent-amber/10 text-accent-amber'
                                : 'text-text-secondary hover:text-text-primary hover:bg-bg-card'
                              }`}
                          >
                            <span className="font-semibold">{m.label}</span>
                            <span className="ml-2 text-[0.6rem] opacity-70">{m.badge}</span>
                          </button>
                        ))}
                        <div className="pt-1.5 mt-1 border-t border-border/60">
                          <button
                            onClick={goToProviderSettings}
                            className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-semibold text-accent-amber hover:bg-accent-amber/10 transition-colors"
                          >
                            <span className="inline-flex items-center gap-1.5">
                              <Settings2 className="w-3.5 h-3.5" />
                              Connect / Switch Providers
                            </span>
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Provider Settings */}
                  <button
                    onClick={goToProviderSettings}
                    className="p-1.5 rounded-lg text-text-muted hover:text-accent-amber hover:bg-bg-surface transition-colors"
                    title="Manage AI Providers"
                  >
                    <Settings2 className="w-4 h-4" />
                  </button>

                  {/* Turn Assistant Off */}
                  <button
                    onClick={() => { setIsOpen(false); setMode('split'); disableAssistant(); }}
                    className="p-1.5 rounded-lg text-text-muted hover:text-accent-rose hover:bg-bg-surface transition-colors"
                    title="Turn off AI Assistant"
                  >
                    <Power className="w-3.5 h-3.5" />
                  </button>

                  {/* Session History */}
                  <button
                    onClick={() => setShowSessions(v => !v)}
                    className={`p-1.5 rounded-lg transition-colors ${showSessions ? 'text-accent-amber bg-accent-amber/10' : 'text-text-muted hover:text-accent-amber hover:bg-bg-surface'}`}
                    title="Chat sessions"
                  >
                    <History className="w-4 h-4" />
                  </button>

                  {/* New session */}
                  <button onClick={newSession} className="p-1.5 rounded-lg text-text-muted hover:text-accent-amber hover:bg-bg-surface transition-colors" title="New chat">
                    <Plus className="w-4 h-4" />
                  </button>

                  {messages.length > 0 && (
                    <button onClick={clearChat} className="p-1.5 rounded-lg text-text-muted hover:text-red-400 hover:bg-bg-surface transition-colors" title="Clear chat">
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  )}

                  <button onClick={cycleMode} className="p-1.5 rounded-lg text-text-muted hover:text-accent-amber hover:bg-bg-surface transition-colors" title={modeIcons[mode].title}>
                    {modeIcons[mode].icon}
                  </button>
                  <button onClick={() => { setIsOpen(false); setMode('split'); }} className="p-1.5 rounded-lg text-text-muted hover:text-text-primary hover:bg-bg-surface transition-colors">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Session Sidebar */}
              <AnimatePresence>
                {showSessions && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="border-b border-border bg-bg-surface overflow-hidden shrink-0"
                  >
                    <div className="p-3">
                      <p className="text-[0.6rem] text-text-muted uppercase tracking-wider font-semibold mb-2">Sessions</p>
                      <div className="space-y-1 max-h-48 overflow-y-auto">
                        {sessions.map(s => (
                          <div
                            key={s.id}
                            onClick={() => switchSession(s.id)}
                            className={`flex items-center gap-2 px-2.5 py-2 rounded-lg cursor-pointer transition-all group ${s.id === activeSessionId
                                ? 'bg-accent-amber/10 border border-accent-amber/30'
                                : 'hover:bg-bg-card border border-transparent'
                              }`}
                          >
                            <MessageSquare className={`w-3.5 h-3.5 shrink-0 ${s.id === activeSessionId ? 'text-accent-amber' : 'text-text-muted'}`} />
                            <span className="flex-1 text-xs text-text-secondary truncate">{s.title}</span>
                            <span className="text-[0.55rem] text-text-muted">{s.messageCount}msg</span>
                            <button
                              onClick={(e) => removeSession(e, s.id)}
                              className="opacity-70 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 p-0.5 rounded hover:text-accent-rose text-text-muted transition-all"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                        {sessions.length === 0 && (
                          <p className="text-xs text-text-muted text-center py-3">No sessions yet</p>
                        )}
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Messages Area */}
              <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
                <div className="mb-3">
                  <div className="flex flex-wrap gap-2">
                    {AI_MODE_OPTIONS.map((mode) => {
                      const modeMeta = MODE_META[mode.id] || MODE_META.analyze;
                      const Icon = modeMeta.icon;
                      const isActive = selectedMode === mode.id;
                      return (
                        <button
                          key={mode.id}
                          type="button"
                          onClick={() => setSelectedMode(mode.id)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[0.65rem] font-semibold transition-all ${isActive
                            ? 'border-accent-amber/40 bg-accent-amber/10 text-accent-amber'
                            : 'border-border/50 bg-bg-surface/40 text-text-muted hover:text-text-primary hover:border-border'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                          {mode.label}
                        </button>
                      );
                    })}
                  </div>
                  <p className={`mt-2 text-[0.65rem] ${selectedModeMeta.accent}`}>
                    {selectedMode === 'write'
                      ? 'Write summaries, notes, and plain-English explanations from this page.'
                      : selectedMode === 'explain'
                      ? 'Break down metrics, concepts, and page elements in simple terms.'
                      : selectedMode === 'act'
                      ? 'Suggest or trigger next steps inside FundLens.'
                      : 'Analyze visible data, tradeoffs, and what matters most on this page.'}
                  </p>
                </div>
                {!isConnected && (
                  <div className={`mb-3 p-3.5 rounded-xl bg-accent-amber/10 border border-accent-amber/30 ${mode === 'full' ? 'max-w-3xl mx-auto' : ''}`}>
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle className="w-4 h-4 text-accent-amber shrink-0 mt-0.5" />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-bold text-text-highlight">No AI provider connected</p>
                        <p className="text-[0.7rem] text-text-secondary mt-0.5">
                          Connect Gemini, OpenAI, Claude, Groq, OpenRouter, or GitHub Copilot CLI to start chatting.
                        </p>
                        <button
                          type="button"
                          onClick={goToProviderSettings}
                          className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-accent-amber text-bg-primary hover:bg-accent-amber-dim transition-colors"
                        >
                          Connect a Provider
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {messages.length <= 1 && !loading && (
                  <div className={`text-center ${mode === 'full' ? 'py-16' : 'py-6'}`}>
                    <Sparkles className={`text-accent-amber/30 mx-auto mb-3 ${mode === 'full' ? 'w-14 h-14' : 'w-10 h-10'}`} />
                    <p className={`text-text-secondary mb-1 ${mode === 'full' ? 'text-lg' : 'text-sm'}`}>Hi! I'm your fund analysis assistant.</p>
                    <p className="text-[0.7rem] text-text-muted mb-5">I can see the data on your screen. Ask me anything!</p>
                    {activeSuggestions.length > 0 && (
                      <div className={`space-y-2 ${mode === 'full' ? 'max-w-lg mx-auto' : ''}`}>
                        <p className="text-[0.6rem] text-text-muted uppercase tracking-wider font-semibold mb-2">Suggested Questions</p>
                        {activeSuggestions.map((q, i) => (
                          <button
                            key={i}
                            onClick={() => handleSuggestion(q)}
                            className={`w-full text-left px-3.5 py-2.5 rounded-xl bg-bg-surface/50 border border-border/50 text-text-secondary hover:text-accent-amber hover:border-accent-amber/30 hover:bg-accent-amber/5 transition-all ${mode === 'full' ? 'text-sm' : 'text-xs'}`}
                          >
                            💬 {q}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                <div className={mode === 'full' ? 'max-w-3xl mx-auto w-full' : ''}>
                  {messages.map((msg, i) => (
                    <motion.div
                      key={i}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      className={`flex mb-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                    >
                      <div className={`rounded-xl px-3.5 py-2.5 leading-relaxed ${mode === 'full' ? 'max-w-[70%] text-sm' : 'max-w-[85%] text-[0.8rem]'} ${msg.role === 'user'
                          ? 'bg-accent-amber/15 text-text-primary border border-accent-amber/20'
                          : 'bg-bg-surface text-text-secondary border border-border/50'
                        }`}>
                        {msg.role === 'user'
                          ? <span>{msg.text}</span>
                          : <RichReply text={msg.text} formatReply={formatReply} onPlanGenerated={onPlanGenerated} onAction={onAction} />
                        }
                      </div>
                    </motion.div>
                  ))}
                </div>

                {loading && (
                  <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className={`flex justify-start ${mode === 'full' ? 'max-w-3xl mx-auto' : ''}`}>
                    <div className="bg-bg-surface border border-border/50 rounded-xl px-4 py-3 flex items-center gap-2">
                      <div className="flex gap-1">
                        <span className="w-2 h-2 rounded-full bg-accent-amber animate-bounce" style={{ animationDelay: '0ms' }} />
                        <span className="w-2 h-2 rounded-full bg-accent-amber animate-bounce" style={{ animationDelay: '150ms' }} />
                        <span className="w-2 h-2 rounded-full bg-accent-amber animate-bounce" style={{ animationDelay: '300ms' }} />
                      </div>
                      <span className="text-xs text-text-muted">Analyzing with {selectedModel.label}...</span>
                    </div>
                  </motion.div>
                )}

                {error && (
                  <div className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-accent-rose/10 border border-accent-rose/20 text-xs text-accent-rose ${mode === 'full' ? 'max-w-3xl mx-auto' : ''}`}>
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Input Area */}
              <form onSubmit={handleSubmit} className={`px-4 py-3 border-t border-border bg-bg-card shrink-0 ${mode === 'full' ? 'pb-6' : ''}`}>
                <div className={`flex items-center gap-2 ${mode === 'full' ? 'max-w-3xl mx-auto' : ''}`}>
                  <input
                     ref={inputRef}
                     type="text"
                     value={input}
                     onChange={e => setInput(e.target.value)}
                     placeholder={isConnected ? inputPlaceholder : 'Connect a provider to ask FundLens AI…'}
                     className={`flex-1 bg-bg-input border border-border rounded-xl px-3.5 text-text-primary placeholder:text-text-muted outline-none focus:border-accent-amber/50 transition-colors disabled:opacity-60 ${mode === 'full' ? 'py-3 text-base' : 'py-2.5 text-sm'}`}
                     maxLength={500}
                     disabled={loading || !isConnected}
                  />
                  {loading ? (
                    <button
                      type="button"
                      onClick={stopGeneration}
                      className={`rounded-xl bg-red-500 hover:bg-red-600 text-white transition-colors ${mode === 'full' ? 'p-3' : 'p-2.5'}`}
                      title="Stop generating"
                    >
                      <StopCircle className="w-4 h-4" />
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={!input.trim() || !isConnected}
                      className={`rounded-xl bg-accent-amber text-bg-primary disabled:opacity-30 disabled:cursor-not-allowed hover:bg-accent-amber-dim transition-colors ${mode === 'full' ? 'p-3' : 'p-2.5'}`}
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <p className={`text-[0.55rem] text-text-muted text-center mt-2 opacity-60 ${mode === 'full' ? 'max-w-3xl mx-auto' : ''}`}>
                  AI analysis only — not financial advice • Esc to {mode === 'full' ? 'exit fullscreen' : 'close'}
                </p>
              </form>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}

export default memo(AIChat);
