import { motion } from 'framer-motion';

/**
 * SubScoreBar — Horizontal progress bar for sub-scores with label and explanation.
 */
export default function SubScoreBar({ label, score, weight, explanations = [] }) {
    const getColor = (s) => {
        if (s >= 80) return 'bg-score-excellent';
        if (s >= 65) return 'bg-score-good';
        if (s >= 50) return 'bg-score-average';
        if (s >= 35) return 'bg-score-poor';
        return 'bg-score-bad';
    };

    const getTextColor = (s) => {
        if (s >= 80) return 'text-score-excellent';
        if (s >= 65) return 'text-score-good';
        if (s >= 50) return 'text-score-average';
        if (s >= 35) return 'text-score-poor';
        return 'text-score-bad';
    };

    return (
        <div className="mb-4">
            <div className="flex justify-between items-center mb-1.5">
                <span className="text-sm font-medium text-text-primary">{label}</span>
                <div className="flex items-center gap-2">
                    <span className="text-xs text-text-muted">{weight}</span>
                    <span className={`text-sm font-bold ${getTextColor(score)}`}>{score}</span>
                </div>
            </div>
            <div className="w-full h-2 bg-bg-input rounded-full overflow-hidden">
                <motion.div
                    className={`h-full rounded-full ${getColor(score)}`}
                    initial={{ width: '0%' }}
                    animate={{ width: `${score}%` }}
                    transition={{ duration: 1, ease: 'easeOut', delay: 0.2 }}
                    style={{ boxShadow: '0 0 8px rgba(0,0,0,0.3)' }}
                />
            </div>
            {explanations.length > 0 && (
                <div className="mt-1.5 space-y-1">
                    {explanations.map((exp, i) => (
                        <p key={i} className="text-xs text-text-secondary leading-relaxed pl-2 border-l-2 border-border">
                            {exp}
                        </p>
                    ))}
                </div>
            )}
        </div>
    );
}
