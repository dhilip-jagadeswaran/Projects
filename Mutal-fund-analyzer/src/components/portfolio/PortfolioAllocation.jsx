import { memo, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { PieChart } from 'lucide-react';

const COLORS = [
  '#f59e0b', '#14b8a6', '#6366f1', '#f43f5e', '#22c55e',
  '#3b82f6', '#a855f7', '#ec4899', '#06b6d4', '#84cc16',
  '#f97316', '#8b5cf6', '#10b981', '#ef4444', '#0ea5e9',
];

/**
 * Pure SVG Donut chart for portfolio allocation.
 * @param {Array} holdings — [{schemeName, investedAmount, units, schemeCode}]
 * @param {Object} liveNavs — {schemeCode: latestNAV}
 */
function PortfolioAllocation({ holdings, liveNavs }) {
  const [hovered, setHovered] = useState(null);

  const slices = useMemo(() => {
    if (!holdings || holdings.length === 0) return [];

    const items = holdings.map((h, i) => {
      const u = parseFloat(h.units) || 0;
      const inv = parseFloat(h.investedAmount) || 0;
      const liveNav = liveNavs[h.schemeCode] || (inv / u) || 0;
      const currentVal = u * liveNav;
      return {
        name: h.schemeName?.split(' ').slice(0, 4).join(' ') || `Fund ${i + 1}`,
        fullName: h.schemeName || `Fund ${i + 1}`,
        code: h.schemeCode,
        value: currentVal,
        invested: inv,
        color: COLORS[i % COLORS.length],
      };
    });

    const total = items.reduce((sum, s) => sum + s.value, 0);
    if (total <= 0) return [];

    return items
      .map(s => ({ ...s, pct: (s.value / total) * 100, total }))
      .sort((a, b) => b.value - a.value);
  }, [holdings, liveNavs]);

  const slicesWithAngles = useMemo(() => {
    return slices.reduce(
      (state, slice) => {
        const angle = (slice.pct / 100) * 360;
        const endAngle = state.startAngle + angle;

        return {
          startAngle: endAngle,
          items: [
            ...state.items,
            {
              ...slice,
              angle,
              startAngle: state.startAngle,
              endAngle,
            },
          ],
        };
      },
      { startAngle: -90, items: [] }
    ).items;
  }, [slices]);

  if (slices.length === 0) return null;

  // SVG Donut chart
  const cx = 100, cy = 100, R = 80, r = 50; // outer/inner radius

  const paths = slicesWithAngles.map((s, i) => {
    const { angle, startAngle, endAngle } = s;

    const isHovered = hovered === s.code;
    const scale = isHovered ? 1.04 : 1;

    // Full circle: SVG arc can't draw 360°, so split into two 180° arcs
    if (angle >= 359.99) {
      const d = [
        `M ${cx} ${cy - R}`,
        `A ${R} ${R} 0 1 1 ${cx} ${cy + R}`,
        `A ${R} ${R} 0 1 1 ${cx} ${cy - R}`,
        `Z`,
        `M ${cx} ${cy - r}`,
        `A ${r} ${r} 0 1 0 ${cx} ${cy + r}`,
        `A ${r} ${r} 0 1 0 ${cx} ${cy - r}`,
        `Z`,
      ].join(' ');

      return (
        <motion.path
          key={s.code || i}
          d={d}
          fill={s.color}
          fillRule="evenodd"
          fillOpacity={0.85}
          stroke="#0a0a10"
          strokeWidth="2"
          onMouseEnter={() => setHovered(s.code)}
          onMouseLeave={() => setHovered(null)}
          style={{ cursor: 'pointer', transformOrigin: `${cx}px ${cy}px`, scale }}
          initial={{ scale: 0, opacity: 0 }}
          animate={{ scale, opacity: 1 }}
          transition={{ duration: 0.5, ease: 'easeOut' }}
        />
      );
    }

    const startRad = (startAngle * Math.PI) / 180;
    const endRad = (endAngle * Math.PI) / 180;

    const x1 = cx + R * Math.cos(startRad);
    const y1 = cy + R * Math.sin(startRad);
    const x2 = cx + R * Math.cos(endRad);
    const y2 = cy + R * Math.sin(endRad);
    const x3 = cx + r * Math.cos(endRad);
    const y3 = cy + r * Math.sin(endRad);
    const x4 = cx + r * Math.cos(startRad);
    const y4 = cy + r * Math.sin(startRad);

    const largeArc = angle > 180 ? 1 : 0;

    const d = [
      `M ${x1} ${y1}`,
      `A ${R} ${R} 0 ${largeArc} 1 ${x2} ${y2}`,
      `L ${x3} ${y3}`,
      `A ${r} ${r} 0 ${largeArc} 0 ${x4} ${y4}`,
      'Z',
    ].join(' ');

    return (
      <motion.path
        key={s.code || i}
        d={d}
        fill={s.color}
        fillOpacity={hovered === null ? 0.85 : isHovered ? 1 : 0.35}
        stroke="#0a0a10"
        strokeWidth="2"
        onMouseEnter={() => setHovered(s.code)}
        onMouseLeave={() => setHovered(null)}
        style={{ cursor: 'pointer', transformOrigin: `${cx}px ${cy}px`, scale }}
        initial={{ scale: 0, opacity: 0 }}
        animate={{ scale, opacity: 1 }}
        transition={{ duration: 0.5, delay: i * 0.08, ease: 'easeOut' }}
      />
    );
  });

  const hoveredSlice = slicesWithAngles.find(s => s.code === hovered);

  return (
    <div className="bg-bg-surface border border-border rounded-xl p-5">
      <div className="flex items-center gap-2 mb-4">
        <PieChart className="w-5 h-5 text-accent-amber" />
        <div>
          <h3 className="text-sm font-bold text-text-highlight">Portfolio Allocation</h3>
          <p className="text-[0.65rem] text-text-muted">Weightage by current market value</p>
        </div>
      </div>

      <div className="flex flex-col md:flex-row items-center gap-6">
        {/* Donut Chart */}
        <div className="relative shrink-0">
          <svg viewBox="0 0 200 200" className="w-48 h-48">
            {paths}
          </svg>
          {/* Center label */}
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            {hoveredSlice ? (
              <>
                <span className="text-lg font-bold text-text-highlight">{hoveredSlice.pct.toFixed(1)}%</span>
                <span className="text-[0.6rem] text-text-muted max-w-[80px] text-center leading-tight">{hoveredSlice.name}</span>
              </>
            ) : (
              <>
                <span className="text-lg font-bold text-text-highlight">{slices.length}</span>
                <span className="text-[0.6rem] text-text-muted">Funds</span>
              </>
            )}
          </div>
        </div>

        {/* Legend */}
        <div className="flex-1 w-full space-y-1.5 max-h-[200px] overflow-y-auto">
          {slicesWithAngles.map((s, i) => {
            const isActive = hovered === s.code || hovered === null;
            return (
              <div
                key={s.code || i}
                className={`flex items-center gap-3 px-3 py-2 rounded-lg transition-all cursor-pointer ${
                  hovered === s.code ? 'bg-bg-card border border-border/50' : 'hover:bg-bg-card/50'
                }`}
                onMouseEnter={() => setHovered(s.code)}
                onMouseLeave={() => setHovered(null)}
              >
                <span className="w-3 h-3 rounded-full shrink-0" style={{ background: s.color }} />
                <span className={`text-xs flex-1 truncate transition-opacity ${isActive ? 'text-text-primary' : 'text-text-muted'}`}>
                  {s.name}
                </span>
                <span className={`text-xs font-mono font-bold transition-opacity ${isActive ? 'text-text-highlight' : 'text-text-muted'}`}>
                  {s.pct.toFixed(1)}%
                </span>
                <span className="text-[0.6rem] font-mono text-text-muted w-20 text-right">
                  ₹{s.value.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default memo(PortfolioAllocation);
