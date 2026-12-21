import { useNavigate } from 'react-router-dom';
import { X } from 'lucide-react';

// ─── Animated SVG Components ──────────────────────────────────────────────────

/** Animated: price dot bounces off support line (glows green on touch) */
function SupportSVG() {
    return (
        <svg viewBox="0 0 160 90" className="w-full" style={{ display: 'block' }}>
            <rect width="160" height="90" fill="#050d14" />
            {/* Support line — pulses on touch */}
            <line x1="5" x2="155" y1="68" y2="68" stroke="#22c55e" strokeWidth="1.5" strokeDasharray="5,3">
                <animate attributeName="stroke-width" values="1.5;3;1.5;3;1.5;1.5" dur="6s" repeatCount="indefinite" />
                <animate attributeName="opacity" values="0.7;1;0.7;1;0.7;0.7" dur="6s" repeatCount="indefinite" />
            </line>
            <text x="6" y="81" fill="#22c55e" fontSize="6.5" fontFamily="sans-serif" fontWeight="bold">SUPPORT LEVEL</text>
            <text x="82" y="81" fill="#22c55e" fontSize="6">buyers push price up ↑</text>
            {/* Static zig-zag trail */}
            <polyline points="5,64 38,30 55,64 92,18 112,62 130,64 148,44"
                fill="none" stroke="#334155" strokeWidth="1" strokeLinejoin="round" opacity="0.4" />
            {/* Animated price dot */}
            <circle r="5" fill="#0ea5e9">
                <animateMotion dur="6s" repeatCount="indefinite"
                    path="M5,64 C12,50 25,30 38,30 C50,30 50,64 55,64 C62,64 78,18 92,18 C100,18 108,62 112,62 C118,62 126,64 130,64 C136,64 144,44 148,44" />
                <animate attributeName="fill"
                    values="#0ea5e9;#0ea5e9;#22c55e;#22c55e;#0ea5e9;#0ea5e9;#22c55e;#22c55e;#0ea5e9"
                    dur="6s" repeatCount="indefinite" />
                <animate attributeName="r" values="5;5;7;5;5;5;7;5;5" dur="6s" repeatCount="indefinite" />
            </circle>
        </svg>
    );
}

/** Animated: price dot gets rejected at resistance (flashes red on touch) */
function ResistanceSVG() {
    return (
        <svg viewBox="0 0 160 90" className="w-full" style={{ display: 'block' }}>
            <rect width="160" height="90" fill="#050d14" />
            {/* Resistance line — pulses on touch */}
            <line x1="5" x2="155" y1="22" y2="22" stroke="#ef4444" strokeWidth="1.5" strokeDasharray="5,3">
                <animate attributeName="stroke-width" values="1.5;3;1.5;3;1.5;3;1.5" dur="6s" repeatCount="indefinite" />
                <animate attributeName="opacity" values="0.7;1;0.7;1;0.7;1;0.7" dur="6s" repeatCount="indefinite" />
            </line>
            <text x="6" y="15" fill="#ef4444" fontSize="6.5" fontFamily="sans-serif" fontWeight="bold">RESISTANCE LEVEL</text>
            <text x="82" y="15" fill="#ef4444" fontSize="6">sellers push price down ↓</text>
            {/* Static trail */}
            <polyline points="5,72 22,24 44,62 66,24 88,55 110,24 132,48 150,24"
                fill="none" stroke="#334155" strokeWidth="1" strokeLinejoin="round" opacity="0.4" />
            {/* Animated price dot */}
            <circle r="5" fill="#0ea5e9">
                <animateMotion dur="6s" repeatCount="indefinite"
                    path="M5,72 C10,55 18,24 22,24 C28,24 36,62 44,62 C52,62 60,24 66,24 C74,24 82,55 88,55 C96,55 104,24 110,24 C118,24 126,48 132,48 C138,48 146,24 150,24" />
                <animate attributeName="fill"
                    values="#0ea5e9;#ef4444;#ef4444;#0ea5e9;#ef4444;#ef4444;#0ea5e9;#ef4444;#ef4444;#0ea5e9"
                    dur="6s" repeatCount="indefinite" />
                <animate attributeName="r" values="5;7;5;5;7;5;5;7;5;5" dur="6s" repeatCount="indefinite" />
            </circle>
        </svg>
    );
}

