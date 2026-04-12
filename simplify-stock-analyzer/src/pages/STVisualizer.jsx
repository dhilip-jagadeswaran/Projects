import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ChevronLeft, ArrowRight, BarChart2, Info } from 'lucide-react';

// ─── 1. MOCK OHLC DATA GENERATOR ─────────────────────────────────────────────
function generateSTData(n = 80) {
  const candles = [];
  let price = 2500;
  
  for (let i = 0; i < n; i++) {
    let trend = 0;
    let vol = 15;
    
    if (i < 30) {
      trend = 12; // Solid uptrend
    } else if (i >= 30 && i < 50) {
      trend = -20; // Aggressive downtrend (flip red)
      vol = 35;    // High volatility spikes ATR
    } else {
      trend = 15; // Recovery uptrend (flip green)
      vol = 20;
    }

    const open = price + (Math.random() - 0.5) * vol;
    // Add possible gap
    const gap = (Math.random() - 0.5) * (vol * 0.5);
    const realOpen = i > 0 ? candles[i-1].close + gap : open;

    const move = trend + (Math.random() - 0.5) * vol * 2;
    const close = realOpen + move;
    const hi = Math.max(realOpen, close) + Math.random() * vol;
    const lo = Math.min(realOpen, close) - Math.random() * vol;
    
    candles.push({ i, open: realOpen, close, high: hi, low: lo });
    price = close;
  }
  return candles;
}

// ─── 2. SUPERTREND ALGORITHM ────────────────────────────────────────────────
function calculateST(candles, period = 10, multiplier = 3) {
  const result = [];
  let prevFinalUpper = null;
  let prevFinalLower = null;
  let prevTrend = 1;

  for (let i = 0; i < candles.length; i++) {
    if (i < period) {
      result.push({ st: null, trend: 1, upper: null, lower: null, atr: null });
      continue;
    }

    // 1. True Range
    let trSum = 0;
    for (let j = 0; j < period; j++) {
      const c = candles[i - j];
      const pc = candles[i - j - 1] || c;
      const tr = Math.max(c.high - c.low, Math.abs(c.high - pc.close), Math.abs(c.low - pc.close));
      trSum += tr;
    }
    const atr = trSum / period;

    // 2. Basic Bands
    const hl2 = (candles[i].high + candles[i].low) / 2;
    const basicUpper = hl2 + multiplier * atr;
    const basicLower = hl2 - multiplier * atr;

    // 3. Final Bands (Trailing Logic)
    let finalUpper = basicUpper;
    let finalLower = basicLower;

    if (prevFinalUpper !== null) {
      const prevClose = candles[i - 1].close;
      finalUpper = (basicUpper < prevFinalUpper || prevClose > prevFinalUpper) ? basicUpper : prevFinalUpper;
      finalLower = (basicLower > prevFinalLower || prevClose < prevFinalLower) ? basicLower : prevFinalLower;
    }

    // 4. Trend Flip Check
    let trend = prevTrend;
    let st = null;

    if (prevTrend === 1) { // Was Uptrend
      if (candles[i].close < finalLower) {
        trend = -1; // Flip Down
        st = finalUpper;
      } else {
        st = finalLower;
      }
    } else { // Was Downtrend
      if (candles[i].close > finalUpper) {
        trend = 1; // Flip Up
        st = finalLower;
      } else {
        st = finalUpper;
      }
    }

    result.push({ st, trend, upper: finalUpper, lower: finalLower, atr, isFlip: trend !== prevTrend });
    
    prevFinalUpper = finalUpper;
    prevFinalLower = finalLower;
    prevTrend = trend;
  }
  return result;
}

// ─── 3. CHART DIMENSIONS ─────────────────────────────────────────────────────
const W = 560, H = 360; // Slightly taller for ATR panel at the bottom
const PAD = { top: 30, bottom: 80, left: 12, right: 60 };
const INNER_W = W - PAD.left - PAD.right;
const INNER_H = H - PAD.top - PAD.bottom;
const ATR_PANEL_H = 40;
const ATR_TOP = H - ATR_PANEL_H - 10;

