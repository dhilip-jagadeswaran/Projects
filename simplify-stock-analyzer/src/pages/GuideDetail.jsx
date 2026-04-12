import { useParams, useNavigate, Link } from 'react-router-dom';
import { ArrowLeft, BookOpen, Layers, Edit3, Target, Activity, TrendingUp, BarChart2 } from 'lucide-react';

const GUIDES = {
    'support-resistance': {
        title: 'How to Draw: Support & Resistance',
        color: '#0ea5e9',
        icon: <Layers className="w-6 h-6" color="#0ea5e9" />,
        content: () => (
            <div className="space-y-8">
                <section>
                    <h2 className="text-xl font-bold mb-4 flex items-center gap-2">Step 1: Identify Price Peaks and Valleys</h2>
                    <p className="text-text-secondary leading-relaxed mb-4">
                        Look at your chart and zoom out slightly to see the bigger picture. Find the highest points where the price stopped going up and reversed downward (peaks). Then, find the lowest points where the price stopped falling and bounced back up (valleys).
                    </p>
                    <div className="bg-bg-card p-4 rounded-xl border border-border text-sm text-text-muted">
                        💡 <strong>Pro Tip:</strong> Look for areas where the price has reversed at least twice. A single touch point is just a high or low; two or more touches make it a valid Support or Resistance Level.
                    </div>
                </section>

                <section>
                    <h2 className="text-xl font-bold mb-4 flex items-center gap-2">Step 2: Draw the Horizontal Lines</h2>
                    <p className="text-text-secondary leading-relaxed mb-4">
                        Select the Horizontal Line tool in your charting platform.
                    </p>
                    <ul className="list-disc pl-5 text-text-secondary space-y-2 mb-4">
                        <li><strong>For Resistance (Ceiling):</strong> Click and place the line connecting the prominent peaks. This line represents a price zone where sellers historically overpower buyers.</li>
                        <li><strong>For Support (Floor):</strong> Click and place the line connecting the prominent valleys. This line represents a price zone where buyers historically step in to prevent further drops.</li>
                    </ul>
                </section>

                <section>
                    <h2 className="text-xl font-bold mb-4 flex items-center gap-2">Step 3: Adjust for "Zones"</h2>
                    <p className="text-text-secondary leading-relaxed mb-4">
                        Support and Resistance are rarely exact single dollar amounts. The price might pierce the line slightly before reversing. It is often better to draw a thin rectangle rather than a single line to represent a <strong>Supply or Demand Zone</strong>.
                    </p>
                </section>
                
                <div className="bg-[#0ea5e9]/10 p-5 rounded-xl border border-[#0ea5e9]/20">
                    <p className="text-sm text-text-secondary leading-relaxed">
                        🎉 <strong>Our App automates this!</strong> We run an algorithm that scans the entire chart for you, groups prices that reverse within 1.5% of each other, and automatically plots these exact horizontal lines.
                    </p>
                </div>
            </div>
        )
    },
    'fibonacci': {
        title: 'How to Draw: Fibonacci Retracement',
        color: '#a78bfa',
        icon: <Target className="w-6 h-6" color="#a78bfa" />,
        content: () => (
            <div className="space-y-8">
                <section>
                    <h2 className="text-xl font-bold mb-4 flex items-center gap-2">Step 1: Find a Major Price Move</h2>
                    <p className="text-text-secondary leading-relaxed mb-4">
                        Fibonacci Retracements measure how much a market pulls back after a significant move. First, locate a clear, continuous trend (either a strong move up or a strong plunge down) on the chart.
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-bold mb-4 flex items-center gap-2">Step 2: Connect the Swing Low to Swing High</h2>
                    <p className="text-text-secondary leading-relaxed mb-4">
                        Select the Fibonacci Retracement tool from your charting software.
                    </p>
                    <ul className="list-disc pl-5 text-text-secondary space-y-2 mb-4">
                        <li><strong>In an Uptrend:</strong> Click on the absolute lowest point where the move started (Swing Low), and drag your cursor to the absolute highest point where the move peaked (Swing High).</li>
                        <li><strong>In a Downtrend:</strong> Click on the absolute highest point where the drop started (Swing High), and drag down to the lowest point of the crash (Swing Low).</li>
                    </ul>
                </section>

                <section>
                    <h2 className="text-xl font-bold mb-4 flex items-center gap-2">Step 3: Read the Levels</h2>
                    <p className="text-text-secondary leading-relaxed mb-4">
                        The tool will automatically divide the vertical distance between those two points into horizontal lines based on Fibonacci ratios. The most important percentages that will appear on your chart are:
                    </p>
                    <div className="bg-bg-card p-4 rounded-xl border border-border grid grid-cols-1 sm:grid-cols-3 gap-4 text-center">
                        <div className="p-3 bg-black/20 rounded-lg">
                            <div className="text-[#a78bfa] font-bold text-xl mb-1">38.2%</div>
                            <div className="text-xs text-text-muted">First major support pause</div>
                        </div>
                        <div className="p-3 bg-black/20 rounded-lg border border-[#f59e0b]/30">
                            <div className="text-[#f59e0b] font-bold text-xl mb-1">50.0%</div>
                            <div className="text-xs text-text-muted">The halfway psychological level</div>
                        </div>
                        <div className="p-3 bg-black/20 rounded-lg border border-[#22c55e]/30">
                            <div className="text-[#22c55e] font-bold text-xl mb-1">61.8%</div>
                            <div className="text-xs text-text-muted">The "Golden Ratio" last defense</div>
                        </div>
                    </div>
                </section>

                <div className="bg-[#a78bfa]/10 p-5 rounded-xl border border-[#a78bfa]/20">
                    <p className="text-sm text-text-secondary leading-relaxed">
                        🎉 <strong>Our App automates this!</strong> We instantly find the highest high and lowest low of the currently visible timeline and plot the mathematical Fibonacci zones across the screen for you.
                    </p>
                </div>
            </div>
        )
    },
    'moving-averages': {
        title: 'How to Calculate: Moving Averages',
        color: '#818cf8',
        icon: <TrendingUp className="w-6 h-6" color="#818cf8" />,
        content: () => (
            <div className="space-y-8">
                <section>
                    <h2 className="text-xl font-bold mb-4 flex items-center gap-2">Step 1: Pick a Number of Days</h2>
                    <p className="text-text-secondary leading-relaxed mb-4">
                        Decide how many days you want to average. Common periods are 20 days (short-term trend), 50 days (medium-term trend), and 200 days (long-term macro trend). Let's use 20 for this example.
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-bold mb-4 flex items-center gap-2">Step 2: Average the Closing Prices</h2>
                    <p className="text-text-secondary leading-relaxed mb-4">
                        To manually find the Simple Moving Average (SMA) for today, you would:
                    </p>
                    <ol className="list-decimal pl-5 text-text-secondary space-y-2 mb-4">
                        <li>Look at the closing price of the stock for each of the last 20 days.</li>
                        <li>Add all 20 prices together.</li>
                        <li>Divide the total by 20.</li>
                        <li>Plot a single dot on today's date at that exact average price.</li>
                    </ol>
                </section>

                <section>
                    <h2 className="text-xl font-bold mb-4 flex items-center gap-2">Step 3: Connect the Dots</h2>
                    <p className="text-text-secondary leading-relaxed mb-4">
                        Tomorrow, you calculate it again (dropping the oldest day and adding tomorrow's new closing price). Plot the new dot. When you connect all these dots day after day, it forms a smooth, flowing line across your chart that ignores daily spikes.
                    </p>
                    <div className="bg-bg-card p-4 rounded-xl border border-border text-sm text-text-muted">
                        💡 <strong>Exponential vs Simple:</strong> An Exponential Moving Average (EMA) follows the exact same concept, but the math formula gives heavier weight to the most recent 3-4 days, making it hug the current price much tighter.
                    </div>
                </section>

                <div className="bg-[#818cf8]/10 p-5 rounded-xl border border-[#818cf8]/20">
                    <p className="text-sm text-text-secondary leading-relaxed">
                        🎉 <strong>Our App automates this!</strong> We run these calculations for every single candle instantly to plot both the SMA and EMA ribbons on your chart without doing manual math.
                    </p>
                </div>
            </div>
        )
    },
    'bollinger-bands': {
        title: 'How to Construct: Bollinger Bands',
        color: '#f59e0b',
        icon: <Activity className="w-6 h-6" color="#f59e0b" />,
        content: () => (
            <div className="space-y-8">
                <section>
                    <h2 className="text-xl font-bold mb-4 flex items-center gap-2">Step 1: Start with the Middle Band</h2>
                    <p className="text-text-secondary leading-relaxed mb-4">
                        Manually calculating Bollinger Bands requires a bit of statistics. First, you calculate and draw a 20-day Simple Moving Average (SMA) line on the chart. This acts as the "Middle Band".
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-bold mb-4 flex items-center gap-2">Step 2: Calculate Standard Deviation</h2>
                    <p className="text-text-secondary leading-relaxed mb-4">
                        You then look at how far the price has deviated from that 20-day average over the last 20 days. Using the mathematical formula for "Standard Deviation," you calculate the exact volatility of the stock.
                    </p>
                    <ul className="list-disc pl-5 text-text-secondary space-y-2 mb-4">
                        <li>If the stock is moving mildly, the standard deviation is a small number.</li>
                        <li>If the stock is experiencing wild 10% daily swings, the standard deviation number is huge.</li>
                    </ul>
                </section>

                <section>
                    <h2 className="text-xl font-bold mb-4 flex items-center gap-2">Step 3: Plot the Upper and Lower Bands</h2>
                    <p className="text-text-secondary leading-relaxed mb-4">
                        Take the 20-day SMA, and <strong>add</strong> the Standard Deviation multiplier (usually multiplied by 2). This gives you the Upper Band. Subtract the same multiplier from the SMA, and you get the Lower Band. 
                    </p>
                    <div className="bg-bg-card p-4 rounded-xl border border-border text-sm text-text-muted">
                        💡 Because the bands are based on Standard Deviation, they <em>automatically widen</em> during volatile market crashes or rallies, and <em>squeeze together</em> during boring, quiet sideways trading.
                    </div>
                </section>

                <div className="bg-[#f59e0b]/10 p-5 rounded-xl border border-[#f59e0b]/20">
                    <p className="text-sm text-text-secondary leading-relaxed">
                        🎉 <strong>Our App automates this!</strong> We handle the complex standard deviation mathematics on the fly and paint the dynamic Upper and Lower bands around the price action continuously.
                    </p>
                </div>
            </div>
        )
    },
    'supertrend': {
        title: 'How to Understand: SuperTrend',
        color: '#22c55e',
        icon: <BarChart2 className="w-6 h-6" color="#22c55e" />,
        content: () => (
            <div className="space-y-8">
                <section>
                    <h2 className="text-xl font-bold mb-4 flex items-center gap-2">Step 1: Determine the Average True Range (ATR)</h2>
                    <p className="text-text-secondary leading-relaxed mb-4">
                        Traders do not draw the SuperTrend manually because the math is too tedious, but the concept is brilliant. First, you calculate the "Average True Range." This measures the exact average dollar amount the stock moves from high to low each day over the last 10 days. 
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-bold mb-4 flex items-center gap-2">Step 2: Create a Trailing Stop Band</h2>
                    <p className="text-text-secondary leading-relaxed mb-4">
                        You take the median price of the stock today, and you multiply the ATR by a factor (usually 3).
                    </p>
                    <ul className="list-disc pl-5 text-text-secondary space-y-2 mb-4">
                        <li><strong>In an Uptrend:</strong> You subtract the `(ATR * 3)` from the price, and draw a green line below the candles. If the stock falls all the way down and touches that line, the trend is deemed broken.</li>
                        <li><strong>In a Downtrend:</strong> You add the `(ATR * 3)` over the price, and draw a red line above the candles as a ceiling.</li>
                    </ul>
                </section>

                <section>
                    <h2 className="text-xl font-bold mb-4 flex items-center gap-2">Step 3: Flip the Trend</h2>
                    <p className="text-text-secondary leading-relaxed mb-4">
                        As the stock climbs higher, the Green SuperTrend line ratchets upward, never moving downward. The instant a red candle closes <em>below</em> the green line, the system mathematically declares the trend is over. It immediately flips the line to Red, pushing it above the price to act as the new ceiling.
                    </p>
                </section>

                <div className="bg-[#22c55e]/10 p-5 rounded-xl border border-[#22c55e]/20">
                    <p className="text-sm text-text-secondary leading-relaxed">
                        🎉 <strong>Our App automates this!</strong> We process the ATR and median prices to instantly draw the green Support stop-loss lines, and the red Resistance lines, showing you exactly when the trend flips.
                    </p>
                </div>
            </div>
        )
    }
};

export default function GuideDetail() {
    const { topic } = useParams();
    const navigate = useNavigate();
    
    const guide = GUIDES[topic];
    
    if (!guide) {
        return (
            <div className="min-h-screen bg-bg-primary text-text-primary p-12 text-center">
                <h1 className="text-2xl font-bold mb-4">Guide not found</h1>
                <button onClick={() => navigate(-1)} className="text-accent-blue hover:underline">Go back</button>
            </div>
        );
    }

    const GuideContent = guide.content;

    return (
        <div className="min-h-screen bg-bg-primary text-text-primary pb-20">
            {/* Header */}
            <header className="sticky top-0 z-40 bg-bg-primary/80 backdrop-blur-xl border-b border-border">
                <div className="max-w-4xl mx-auto px-6 py-5 flex items-center justify-between">
                    <div className="flex items-center gap-4">
                        <button onClick={() => navigate(-1)} className="p-2 hover:bg-bg-card rounded-lg transition-colors group">
                            <ArrowLeft className="w-5 h-5 text-text-secondary group-hover:text-text-highlight" />
                        </button>
                        <div className="flex items-center gap-3">
                            {guide.icon}
                            <div>
                                <h1 className="text-xl font-bold font-display" style={{ color: guide.color }}>
                                    {guide.title}
                                </h1>
                                <p className="text-sm text-text-muted mt-0.5">Manual Drawing & Concept Guide</p>
                            </div>
                        </div>
                    </div>
                </div>
            </header>

            <main className="max-w-4xl mx-auto px-6 py-10">
                <GuideContent />
                
                {/* Related Guides / Footer Navigation */}
                <div className="mt-16 pt-8 border-t border-border flex flex-col gap-4">
                    <h3 className="text-base font-bold text-text-highlight flex items-center gap-2 mb-2">
                        <BookOpen className="w-4 h-4 text-text-muted" /> Explore Other Technical Tutorials
                    </h3>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                        {Object.entries(GUIDES)
                            .filter(([id]) => id !== topic)
                            .map(([id, g]) => (
                                <Link key={id} to={`/guide/${id}`} 
                                    className="bg-bg-card hover:bg-bg-card-hover border border-border p-4 rounded-xl flex flex-col items-center text-center transition-all group">
                                    <div className="p-3 rounded-full bg-black/20 mb-3 group-hover:scale-110 transition-transform">
                                        {g.icon}
                                    </div>
                                    <span className="text-sm font-semibold text-text-secondary group-hover:text-text-primary">
                                        {g.title.split(':')[1].trim()}
                                    </span>
                                </Link>
                        ))}
                    </div>
                </div>
            </main>
        </div>
    );
}
