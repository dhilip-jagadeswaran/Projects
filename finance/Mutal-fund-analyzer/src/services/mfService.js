/**
 * FundaMetrix API Service — Proxy Mode
 * Routes all requests through the local proxy server (localhost:3002 via Vite /api proxy),
 * which provides AMFI-sourced NAV data, server-side metric computation, caching, and rate limiting.
 */

const API_BASE = '/api';

async function apiFetch(path, opts = {}) {
  const res = await fetch(`${API_BASE}${path}`, { signal: AbortSignal.timeout(20000), ...opts });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${path}`);
  const json = await res.json();
  if (!json.success) throw new Error(json.error || `API error for ${path}`);
  return json;
}

// ── Category name → AMFI category keyword mappings ───────────────────────────
// These match the sub-category text in AMFI's NAVAll.txt after the last " - "
const CATEGORY_PATTERNS = {
  'Large Cap Fund':                    'large cap fund',
  'Mid Cap Fund':                      'mid cap fund',
  'Small Cap Fund':                    'small cap fund',
  'Large & Mid Cap Fund':              'large & mid cap fund',
  'Multi Cap Fund':                    'multi cap fund',
  'Flexi Cap Fund':                    'flexi cap fund',
  'Dividend Yield Fund':               'dividend yield fund',
  'Value Fund':                        'value fund',
  'Focused Fund':                      'focused fund',
  'Sectoral / Thematic':               'sectoral/ thematic',
  'ELSS (Tax Saver)':                  'elss',
  'Retirement Fund':                   'retirement fund',
  "Children's Fund":                   "children's fund",
  'Overnight Fund':                    'overnight fund',
  'Liquid Fund':                       'liquid fund',
  'Ultra Short Duration Fund':         'ultra short duration fund',
  'Low Duration Fund':                 'low duration fund',
  'Money Market Fund':                 'money market fund',
  'Short Duration Fund':               'short duration fund',
  'Medium Duration Fund':              'medium duration fund',
  'Medium to Long Duration Fund':      'medium to long duration fund',
  'Long Duration Fund':                'long duration fund',
  'Dynamic Bond Fund':                 'dynamic bond fund',
  'Corporate Bond Fund':               'corporate bond fund',
  'Credit Risk Fund':                  'credit risk fund',
  'Banking and PSU Fund':              'banking and psu fund',
  'Gilt Fund':                         'gilt fund',
  'Gilt (10-Year Constant Duration)':  '10 year constant duration',
  'Floater Fund':                      'floater fund',
  'Conservative Hybrid Fund':          'conservative hybrid fund',
  'Balanced Hybrid Fund':              'balanced hybrid fund',
  'Aggressive Hybrid Fund':            'aggressive hybrid fund',
  'Dynamic Asset Allocation (BAF)':    'dynamic asset allocation',
  'Multi Asset Allocation':            'multi asset allocation fund',
  'Arbitrage Fund':                    'arbitrage fund',
  'Equity Savings Fund':               'equity savings fund',
  'Index Funds':                       'index fund',
  'Gold ETF':                          'gold etf',
  'FoF Overseas (International)':      'overseas fund of funds',
  'FoF (Domestic)':                    'domestic fund of funds',
  'FoF (Overseas)':                    'overseas fund of funds',
};

const KNOWN_AMCS = [
  'HDFC','ICICI Prudential','SBI','Axis','Kotak','Nippon India',
  'Aditya Birla Sun Life','Mirae Asset','DSP','Franklin Templeton',
  'UTI','Tata','Sundaram','Edelweiss','Motilal Oswal','Canara Robeco',
  'Invesco India','PGIM India','Navi','Quant','WhiteOak Capital',
  'Baroda BNP Paribas','Bank of India','Mahindra Manulife','IDFC FIRST',
  'Bandhan','NJ','360 ONE','Groww','Bajaj Finserv','Trust',
];

function extractAMC(schemeName) {
  for (const amc of KNOWN_AMCS) {
    if (schemeName.toLowerCase().startsWith(amc.toLowerCase())) return amc;
  }
  return schemeName.split(' ')[0] || '';
}

// ── Metric Computation (client-side fallback) ─────────────────────────────────
function _parseDate(s) {
  if (!s) return new Date();
  const p = s.split('-');
  return p.length === 3 && p[0].length <= 2
    ? new Date(`${p[2]}-${p[1]}-${p[0]}`)
    : new Date(s);
}

export function computeMetrics(navData) {
  if (!navData || navData.length < 2) return {};
  const RF = 6.5;
  const chrono = [...navData].sort((a,b) => _parseDate(a.date) - _parseDate(b.date));
  const sorted = [...chrono].reverse();
  const latest = parseFloat(sorted[0].nav);
  const latestDate = _parseDate(sorted[0].date);
  const m = { latestNAV: latest, latestDate: sorted[0].date };

  for (const { key, days } of [
    {key:'1M',days:30},{key:'3M',days:91},{key:'6M',days:182},
    {key:'1Y',days:365},{key:'2Y',days:730},{key:'3Y',days:1095},{key:'5Y',days:1825},
  ]) {
    const t = new Date(latestDate); t.setDate(t.getDate() - days);
    const p = sorted.find(d => Math.abs(_parseDate(d.date)-t) < 864e6);
    if (p) {
      const pn = parseFloat(p.nav);
      if (pn > 0) m[key] = days > 365
        ? parseFloat(((Math.pow(latest/pn,1/(days/365))-1)*100).toFixed(2))
        : parseFloat((((latest-pn)/pn)*100).toFixed(2));
    }
  }

  let peak=0, maxDD=0;
  for (const pt of chrono) {
    const n=parseFloat(pt.nav); if(n>peak) peak=n;
    const dd=peak>0?((peak-n)/peak)*100:0; if(dd>maxDD) maxDD=dd;
  }
  m.maxDrawdown = parseFloat(maxDD.toFixed(2));

  const y1 = sorted.slice(0, Math.min(252, sorted.length));
  if (y1.length > 30) {
    const rets = [];
    for (let i=0;i<y1.length-1;i++) {
      const c=parseFloat(y1[i].nav), pv=parseFloat(y1[i+1].nav);
      if(pv>0) rets.push((c-pv)/pv);
    }
    if (rets.length) {
      const mn=rets.reduce((a,b)=>a+b,0)/rets.length;
      const vr=rets.reduce((s,r)=>s+Math.pow(r-mn,2),0)/rets.length;
      m.volatility = parseFloat((Math.sqrt(vr)*Math.sqrt(252)*100).toFixed(2));
      if (m['1Y'] !== undefined && m.volatility > 0) m.sharpe = parseFloat(((m['1Y'] - RF) / m.volatility).toFixed(3));
    }
  }

  if (chrono.length > 1) {
    const fd=_parseDate(chrono[0].date), ld=_parseDate(chrono[chrono.length-1].date);
    m.fundAgeYears = parseFloat(((ld-fd)/(365.25*864e5)).toFixed(1));
    m.inceptionDate = chrono[0].date;
    const fn=parseFloat(chrono[0].nav);
    if(fn>0&&m.fundAgeYears>0) m.sinceInception=parseFloat(((Math.pow(latest/fn,1/m.fundAgeYears)-1)*100).toFixed(2));
  }
  if(m['3Y']!==undefined&&m.maxDrawdown>0) m.calmar=parseFloat((m['3Y']/m.maxDrawdown).toFixed(3));
  if(peak>0){ m.currentDrawdown=parseFloat(((peak-latest)/peak*100).toFixed(2)); m.ath=parseFloat(peak.toFixed(4)); }
  m.dataPoints = navData.length;
  return m;
}

// ── Public API ────────────────────────────────────────────────────────────────

export async function getAllSchemes() {
  const json = await apiFetch('/schemes');
  return json.data || [];
}

export async function searchSchemes(query, options = {}) {
  if (!query || query.length < 2) return [];
  const json = await apiFetch(`/search?q=${encodeURIComponent(query)}`, options);
  return json.data || [];
}

export async function getSchemeDetails(schemeCode) {
  const json = await apiFetch(`/scheme/${schemeCode}`);
  const result = json.data;
  // Proxy already computes metrics server-side; fall back to client-side if absent
  if (!result.metrics || Object.keys(result.metrics).length === 0) {
    result.metrics = computeMetrics(result.data || []);
  }
  return {
    meta: result.meta || {},
    data: result.data || [],
    metrics: result.metrics || {},
    growwInfo: result.growwInfo || null,
  };
}

export async function getSchemeNAV(schemeCode) {
  const d = await getSchemeDetails(schemeCode);
  const latest = d.data?.[0];
  return { nav: latest ? parseFloat(latest.nav) : 0, date: latest?.date || '', meta: d.meta || {} };
}

export async function batchCompare(codes) {
  if (!codes?.length) return [];
  const CHUNK_SIZE = 20;
  const allItems = [];

  for (let i = 0; i < codes.length; i += CHUNK_SIZE) {
    const chunk = codes.slice(i, i + CHUNK_SIZE);
    const json = await apiFetch(`/compare?codes=${chunk.join(',')}`);
    if (Array.isArray(json.data)) {
      allItems.push(...json.data);
    }
  }

  return allItems.map(item => ({
    schemeCode: item.meta?.scheme_code || 0,
    schemeName: item.meta?.scheme_name || '',
    meta: item.meta || {},
    data: item.data || [],
    metrics: item.metrics || computeMetrics(item.data || []),
    growwInfo: item.growwInfo || null,
  }));
}

export async function getCategoryFunds(categoryName) {
  if (!categoryName) return [];

  // Map our display name to AMFI category keyword
  const categoryQuery = CATEGORY_PATTERNS[categoryName] || categoryName.toLowerCase();

  const json = await apiFetch(`/category-funds?category=${encodeURIComponent(categoryQuery)}`);
  const funds = json.data || [];

  return funds.map(s => ({
    ...s,
    schemeCode: parseInt(s.schemeCode),
    amc: s.amc || extractAMC(s.schemeName),
    category: categoryName,
    nav: s.nav || 0,
  }));
}

export async function getAMFINAV()  { return {}; }
export async function getSchemeInfo() { return null; }
export async function getMarketPE() {
  try {
    const json = await apiFetch('/market-pe');
    return json.data || null;
  } catch {
    return null;
  }
}
export async function checkHealth() {
  try {
    const json = await apiFetch('/health');
    return json;
  } catch {
    return { status: 'error' };
  }
}
