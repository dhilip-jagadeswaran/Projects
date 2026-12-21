import { useState, useEffect, memo } from 'react';
import { motion } from 'framer-motion';
import { Trophy, ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getCategoryFunds, batchCompare } from '../../services/mfService';

const PEER_FETCH_LIMIT = 50;

/**
 * Compute basic metrics from NAV data (simplified for ranking purposes).
 * Returns 1Y return which can be used for ranking.
 */
function compute1YReturn(navData) {
  if (!navData || navData.length < 2) return null;
  const latest = parseFloat(navData[0].nav);
  const oneYearAgo = new Date();
  oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);

  // Find NAV closest to 1 year ago
  for (let i = 1; i < navData.length; i++) {
    const d = new Date(navData[i].date.split('-').reverse().join('-'));
    if (d <= oneYearAgo) {
      const oldNav = parseFloat(navData[i].nav);
      if (oldNav > 0) return parseFloat((((latest - oldNav) / oldNav) * 100).toFixed(2));
      break;
    }
  }
  return null;
}

const RANK_METRICS = [
  { key: 'return1Y', label: '1Y Return', unit: '%', higherBetter: true },
  { key: 'return3Y', label: '3Y CAGR', unit: '%', higherBetter: true },
  { key: 'sharpe', label: 'Sharpe Ratio', unit: '', higherBetter: true },
  { key: 'sortino', label: 'Sortino Ratio', unit: '', higherBetter: true },
];

function getRankBadge(rank, total) {
  const pct = (rank / total) * 100;
  if (rank === 1) return { text: '🥇 #1', color: 'text-yellow-400' };
  if (rank === 2) return { text: '🥈 #2', color: 'text-gray-300' };
  if (rank === 3) return { text: '🥉 #3', color: 'text-amber-600' };
  if (pct <= 10) return { text: `Top 10%`, color: 'text-emerald-400' };
  if (pct <= 25) return { text: `Top 25%`, color: 'text-emerald-300/80' };
  if (pct <= 50) return { text: `Top Half`, color: 'text-amber-400' };
  if (pct <= 75) return { text: `Bottom Half`, color: 'text-orange-400' };
  return { text: `Bottom 25%`, color: 'text-red-400' };
}

