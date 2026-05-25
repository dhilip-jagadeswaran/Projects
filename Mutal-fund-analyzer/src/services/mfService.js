/**
 * FundaMetrix API Service — Browser-Direct Mode
 * Calls mfapi.in with multi-proxy fallback for CORS/502 resilience.
 */

// Ordered list of URL builders to try for mfapi.in requests
const MFAPI_URLS = [
  path => `https://api.mfapi.in${path}`,
  path => `https://corsproxy.io/?url=${encodeURIComponent('https://api.mfapi.in' + path)}`,
  path => `https://api.allorigins.win/raw?url=${encodeURIComponent('https://api.mfapi.in' + path)}`,
];

async function mfapiFetch(path) {
  let lastErr;
  for (const urlFn of MFAPI_URLS) {
    try {
      const res = await fetch(urlFn(path), { signal: AbortSignal.timeout(12000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (e) {
      lastErr = e;
      console.warn(`[mfapi] ${urlFn(path).slice(0,60)} failed:`, e.message);
    }
  }
  throw new Error(`All mfapi endpoints failed: ${lastErr?.message}`);
}
const CACHE_TTL  = 24 * 60 * 60 * 1000;

let _schemesCache     = null;
let _schemesCacheTime = 0;
const _detailCache    = new Map();

// ── Category name → scheme name keywords ─────────────────────────────────────
const CATEGORY_PATTERNS = {
  'Large Cap Fund':                    ['large cap', 'largecap'],
  'Mid Cap Fund':                      ['mid cap', 'midcap'],
  'Small Cap Fund':                    ['small cap', 'smallcap'],
  'Large & Mid Cap Fund':              ['large & mid', 'large and mid', 'large mid'],
  'Multi Cap Fund':                    ['multi cap', 'multicap'],
  'Flexi Cap Fund':                    ['flexi cap', 'flexicap'],
  'Dividend Yield Fund':               ['dividend yield'],
  'Value Fund':                        ['value fund', 'contra fund'],
  'Focused Fund':                      ['focused fund', 'focused equity'],
  'Sectoral / Thematic':               ['sectoral', 'thematic'],
  'ELSS (Tax Saver)':                  ['elss', 'tax saver', 'tax saving'],
  'Retirement Fund':                   ['retirement'],
  "Children's Fund":                   ['children', "child's gift"],
  'Overnight Fund':                    ['overnight'],
  'Liquid Fund':                       ['liquid fund'],
  'Ultra Short Duration Fund':         ['ultra short'],
  'Low Duration Fund':                 ['low duration'],
  'Money Market Fund':                 ['money market'],
  'Short Duration Fund':               ['short duration'],
  'Medium Duration Fund':              ['medium duration'],
  'Medium to Long Duration Fund':      ['medium to long'],
  'Long Duration Fund':                ['long duration'],
  'Dynamic Bond Fund':                 ['dynamic bond'],
  'Corporate Bond Fund':               ['corporate bond'],
  'Credit Risk Fund':                  ['credit risk'],
  'Banking and PSU Fund':              ['banking and psu', 'banking & psu'],
  'Gilt Fund':                         ['gilt fund'],
  'Gilt (10-Year Constant Duration)':  ['10 year', 'constant duration'],
  'Floater Fund':                      ['floater'],
  'Conservative Hybrid Fund':          ['conservative hybrid'],
  'Balanced Hybrid Fund':              ['balanced hybrid'],
  'Aggressive Hybrid Fund':            ['aggressive hybrid'],
  'Dynamic Asset Allocation (BAF)':    ['dynamic asset allocation', 'balanced advantage'],
  'Multi Asset Allocation':            ['multi asset'],
  'Arbitrage Fund':                    ['arbitrage'],
  'Equity Savings Fund':               ['equity savings'],
  'Index Funds':                       ['index fund', 'nifty 50 index', 'sensex index', 'nifty next 50'],
  'Gold ETF':                          ['gold etf'],
  'FoF Overseas (International)':      ['overseas fund', 'international fund', 'us equity', 'global', 'nasdaq', 's&p 500'],
  'FoF (Domestic)':                    ['fund of fund', 'fof domestic'],
  'FoF (Overseas)':                    ['fof overseas', 'feeder fund'],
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

// ── Metric Computation ────────────────────────────────────────────────────────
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
      if (m['1Y']!==undefined) m.sharpe=parseFloat(((m['1Y']-RF)/m.volatility).toFixed(3));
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
  if (_schemesCache && Date.now()-_schemesCacheTime < CACHE_TTL) return _schemesCache;
  _schemesCache = await mfapiFetch('/mf');
  _schemesCacheTime = Date.now();
  return _schemesCache;
}

export async function searchSchemes(query, _opts={}) {
  if (!query || query.length < 2) return [];
  const all = await getAllSchemes();
  const q = query.toLowerCase().replace(/[^a-z0-9]/g,'');
  return all.filter(s=>s.schemeName.toLowerCase().replace(/[^a-z0-9]/g,'').includes(q)).slice(0,50);
}

export async function getSchemeDetails(schemeCode) {
  const key = String(schemeCode);
  if (_detailCache.has(key)) return _detailCache.get(key);
  const raw = await mfapiFetch(`/mf/${schemeCode}`);
  const result = { meta: raw.meta||{}, data: raw.data||[], metrics: computeMetrics(raw.data||[]) };
  _detailCache.set(key, result);
  return result;
}

export async function getSchemeNAV(schemeCode) {
  const d = await getSchemeDetails(schemeCode);
  const latest = d.data?.[0];
  return { nav: latest ? parseFloat(latest.nav) : 0, date: latest?.date||'', meta: d.meta||{} };
}

export async function batchCompare(codes) {
  if (!codes?.length) return [];
  const results = await Promise.allSettled(
    codes.map(code => getSchemeDetails(code).then(d => ({
      schemeCode: parseInt(code),
      schemeName: d.meta?.scheme_name||'',
      ...d,
    })))
  );
  return results.filter(r=>r.status==='fulfilled').map(r=>r.value);
}

export async function getCategoryFunds(categoryName) {
  if (!categoryName) return [];
  const all = await getAllSchemes();

  // Get patterns for this category name
  const patterns = CATEGORY_PATTERNS[categoryName] || [categoryName.toLowerCase()];

  return all
    .filter(s => {
      const name = s.schemeName.toLowerCase();
      return patterns.some(p => name.includes(p));
    })
    .map(s => ({
      ...s,
      amc: extractAMC(s.schemeName),
      category: categoryName,
      nav: 0,
    }))
    .slice(0, 500);
}

export async function getAMFINAV()         { return {}; }
export async function getSchemeInfo()      { return null; }
export async function getMarketPE()        { return null; }
export async function checkHealth()        { return { status:'ok', mode:'browser-direct' }; }
