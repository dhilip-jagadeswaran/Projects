import { memo, useMemo } from 'react';
import { motion } from 'framer-motion';
import { CalendarDays } from 'lucide-react';
import { parseDate } from '../../utils/dateUtils';

/**
 * Compute calendar year returns from NAV data
 */
function computeYearWiseReturns(navData) {
  if (!navData || navData.length < 2) return {};

  const sorted = [...navData].sort((a, b) => parseDate(a.date) - parseDate(b.date));

  // Group by year — find first and last NAV of each year
  const yearMap = new Map();
  for (const d of sorted) {
    const dt = parseDate(d.date);
    const year = dt.getFullYear();
    if (!yearMap.has(year)) {
      yearMap.set(year, { first: parseFloat(d.nav), last: parseFloat(d.nav) });
    } else {
      yearMap.get(year).last = parseFloat(d.nav);
    }
  }

  // Compute returns: (lastNAV / firstNAV of year - 1) * 100
  // But proper calendar return = (lastNAV of this year / lastNAV of previous year - 1)
  const years = [...yearMap.keys()].sort();
  const returns = {};

  for (let i = 0; i < years.length; i++) {
    const year = years[i];
    if (i === 0) {
      // First year — use first to last NAV within year
      const { first, last } = yearMap.get(year);
      if (first > 0) returns[year] = parseFloat(((last / first - 1) * 100).toFixed(2));
    } else {
      const prevYearLast = yearMap.get(years[i - 1]).last;
      const thisYearLast = yearMap.get(year).last;
      if (prevYearLast > 0) {
        returns[year] = parseFloat(((thisYearLast / prevYearLast - 1) * 100).toFixed(2));
      }
    }
  }

  return returns;
}

function YearWiseReturns({ funds }) {
  const analysis = useMemo(() => {
    const fundReturns = funds.map(f => ({
      code: f.code,
      name: f.meta?.scheme_name?.split(' ').slice(0, 4).join(' ') || `Scheme ${f.code}`,
      color: f.color,
      returns: computeYearWiseReturns(f.data),
    }));

    // Get all years across all funds, last 10 years in reverse
    const allYears = new Set();
    fundReturns.forEach(fr => Object.keys(fr.returns).forEach(y => allYears.add(parseInt(y))));
    const currentYear = new Date().getFullYear();
    const years = [...allYears]
      .filter(y => y >= currentYear - 10)
      .sort((a, b) => b - a);

    return { fundReturns, years };
  }, [funds]);

  if (analysis.years.length < 2) return null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.25 }}
      className="bg-bg-card border border-border rounded-xl overflow-hidden mb-6"
    >
      <div className="px-5 py-4 border-b border-border flex items-center gap-2">
        <CalendarDays className="w-4 h-4 text-accent-amber" />
        <h3 className="text-sm font-bold text-text-primary">Year-wise Returns</h3>
        <span className="text-xs text-text-muted">— Calendar year performance</span>
      </div>

      <div className="overflow-x-auto">
        <table className="compare-table">
          <thead>
            <tr>
              <th className="min-w-20">Year</th>
              {analysis.fundReturns.map(fr => (
                <th key={fr.code} className="min-w-28">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ background: fr.color }} />
                    <span className="truncate">{fr.name}</span>
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {analysis.years.map(year => {
              const values = analysis.fundReturns.map(fr => fr.returns[year] ?? null);
              const validValues = values.filter(v => v !== null);
              const best = validValues.length > 1 ? Math.max(...validValues) : null;

              return (
                <tr key={year}>
                  <td className="text-text-primary font-semibold text-xs">{year}</td>
                  {analysis.fundReturns.map((fr) => {
                    const val = fr.returns[year];
                    const isBest = best !== null && val !== null && val === best;
                    return (
                      <td
                        key={fr.code}
                        className={`font-mono text-sm ${
                          val === null || val === undefined
                            ? 'text-text-muted'
                            : isBest
                            ? 'text-metric-excellent font-semibold'
                            : val > 0
                            ? 'text-metric-good'
                            : val < 0
                            ? 'text-metric-bad'
                            : 'text-text-secondary'
                        }`}
                      >
                        {val !== null && val !== undefined
                          ? `${val > 0 ? '+' : ''}${val}%`
                          : '—'}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </motion.div>
  );
}

export default memo(YearWiseReturns);
