/**
 * Technical Scorer Engine
 * Takes raw technical indicator data and produces a score (0-100) with sub-scores and plain English explanations.
 */

function scoreTrend(latestData) {
    let score = 0;
    const explanations = [];

    const close = latestData.close;
    const sma20 = latestData.sma_20;
    const ema20 = latestData.ema_20;
    const stDirection = latestData['st_direction_10_3.0'];

    // Price vs SMA20
    if (sma20 && close > sma20) {
        score += 30;
        explanations.push(`Price (₹${close}) is above the 20-day SMA (₹${sma20.toFixed(1)}) — short-term uptrend intact.`);
    } else if (sma20) {
        score += 10;
        explanations.push(`Price (₹${close}) is below the 20-day SMA (₹${sma20.toFixed(1)}) — trading below its short-term average.`);
    }

    // Price vs EMA20
    if (ema20 && close > ema20) {
        score += 20;
    } else if (ema20) {
        score += 5;
    }

    // SuperTrend direction
    if (stDirection === 1.0) {
        score += 50;
        explanations.push('SuperTrend is BULLISH (green) — trend-following signal says uptrend.');
    } else if (stDirection === -1.0) {
        score += 5;
        explanations.push('SuperTrend is BEARISH (red) — trend-following signal says downtrend.');
    }

    return { score: Math.min(100, score), explanations };
}

function scoreMomentum(latestData) {
    let score = 0;
    const explanations = [];

    const rsi = latestData.rsi_14;
    const macdHist = latestData['macd_histogram_12_26_9'];
    const macd = latestData['macd_12_26_9'];
    const signal = latestData['macd_signal_12_26_9'];

    // RSI
    if (rsi !== null && rsi !== undefined) {
        if (rsi >= 70) {
            score += 15;
            explanations.push(`RSI is ${rsi.toFixed(1)} — OVERBOUGHT. The stock has risen fast and might pull back. Not ideal for new entries.`);
        } else if (rsi >= 55) {
            score += 45;
            explanations.push(`RSI is ${rsi.toFixed(1)} — healthy bullish momentum without being overbought.`);
        } else if (rsi >= 40) {
            score += 30;
            explanations.push(`RSI is ${rsi.toFixed(1)} — neutral territory. No strong momentum in either direction.`);
        } else if (rsi >= 30) {
            score += 35;
            explanations.push(`RSI is ${rsi.toFixed(1)} — approaching oversold levels. Could attract buyers soon.`);
        } else {
            score += 40;
            explanations.push(`RSI is ${rsi.toFixed(1)} — OVERSOLD. The stock has been beaten down and might bounce. Watch for reversal confirmation.`);
        }
    }

    // MACD
    if (macd !== null && signal !== null) {
        if (macd > signal && macdHist > 0) {
            score += 50;
            explanations.push('MACD is above signal line with positive histogram — bullish momentum accelerating.');
        } else if (macd > signal) {
            score += 35;
            explanations.push('MACD is above signal line — momentum is turning bullish.');
        } else if (macdHist && macdHist > -1) {
            score += 20;
            explanations.push('MACD is slightly below signal — bearish momentum but weakening.');
        } else {
            score += 5;
            explanations.push('MACD is below signal line — bearish momentum active.');
        }
    }

    return { score: Math.min(100, score), explanations };
}

function scoreVolatility(latestData) {
    let score = 50; // Default neutral
    const explanations = [];

    const bbUpper = latestData['bb_upper_20_2.0'];
    const bbLower = latestData['bb_lower_20_2.0'];
    const close = latestData.close;

    if (bbUpper && bbLower) {
        const bbWidth = ((bbUpper - bbLower) / close) * 100;
        const position = ((close - bbLower) / (bbUpper - bbLower)) * 100;

        if (bbWidth < 5) {
            score = 70;
            explanations.push(`Bollinger Bands are squeezing (width: ${bbWidth.toFixed(1)}%) — a major breakout move is building. Be ready.`);
        } else if (position <= 20) {
            score = 60;
            explanations.push(`Price is near the lower Bollinger Band — potential bounce zone for mean reversion.`);
        } else if (position >= 80) {
            score = 30;
            explanations.push(`Price is near the upper Bollinger Band — extended. Could pull back to the mean.`);
        } else {
            score = 50;
            explanations.push(`Price is within normal Bollinger Band range — no extreme volatility signal.`);
        }
    }

    return { score: Math.min(100, score), explanations };
}

