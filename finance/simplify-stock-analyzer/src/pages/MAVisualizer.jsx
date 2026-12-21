import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ChevronLeft, ArrowRight, BarChart2, Info } from 'lucide-react';

// ─── 1. MOCK OHLC DATA GENERATOR ─────────────────────────────────────────────
function generateOHLC(n = 80) {
  const candles = [];
  let price = 1500;
  for (let i = 0; i < n; i++) {
    // Trend shifts slightly over time
    const trend = Math.sin(i / 15) * 8; 
    const open = price + (Math.random() - 0.5) * 10;
    const move = trend + (Math.random() - 0.5) * 20;
    const close = open + move;
    const hi = Math.max(open, close) + Math.random() * 12;
    const lo = Math.min(open, close) - Math.random() * 12;
    candles.push({ i, open, close, high: hi, low: lo });
    price = close;
  }
  return candles;
}

// ─── 2. ALGORITHMS (SMA & EMA) ────────────────────────────────────────────────
function calculateSMA(data, period = 20) {
  const sma = [];
  for (let i = 0; i < data.length; i++) {
    if (i < period - 1) {
      sma.push(null);
      continue;
    }
    let sum = 0;
    for (let j = 0; j < period; j++) {
      sum += data[i - j].close;
    }
    sma.push(sum / period);
  }
  return sma;
}

function calculateEMA(data, period = 20) {
  const ema = [];
  const k = 2 / (period + 1);
  let prevEMA = null;

  for (let i = 0; i < data.length; i++) {
    if (i < period - 1) {
      ema.push(null);
      continue;
    }
    if (prevEMA === null) {
      // Seed with SMA for the first valid value
      let sum = 0;
      for (let j = 0; j < period; j++) sum += data[i - j].close;
      prevEMA = sum / period;
      ema.push(prevEMA);
    } else {
      const currentEMA = (data[i].close - prevEMA) * k + prevEMA;
      ema.push(currentEMA);
      prevEMA = currentEMA;
    }
  }
  return ema;
}

// ─── 3. CHART DIMENSIONS ─────────────────────────────────────────────────────
const W = 560, H = 320;
const PAD = { top: 20, bottom: 28, left: 12, right: 60 };
const INNER_W = W - PAD.left - PAD.right;
const INNER_H = H - PAD.top - PAD.bottom;

// ─── 4. STEP DEFINITIONS ─────────────────────────────────────────────────────
const STEPS = [
  {
    title: 'Step 1: Raw Price Data',
    body: 'We start with a standard candlestick chart. Price moves up and down constantly, creating "noise" that can obscure the bigger trend.',
    color: '#0ea5e9',
  },
  {
    title: 'Step 2: Simple Average (SMA)',
    body: 'A Simple Moving Average (SMA) takes the last N prices, adds them up, and divides evenly by N. We plotted a 20-period SMA here.',
    note: { color: '#8b5cf6', text: 'Notice how the SMA (purple line) smooths out the jagged noise, but it significantly lags behind the actual price.' },
    color: '#8b5cf6',
  },
  {
    title: 'Step 3: The Problem with Equal Weighting',
    body: 'An SMA treats price from 20 days ago with the exact same importance as the price from today. This causes a noticeable delay in reacting to sudden shifts in momentum.',
    color: '#ef4444',
  },
  {
    title: 'Step 4: Exponential Moving Average (EMA)',
    body: 'An EMA applies a mathematical multiplier to give more "weight" to recent prices, making it much more responsive to current price action.',
    bullets: [
      { color: '#8b5cf6', label: 'SMA 20 (Slower, Equal Weight)' },
      { color: '#f59e0b', label: 'EMA 20 (Faster, Recent Weight)' },
    ],
    note: { color: '#f59e0b', text: 'See how the yellow EMA line tightly hugs the price turns compared to the purple SMA line!' },
    color: '#f59e0b',
  },
];

