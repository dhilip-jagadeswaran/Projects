import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ChevronLeft, ArrowRight, BarChart2, Info } from 'lucide-react';

// ─── 1. MOCK OHLC DATA GENERATOR ─────────────────────────────────────────────
function generateBBData(n = 80) {
  const candles = [];
  let price = 1000;
  
  for (let i = 0; i < n; i++) {
    // Phase 1: High volatility (0 to 30)
    // Phase 2: The Squeeze! Extremely calm sideways (30 to 60)
    // Phase 3: Explosive Breakout (60 to 80)
    let volatility = 15;
    let trend = 0;
    
    if (i > 30 && i < 60) {
      volatility = 3;  // Squeeze
      trend = (Math.random() - 0.5) * 2;
    } else if (i >= 60) {
      volatility = 18; // Breakout
      trend = 8;       // Huge uptrend
    } else {
      trend = (Math.random() - 0.5) * 5;
    }

    const open = price + (Math.random() - 0.5) * volatility;
    const move = trend + (Math.random() - 0.5) * volatility;
    const close = open + move;
    const hi = Math.max(open, close) + Math.random() * (volatility * 0.8);
    const lo = Math.min(open, close) - Math.random() * (volatility * 0.8);
    
    candles.push({ i, open, close, high: hi, low: lo });
    price = close;
  }
  return candles;
}

// ─── 2. BOLLINGER BANDS ALGORITHM ─────────────────────────────────────────────
function calculateBB(data, period = 20, multiplier = 2) {
  const bb = [];
  for (let i = 0; i < data.length; i++) {
    if (i < period - 1) {
      bb.push({ sma: null, upper: null, lower: null, dev: null });
      continue;
    }
    
    // 1. Calculate SMA
    let sum = 0;
    for (let j = 0; j < period; j++) sum += data[i - j].close;
    const sma = sum / period;

    // 2. Calculate Standard Deviation
    let varSum = 0;
    for (let j = 0; j < period; j++) {
      varSum += Math.pow(data[i - j].close - sma, 2);
    }
    const dev = Math.sqrt(varSum / period);
    
    // 3. Bands
    bb.push({
      sma,
      upper: sma + dev * multiplier,
      lower: sma - dev * multiplier,
      dev
    });
  }
  return bb;
}

// ─── 3. CHART DIMENSIONS ─────────────────────────────────────────────────────
const W = 560, H = 320;
const PAD = { top: 30, bottom: 28, left: 12, right: 60 };
const INNER_W = W - PAD.left - PAD.right;
const INNER_H = H - PAD.top - PAD.bottom;

// ─── 4. STEP DEFINITIONS ─────────────────────────────────────────────────────
const STEPS = [
  {
    title: 'Step 1: The Baseline',
    body: 'Like many indicators, Bollinger Bands start with a simple trend line. We first calculate a 20-period Simple Moving Average (SMA) right through the middle of the price action.',
    color: '#0ea5e9',
  },
  {
    title: 'Step 2: Measuring Volatility',
    body: 'Next, the algorithm looks back at the last 20 days and calculates the "Standard Deviation"—a mathematical measure of how drastically the price swings away from the average.',
    note: { color: '#8b5cf6', text: 'When price swings wildly, Standard Deviation is HIGH. When price moves sideways calmly, it is LOW.' },
    color: '#8b5cf6',
  },
  {
    title: 'Step 3: Drawing outer Bands',
    body: 'We create the "bands" by drawing lines exactly 2 Standard Deviations above and below the SMA. Statistically, ~95% of all price action happens inside these boundaries.',
    bullets: [
      { color: '#f59e0b', label: 'Upper Band: Potential Resistance (Overbought)' },
      { color: '#f59e0b', label: 'Lower Band: Potential Support (Oversold)' },
    ],
    color: '#f59e0b',
  },
  {
    title: 'Step 4: The Volatility Squeeze',
    body: 'Because the bands expand and contract with the Standard Deviation, they visually highlight periods of calm. Notice the "Squeeze" in the middle of this chart where the bands get very tight.',
    note: { color: '#22c55e', text: 'A "Squeeze" is often the calm before the storm—indicating a massive breakout is coming soon! Check out the explosion at the end.' },
    color: '#22c55e',
  },
];