/** Animated: Price smashes through resistance */
function BreakoutSVG() {
    return (
        <svg viewBox="0 0 160 40" className="w-full" style={{ display: 'block' }}>
            <rect width="160" height="40" fill="#050d14" />
            <line x1="5" x2="155" y1="20" y2="20" stroke="#ef4444" strokeWidth="1" strokeDasharray="4,2" opacity="0.6" />
            <text x="6" y="14" fill="#ef4444" fontSize="5" opacity="0.8">Resistance</text>
            
            {/* Trail */}
            <polyline points="5,35 30,22 50,30 80,20 100,22 130,5 150,5"
                fill="none" stroke="#334155" strokeWidth="1" strokeLinejoin="round" opacity="0.4" />
                
            {/* Breakout label */}
            <text x="95" y="12" fill="#22c55e" fontSize="5" fontWeight="bold">
                BREAKOUT ↑
                <animate attributeName="opacity" values="0;0;1;1;0" dur="4s" repeatCount="indefinite" />
            </text>
            
            {/* Animated dot */}
            <circle r="4" fill="#0ea5e9">
                <animateMotion dur="4s" repeatCount="indefinite"
                    path="M5,35 C15,28 25,22 30,22 C40,22 45,30 50,30 C65,30 75,20 80,20 C90,20 95,22 100,22 C115,22 125,5 130,5 C140,5 145,5 150,5" />
                <animate attributeName="fill" values="#0ea5e9;#0ea5e9;#0ea5e9;#22c55e;#22c55e" dur="4s" repeatCount="indefinite" />
            </circle>
        </svg>
    );
}

/** Animated: Price crashes below support */
function BreakdownSVG() {
    return (
        <svg viewBox="0 0 160 40" className="w-full" style={{ display: 'block' }}>
            <rect width="160" height="40" fill="#050d14" />
            <line x1="5" x2="155" y1="20" y2="20" stroke="#22c55e" strokeWidth="1" strokeDasharray="4,2" opacity="0.6" />
            <text x="6" y="28" fill="#22c55e" fontSize="5" opacity="0.8">Support</text>
            
            {/* Trail */}
            <polyline points="5,5 30,18 50,10 80,20 100,18 130,35 150,35"
                fill="none" stroke="#334155" strokeWidth="1" strokeLinejoin="round" opacity="0.4" />
                
            {/* Breakdown label */}
            <text x="95" y="32" fill="#ef4444" fontSize="5" fontWeight="bold">
                BREAKDOWN ↓
                <animate attributeName="opacity" values="0;0;1;1;0" dur="4s" repeatCount="indefinite" />
            </text>
            
            {/* Animated dot */}
            <circle r="4" fill="#0ea5e9">
                <animateMotion dur="4s" repeatCount="indefinite"
                    path="M5,5 C15,12 25,18 30,18 C40,18 45,10 50,10 C65,10 75,20 80,20 C90,20 95,18 100,18 C115,18 125,35 130,35 C140,35 145,35 150,35" />
                <animate attributeName="fill" values="#0ea5e9;#0ea5e9;#0ea5e9;#ef4444;#ef4444" dur="4s" repeatCount="indefinite" />
            </circle>
        </svg>
    );
}

