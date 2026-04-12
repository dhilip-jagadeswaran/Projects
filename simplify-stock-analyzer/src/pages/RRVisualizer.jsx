import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ChevronLeft, ArrowRight, BarChart3, Info } from 'lucide-react';

function generatePriceData(n = 100) {
  const data = [];
  let price = 100;
  for (let i = 0; i < n; i++) {
    price += (Math.random() - 0.45) * 5; // upward drift
    data.push(Math.max(10, price));
  }
  return data;
}

const W = 560, H = 320;
const PAD = { top: 30, bottom: 30, left: 20, right: 20 };
const INNER_W = W - PAD.left - PAD.right;
const INNER_H = H - PAD.top - PAD.bottom;

const STEPS = [
  {
    title: 'Step 1: Point-to-Point Returns',
    body: 'Most people calculate returns from a single start date to a single end date. This is heavily dependent on timing luck—buying at a peak or selling at a trough drastically changes the result.',
    color: '#ef4444',
  },
  {
    title: 'Step 2: The "Rolling" Concept',
    body: 'Instead of one start and end date, we "roll" the measurement window forward by one day (or month) at a time. This calculates the return for EVERY possible 1-year (or 3-year) period.',
    color: '#3b82f6',
    note: { color: '#3b82f6', text: 'Notice how the measurement window slides across the entire price history.' }
  },
  {
    title: 'Step 3: Smoothing Out Luck',
    body: 'Plotting all these rolling returns gives us a picture of historical consistency. The line you see right now is the return % of each shifting window.',
    color: '#22c55e',
    note: { color: '#22c55e', text: 'Staying mostly above the 0% line means it\'s highly consistent and profitable regardless of entry.' }
  },
  {
    title: 'Step 4: Why This Is So Useful',
    body: 'Rolling returns cut through the noise of Point-to-Point returns. They give you the true expectations for an asset:',
    bullets: [
        { color: '#8b5cf6', label: 'Find True Consistency: Discover if a stock consistently makes money or just got lucky once.' },
        { color: '#f59e0b', label: 'Set Expectations: Know the average AND the actual worst-case scenario over time.' },
        { color: '#0ea5e9', label: 'Compare Effectively: Easily spot which of two assets has steadier returns.' }
    ],
    color: '#8b5cf6',
  }
];

