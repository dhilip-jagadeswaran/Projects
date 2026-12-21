import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { searchSchemes } from '../services/mfService';

const ROUTE_ALIASES = {
  '/build': '/build-portfolio',
  '/sip-calculator': '/tools/sip',
  '/ter-calculator': '/tools/ter',
};

/**
 * Shared hook that provides a base AI action handler for navigate/search actions.
 * Pages can extend this with page-specific action handling.
 *
 * @param {function} [pageHandler] — Optional page-specific handler for custom action types.
 *   If it returns true (or a truthy value), the base handler is skipped.
 * @returns {{ handleAIAction: function }}
 */
export default function useAIActions(pageHandler) {
  const navigate = useNavigate();

  const handleAIAction = useCallback(async (action) => {
    // Let page-specific handler try first
    if (pageHandler) {
      const handled = await pageHandler(action);
      if (handled) return;
    }

    // Base actions available on every page
    if (action.type === 'navigate' && action.to) {
      const target = ROUTE_ALIASES[action.to] || action.to;
      navigate(target);
    } else if (action.type === 'search' && action.query) {
      try {
        const results = await searchSchemes(action.query);
        if (results.length > 0) {
          navigate(`/fund/${results[0].schemeCode}`);
        }
      } catch (e) { console.error('AI search action failed:', e); }
    } else if (action.type === 'compare' && Array.isArray(action.funds)) {
      // Default: navigate to compare page with searched fund codes
      try {
        const codes = [];
        for (const fundName of action.funds.slice(0, 5)) {
          const results = await searchSchemes(fundName);
          if (results.length > 0) codes.push(results[0].schemeCode);
        }
        if (codes.length > 0) {
          navigate(`/compare?codes=${codes.join(',')}`);
        }
      } catch (e) { console.error('AI compare action failed:', e); }
    }
  }, [navigate, pageHandler]);

  return handleAIAction;
}
