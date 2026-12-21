import { memo, useState, useMemo, useRef, useCallback } from 'react';
import { motion } from 'framer-motion';
import { parseDate, formatDateShort } from '../../utils/dateUtils';

const ROLLING_WINDOWS = [
  { key: '1Y', days: 365, label: '1 Year Rolling' },
  { key: '3Y', days: 365 * 3, label: '3 Year Rolling (CAGR)' },
  { key: '5Y', days: 365 * 5, label: '5 Year Rolling (CAGR)' },
];

const WINDOW_COLORS = {
  '1Y': '#f59e0b',
  '3Y': '#14b8a6',
  '5Y': '#6366f1',
};

function computeRollingReturns(navData, windowDays) {
  if (!navData || navData.length < 2) return [];

  const sorted = [...navData]
    .map(d => ({ date: d.date, nav: parseFloat(d.nav), ts: parseDate(d.date).getTime() }))
    .sort((a, b) => a.ts - b.ts);

  const windowMs = windowDays * 24 * 60 * 60 * 1000;
  const results = [];
  let startIdx = 0;

  for (let endIdx = 0; endIdx < sorted.length; endIdx++) {
    const endPoint = sorted[endIdx];

    while (startIdx < endIdx - 1 && sorted[startIdx + 1].ts <= endPoint.ts - windowMs) {
      startIdx++;
    }

    const startPoint = sorted[startIdx];
    const actualDays = (endPoint.ts - startPoint.ts) / (24 * 60 * 60 * 1000);

    if (actualDays < windowDays * 0.97 || startPoint.nav <= 0) continue;

    if (windowDays < 365) {
      const absoluteReturn = ((endPoint.nav - startPoint.nav) / startPoint.nav) * 100;
      results.push({ date: endPoint.date, ts: endPoint.ts, value: parseFloat(absoluteReturn.toFixed(2)) });
    } else {
      const years = actualDays / 365.25;
      const cagr = (Math.pow(endPoint.nav / startPoint.nav, 1 / years) - 1) * 100;
      results.push({ date: endPoint.date, ts: endPoint.ts, value: parseFloat(cagr.toFixed(2)) });
    }
  }

  return results;
}

