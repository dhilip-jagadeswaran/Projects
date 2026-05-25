import { useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import { Calculator, TrendingUp, IndianRupee, Calendar } from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { formatINR } from '../utils/formatUtils';
import usePageTitle from '../hooks/usePageTitle';
import AIChat from '../components/ai/LazyAIChat';
import useAIActions from '../hooks/useAIActions';
import { buildSIPCalculatorContext, SUGGESTIONS } from '../services/pageAI';

export default function SIPCalculator() {
  usePageTitle('SIP Calculator');
  const handleAIAction = useAIActions();

  const [monthly, setMonthly] = useState(5000);
  const [years, setYears] = useState(10);
  const [rate, setRate] = useState(12);

  const result = useMemo(() => {
    const months = years * 12;
    const r = rate / 100 / 12;
    const invested = monthly * months;
    const fv = r > 0
      ? monthly * ((Math.pow(1 + r, months) - 1) / r) * (1 + r)
      : invested;
    const wealthGained = fv - invested;

    const chartData = [];
    for (let m = 1; m <= months; m++) {
      const cumInvested = monthly * m;
      const cumValue = r > 0
        ? monthly * ((Math.pow(1 + r, m) - 1) / r) * (1 + r)
        : cumInvested;
      const step = months > 120 ? 6 : months > 60 ? 3 : 1;
      if (m % step === 0 || m === months) {
        chartData.push({
          label: `${Math.floor(m / 12)}Y${m % 12 ? ` ${m % 12}M` : ''}`,
          invested: Math.round(cumInvested),
          value: Math.round(cumValue),
        });
      }
    }
    return { invested, fv: Math.round(fv), wealthGained: Math.round(wealthGained), chartData };
  }, [monthly, years, rate]);

  const aiContext = buildSIPCalculatorContext({ monthly, years, rate, result });

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
        <div className="flex items-center gap-3 mb-2">
          <Calculator className="w-6 h-6 text-accent-amber" />
          <h1 className="text-2xl font-bold text-text-highlight">SIP Calculator</h1>
        </div>
        <p className="text-sm text-text-secondary mb-8">
          Estimate wealth growth with systematic investment. Uses projected returns — actual will vary.
        </p>
      </motion.div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-bg-card border border-border rounded-xl p-5">
            <label className="flex items-center gap-2 text-sm text-text-secondary font-medium mb-3">
              <IndianRupee className="w-4 h-4" /> Monthly SIP Amount
            </label>
            <input type="range" min={500} max={100000} step={500} value={monthly}
              onChange={e => setMonthly(Number(e.target.value))} className="w-full mb-2 accent-accent-amber"
              aria-label={`Monthly SIP amount: ₹${monthly.toLocaleString('en-IN')}`} />
            <div className="flex justify-between">
              <span className="text-xs text-text-muted">₹500</span>
              <span className="text-lg font-bold text-accent-amber">₹{monthly.toLocaleString('en-IN')}</span>
              <span className="text-xs text-text-muted">₹1,00,000</span>
            </div>
          </div>

          <div className="bg-bg-card border border-border rounded-xl p-5">
            <label className="flex items-center gap-2 text-sm text-text-secondary font-medium mb-3">
              <Calendar className="w-4 h-4" /> Investment Duration
            </label>
            <input type="range" min={1} max={30} step={1} value={years}
              onChange={e => setYears(Number(e.target.value))} className="w-full mb-2 accent-accent-amber"
              aria-label={`Investment duration: ${years} years`} />
            <div className="flex justify-between">
              <span className="text-xs text-text-muted">1Y</span>
              <span className="text-lg font-bold text-accent-amber">{years} Years</span>
              <span className="text-xs text-text-muted">30Y</span>
            </div>
          </div>

          <div className="bg-bg-card border border-border rounded-xl p-5">
            <label className="flex items-center gap-2 text-sm text-text-secondary font-medium mb-3">
              <TrendingUp className="w-4 h-4" /> Expected Annual Return
            </label>
            <input type="range" min={1} max={25} step={0.5} value={rate}
              onChange={e => setRate(Number(e.target.value))} className="w-full mb-2 accent-accent-amber"
              aria-label={`Expected annual return: ${rate}%`} />
            <div className="flex justify-between">
              <span className="text-xs text-text-muted">1%</span>
              <span className="text-lg font-bold text-accent-amber">{rate}%</span>
              <span className="text-xs text-text-muted">25%</span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-3 space-y-6">
          <div className="grid grid-cols-3 gap-3">
            <div className="bg-bg-card border border-border rounded-xl p-4 text-center">
              <div className="text-xs text-text-muted mb-1">Invested</div>
              <div className="text-lg font-bold text-text-primary">{formatINR(result.invested)}</div>
            </div>
            <div className="bg-bg-card border border-border rounded-xl p-4 text-center">
              <div className="text-xs text-text-muted mb-1">Wealth Gained</div>
              <div className="text-lg font-bold text-metric-excellent">{formatINR(result.wealthGained)}</div>
            </div>
            <div className="bg-gradient-to-br from-accent-amber/10 to-accent-teal/10 border border-accent-amber/20 rounded-xl p-4 text-center">
              <div className="text-xs text-text-muted mb-1">Total Value</div>
              <div className="text-lg font-bold text-accent-amber">{formatINR(result.fv)}</div>
            </div>
          </div>

          <div className="bg-bg-card border border-border rounded-xl p-5">
            <h3 className="text-sm font-semibold text-text-secondary mb-4">Growth Over Time</h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={result.chartData} margin={{ top: 5, right: 5, bottom: 5, left: 5 }}>
                  <defs>
                    <linearGradient id="gI" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#6366f1" stopOpacity={0.15} />
                      <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="gV" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#22c55e" stopOpacity={0.15} />
                      <stop offset="95%" stopColor="#22c55e" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(42,42,62,0.5)" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 9, fill: '#6b7280' }} tickLine={false}
                    axisLine={{ stroke: '#2a2a3e' }} interval="preserveStartEnd" />
                  <YAxis tick={{ fontSize: 9, fill: '#6b7280' }} tickLine={false} axisLine={false} width={55}
                    tickFormatter={v => v >= 1e7 ? `${(v/1e7).toFixed(1)}Cr` : v >= 1e5 ? `${(v/1e5).toFixed(0)}L` : `${(v/1e3).toFixed(0)}K`} />
                  <Tooltip contentStyle={{ background: '#16162a', border: '1px solid #2a2a3e', borderRadius: '8px', fontSize: '11px', color: '#e8e8f0' }}
                    formatter={v => [formatINR(v)]} />
                  <Area type="monotone" dataKey="invested" stroke="#6366f1" strokeWidth={2} fill="url(#gI)" name="Invested" />
                  <Area type="monotone" dataKey="value" stroke="#22c55e" strokeWidth={2} fill="url(#gV)" name="Value" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="text-xs text-text-muted bg-bg-surface border border-border rounded-lg p-3">
            ⚠️ This calculator uses projected fixed returns. Actual mutual fund returns are variable. Past performance does not guarantee future results.
          </div>
        </div>
      </div>

      <AIChat
        context={aiContext}
        suggestions={SUGGESTIONS.sipCalculator}
        pageName="SIP Calculator"
        pageId="sip-calculator"
        onAction={handleAIAction}
      />
    </div>
  );
}
