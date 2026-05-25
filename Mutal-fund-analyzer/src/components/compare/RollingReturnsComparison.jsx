import { memo, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Activity } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend, ReferenceLine } from 'recharts';
import { parseDate, formatDateShort, formatDate } from '../../utils/dateUtils';

const ROLLING_WINDOWS = [
  { key: '1Y', days: 365, label: '1 Year' },
  { key: '3Y', days: 365 * 3, label: '3 Year' },
];

function computeRollingReturns(navData, windowDays) {
  if (!navData || navData.length < 2) return [];

  const sorted = [...navData]
    .map(d => ({ date: d.date, nav: parseFloat(d.nav), ts: parseDate(d.date).getTime() }))
    .sort((a, b) => a.ts - b.ts);

  const results = [];
  const isCAGR = windowDays > 365;
  const years = windowDays / 365;

  // Sample every 15 days for performance
  for (let i = 0; i < sorted.length; i += 15) {
    const end = sorted[i];
    const targetTs = end.ts - windowDays * 24 * 60 * 60 * 1000;

    // Find closest start point
    let startIdx = -1;
    let minDiff = Infinity;
    for (let j = 0; j < i; j++) {
      const diff = Math.abs(sorted[j].ts - targetTs);
      if (diff < minDiff) {
        minDiff = diff;
        startIdx = j;
      }
    }

    // Only use if within 30 days tolerance
    if (startIdx < 0 || minDiff > 30 * 24 * 60 * 60 * 1000) continue;

    const start = sorted[startIdx];
    if (start.nav <= 0) continue;

    let ret;
    if (isCAGR) {
      ret = (Math.pow(end.nav / start.nav, 1 / years) - 1) * 100;
    } else {
      ret = ((end.nav / start.nav) - 1) * 100;
    }

    results.push({ date: end.date, return: parseFloat(ret.toFixed(2)) });
  }

  return results;
}

function RollingReturnsComparison({ funds }) {
  const [window, setWindow] = useState('1Y');

  const chartData = useMemo(() => {
    const selectedWindow = ROLLING_WINDOWS.find(w => w.key === window);
    if (!selectedWindow) return [];

    const allSeries = funds.map(f => {
      const returns = computeRollingReturns(f.data, selectedWindow.days);
      return returns.map(r => ({
        date: r.date,
        [`fund_${f.code}`]: r.return,
      }));
    });

    // Merge on dates
    const dateMap = new Map();
    for (const series of allSeries) {
      for (const point of series) {
        const existing = dateMap.get(point.date) || { date: point.date };
        Object.assign(existing, point);
        dateMap.set(point.date, existing);
      }
    }

    return [...dateMap.values()].sort((a, b) => parseDate(a.date) - parseDate(b.date));
  }, [funds, window]);

  // Compute stats per fund
  const stats = useMemo(() => {
    return funds.map(f => {
      const key = `fund_${f.code}`;
      const values = chartData.map(d => d[key]).filter(v => v !== undefined);
      if (values.length === 0) return null;
      return {
        code: f.code,
        name: f.meta?.scheme_name?.split(' ').slice(0, 4).join(' ') || `Scheme ${f.code}`,
        color: f.color,
        min: Math.min(...values).toFixed(2),
        max: Math.max(...values).toFixed(2),
        avg: (values.reduce((a, b) => a + b, 0) / values.length).toFixed(2),
        median: values.sort((a, b) => a - b)[Math.floor(values.length / 2)]?.toFixed(2),
        negativePct: ((values.filter(v => v < 0).length / values.length) * 100).toFixed(1),
      };
    }).filter(Boolean);
  }, [funds, chartData]);

  if (chartData.length < 5) return null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.3 }}
      className="bg-bg-card border border-border rounded-xl overflow-hidden mb-6"
    >
      <div className="px-5 py-4 border-b border-border flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-2">
          <Activity className="w-4 h-4 text-accent-amber" />
          <h3 className="text-sm font-bold text-text-primary">Rolling Returns</h3>
          <span className="text-xs text-text-muted">— Consistency across time windows</span>
        </div>
        <div className="flex gap-1">
          {ROLLING_WINDOWS.map(w => (
            <button
              key={w.key}
              onClick={() => setWindow(w.key)}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all ${
                window === w.key
                  ? 'bg-accent-amber text-bg-primary'
                  : 'text-text-muted hover:text-text-primary hover:bg-bg-surface'
              }`}
            >
              {w.label}
            </button>
          ))}
        </div>
      </div>

      {/* Stats row */}
      {stats.length > 0 && (
        <div className="px-5 py-3 border-b border-border/50 overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-text-muted">
                <th className="text-left font-medium pr-4 py-1">Fund</th>
                <th className="text-right font-medium px-2">Min</th>
                <th className="text-right font-medium px-2">Max</th>
                <th className="text-right font-medium px-2">Avg</th>
                <th className="text-right font-medium px-2">Median</th>
                <th className="text-right font-medium pl-2">-ve %</th>
              </tr>
            </thead>
            <tbody>
              {stats.map(s => (
                <tr key={s.code}>
                  <td className="py-1 pr-4">
                    <div className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ background: s.color }} />
                      <span className="text-text-secondary truncate max-w-[120px]">{s.name}</span>
                    </div>
                  </td>
                  <td className="text-right font-mono text-metric-bad px-2">{s.min}%</td>
                  <td className="text-right font-mono text-metric-good px-2">{s.max}%</td>
                  <td className="text-right font-mono text-text-primary px-2">{s.avg}%</td>
                  <td className="text-right font-mono text-text-secondary px-2">{s.median}%</td>
                  <td className={`text-right font-mono pl-2 ${parseFloat(s.negativePct) > 20 ? 'text-metric-bad' : 'text-metric-good'}`}>
                    {s.negativePct}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Chart */}
      <div className="p-5">
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 5, right: 5, bottom: 5, left: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(42,42,62,0.5)" vertical={false} />
              <XAxis
                dataKey="date"
                tick={{ fontSize: 10, fill: '#6b7280' }}
                tickLine={false}
                axisLine={{ stroke: '#2a2a3e' }}
                interval="preserveStartEnd"
                tickFormatter={formatDateShort}
              />
              <YAxis
                tick={{ fontSize: 10, fill: '#6b7280' }}
                tickLine={false}
                axisLine={false}
                width={40}
                tickFormatter={v => `${v}%`}
              />
              <ReferenceLine y={0} stroke="#6b7280" strokeDasharray="3 3" strokeWidth={1} />
              <Tooltip
                contentStyle={{
                  background: '#16162a',
                  border: '1px solid #2a2a3e',
                  borderRadius: '8px',
                  fontSize: '11px',
                  color: '#e8e8f0',
                }}
                labelFormatter={label => formatDate(label)}
                formatter={(value, name) => {
                  const fund = funds.find(f => `fund_${f.code}` === name);
                  return [`${value}%`, fund?.meta?.scheme_name?.split(' ').slice(0, 4).join(' ') || name];
                }}
              />
              <Legend
                formatter={(value) => {
                  const fund = funds.find(f => `fund_${f.code}` === value);
                  return fund?.meta?.scheme_name?.slice(0, 25) || value;
                }}
                wrapperStyle={{ fontSize: '10px' }}
              />
              {funds.map(f => (
                <Line
                  key={f.code}
                  type="monotone"
                  dataKey={`fund_${f.code}`}
                  stroke={f.color}
                  strokeWidth={2}
                  dot={false}
                  connectNulls
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </motion.div>
  );
}

export default memo(RollingReturnsComparison);
