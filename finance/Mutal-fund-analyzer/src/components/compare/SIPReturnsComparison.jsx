import { memo, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Calculator, TrendingUp } from 'lucide-react';
import { parseDate } from '../../utils/dateUtils';

const SIP_AMOUNTS = [1000, 5000, 10000, 25000];
const SIP_PERIODS = [
  { label: '1Y', months: 12 },
  { label: '3Y', months: 36 },
  { label: '5Y', months: 60 },
];

/**
 * Compute SIP returns for a fund given monthly NAV data
 * @param {Array} navData - [{date, nav}] sorted oldest first
 * @param {number} months - SIP duration in months
 * @param {number} monthlyAmount - SIP amount per month
 * @returns {{ invested, currentValue, xirr, totalReturn }}
 */
function computeSIPReturn(navData, months, monthlyAmount) {
  if (!navData || navData.length < 2) return null;

  const sorted = [...navData].sort((a, b) => parseDate(a.date) - parseDate(b.date));
  const endDate = parseDate(sorted[sorted.length - 1].date);
  const startDate = new Date(endDate);
  startDate.setMonth(startDate.getMonth() - months);

  // Filter NAV data within period
  const periodData = sorted.filter(d => parseDate(d.date) >= startDate);
  if (periodData.length < 2) return null;

  // Get monthly NAVs (first NAV of each month)
  const monthlyNAVs = [];
  let lastMonth = -1;
  for (const d of periodData) {
    const dt = parseDate(d.date);
    const monthKey = dt.getFullYear() * 12 + dt.getMonth();
    if (monthKey !== lastMonth) {
      monthlyNAVs.push(parseFloat(d.nav));
      lastMonth = monthKey;
    }
  }

  if (monthlyNAVs.length < 2) return null;

  // Compute units accumulated and final value
  let totalUnits = 0;
  const installments = Math.min(monthlyNAVs.length - 1, months); // Leave last NAV as current

  for (let i = 0; i < installments; i++) {
    totalUnits += monthlyAmount / monthlyNAVs[i];
  }

  const currentNAV = monthlyNAVs[monthlyNAVs.length - 1];
  const invested = installments * monthlyAmount;
  const currentValue = totalUnits * currentNAV;
  const totalReturn = invested > 0 ? ((currentValue - invested) / invested * 100) : 0;

  // Approximate XIRR using simple annualized return
  const years = installments / 12;
  const annualizedReturn = years > 0 ? (Math.pow(currentValue / invested, 1 / years) - 1) * 100 : 0;

  return {
    invested: Math.round(invested),
    currentValue: Math.round(currentValue),
    totalReturn: parseFloat(totalReturn.toFixed(2)),
    annualizedReturn: parseFloat(annualizedReturn.toFixed(2)),
    installments,
  };
}

