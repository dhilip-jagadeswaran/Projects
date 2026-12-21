import { useNavigate, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Eye, Trash2, ArrowRight, EyeOff, GitCompare } from 'lucide-react';
import useWatchlist from '../hooks/useWatchlist';
import AIChat from '../components/ai/LazyAIChat';
import useAIActions from '../hooks/useAIActions';
import { buildWatchlistContext, SUGGESTIONS } from '../services/pageAI';
import usePageTitle from '../hooks/usePageTitle';

export default function Watchlist() {
  usePageTitle('Watchlist');
  const { watchlist, removeFromWatchlist, clearWatchlist } = useWatchlist();
  const navigate = useNavigate();
  const handleAIAction = useAIActions();
  const aiContext = buildWatchlistContext(watchlist);

  return (
    <div className="max-w-4xl mx-auto px-4 py-6">
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
        <div className="flex items-center justify-between mb-2">
          <h1 className="text-2xl font-bold text-text-highlight">Watchlist</h1>
          {watchlist.length > 0 && (
            <div className="flex items-center gap-3">
              <button
                onClick={() => {
                  const codes = watchlist.map(f => f.schemeCode).join(',');
                  navigate(`/compare?codes=${codes}`);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-accent-amber/10 border border-accent-amber/30 text-accent-amber text-xs font-semibold hover:bg-accent-amber/20 transition-colors"
                aria-label="Compare all watched funds"
              >
                <GitCompare className="w-3.5 h-3.5" /> Compare All
              </button>
              <button
                onClick={clearWatchlist}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-text-muted text-xs font-medium hover:text-accent-rose hover:border-accent-rose/30 transition-colors"
                aria-label="Clear entire watchlist"
              >
                <Trash2 className="w-3.5 h-3.5" /> Clear All
              </button>
            </div>
          )}
        </div>
        <p className="text-sm text-text-secondary mb-6">
          {watchlist.length > 0
            ? `Tracking ${watchlist.length} fund${watchlist.length !== 1 ? 's' : ''}. Click any fund to view details.`
            : 'Your watched funds will appear here.'}
        </p>
      </motion.div>

      {/* Empty State */}
      {watchlist.length === 0 && (
        <div className="text-center py-20">
          <EyeOff className="w-16 h-16 text-text-muted mx-auto mb-4 opacity-30" />
          <h3 className="text-lg font-semibold text-text-secondary mb-2">No funds in watchlist</h3>
          <p className="text-sm text-text-muted mb-6">
            Browse funds and click the Watch button to add them here.
          </p>
          <Link
            to="/"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-accent-amber text-bg-primary text-sm font-semibold hover:bg-accent-amber-dim transition-colors"
          >
            Discover Funds <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      )}

      {/* Watchlist Items */}
      {watchlist.length > 0 && (
        <div className="space-y-2">
          {watchlist.map((fund, i) => (
            <motion.div
              key={fund.schemeCode}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: Math.min(i * 0.03, 0.3) }}
            >
              <div className="bg-bg-card border border-border rounded-xl px-5 py-3.5 hover:border-border-hover hover:bg-bg-card-hover transition-all group flex items-center justify-between gap-4">
                <button
                  onClick={() => navigate(`/fund/${fund.schemeCode}`)}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="flex items-center gap-3">
                    <Eye className="w-4 h-4 text-accent-teal shrink-0" />
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-text-primary truncate group-hover:text-accent-amber transition-colors">
                        {fund.schemeName || `Scheme ${fund.schemeCode}`}
                      </div>
                      <div className="text-xs text-text-muted mt-0.5">
                        Code: {fund.schemeCode}
                        {fund.addedAt && (
                          <span className="ml-3">
                            Added {new Date(fund.addedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </button>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => navigate(`/compare?codes=${fund.schemeCode}`)}
                    className="p-1.5 rounded-lg text-text-muted hover:text-accent-amber hover:bg-bg-surface transition-colors"
                    aria-label={`Compare ${fund.schemeName}`}
                    title="Compare"
                  >
                    <GitCompare className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => removeFromWatchlist(fund.schemeCode)}
                    className="p-1.5 rounded-lg text-text-muted hover:text-accent-rose hover:bg-accent-rose/10 transition-colors"
                    aria-label={`Remove ${fund.schemeName} from watchlist`}
                    title="Remove from watchlist"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                  <ArrowRight className="w-4 h-4 text-text-muted opacity-0 group-hover:opacity-100 transition-opacity" />
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      )}
      <AIChat
        context={aiContext}
        suggestions={SUGGESTIONS.watchlist}
        pageName="Watchlist"
        pageId="watchlist"
        onAction={handleAIAction}
      />
    </div>
  );
}
