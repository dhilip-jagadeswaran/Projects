import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, ChevronLeft, BarChart2, Info } from 'lucide-react';

// ─── 1. MOCK OHLC DATA GENERATOR ─────────────────────────────────────────────
function generateOHLC(n = 60) {
  const candles = [];
  let price = 1080;
  for (let i = 0; i < n; i++) {
    const open = price + (Math.random() - 0.5) * 6;
    const move = (Math.random() - 0.48) * 18;
    const close = open + move;
    const hi = Math.max(open, close) + Math.random() * 8;
    const lo = Math.min(open, close) - Math.random() * 8;
    candles.push({ i, open, close, high: hi, low: lo });
    price = close;
  }
  return candles;
}

// ─── 2. ALGORITHM FUNCTIONS ───────────────────────────────────────────────────
function detectSwings(candles, n = 2) {
  const highs = [], lows = [];
  for (let i = n; i < candles.length - n; i++) {
    const c = candles[i];
    const isSwingHigh = candles.slice(i - n, i).every(p => p.high <= c.high) &&
                        candles.slice(i + 1, i + n + 1).every(p => p.high <= c.high);
    const isSwingLow  = candles.slice(i - n, i).every(p => p.low >= c.low) &&
                        candles.slice(i + 1, i + n + 1).every(p => p.low >= c.low);
    if (isSwingHigh) highs.push({ i, price: c.high, type: 'high' });
    if (isSwingLow)  lows.push({ i, price: c.low,  type: 'low' });
  }
  return { highs, lows };
}

function clusterSwings(points, threshold = 0.015) {
  const clusters = [];
  const sorted = [...points].sort((a, b) => a.price - b.price);
  for (const pt of sorted) {
    const match = clusters.find(c => Math.abs(c.avg - pt.price) / c.avg < threshold);
    if (match) {
      match.points.push(pt);
      match.avg = match.points.reduce((s, p) => s + p.price, 0) / match.points.length;
    } else {
      clusters.push({ avg: pt.price, points: [pt], type: pt.type });
    }
  }
  return clusters;
}

function filterClusters(clusters) {
  return clusters.filter(c => c.points.length >= 2);
}

// ─── 3. CHART DIMENSIONS ─────────────────────────────────────────────────────
const W = 560, H = 320;
const PAD = { top: 20, bottom: 28, left: 12, right: 60 };
const INNER_W = W - PAD.left - PAD.right;
const INNER_H = H - PAD.top - PAD.bottom;
const ZONE_BAND = 6;

// ─── 4. STEP DEFINITIONS ─────────────────────────────────────────────────────
const STEPS = [
  {
    title: 'Step 1: Raw Price Data',
    body: 'We load the raw candlestick chart. Each candle shows the Open, High, Low, and Close price. To find Support & Resistance, we only care about the extremes: the Highs and the Lows.',
    color: '#0ea5e9',
  },
  {
    title: 'Step 2: Identifying Swings',
    body: 'The algorithm scans the chart for local peaks and valleys.',
    bullets: [
      { color: '#ef4444', label: 'Red dots show Swing Highs (potential resistance).' },
      { color: '#22c55e', label: 'Green dots show Swing Lows (potential support).' },
    ],
    color: '#f59e0b',
  },
  {
    title: 'Step 3: Finding Zones',
    body: "Price rarely reverses at the exact same penny twice. We group pivot points within 1.5% of each other into 'zones'. Notice how nearby valleys merge into one Support Zone.",
    color: '#a78bfa',
  },
  {
    title: 'Step 4: Filtering Noise',
    body: "We count how many times price touched a zone to define its 'Strength'.",
    note: { color: '#f59e0b', text: 'Zones with only 1 touch are discarded as noise. Only clusters with 2+ touches survive.' },
    color: '#f59e0b',
  },
  {
    title: 'Step 5: Final S/R Lines',
    body: 'We draw dashed lines at the exact average price of the remaining strong clusters.',
    bullets: [
      { color: '#22c55e', label: 'GREEN = Support (Floor)' },
      { color: '#ef4444', label: 'RED = Resistance (Ceiling)' },
    ],
    note: { color: '#22c55e', text: 'Now you know how the algorithm paints the lines on your main chart!' },
    color: '#22c55e',
  },
];

