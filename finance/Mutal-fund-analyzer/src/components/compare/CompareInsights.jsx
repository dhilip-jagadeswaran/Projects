import { memo } from 'react';
import { motion } from 'framer-motion';
import { Star, Shield, TrendingUp, TrendingDown, Zap, AlertTriangle, CheckCircle, Info } from 'lucide-react';

/**
 * Build a composite attractiveness score for a fund.
 * Uses Sharpe, Alpha, 1Y/3Y returns, drawdown, positive months.
 */
function scoreAttractiveness(m) {
  if (!m) return 0;
  let score = 0;

  // Returns (40%)
  if (m['1Y'] !== undefined) score += Math.min(Math.max(m['1Y'], -10), 40) * 0.6;
  if (m['3Y'] !== undefined) score += Math.min(Math.max(m['3Y'], -5), 35) * 0.4;

  // Risk-adjusted (30%)
  if (m.sharpe !== undefined) score += m.sharpe * 8;
  if (m.sortino !== undefined) score += m.sortino * 4;

  // Alpha (15%) — meaningful only if exists
  if (m.alpha !== undefined) score += m.alpha * 0.5;

  // Consistency (10%)
  if (m.positiveMonthsPct !== undefined) score += (m.positiveMonthsPct - 50) * 0.15;

  // Penalize risk (5%)
  if (m.maxDrawdown !== undefined) score -= m.maxDrawdown * 0.1;

  return parseFloat(score.toFixed(2));
}

function InsightCard({ icon: Icon, iconColor, title, children, variant = 'default' }) {
  const variants = {
    default: 'border-border bg-bg-card',
    success: 'border-metric-good/30 bg-metric-good/5',
    warning: 'border-accent-amber/30 bg-accent-amber/5',
    danger: 'border-metric-bad/30 bg-metric-bad/5',
    info: 'border-accent-blue/30 bg-accent-blue/5',
  };
  return (
    <div className={`rounded-xl border p-4 ${variants[variant]}`}>
      <div className="flex items-start gap-3">
        <div className={`mt-0.5 shrink-0 ${iconColor}`}>
          <Icon className="w-4 h-4" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-xs font-bold text-text-secondary uppercase tracking-wider mb-1">{title}</div>
          <div className="text-sm text-text-primary leading-relaxed">{children}</div>
        </div>
      </div>
    </div>
  );
}

function fname(f) {
  return f.meta?.scheme_name?.split(' ').slice(0, 4).join(' ') || `Scheme ${f.code}`;
}