function scoreVolume(latestData, historicalData) {
    let score = 50;
    const explanations = [];

    if (historicalData && historicalData.length >= 20) {
        const recentVolumes = historicalData.slice(-20).map(d => d.volume);
        const avgVolume = recentVolumes.reduce((a, b) => a + b, 0) / recentVolumes.length;
        const currentVolume = latestData.volume;

        const volumeRatio = currentVolume / avgVolume;

        if (volumeRatio >= 2.0) {
            score = 85;
            explanations.push(`Volume is ${volumeRatio.toFixed(1)}x the 20-day average — massive interest. Any price move today is highly significant.`);
        } else if (volumeRatio >= 1.3) {
            score = 65;
            explanations.push(`Volume is ${volumeRatio.toFixed(1)}x average — above-normal interest confirms the current move.`);
        } else if (volumeRatio >= 0.7) {
            score = 45;
            explanations.push(`Volume is near average — normal market participation.`);
        } else {
            score = 25;
            explanations.push(`Volume is ${volumeRatio.toFixed(1)}x average — low interest. Current price action may not be sustained.`);
        }
    }

    return { score: Math.min(100, score), explanations };
}

function scorePatterns(patterns) {
    let score = 50;
    const explanations = [];

    if (patterns && patterns.length > 0) {
        const recentPatterns = patterns.slice(-5);
        const bullishCount = recentPatterns.filter(p =>
            p.patterns && (p.patterns.includes('Tweezer') || p.patterns.includes('Momentum'))
        ).length;
        const bearishCount = recentPatterns.filter(p =>
            p.patterns && p.patterns.includes('Engulfing')
        ).length;

        if (bullishCount > bearishCount) {
            score = 70;
            explanations.push(`Recent candlestick patterns lean bullish (${bullishCount} bullish vs ${bearishCount} bearish signals).`);
        } else if (bearishCount > bullishCount) {
            score = 30;
            explanations.push(`Recent candlestick patterns lean bearish (${bearishCount} bearish vs ${bullishCount} bullish signals).`);
        } else {
            explanations.push('Mixed candlestick patterns — no clear directional bias from recent candles.');
        }
    }

    return { score: Math.min(100, score), explanations };
}

/**
 * Main technical scoring function
 * @param {Array} indicatorData - Array of daily indicator data points
 * @param {Array} patternData - Array of candlestick pattern data
 * @returns {Object} { score, subScores, explanations, grade }
 */
export function calculateTechnicalScore(indicatorData, patternData) {
    if (!indicatorData || indicatorData.length === 0) {
        return { score: 0, subScores: {}, explanations: [], grade: 'N/A' };
    }

    const latest = indicatorData[indicatorData.length - 1];

    const trend = scoreTrend(latest);
    const momentum = scoreMomentum(latest);
    const volatility = scoreVolatility(latest);
    const volume = scoreVolume(latest, indicatorData);
    const patterns = scorePatterns(patternData);

    const totalScore = Math.round(
        trend.score * 0.30 +
        momentum.score * 0.25 +
        volatility.score * 0.20 +
        volume.score * 0.15 +
        patterns.score * 0.10
    );

    const grade = totalScore >= 75 ? 'Strong Bullish' :
        totalScore >= 60 ? 'Bullish' :
            totalScore >= 45 ? 'Neutral' :
                totalScore >= 30 ? 'Bearish' : 'Strong Bearish';

    return {
        score: totalScore,
        grade,
        subScores: {
            trend: { score: trend.score, weight: '30%', explanations: trend.explanations },
            momentum: { score: momentum.score, weight: '25%', explanations: momentum.explanations },
            volatility: { score: volatility.score, weight: '20%', explanations: volatility.explanations },
            volume: { score: volume.score, weight: '15%', explanations: volume.explanations },
            patterns: { score: patterns.score, weight: '10%', explanations: patterns.explanations },
        },
        explanations: [
            ...trend.explanations,
            ...momentum.explanations,
            ...volatility.explanations,
            ...volume.explanations,
            ...patterns.explanations,
        ],
    };
}
