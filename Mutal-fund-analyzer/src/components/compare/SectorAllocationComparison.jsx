import { memo, useMemo } from 'react';
import { motion } from 'framer-motion';
import { PieChart } from 'lucide-react';

function SectorAllocationComparison({ funds }) {
  const analysis = useMemo(() => {
    const fundSectors = funds.map(f => {
      const holdings = f.growwInfo?.holdings || [];
      const sectorMap = new Map();
      holdings.forEach(h => {
        const sector = h.sector || 'Others';
        sectorMap.set(sector, (sectorMap.get(sector) || 0) + (parseFloat(h.pct) || 0));
      });
      return {
        code: f.code,
        name: f.meta?.scheme_name?.split(' ').slice(0, 4).join(' ') || `Scheme ${f.code}`,
        color: f.color,
        sectors: [...sectorMap.entries()]
          .map(([name, pct]) => ({ name, pct: parseFloat(pct.toFixed(2)) }))
          .sort((a, b) => b.pct - a.pct),
      };
    });

    // Collect all unique sectors
    const allSectors = new Set();
    fundSectors.forEach(fs => fs.sectors.forEach(s => allSectors.add(s.name)));

    // Sort sectors by total weight across all funds
    const sectorTotals = [...allSectors].map(name => ({
      name,
      total: fundSectors.reduce((sum, fs) => {
        const found = fs.sectors.find(s => s.name === name);
        return sum + (found?.pct || 0);
      }, 0),
    })).sort((a, b) => b.total - a.total);

    return { fundSectors, sectorTotals };
  }, [funds]);

  const hasData = analysis.fundSectors.some(fs => fs.sectors.length > 0);
  if (!hasData) return null;

  const maxPct = Math.max(
    ...analysis.sectorTotals.slice(0, 10).flatMap(st =>
      analysis.fundSectors.map(fs => {
        const found = fs.sectors.find(s => s.name === st.name);
        return found?.pct || 0;
      })
    ),
    1
  );

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.2 }}
      className="bg-bg-card border border-border rounded-xl overflow-hidden mb-6"
    >
      <div className="px-5 py-4 border-b border-border flex items-center gap-2">
        <PieChart className="w-4 h-4 text-accent-amber" />
        <h3 className="text-sm font-bold text-text-primary">Sector Allocation</h3>
        <span className="text-xs text-text-muted">— Top sectors by portfolio weight</span>
      </div>

      {/* Legend */}
      <div className="px-5 pt-3 flex flex-wrap gap-3">
        {analysis.fundSectors.map(fs => (
          <div key={fs.code} className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: fs.color }} />
            <span className="text-xs text-text-secondary truncate max-w-[150px]">{fs.name}</span>
          </div>
        ))}
      </div>

      <div className="p-5 space-y-3">
        {analysis.sectorTotals.slice(0, 10).map(st => (
          <div key={st.name}>
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-medium text-text-primary truncate max-w-[200px]">{st.name}</span>
            </div>
            <div className="space-y-1">
              {analysis.fundSectors.map(fs => {
                const found = fs.sectors.find(s => s.name === st.name);
                const pct = found?.pct || 0;
                return (
                  <div key={fs.code} className="flex items-center gap-2">
                    <div className="flex-1 h-3 bg-bg-surface rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${(pct / maxPct) * 100}%`,
                          backgroundColor: fs.color,
                          opacity: pct > 0 ? 1 : 0.1,
                        }}
                      />
                    </div>
                    <span className="text-xs font-mono text-text-secondary w-12 text-right">
                      {pct > 0 ? `${pct}%` : '—'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </motion.div>
  );
}

export default memo(SectorAllocationComparison);
