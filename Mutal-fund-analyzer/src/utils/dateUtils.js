/**
 * Shared date utilities for FundLens
 * Single source of truth for date parsing across client-side code.
 */

/**
 * Parse dd-MM-yyyy date format from mfapi.in into ISO string
 * @param {string} dateStr - Date string (e.g., "28-03-2026")
 * @returns {string} ISO-compatible date string (e.g., "2026-03-28")
 */
export function parseDateToISO(dateStr) {
  if (!dateStr) return new Date().toISOString().split('T')[0];
  const parts = dateStr.split('-');
  if (parts.length === 3 && parts[0].length <= 2) {
    return `${parts[2]}-${parts[1]}-${parts[0]}`;
  }
  return dateStr;
}

/**
 * Parse dd-MM-yyyy date format into a Date object
 * @param {string} dateStr - Date string (e.g., "28-03-2026")
 * @returns {Date}
 */
export function parseDate(dateStr) {
  if (!dateStr) return new Date();
  const parts = dateStr.split('-');
  if (parts.length === 3 && parts[0].length <= 2) {
    return new Date(`${parts[2]}-${parts[1]}-${parts[0]}`);
  }
  return new Date(dateStr);
}

/**
 * Format a Date object for display (Indian locale)
 * @param {Date|string} date
 * @param {Object} [options] - Intl.DateTimeFormat options
 * @returns {string}
 */
export function formatDate(date, options = { day: 'numeric', month: 'short', year: 'numeric' }) {
  const d = typeof date === 'string' ? parseDate(date) : date;
  return d.toLocaleDateString('en-IN', options);
}

/**
 * Format date for chart axis (short format)
 * @param {string} dateStr
 * @returns {string}
 */
export function formatDateShort(dateStr) {
  const d = parseDate(dateStr);
  return d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
}
