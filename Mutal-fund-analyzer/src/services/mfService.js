/**
 * FundLens API Service
 * Client-side API functions calling the Express proxy routes
 */

const API_BASE = '/api';

async function fetchJSON(url) {
  const res = await fetch(url);
  if (!res.ok) {
    const errorText = await res.text().catch(() => res.statusText);
    throw new Error(`API Error ${res.status}: ${errorText}`);
  }
  const data = await res.json();
  if (data.success === false) throw new Error(data.error || 'Unknown API error');
  return data.data ?? data;
}

/**
 * Search schemes by name/AMC
 * @param {string} query - Search term
 * @returns {Promise<Array<{schemeCode, schemeName}>>}
 */
export async function searchSchemes(query) {
  if (!query || query.length < 2) return [];
  return fetchJSON(`${API_BASE}/search?q=${encodeURIComponent(query)}`);
}

/**
 * Get full scheme details including NAV history
 * @param {string|number} schemeCode
 * @returns {Promise<{meta: Object, data: Array<{date, nav}>}>}
 */
export async function getSchemeDetails(schemeCode) {
  return fetchJSON(`${API_BASE}/scheme/${schemeCode}`);
}

/**
 * Get latest NAV for a scheme (from cached scheme data)
 */
export async function getSchemeNAV(schemeCode) {
  const details = await getSchemeDetails(schemeCode);
  const latest = details.data?.[0];
  return {
    nav: latest ? parseFloat(latest.nav) : 0,
    date: latest?.date || '',
    meta: details.meta || {},
  };
}

/**
 * Get all available scheme codes
 * @returns {Promise<Array<{schemeCode, schemeName}>>}
 */
export async function getAllSchemes() {
  return fetchJSON(`${API_BASE}/schemes`);
}

/**
 * Batch compare — fetch NAV data for multiple schemes
 * @param {string[]} codes - Array of scheme codes
 * @returns {Promise<Array>}
 */
export async function batchCompare(codes) {
  if (!codes || codes.length === 0) return [];
  return fetchJSON(`${API_BASE}/compare?codes=${codes.join(',')}`);
}

/**
 * Get parsed AMFI daily NAV data
 * @returns {Promise<Object>}
 */
export async function getAMFINAV() {
  return fetchJSON(`${API_BASE}/nav-all`);
}

/**
 * Health check
 */
export async function checkHealth() {
  return fetchJSON(`${API_BASE}/health`);
}

/**
 * Get funds filtered by AMFI category
 * @param {string} category - Category keyword (e.g. "large cap")
 * @returns {Promise<Array<{schemeCode, schemeName, nav, date, amc, category}>>}
 */
export async function getCategoryFunds(category) {
  if (!category) return [];
  return fetchJSON(`${API_BASE}/category-funds?category=${encodeURIComponent(category)}`);
}
