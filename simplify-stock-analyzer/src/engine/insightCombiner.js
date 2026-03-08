/**
 * Insight Combiner Engine
 * Combines fundamental + technical scores into a unified narrative.
 */

export function combineInsights(fundamentalResult, technicalResult, stockName) {
    const fScore = fundamentalResult?.score || 0;
    const tScore = technicalResult?.score || 0;
    const fGrade = fundamentalResult?.grade || 'N/A';
    const tGrade = technicalResult?.grade || 'N/A';

    let narrative = '';
    let sentiment = '';
    let icon = '';

    // Quadrant 1: Strong Fundamentals + Bullish Technicals
    if (fScore >= 60 && tScore >= 55) {
        sentiment = 'positive';
        icon = '🟢';
        narrative = `${stockName} shows a strong combination of financial health (Score: ${fScore}/100 — ${fGrade}) and positive price momentum (Score: ${tScore}/100 — ${tGrade}). The business fundamentals support the current upward price trend. This alignment of quality and momentum is what many successful investors look for.`;
    }
    // Quadrant 2: Strong Fundamentals + Bearish Technicals
    else if (fScore >= 60 && tScore < 45) {
        sentiment = 'cautious-positive';
        icon = '🟡';
        narrative = `${stockName} is a financially strong company (Score: ${fScore}/100 — ${fGrade}), but its stock price is currently under pressure (Score: ${tScore}/100 — ${tGrade}). This could be a potential opportunity as quality companies at lower prices have historically rewarded patient investors. However, it could also be a "value trap" if business conditions are deteriorating. Watch for trend reversal signals.`;
    }
    // Quadrant 3: Weak Fundamentals + Bullish Technicals
    else if (fScore < 45 && tScore >= 55) {
        sentiment = 'cautious-negative';
        icon = '🟠';
        narrative = `Caution: ${stockName} has strong upward price momentum (Score: ${tScore}/100 — ${tGrade}), but the underlying financial health is concerning (Score: ${fScore}/100 — ${fGrade}). The stock may be riding market hype or speculative interest rather than business fundamentals. Momentum traders may see opportunity, but long-term investors should be careful — stocks with weak fundamentals and high momentum often give back gains rapidly.`;
    }
    // Quadrant 4: Weak Fundamentals + Bearish Technicals
    else if (fScore < 45 && tScore < 45) {
        sentiment = 'negative';
        icon = '🔴';
        narrative = `${stockName} shows weakness on both fronts — financial health (Score: ${fScore}/100 — ${fGrade}) and price momentum (Score: ${tScore}/100 — ${tGrade}) are both concerning. The business fundamentals don't support the current price, and technicals show no signs of recovery yet. This is typically a high-risk situation.`;
    }
    // Middle ground
    else {
        sentiment = 'neutral';
        icon = '⚪';
        narrative = `${stockName} presents a mixed picture. Financial health scores ${fScore}/100 (${fGrade}) and technical momentum scores ${tScore}/100 (${tGrade}). Neither strongly positive nor negative — the stock is in a transitional phase. Watch for a directional breakout in either the fundamentals or the price trend to form a clearer view.`;
    }

    return {
        narrative,
        sentiment,
        icon,
        fundamentalScore: fScore,
        technicalScore: tScore,
        combinedScore: Math.round(fScore * 0.55 + tScore * 0.45),
    };
}
