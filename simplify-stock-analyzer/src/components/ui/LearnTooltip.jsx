import { useState } from 'react';
import termsDictionary from '../../engine/termsDictionary';

/**
 * LearnTooltip — The Learning Layer
 * Wraps a financial term with a dotted underline. Hovering shows plain English definition.
 */
export default function LearnTooltip({ termKey, children }) {
    const [visible, setVisible] = useState(false);
    const term = termsDictionary[termKey];

    if (!term) return <span>{children}</span>;

    return (
        <span
            className="relative inline-block"
            onMouseEnter={() => setVisible(true)}
            onMouseLeave={() => setVisible(false)}
        >
            <span className="learn-term text-text-primary">
                {children || term.term}
            </span>
            {visible && (
                <div className="absolute z-50 bottom-full left-1/2 -translate-x-1/2 mb-2 w-80 p-4 rounded-xl bg-bg-card border border-border shadow-2xl animate-fade-in-up"
                    style={{ animation: 'fadeInUp 0.2s ease-out forwards' }}>
                    <div className="flex items-center gap-2 mb-2">
                        <span className="text-xs px-2 py-0.5 rounded-full bg-accent-purple/20 text-accent-purple font-medium">
                            {term.category}
                        </span>
                        <span className="text-sm font-semibold text-text-highlight">{term.term}</span>
                    </div>
                    <p className="text-xs text-text-secondary mb-2">{term.definition}</p>
                    <div className="border-t border-border pt-2">
                        <p className="text-xs text-accent-green">
                            💡 <span className="font-medium">Why it matters:</span> {term.whyItMatters}
                        </p>
                    </div>
                    <div className="absolute left-1/2 -translate-x-1/2 top-full w-0 h-0 border-l-8 border-r-8 border-t-8 border-l-transparent border-r-transparent border-t-bg-card"></div>
                </div>
            )}
        </span>
    );
}
