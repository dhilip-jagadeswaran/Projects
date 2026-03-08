/**
 * Fundamental Scorer Engine
 * Takes raw fundamental data and produces a score (0-100) with sub-scores and plain English explanations.
 */

function scoreProfitability(stats) {
    let score = 0;
    const explanations = [];
    const roe = parseFloat(stats.roe) || 0;
    const netMargin = parseFloat(stats.netProfitMargin) || 0;
    const opMargin = parseFloat(stats.operatingProfitMargin) || 0;

    // ROE scoring
    if (roe >= 20) { score += 40; explanations.push(`Excellent ROE of ${roe}% — management is generating superior returns on equity.`); }
    else if (roe >= 15) { score += 30; explanations.push(`Good ROE of ${roe}% — above the 15% quality threshold.`); }
    else if (roe >= 10) { score += 20; explanations.push(`Average ROE of ${roe}% — decent but not exceptional.`); }
    else if (roe >= 5) { score += 10; explanations.push(`Below-average ROE of ${roe}% — management efficiency is lackluster.`); }
    else { score += 0; explanations.push(`Poor ROE of ${roe}% — the company struggles to generate returns on shareholder money.`); }

    // Net Margin scoring
    if (netMargin >= 20) { score += 35; explanations.push(`Excellent net margin of ${netMargin}% — strong pricing power.`); }
    else if (netMargin >= 12) { score += 25; explanations.push(`Good net margin of ${netMargin}% — healthy profitability.`); }
    else if (netMargin >= 5) { score += 15; explanations.push(`Average net margin of ${netMargin}% — moderate profitability.`); }
    else { score += 5; explanations.push(`Low net margin of ${netMargin}% — thin profits, vulnerable to cost increases.`); }

    // Operating Margin
    if (opMargin >= 25) { score += 25; }
    else if (opMargin >= 15) { score += 18; }
    else if (opMargin >= 8) { score += 10; }
    else { score += 3; }

    return { score: Math.min(100, score), explanations };
}

function scoreValuation(stats) {
    let score = 0;
    const explanations = [];
    const pe = stats.peRatio || 0;
    const industryPe = stats.industryPe || pe;
    const pb = stats.pbRatio || 0;
    const peg = stats.pegRatio || 0;

    // P/E vs Industry
    if (pe > 0 && industryPe > 0) {
        const peRatio = pe / industryPe;
        if (peRatio <= 0.7) { score += 40; explanations.push(`P/E of ${pe} is significantly below industry average (${industryPe}) — potentially undervalued.`); }
        else if (peRatio <= 1.0) { score += 30; explanations.push(`P/E of ${pe} is at or below industry average (${industryPe}) — fairly valued.`); }
        else if (peRatio <= 1.5) { score += 15; explanations.push(`P/E of ${pe} is above industry average (${industryPe}) — investors are paying a premium.`); }
        else { score += 5; explanations.push(`P/E of ${pe} is significantly above industry average (${industryPe}) — expensive. High growth expectations priced in.`); }
    }

    // P/B
    if (pb > 0 && pb <= 1) { score += 30; explanations.push(`P/B of ${pb} — trading below book value, potential bargain.`); }
    else if (pb <= 2) { score += 22; }
    else if (pb <= 4) { score += 12; }
    else { score += 5; }

    // PEG
    if (peg > 0 && peg <= 1) { score += 30; explanations.push(`PEG ratio of ${peg.toFixed(2)} — undervalued relative to growth.`); }
    else if (peg > 0 && peg <= 2) { score += 18; }
    else if (peg > 2) { score += 5; explanations.push(`PEG ratio of ${peg.toFixed(2)} — expensive even for the growth rate.`); }

    return { score: Math.min(100, score), explanations };
}

