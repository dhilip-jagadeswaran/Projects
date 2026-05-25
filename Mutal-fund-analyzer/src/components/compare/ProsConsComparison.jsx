import { memo, useMemo } from 'react';
import { motion } from 'framer-motion';
import { ThumbsUp, ThumbsDown, Sparkles } from 'lucide-react';

function fname(f) {
  return f.meta?.scheme_name?.split(' ').slice(0, 4).join(' ') || `Scheme ${f.code}`;
}

function generateProsConsForFund(fund, allFunds) {
  const m = fund.metrics || {};
  const g = fund.growwInfo || {};
  const pros = [];
  const cons = [];

  // Compare against peers for relative judgments
  const peerMetrics = allFunds.map(f => f.metrics || {});

  // Returns
  if (m['1Y'] !== undefined) {
    const best1Y = Math.max(...peerMetrics.map(p => p['1Y'] ?? -Infinity));
    if (m['1Y'] === best1Y && allFunds.length > 1) {
      pros.push(`Best 1-year return (${m['1Y'] > 0 ? '+' : ''}${m['1Y']}%) among compared funds`);
    } else if (m['1Y'] > 15) {
      pros.push(`Strong 1-year return of ${m['1Y'] > 0 ? '+' : ''}${m['1Y']}%`);
    }
    if (m['1Y'] < 0) cons.push(`Negative 1-year return (${m['1Y']}%)`);
  }

  if (m['3Y'] !== undefined) {
    const best3Y = Math.max(...peerMetrics.map(p => p['3Y'] ?? -Infinity));
    if (m['3Y'] === best3Y && allFunds.length > 1) {
      pros.push(`Best 3-year CAGR (${m['3Y']}%) in this comparison`);
    }
  }

  // Risk-adjusted
  if (m.sharpe !== undefined) {
    if (m.sharpe > 1) pros.push(`Excellent Sharpe Ratio (${m.sharpe}) — superior risk-adjusted returns`);
    else if (m.sharpe < 0.3) cons.push(`Low Sharpe Ratio (${m.sharpe}) — poor risk-adjusted returns`);
  }

  // Alpha
  if (m.alpha !== undefined) {
    if (m.alpha > 2) pros.push(`Positive alpha (${m.alpha}%) — fund manager adds value over benchmark`);
    else if (m.alpha < -2) cons.push(`Negative alpha (${m.alpha}%) — underperforming benchmark`);
  }

  // Volatility
  if (m.volatility !== undefined) {
    const lowestVol = Math.min(...peerMetrics.filter(p => p.volatility !== undefined).map(p => p.volatility));
    if (m.volatility === lowestVol && allFunds.length > 1) {
      pros.push(`Lowest volatility (${m.volatility}%) — most stable among peers`);
    }
    if (m.volatility > 20) cons.push(`High volatility (${m.volatility}%) — significant price swings`);
  }

  // Max drawdown
  if (m.maxDrawdown !== undefined) {
    if (m.maxDrawdown > 35) cons.push(`Large max drawdown (−${m.maxDrawdown}%) — significant peak-to-trough loss`);
    else if (m.maxDrawdown < 15) pros.push(`Low max drawdown (−${m.maxDrawdown}%) — limited downside`);
  }

  // Consistency
  if (m.positiveMonthsPct !== undefined) {
    if (m.positiveMonthsPct > 65) pros.push(`Highly consistent — positive returns in ${m.positiveMonthsPct}% of months`);
    else if (m.positiveMonthsPct < 50) cons.push(`Inconsistent — positive returns in only ${m.positiveMonthsPct}% of months`);
  }

  // Expense ratio
  if (g.expenseRatio || m.expenseRatio) {
    const ter = g.expenseRatio || m.expenseRatio;
    if (ter < 0.5) pros.push(`Very low expense ratio (${ter}%) — cost efficient`);
    else if (ter > 1.5) cons.push(`High expense ratio (${ter}%) — eats into returns`);
  }

  // AUM
  if (g.aum || m.aum) {
    const aum = g.aum || m.aum;
    if (aum > 10000) pros.push(`Large AUM (₹${Number(aum).toLocaleString('en-IN')} Cr) — high investor trust`);
    else if (aum < 500) cons.push(`Small AUM (₹${Number(aum).toLocaleString('en-IN')} Cr) — lower liquidity risk`);
  }

  // Fund age
  if (m.fundAgeYears !== undefined) {
    if (m.fundAgeYears > 10) pros.push(`Well-established fund (${m.fundAgeYears}+ years track record)`);
    else if (m.fundAgeYears < 3) cons.push(`New fund (${m.fundAgeYears} years) — limited track record`);
  }

  return { pros: pros.slice(0, 5), cons: cons.slice(0, 5) };
}

function ProsConsComparison({ funds }) {
  const analysis = useMemo(() => {
    return funds.map(f => ({
      code: f.code,
      name: fname(f),
      color: f.color,
      ...generateProsConsForFund(f, funds),
    }));
  }, [funds]);

  const hasProsOrCons = analysis.some(a => a.pros.length > 0 || a.cons.length > 0);
  if (!hasProsOrCons) return null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.25 }}
      className="mb-6"
    >
      <div className="flex items-center gap-2 mb-3">
        <Sparkles className="w-4 h-4 text-accent-amber" />
        <h3 className="text-sm font-bold text-text-primary">Pros & Cons</h3>
        <span className="text-xs text-text-muted">— Auto-generated from fund metrics</span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {analysis.map(a => (
          <div key={a.code} className="glass-card overflow-hidden">
            <div className="px-4 py-3 border-b border-border flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: a.color }} />
              <span className="text-sm font-semibold text-text-primary truncate">{a.name}</span>
            </div>

            <div className="p-4 space-y-4">
              {/* Pros */}
              {a.pros.length > 0 && (
                <div>
                  <div className="flex items-center gap-1.5 mb-2">
                    <ThumbsUp className="w-3.5 h-3.5 text-metric-good" />
                    <span className="text-xs font-bold text-metric-good uppercase tracking-wider">Pros</span>
                  </div>
                  <ul className="space-y-1.5">
                    {a.pros.map((p, i) => (
                      <li key={i} className="flex items-start gap-2 text-xs text-text-secondary leading-relaxed">
                        <span className="text-metric-good mt-0.5 shrink-0">✓</span>
                        {p}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Cons */}
              {a.cons.length > 0 && (
                <div>
                  <div className="flex items-center gap-1.5 mb-2">
                    <ThumbsDown className="w-3.5 h-3.5 text-metric-bad" />
                    <span className="text-xs font-bold text-metric-bad uppercase tracking-wider">Cons</span>
                  </div>
                  <ul className="space-y-1.5">
                    {a.cons.map((c, i) => (
                      <li key={i} className="flex items-start gap-2 text-xs text-text-secondary leading-relaxed">
                        <span className="text-metric-bad mt-0.5 shrink-0">✗</span>
                        {c}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {a.pros.length === 0 && a.cons.length === 0 && (
                <div className="text-xs text-text-muted text-center py-2">Insufficient data</div>
              )}
            </div>
          </div>
        ))}
      </div>
    </motion.div>
  );
}

export default memo(ProsConsComparison);