/** Animated: price line oscillates while MA line smoothly follows */
function MovingAverageSVG() {
    return (
        <svg viewBox="0 0 220 120" className="w-full" style={{ display: 'block' }}>
            <rect width="220" height="120" fill="#050d14" />
            {/* Price path — drawn progressively */}
            <path d="M5,70 C20,45 30,80 45,55 C55,38 65,75 80,50 C90,33 100,70 115,45 C125,28 135,65 150,40 C160,25 175,60 190,38 C200,25 210,50 220,35"
                fill="none" stroke="#475569" strokeWidth="1.2" strokeDasharray="400" opacity="0.7">
                <animate attributeName="stroke-dashoffset" from="400" to="0" dur="4s" repeatCount="indefinite" />
            </path>
            {/* MA line — drawn with a slight delay and smoother */}
            <path d="M5,68 C20,60 35,58 50,56 C65,54 80,55 95,54 C110,53 125,52 140,50 C155,48 170,46 185,44 C200,42 212,41 220,40"
                fill="none" stroke="#818cf8" strokeWidth="2" strokeDasharray="350">
                <animate attributeName="stroke-dashoffset" from="350" to="0" dur="4s" repeatCount="indefinite" begin="0.5s" />
            </path>
            <text x="168" y="36" fill="#818cf8" fontSize="9" fontWeight="bold">MA</text>
            {/* Moving price dot */}
            <circle r="5" fill="#0ea5e9">
                <animateMotion dur="4s" repeatCount="indefinite"
                    path="M5,70 C20,45 30,80 45,55 C55,38 65,75 80,50 C90,33 100,70 115,45 C125,28 135,65 150,40 C160,25 175,60 190,38 C200,25 210,50 220,35" />
            </circle>
            <text x="8" y="112" fill="#22c55e" fontSize="7">Price crosses ABOVE → Bullish ↑</text>
            <text x="8" y="120" fill="#ef4444" fontSize="7">Price crosses BELOW → Bearish ↓</text>
        </svg>
    );
}

/** Animated: Bollinger Bands breathe (expand and contract) */
function BollingerSVG() {
    return (
        <svg viewBox="0 0 220 120" className="w-full" style={{ display: 'block' }}>
            <rect width="220" height="120" fill="#050d14" />
            {/* Middle band (MA) */}
            <path d="M5,60 C55,58 110,60 165,60 C185,60 202,60 215,60"
                fill="none" stroke="#f59e0b" strokeWidth="1.5" opacity="0.9" />
            <text x="165" y="56" fill="#f59e0b" fontSize="7">SMA</text>
            {/* Upper band — breathing outward */}
            <path d="M5,30 C55,28 110,30 165,28 C185,27 202,26 215,25" fill="none" stroke="#f59e0b" strokeWidth="1" opacity="0.6">
                <animate attributeName="d"
                    values="M5,30 C55,28 110,30 165,28 C185,27 202,26 215,25;M5,18 C55,15 110,12 165,14 C185,13 202,12 215,10;M5,30 C55,28 110,30 165,28 C185,27 202,26 215,25"
                    dur="3s" repeatCount="indefinite" calcMode="spline" keySplines="0.4 0 0.6 1;0.4 0 0.6 1" />
            </path>
            <text x="168" y="12" fill="#f59e0b" fontSize="7" opacity="0.7">
                Upper
                <animate attributeName="y" values="12;6;12" dur="3s" repeatCount="indefinite" calcMode="spline" keySplines="0.4 0 0.6 1;0.4 0 0.6 1" />
            </text>
            {/* Lower band — breathing outward */}
            <path d="M5,90 C55,92 110,90 165,92 C185,93 202,94 215,95" fill="none" stroke="#f59e0b" strokeWidth="1" opacity="0.6">
                <animate attributeName="d"
                    values="M5,90 C55,92 110,90 165,92 C185,93 202,94 215,95;M5,102 C55,105 110,108 165,106 C185,107 202,108 215,110;M5,90 C55,92 110,90 165,92 C185,93 202,94 215,95"
                    dur="3s" repeatCount="indefinite" calcMode="spline" keySplines="0.4 0 0.6 1;0.4 0 0.6 1" />
            </path>
            <text x="168" y="108" fill="#f59e0b" fontSize="7" opacity="0.7">
                Lower
                <animate attributeName="y" values="108;114;108" dur="3s" repeatCount="indefinite" calcMode="spline" keySplines="0.4 0 0.6 1;0.4 0 0.6 1" />
            </text>
            {/* Band fill that breathes */}
            <ellipse cx="110" cy="60" rx="108" ry="30" fill="#f59e0b" opacity="0.05">
                <animate attributeName="ry" values="30;48;30" dur="3s" repeatCount="indefinite" calcMode="spline" keySplines="0.4 0 0.6 1;0.4 0 0.6 1" />
            </ellipse>
            {/* Price path trail */}
            <path d="M5,55 C30,30 60,80 90,40 C120,10 150,80 185,55 C200,45 210,60 215,60"
                fill="none" stroke="#334155" strokeWidth="1" strokeLinejoin="round" opacity="0.4" />
            {/* Price dot bouncing inside */}
            <circle r="5" fill="#0ea5e9">
                <animateMotion dur="3s" repeatCount="indefinite"
                    path="M5,55 C30,30 60,80 90,40 C120,10 150,80 185,55 C200,45 210,60 215,60" />
            </circle>
        </svg>
    );
}

