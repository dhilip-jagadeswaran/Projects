import { memo, useMemo } from 'react';
import { motion } from 'framer-motion';
import { Layers, AlertCircle } from 'lucide-react';

function HoldingsOverlap({ funds }) {
  const analysis = useMemo(() => {
    const fundHoldings = funds.map(f => ({
      code: f.code,
      name: f.meta?.scheme_name?.split(' ').slice(0, 4).join(' ') || `Scheme ${f.code}`,
      color: f.color,
      holdings: f.growwInfo?.holdings || [],
    }));

    // Find which stocks appear in which funds
    const stockMap = new Map(); // stockName -> { funds: Set, maxPct per fund }
    fundHoldings.forEach(fh => {
      fh.holdings.forEach(h => {
        const key = h.name.toLowerCase().trim();
        if (!stockMap.has(key)) {
          stockMap.set(key, { name: h.name, funds: new Map() });
        }
        stockMap.get(key).funds.set(fh.code, parseFloat(h.pct) || 0);
      });
    });

    // All unique stocks sorted by how many funds hold them (desc), then by avg weight
    const allStocks = [...stockMap.values()]
      .map(s => ({
        ...s,
        fundCount: s.funds.size,
        avgPct: [...s.funds.values()].reduce((a, b) => a + b, 0) / s.funds.size,
      }))
      .sort((a, b) => b.fundCount - a.fundCount || b.avgPct - a.avgPct);

    const overlapping = allStocks.filter(s => s.fundCount > 1);
    const overlapPct = funds.length > 1
      ? ((overlapping.length / Math.max(allStocks.length, 1)) * 100).toFixed(1)
      : 0;

    return { fundHoldings, allStocks, overlapping, overlapPct };
  }, [funds]);

  const hasHoldings = analysis.fundHoldings.some(fh => fh.holdings.length > 0);

  if (!hasHoldings) return null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.2 }}
      className="bg-bg-card border border-border rounded-xl overflow-hidden mb-6"
    >
      <div className="px-5 py-4 border-b border-border flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-accent-amber" />
          <h3 className="text-sm font-bold text-text-primary">Holdings Overlap</h3>
        </div>
        {funds.length >= 2 && (
          <div className="flex items-center gap-2">
            <span className="text-xs text-text-muted">Overlap:</span>
            <span className={`text-xs font-bold ${
              analysis.overlapPct > 40 ? 'text-metric-bad' : analysis.overlapPct > 20 ? 'text-accent-amber' : 'text-metric-good'
            }`}>
              {analysis.overlapPct}%
            </span>
            {analysis.overlapPct > 40 && (
              <span className="flex items-center gap-1 text-[10px] text-metric-bad">
                <AlertCircle className="w-3 h-3" /> High overlap
              </span>
            )}
          </div>
        )}
      </div>

      {/* Overlapping stocks highlight */}
      {analysis.overlapping.length > 0 && (
        <div className="px-5 py-3 bg-accent-amber/5 border-b border-border/50">
          <div className="text-[10px] uppercase font-bold text-accent-amber tracking-wider mb-2">
            Common Holdings ({analysis.overlapping.length} stocks)
          </div>
          <div className="flex flex-wrap gap-1.5">
            {analysis.overlapping.slice(0, 15).map(s => (
              <span key={s.name} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-accent-amber/10 text-xs text-text-primary border border-accent-amber/20">
                {s.name}
                <span className="text-[10px] text-text-muted">({s.fundCount})</span>
              </span>
            ))}
            {analysis.overlapping.length > 15 && (
              <span className="text-[10px] text-text-muted self-center">+{analysis.overlapping.length - 15} more</span>
            )}
          </div>
        </div>
      )}

      {/* Holdings table */}
      <div className="overflow-x-auto">
        <table className="compare-table">
          <thead>
            <tr>
              <th className="min-w-40">Stock / Holding</th>
              {analysis.fundHoldings.map(fh => (
                <th key={fh.code} className="min-w-28">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ background: fh.color }} />
                    <span className="truncate">{fh.name}</span>
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {analysis.allStocks.slice(0, 20).map(stock => (
              <tr key={stock.name} className={stock.fundCount > 1 ? 'bg-accent-amber/5' : ''}>
                <td className="text-xs text-text-primary font-medium">
                  {stock.name}
                  {stock.fundCount > 1 && (
                    <span className="ml-1 text-[10px] text-accent-amber">●</span>
                  )}
                </td>
                {analysis.fundHoldings.map(fh => {
                  const pct = stock.funds.get(fh.code);
                  return (
                    <td key={fh.code} className="font-mono text-sm">
                      {pct !== undefined ? `${pct.toFixed(2)}%` : <span className="text-text-muted">—</span>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Concentration comparison */}
      {funds.length >= 2 && (
        <div className="px-5 py-3 border-t border-border">
          <div className="text-[10px] uppercase font-bold text-text-muted tracking-wider mb-2">Concentration</div>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            {analysis.fundHoldings.map(fh => {
              const fund = funds.find(f => f.code === fh.code);
              const top5 = fund?.growwInfo?.top5HoldingsPct;
              const top10 = fund?.growwInfo?.top10HoldingsPct;
              return (
                <div key={fh.code} className="text-center">
                  <div className="text-[10px] text-text-muted truncate">{fh.name}</div>
                  {top5 && <div className="text-xs font-mono text-text-primary">Top 5: {top5}%</div>}
                  {top10 && <div className="text-xs font-mono text-text-secondary">Top 10: {top10}%</div>}
                  {!top5 && !top10 && <div className="text-xs text-text-muted">—</div>}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </motion.div>
  );
}

export default memo(HoldingsOverlap);