// ─── 5. MAIN COMPONENT ────────────────────────────────────────────────────────
export default function BBVisualizer() {
  const navigate = useNavigate();
  const [step, setStep] = useState(0);

  const candles = useMemo(() => generateBBData(80), []);
  const bbData = useMemo(() => calculateBB(candles, 20, 2), [candles]);

  const minP = useMemo(() => {
    const lows = candles.map(c => c.low).concat(bbData.map(b => b.lower).filter(Boolean));
    return Math.min(...lows);
  }, [candles, bbData]);
  
  const maxP = useMemo(() => {
    const highs = candles.map(c => c.high).concat(bbData.map(b => b.upper).filter(Boolean));
    return Math.max(...highs);
  }, [candles, bbData]);
  
  const range = maxP - minP || 1;
  const scaleY = INNER_H / range;
  const candleW = INNER_W / candles.length;

  const xFor = (i) => PAD.left + i * candleW + candleW / 2;
  const yFor = (p) => PAD.top + INNER_H - (p - minP) * scaleY;

  const ticks = useMemo(() => {
    const count = 5;
    return Array.from({ length: count }, (_, i) => {
      const p = minP + (range / (count - 1)) * i;
      return { p, y: yFor(p) };
    });
  }, [minP, maxP, scaleY]);

  // SVG Paths
  const buildPath = (key) => {
    return bbData.reduce((acc, val, i) => {
      if (val[key] === null) return acc;
      const pt = `${xFor(i)},${yFor(val[key])}`;
      return acc ? `${acc} L ${pt}` : `M ${pt}`;
    }, '');
  };

  const smaPath = buildPath('sma');
  const upperPath = buildPath('upper');
  const lowerPath = buildPath('lower');

  // Polygon for the shaded area between bands
  const bandArea = useMemo(() => {
    const upperPoints = bbData.map((b, i) => b.upper !== null ? `${xFor(i)},${yFor(b.upper)}` : null).filter(Boolean);
    const lowerPoints = bbData.map((b, i) => b.lower !== null ? `${xFor(i)},${yFor(b.lower)}` : null).filter(Boolean).reverse();
    if (!upperPoints.length) return '';
    return [...upperPoints, ...lowerPoints].join(' ');
  }, [bbData, xFor, yFor]);

  const stepData = STEPS[step];

  return (
    <div className="min-h-screen bg-bg-primary text-text-primary flex flex-col items-center pb-20">
      
      {/* ── Header ── */}
      <header className="sticky top-0 z-40 w-full bg-[#0c1117]/90 backdrop-blur-xl border-b border-border px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <BarChart2 className="w-5 h-5 text-[#f59e0b]" />
          <div>
            <h1 className="text-sm font-bold text-text-highlight">How we calculate Bollinger Bands</h1>
            <p className="text-xs text-text-muted">An interactive breakdown of Volatility and Standard Deviation</p>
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
                
                {ticks.map(({ p, y }) => (
                  <g key={p}>
                    <line x1={PAD.left} x2={W - PAD.right} y1={y} y2={y} stroke="#ffffff07" strokeWidth="1" />
                    <text x={W - PAD.right + 4} y={y + 4} fill="#4b5563" fontSize="7.5" fontFamily="monospace">
                      ₹{Math.round(p)}
                    </text>
                  </g>
                ))}

                {/* STEP 1+: SMA Line */}
                <path
                  d={smaPath}
                  fill="none"
                  stroke="#0ea5e9"
                  strokeWidth="2.5"
                  className="transition-opacity duration-700"
                  opacity={step >= 0 ? 0.8 : 0}
                  strokeDasharray={step >= 2 ? "4,4" : "none"} // Becomes dashed when outer bands appear
                />

                {/* STEP 2+: Show raw deviation highlights (vertical lines from SMA to price) */}
                {step === 1 && candles.map((c, i) => {
                  if (!bbData[i] || bbData[i].sma === null) return null;
                  return (
                    <line
                      key={`dev-${i}`}
                      x1={xFor(i)} x2={xFor(i)}
                      y1={yFor(bbData[i].sma)} y2={yFor(c.close)}
                      stroke="#8b5cf6" strokeWidth="1" opacity="0.4"
                    />
                  );
                })}

                {/* STEP 3+: Band Area Fill */}
                {step >= 2 && (
                  <polygon
                    points={bandArea}
                    fill="#f59e0b"
                    opacity="0.08"
                    className="transition-opacity duration-1000"
                  />
                )}

                {/* STEP 3+: Outer Bands */}
                <path
                  d={upperPath}
                  fill="none"
                  stroke="#f59e0b"
                  strokeWidth="2"
                  className="transition-opacity duration-700"
                  opacity={step >= 2 ? 0.9 : 0}
                />
                <path
                  d={lowerPath}
                  fill="none"
                  stroke="#f59e0b"
                  strokeWidth="2"
                  className="transition-opacity duration-700"
                  opacity={step >= 2 ? 0.9 : 0}
                />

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
                    <g key={idx} opacity={step === 1 ? 0.4 : 1} className="transition-opacity duration-500">
                      <line x1={cx} x2={cx} y1={yFor(c.high)} y2={yFor(c.low)} stroke={color} strokeWidth="0.8" />
                      <rect x={cx - w / 2} y={bodyTop} width={w} height={bodyH} fill={color} rx="0.5" />
                    </g>
                  );
                })}

                {/* STEP 4: Squeeze Annotation */}
                {step === 3 && (
                  <g className="animate-in fade-in zoom-in duration-500">
                    <rect x={xFor(35)} y={PAD.top} width={xFor(55) - xFor(35)} height={INNER_H} fill="#22c55e" opacity="0.1" rx="4" />
                    <text x={xFor(45)} y={PAD.top + 20} textAnchor="middle" fill="#22c55e" fontSize="12" fontWeight="bold">SQUEEZE</text>
                    <text x={xFor(70)} y={PAD.top + 20} textAnchor="middle" fill="#ef4444" fontSize="12" fontWeight="bold">BREAKOUT!</text>
                  </g>
                )}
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