/** Animated: SuperTrend line flips from green (below) to red (above) on flip point */
function SuperTrendSVG() {
    return (
        <svg viewBox="0 0 220 120" className="w-full" style={{ display: 'block' }}>
            <rect width="220" height="120" fill="#050d14" />
            {/* Price candles (static) */}
            {[10,22,34,46,58,70,82,94,106,118,130,142,154,166,178,190,202,214].map((x, i) => {
                const y = i < 9 ? 62 - i * 3 : i < 12 ? 40 + (i-9)*7 : 62 - (i-12)*2.5;
                const bull = i < 9 || i > 11;
                return <g key={x}>
                    <line x1={x} x2={x} y1={y-7} y2={y+7} stroke={bull ? '#22c55e55' : '#ef444455'} strokeWidth="0.8" />
                    <rect x={x-4} y={y-4} width={8} height={6} fill={bull ? '#22c55e55' : '#ef444455'} rx="1" />
                </g>;
            })}
            {/* Green ST line (uptrend) */}
            <polyline points="10,80 22,77 34,74 46,72 58,71 70,71 82,71 94,70 106,70"
                fill="none" stroke="#22c55e" strokeWidth="2.5" strokeLinecap="round" />
            {/* Red ST line (downtrend) */}
            <polyline points="106,24 118,24 130,24"
                fill="none" stroke="#ef4444" strokeWidth="2.5" strokeLinecap="round" />
            {/* Green ST resumes */}
            <polyline points="130,88 142,85 154,82 166,79 178,76 190,74 202,71 214,68"
                fill="none" stroke="#22c55e" strokeWidth="2.5" strokeLinecap="round" />
            {/* Animated flip indicator */}
            <circle cx="106" cy="47" r="6" fill="#f59e0b" opacity="0.9">
                <animate attributeName="r" values="6;10;6" dur="2s" repeatCount="indefinite" />
                <animate attributeName="opacity" values="0.9;0.4;0.9" dur="2s" repeatCount="indefinite" />
            </circle>
            <text x="112" y="42" fill="#f59e0b" fontSize="7.5" fontWeight="bold">FLIP!</text>
            {/* Animated price dot */}
            <circle r="5" fill="#0ea5e9">
                <animateMotion dur="5s" repeatCount="indefinite"
                    path="M10,62 C30,55 60,48 82,42 C90,38 98,36 106,36 C114,52 118,58 130,58 C142,65 158,62 178,55 C194,50 206,46 214,44" />
            </circle>
            {/* Zone labels */}
            <rect x="8" y="104" width="55" height="12" fill="#22c55e" opacity="0.15" rx="3" />
            <text x="35" y="114" fill="#22c55e" fontSize="6.5" fontWeight="bold" textAnchor="middle">● BULLISH</text>
            <rect x="115" y="104" width="55" height="12" fill="#ef4444" opacity="0.15" rx="3" />
            <text x="142" y="114" fill="#ef4444" fontSize="6.5" fontWeight="bold" textAnchor="middle">● BEARISH</text>
            <rect x="150" y="104" width="55" height="12" fill="#22c55e" opacity="0.15" rx="3" />
            <text x="177" y="114" fill="#22c55e" fontSize="6.5" fontWeight="bold" textAnchor="middle">● BULLISH</text>
        </svg>
    );
}

