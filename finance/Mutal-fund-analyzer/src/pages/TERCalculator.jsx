import { useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import { Calculator, IndianRupee } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Cell } from 'recharts';
import { formatINR } from '../utils/formatUtils';
import usePageTitle from '../hooks/usePageTitle';
import AIChat from '../components/ai/LazyAIChat';
import useAIActions from '../hooks/useAIActions';
import { buildTERCalculatorContext, SUGGESTIONS } from '../services/pageAI';

export default function TERCalculator() {
  usePageTitle('TER Drag Calculator');
  const handleAIAction = useAIActions();

  const [lumpsum, setLumpsum] = useState(500000);
  const [returnRate, setReturnRate] = useState(12);
  const [terDirect, setTerDirect] = useState(0.5);
  const [terRegular, setTerRegular] = useState(1.5);

  const result = useMemo(() => {
    const horizons = [5, 10, 15, 20, 25];
    return horizons.map(y => {
      const directRate = (returnRate - terDirect) / 100;
      const regularRate = (returnRate - terRegular) / 100;
      const directVal = lumpsum * Math.pow(1 + directRate, y);
      const regularVal = lumpsum * Math.pow(1 + regularRate, y);
      return { year: `${y}Y`, years: y, direct: Math.round(directVal), regular: Math.round(regularVal), diff: Math.round(directVal - regularVal) };
    });
  }, [lumpsum, returnRate, terDirect, terRegular]);

  const aiContext = buildTERCalculatorContext({ lumpsum, returnRate, terDirect, terRegular, result });

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
        <div className="flex items-center gap-3 mb-2">
          <Calculator className="w-6 h-6 text-accent-teal" />
          <h1 className="text-2xl font-bold text-text-highlight">TER Drag Calculator</h1>
        </div>
        <p className="text-sm text-text-secondary mb-8">See the rupee impact of expense ratio differences between Direct and Regular plans over time.</p>
      </motion.div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Inputs */}
        <div className="space-y-5">
          <div className="bg-bg-card border border-border rounded-xl p-5">
            <label className="flex items-center gap-2 text-sm text-text-secondary font-medium mb-3"><IndianRupee className="w-4 h-4" /> Investment Amount</label>
            <input type="range" min={10000} max={5000000} step={10000} value={lumpsum} onChange={e => setLumpsum(Number(e.target.value))} className="w-full mb-2 accent-accent-teal" aria-label={`Investment amount: ${formatINR(lumpsum)}`} />
            <div className="text-center text-lg font-bold text-accent-teal">{formatINR(lumpsum)}</div>
          </div>
          <div className="bg-bg-card border border-border rounded-xl p-5">
            <label className="text-sm text-text-secondary font-medium mb-3 block">Expected Return (before TER)</label>
            <input type="range" min={4} max={20} step={0.5} value={returnRate} onChange={e => setReturnRate(Number(e.target.value))} className="w-full mb-2 accent-accent-teal" aria-label={`Expected return rate: ${returnRate}%`} />
            <div className="text-center text-lg font-bold text-accent-teal">{returnRate}%</div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="bg-bg-card border border-border rounded-xl p-4">
              <label className="text-xs text-text-secondary font-medium mb-2 block">Direct TER</label>
              <input type="number" min={0} max={3} step={0.1} value={terDirect} onChange={e => setTerDirect(Math.max(0, Math.min(3, Number(e.target.value) || 0)))}
                className="w-full bg-bg-input border border-border rounded-lg px-3 py-2 text-sm text-text-primary focus:outline-none focus:border-accent-teal"
                aria-label="Direct plan TER percentage" />
            </div>
            <div className="bg-bg-card border border-border rounded-xl p-4">
              <label className="text-xs text-text-secondary font-medium mb-2 block">Regular TER</label>
              <input type="number" min={0} max={5} step={0.1} value={terRegular} onChange={e => setTerRegular(Math.max(0, Math.min(5, Number(e.target.value) || 0)))}
                className="w-full bg-bg-input border border-border rounded-lg px-3 py-2 text-sm text-text-primary focus:outline-none focus:border-accent-teal"
                aria-label="Regular plan TER percentage" />
            </div>
          </div>
        </div>

        {/* Results */}
        <div className="space-y-5">
          <div className="bg-bg-card border border-border rounded-xl p-5">
            <h3 className="text-sm font-semibold text-text-secondary mb-4">Cost of Higher TER Over Time</h3>
            <div className="h-48">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={result} margin={{ top: 5, right: 5, bottom: 5, left: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(42,42,62,0.5)" vertical={false} />
                  <XAxis dataKey="year" tick={{ fontSize: 11, fill: '#9ca3af' }} tickLine={false} axisLine={{ stroke: '#2a2a3e' }} />
                  <YAxis tick={{ fontSize: 9, fill: '#6b7280' }} tickLine={false} axisLine={false} width={50} tickFormatter={v => v >= 1e7 ? `${(v/1e7).toFixed(1)}Cr` : v >= 1e5 ? `${(v/1e5).toFixed(0)}L` : `${(v/1e3).toFixed(0)}K`} />
                  <Tooltip
                    cursor={{ fill: 'rgba(42,42,62,0.3)' }}
                    contentStyle={{ background: '#16162a', border: '1px solid #2a2a3e', borderRadius: '8px', fontSize: '11px', color: '#e8e8f0' }}
                    labelStyle={{ color: '#9ca3af' }}
                    itemStyle={{ color: '#f43f5e' }}
                    formatter={v => [formatINR(v), 'TER Cost']}
                  />
                  <Bar dataKey="diff" radius={[4,4,0,0]} maxBarSize={36}>
                    {result.map((_, i) => <Cell key={i} fill="#f43f5e" fillOpacity={0.3 + i * 0.15} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-bg-card border border-border rounded-xl overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-bg-secondary"><th className="px-4 py-2 text-left text-xs text-text-muted">Horizon</th><th className="px-4 py-2 text-right text-xs text-text-muted">Direct</th><th className="px-4 py-2 text-right text-xs text-text-muted">Regular</th><th className="px-4 py-2 text-right text-xs text-text-muted">You Lose</th></tr>
              </thead>
              <tbody>
                {result.map(r => (
                  <tr key={r.year} className="border-t border-border/50">
                    <td className="px-4 py-2 text-text-secondary font-medium">{r.year}</td>
                    <td className="px-4 py-2 text-right text-metric-excellent font-mono">{formatINR(r.direct)}</td>
                    <td className="px-4 py-2 text-right text-text-primary font-mono">{formatINR(r.regular)}</td>
                    <td className="px-4 py-2 text-right text-metric-bad font-semibold font-mono">{formatINR(r.diff)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <AIChat
        context={aiContext}
        suggestions={SUGGESTIONS.terCalculator}
        pageName="TER Calculator"
        pageId="ter-calculator"
        onAction={handleAIAction}
      />
    </div>
  );
}