// ─── 5. MAIN COMPONENT ────────────────────────────────────────────────────────
export default function MAVisualizer() {
  const navigate = useNavigate();
  const [step, setStep] = useState(0);

  const candles = useMemo(() => generateOHLC(80), []);
  const sma20 = useMemo(() => calculateSMA(candles, 20), [candles]);
  const ema20 = useMemo(() => calculateEMA(candles, 20), [candles]);

  const minP = useMemo(() => Math.min(...candles.map(c => c.low)), [candles]);
  const maxP = useMemo(() => Math.max(...candles.map(c => c.high)), [candles]);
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
  }, [minP, maxP, scaleY]); // Added scaleY to dependencies

  // Build SVG path strings
  const buildPath = (dataArr) => {
    return dataArr.reduce((acc, val, i) => {
      if (val === null) return acc;
      const pt = `${xFor(i)},${yFor(val)}`;
      return acc ? `${acc} L ${pt}` : `M ${pt}`;
    }, '');
  };

  const smaPath = useMemo(() => buildPath(sma20), [sma20]); // Added dependency array inside buildPath? No, just use dependencies
  const emaPath = useMemo(() => buildPath(ema20), [ema20]);

  const stepData = STEPS[step];

  return (
    <div className="min-h-screen bg-bg-primary text-text-primary flex flex-col items-center pb-20">
      
      {/* ── Header ── */}
      <header className="sticky top-0 z-40 w-full bg-[#0c1117]/90 backdrop-blur-xl border-b border-border px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <BarChart2 className="w-5 h-5 text-[#818cf8]" />
          <div>
            <h1 className="text-sm font-bold text-text-highlight">How we calculate Moving Averages</h1>
            <p className="text-xs text-text-muted">An interactive breakdown of SMA vs EMA</p>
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
          
          {/* Step badge */}
          <div className="px-6 pt-5 pb-3 border-b border-border/50 flex items-center gap-3">
            <span
              className="text-xs font-bold px-3 py-1 rounded-full border transition-colors"
              style={{ borderColor: `${stepData.color}40`, color: stepData.color, background: `${stepData.color}14` }}
            >
              Step {step + 1} of {STEPS.length}
            </span>
            <h2 className="text-base font-bold text-text-highlight">{stepData.title}</h2>
          </div>

          {/* Body: text left, chart right */}
          <div className="flex flex-col md:flex-row">
            
            {/* Left text panel */}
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

            {/* Right: SVG Chart */}
            <div className="flex-1 p-4 bg-[#080f18] relative">
              <svg width="100%" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet" style={{ display: 'block' }}>
                
                {/* Price axis grid */}
                {ticks.map(({ p, y }) => (
                  <g key={p}>
                    <line x1={PAD.left} x2={W - PAD.right} y1={y} y2={y} stroke="#ffffff07" strokeWidth="1" />
                    <text x={W - PAD.right + 4} y={y + 4} fill="#4b5563" fontSize="7.5" fontFamily="monospace">
                      ₹{Math.round(p)}
                    </text>
                  </g>
                ))}

                {/* STEP 2+: SMA Line */}
                {step >= 1 && (
                  <path
                    d={smaPath}
                    fill="none"
                    stroke="#8b5cf6"
                    strokeWidth="2.5"
                    className="transition-opacity duration-700"
                    opacity={step === 2 ? 0.4 : 1}
                  />
                )}

                {/* STEP 4: EMA Line */}
                {step >= 3 && (
                  <path
                    d={emaPath}
                    fill="none"
                    stroke="#f59e0b"
                    strokeWidth="2.5"
                    className="animate-draw-line"
                  />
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
              </svg>

              {/* Step 3: Equal Weighting Warning Overlay */}
              {step === 2 && (
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                  <div className="bg-[#ef4444]/10 border border-[#ef4444]/30 text-[#ef4444] px-6 py-4 rounded-2xl backdrop-blur-md flex flex-col items-center text-center shadow-2xl shadow-[#ef4444]/20 animate-in fade-in zoom-in duration-500">
                    <span className="text-3xl mb-2">🐢</span>
                    <h3 className="font-bold text-sm mb-1">SMA is too slow!</h3>
                    <p className="text-xs text-[#ef4444]/80 max-w-[200px]">Old prices drag the average down when the trend changes suddenly.</p>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* ── Navigation ── */}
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
