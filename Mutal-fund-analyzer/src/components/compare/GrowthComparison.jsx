import { memo, useMemo, useState, useCallback } from 'react';
import { motion } from 'framer-motion';
import { TrendingUp } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from 'recharts';
import { parseDate, formatDateShort, formatDate } from '../../utils/dateUtils';

const INVESTMENT_AMOUNT = 10000;
const GROWTH_PERIODS = [
  { key: '3Y', days: 1095, label: '3 Years' },
  { key: '5Y', days: 1825, label: '5 Years' },
  { key: '10Y', days: 3650, label: '10 Years' },
  { key: 'Max', days: Infinity, label: 'Max' },
];

function GrowthComparison({ funds }) {
  const [period, setPeriod] = useState('5Y');
  const [periodAnchorTs, setPeriodAnchorTs] = useState(() => Date.now());
  const selectedPeriod = GROWTH_PERIODS.find(p => p.key === period);

  const handlePeriodChange = useCallback((nextPeriod) => {
    setPeriod(nextPeriod);
    setPeriodAnchorTs(Date.now());
  }, []);

  const chartData = useMemo(() => {
    if (funds.length === 0) return [];

    const cutoff = selectedPeriod.days === Infinity
      ? new Date(0)
      : new Date(periodAnchorTs - selectedPeriod.days * 24 * 60 * 60 * 1000);

    const allSeries = funds.map(f => {
      const sorted = [...(f.data || [])]
        .sort((a, b) => parseDate(a.date) - parseDate(b.date))
        .filter(d => parseDate(d.date) >= cutoff);
      const baseNAV = sorted[0] ? parseFloat(sorted[0].nav) : 1;
      return sorted.map(d => ({
        date: d.date,
        [`fund_${f.code}`]: parseFloat((parseFloat(d.nav) / baseNAV * INVESTMENT_AMOUNT).toFixed(0)),
      }));
    });

    // Merge on dates (sample every 7th point for performance)
    const dateMap = new Map();
    for (const series of allSeries) {
      for (let i = 0; i < series.length; i++) {
        if (i % 7 !== 0 && i !== series.length - 1) continue; // sample
        const point = series[i];
        const existing = dateMap.get(point.date) || { date: point.date };
        Object.assign(existing, point);
        dateMap.set(point.date, existing);
      }
    }

    return [...dateMap.values()].sort((a, b) => parseDate(a.date) - parseDate(b.date));
  }, [funds, selectedPeriod, periodAnchorTs]);

  if (funds.length === 0 || chartData.length < 2) return null;

  // Get final values for summary
  const finalValues = funds.map(f => {
    const key = `fund_${f.code}`;
    const last = chartData[chartData.length - 1]?.[key];
    return {
      code: f.code,
      name: f.meta?.scheme_name?.split(' ').slice(0, 4).join(' ') || `Scheme ${f.code}`,
      color: f.color,
      value: last || INVESTMENT_AMOUNT,
    };
  }).sort((a, b) => b.value - a.value);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.3 }}
      className="bg-bg-card border border-border rounded-xl overflow-hidden mb-6"
    >
      <div className="px-5 py-4 border-b border-border flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-accent-amber" />
          <h3 className="text-sm font-bold text-text-primary">
            ₹{INVESTMENT_AMOUNT.toLocaleString('en-IN')} Growth
          </h3>
          <span className="text-xs text-text-muted">— If you invested ₹{INVESTMENT_AMOUNT.toLocaleString('en-IN')}</span>
        </div>
        <div className="flex gap-1">
          {GROWTH_PERIODS.map(p => (
            <button
              key={p.key}
              onClick={() => handlePeriodChange(p.key)}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all ${
                period === p.key
                  ? 'bg-accent-amber text-bg-primary'
                  : 'text-text-muted hover:text-text-primary hover:bg-bg-surface'
              }`}
            >
              {p.key}
            </button>
          ))}
        </div>
      </div>

      {/* Summary cards */}
      <div className="px-5 pt-4 flex flex-wrap gap-3">
        {finalValues.map((fv, i) => (
          <div key={fv.code} className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-bg-surface">
            <span className="w-2 h-2 rounded-full" style={{ background: fv.color }} />
            <span className="text-xs text-text-secondary truncate max-w-[120px]">{fv.name}</span>
            <span className={`text-xs font-mono font-semibold ${fv.value > INVESTMENT_AMOUNT ? 'text-metric-good' : 'text-metric-bad'}`}>
              ₹{fv.value.toLocaleString('en-IN')}
            </span>
            {i === 0 && funds.length > 1 && (
              <span className="text-[10px] font-bold text-metric-good bg-metric-good/10 px-1 py-0.5 rounded">BEST</span>
            )}
          </div>
        ))}
      </div>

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
                width={50}
                tickFormatter={v => `₹${(v / 1000).toFixed(0)}K`}
              />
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
                  return [`₹${Number(value).toLocaleString('en-IN')}`, fund?.meta?.scheme_name?.split(' ').slice(0, 4).join(' ') || name];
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

export default memo(GrowthComparison);
