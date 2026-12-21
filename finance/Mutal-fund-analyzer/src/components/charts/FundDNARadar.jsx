import { memo, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Dna, Info } from 'lucide-react';

/**
 * 5-axis Fund DNA Radar Chart (Enhanced)
 * Axes: Returns, Risk Management, Alpha, Consistency, Cost Efficiency
 * Each axis normalized to 0–100. Multiple funds can overlay.
 */

const AXES = [
  { key: 'returns', label: 'Returns', emoji: '📈', desc: '1Y + 3Y blend' },
  { key: 'risk', label: 'Risk Mgmt', emoji: '🛡️', desc: 'Low vol + shallow DD' },
  { key: 'alpha', label: 'Alpha', emoji: '⚡', desc: 'Outperformance' },
  { key: 'consistency', label: 'Consistency', emoji: '📊', desc: 'Positive months' },
  { key: 'cost', label: 'Cost', emoji: '💰', desc: 'Low expense ratio' },
];

const RINGS = [20, 40, 60, 80, 100];

function normalize(value, min, max) {
  if (value === null || value === undefined || isNaN(value)) return null;
  const clamped = Math.min(Math.max(value, min), max);
  return ((clamped - min) / (max - min)) * 100;
}

export function computeDNA(metrics) {
  if (!metrics) return null;
  const m = metrics;

  const r1Y = normalize(m['1Y'], -10, 35);
  const r3Y = normalize(m['3Y'], -5, 25);
  const returns = r1Y !== null && r3Y !== null
    ? r1Y * 0.5 + r3Y * 0.5
    : r1Y || r3Y || null;

  const volScore = m.volatility !== undefined ? normalize(100 - m.volatility, 60, 100) : null;
  const ddScore = m.maxDrawdown !== undefined ? normalize(100 - m.maxDrawdown, 50, 100) : null;
  const risk = volScore !== null && ddScore !== null
    ? volScore * 0.5 + ddScore * 0.5
    : volScore || ddScore || null;

  const alphaScore = m.alpha !== undefined ? normalize(m.alpha, -5, 10) : null;
  const sharpeBonus = m.sharpe !== undefined ? normalize(m.sharpe, -0.5, 2.5) : null;
  const alpha = alphaScore !== null && sharpeBonus !== null
    ? alphaScore * 0.6 + sharpeBonus * 0.4
    : alphaScore || sharpeBonus || null;

  const posMonths = m.positiveMonthsPct !== undefined ? normalize(m.positiveMonthsPct, 40, 75) : null;
  const sortScore = m.sortino !== undefined ? normalize(m.sortino, -0.5, 2.5) : null;
  const consistency = posMonths !== null && sortScore !== null
    ? posMonths * 0.6 + sortScore * 0.4
    : posMonths || sortScore || null;

  const expRatio = m.expenseRatio;
  const cost = expRatio !== undefined && expRatio !== null
    ? normalize(2.5 - expRatio, 0, 2.5) * 100 / 100
    : null;

  const scores = { returns, risk, alpha, consistency, cost };
  const validCount = Object.values(scores).filter(v => v !== null).length;
  if (validCount < 3) return null;

  Object.keys(scores).forEach(k => {
    if (scores[k] === null) scores[k] = 50;
    scores[k] = Math.round(Math.max(0, Math.min(100, scores[k])));
  });

  scores.overall = Math.round(
    AXES.reduce((sum, a) => sum + (scores[a.key] || 0), 0) / AXES.length
  );

  return scores;
}

function polarToXY(axisIndex, value, cx, cy, radius) {
  const angle = (Math.PI * 2 * axisIndex) / AXES.length - Math.PI / 2;
  const r = (value / 100) * radius;
  return { x: cx + r * Math.cos(angle), y: cy + r * Math.sin(angle) };
}

