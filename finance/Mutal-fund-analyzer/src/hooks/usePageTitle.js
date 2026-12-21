/**
 * Hook to set per-page document title
 */
import { useEffect } from 'react';

const BASE_TITLE = 'Fundametrix';

/**
 * @param {string} title - Page-specific title
 */
export default function usePageTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} — ${BASE_TITLE}` : `${BASE_TITLE} — Mutual Fund Comparison Platform`;
    return () => {
      document.title = `${BASE_TITLE} — Mutual Fund Comparison Platform`;
    };
  }, [title]);
}
