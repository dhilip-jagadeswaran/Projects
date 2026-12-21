import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ChevronLeft, ArrowRight, BarChart2, Info } from 'lucide-react';

// ─── 1. MOCK OHLC DATA GENERATOR ─────────────────────────────────────────────
function generateFibData(n = 80) {
  const candles = [];
  let price = 500;
  
  let swingLow = { i: 5, price: 480 };
  let swingHigh = { i: 45, price: 820 };
  
  // Phase 1: 0 to 5 -> dip to lowest point
  // Phase 2: 5 to 45 -> explosive run up to 820
  // Phase 3: 45 to 65 -> pullback down to 61.8% of the run
  // Phase 4: 65 to 80 -> aggressive bounce
  
  const moveDistance = swingHigh.price - swingLow.price;
  const fib618Price = swingHigh.price - (moveDistance * 0.618);

  for (let i = 0; i < n; i++) {
    let target = 0;
    let vol = 12;

    if (i <= swingLow.i) {
      target = swingLow.price - ((swingLow.i - i) * 4);
    } else if (i <= swingHigh.i) {
      // Progress from low to high
      const progress = (i - swingLow.i) / (swingHigh.i - swingLow.i);
      target = swingLow.price + (moveDistance * progress);
      vol = 18;
    } else if (i <= 65) {
      // Pullback phase, aiming for the 61.8% line
      const progress = (i - swingHigh.i) / (65 - swingHigh.i);
      // Let it dip slightly through 38 and 50
      target = swingHigh.price - ((swingHigh.price - fib618Price) * progress);
      vol = 8; // Quieter pullback
    } else {
      // The Bounce!
      const progress = (i - 65) / (n - 65);
      target = fib618Price + (moveDistance * 0.8 * progress); // Bounce 80% back up
      vol = 25; // High vol
    }

    const open = price + (Math.random() - 0.5) * vol * 0.5;
    const move = (target - open) + (Math.random() - 0.5) * vol;
    const close = open + move;
    
    // Ensure we hit the precise swing low/high
    let hi = Math.max(open, close) + Math.random() * vol * 0.5;
    let lo = Math.min(open, close) - Math.random() * vol * 0.5;

    if (i === swingLow.i) lo = swingLow.price;
    if (i === swingHigh.i) hi = swingHigh.price;
    // ensure price strictly bounces off 618, doesn't break
    if (i === 65) lo = fib618Price; 
    else if (i > 65 && i < 70) lo = Math.max(lo, fib618Price);

    candles.push({ i, open, close, high: hi, low: lo });
    price = close;
  }
  return { candles, swingLow, swingHigh, moveDistance, fib618Price };
}

// ─── 3. CHART DIMENSIONS ─────────────────────────────────────────────────────
const W = 560, H = 320;
const PAD = { top: 30, bottom: 28, left: 12, right: 60 };
const INNER_W = W - PAD.left - PAD.right;
const INNER_H = H - PAD.top - PAD.bottom;

// ─── 4. STEP DEFINITIONS ─────────────────────────────────────────────────────
const STEPS = [
  {
    title: 'Step 1: Identifying the Move',
    body: 'Fibonacci analysis starts by finding a massive, clear price movement. The algorithm locates the absolute lowest point (Swing Low) and highest point (Swing High) of the recent trend.',
    bullets: [
      { color: '#22c55e', label: 'Swing Low: The launchpad of the uptrend' },
      { color: '#ef4444', label: 'Swing High: The peak before the pullback' },
    ],
    color: '#0ea5e9',
  },
  {
    title: 'Step 2: Measuring the Distance',
    body: 'It then measures the total vertical distance of that run. After a major peak like this, price almost always pulls back (retraces) as early buyers take profit, before continuing higher.',
    color: '#8b5cf6',
  },
  {
    title: 'Step 3: The Golden Ratios',
    body: 'We slice that exact vertical distance into mathematically significant percentages derived from the Fibonacci sequence: 38.2%, 50.0%, and 61.8%. Historically, these invisible horizontal lines act as deeply psychological support levels where buyers step back in.',
    bullets: [
      { color: '#a78bfa', label: '38.2% = Shallow pullback' },
      { color: '#c084fc', label: '50.0% = Normal pullback, halfway mark' },
      { color: '#f59e0b', label: '61.8% = The "Golden Ratio" last line of defense' },
    ],
    color: '#f59e0b',
  },
  {
    title: 'Step 4: The Perfect Bounce',
    body: 'Watch as the price pulls back. Notice how it ignores random numbers, falling right through the 38.2% and 50% lines, but magically finds extreme demand exactly at the 61.8% level, bouncing perfectly off the absolute mathematical ratio!',
    note: { color: '#22c55e', text: 'If price breaks strongly below the 61.8% level, the entire uptrend mathematically fails.' },
    color: '#22c55e',
  },
];

