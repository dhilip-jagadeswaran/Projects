/**
 * Shared formatting utilities for FundLens
 */

/**
 * Format number as Indian currency (₹)
 * @param {number} amount
 * @returns {string}
 */
export function formatINR(amount) {
  if (amount >= 1e7) return `₹${(amount / 1e7).toFixed(2)} Cr`;
  if (amount >= 1e5) return `₹${(amount / 1e5).toFixed(2)} L`;
  return `₹${amount.toLocaleString('en-IN')}`;
}

/**
 * Format return percentage with sign
 * @param {number} value
 * @param {number} [decimals=2]
 * @returns {string}
 */
export function formatReturn(value, decimals = 2) {
  if (value === null || value === undefined || isNaN(value)) return '—';
  return `${value > 0 ? '+' : ''}${value.toFixed(decimals)}%`;
}

/**
 * Get color class for metric value
 * @param {number} value
 * @returns {string} Tailwind color class
 */
export function getReturnColor(value) {
  if (value > 15) return 'text-metric-excellent';
  if (value > 5) return 'text-metric-good';
  if (value > 0) return 'text-metric-average';
  if (value > -5) return 'text-metric-poor';
  return 'text-metric-bad';
}

/**
 * Format large numbers for chart axes
 * @param {number} v
 * @returns {string}
 */
export function formatAxisValue(v) {
  if (v >= 1e7) return `${(v / 1e7).toFixed(1)}Cr`;
  if (v >= 1e5) return `${(v / 1e5).toFixed(0)}L`;
  if (v >= 1e3) return `${(v / 1e3).toFixed(0)}K`;
  return String(v);
}