function RollingReturnsChart({ navData }) {
  const [activeWindows, setActiveWindows] = useState(['1Y']);
  
  const [hover, setHover] = useState(null);
  const svgRef = useRef(null);

  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState(null);
  const [dragEnd, setDragEnd] = useState(null);
  const [selection, setSelection] = useState(null);

  const rollingData = useMemo(() => {
    const data = {};
    for (const w of ROLLING_WINDOWS) {
      data[w.key] = computeRollingReturns(navData, w.days);
    }
    return data;
  }, [navData]);

  const chartData = useMemo(() => {
    const dateMap = new Map();

    for (const wKey of activeWindows) {
      const series = rollingData[wKey] || [];
      for (const point of series) {
        const existing = dateMap.get(point.ts) || { date: point.date, ts: point.ts };
        existing[wKey] = point.value;
        dateMap.set(point.ts, existing);
      }
    }

    return [...dateMap.values()].sort((a, b) => a.ts - b.ts);
  }, [rollingData, activeWindows]);

  const stats = useMemo(() => {
    const result = {};
    for (const wKey of activeWindows) {
      const values = chartData.map(d => d[wKey]).filter(v => v !== undefined);
      if (values.length === 0) continue;
      result[wKey] = {
        min: Math.min(...values).toFixed(2),
        max: Math.max(...values).toFixed(2),
        avg: (values.reduce((s, v) => s + v, 0) / values.length).toFixed(2),
        positive: ((values.filter(v => v > 0).length / values.length) * 100).toFixed(0),
      };
    }
    return result;
  }, [chartData, activeWindows]);

  const toggleWindow = useCallback((key) => {
    setActiveWindows(prev => {
      const next = prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key];
      return next.length > 0 ? next : prev; // Prevent completely empty charts
    });
    setHover(null);
    setSelection(null);
    setIsDragging(false);
  }, []);

  const hasAnyData = Object.values(rollingData).some(arr => arr.length > 0);

  // ─── SVG Math & Dimensions ───────────────────────────────────────────────
  const W = 800, H = 280, PAD = { top: 20, right: 20, bottom: 24, left: 54 };
  const hasData = chartData.length >= 2 && activeWindows.length > 0;
  
  let globalMin = 0, globalMax = 1;
  if (hasData) {
    const allValues = chartData.flatMap(d => activeWindows.map(w => d[w] !== undefined ? d[w] : null)).filter(v => v !== null);
    if (allValues.length > 0) {
      globalMin = Math.min(...allValues);
      globalMax = Math.max(...allValues);
    }
  }
  
  const prRange = globalMax - globalMin || 1;
  const yMin = globalMin - prRange * 0.1;
  const yMax = globalMax + prRange * 0.1;
  const yRange = yMax - yMin;

  const xFor = useCallback(
    (i) => PAD.left + (i / Math.max(chartData.length - 1, 1)) * (W - PAD.left - PAD.right),
    [chartData.length]
  );
  const yFor = useCallback(
    (val) => PAD.top + (1 - (val - yMin) / yRange) * (H - PAD.top - PAD.bottom),
    [yMin, yRange]
  );

  // Generate paths for each active window
  const linesMap = useMemo(() => {
    const lines = {};
    for (const wKey of activeWindows) {
      const validPoints = [];
      chartData.forEach((d, i) => {
        if (d[wKey] !== undefined) {
          validPoints.push(`${xFor(i).toFixed(1)},${yFor(d[wKey]).toFixed(1)}`);
        }
      });
      lines[wKey] = validPoints.join(' ');
    }
    return lines;
  }, [chartData, activeWindows, xFor, yFor]);

  const yLabels = hasData ? [yMin, yMin + yRange * 0.25, yMin + yRange * 0.5, yMin + yRange * 0.75, yMax] : [];
  const labelIdxs = hasData ? [0, Math.floor(chartData.length * 0.25), Math.floor(chartData.length * 0.5), Math.floor(chartData.length * 0.75), chartData.length - 1] : [];

  // Drag handlers
  const getIdxFromClientX = clientX => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || !hasData) return null;
    const rawX = (clientX - rect.left) / rect.width * W;
    const idx = Math.round((rawX - PAD.left) / (W - PAD.left - PAD.right) * (chartData.length - 1));
    return Math.max(0, Math.min(chartData.length - 1, idx));
  };

  const handleMouseDown = e => {
    if (!hasData) return;
    const idx = getIdxFromClientX(e.clientX);
    if (idx === null) return;
    setIsDragging(true);
    setDragStart(idx);
    setDragEnd(idx);
    setSelection(null);
    setHover(null);
    e.preventDefault();
  };

  const rafRef = useRef(null);
  const handleMouseMove = e => {
    if (!hasData) return;
    if (rafRef.current) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      const idx = getIdxFromClientX(e.clientX);
      if (idx === null) return;
      if (isDragging) {
        setDragEnd(idx);
      } else {
        setHover({ i: idx, x: xFor(idx), point: chartData[idx] });
      }
    });
  };

  const handleMouseUp = () => {
    if (!isDragging) return;
    setIsDragging(false);
    if (dragStart !== null && dragEnd !== null) {
      const s = Math.min(dragStart, dragEnd);
      const e = Math.max(dragStart, dragEnd);
      if (e - s >= 1) {
        setSelection({ start: s, end: e });
      }
    }
    setDragStart(null);
    setDragEnd(null);
  };

  const handleMouseLeave = () => {
    if (isDragging) handleMouseUp();
    setHover(null);
  };

  const activeStart = isDragging
    ? (dragStart !== null && dragEnd !== null ? Math.min(dragStart, dragEnd) : null)
    : selection?.start ?? null;
  const activeEnd = isDragging
    ? (dragStart !== null && dragEnd !== null ? Math.max(dragStart, dragEnd) : null)
    : selection?.end ?? null;
  const hasSelection = activeStart !== null && activeEnd !== null && activeEnd > activeStart;

  const selMidX = hasSelection ? (xFor(activeStart) + xFor(activeEnd)) / 2 : 0;
  const badgeW = 160;
  // Dynamic height based on number of active windows plotted
  const badgeH = 26 + (activeWindows.length * 18);
  const badgeX = Math.min(Math.max(selMidX - badgeW / 2, PAD.left), W - PAD.right - badgeW);

  if (!hasAnyData) {
    return (
      <div className="bg-bg-card border border-border rounded-xl p-5">
        <h3 className="text-sm font-semibold text-text-secondary mb-3">Rolling Returns</h3>
        <div className="h-32 flex items-center justify-center text-text-muted text-sm">
          Not enough NAV history for rolling returns
        </div>
      </div>
    );
  }

  return (
    <div className="bg-bg-card border border-border rounded-xl p-5">
      {/* Header */}
      <div className="flex items-center justify-between mb-2 flex-wrap gap-2">
        <h3 className="text-sm font-semibold text-text-secondary">Rolling Returns</h3>
        <div className="flex items-center gap-2 flex-wrap">
          {selection && (
            <button
                onClick={() => setSelection(null)}
                className="px-2 py-1 rounded-md text-xs font-semibold text-text-muted hover:text-accent-rose hover:bg-accent-rose/10 transition-all mr-1"
                title="Clear selection"
            >✕ Clear</button>
          )}
          <div className="flex gap-1">
            {ROLLING_WINDOWS.map(w => {
              const hasWinData = rollingData[w.key]?.length > 0;
              const isActive = activeWindows.includes(w.key);
              return (
                <button
                  key={w.key}
                  onClick={() => hasWinData && toggleWindow(w.key)}
                  disabled={!hasWinData}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all ${
                    !hasWinData
                      ? 'text-text-muted/40 cursor-not-allowed'
                      : isActive
                        ? 'text-bg-primary'
                        : 'text-text-muted hover:text-text-primary hover:bg-bg-surface'
                  }`}
                  style={isActive && hasWinData ? { background: WINDOW_COLORS[w.key] } : undefined}
                  title={!hasWinData ? `Not enough data for ${w.key} rolling` : w.label}
                >
                  {w.key}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {hasData && (
          <div className="text-[0.65rem] text-text-muted mb-2 hidden sm:block">
              {!isDragging && !selection ? 'drag chart to measure shifted percentage behavior over period' : ' '}
          </div>
      )}

      {/* Chart */}
      <div className="relative mt-4">
        {chartData.length > 0 && activeWindows.length > 0 ? (
          <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`}
              className={`w-full select-none ${isDragging ? 'cursor-ew-resize' : 'cursor-crosshair'}`}
              style={{ display: 'block' }}
              onMouseDown={handleMouseDown}
              onMouseMove={handleMouseMove}
              onMouseUp={handleMouseUp}
              onMouseLeave={handleMouseLeave}
          >
            {/* Grid & labels */}
            {yLabels.map((p, i) => (
                <g key={`y${i}`}>
                    <line x1={PAD.left} x2={W - PAD.right} y1={yFor(p)} y2={yFor(p)} stroke="rgba(42,42,62,0.5)" strokeWidth="1" strokeDasharray="3 3" />
                    <text x={PAD.left - 6} y={yFor(p) + 4} textAnchor="end" fontSize="10" fill="#6b7280">{p.toFixed(1)}%</text>
                </g>
            ))}
            
            {/* Zero line */}
            <line x1={PAD.left} x2={W - PAD.right} y1={yFor(0)} y2={yFor(0)} stroke="#2a2a3e" strokeWidth="1.5" />

            {labelIdxs.map((idx, i) => (
                <text key={`x${i}`} x={xFor(idx)} y={H - 4} textAnchor="middle" fontSize="10" fill="#6b7280">{formatDateShort(chartData[idx].date)}</text>
            ))}

            {/* Lines */}
            {activeWindows.map(wKey => {
              if (!linesMap[wKey]) return null;
              return (
                <motion.polyline
                  key={wKey}
                  points={linesMap[wKey]}
                  fill="none"
                  stroke={WINDOW_COLORS[wKey]}
                  strokeWidth="1.8"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  initial={{ pathLength: 0, opacity: 0.2 }}
                  animate={{ pathLength: 1, opacity: 1 }}
                  transition={{ duration: 1.5, ease: "easeOut" }}
                />
              );
            })}

            {/* Selection Highlight */}
            {hasSelection && (
              <>
                  <rect x={PAD.left} y={PAD.top} width={xFor(activeStart) - PAD.left} height={H - PAD.top - PAD.bottom} fill="#00000040" />
                  <rect x={xFor(activeEnd)} y={PAD.top} width={W - PAD.right - xFor(activeEnd)} height={H - PAD.top - PAD.bottom} fill="#00000040" />
                  
                  <rect
                      x={xFor(activeStart)} y={PAD.top}
                      width={xFor(activeEnd) - xFor(activeStart)}
                      height={H - PAD.top - PAD.bottom}
                      fill="#6366f115"
                      stroke="#6366f1" strokeWidth="1" strokeOpacity="0.4"
                  />
                  <line x1={xFor(activeStart)} x2={xFor(activeStart)} y1={PAD.top} y2={H - PAD.bottom} stroke="#6366f1" strokeWidth="1" strokeOpacity="0.7" strokeDasharray="3,2" />
                  <line x1={xFor(activeEnd)} x2={xFor(activeEnd)} y1={PAD.top} y2={H - PAD.bottom} stroke="#6366f1" strokeWidth="1" strokeOpacity="0.7" strokeDasharray="3,2" />
                  
                  {/* Floating Selection Box */}
                  <g transform={`translate(${badgeX}, ${PAD.top - 8})`}>
                      <rect rx="6" width={badgeW} height={badgeH} fill="#0d1017" stroke="#333" strokeWidth="1" strokeOpacity="0.8" />
                      <text x="8" y="16" fontSize="9" fill="#9ca3af">
                          {parseDate(chartData[activeStart].date).toLocaleDateString('en-IN', { month: 'short', year: 'numeric'})} → {parseDate(chartData[activeEnd].date).toLocaleDateString('en-IN', { month: 'short', year: 'numeric'})}
                      </text>
                      
                      {activeWindows.map((wKey, i) => {
                        const vStart = chartData[activeStart][wKey];
                        const vEnd = chartData[activeEnd][wKey];
                        const hasPts = vStart !== undefined && vEnd !== undefined;
                        const diff = hasPts ? vEnd - vStart : 0;
                        const isUp = diff >= 0;
                        return (
                          <g key={`badge-${wKey}`} transform={`translate(8, ${28 + (i * 16)})`}>
                            <circle cx="2" cy="-4" r="3" fill={WINDOW_COLORS[wKey]} />
                            <text x="10" y="0" fontSize="11" fill="#e8e8f0">{wKey}</text>
                            
                            {hasPts ? (
                              <text x={badgeW - 16} y="0" fontSize="12" fontWeight="bold" fill={isUp ? '#22c55e' : '#f43f5e'} textAnchor="end">
                                {isUp ? '+' : ''}{diff.toFixed(2)}%
                              </text>
                            ) : (
                              <text x={badgeW - 16} y="0" fontSize="11" fill="#666" textAnchor="end">—</text>
                            )}
                          </g>
                        );
                      })}
                  </g>
              </>
            )}

            {/* Hover Tooltip */}
            {hover && !isDragging && !selection && (
              <g>
                <line x1={hover.x} x2={hover.x} y1={PAD.top} y2={H - PAD.bottom} stroke="#fff" strokeWidth="1" strokeDasharray="4 4" strokeOpacity="0.4" />
                {activeWindows.map(wKey => {
                  const val = hover.point[wKey];
                  if (val === undefined) return null;
                  return <circle key={`circ-${wKey}`} cx={hover.x} cy={yFor(val)} r="4" fill={WINDOW_COLORS[wKey]} stroke="#0a0a10" strokeWidth="1.5" />;
                })}
                
                {(() => {
                  const tipW = 120, tipH = 26 + (activeWindows.length * 16);
                  const tipX = hover.x > W * 0.65 ? hover.x - tipW - 12 : hover.x + 12;
                  // anchor tooltip near mouse y pos
                  let activeVals = activeWindows.map(w => hover.point[w]).filter(v => v !== undefined);
                  const meanVal = activeVals.length ? activeVals.reduce((a,b)=>a+b)/activeVals.length : 0;
                  const tipY = Math.max(PAD.top, yFor(meanVal) - tipH / 2);
                  
                  return (
                      <g transform={`translate(${tipX},${Math.min(tipY, H - PAD.bottom - tipH)})`}>
                          <rect rx="6" width={tipW} height={tipH} fill="#16162a" stroke="rgba(255,255,255,0.1)" strokeWidth="1" style={{ filter: 'drop-shadow(0 8px 16px rgba(0,0,0,0.5))' }} />
                          <text x="10" y="16" fontSize="10" fill="#9ca3af">{parseDate(hover.point.date).toLocaleDateString('en-IN', { month: 'short', year: 'numeric'})}</text>
                          
                          {activeWindows.map((wKey, i) => {
                            const val = hover.point[wKey];
                            return (
                              <g key={`tip-${wKey}`} transform={`translate(10, ${32 + (i * 16)})`}>
                                <circle cx="2" cy="-3" r="3" fill={WINDOW_COLORS[wKey]} />
                                <text x="10" y="0" fontSize="11" fill="#ccc">{wKey}</text>
                                <text x={tipW - 20} y="0" fontSize="12" fontWeight="bold" fill="#fff" textAnchor="end">
                                  {val !== undefined ? `${val.toFixed(2)}%` : '—'}
                                </text>
                              </g>
                            );
                          })}
                      </g>
                  );
                })()}
              </g>
            )}
          </svg>
        ) : (
          <div className="h-full flex items-center justify-center text-text-muted text-sm">
            Select a rolling window above
          </div>
        )}
      </div>

      {/* Stats Row */}
      {Object.keys(stats).length > 0 && (
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          {activeWindows.map(wKey => {
            const s = stats[wKey];
            if (!s) return null;
            return (
              <div
                key={wKey}
                className="bg-bg-surface/50 rounded-lg px-3 py-2 border border-border/50"
              >
                <div className="flex items-center gap-1.5 mb-1.5">
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ background: WINDOW_COLORS[wKey] }}
                  />
                  <span className="text-[0.65rem] font-semibold text-text-secondary uppercase tracking-wider">
                    {wKey} Rolling
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1 text-[0.65rem]">
                  <div>
                    <span className="text-text-muted block">Min</span>
                    <span className="text-metric-bad font-mono">{s.min}%</span>
                  </div>
                  <div>
                    <span className="text-text-muted block">Max</span>
                    <span className="text-metric-excellent font-mono">{s.max}%</span>
                  </div>
                  <div>
                    <span className="text-text-muted block">Avg</span>
                    <span className="text-text-primary font-mono">{s.avg}%</span>
                  </div>
                  <div>
                    <span className="text-text-muted block">+ve</span>
                    <span className="text-text-primary font-mono">{s.positive}%</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default memo(RollingReturnsChart);
