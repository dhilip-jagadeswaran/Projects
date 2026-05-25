import { lazy, Suspense, useEffect, useState } from 'react';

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
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    const cancel = scheduleIdleLoad(() => setEnabled(true));
    return cancel;
  }, []);

  if (!enabled) {
    return null;
  }

  return (
    <Suspense fallback={null}>
      <AIChat {...props} />
    </Suspense>
  );
}