// ─── 5. MAIN COMPONENT ────────────────────────────────────────────────────────
export default function FibVisualizer() {
  const navigate = useNavigate();
  const [step, setStep] = useState(0);

  const { candles, swingLow, swingHigh, moveDistance } = useMemo(() => generateFibData(80), []);

  const minP = useMemo(() => Math.min(...candles.map(c => c.low)) - 20, [candles]);
  const maxP = useMemo(() => Math.max(...candles.map(c => c.high)) + 20, [candles]);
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
  }, [minP, range, scaleY]); // scaleY needed as dep conceptually, though derived

  const fibLevels = [
    { ratio: 0, label: '0%', fill: '#ef4444' },
    { ratio: 0.236, label: '23.6%', fill: '#f87171' },
    { ratio: 0.382, label: '38.2%', fill: '#a78bfa' },
    { ratio: 0.5, label: '50%', fill: '#c084fc' },
    { ratio: 0.618, label: '61.8%', fill: '#f59e0b', strong: true },
    { ratio: 0.786, label: '78.6%', fill: '#4ade80' },
    { ratio: 1, label: '100%', fill: '#22c55e' },
  ];

  const stepData = STEPS[step];

  return (
    <div className="min-h-screen bg-bg-primary text-text-primary flex flex-col items-center pb-20">
      
      {/* ── Header ── */}
      <header className="sticky top-0 z-40 w-full bg-[#0c1117]/90 backdrop-blur-xl border-b border-border px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <BarChart2 className="w-5 h-5 text-[#a78bfa]" />
          <div>
            <h1 className="text-sm font-bold text-text-highlight">How we calculate Fibonacci</h1>
            <p className="text-xs text-text-muted">An interactive breakdown of Golden Ratio Retracements</p>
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

                {/* Step 3 & 4: Fibonacci Levels & Zones */}
                {step >= 2 && fibLevels.map((lvl) => {
                  const p = swingHigh.price - (moveDistance * lvl.ratio);
                  const y = yFor(p);
                  return (
                    <g key={lvl.ratio} className="animate-in slide-in-from-right duration-700 fade-in">
                      <line x1={PAD.left} x2={W - PAD.right} y1={y} y2={y} stroke={lvl.fill} strokeWidth={lvl.strong ? "1.5" : "1"} opacity={lvl.strong ? "0.8" : "0.4"} strokeDasharray={lvl.strong ? "none" : "4,4"} />
                      {/* background fill zone between levels */}
                      {lvl.ratio !== 1 && (
                        <rect x={PAD.left} y={yFor(swingHigh.price - (moveDistance * fibLevels[fibLevels.indexOf(lvl)+1].ratio))} width={INNER_W} height={Math.abs(yFor(swingHigh.price - (moveDistance * fibLevels[fibLevels.indexOf(lvl)+1].ratio)) - y)} fill={lvl.fill} opacity="0.04" />
                      )}
                      <rect x={W - PAD.right - 40} y={y - 12} width={36} height={12} fill={lvl.fill} opacity="0.1" rx="2" />
                      <text x={W - PAD.right - 22} y={y - 3} fill={lvl.fill} fontSize="8" fontWeight="bold" textAnchor="middle">{lvl.label}</text>
                    </g>
                  );
                })}

                {/* Step 2: Measurement Distance Line */}
                {step >= 1 && (
                  <g className="animate-in fade-in zoom-in duration-500">
                    <line x1={xFor(swingLow.i) - 20} x2={xFor(swingLow.i) - 20} y1={yFor(swingHigh.price)} y2={yFor(swingLow.price)} stroke="#8b5cf6" strokeWidth="1.5" strokeDasharray="4,4" />
                    <line x1={xFor(swingLow.i) - 25} x2={xFor(swingLow.i) - 15} y1={yFor(swingHigh.price)} y2={yFor(swingHigh.price)} stroke="#8b5cf6" strokeWidth="1.5" />
                    <line x1={xFor(swingLow.i) - 25} x2={xFor(swingLow.i) - 15} y1={yFor(swingLow.price)} y2={yFor(swingLow.price)} stroke="#8b5cf6" strokeWidth="1.5" />
                    {/* Bracket Text */}
                    <text x={xFor(swingLow.i) - 30} y={yFor(swingLow.price + moveDistance / 2) + 4} fill="#8b5cf6" fontSize="10" fontWeight="bold" textAnchor="end" transform={`rotate(-90 ${xFor(swingLow.i) - 30} ${yFor(swingLow.price + moveDistance / 2) + 4})`}>
                      100% DISTANCE
                    </text>
                  </g>
                )}

                {/* Candlesticks */}
                {candles.map((c, idx) => {
                  // Only show candles up to the current timeframe we want to reveal
                  let revealOp = 1;
                  if (step === 0 && idx > swingHigh.i) revealOp = 0.1; // Dim future pullback in step 1
                  if (step === 1 && idx > swingHigh.i + 5) revealOp = 0.1; // Only show start of pullback
                  if (step === 2 && idx > 65) revealOp = 0; // Hide the bounce initially to build suspense

                  const cx = xFor(idx);
                  const bodyTop = yFor(Math.max(c.open, c.close));
                  const bodyBot = yFor(Math.min(c.open, c.close));
                  const bodyH = Math.max(bodyBot - bodyTop, 1.5);
                  const isBull = c.close >= c.open;
                  const color = isBull ? '#22c55e' : '#ef4444';
                  const w = Math.max(candleW * 0.7, 1.5);
                  return (
                    <g key={idx} opacity={revealOp} className="transition-opacity duration-1000">
                      <line x1={cx} x2={cx} y1={yFor(c.high)} y2={yFor(c.low)} stroke={color} strokeWidth="0.8" />
                      <rect x={cx - w / 2} y={bodyTop} width={w} height={bodyH} fill={color} rx="0.5" />
                    </g>
                  );
                })}

                {/* Step 1: Swing Nodes Highlights */}
                {step >= 0 && (
                  <g className="animate-in fade-in zoom-in duration-500">
                    <circle cx={xFor(swingLow.i)} cy={yFor(swingLow.price)} r="18" fill="none" stroke="#22c55e" strokeWidth="1" strokeDasharray="2,2" className="animate-spin-slow" />
                    <circle cx={xFor(swingLow.i)} cy={yFor(swingLow.price)} r="4" fill="#22c55e" />
                    <text x={xFor(swingLow.i)} y={yFor(swingLow.price) + 14} fill="#22c55e" fontSize="9" fontWeight="bold" textAnchor="middle">SWING LOW</text>

                    <circle cx={xFor(swingHigh.i)} cy={yFor(swingHigh.price)} r="18" fill="none" stroke="#ef4444" strokeWidth="1" strokeDasharray="2,2" className="animate-spin-slow" />
                    <circle cx={xFor(swingHigh.i)} cy={yFor(swingHigh.price)} r="4" fill="#ef4444" />
                    <text x={xFor(swingHigh.i)} y={yFor(swingHigh.price) - 10} fill="#ef4444" fontSize="9" fontWeight="bold" textAnchor="middle">SWING HIGH</text>
                    
                    {/* The connecting line */}
                    {step >= 0 && <line x1={xFor(swingLow.i)} y1={yFor(swingLow.price)} x2={xFor(swingHigh.i)} y2={yFor(swingHigh.price)} stroke="#ffffff" strikeWidth="1" opacity="0.2" strokeDasharray="6,4" />}
                  </g>
                )}

                {/* Step 4: The Golden Bounce Highlight */}
                {step === 3 && (
                  <g className="animate-in zoom-in fade-in duration-1000">
                    <circle cx={xFor(65)} cy={yFor(swingHigh.price - (moveDistance * 0.618))} r="16" fill="#f59e0b" opacity="0.3" className="animate-pulse" />
                    <circle cx={xFor(65)} cy={yFor(swingHigh.price - (moveDistance * 0.618))} r="6" fill="#f59e0b" />
                    <text x={xFor(65) + 14} y={yFor(swingHigh.price - (moveDistance * 0.618)) - 4} fill="#f59e0b" fontSize="10" fontWeight="bold">PERFECT BOUNCE!</text>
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