function PeerRanking({ schemeCode, metrics, schemeName: _schemeName, schemeCategory, onRankingDataChange = null }) {
  const [peerData, setPeerData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [expanded, setExpanded] = useState(false);

  // Extract the sub-category search term from scheme_category (e.g. "Equity Scheme - Large Cap Fund" -> "Large Cap Fund")
  const rawCat = String(schemeCategory || '').trim();
  const categoryTerm = rawCat.includes(' - ') ? rawCat.split(' - ').pop().trim() : rawCat;

  useEffect(() => {
    if (!categoryTerm || !metrics) return;

    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) {
        setLoading(true);
        setError(null);
      }
    });

    // Search for funds in same category
    getCategoryFunds(categoryTerm)
      .then(async (funds) => {
        if (cancelled) return;
        if (!funds || funds.length < 3) {
          setError('Not enough peers in category');
          setLoading(false);
          return;
        }

        // Filter to Direct-Growth plans only (matching typical user interest)
        const directGrowth = funds.filter(f => {
          const name = (f.schemeName || '').toUpperCase();
          return name.includes('DIRECT') && name.includes('GROWTH');
        });

        const peerFunds = directGrowth.length >= 3 ? directGrowth : funds;

        // Batch fetch NAV data for peers (limit to first 50 to avoid overload)
        const peerCodes = peerFunds.slice(0, PEER_FETCH_LIMIT).map(f => String(f.schemeCode));
        
        // Ensure current fund is in the set
        if (!peerCodes.includes(String(schemeCode))) {
          peerCodes.push(String(schemeCode));
        }

        try {
          const batchData = await batchCompare(peerCodes);
          if (cancelled) return;

          // Compute 1Y returns for ranking
          const ranked = batchData
            .map(fd => ({
              code: fd.code || fd.schemeCode,
              name: fd.meta?.scheme_name || fd.schemeName || `Scheme ${fd.code}`,
              return1Y: fd.metrics?.['1Y'] ?? compute1YReturn(fd.data),
              return3Y: fd.metrics?.['3Y'] ?? null,
              sharpe: fd.metrics?.sharpe ?? null,
              sortino: fd.metrics?.sortino ?? null,
            }))
            .filter(f => f.return1Y !== null);

          setPeerData({
            total: ranked.length,
            peers: ranked,
            peerLimit: PEER_FETCH_LIMIT,
          });
        } catch {
          if (!cancelled) setError('Failed to fetch peer data');
        }

        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) {
          setError('Category peer data unavailable');
          setLoading(false);
        }
      });

    return () => { cancelled = true; };
  }, [categoryTerm, schemeCode, metrics]);

  useEffect(() => {
    if (!onRankingDataChange) return;
    if (!peerData || peerData.total < 3) {
      onRankingDataChange(null);
      return;
    }

    onRankingDataChange({
      total: peerData.total,
      peers: peerData.peers,
      peerLimit: peerData.peerLimit,
    });
  }, [onRankingDataChange, peerData]);

  if (!categoryTerm || loading) {
    return loading ? (
      <div className="bg-bg-card border border-border rounded-xl p-5">
        <div className="flex items-center gap-2 mb-3">
          <Trophy className="w-5 h-5 text-accent-amber" />
          <h3 className="text-sm font-bold text-text-secondary">Peer Ranking</h3>
        </div>
        <div className="animate-pulse flex gap-3">
          {[1,2,3,4].map(i => <div key={i} className="skeleton h-16 flex-1 rounded-lg" />)}
        </div>
      </div>
    ) : null;
  }

  if (error || !peerData || peerData.total < 3) return null;

  const { total, peers } = peerData;
  const currentCode = String(schemeCode);

  // Compute rank for each metric
  const rankings = RANK_METRICS.map(rm => {
    const validPeers = peers.filter(p => p[rm.key] !== null && p[rm.key] !== undefined);
    if (validPeers.length < 3) return null;

    const sorted = [...validPeers].sort((a, b) =>
      rm.higherBetter ? b[rm.key] - a[rm.key] : a[rm.key] - b[rm.key]
    );

    const rank = sorted.findIndex(p => String(p.code) === currentCode) + 1;
    if (rank === 0) return null;

    const currentVal = peers.find(p => String(p.code) === currentCode)?.[rm.key];
    const badge = getRankBadge(rank, sorted.length);

    return {
      ...rm,
      rank,
      total: sorted.length,
      value: currentVal,
      badge,
    };
  }).filter(Boolean);

  if (rankings.length === 0) return null;

  return (
    <div className="bg-bg-card border border-border rounded-xl p-5">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Trophy className="w-5 h-5 text-accent-amber" />
          <div>
            <h3 className="text-sm font-bold text-text-highlight">Peer Ranking</h3>
            <p className="text-[0.65rem] text-text-muted">
              vs {total} {categoryTerm} Direct-Growth peers
            </p>
          </div>
        </div>
        {expanded && (
          <button
            onClick={() => setExpanded(false)}
            className="text-xs text-text-muted hover:text-accent-amber transition-colors"
          >
            Collapse
          </button>
        )}
      </div>

      {/* Rank tiles */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {rankings.map(r => (
          <motion.div
            key={r.key}
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-bg-surface/50 rounded-lg px-3 py-2.5 border border-border/50 hover:border-accent-amber/20 transition-colors cursor-pointer"
            onClick={() => setExpanded(prev => !prev)}
          >
            <div className="text-[0.6rem] text-text-muted uppercase tracking-wider mb-1">{r.label}</div>
            <div className="flex items-baseline gap-1.5">
              <span className={`text-lg font-bold ${r.badge.color}`}>#{r.rank}</span>
              <span className="text-[0.6rem] text-text-muted">of {r.total}</span>
            </div>
            <div className={`text-[0.6rem] font-semibold mt-0.5 ${r.badge.color}`}>
              {r.badge.text}
            </div>
            {r.value !== null && (
              <div className="text-[0.6rem] text-text-secondary mt-1 font-mono">
                {typeof r.value === 'number' ? `${r.value > 0 ? '+' : ''}${r.value.toFixed(2)}${r.unit}` : r.value}
              </div>
            )}
          </motion.div>
        ))}
      </div>

      {/* Expanded: Top 5 leaderboard */}
      {expanded && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          className="mt-4 border-t border-border/50 pt-4"
        >
          <div className="text-xs font-semibold text-text-muted uppercase tracking-wider mb-3">
            Top 5 in Category by 1Y Return
          </div>
          <div className="space-y-1.5">
            {[...peers]
              .filter(p => p.return1Y !== null)
              .sort((a, b) => b.return1Y - a.return1Y)
              .slice(0, 5)
              .map((p, i) => {
                const isCurrent = String(p.code) === currentCode;
                return (
                  <Link
                    key={p.code}
                    to={`/fund/${p.code}`}
                    className={`flex items-center gap-3 px-3 py-2 rounded-lg transition-colors ${
                      isCurrent
                        ? 'bg-accent-amber/10 border border-accent-amber/20'
                        : 'hover:bg-bg-surface'
                    }`}
                  >
                    <span className={`text-sm font-bold w-6 ${i < 3 ? 'text-accent-amber' : 'text-text-muted'}`}>
                      {i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `#${i + 1}`}
                    </span>
                    <span className={`text-sm flex-1 truncate ${isCurrent ? 'text-accent-amber font-semibold' : 'text-text-primary'}`}>
                      {p.name.split(' ').slice(0, 5).join(' ')}
                      {isCurrent && <span className="text-[0.6rem] text-accent-amber ml-1">(This fund)</span>}
                    </span>
                    <span className={`text-sm font-mono font-bold ${p.return1Y >= 0 ? 'text-metric-good' : 'text-metric-bad'}`}>
                      {p.return1Y >= 0 ? '+' : ''}{p.return1Y.toFixed(1)}%
                    </span>
                    {!isCurrent && <ChevronRight className="w-3 h-3 text-text-muted" />}
                  </Link>
                );
              })}
          </div>
        </motion.div>
      )}
    </div>
  );
}

export default memo(PeerRanking);