// ─── 4. STEP DEFINITIONS ─────────────────────────────────────────────────────
const STEPS = [
  {
    title: 'Step 1: Calculating Range',
    body: 'The algorithm first finds the "True Range" of every single candle—meaning the absolute distance from High to Low, including any gaps from the previous day. This measures the raw volatility of the asset.',
    color: '#0ea5e9',
  },
  {
    title: 'Step 2: Smooth Volatility (ATR)',
    body: 'It then takes the Average True Range (ATR) over the last 10 days to smooth out the noise. A high ATR means price is swinging widely and unpredictably.',
    note: { color: '#8b5cf6', text: 'ATR is plotted here as a wavy purple line at the bottom. Notice how it spikes exactly when the price drops sharply!' },
    color: '#8b5cf6',
  },
  {
    title: 'Step 3: Drawing the Offsets',
    body: 'The algorithm uses the ATR to draw two invisible bounds: an Upper Band and a Lower Band, spaced precisely mathematically far away from the median price.',
    bullets: [
      { color: '#f59e0b', label: 'Upper Band = (High+Low)/2 + (3 × ATR)' },
      { color: '#f59e0b', label: 'Lower Band = (High+Low)/2 - (3 × ATR)' },
    ],
    color: '#f59e0b',
  },
  {
    title: 'Step 4: The Flip Logic',
    body: 'SuperTrend uses only ONE of those bands at a time as a "trailing stop" line. If the closing price breaks through the active line, the trend suddenly "Flips" and the opposite band is activated!',
    note: { color: '#22c55e', text: 'Watch the line switch from green (bottom) to red (top) as the trend collapses in the middle!' },
    color: '#22c55e',
  },
];