/** Animated: price rises then pulls back to Fibonacci levels (levels light up) */
function FibonacciSVG() {
    const levels = [
        { y: 30, label: '0%', color: '#94a3b8' },
        { y: 50, label: '23.6%', color: '#a78bfa' },
        { y: 65, label: '38.2%', color: '#a78bfa' },
        { y: 76, label: '50%', color: '#f59e0b' },
        { y: 88, label: '61.8%', color: '#22c55e' },
        { y: 104, label: '78.6%', color: '#a78bfa' },
        { y: 118, label: '100%', color: '#94a3b8' },
    ];
    return (
        <svg viewBox="0 0 220 130" className="w-full" style={{ display: 'block' }}>
            <rect width="220" height="130" fill="#050d14" />
            {/* Fib levels — individually pulse as price approaches */}
            {levels.map(({ y, label, color }, i) => (
                <g key={label}>
                    <line x1="5" x2="185" y1={y} y2={y} stroke={color} strokeWidth={i === 4 ? 2 : 1} strokeDasharray="4,3">
                        <animate attributeName="opacity"
                            values="0.5;0.5;0.5;0.8;0.5;0.5"
                            dur="6s" begin={`${1.5 + i * 0.3}s`} repeatCount="indefinite" />
                        <animate attributeName="stroke-width"
                            values="1;1;1;2.5;1;1"
                            dur="6s" begin={`${1.5 + i * 0.3}s`} repeatCount="indefinite" />
                    </line>
                    <text x="188" y={y + 3} fill={color} fontSize="7" fontFamily="monospace">{label}</text>
                </g>
            ))}
            {/* Price path: rise then pullback */}
            <polyline points="5,118 30,105 55,88 80,70 105,50 130,30 155,46 175,65 195,75 210,68"
                fill="none" stroke="#334155" strokeWidth="1.2" strokeLinejoin="round" opacity="0.5" />
            {/* Animated price dot — rises then pulls back */}
            <circle r="5.5" fill="#0ea5e9">
                <animateMotion dur="6s" repeatCount="indefinite" calcMode="spline"
                    keySplines="0.4 0 0.6 1;0.4 0 0.6 1"
                    path="M5,118 C30,100 60,75 105,30 C120,18 135,22 155,46 C170,62 185,72 210,68" />
                <animate attributeName="fill" values="#0ea5e9;#0ea5e9;#a78bfa;#22c55e;#0ea5e9" dur="6s" repeatCount="indefinite" />
            </circle>
            {/* Bounce label */}
            <text x="195" y="64" fill="#22c55e" fontSize="7.5" textAnchor="middle">
                bounce!
                <animate attributeName="opacity" values="0;0;0;0;1;1;0" dur="6s" repeatCount="indefinite" />
            </text>
        </svg>
    );
}