function scoreSafety(stats) {
    let score = 0;
    const explanations = [];
    const de = stats.debtToEquity || 0;
    const cr = stats.currentRatio || 0;

    // Debt-to-Equity
    if (de <= 0.1) { score += 45; explanations.push(`Virtually debt-free (D/E: ${de}) — fortress balance sheet that can weather any storm.`); }
    else if (de <= 0.5) { score += 35; explanations.push(`Low debt (D/E: ${de}) — comfortable and manageable.`); }
    else if (de <= 1.0) { score += 22; explanations.push(`Moderate debt (D/E: ${de}) — manageable but worth monitoring.`); }
    else if (de <= 2.0) { score += 10; explanations.push(`High debt (D/E: ${de}) — risky during economic downturns.`); }
    else { score += 3; explanations.push(`Very high debt (D/E: ${de}) — dangerously leveraged. Rising interest rates could crush profits.`); }

    // Current Ratio
    if (cr >= 2.0) { score += 35; explanations.push(`Strong liquidity (Current Ratio: ${cr}) — can easily cover short-term obligations.`); }
    else if (cr >= 1.5) { score += 28; }
    else if (cr >= 1.0) { score += 18; explanations.push(`Adequate liquidity (Current Ratio: ${cr}) — just enough to cover immediate bills.`); }
    else { score += 5; explanations.push(`Low liquidity (Current Ratio: ${cr}) — potential cash crunch risk.`); }

    // Dividend as safety bonus
    const divYield = parseFloat(stats.dividendYieldInPercent) || 0;
    if (divYield >= 3) { score += 20; }
    else if (divYield >= 1) { score += 10; }

    return { score: Math.min(100, score), explanations };
}

function scoreGrowth(stats) {
    let score = 50; // Base score, as growth data from stats is limited
    const explanations = [];
    const eps = stats.epsTtm || 0;

    if (eps > 50) { score = 65; explanations.push(`Strong earnings power with EPS of ₹${eps.toFixed(2)}.`); }
    else if (eps > 20) { score = 55; explanations.push(`Decent earnings with EPS of ₹${eps.toFixed(2)}.`); }
    else if (eps > 0) { score = 40; explanations.push(`Modest earnings with EPS of ₹${eps.toFixed(2)}.`); }
    else { score = 15; explanations.push(`Company is not profitable (EPS: ₹${eps.toFixed(2)}).`); }

    return { score: Math.min(100, score), explanations };
}

function scoreCashFlow(stats) {
    // With stats_only view, cash flow details are limited
    // We use proxies: ROIC and margins
    let score = 50;
    const explanations = [];
    const roic = stats.roic || 0;

    if (roic >= 15) { score = 80; explanations.push(`Excellent ROIC of ${roic}% — the company generates strong returns on every rupee invested.`); }
    else if (roic >= 10) { score = 60; explanations.push(`Good ROIC of ${roic}% — decent capital allocation.`); }
    else if (roic >= 5) { score = 40; explanations.push(`Average ROIC of ${roic}% — returns just above cost of capital.`); }
    else { score = 20; explanations.push(`Low ROIC of ${roic}% — the company may be destroying shareholder value.`); }

    return { score: Math.min(100, score), explanations };
}

/**
 * Main scoring function
 * @param {Object} rawStats - Raw fundamental stats from Groww MCP
 * @returns {Object} { score, subScores, explanations, grade }
 */
export function calculateFundamentalScore(rawStats) {
    if (!rawStats) return { score: 0, subScores: {}, explanations: [], grade: 'N/A' };

    const profitability = scoreProfitability(rawStats);
    const valuation = scoreValuation(rawStats);
    const safety = scoreSafety(rawStats);
    const growth = scoreGrowth(rawStats);
    const cashFlow = scoreCashFlow(rawStats);

    // Weighted score
    const totalScore = Math.round(
        profitability.score * 0.25 +
        valuation.score * 0.20 +
        safety.score * 0.20 +
        growth.score * 0.20 +
        cashFlow.score * 0.15
    );

    const grade = totalScore >= 80 ? 'Excellent' :
        totalScore >= 65 ? 'Good' :
            totalScore >= 50 ? 'Average' :
                totalScore >= 35 ? 'Below Average' : 'Poor';

    return {
        score: totalScore,
        grade,
        subScores: {
            profitability: { score: profitability.score, weight: '25%', explanations: profitability.explanations },
            valuation: { score: valuation.score, weight: '20%', explanations: valuation.explanations },
            safety: { score: safety.score, weight: '20%', explanations: safety.explanations },
            growth: { score: growth.score, weight: '20%', explanations: growth.explanations },
            cashFlow: { score: cashFlow.score, weight: '15%', explanations: cashFlow.explanations },
        },
        explanations: [
            ...profitability.explanations,
            ...valuation.explanations,
            ...safety.explanations,
            ...growth.explanations,
            ...cashFlow.explanations,
        ],
    };
}
