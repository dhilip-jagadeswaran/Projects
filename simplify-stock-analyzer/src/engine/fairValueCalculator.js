/**
 * Fair Value Calculator Engine
 * Calculates the 'Intrinsic Value' of a stock using mathematical models like the Benjamin Graham formula.
 */

export function calculateGrahamFairValue(currentPrice, epsTtm, bookValue) {
    const cp = parseFloat(currentPrice) || 0;
    const eps = parseFloat(epsTtm) || 0;
    const bv = parseFloat(bookValue) || 0;

    // Graham formula only applies if EPS and Book Value are positive.
    if (eps <= 0 || bv <= 0) {
        return {
            isValid: false,
            fairValue: 0,
            differencePct: 0,
            assessment: 'N/A',
            details: `Mathematical fair value via Graham's formula cannot be calculated because the company has negative or zero earnings (EPS: ₹${eps.toFixed(2)}) or book value (BV: ₹${bv.toFixed(2)}).`
        };
    }

    // Classic Benjamin Graham calculation: sqrt(22.5 * EPS * BV)
    const fairValue = Math.sqrt(22.5 * eps * bv);
    
    // Calculate difference (positive means underpriced, negative means overpriced)
    const differencePct = cp > 0 ? ((fairValue - cp) / cp) * 100 : 0;
    
    let assessment = 'Fairly Valued';
    if (differencePct >= 20) assessment = 'Underpriced';
    else if (differencePct <= -20) assessment = 'Overvalued';
    else if (differencePct > 0) assessment = 'Slightly Underpriced';
    else assessment = 'Slightly Overvalued';

    return {
        isValid: true,
        fairValue: parseFloat(fairValue.toFixed(2)),
        differencePct: parseFloat(differencePct.toFixed(2)),
        assessment,
        details: `Based on the Benjamin Graham Value Formula, the intrinsic value is ₹${fairValue.toFixed(2)}.`
    };
}
