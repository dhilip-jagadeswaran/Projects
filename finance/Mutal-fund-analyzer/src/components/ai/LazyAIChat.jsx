import { lazy, Suspense, useEffect, useState } from 'react';
import { useAssistant } from '../../context/AssistantContext';

const AIChat = lazy(() => import('./AIChat'));

function scheduleIdleLoad(callback) {
  if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
    const id = window.requestIdleCallback(callback, { timeout: 1500 });
    return () => window.cancelIdleCallback(id);
  }

  const timeoutId = window.setTimeout(callback, 400);
  return () => window.clearTimeout(timeoutId);
}

export default function LazyAIChat(props) {
  const { enabled } = useAssistant();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!enabled) return undefined;
    const cancel = scheduleIdleLoad(() => setReady(true));
    return cancel;
  }, [enabled]);

  if (!enabled || !ready) {
    return null;
  }

  return (
    <Suspense fallback={null}>
      <AIChat {...props} />
    </Suspense>
  );
}
