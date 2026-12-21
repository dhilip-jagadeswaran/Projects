import { useMemo } from 'react';
import { motion } from 'framer-motion';
import { TrendingUp, PieChart, IndianRupee, Target, Shield, Layers } from 'lucide-react';

/**
 * SIP Future Value calculator
 * FV = P × [((1 + r)^n - 1) / r] × (1 + r)
 * P = monthly SIP, r = monthly rate, n = total months
 */
function sipFutureValue(monthlySIP, annualCAGR, years) {
  const r = annualCAGR / 100 / 12;
  const n = years * 12;
  if (r === 0) return monthlySIP * n;
  return monthlySIP * (((Math.pow(1 + r, n) - 1) / r) * (1 + r));
}

function formatINR(value) {
  if (value >= 10000000) return `₹${(value / 10000000).toFixed(2)} Cr`;
  if (value >= 100000) return `₹${(value / 100000).toFixed(2)} L`;
  return `₹${Math.round(value).toLocaleString('en-IN')}`;
}

const CATEGORY_COLORS = [
  { bg: 'bg-blue-500/20', text: 'text-blue-400', bar: 'bg-blue-500' },
  { bg: 'bg-emerald-500/20', text: 'text-emerald-400', bar: 'bg-emerald-500' },
  { bg: 'bg-purple-500/20', text: 'text-purple-400', bar: 'bg-purple-500' },
  { bg: 'bg-amber-500/20', text: 'text-amber-400', bar: 'bg-amber-500' },
  { bg: 'bg-rose-500/20', text: 'text-rose-400', bar: 'bg-rose-500' },
  { bg: 'bg-cyan-500/20', text: 'text-cyan-400', bar: 'bg-cyan-500' },
];

/**
 * Renders a structured portfolio plan from AI output.
 * @param {object} plan - { totalSIP, horizonYears, allocations: [{ category, pct, assumedCAGR }] }
 */
