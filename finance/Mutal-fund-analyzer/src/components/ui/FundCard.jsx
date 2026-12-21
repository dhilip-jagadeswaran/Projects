import { useNavigate } from 'react-router-dom';
import { TrendingUp, TrendingDown, Plus } from 'lucide-react';
import CategoryBadge from './CategoryBadge';

export default function FundCard({ scheme, onAddCompare, compact = false }) {
  const navigate = useNavigate();
  const { schemeCode, schemeName, meta, metrics } = scheme;

  const latestNAV = metrics?.latestNAV || meta?.latestNAV;
  const return1Y = metrics?.['1Y'];
  const isPositive = return1Y > 0;

  function handleClick() {
    navigate(`/fund/${schemeCode}`);
  }

  return (
    <div className="fund-card group" onClick={handleClick}>
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold text-text-primary truncate group-hover:text-accent-amber transition-colors">
            {schemeName || meta?.scheme_name || `Scheme ${schemeCode}`}
          </h3>
          <div className="flex items-center gap-2 mt-1">
            <span className="text-xs text-text-muted truncate">
              {meta?.fund_house || ''}
            </span>
            {meta?.scheme_type && (
              <CategoryBadge schemeType={meta.scheme_type} schemeName={schemeName || meta?.scheme_name || ''} />
            )}
          </div>
        </div>

        {onAddCompare && (
          <button
            onClick={e => { e.stopPropagation(); onAddCompare(scheme); }}
            className="shrink-0 p-1.5 rounded-lg bg-bg-surface border border-border text-text-muted hover:text-accent-amber hover:border-accent-amber/30 transition-all"
            title="Add to Compare"
          >
            <Plus className="w-4 h-4" />
          </button>
        )}
      </div>

      {!compact && (
        <div className="flex items-end justify-between mt-auto pt-2 border-t border-border/50">
          <div>
            <div className="text-xs text-text-muted">Latest NAV</div>
            <div className="text-lg font-bold text-text-primary">
              ₹{latestNAV ? parseFloat(latestNAV).toFixed(2) : '—'}
            </div>
          </div>
          {return1Y !== undefined && (
            <div className="text-right">
              <div className="text-xs text-text-muted">1Y Return</div>
              <div className={`flex items-center gap-1 text-sm font-bold ${isPositive ? 'text-metric-excellent' : 'text-metric-bad'}`}>
                {isPositive ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
                {return1Y > 0 ? '+' : ''}{return1Y?.toFixed(2)}%
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