// ─── 5. MAIN COMPONENT ────────────────────────────────────────────────────────
export default function STVisualizer() {
  const navigate = useNavigate();
  const [step, setStep] = useState(0);

  const candles = useMemo(() => generateSTData(80), []);
  const stData = useMemo(() => calculateST(candles, 10, 3), [candles]);

  const minP = useMemo(() => {
    const lows = candles.map(c => c.low).concat(stData.map(d => d.lower).filter(Boolean));
    return Math.min(...lows);
  }, [candles, stData]);
  
  const maxP = useMemo(() => {
    const highs = candles.map(c => c.high).concat(stData.map(d => d.upper).filter(Boolean));
    return Math.max(...highs);
  }, [candles, stData]);
  
  const range = maxP - minP || 1;
  const scaleY = INNER_H / range;
  const candleW = INNER_W / candles.length;

  const minATR = useMemo(() => Math.min(...stData.map(d => d.atr).filter(Boolean)), [stData]);
  const maxATR = useMemo(() => Math.max(...stData.map(d => d.atr).filter(Boolean)), [stData]);
  const atrRange = maxATR - minATR || 1;

  const xFor = (i) => PAD.left + i * candleW + candleW / 2;
  const yFor = (p) => PAD.top + INNER_H - (p - minP) * scaleY;
  const yForATR = (p) => ATR_TOP + ATR_PANEL_H - ((p - minATR) / atrRange) * ATR_PANEL_H;

  const ticks = useMemo(() => {
    const count = 5;
    return Array.from({ length: count }, (_, i) => {
      const p = minP + (range / (count - 1)) * i;
      return { p, y: yFor(p) };
    });
  }, [minP, range, scaleY]); // Only logic-affecting constants

  // Paths
  const atrPath = useMemo(() => stData.reduce((acc, val, i) => {
    if (val.atr === null) return acc;
    const pt = `${xFor(i)},${yForATR(val.atr)}`;
    return acc ? `${acc} L ${pt}` : `M ${pt}`;
  }, ''), [stData, xFor, yForATR]);

  const upperPath = useMemo(() => stData.reduce((acc, val, i) => {
    if (val.upper === null) return acc;
    const pt = `${xFor(i)},${yFor(val.upper)}`;
    return acc ? `${acc} L ${pt}` : `M ${pt}`; // No gaps, just draw jagged line where it jumps
  }, ''), [stData, xFor, yFor]);

  const lowerPath = useMemo(() => stData.reduce((acc, val, i) => {
    if (val.lower === null) return acc;
    const pt = `${xFor(i)},${yFor(val.lower)}`;
    return acc ? `${acc} L ${pt}` : `M ${pt}`;
  }, ''), [stData, xFor, yFor]);

  const stepData = STEPS[step];

  return (
    <div className="min-h-screen bg-bg-primary text-text-primary flex flex-col items-center pb-20">
      
      {/* ── Header ── */}
      <header className="sticky top-0 z-40 w-full bg-[#0c1117]/90 backdrop-blur-xl border-b border-border px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <BarChart2 className="w-5 h-5 text-[#22c55e]" />
          <div>
            <h1 className="text-sm font-bold text-text-highlight">How we calculate SuperTrend</h1>
            <p className="text-xs text-text-muted">An interactive breakdown of ATR and Trailing Stops</p>
          </div>
        </div>
        <button
          onClick={() => navigate(-1)}
          className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-border hover:bg-bg-card text-text-secondary hover:text-text-primary text-xs font-semibold transition-colors"
        >
          <BarChart2 className="w-3.5 h-3.5" /> Back to Chart
        </button>
      </header>

      {/* ── Progress Bar ── */}
      <div className="w-full bg-border h-0.5">
        <div
          className="h-0.5 transition-all duration-500"
          style={{ width: `${((step + 1) / STEPS.length) * 100}%`, background: stepData.color }}
        />
      </div>

      {/* ── Centered Card ── */}
      <div className="flex-1 flex flex-col items-center justify-center w-full px-4 py-6">
        <div className="w-full max-w-5xl bg-[#0d1823]/60 border border-border rounded-2xl shadow-2xl overflow-hidden mt-8">
          
          <div className="px-6 pt-5 pb-3 border-b border-border/50 flex items-center gap-3">
            <span
              className="text-xs font-bold px-3 py-1 rounded-full border transition-colors"
              style={{ borderColor: `${stepData.color}40`, color: stepData.color, background: `${stepData.color}14` }}
            >
              Step {step + 1} of {STEPS.length}
            </span>
            <h2 className="text-base font-bold text-text-highlight">{stepData.title}</h2>
          </div>

          <div className="flex flex-col md:flex-row">
            
            <div className="md:w-72 flex-none p-6 flex flex-col gap-3 border-b md:border-b-0 md:border-r border-border/50">
              <p className="text-text-secondary text-sm leading-relaxed">{stepData.body}</p>
              {stepData.bullets && (
                <ul className="flex flex-col gap-2 mt-1">
                  {stepData.bullets.map((b, i) => (
                    <li key={i} className="flex items-center gap-2 text-xs text-text-secondary">
                      <span className="w-2.5 h-2.5 rounded-full flex-none" style={{ background: b.color }} />
                      {b.label}
                    </li>
                  ))}
                </ul>
              )}
              {stepData.note && (
                <div
                  className="flex items-start gap-2 text-xs p-3 rounded-xl border mt-1 transition-colors"
                  style={{ borderColor: `${stepData.note.color}30`, background: `${stepData.note.color}10`, color: stepData.note.color }}
                >
                  <Info className="w-3.5 h-3.5 flex-none mt-0.5" />
                  <span className="leading-relaxed">{stepData.note.text}</span>
                </div>
              )}
            </div>

            <div className="flex-1 p-4 bg-[#080f18] relative">
              <svg width="100%" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet" style={{ display: 'block' }}>
                
                {/* Main Price grid */}
                {ticks.map(({ p, y }) => (
                  <g key={p}>
                    <line x1={PAD.left} x2={W - PAD.right} y1={y} y2={y} stroke="#ffffff07" strokeWidth="1" />
                    <text x={W - PAD.right + 4} y={y + 4} fill="#4b5563" fontSize="7.5" fontFamily="monospace">
                      ₹{Math.round(p)}
                    </text>
                  </g>
                ))}

                {/* ATR Panel (Step 2+) */}
                {step >= 1 && (
                  <g className="animate-in fade-in duration-700">
                    <rect x={0} y={ATR_TOP - 10} width={W} height={ATR_PANEL_H + 20} fill="#0d1823" />
                    <line x1={0} x2={W} y1={ATR_TOP - 10} y2={ATR_TOP - 10} stroke="#ffffff15" strokeWidth="1" />
                    <text x={PAD.left} y={ATR_TOP + 10} fill="#8b5cf6" fontSize="9" fontWeight="bold" opacity="0.6">ATR (Volatility)</text>
                    <path d={atrPath} fill="none" stroke="#8b5cf6" strokeWidth="1.5" />
                    {/* Fill under ATR */}
                    {stData.length > 10 && (
                      <path d={`${atrPath} L ${xFor(stData.length-1)},${ATR_TOP + ATR_PANEL_H} L ${xFor(10)},${ATR_TOP + ATR_PANEL_H} Z`} fill="#8b5cf6" opacity="0.1" />
                    )}
                  </g>
                )}

                {/* Range Highlights (Step 1) */}
                {step === 0 && candles.map((c, i) => (
                  <rect
                    key={`range-${i}`}
                    x={xFor(i) - 3} y={yFor(c.high)}
                    width="6" height={Math.max(yFor(c.low) - yFor(c.high), 2)}
                    fill="#0ea5e9" opacity="0.2" rx="1"
                  />
                ))}

                {/* Basic Bounds (Step 3) */}
                {step === 2 && (
                  <>
                    <path d={upperPath} fill="none" stroke="#f59e0b" strokeWidth="1.5" opacity="0.5" strokeDasharray="4,4" />
                    <path d={lowerPath} fill="none" stroke="#f59e0b" strokeWidth="1.5" opacity="0.5" strokeDasharray="4,4" />
                  </>
                )}

                {/* Final SuperTrend Lines (Step 4) */}
                {step === 3 && (
                  <g className="animate-in fade-in duration-500">
                    {/* We draw line segments between points so we can color them red/green based on trend */}
                    {stData.map((d, i) => {
                      if (d.st === null || i === 0 || !stData[i-1].st) return null;
                      
                      // If it flipped, don't draw a line connecting top to bottom
                      if (d.isFlip) {
                        return (
                          <circle key={`flip-${i}`} cx={xFor(i)} cy={yFor(d.st)} r="3" fill="#ffffff" stroke={d.trend === 1 ? '#22c55e' : '#ef4444'} strokeWidth="1.5" />
                        );
                      }

                      const color = d.trend === 1 ? '#22c55e' : '#ef4444';
                      return (
                        <line
                          key={`st-${i}`}
                          x1={xFor(i-1)} x2={xFor(i)}
                          y1={yFor(stData[i-1].st)} y2={yFor(d.st)}
                          stroke={color} strokeWidth="2.5"
                        />
                      );
                    })}
                  </g>
                )}

                {/* Candlesticks */}
                {candles.map((c, idx) => {
                  const cx = xFor(idx);
                  const bodyTop = yFor(Math.max(c.open, c.close));
                  const bodyBot = yFor(Math.min(c.open, c.close));
                  const bodyH = Math.max(bodyBot - bodyTop, 1.5);
                  const isBull = c.close >= c.open;
                  const color = isBull ? '#22c55e' : '#ef4444';
                  const w = Math.max(candleW * 0.7, 1.5);
                  return (
                    <g key={idx} opacity={step === 2 ? 0.3 : 1} className="transition-opacity duration-500">
                      <line x1={cx} x2={cx} y1={yFor(c.high)} y2={yFor(c.low)} stroke={color} strokeWidth="0.8" />
                      <rect x={cx - w / 2} y={bodyTop} width={w} height={bodyH} fill={color} rx="0.5" />
                    </g>
                  );
                })}

                {/* Flip Annotations */}
                {step === 3 && stData.map((d, i) => {
                  if (d.isFlip && d.st !== null) {
                    const y = yFor(d.st);
                    const isUp = d.trend === 1;
                    return (
                      <g key={`anno-${i}`} className="animate-in fade-in zoom-in duration-500">
                        <text x={xFor(i)} y={isUp ? y + 16 : y - 8} fill={isUp ? '#22c55e' : '#ef4444'} fontSize="8" fontWeight="bold" textAnchor="middle">FLIP</text>
                        {/* Shaded background based on trend */}
                        <rect x={xFor(i)} y={PAD.top} width={W} height={INNER_H} fill={isUp ? '#22c55e' : '#ef4444'} opacity="0.03" />
                      </g>
                    );
                  }
                  return null;
                })}

              </svg>
            </div>
          </div>

          <div className="px-5 py-4 border-t border-border/50 flex items-center justify-between bg-[#0a1520]/60">
            <button
              onClick={() => setStep(s => Math.max(0, s - 1))}
              disabled={step === 0}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg border border-border text-xs font-semibold text-text-secondary hover:text-text-primary hover:bg-bg-card transition-all disabled:opacity-25 disabled:cursor-not-allowed"
            >
              <ChevronLeft className="w-3.5 h-3.5" /> Previous
            </button>
            
            {step < STEPS.length - 1 ? (
              <button
                onClick={() => setStep(s => s + 1)}
                className="flex items-center gap-1.5 px-5 py-2 rounded-lg text-xs font-bold transition-all hover:brightness-110 active:scale-95"
                style={{ background: stepData.color, color: '#000' }}
              >
                Next Step <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                onClick={() => navigate(-1)}
                className="flex items-center gap-1.5 px-5 py-2 rounded-lg text-xs font-bold text-black border border-transparent transition-all hover:brightness-110 active:scale-95"
                style={{ background: '#22c55e' }}
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back to Chart
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