function getScoreLabel(score) {
  if (score >= 80) return { text: 'Excellent', color: '#22c55e', bg: 'bg-emerald-500/10' };
  if (score >= 60) return { text: 'Good', color: '#14b8a6', bg: 'bg-teal-500/10' };
  if (score >= 40) return { text: 'Average', color: '#f59e0b', bg: 'bg-amber-500/10' };
  if (score >= 20) return { text: 'Below Avg', color: '#f97316', bg: 'bg-orange-500/10' };
  return { text: 'Poor', color: '#f43f5e', bg: 'bg-red-500/10' };
}

function getAxisScoreColor(score) {
  if (score >= 70) return '#22c55e';
  if (score >= 50) return '#14b8a6';
  if (score >= 30) return '#f59e0b';
  return '#f43f5e';
}

function FundDNARadar({ funds }) {
  const [hoveredFund, setHoveredFund] = useState(null);
  const [showMethodology, setShowMethodology] = useState(false);

  const fundDNA = useMemo(() =>
    funds
      .map(f => ({
        name: f.name || f.meta?.scheme_name?.split(' ').slice(0, 4).join(' ') || 'Fund',
        fullName: f.name || f.meta?.scheme_name || 'Fund',
        color: f.color || '#f59e0b',
        code: f.code,
        dna: computeDNA(f.metrics),
      }))
      .filter(f => f.dna !== null),
    [funds]
  );

  if (fundDNA.length === 0) return null;

  // Larger viewBox to prevent label clipping
  const W = 520, H = 420;
  const cx = W / 2, cy = 190;
  const radius = 130;

  const activeFund = hoveredFund
    ? fundDNA.find(f => f.code === hoveredFund)
    : fundDNA.length === 1 ? fundDNA[0] : null;

  return (
    <div className="bg-bg-card border border-border rounded-xl p-5 overflow-hidden">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <Dna className="w-5 h-5 text-accent-amber" />
          <div>
            <h3 className="text-sm font-bold text-text-highlight">Fund DNA</h3>
            <p className="text-[0.65rem] text-text-muted">
              {fundDNA.length > 1 ? 'Hover to compare shapes' : '5-axis performance fingerprint'}
            </p>
          </div>
        </div>
        <button
          onClick={() => setShowMethodology(!showMethodology)}
          className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-[0.65rem] font-semibold text-text-muted hover:text-accent-amber hover:bg-accent-amber/5 border border-border/50 hover:border-accent-amber/30 transition-all"
        >
          <Info className="w-3 h-3" />
          {showMethodology ? 'Hide' : 'How is this calculated?'}
        </button>
      </div>

      {/* Methodology Explainer */}
      {showMethodology && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          className="mb-4 p-4 rounded-xl bg-bg-surface border border-border/50 text-xs text-text-secondary leading-relaxed"
        >
          <p className="text-text-highlight font-bold mb-2 text-sm">📐 Methodology — Full Transparency</p>
          <p className="mb-3 text-text-muted">
            Each axis is calculated from publicly available AMFI/NAV data. No opinions, no black boxes. Every score is a linear normalization to 0–100.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-2.5 rounded-lg bg-bg-card/50 border border-border/30">
              <p className="font-bold text-text-primary mb-1">📈 Returns (0–100)</p>
              <p className="text-[0.65rem]">50% × <span className="text-accent-amber">1Y return</span> (−10% → 35% range) + 50% × <span className="text-accent-amber">3Y CAGR</span> (−5% → 25% range)</p>
              <p className="text-[0.6rem] text-text-muted mt-1">Blends short-term momentum with medium-term compounding.</p>
            </div>
            <div className="p-2.5 rounded-lg bg-bg-card/50 border border-border/30">
              <p className="font-bold text-text-primary mb-1">🛡️ Risk Management (0–100)</p>
              <p className="text-[0.65rem]">50% × <span className="text-accent-teal">Inverted Volatility</span> + 50% × <span className="text-accent-teal">Inverted Max Drawdown</span></p>
              <p className="text-[0.6rem] text-text-muted mt-1">Lower volatility + shallower drawdowns = higher score.</p>
            </div>
            <div className="p-2.5 rounded-lg bg-bg-card/50 border border-border/30">
              <p className="font-bold text-text-primary mb-1">⚡ Alpha (0–100)</p>
              <p className="text-[0.65rem]">60% × <span className="text-accent-indigo">Alpha</span> (−5 → 10 range) + 40% × <span className="text-accent-indigo">Sharpe Ratio</span> (−0.5 → 2.5 range)</p>
              <p className="text-[0.6rem] text-text-muted mt-1">Measures outperformance vs. benchmark, risk-adjusted.</p>
            </div>
            <div className="p-2.5 rounded-lg bg-bg-card/50 border border-border/30">
              <p className="font-bold text-text-primary mb-1">📊 Consistency (0–100)</p>
              <p className="text-[0.65rem]">60% × <span className="text-accent-amber">Positive Months %</span> (40% → 75% range) + 40% × <span className="text-accent-amber">Sortino Ratio</span> (−0.5 → 2.5 range)</p>
              <p className="text-[0.6rem] text-text-muted mt-1">How reliably the fund delivers positive returns.</p>
            </div>
            <div className="p-2.5 rounded-lg bg-bg-card/50 border border-border/30 sm:col-span-2">
              <p className="font-bold text-text-primary mb-1">💰 Cost Efficiency (0–100)</p>
              <p className="text-[0.65rem]"><span className="text-accent-amber">Expense Ratio</span> inverted: 0% TER → 100 score, 2.5% TER → 0 score</p>
              <p className="text-[0.6rem] text-text-muted mt-1">Lower costs = higher score. Direct plans naturally score higher.</p>
            </div>
          </div>

          <div className="mt-3 p-2.5 rounded-lg bg-accent-amber/5 border border-accent-amber/10">
            <p className="text-[0.65rem]">
              <strong className="text-accent-amber">Overall Score</strong> = Simple average of all 5 axes. If a metric is unavailable, it defaults to 50 (neutral). At least 3 of 5 axes must have real data to show the radar.
            </p>
          </div>

          <p className="mt-2 text-[0.6rem] text-text-muted italic">
            Source: All inputs derived from NAV history (AMFI API) and Groww public data. No proprietary models or paid ratings. You can verify every number on the fund detail page.
          </p>
        </motion.div>
      )}

      <div className="flex flex-col lg:flex-row items-center gap-4">
        {/* ─── Radar Chart ─── */}
        <div className="flex-1 w-full min-w-0">
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ display: 'block', maxHeight: '380px' }}>
            <defs>
              {/* Glow filter */}
              {fundDNA.map((fd, i) => (
                <filter key={`glow-${i}`} id={`dna-glow-${fd.code || i}`} x="-50%" y="-50%" width="200%" height="200%">
                  <feGaussianBlur stdDeviation="4" result="blur" />
                  <feFlood floodColor={fd.color} floodOpacity="0.3" result="color" />
                  <feComposite in="color" in2="blur" operator="in" result="glow" />
                  <feMerge>
                    <feMergeNode in="glow" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              ))}
              {/* Gradient fills */}
              {fundDNA.map((fd, i) => (
                <radialGradient key={`grad-${i}`} id={`dna-grad-${fd.code || i}`} cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor={fd.color} stopOpacity="0.4" />
                  <stop offset="100%" stopColor={fd.color} stopOpacity="0.08" />
                </radialGradient>
              ))}
            </defs>

            {/* Background fill */}
            <rect x="0" y="0" width={W} height={H} fill="transparent" />

            {/* Ring grid with subtle fill */}
            {RINGS.map((ring, ri) => {
              const points = AXES.map((_, i) => {
                const p = polarToXY(i, ring, cx, cy, radius);
                return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
              }).join(' ');
              return (
                <polygon
                  key={ring}
                  points={points}
                  fill={ri === 0 ? 'rgba(42,42,62,0.3)' : 'none'}
                  stroke="rgba(42,42,62,0.7)"
                  strokeWidth={ring === 100 ? 1.5 : 0.6}
                  strokeDasharray={ring === 100 ? 'none' : '3 3'}
                />
              );
            })}

            {/* Axis lines */}
            {AXES.map((_, i) => {
              const p = polarToXY(i, 100, cx, cy, radius);
              return (
                <line
                  key={`axis-${i}`}
                  x1={cx} y1={cy} x2={p.x} y2={p.y}
                  stroke="rgba(42,42,62,0.6)"
                  strokeWidth="0.8"
                />
              );
            })}

            {/* Ring labels (on the Returns axis) */}
            {RINGS.filter(r => r % 40 === 0 || r === 100).map(ring => {
              const p = polarToXY(0, ring, cx, cy, radius);
              return (
                <text
                  key={`rl-${ring}`}
                  x={p.x + 8} y={p.y + 4}
                  fontSize="9" fill="#6b7280" fillOpacity="0.5"
                  fontFamily="monospace"
                >
                  {ring}
                </text>
              );
            })}

            {/* Fund polygons */}
            {fundDNA.map((fd, fi) => {
              const points = AXES.map((axis, i) => {
                const val = fd.dna[axis.key] || 0;
                const p = polarToXY(i, val, cx, cy, radius);
                return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
              }).join(' ');

              const isActive = hoveredFund === null || hoveredFund === fd.code;
              const fillOpacity = hoveredFund === null ? 0.2 : hoveredFund === fd.code ? 0.35 : 0.03;
              const strokeOp = isActive ? 1 : 0.15;

              return (
                <motion.g
                  key={fd.code || fi}
                  onMouseEnter={() => setHoveredFund(fd.code)}
                  onMouseLeave={() => setHoveredFund(null)}
                  style={{ cursor: 'pointer' }}
                >
                  {/* Glow polygon (behind) */}
                  {isActive && (
                    <polygon
                      points={points}
                      fill={`url(#dna-grad-${fd.code || fi})`}
                      stroke="none"
                      opacity={hoveredFund === fd.code ? 0.6 : 0.3}
                    />
                  )}
                  {/* Main polygon */}
                  <motion.polygon
                    points={points}
                    fill={fd.color}
                    fillOpacity={fillOpacity}
                    stroke={fd.color}
                    strokeWidth={isActive ? 2.5 : 1}
                    strokeOpacity={strokeOp}
                    strokeLinejoin="round"
                    filter={hoveredFund === fd.code ? `url(#dna-glow-${fd.code || fi})` : undefined}
                    initial={{ scale: 0, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ duration: 0.6, delay: fi * 0.15, ease: 'easeOut' }}
                    style={{ transformOrigin: `${cx}px ${cy}px` }}
                  />
                  {/* Data dots */}
                  {AXES.map((axis, i) => {
                    const val = fd.dna[axis.key] || 0;
                    const p = polarToXY(i, val, cx, cy, radius);
                    return (
                      <motion.circle
                        key={`${fd.code}-d-${i}`}
                        cx={p.x} cy={p.y} r={isActive ? 4 : 2.5}
                        fill={fd.color}
                        stroke="#0a0a10" strokeWidth="2"
                        opacity={isActive ? 1 : 0.3}
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        transition={{ duration: 0.3, delay: fi * 0.15 + i * 0.05 }}
                      />
                    );
                  })}
                </motion.g>
              );
            })}

            {/* Axis labels + scores */}
            {AXES.map((axis, i) => {
              const p = polarToXY(i, 100, cx, cy, radius);
              const isTop = i === 0;
              const isLeft = i === 3 || i === 4;
              const isRight = i === 1 || i === 2;
              const isBottomLeft = i === 3;
              const isBottomRight = i === 2;

              const offsetX = isLeft ? -18 : isRight ? 18 : 0;
              const offsetY = isTop ? -20 : (isBottomLeft || isBottomRight) ? 22 : (i === 4 || i === 1) ? 4 : 0;
              const lx = p.x + offsetX;
              const ly = p.y + offsetY;
              const anchor = isLeft ? 'end' : isRight ? 'start' : 'middle';

              const scoreVal = activeFund?.dna[axis.key];
              const scoreColor = scoreVal !== undefined ? getAxisScoreColor(scoreVal) : '#6b7280';

              return (
                <g key={`lbl-${i}`}>
                  <text
                    x={lx} y={ly}
                    textAnchor={anchor}
                    fontSize="11" fontWeight="700" fill="#e8e8f0"
                    letterSpacing="0.02em"
                  >
                    {axis.emoji} {axis.label}
                  </text>
                  {activeFund && scoreVal !== undefined && (
                    <text
                      x={lx} y={ly + 14}
                      textAnchor={anchor}
                      fontSize="11" fontWeight="800"
                      fill={scoreColor}
                      fontFamily="monospace"
                    >
                      {scoreVal}/100
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>

        {/* ─── Score Breakdown Panel ─── */}
        <div className="lg:w-56 w-full shrink-0 space-y-3">
          {fundDNA.map((fd, fi) => {
            const label = getScoreLabel(fd.dna.overall);
            const isActive = hoveredFund === fd.code || hoveredFund === null;

            return (
              <motion.div
                key={fd.code || fi}
                className={`rounded-xl border p-3 transition-all cursor-pointer ${
                  hoveredFund === fd.code
                    ? 'border-border-hover bg-bg-surface shadow-lg'
                    : 'border-border/50 bg-bg-card/50 hover:border-border'
                }`}
                onMouseEnter={() => setHoveredFund(fd.code)}
                onMouseLeave={() => setHoveredFund(null)}
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: fi * 0.1 }}
              >
                {/* Fund name + overall */}
                <div className="flex items-center gap-2 mb-2.5">
                  <span className="w-3 h-3 rounded-full shrink-0" style={{ background: fd.color }} />
                  <span className={`text-xs font-semibold truncate flex-1 ${isActive ? 'text-text-primary' : 'text-text-muted'}`}>
                    {fd.name}
                  </span>
                </div>

                {/* Overall score */}
                <div className="flex items-center gap-2 mb-3">
                  <span className="text-2xl font-black" style={{ color: label.color }}>
                    {fd.dna.overall}
                  </span>
                  <div>
                    <span className="text-[0.6rem] text-text-muted block leading-tight">/100</span>
                    <span className={`text-[0.6rem] font-bold px-1.5 py-0.5 rounded ${label.bg}`} style={{ color: label.color }}>
                      {label.text}
                    </span>
                  </div>
                </div>

                {/* Axis score bars */}
                <div className="space-y-1.5">
                  {AXES.map(axis => {
                    const val = fd.dna[axis.key] || 0;
                    const barColor = getAxisScoreColor(val);
                    return (
                      <div key={axis.key} className="flex items-center gap-2">
                        <span className="text-[0.55rem] text-text-muted w-12 truncate">{axis.emoji} {axis.label.split(' ')[0]}</span>
                        <div className="flex-1 h-1.5 bg-bg-primary/50 rounded-full overflow-hidden">
                          <motion.div
                            className="h-full rounded-full"
                            style={{ background: barColor }}
                            initial={{ width: 0 }}
                            animate={{ width: `${val}%` }}
                            transition={{ duration: 0.8, delay: fi * 0.1 + 0.2, ease: 'easeOut' }}
                          />
                        </div>
                        <span className="text-[0.6rem] font-mono font-bold w-6 text-right" style={{ color: barColor }}>
                          {val}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default memo(FundDNARadar);