export default function RRVisualizer() {
  const navigate = useNavigate();
  const [step, setStep] = useState(0);

  const prices = useMemo(() => generatePriceData(120), []);
  const windowSize = 30;

  const minP = useMemo(() => Math.min(...prices), [prices]);
  const maxP = useMemo(() => Math.max(...prices), [prices]);
  const rangeP = maxP - minP || 1;
  const scaleYP = INNER_H / rangeP;
  
  const xFor = (i, total) => PAD.left + (i / Math.max(1, total - 1)) * INNER_W;
  const yForP = (p) => PAD.top + INNER_H - (p - minP) * scaleYP;

  // Rolling returns data
  const rolling = useMemo(() => {
    const res = [];
    for(let i = windowSize; i < prices.length; i++) {
       const ret = ((prices[i] - prices[i - windowSize]) / prices[i - windowSize]) * 100;
       res.push(ret);
    }
    return res;
  }, [prices]);

  const minR = useMemo(() => Math.min(...rolling, 0), [rolling]);
  const maxR = useMemo(() => Math.max(...rolling), [rolling]);
  const rangeR = maxR - minR || 1;
  const scaleYR = INNER_H / rangeR;
  const yForR = (r) => PAD.top + INNER_H - (r - minR) * scaleYR;
  const zeroYR = yForR(0);
  const avgR = useMemo(() => rolling.length ? rolling.reduce((a, b) => a + b, 0) / rolling.length : 0, [rolling]);
  const yForAvg = yForR(avgR);

  const pricePath = prices.map((p, i) => `${i===0?'M':'L'} ${xFor(i, prices.length).toFixed(1)},${yForP(p).toFixed(1)}`).join(' ');
  const rollingPath = rolling.map((r, i) => `${i===0?'M':'L'} ${xFor(i + windowSize, prices.length).toFixed(1)},${yForR(r).toFixed(1)}`).join(' ');

  const stepData = STEPS[step];
  const windowW = (windowSize / Math.max(1, prices.length - 1)) * INNER_W;

  return (
    <div className="min-h-screen bg-bg-primary text-text-primary flex flex-col items-center pb-20">
      <header className="sticky top-0 z-40 w-full bg-[#0c1117]/90 backdrop-blur-xl border-b border-border px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <BarChart3 className="w-5 h-5 text-[#818cf8]" />
          <div>
            <h1 className="text-sm font-bold text-text-highlight">Understanding Rolling Returns</h1>
            <p className="text-xs text-text-muted">Why point-to-point returns lie</p>
          </div>
        </div>
        <button onClick={() => navigate(-1)} className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-border hover:bg-bg-card flex-none text-text-secondary hover:text-text-primary text-xs font-semibold transition-colors">
          <BarChart3 className="w-3.5 h-3.5" /> Back to Chart
        </button>
      </header>

      <div className="w-full bg-border h-0.5">
        <div className="h-0.5 transition-all duration-500" style={{ width: `${((step + 1) / STEPS.length) * 100}%`, background: stepData.color }} />
      </div>

      <div className="flex-1 flex flex-col items-center justify-center w-full px-4 py-6">
        <div className="w-full max-w-5xl bg-[#0d1823]/60 border border-border rounded-2xl shadow-2xl overflow-hidden mt-8">
          <div className="px-6 pt-5 pb-3 border-b border-border/50 flex items-center gap-3">
            <span className="text-xs font-bold px-3 py-1 rounded-full border transition-colors"
              style={{ borderColor: `${stepData.color}40`, color: stepData.color, background: `${stepData.color}14` }}>
              Step {step + 1} of {STEPS.length}
            </span>
            <h2 className="text-base font-bold text-text-highlight">{stepData.title}</h2>
          </div>

          <div className="flex flex-col md:flex-row">
            <div className="md:w-80 flex-none p-6 flex flex-col gap-3 border-b md:border-b-0 md:border-r border-border/50">
              <p className="text-text-secondary text-sm leading-relaxed">{stepData.body}</p>
              {stepData.bullets && (
                <ul className="flex flex-col gap-2 mt-1">
                  {stepData.bullets.map((b, i) => (
                    <li key={i} className="flex items-start gap-2 text-xs text-text-secondary leading-relaxed">
                      <span className="w-2.5 h-2.5 rounded-full flex-none mt-0.5" style={{ background: b.color }} />
                      <span dangerouslySetInnerHTML={{ __html: b.label.replace(/^([^:]+:)/, '<strong style="color: #cbd5e1">$1</strong>') }} />
                    </li>
                  ))}
                </ul>
              )}
              {stepData.note && (
                <div className="flex items-start gap-2 text-xs p-3 rounded-xl border mt-3 transition-colors"
                  style={{ borderColor: `${stepData.note.color}30`, background: `${stepData.note.color}10`, color: stepData.note.color }}>
                  <Info className="w-3.5 h-3.5 flex-none mt-0.5" />
                  <span className="leading-relaxed">{stepData.note.text}</span>
                </div>
              )}
            </div>

            <div className="flex-1 p-4 bg-[#080f18] relative min-h-[360px] flex items-center justify-center">
              <svg width="100%" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet" style={{ display: 'block' }}>
                {step < 2 ? (
                  <>
                    <path d={pricePath} fill="none" stroke="#475569" strokeWidth="2" opacity="0.6" />
                    {step === 0 && (
                      <g className="animate-in fade-in duration-500" style={{ animationDuration: '0.5s' }}>
                        <circle cx={xFor(20, prices.length)} cy={yForP(prices[20])} r="5" fill="#ef4444" />
                        <circle cx={xFor(90, prices.length)} cy={yForP(prices[90])} r="5" fill="#ef4444" />
                        <line x1={xFor(20, prices.length)} y1={yForP(prices[20])} x2={xFor(90, prices.length)} y2={yForP(prices[90])} stroke="#ef4444" strokeWidth="2" strokeDasharray="5,5" />
                        <text x={(xFor(20, prices.length) + xFor(90, prices.length)) / 2} y={yForP(prices[55]) - 20} fill="#ef4444" fontSize="12" textAnchor="middle" fontWeight="bold">Point-to-Point</text>
                      </g>
                    )}
                    {step === 1 && (
                      <g className="animate-in fade-in duration-500" style={{ animationDuration: '0.5s' }}>
                        <g>
                          <animateTransform attributeName="transform" type="translate" values={`0,0;${W - PAD.left - PAD.right - windowW},0;0,0`} dur="8s" repeatCount="indefinite" />
                          <rect x={PAD.left} y={PAD.top} width={windowW} height={INNER_H} fill="#3b82f6" opacity="0.15" />
                          <line x1={PAD.left} x2={PAD.left} y1={PAD.top} y2={PAD.top + INNER_H} stroke="#3b82f6" strokeWidth="2" />
                          <line x1={PAD.left + windowW} x2={PAD.left + windowW} y1={PAD.top} y2={PAD.top + INNER_H} stroke="#3b82f6" strokeWidth="2" />
                        </g>
                        <text x={W/2} y={H - 5} fill="#3b82f6" fontSize="11" textAnchor="middle" fontWeight="bold">Shifting Window</text>
                      </g>
                    )}
                  </>
                ) : (
                  <g className="animate-in fade-in zoom-in duration-700" style={{ animationDuration: '0.7s' }}>
                    {minR <= 0 && maxR >= 0 && (
                        <>
                          <line x1={PAD.left} x2={W - PAD.right} y1={zeroYR} y2={zeroYR} stroke="#ffffff30" strokeWidth="1.5" strokeDasharray="4,4" />
                          <text x={PAD.left - 5} y={zeroYR + 4} fill="#888" fontSize="10" textAnchor="end">0%</text>
                        </>
                    )}
                    <path d={rollingPath} fill="none" stroke="#22c55e" strokeWidth="2.5" />
                    <text x={PAD.left} y={PAD.top - 15} fill="#22c55e" fontSize="11" textAnchor="start" fontWeight="bold">Rolling Returns (%)</text>
                    
                    {step === 3 && (
                      <g className="animate-in fade-in duration-700" style={{ animationDuration: '0.8s', animationDelay: '0.1s', animationFillMode: 'both' }}>
                        {/* Average Line */}
                        <line x1={PAD.left} x2={W - PAD.right} y1={yForAvg} y2={yForAvg} stroke="#3b82f6" strokeWidth="1.5" strokeDasharray="4,4" />
                        <text x={PAD.left + 5} y={yForAvg - 6} fill="#3b82f6" fontSize="10" textAnchor="start" fontWeight="bold">Avg</text>

                        {/* Best Case */}
                        <circle cx={xFor(rolling.indexOf(maxR) + windowSize, prices.length)} cy={yForR(maxR)} r="4.5" fill="#8b5cf6" />
                        <text x={xFor(rolling.indexOf(maxR) + windowSize, prices.length)} y={yForR(maxR) - 10} fill="#8b5cf6" fontSize="10" textAnchor="middle" fontWeight="bold">Best (+{maxR.toFixed(1)}%)</text>

                        {/* Worst Case */}
                        <circle cx={xFor(rolling.indexOf(minR) + windowSize, prices.length)} cy={yForR(minR)} r="4.5" fill="#ef4444" />
                        <text x={xFor(rolling.indexOf(minR) + windowSize, prices.length)} y={yForR(minR) + 14} fill="#ef4444" fontSize="10" textAnchor="middle" fontWeight="bold">Worst ({minR.toFixed(1)}%)</text>
                      </g>
                    )}
                  </g>
                )}
              </svg>
            </div>
          </div>
          <div className="px-5 py-4 border-t border-border/50 flex items-center justify-between bg-[#0a1520]/60">
            <button onClick={() => setStep(s => Math.max(0, s - 1))} disabled={step === 0}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg border border-border text-xs font-semibold text-text-secondary hover:text-text-primary hover:bg-bg-card transition-all disabled:opacity-25 disabled:cursor-not-allowed">
              <ChevronLeft className="w-3.5 h-3.5" /> Previous
            </button>
            {step < STEPS.length - 1 ? (
              <button onClick={() => setStep(s => s + 1)} className="flex items-center gap-1.5 px-5 py-2 rounded-lg text-xs font-bold transition-all hover:brightness-110 active:scale-95"
                style={{ background: stepData.color, color: '#fff' }}>
                Next Step <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button onClick={() => navigate(-1)} className="flex items-center gap-1.5 px-5 py-2 rounded-lg text-xs font-bold text-[#000] border border-transparent transition-all hover:brightness-110 active:scale-95"
                style={{ background: '#22c55e' }}>
                <ArrowLeft className="w-3.5 h-3.5" /> Back to Chart
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