function SIPReturnsComparison({ funds }) {
  const [sipAmount, setSipAmount] = useState(5000);
  const [sipPeriod, setSipPeriod] = useState('3Y');

  const selectedPeriod = SIP_PERIODS.find(p => p.label === sipPeriod);

  const sipResults = useMemo(() => {
    return funds.map(f => ({
      code: f.code,
      name: f.meta?.scheme_name?.split(' ').slice(0, 4).join(' ') || `Scheme ${f.code}`,
      color: f.color,
      result: computeSIPReturn(f.data, selectedPeriod.months, sipAmount),
    }));
  }, [funds, sipAmount, selectedPeriod]);

  const hasResults = sipResults.some(r => r.result);
  if (!hasResults) return null;

  const bestReturn = Math.max(...sipResults.filter(r => r.result).map(r => r.result.currentValue));

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.3 }}
      className="bg-bg-card border border-border rounded-xl overflow-hidden mb-6"
    >
      <div className="px-5 py-4 border-b border-border">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-2">
            <Calculator className="w-4 h-4 text-accent-amber" />
            <h3 className="text-sm font-bold text-text-primary">SIP Returns Comparison</h3>
          </div>

          <div className="flex items-center gap-3">
            {/* SIP Amount Selector */}
            <div className="flex items-center gap-1">
              <span className="text-xs text-text-muted">₹</span>
              <div className="flex gap-1">
                {SIP_AMOUNTS.map(amt => (
                  <button
                    key={amt}
                    onClick={() => setSipAmount(amt)}
                    className={`px-2 py-0.5 rounded-md text-xs font-medium transition-all ${
                      sipAmount === amt
                        ? 'bg-accent-amber text-bg-primary'
                        : 'text-text-muted hover:text-text-primary hover:bg-bg-surface'
                    }`}
                  >
                    {amt >= 1000 ? `${amt / 1000}K` : amt}
                  </button>
                ))}
              </div>
              <span className="text-xs text-text-muted">/mo</span>
            </div>

            {/* Period Selector */}
            <div className="flex gap-1">
              {SIP_PERIODS.map(p => (
                <button
                  key={p.label}
                  onClick={() => setSipPeriod(p.label)}
                  className={`px-2 py-0.5 rounded-md text-xs font-medium transition-all ${
                    sipPeriod === p.label
                      ? 'bg-accent-amber text-bg-primary'
                      : 'text-text-muted hover:text-text-primary hover:bg-bg-surface'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-0 divide-y md:divide-y-0 md:divide-x divide-border">
        {sipResults.map(sr => (
          <div key={sr.code} className={`p-4 ${sr.result?.currentValue === bestReturn && funds.length > 1 ? 'bg-metric-good/5' : ''}`}>
            <div className="flex items-center gap-2 mb-3">
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: sr.color }} />
              <span className="text-xs font-semibold text-text-primary truncate">{sr.name}</span>
              {sr.result?.currentValue === bestReturn && funds.length > 1 && (
                <span className="text-[10px] font-bold text-metric-good bg-metric-good/10 px-1.5 py-0.5 rounded">BEST</span>
              )}
            </div>

            {sr.result ? (
              <div className="space-y-3">
                <div className="flex justify-between items-end">
                  <div>
                    <div className="text-[10px] text-text-muted uppercase">Invested</div>
                    <div className="text-sm font-mono text-text-secondary">
                      ₹{sr.result.invested.toLocaleString('en-IN')}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] text-text-muted uppercase">Current Value</div>
                    <div className="text-sm font-mono font-semibold text-text-highlight">
                      ₹{sr.result.currentValue.toLocaleString('en-IN')}
                    </div>
                  </div>
                </div>

                {/* Visual bar */}
                <div className="relative h-2 bg-bg-surface rounded-full overflow-hidden">
                  <div
                    className="absolute inset-y-0 left-0 rounded-full transition-all duration-500"
                    style={{
                      width: `${Math.min((sr.result.currentValue / bestReturn) * 100, 100)}%`,
                      background: sr.color,
                    }}
                  />
                </div>

                <div className="flex justify-between">
                  <div className="flex items-center gap-1">
                    <TrendingUp className="w-3 h-3 text-metric-good" />
                    <span className={`text-xs font-mono font-semibold ${sr.result.totalReturn > 0 ? 'text-metric-good' : 'text-metric-bad'}`}>
                      {sr.result.totalReturn > 0 ? '+' : ''}{sr.result.totalReturn}%
                    </span>
                    <span className="text-[10px] text-text-muted">total</span>
                  </div>
                  <div>
                    <span className={`text-xs font-mono ${sr.result.annualizedReturn > 0 ? 'text-metric-good' : 'text-metric-bad'}`}>
                      ~{sr.result.annualizedReturn > 0 ? '+' : ''}{sr.result.annualizedReturn}%
                    </span>
                    <span className="text-[10px] text-text-muted"> CAGR</span>
                  </div>
                </div>

                <div className="text-[10px] text-text-muted">
                  {sr.result.installments} installments of ₹{sipAmount.toLocaleString('en-IN')}/month
                </div>
              </div>
            ) : (
              <div className="text-xs text-text-muted text-center py-4">
                Insufficient NAV data for {sipPeriod} SIP
              </div>
            )}
          </div>
        ))}
      </div>
    </motion.div>
  );
}

export default memo(SIPReturnsComparison);
