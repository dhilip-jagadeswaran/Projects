import LearnTooltip from './LearnTooltip';

/**
 * Attractiveness rating per metric key.
 * Returns { label, border, bg, text, dot }
 */

const RATINGS = {
    STRONGLY_ATTRACTIVE: {
        label: '⚡ Strongly Attractive',
        border: 'border-accent-green/60',
        bg: 'bg-accent-green/5',
        text: 'text-accent-green',
        dot: 'bg-accent-green',
    },
    ATTRACTIVE: {
        label: '✅ Attractive',
        border: 'border-accent-cyan/50',
        bg: 'bg-accent-cyan/5',
        text: 'text-accent-cyan',
        dot: 'bg-accent-cyan',
    },
    AVERAGE: {
        label: '➖ Average',
        border: 'border-accent-yellow/40',
        bg: 'bg-accent-yellow/5',
        text: 'text-accent-yellow',
        dot: 'bg-accent-yellow',
    },
    OVERRATED: {
        label: '⚠️ Overrated',
        border: 'border-accent-orange/50',
        bg: 'bg-accent-orange/5',
        text: 'text-accent-orange',
        dot: 'bg-accent-orange',
    },
    HIGH_RISK: {
        label: '🔴 High Risk',
        border: 'border-accent-red/50',
        bg: 'bg-accent-red/5',
        text: 'text-accent-red',
        dot: 'bg-accent-red',
    },
    NONE: {
        label: null,
        border: 'border-border',
        bg: '',
        text: 'text-text-muted',
        dot: 'bg-text-muted',
    },
};