// ─── Per-overlay card data ────────────────────────────────────────────────────
const CARDS = {
    showSR: {
        title: 'Support & Resistance — How Price Behaves at Key Levels',
        color: '#0ea5e9',
        href: '/visualizer/support-resistance',
        btnLabel: 'View Step-by-Step Algorithm Guide →',
        body: (
            <div className="flex flex-col gap-4">
                <div className="grid grid-cols-2 gap-4">
                    {/* Left: Support */}
                    <div className="flex flex-col gap-2">
                        <p className="text-sm font-semibold text-[#22c55e] text-center">Price Hitting Support (Floor)</p>
                        <div className="rounded-lg overflow-hidden border border-white/5"><SupportSVG /></div>
                        <p className="text-sm text-text-secondary leading-relaxed">
                            <span className="text-[#22c55e] font-bold">Support = a price floor.</span> Buyers jump in every time price falls here. More bounces = stronger level.
                        </p>
                    </div>
                    {/* Right: Resistance */}
                    <div className="flex flex-col gap-2">
                        <p className="text-sm font-semibold text-[#ef4444] text-center">Price Hitting Resistance (Ceiling)</p>
                        <div className="rounded-lg overflow-hidden border border-white/5"><ResistanceSVG /></div>
                        <p className="text-sm text-text-secondary leading-relaxed">
                            <span className="text-[#ef4444] font-bold">Resistance = a price ceiling.</span> Sellers push price back down every time it gets here. More rejections = stronger barrier.
                        </p>
                    </div>
                </div>

                {/* Breakout Section */}
                <div className="bg-white/[0.02] border border-white/5 rounded-xl p-3 flex flex-col gap-3">
                    <p className="text-sm font-bold text-[#a78bfa] text-center">What Happens During a Breakout?</p>
                    <div className="grid grid-cols-2 gap-6">
                        <div className="flex flex-col gap-2">
                            <div className="rounded-lg overflow-hidden border border-white/5"><BreakoutSVG /></div>
                            <p className="text-xs text-text-secondary text-center">
                                Bullish: Price smashes above resistance → big move up
                            </p>
                        </div>
                        <div className="flex flex-col gap-2">
                            <div className="rounded-lg overflow-hidden border border-white/5"><BreakdownSVG /></div>
                            <p className="text-xs text-text-secondary text-center">
                                Bearish: Price crashes below support → big move down
                            </p>
                        </div>
                    </div>
                </div>

                <p className="text-sm text-text-muted italic flex items-start gap-2">
                    <span className="text-yellow-400">💡</span> 
                    <span><strong className="text-text-primary">Key takeaway:</strong> Support &amp; resistance are like floors and ceilings. Price usually bounces between them. When it finally breaks through with high volume, expect a big move in that direction. Use these levels to set your stop-loss and profit targets.</span>
                </p>


            </div>
        ),
    },

    showMAs: {
        title: 'Moving Averages — The Trend Smoothers',
        color: '#818cf8',
        href: '/visualizer/moving-averages',
        btnLabel: 'View Step-by-Step Algorithm Guide →',
        body: (
            <div className="flex gap-4">
                <div className="flex-1 flex flex-col gap-2">
                    <p className="text-sm font-semibold text-[#818cf8] text-center">EMA Crossing Above SMA</p>
                    <div className="rounded-lg overflow-hidden border border-white/5"><MovingAverageSVG /></div>
                </div>
                <div className="w-[45%] flex flex-col gap-4 justify-center">
                    <p className="text-sm text-text-secondary leading-relaxed">
                        <span className="text-[#818cf8] font-bold">Think of a moving average as a smoothed-out version of the price.</span> It cuts through the daily noise and shows you where the trend is actually heading.
                    </p>
                    <ul className="flex flex-col gap-3">
                        {[
                            { icon: '↑', color: '#22c55e', text: 'Price above the MA line = uptrend (buyers winning)' },
                            { icon: '↓', color: '#ef4444', text: 'Price below the MA line = downtrend (sellers winning)' },
                            { icon: '↔', color: '#f59e0b', text: 'Price crossing MA = possible trend change' },
                        ].map((b, i) => (
                            <li key={i} className="flex items-start gap-2 text-sm text-text-secondary">
                                <span className="font-bold flex-none" style={{ color: b.color }}>{b.icon}</span>
                                {b.text}
                            </li>
                        ))}
                    </ul>
                </div>
            </div>
        ),
    },

    showBB: {
        title: 'Bollinger Bands — Volatility Radar',
        color: '#f59e0b',
        href: '/visualizer/bollinger-bands',
        btnLabel: 'View Step-by-Step Algorithm Guide →',
        body: (
            <div className="flex gap-4">
                <div className="flex-1 flex flex-col gap-2">
                    <p className="text-sm font-semibold text-[#f59e0b] text-center">Price Bouncing Between Bands</p>
                    <div className="rounded-lg overflow-hidden border border-white/5"><BollingerSVG /></div>
                </div>
                <div className="w-[45%] flex flex-col gap-4 justify-center">
                    <p className="text-sm text-text-secondary leading-relaxed">
                        <span className="text-[#f59e0b] font-bold">Imagine two rubber bands around price — one above, one below.</span> They expand when volatile, squeeze tight when calm.
                    </p>
                    <ul className="flex flex-col gap-3">
                        {[
                            { icon: '▲', color: '#ef4444', text: 'Price touches upper band = might be overheated, could pull back' },
                            { icon: '▼', color: '#22c55e', text: 'Price touches lower band = might be cheap, could bounce up' },
                            { icon: '◆', color: '#a78bfa', text: 'Bands squeeze tight = calm before the storm, big move coming soon!' },
                        ].map((b, i) => (
                            <li key={i} className="flex items-start gap-2 text-sm text-text-secondary">
                                <span className="font-bold flex-none" style={{ color: b.color }}>{b.icon}</span>
                                <span dangerouslySetInnerHTML={{ __html: b.text.replace(/upper\sband|lower\sband|squeeze\stight/g, match => `<strong style="color: ${b.color};">${match}</strong>`) }} />
                            </li>
                        ))}
                    </ul>
                    <p className="text-sm text-text-muted italic">~95% of all price action stays within the bands.</p>
                </div>
            </div>
        ),
    },

    showST: {
        title: 'SuperTrend — Your Trend Traffic Light',
        color: '#22c55e',
        href: '/visualizer/supertrend',
        btnLabel: 'View Step-by-Step Algorithm Guide →',
        body: (
            <div className="flex gap-4">
                <div className="flex-1 flex flex-col gap-2">
                    <p className="text-sm font-semibold text-[#22c55e] text-center">
                        Green = Go <span className="text-white/30 font-normal ml-1 mr-1">|</span> Red = Stop
                    </p>
                    <div className="rounded-lg overflow-hidden border border-white/5"><SuperTrendSVG /></div>
                </div>
                <div className="w-[45%] flex flex-col gap-4 justify-center">
                    <p className="text-sm text-text-secondary leading-relaxed">
                        <span className="text-[#22c55e] font-bold">Think of SuperTrend as a traffic signal for your trades.</span> It draws a line that follows price and flips color.
                    </p>
                    <ul className="flex flex-col gap-3">
                        {[
                            { icon: '●', color: '#22c55e', text: 'Green line below price = uptrend is on, safe to hold or buy' },
                            { icon: '●', color: '#ef4444', text: 'Red line above price = downtrend is on, be cautious' },
                            { icon: '⚠️', color: '#f59e0b', text: 'Flip point = possible entry or exit signal' },
                        ].map((b, i) => (
                            <li key={i} className="flex items-start gap-2 text-sm text-text-secondary">
                                <span className="font-bold flex-none" style={{ color: b.color }}>{b.icon}</span>
                                <span dangerouslySetInnerHTML={{ __html: b.text.replace(/Green\sline\sbelow\sprice|Red\sline\sabove\sprice|Flip\spoint/g, match => `<strong style="color: ${b.color};">${match}</strong>`) }} />
                            </li>
                        ))}
                    </ul>
                    <p className="text-sm text-text-muted italic">Works great in trending markets. Less reliable when price is going sideways.</p>
                </div>
            </div>
        ),
    },

    showFib: {
        title: 'Fibonacci Retracement — Where Pullbacks Pause',
        color: '#a78bfa',
        href: '/visualizer/fibonacci',
        btnLabel: 'View Step-by-Step Algorithm Guide →',
        body: (
            <div className="flex gap-4">
                <div className="flex-1 flex flex-col gap-2">
                    <p className="text-sm font-semibold text-[#a78bfa] text-center">Price Pulling Back to Fib Levels</p>
                    <div className="rounded-lg overflow-hidden border border-white/5"><FibonacciSVG /></div>
                </div>
                <div className="w-[45%] flex flex-col gap-4 justify-center">
                    <p className="text-sm text-text-secondary leading-relaxed">
                        <span className="text-[#a78bfa] font-bold">After a big move up, price usually pulls back before going higher.</span> Fibonacci levels tell you where it's likely to pause or bounce.
                    </p>
                    <ul className="flex flex-col gap-3">
                        {[
                            { icon: '●', color: '#a78bfa', text: '38.2% — most common bounce zone (shallow pullback)' },
                            { icon: '●', color: '#c084fc', text: '50% — the halfway mark, psychological level' },
                            { icon: '⭐', color: '#f59e0b', text: '61.8% — the "golden ratio", the last strong bounce level' },
                            { icon: '⚠️', color: '#ef4444', text: 'Breaks below 61.8% → the uptrend might be over' },
                        ].map((b, i) => (
                            <li key={i} className="flex items-start gap-2 text-sm text-text-secondary">
                                <span className="font-bold flex-none mt-[2px]" style={{ color: b.color }}>{b.icon}</span>
                                <span dangerouslySetInnerHTML={{ __html: b.text.replace(/38\.2%|50%|61\.8%|Breaks\sbelow\s61\.8%/g, match => `<strong>${match}</strong>`) }} />
                            </li>
                        ))}
                    </ul>
                    <p className="text-sm text-text-muted italic">In uptrends, look for pullbacks to 38.2-50% as buying opportunities.</p>
                </div>
            </div>
        ),
    },
};