function CompareInsights({ funds }) {
  if (funds.length < 2) return null;

  const scored = funds.map(f => ({
    f,
    name: fname(f),
    score: scoreAttractiveness(f.metrics),
    m: f.metrics || {},
  })).sort((a, b) => b.score - a.score);

  const best = scored[0];
  const worst = scored[scored.length - 1];

  // Best Sharpe
  const bySharpe = [...funds]
    .filter(f => f.metrics?.sharpe !== undefined)
    .sort((a, b) => (b.metrics.sharpe || 0) - (a.metrics.sharpe || 0));
  const bestSharpe = bySharpe[0];

  // Best Alpha
  const byAlpha = [...funds]
    .filter(f => f.metrics?.alpha !== undefined)
    .sort((a, b) => (b.metrics.alpha || 0) - (a.metrics.alpha || 0));
  const bestAlpha = byAlpha[0];

  // Most consistent
  const byConsistency = [...funds]
    .filter(f => f.metrics?.positiveMonthsPct !== undefined)
    .sort((a, b) => (b.metrics.positiveMonthsPct || 0) - (a.metrics.positiveMonthsPct || 0));
  const mostConsistent = byConsistency[0];

  // Red flags
  const redFlags = [];
  funds.forEach(f => {
    const m = f.metrics || {};
    const n = fname(f);
    if (m.alpha !== undefined && m.alpha < -3) redFlags.push(`${n} has negative alpha (${m.alpha}%) — manager is underperforming the benchmark.`);
    if (m.maxDrawdown !== undefined && m.maxDrawdown > 40) redFlags.push(`${n} has extreme max drawdown (−${m.maxDrawdown}%) — recovered from major crashes.`);
    if (m.currentDrawdown !== undefined && m.currentDrawdown > 15) redFlags.push(`${n} is currently ${m.currentDrawdown}% below its all-time high — still in recovery.`);
    if (m.sharpe !== undefined && m.sharpe < 0) redFlags.push(`${n} has negative Sharpe (${m.sharpe}) — returns worse than the risk-free rate after adjusting for risk.`);
  });

  // Beta insights
  const betaInsights = [];
  funds.forEach(f => {
    const m = f.metrics || {};
    const n = fname(f);
    if (m.beta === undefined) return;
    if (m.beta < 0.7) betaInsights.push(`${n} (β=${m.beta}) — low beta, more stable than the market. Suitable for conservative investors.`);
    else if (m.beta > 1.3) betaInsights.push(`${n} (β=${m.beta}) — high beta, amplifies market moves. Higher risk, higher upside in bull markets.`);
    else betaInsights.push(`${n} (β=${m.beta}) — near-market beta. Returns closely track broader indices.`);
  });

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.05 }}
      className="mb-6"
    >
      <div className="flex items-center gap-2 mb-3">
        <Zap className="w-4 h-4 text-accent-amber" />
        <h3 className="text-sm font-bold text-text-primary">Smart Insights</h3>
        <span className="text-xs text-text-muted">— Data-driven analysis of the compared funds</span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">

        {/* Most Attractive */}
        <InsightCard icon={Star} iconColor="text-accent-amber" title="Most Attractive" variant="success">
          <span className="font-semibold text-metric-good">{best.name}</span> leads with the best overall score
          {best.m['1Y'] !== undefined && ` (${best.m['1Y'] > 0 ? '+' : ''}${best.m['1Y']}% 1Y return`}
          {best.m.sharpe !== undefined && `, Sharpe ${best.m.sharpe}`}
          {best.m['1Y'] !== undefined && ')'}. {scored.length > 1 && (
            <>Lowest scoring: <span className="text-text-secondary">{worst.name}</span>.</>
          )}
        </InsightCard>

        {/* Best Risk-Adjusted */}
        {bestSharpe && (
          <InsightCard icon={Shield} iconColor="text-accent-blue" title="Best Risk-Adjusted" variant="info">
            <span className="font-semibold">{fname(bestSharpe)}</span> offers the most return per unit of risk
            {bestSharpe.metrics?.sharpe !== undefined && (
              <>, with a Sharpe Ratio of <span className="font-mono text-metric-good">{bestSharpe.metrics.sharpe}</span>
              {bestSharpe.metrics.sharpe > 1 ? ' — excellent risk-adjusted returns.' : bestSharpe.metrics.sharpe > 0.5 ? ' — decent risk-adjusted returns.' : ' — below ideal (target >1).'}
              </>
            )}.
          </InsightCard>
        )}

        {/* Alpha Champion */}
        {bestAlpha && bestAlpha.metrics?.alpha !== undefined && (
          <InsightCard
            icon={TrendingUp}
            iconColor={bestAlpha.metrics.alpha > 0 ? 'text-metric-good' : 'text-metric-bad'}
            title="Fund Manager Value Add (Alpha)"
            variant={bestAlpha.metrics.alpha > 0 ? 'success' : 'warning'}
          >
            {bestAlpha.metrics.alpha > 0 ? (
              <><span className="font-semibold">{fname(bestAlpha)}</span> generates the most alpha (
              <span className="font-mono text-metric-good">+{bestAlpha.metrics.alpha}%</span>
              ) — the manager is beating the benchmark after risk adjustment.</>
            ) : (
              <>None of the compared funds generate positive alpha — all underperform the Nifty 50 benchmark on risk-adjusted basis. Consider an index fund.</>
            )}
          </InsightCard>
        )}

        {/* Most Consistent */}
        {mostConsistent && (
          <InsightCard icon={CheckCircle} iconColor="text-metric-good" title="Most Consistent" variant="success">
            <span className="font-semibold">{fname(mostConsistent)}</span> has positive returns in{' '}
            <span className="font-mono text-metric-good">{mostConsistent.metrics?.positiveMonthsPct}%</span> of months
            {mostConsistent.metrics?.avgMonthlyReturn !== undefined && (
              <>, averaging <span className="font-mono">{mostConsistent.metrics.avgMonthlyReturn > 0 ? '+' : ''}{mostConsistent.metrics.avgMonthlyReturn}%/month</span>
            </>
            )}. Consistent monthly performance reduces sequencing risk.
          </InsightCard>
        )}

        {/* Beta Summary */}
        {betaInsights.length > 0 && (
          <InsightCard icon={Info} iconColor="text-text-muted" title="Market Sensitivity (Beta)" variant="default">
            <ul className="space-y-1">
              {betaInsights.map((b, i) => <li key={i} className="text-text-secondary">{b}</li>)}
            </ul>
          </InsightCard>
        )}

        {/* Red Flags */}
        {redFlags.length > 0 && (
          <InsightCard icon={AlertTriangle} iconColor="text-accent-amber" title="⚠️ Watch Out" variant="warning">
            <ul className="space-y-1">
              {redFlags.map((rf, i) => (
                <li key={i} className="text-text-secondary">{rf}</li>
              ))}
            </ul>
          </InsightCard>
        )}

        {/* Verdict */}
        <InsightCard icon={Zap} iconColor="text-accent-amber" title="Verdict" variant="default">
          <span className="text-text-muted text-xs">
            This analysis is based solely on past performance and quantitative metrics. 
            <span className="text-accent-amber font-medium"> This is not investment advice.</span>{' '}
            A fund with high returns may carry higher risk. Always review fund objectives, 
            expense ratio, and consult a SEBI-registered advisor before investing.
          </span>
        </InsightCard>

      </div>
    </motion.div>
  );
}

export default memo(CompareInsights);