export default function PortfolioPlanCard({ plan }) {
  const safePlan = plan && typeof plan === 'object' ? plan : {};
  const totalSIP = Number.isFinite(Number(safePlan.totalSIP)) && Number(safePlan.totalSIP) > 0 ? Number(safePlan.totalSIP) : 10000;
  const horizonYears = Number.isFinite(Number(safePlan.horizonYears)) && Number(safePlan.horizonYears) > 0 ? Number(safePlan.horizonYears) : 5;
  const { riskLevel, diversificationScore } = safePlan;

  const projections = useMemo(() => {
    const list = Array.isArray(plan?.allocations) ? plan.allocations : [];
    return list
      .filter(a => a && typeof a === 'object')
      .map((a, i) => {
        const pct = Number.isFinite(Number(a.pct)) ? Math.max(0, Number(a.pct)) : 0;
        const assumedCAGR = Number.isFinite(Number(a.assumedCAGR)) ? Number(a.assumedCAGR) : 12;
        const sipAmount = Math.round((totalSIP * pct) / 100);
        const totalInvested = sipAmount * 12 * horizonYears;
        const futureValue = sipFutureValue(sipAmount, assumedCAGR, horizonYears);
        const gains = futureValue - totalInvested;
        return {
          ...a,
          pct,
          assumedCAGR,
          sipAmount,
          totalInvested,
          futureValue,
          gains,
          color: CATEGORY_COLORS[i % CATEGORY_COLORS.length],
        };
      });
  }, [plan, totalSIP, horizonYears]);

  const totalInvested = projections.reduce((s, p) => s + p.totalInvested, 0);
  const totalFutureValue = projections.reduce((s, p) => s + p.futureValue, 0);
  const totalGains = totalFutureValue - totalInvested;
  const overallReturn = totalInvested > 0 ? ((totalGains / totalInvested) * 100).toFixed(1) : 0;

  // Compute asset-class split for the summary
  const assetClassSplit = useMemo(() => {
    const map = {};
    for (const p of projections) {
      const cls = p.assetClass || 'equity';
      map[cls] = (map[cls] || 0) + p.pct;
    }
    return Object.entries(map).sort((a, b) => b[1] - a[1]);
  }, [projections]);

  if (projections.length === 0) return null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-xl border border-accent-amber/30 bg-gradient-to-br from-accent-amber/5 to-transparent overflow-hidden my-2"
    >
      {/* Header */}
      <div className="px-4 py-3 bg-accent-amber/10 border-b border-accent-amber/20 flex items-center gap-2 flex-wrap">
        <Target className="w-4 h-4 text-accent-amber" />
        <span className="text-sm font-bold text-text-highlight">Your Portfolio Plan</span>
        <span className="ml-auto flex items-center gap-2 flex-wrap justify-end">
          {riskLevel && (
            <span className={`text-[0.65rem] px-2 py-0.5 rounded-full font-semibold ${
              riskLevel === 'low' ? 'bg-green-500/15 text-green-400' :
              riskLevel === 'moderate' ? 'bg-amber-500/15 text-amber-400' :
              'bg-rose-500/15 text-rose-400'
            }`}>
              <Shield className="w-3 h-3 inline mr-0.5 -mt-0.5" />
              {riskLevel.charAt(0).toUpperCase() + riskLevel.slice(1)} Risk
            </span>
          )}
          {diversificationScore != null && (
            <span className={`text-[0.65rem] px-2 py-0.5 rounded-full font-semibold ${
              diversificationScore >= 8 ? 'bg-green-500/15 text-green-400' :
              diversificationScore >= 6 ? 'bg-amber-500/15 text-amber-400' :
              'bg-rose-500/15 text-rose-400'
            }`}>
              <Layers className="w-3 h-3 inline mr-0.5 -mt-0.5" />
              Diversification: {diversificationScore}/10
            </span>
          )}
          <span className="text-[0.65rem] text-text-muted bg-bg-surface px-2 py-0.5 rounded-full">
            {horizonYears}Y Horizon • ₹{totalSIP.toLocaleString('en-IN')}/mo SIP
          </span>
        </span>
      </div>

      {/* Allocation Bars */}
      <div className="px-4 pt-3 pb-2">
        {/* Visual allocation bar */}
        <div className="flex h-3 rounded-full overflow-hidden mb-3 bg-bg-surface">
          {projections.map((p, i) => (
            <motion.div
              key={i}
              initial={{ width: 0 }}
              animate={{ width: `${p.pct}%` }}
              transition={{ delay: i * 0.1, duration: 0.5 }}
              className={`${p.color.bar} first:rounded-l-full last:rounded-r-full`}
              title={`${p.category}: ${p.pct}%`}
            />
          ))}
        </div>

        {/* Category breakdown */}
        <div className="space-y-2">
          {projections.map((p, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.2 + i * 0.1 }}
              className="py-3 px-3 rounded-lg bg-bg-surface/50 border border-border/30"
            >
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-lg ${p.color.bg} flex items-center justify-center shrink-0`}>
                  <span className={`text-xs font-bold ${p.color.text}`}>{p.pct}%</span>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-bold text-text-primary truncate">{p.fund || p.category}</div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[0.6rem] text-text-muted">{p.category} • ₹{p.sipAmount.toLocaleString('en-IN')}/mo</span>
                    {p.assetClass && (
                      <span className={`text-[0.55rem] px-1.5 py-0 rounded font-medium ${
                        p.assetClass === 'equity' ? 'bg-blue-500/15 text-blue-400' :
                        p.assetClass === 'debt' ? 'bg-amber-500/15 text-amber-400' :
                        p.assetClass === 'hybrid' ? 'bg-green-500/15 text-green-400' :
                        p.assetClass === 'gold' ? 'bg-yellow-500/15 text-yellow-400' :
                        p.assetClass === 'international' ? 'bg-cyan-500/15 text-cyan-400' :
                        'bg-purple-500/15 text-purple-400'
                      }`}>
                        {p.assetClass}
                      </span>
                    )}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-sm font-bold text-accent-green">{formatINR(p.futureValue)}</div>
                  <div className="text-[0.55rem] text-text-muted">invested {formatINR(p.totalInvested)}</div>
                </div>
              </div>
              {p.rationale && (
                <div className="text-[0.55rem] text-text-muted mt-1.5 ml-[52px] italic">
                  {p.rationale}
                </div>
              )}
              {/* Growth bar */}
              <div className="mt-2 flex items-center gap-2">
                <div className="flex-1 bg-bg-primary rounded-full h-1.5 overflow-hidden">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${p.totalInvested > 0 ? Math.max(0, Math.min((p.futureValue / p.totalInvested) * 40, 100)) : 0}%` }}
                    transition={{ delay: 0.4 + i * 0.1, duration: 0.8 }}
                    className={`h-full rounded-full ${p.color.bar}`}
                  />
                </div>
                <span className="text-[0.55rem] font-semibold text-accent-green shrink-0">
                  {p.totalInvested > 0 ? `${p.gains >= 0 ? '+' : ''}${((p.gains / p.totalInvested) * 100).toFixed(0)}%` : '0%'}
                </span>
              </div>
              <div className="text-[0.5rem] text-text-muted mt-1">
                ~{p.assumedCAGR}% CAGR • Wealth gain: {formatINR(p.gains)}
              </div>
            </motion.div>
          ))}
        </div>
      </div>

      {/* Asset Class Split */}
      {assetClassSplit.length > 1 && (
        <div className="px-4 py-2 border-t border-border/20">
          <div className="text-[0.6rem] text-text-muted mb-1.5 font-semibold uppercase tracking-wider">Asset Class Split</div>
          <div className="flex gap-3 flex-wrap">
            {assetClassSplit.map(([cls, pct]) => (
              <div key={cls} className="flex items-center gap-1.5">
                <div className={`w-2.5 h-2.5 rounded-sm ${
                  cls === 'equity' ? 'bg-blue-500' :
                  cls === 'debt' ? 'bg-amber-500' :
                  cls === 'hybrid' ? 'bg-green-500' :
                  cls === 'gold' ? 'bg-yellow-500' :
                  cls === 'international' ? 'bg-cyan-500' :
                  'bg-purple-500'
                }`} />
                <span className="text-[0.65rem] text-text-secondary font-medium capitalize">{cls}: {pct}%</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Summary Footer */}
      <div className="px-4 py-3 mt-1 border-t border-border/30 bg-bg-surface/30">
        <div className="grid grid-cols-3 gap-3 text-center">
          <div>
            <div className="flex items-center justify-center gap-1 text-[0.6rem] text-text-muted mb-0.5">
              <IndianRupee className="w-3 h-3" /> Invested
            </div>
            <div className="text-sm font-bold text-text-primary">{formatINR(totalInvested)}</div>
          </div>
          <div>
            <div className="flex items-center justify-center gap-1 text-[0.6rem] text-text-muted mb-0.5">
              <TrendingUp className="w-3 h-3" /> Projected
            </div>
            <div className="text-sm font-bold text-accent-green">{formatINR(totalFutureValue)}</div>
          </div>
          <div>
            <div className="flex items-center justify-center gap-1 text-[0.6rem] text-text-muted mb-0.5">
              <PieChart className="w-3 h-3" /> Gains
            </div>
            <div className="text-sm font-bold text-accent-amber">{Number(overallReturn) >= 0 ? '+' : ''}{overallReturn}%</div>
          </div>
        </div>
      </div>

      <p className="text-[0.5rem] text-text-muted text-center py-1.5 opacity-60">
        Educational projection using assumed CAGR — not SEBI-registered investment advice. Actual returns may vary.
      </p>
    </motion.div>
  );
}