// ─── 5. MAIN COMPONENT ────────────────────────────────────────────────────────
export default function SRVisualizer() {
  const navigate = useNavigate();
  const [step, setStep] = useState(0);

  const candles = useMemo(() => generateOHLC(60), []);

  const minP  = useMemo(() => Math.min(...candles.map(c => c.low)),  [candles]);
  const maxP  = useMemo(() => Math.max(...candles.map(c => c.high)), [candles]);
  const range = maxP - minP || 1;

  const scaleY  = INNER_H / range;
  const candleW = INNER_W / candles.length;

  const xFor = (i) => PAD.left + i * candleW + candleW / 2;
  const yFor = (p) => PAD.top + INNER_H - (p - minP) * scaleY;

  const ticks = useMemo(() => {
    const count = 5;
    return Array.from({ length: count }, (_, i) => {
      const p = minP + (range / (count - 1)) * i;
      return { p, y: yFor(p) };
    });
  }, [minP, maxP]);

  const { highs: swingHighs, lows: swingLows } = useMemo(() => detectSwings(candles), [candles]);
  const highClusters  = useMemo(() => clusterSwings(swingHighs), [swingHighs]);
  const lowClusters   = useMemo(() => clusterSwings(swingLows),  [swingLows]);
  const filteredHighs = useMemo(() => filterClusters(highClusters), [highClusters]);
  const filteredLows  = useMemo(() => filterClusters(lowClusters),  [lowClusters]);
  const allClusters   = [...highClusters, ...lowClusters];

  const stepData = STEPS[step];

  return (
    <div className="min-h-screen bg-bg-primary text-text-primary flex flex-col items-center">

      {/* ── Header ── */}
      <header className="sticky top-0 z-40 w-full bg-[#0c1117]/90 backdrop-blur-xl border-b border-border px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <BarChart2 className="w-5 h-5 text-[#0ea5e9]" />
          <div>
            <h1 className="text-sm font-bold text-text-highlight">How we draw Support &amp; Resistance</h1>
            <p className="text-xs text-text-muted">An interactive breakdown of the line-drawing algorithm</p>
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
        <div className="w-full max-w-5xl bg-[#0d1823]/60 border border-border rounded-2xl shadow-2xl overflow-hidden">

          {/* Step badge */}
          <div className="px-6 pt-5 pb-3 border-b border-border/50 flex items-center gap-3">
            <span
              className="text-xs font-bold px-3 py-1 rounded-full border"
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
                  className="flex items-start gap-2 text-xs p-3 rounded-xl border mt-1"
                  style={{ borderColor: `${stepData.note.color}30`, background: `${stepData.note.color}10`, color: stepData.note.color }}
                >
                  <Info className="w-3.5 h-3.5 flex-none mt-0.5" />
                  <span className="leading-relaxed">{stepData.note.text}</span>
                </div>
              )}
            </div>

            {/* Right: SVG Chart */}
            <div className="flex-1 p-4 bg-[#080f18]">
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

                {/* STEP 2+: Zone rectangles */}
                {step >= 2 && allClusters.map((c, idx) => {
                  const isStrong  = c.points.length >= 2;
                  const isHigh    = c.type === 'high';
                  const zoneColor = isHigh ? '#ef4444' : '#22c55e';
                  const opacity   = (step === 3 && !isStrong) ? 0.06 : 0.16;
                  return (
                    <rect
                      key={`zone-${idx}`}
                      x={PAD.left} width={INNER_W}
                      y={yFor(c.avg) - ZONE_BAND} height={ZONE_BAND * 2}
                      fill={zoneColor} opacity={opacity} rx="2"
                      style={{ transition: 'opacity 0.5s' }}
                    />
                  );
                })}

                {/* STEP 5: Final dashed lines */}
                {step === 4 && (
                  <>
                    {filteredHighs.map((c, i) => (
                      <g key={`fh-${i}`}>
                        <line x1={PAD.left} x2={W - PAD.right} y1={yFor(c.avg)} y2={yFor(c.avg)}
                              stroke="#ef4444" strokeWidth="1.5" strokeDasharray="6,4" opacity="0.9" />
                        <text x={PAD.left + 4} y={yFor(c.avg) - 4} fill="#ef4444" fontSize="7.5" fontFamily="monospace" fontWeight="bold">
                          R ₹{Math.round(c.avg)}
                        </text>
                      </g>
                    ))}
                    {filteredLows.map((c, i) => (
                      <g key={`fl-${i}`}>
                        <line x1={PAD.left} x2={W - PAD.right} y1={yFor(c.avg)} y2={yFor(c.avg)}
                              stroke="#22c55e" strokeWidth="1.5" strokeDasharray="6,4" opacity="0.9" />
                        <text x={PAD.left + 4} y={yFor(c.avg) - 4} fill="#22c55e" fontSize="7.5" fontFamily="monospace" fontWeight="bold">
                          S ₹{Math.round(c.avg)}
                        </text>
                      </g>
                    ))}
                  </>
                )}

                {/* Candles */}
                {candles.map((c, idx) => {
                  const cx      = xFor(idx);
                  const bodyTop = yFor(Math.max(c.open, c.close));
                  const bodyBot = yFor(Math.min(c.open, c.close));
                  const bodyH   = Math.max(bodyBot - bodyTop, 1.5);
                  const isBull  = c.close >= c.open;
                  const color   = isBull ? '#22c55e' : '#ef4444';
                  const w       = Math.max(candleW * 0.62, 2);
                  return (
                    <g key={idx}>
                      <line x1={cx} x2={cx} y1={yFor(c.high)} y2={yFor(c.low)} stroke={color} strokeWidth="0.8" />
                      <rect x={cx - w / 2} y={bodyTop} width={w} height={bodyH} fill={color} rx="0.5" />
                    </g>
                  );
                })}

                {/* STEP 1+: Swing dots */}
                {step >= 1 && (
                  <>
                    {swingHighs.map((s, i) => (
                      <circle key={`sh-${i}`} cx={xFor(s.i)} cy={yFor(s.price) - 6} r="3" fill="#ef4444" opacity="0.9" />
                    ))}
                    {swingLows.map((s, i) => (
                      <circle key={`sl-${i}`} cx={xFor(s.i)} cy={yFor(s.price) + 6} r="3" fill="#22c55e" opacity="0.9" />
                    ))}
                  </>
                )}

              </svg>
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
                className="flex items-center gap-1.5 px-5 py-2 rounded-lg text-xs font-bold text-black transition-all hover:brightness-110 active:scale-95"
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
