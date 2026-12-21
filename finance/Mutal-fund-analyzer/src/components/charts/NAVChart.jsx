import { memo, useState, useMemo, useRef, useCallback, useId } from 'react';
import { motion } from 'framer-motion';
import { parseDate, formatDateShort } from '../../utils/dateUtils';

const PERIODS = [
  { key: '1M', days: 30 },
  { key: '3M', days: 91 },
  { key: '6M', days: 182 },
  { key: '1Y', days: 365 },
  { key: '3Y', days: 1095 },
  { key: '5Y', days: 1825 },
  { key: 'Max', days: Infinity },
];

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function calcCagr(startNav, endNav, startTs, endTs) {
    if (!(startNav > 0) || !(endNav > 0) || !(endTs > startTs)) return null;
    const days = (endTs - startTs) / MS_PER_DAY;
    // Standard MF convention: show CAGR for ~1Y+ periods (360d tolerates weekend/holiday cutoffs)
    if (days < 360) return null;
    const years = days / 365.25;
    const value = (Math.pow(endNav / startNav, 1 / years) - 1) * 100;
    return Number.isFinite(value) ? { value, years } : null;
}

function NAVChart({ navData, marketPE = null }) {
    const [period, setPeriod] = useState('1Y');
    const [periodTs, setPeriodTs] = useState(() => Date.now());
    const [hover, setHover] = useState(null);
    const svgRef = useRef(null);
    const gradientId = useId().replace(/:/g, '_');

    // Drag-to-select state
    const [isDragging, setIsDragging] = useState(false);
    const [dragStart, setDragStart] = useState(null);
    const [dragEnd, setDragEnd] = useState(null);
    const [selection, setSelection] = useState(null);

    // P/E zone colours
    const PE_ZONE = {
        cheap:     { bg: 'bg-emerald-500/15', text: 'text-emerald-400', border: 'border-emerald-500/20' },
        fair:      { bg: 'bg-amber-500/15',   text: 'text-amber-400',   border: 'border-amber-500/20'   },
        elevated:  { bg: 'bg-orange-500/15',  text: 'text-orange-400',  border: 'border-orange-500/20'  },
        expensive: { bg: 'bg-rose-500/15',    text: 'text-rose-400',    border: 'border-rose-500/20'    },
    };
    const peStyle = marketPE ? (PE_ZONE[marketPE.zone] || PE_ZONE.fair) : null;


    // Filter and prepare chartData
    const chartData = useMemo(() => {
        if (!navData || navData.length === 0) return [];
        const sorted = [...navData].sort((a, b) => parseDate(a.date) - parseDate(b.date));
        const selectedPeriod = PERIODS.find(p => p.key === period);
        const cutoffDate = selectedPeriod.days === Infinity 
            ? new Date(0) 
            : new Date(periodTs - selectedPeriod.days * 24 * 60 * 60 * 1000);
        
        const filtered = sorted.filter(d => parseDate(d.date) >= cutoffDate);
        const step = Math.max(1, Math.floor(filtered.length / 500));
        return filtered
            .filter((_, i) => i % step === 0 || i === filtered.length - 1)
            .map(d => ({ date: d.date, nav: parseFloat(d.nav), ts: parseDate(d.date).getTime() }));
    }, [navData, period, periodTs]);

    const handlePeriodChange = useCallback((key) => {
        setPeriod(key);
        setPeriodTs(Date.now());
        setHover(null);
        setSelection(null);
        setIsDragging(false);
    }, []);

    // SVG parameters
    const W = 800, H = 260, PAD = { top: 16, right: 16, bottom: 24, left: 50 };
    const hasData = chartData.length >= 2;
    const navs = hasData ? chartData.map(c => c.nav) : [0, 1];
    const minNav = Math.min(...navs);
    const maxNav = Math.max(...navs);
    const rangeParams = maxNav - minNav || 1;
    
    // Add padding to top and bottom bounds
    const minP = minNav - rangeParams * 0.05;
    const maxP = maxNav + rangeParams * 0.05;
    const prRange = maxP - minP;

    const returnPct = useMemo(() => {
        if (!hasData) return null;
        const start = chartData[0].nav;
        const end = chartData[chartData.length - 1].nav;
        return ((end - start) / start * 100);
    }, [chartData, hasData]);

    const cagr = useMemo(() => {
        if (!hasData) return null;
        const first = chartData[0];
        const last = chartData[chartData.length - 1];
        return calcCagr(first.nav, last.nav, first.ts, last.ts);
    }, [chartData, hasData]);

    const isPositiveGlobal = returnPct !== null && returnPct >= 0;
    const lineColor = isPositiveGlobal ? '#22c55e' : '#f43f5e';
    const gradId = `navGrad_${gradientId}`;

    const xFor = useCallback(
        (i) => PAD.left + (i / Math.max(chartData.length - 1, 1)) * (W - PAD.left - PAD.right),
        [chartData.length]
    );
    const yFor = useCallback(
        (value) => PAD.top + (1 - (value - minP) / prRange) * (H - PAD.top - PAD.bottom),
        [minP, prRange]
    );

    const pts = useMemo(() => hasData ? navs.map((v, i) => `${xFor(i).toFixed(1)},${yFor(v).toFixed(1)}`).join(' ') : '', [hasData, navs, xFor, yFor]);
    const areaPath = useMemo(() => hasData
        ? `M${xFor(0).toFixed(1)},${yFor(navs[0]).toFixed(1)} ` +
        navs.slice(1).map((v, i) => `L${xFor(i + 1).toFixed(1)},${yFor(v).toFixed(1)}`).join(' ') +
        ` L${xFor(navs.length - 1).toFixed(1)},${(H - PAD.bottom).toFixed(1)} L${PAD.left},${(H - PAD.bottom).toFixed(1)} Z`
        : '', [hasData, navs, xFor, yFor]);

    const labelIdxs = hasData ? [0, Math.floor(chartData.length * 0.25), Math.floor(chartData.length * 0.5), Math.floor(chartData.length * 0.75), chartData.length - 1] : [];
    const fmtTs = ts => formatDateShort(ts);

    const yLabels = hasData ? [minP, minP + prRange * 0.33, minP + prRange * 0.66, maxP] : [];
    const fmtYLabel = v => `₹${v.toFixed(1)}`;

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
                setHover({ i: idx, x: xFor(idx), y: yFor(navs[idx]), point: chartData[idx], val: navs[idx] });
            }
        });
    };

    const handleMouseUp = () => {
        if (!isDragging) return;
        setIsDragging(false);
        if (dragStart !== null && dragEnd !== null) {
            const s = Math.min(dragStart, dragEnd);
            const e = Math.max(dragStart, dragEnd);
            if (e - s >= 1) { // allow small drag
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

    const selReturn = hasSelection
        ? ((navs[activeEnd] - navs[activeStart]) / navs[activeStart]) * 100
        : null;
    const selCagr = hasSelection
        ? calcCagr(navs[activeStart], navs[activeEnd], chartData[activeStart].ts, chartData[activeEnd].ts)
        : null;
    const selColor = selReturn !== null ? (selReturn >= 0 ? '#22c55e' : '#ef4444') : '#f59e0b';
    
    const selMidX = hasSelection ? (xFor(activeStart) + xFor(activeEnd)) / 2 : 0;
    const badgeW = 176, badgeH = selCagr ? 62 : 46;
    const badgeX = Math.min(Math.max(selMidX - badgeW / 2, PAD.left), W - PAD.right - badgeW);

    return (
        <div className="bg-bg-card border border-border rounded-xl p-5">
            {/* Header */}
            <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm text-text-secondary font-medium">NAV History</span>
                    {returnPct !== null && (
                        <span
                            className={`metric-pill ${isPositiveGlobal ? 'bg-metric-excellent/10 text-metric-excellent' : 'bg-metric-bad/10 text-metric-bad'}`}
                            title={`Absolute return over ${period}`}
                        >
                            {isPositiveGlobal ? '+' : ''}{returnPct.toFixed(2)}%
                        </span>
                    )}
                    {cagr !== null && (
                        <span
                            className={`metric-pill border ${
                                cagr.value >= 0
                                    ? 'bg-accent-teal/10 text-accent-teal border-accent-teal/25'
                                    : 'bg-metric-bad/10 text-metric-bad border-metric-bad/25'
                            }`}
                            title={`Compound Annual Growth Rate over ${cagr.years.toFixed(2)} years`}
                        >
                            {cagr.value >= 0 ? '+' : ''}{cagr.value.toFixed(2)}% CAGR
                        </span>
                    )}
                    {/* Nifty 50 P/E Badge */}
                    {marketPE && peStyle && (
                        <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[0.65rem] font-semibold ${peStyle.bg} ${peStyle.text} ${peStyle.border} cursor-default`}
                            title={`Nifty 50 as of ${marketPE.asOf} · P/B: ${marketPE.pb ?? '—'} · Div Yield: ${marketPE.dy ?? '—'}%`}
                        >
                            <span className="opacity-60">Nifty P/E</span>
                            <span className="font-bold">{marketPE.pe ?? '—'}</span>
                            <span className={`ml-0.5 px-1 rounded text-[0.55rem] font-bold ${peStyle.text} opacity-80`}>{marketPE.zoneLabel}</span>
                        </span>
                    )}
                </div>
                <div className="flex items-center gap-1">
                    {selection && (
                        <button
                            onClick={() => setSelection(null)}
                            className="px-2 py-1 rounded-md text-xs font-semibold text-text-muted hover:text-accent-rose hover:bg-accent-rose/10 transition-all mr-1"
                            title="Clear selection"
                        >✕ Clear</button>
                    )}
                    {PERIODS.map(p => (
                        <button
                            key={p.key}
                            onClick={() => handlePeriodChange(p.key)}
                            className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all ${
                                period === p.key
                                    ? 'bg-accent-amber/20 text-accent-amber border border-accent-amber/40'
                                    : 'text-text-muted hover:text-text-primary hover:bg-bg-surface'
                            }`}
                        >
                            {p.key}
                        </button>
                    ))}
                </div>
            </div>

            {hasData && (
                <div className="text-[0.65rem] text-text-muted mb-2 -mt-2">
                    {!isDragging && !selection ? 'drag over the chart to measure specific return periods' : ' '}
                </div>
            )}


            {/* Chart */}
            <div className="relative">
                {!hasData ? (
                    <div className="h-48 flex items-center justify-center text-text-muted text-sm">No data available</div>
                ) : (
                    <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`}
                        className={`w-full select-none ${isDragging ? 'cursor-ew-resize' : 'cursor-crosshair'}`}
                        style={{ display: 'block' }}
                        onMouseDown={handleMouseDown}
                        onMouseMove={handleMouseMove}
                        onMouseUp={handleMouseUp}
                        onMouseLeave={handleMouseLeave}
                    >
                        <defs>
                            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor={lineColor} stopOpacity="0.3" />
                                <stop offset="100%" stopColor={lineColor} stopOpacity="0.01" />
                            </linearGradient>
                        </defs>

                        {/* Grid + Y labels */}
                        {yLabels.map((p, i) => (
                            <g key={i}>
                                <line x1={PAD.left} x2={W - PAD.right} y1={yFor(p)} y2={yFor(p)} stroke="#ffffff10" strokeWidth="1" strokeDasharray="3 3" />
                                <text x={PAD.left - 6} y={yFor(p) + 4} textAnchor="end" fontSize="10" fill="#6b7280">{fmtYLabel(p)}</text>
                            </g>
                        ))}
                        {/* X labels */}
                        {labelIdxs.map((idx, i) => (
                            <text key={i} x={xFor(idx)} y={H - 4} textAnchor="middle" fontSize="10" fill="#6b7280">{fmtTs(chartData[idx].date)}</text>
                        ))}

                        {/* Chart lines */}
                        <motion.path 
                            d={areaPath} 
                            fill={`url(#${gradId})`} 
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            transition={{ duration: 1, delay: 0.3 }}
                        />
                        <motion.polyline 
                            points={pts} 
                            fill="none" 
                            stroke={lineColor} 
                            strokeWidth="2" 
                            strokeLinejoin="round" 
                            strokeLinecap="round" 
                            initial={{ pathLength: 0, opacity: 0.5 }}
                            animate={{ pathLength: 1, opacity: 1 }}
                            transition={{ duration: 1.2, ease: "easeOut" }}
                        />

                        {/* Selection Highlight */}
                        {hasSelection && (
                            <>
                                <rect x={PAD.left} y={PAD.top} width={xFor(activeStart) - PAD.left} height={H - PAD.top - PAD.bottom} fill="#00000040" />
                                <rect x={xFor(activeEnd)} y={PAD.top} width={W - PAD.right - xFor(activeEnd)} height={H - PAD.top - PAD.bottom} fill="#00000040" />
                                
                                <rect
                                    x={xFor(activeStart)} y={PAD.top}
                                    width={xFor(activeEnd) - xFor(activeStart)}
                                    height={H - PAD.top - PAD.bottom}
                                    fill={selReturn >= 0 ? '#22c55e15' : '#ef444415'}
                                    stroke={selColor} strokeWidth="1" strokeOpacity="0.5"
                                />
                                <line x1={xFor(activeStart)} x2={xFor(activeStart)} y1={PAD.top} y2={H - PAD.bottom} stroke={selColor} strokeWidth="1.5" strokeOpacity="0.7" strokeDasharray="3,2" />
                                <line x1={xFor(activeEnd)} x2={xFor(activeEnd)} y1={PAD.top} y2={H - PAD.bottom} stroke={selColor} strokeWidth="1.5" strokeOpacity="0.7" strokeDasharray="3,2" />
                                
                                <circle cx={xFor(activeStart)} cy={yFor(navs[activeStart])} r="4" fill={selColor} stroke="#fff" strokeWidth="1.5" />
                                <circle cx={xFor(activeEnd)} cy={yFor(navs[activeEnd])} r="4" fill={selColor} stroke="#fff" strokeWidth="1.5" />
                                
                                <g transform={`translate(${badgeX}, ${PAD.top - 2})`}>
                                    <rect rx="7" width={badgeW} height={badgeH} fill="#0f1117" stroke={selColor} strokeWidth="1.2" strokeOpacity="0.9" />
                                    <text x="10" y="14" fontSize="9" fill="#9ca3af">
                                        {formatDateShort(chartData[activeStart].date)} → {formatDateShort(chartData[activeEnd].date)}
                                    </text>
                                    <text x="10" y="32" fontSize="15" fontWeight="bold" fill={selColor}>
                                        {selReturn >= 0 ? '+' : ''}{selReturn.toFixed(2)}%
                                    </text>
                                    <text x={badgeW - 10} y="32" fontSize="9" fill="#9ca3af" textAnchor="end">
                                        ₹{navs[activeStart].toFixed(1)}→₹{navs[activeEnd].toFixed(1)}
                                    </text>
                                    {selCagr !== null && (
                                        <text x="10" y="51" fontSize="10" fontWeight="600" fill={selCagr.value >= 0 ? '#14b8a6' : '#f43f5e'}>
                                            CAGR: {selCagr.value >= 0 ? '+' : ''}{selCagr.value.toFixed(2)}% p.a. ({selCagr.years.toFixed(1)}Y)
                                        </text>
                                    )}
                                </g>
                            </>
                        )}

                        {/* Hover Tooltip (if not dragging) */}
                        {hover && !isDragging && !selection && (
                            <g>
                                <line x1={hover.x} x2={hover.x} y1={PAD.top} y2={H - PAD.bottom} stroke="#f59e0b" strokeWidth="1" strokeDasharray="4 4" strokeOpacity="0.8" />
                                <circle cx={hover.x} cy={hover.y} r="5" fill="#f59e0b" stroke="#0a0a10" strokeWidth="2" />
                                
                                {(() => {
                                    const firstPt = chartData[0];
                                    const hoverCagr = calcCagr(firstPt.nav, hover.val, firstPt.ts, hover.point.ts);
                                    const tipW = 158, tipH = hoverCagr ? 64 : 48;
                                    const tipX = hover.x > W * 0.65 ? hover.x - tipW - 12 : hover.x + 12;
                                    const tipY = Math.max(PAD.top, Math.min(hover.y - tipH / 2, H - PAD.bottom - tipH));
                                    
                                    const periodStartNav = navs[0];
                                    const pctFromStart = ((hover.val - periodStartNav) / periodStartNav) * 100;
                                    const isUp = pctFromStart >= 0;
                                    const valColor = isUp ? '#22c55e' : '#f43f5e';

                                    return (
                                        <g transform={`translate(${tipX},${tipY})`}>
                                            <rect rx="8" width={tipW} height={tipH} fill="#16162a" stroke={isUp ? 'rgba(34,197,94,0.4)' : 'rgba(244,63,94,0.4)'} strokeWidth="1" style={{ filter: 'drop-shadow(0 8px 16px rgba(0,0,0,0.5))' }} />
                                            <text x="12" y="16" fontSize="10" fill="#9ca3af">{formatDateShort(hover.point.date)}</text>
                                            <text x="12" y="34" fontSize="14" fontWeight="bold" fill="#e8e8f0">₹{hover.val.toFixed(2)}</text>
                                            <text x={tipW - 12} y="34" fontSize="11.5" fontWeight="bold" fill={valColor} textAnchor="end">
                                                {isUp ? '▲' : '▼'} {Math.abs(pctFromStart).toFixed(2)}%
                                            </text>
                                            {hoverCagr && (
                                                <text x="12" y="52" fontSize="10" fontWeight="600" fill={hoverCagr.value >= 0 ? '#14b8a6' : '#f43f5e'}>
                                                    CAGR: {hoverCagr.value >= 0 ? '+' : ''}{hoverCagr.value.toFixed(2)}% p.a.
                                                </text>
                                            )}
                                        </g>
                                    );
                                })()}
                            </g>
                        )}
                    </svg>
                )}
            </div>
        </div>
    );
}

export default memo(NAVChart);