// ─── Modal ────────────────────────────────────────────────────────────────────
export default function OverlayGuideModal({ overlayKey, onClose }) {
    const navigate = useNavigate();
    const card = CARDS[overlayKey];
    if (!card) return null;

    return (
        <>
            {/* Backdrop */}
            <div className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm" onClick={onClose} />

            {/* Card */}
            <div className="fixed inset-0 z-50 flex items-center justify-center p-6 pointer-events-none">
                <div
                    className="pointer-events-auto w-full max-w-2xl rounded-2xl border shadow-2xl bg-[#0a1520] flex flex-col overflow-hidden"
                    style={{ borderColor: `${card.color}35` }}
                >
                    {/* Header */}
                    <div className="flex items-center justify-between px-5 py-3.5 border-b" style={{ borderColor: `${card.color}20` }}>
                        <p className="text-sm font-bold" style={{ color: card.color }}>● {card.title}</p>
                        <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/5 text-text-muted hover:text-text-primary transition-colors">
                            <X className="w-4 h-4" />
                        </button>
                    </div>

                    {/* Body */}
                    <div className="px-5 py-5">{card.body}</div>

                    {/* Footer CTA */}
                    {card.btnLabel && card.href && (
                        <div className="border-t px-5 py-4 bg-white/[0.01]" style={{ borderColor: `${card.color}15` }}>
                            <button
                                onClick={() => {
                                    onClose();
                                    navigate(card.href);
                                }}
                                className="w-full py-2.5 rounded-xl text-sm font-semibold transition-all hover:brightness-125"
                                style={{
                                    backgroundColor: `${card.color}15`,
                                    color: card.color,
                                    border: `1px solid ${card.color}30`
                                }}
                            >
                                {card.btnLabel}
                            </button>
                        </div>
                    )}
                </div>
            </div>
        </>
    );
}
