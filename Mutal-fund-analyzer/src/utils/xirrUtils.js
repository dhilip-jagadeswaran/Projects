/**
 * XIRR (Extended Internal Rate of Return) Calculator
 * Uses Newton-Raphson method to find the annualized return rate
 * for irregular cashflows (e.g., SIP purchases on different dates).
 */

/**
 * Calculate XIRR for a series of cashflows.
 * @param {Array<{amount: number, date: Date}>} cashflows
 *   — Negative amounts = money going out (investments)
 *   — Positive amounts = money coming in (redemptions/current value)
 * @param {number} [guess=0.1] — Initial rate guess (10%)
 * @param {number} [maxIter=100] — Max Newton-Raphson iterations
 * @param {number} [tolerance=1e-7] — Convergence tolerance
 * @returns {number|null} — Annualized return rate (e.g., 0.12 = 12%), or null if it doesn't converge
 */
export function calculateXIRR(cashflows, guess = 0.1, maxIter = 100, tolerance = 1e-7) {
  if (!cashflows || cashflows.length < 2) return null;

  const d0 = cashflows[0].date;

  // Years from first date for each cashflow
  const yearFractions = cashflows.map(cf => {
    const diffMs = cf.date.getTime() - d0.getTime();
    return diffMs / (365.25 * 24 * 60 * 60 * 1000);
  });

  // NPV as function of rate
  function npv(rate) {
    return cashflows.reduce((sum, cf, i) => {
      return sum + cf.amount / Math.pow(1 + rate, yearFractions[i]);
    }, 0);
  }

  // Derivative of NPV with respect to rate
  function dnpv(rate) {
    return cashflows.reduce((sum, cf, i) => {
      const t = yearFractions[i];
      return sum - t * cf.amount / Math.pow(1 + rate, t + 1);
    }, 0);
  }

  // Newton-Raphson iteration
  let rate = guess;
  for (let i = 0; i < maxIter; i++) {
    const f = npv(rate);
    const df = dnpv(rate);

    if (Math.abs(df) < 1e-12) break; // Derivative too small

    const newRate = rate - f / df;

    // Guard against divergence
    if (newRate < -0.99) rate = -0.99;
    else if (newRate > 10) rate = 10;
    else rate = newRate;

    if (Math.abs(f) < tolerance) {
      return rate;
    }
  }

  // If Newton-Raphson didn't converge, try bisection as fallback
  return bisectionXIRR(cashflows, yearFractions);
}

/**
 * Bisection fallback for XIRR when Newton-Raphson fails.
 */
function bisectionXIRR(cashflows, yearFractions) {
  function npv(rate) {
    return cashflows.reduce((sum, cf, i) => {
      return sum + cf.amount / Math.pow(1 + rate, yearFractions[i]);
    }, 0);
  }

  let lo = -0.99, hi = 10;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    const val = npv(mid);
    if (Math.abs(val) < 1e-7) return mid;
    if (val > 0) lo = mid;
    else hi = mid;
  }
  return null;
}

/**
 * Convenience: Calculate XIRR for a single mutual fund holding.
 * @param {number} investedAmount — Total amount invested (positive number)
 * @param {string} purchaseDate — ISO date string (e.g., "2023-05-15")
 * @param {number} currentValue — Current market value (positive number)
 * @param {Date} [today] — Optional override for "today"
 * @returns {number|null} — Annualized return as percentage (e.g., 12.5), or null
 */
export function calculateHoldingXIRR(investedAmount, purchaseDate, currentValue, today = new Date()) {
  if (!investedAmount || !purchaseDate || !currentValue) return null;
  if (investedAmount <= 0 || currentValue <= 0) return null;

  const buyDate = new Date(purchaseDate);
  if (isNaN(buyDate.getTime())) return null;

  // If purchase date is today or in the future, can't calculate
  const diffDays = (today.getTime() - buyDate.getTime()) / (24 * 60 * 60 * 1000);
  if (diffDays < 1) return null;

  const cashflows = [
    { amount: -investedAmount, date: buyDate },  // Money out
    { amount: currentValue, date: today },         // Money in (current value)
  ];

  const rate = calculateXIRR(cashflows);
  return rate !== null ? parseFloat((rate * 100).toFixed(2)) : null;
}