function getRating(termKey, raw) {
    const v = parseFloat(raw);
    if (isNaN(v)) return RATINGS.NONE;

    switch (termKey) {
        case 'pe_ratio':
            if (v <= 0) return RATINGS.NONE;
            if (v < 12) return RATINGS.STRONGLY_ATTRACTIVE;
            if (v < 20) return RATINGS.ATTRACTIVE;
            if (v < 30) return RATINGS.AVERAGE;
            if (v < 45) return RATINGS.OVERRATED;
            return RATINGS.HIGH_RISK;

        case 'pb_ratio':
            if (v < 1) return RATINGS.STRONGLY_ATTRACTIVE;
            if (v < 2) return RATINGS.ATTRACTIVE;
            if (v < 3.5) return RATINGS.AVERAGE;
            if (v < 6) return RATINGS.OVERRATED;
            return RATINGS.HIGH_RISK;

        case 'roe':
            if (v >= 25) return RATINGS.STRONGLY_ATTRACTIVE;
            if (v >= 15) return RATINGS.ATTRACTIVE;
            if (v >= 10) return RATINGS.AVERAGE;
            if (v >= 0) return RATINGS.OVERRATED;
            return RATINGS.HIGH_RISK;

        case 'debt_to_equity':
            if (v < 0.2) return RATINGS.STRONGLY_ATTRACTIVE;
            if (v < 0.5) return RATINGS.ATTRACTIVE;
            if (v < 1) return RATINGS.AVERAGE;
            if (v < 2) return RATINGS.OVERRATED;
            return RATINGS.HIGH_RISK;

        case 'eps':
            if (v > 100) return RATINGS.STRONGLY_ATTRACTIVE;
            if (v > 30) return RATINGS.ATTRACTIVE;
            if (v > 0) return RATINGS.AVERAGE;
            return RATINGS.HIGH_RISK;

        case 'ev_ebitda':
            if (v <= 0) return RATINGS.NONE;
            if (v < 8) return RATINGS.STRONGLY_ATTRACTIVE;
            if (v < 12) return RATINGS.ATTRACTIVE;
            if (v < 18) return RATINGS.AVERAGE;
            if (v < 25) return RATINGS.OVERRATED;
            return RATINGS.HIGH_RISK;

        case 'net_profit_margin':
            if (v >= 20) return RATINGS.STRONGLY_ATTRACTIVE;
            if (v >= 12) return RATINGS.ATTRACTIVE;
            if (v >= 6) return RATINGS.AVERAGE;
            if (v >= 0) return RATINGS.OVERRATED;
            return RATINGS.HIGH_RISK;

        case 'operating_margin':
            if (v >= 30) return RATINGS.STRONGLY_ATTRACTIVE;
            if (v >= 18) return RATINGS.ATTRACTIVE;
            if (v >= 10) return RATINGS.AVERAGE;
            if (v >= 0) return RATINGS.OVERRATED;
            return RATINGS.HIGH_RISK;

        case 'current_ratio':
            if (v >= 2) return RATINGS.STRONGLY_ATTRACTIVE;
            if (v >= 1.5) return RATINGS.ATTRACTIVE;
            if (v >= 1) return RATINGS.AVERAGE;
            return RATINGS.HIGH_RISK;

        case 'roic':
            if (v >= 20) return RATINGS.STRONGLY_ATTRACTIVE;
            if (v >= 12) return RATINGS.ATTRACTIVE;
            if (v >= 7) return RATINGS.AVERAGE;
            if (v >= 0) return RATINGS.OVERRATED;
            return RATINGS.HIGH_RISK;

        case 'dividend_yield':
            if (v >= 4) return RATINGS.STRONGLY_ATTRACTIVE;
            if (v >= 2) return RATINGS.ATTRACTIVE;
            if (v >= 1) return RATINGS.AVERAGE;
            return RATINGS.OVERRATED; // near zero yield

        case 'peg_ratio':
            if (v <= 0) return RATINGS.NONE;
            if (v < 0.8) return RATINGS.STRONGLY_ATTRACTIVE;
            if (v < 1.2) return RATINGS.ATTRACTIVE;
            if (v < 2) return RATINGS.AVERAGE;
            return RATINGS.OVERRATED;

        case 'price_to_sales':
            if (v < 1) return RATINGS.STRONGLY_ATTRACTIVE;
            if (v < 2.5) return RATINGS.ATTRACTIVE;
            if (v < 5) return RATINGS.AVERAGE;
            if (v < 8) return RATINGS.OVERRATED;
            return RATINGS.HIGH_RISK;

        case 'rsi':
            if (v < 30) return RATINGS.STRONGLY_ATTRACTIVE; // oversold = buy opportunity
            if (v < 45) return RATINGS.ATTRACTIVE;
            if (v < 60) return RATINGS.AVERAGE;
            if (v < 70) return RATINGS.OVERRATED;
            return RATINGS.HIGH_RISK; // overbought

        case 'adx':
            if (v > 35) return RATINGS.STRONGLY_ATTRACTIVE; // strong trend
            if (v > 25) return RATINGS.ATTRACTIVE;
            if (v > 15) return RATINGS.AVERAGE;
            return RATINGS.OVERRATED; // no trend

        default:
            return RATINGS.NONE;
    }
}

export default function MetricCard({ termKey, label, value, suffix = '', prefix = '' }) {
    const displayValue = value == null || value === '' ? '—' : value;
    const rating = getRating(termKey, value);

    return (
        <LearnTooltip termKey={termKey}>
            <div className={`glass-card p-4 border ${rating.border} ${rating.bg} transition-all duration-200 hover:scale-[1.02] cursor-help group`}>
                {/* Label row */}
                <div className="flex items-center justify-between mb-2">
                    <p className="text-xs font-medium text-text-muted uppercase tracking-wider leading-none">{label}</p>
                    {/* Dot indicator */}
                    <div className={`w-2 h-2 rounded-full ${rating.dot} opacity-80`} />
                </div>

                {/* Value */}
                <p className="text-xl font-bold text-text-highlight mt-1">
                    {displayValue !== '—' ? `${prefix}${typeof displayValue === 'number' ? displayValue.toLocaleString('en-IN') : displayValue}${suffix}` : '—'}
                </p>

                {/* Attractiveness label */}
                {rating.label && (
                    <p className={`text-xs font-semibold mt-2 ${rating.text}`}>{rating.label}</p>
                )}
            </div>
        </LearnTooltip>
    );
}
