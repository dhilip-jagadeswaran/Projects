/**
 * Groww Data Service — Frontend data layer
 * Calls the local proxy server. Falls back to sample data if proxy is down.
 */

import {
    sampleFundamentalData,
    sampleTechnicalData,
    samplePatternData,
    sampleMarketMovers,
} from '../data/sampleData';

const PROXY = '';  // Empty = Vite proxy forwards /api/* to localhost:3001

// ─── Session Storage Cache (per-tab, auto-clears on browser/tab close) ──────
function _sGet(key) {
    try {
        const raw = sessionStorage.getItem(`ssa:${key}`);
        if (!raw) return null;
        const { d, x } = JSON.parse(raw);
        if (Date.now() > x) { sessionStorage.removeItem(`ssa:${key}`); return null; }
        return d;
    } catch { return null; }
}
function _sSet(key, data, ttl = 300000) {
    try {
        sessionStorage.setItem(`ssa:${key}`, JSON.stringify({ d: data, x: Date.now() + ttl }));
    } catch {
        try { sessionStorage.clear(); sessionStorage.setItem(`ssa:${key}`, JSON.stringify({ d: data, x: Date.now() + ttl })); } catch { /* quota exceeded, ignore */ }
    }
}
/** Peek session cache (UI pre-populate). Keys: resolve:<SYM>, etf:<SYM>, idxInfo:<SYM>, yahoo:<SYM>:<EXCH>, quote:<SYM> */
export function peekCache(key) { return _sGet(key); }

// ─── Groww MCP admin gate ────────────────────────────────────────────────────
let _growwEnabled = false;
export function setGrowwEnabled(val) { _growwEnabled = !!val; }
export function isGrowwEnabled() { return _growwEnabled; }

async function fetchProxy(path, fallback) {
    if (!_growwEnabled) {
        console.info(`[GrowwService] Groww MCP disabled — skipping ${path}`);
        return { data: fallback, live: false };
    }
    try {
        const res = await fetch(path, { signal: AbortSignal.timeout(8000) });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        if (!json.success) throw new Error(json.error || 'Proxy error');
        return { data: json.data, live: true };
    } catch (e) {
        console.warn(`[GrowwService] Fallback for ${path}:`, e.message);
        return { data: fallback, live: false };
    }
}

function isSameSymbol(item, symbol) {
    return ((item?.symbol || item?.trading_symbol || '').toUpperCase()) === symbol.toUpperCase();
}

function orderLtpResults(symbols, primary = [], secondary = []) {
    return symbols
        .map(symbol => primary.find(item => isSameSymbol(item, symbol)) || secondary.find(item => isSameSymbol(item, symbol)))
        .filter(Boolean);
}

function pickInstrumentMatch(results, clean) {
    if (!Array.isArray(results) || results.length === 0) return null;
    const exact = (type) => results.find(item => (item.symbol || '').toUpperCase() === clean && (item.type || '').toUpperCase() === type);
    // Priority: exact STOCK first (most common), then ETF, then Index, then first result
    return exact('STOCK') || exact('ETF') || exact('INDEX') || results[0] || null;
}

async function fetchNseSearch(query) {
    try {
        const res = await fetch(`/api/nse/search?q=${encodeURIComponent(query)}`, {
            signal: AbortSignal.timeout(8000),
        });
        if (!res.ok) return [];
        const json = await res.json();
        return (json.success && Array.isArray(json.data)) ? json.data : [];
    } catch {
        return [];
    }
}

async function fetchGrowwSearch(query, type = 'all') {
    const { data, live } = await fetchProxy(
        `/api/search?q=${encodeURIComponent(query)}&type=${encodeURIComponent(type)}`,
        []
    );
    return live && Array.isArray(data) ? data : [];
}

export async function checkProxyHealth() {
    try {
        const res = await fetch('/api/health', { signal: AbortSignal.timeout(2000) });
        const json = await res.json();
        return json.status === 'ready';
    } catch { return false; }
}

// Well-known indices that may not appear in NSE search (e.g. BSE indices)
const KNOWN_INDICES = {
    'SENSEX':           { symbol: 'SENSEX',         name: 'S&P BSE SENSEX',         type: 'Index', exchange: 'BSE' },
    'BSE SENSEX':       { symbol: 'SENSEX',         name: 'S&P BSE SENSEX',         type: 'Index', exchange: 'BSE' },
    'BANKEX':           { symbol: 'BANKEX',         name: 'S&P BSE BANKEX',         type: 'Index', exchange: 'BSE' },
    'NIFTY':            { symbol: 'NIFTY',          name: 'NIFTY 50',               type: 'Index', exchange: 'NSE' },
    'NIFTY50':          { symbol: 'NIFTY50',        name: 'NIFTY 50',               type: 'Index', exchange: 'NSE' },
    'NIFTY 50':         { symbol: 'NIFTY 50',       name: 'NIFTY 50',               type: 'Index', exchange: 'NSE' },
    'NIFTY100':         { symbol: 'NIFTY100',       name: 'NIFTY 100',              type: 'Index', exchange: 'NSE' },
    'NIFTY NEXT 50':    { symbol: 'NIFTY NEXT 50',  name: 'NIFTY NEXT 50',          type: 'Index', exchange: 'NSE' },
    'NIFTYNEXT50':      { symbol: 'NIFTYNEXT50',    name: 'NIFTY NEXT 50',          type: 'Index', exchange: 'NSE' },
    'NIFTY200':         { symbol: 'NIFTY200',       name: 'NIFTY 200',              type: 'Index', exchange: 'NSE' },
    'NIFTY500':         { symbol: 'NIFTY500',       name: 'NIFTY 500',              type: 'Index', exchange: 'NSE' },
    'NIFTYMIDCAP50':    { symbol: 'NIFTYMIDCAP50',  name: 'NIFTY MIDCAP 50',        type: 'Index', exchange: 'NSE' },
    'NIFTYMIDCAP100':   { symbol: 'NIFTYMIDCAP100', name: 'NIFTY MIDCAP 100',       type: 'Index', exchange: 'NSE' },
    'NIFTYMIDCAP150':   { symbol: 'NIFTYMIDCAP150', name: 'NIFTY MIDCAP 150',       type: 'Index', exchange: 'NSE' },
    'NIFTYSMALLCAP50':  { symbol: 'NIFTYSMALLCAP50',  name: 'NIFTY SMALLCAP 50',    type: 'Index', exchange: 'NSE' },
    'NIFTYSMALLCAP100': { symbol: 'NIFTYSMALLCAP100', name: 'NIFTY SMALLCAP 100',   type: 'Index', exchange: 'NSE' },
    'NIFTYSMALLCAP250': { symbol: 'NIFTYSMALLCAP250', name: 'NIFTY SMALLCAP 250',   type: 'Index', exchange: 'NSE' },
    'BANKNIFTY':        { symbol: 'BANKNIFTY',      name: 'NIFTY BANK',             type: 'Index', exchange: 'NSE' },
    'NIFTYBANK':        { symbol: 'NIFTYBANK',      name: 'NIFTY BANK',             type: 'Index', exchange: 'NSE' },
    'NIFTYIT':          { symbol: 'NIFTYIT',        name: 'NIFTY IT',               type: 'Index', exchange: 'NSE' },
    'FINNIFTY':         { symbol: 'FINNIFTY',       name: 'NIFTY FIN SERVICE',      type: 'Index', exchange: 'NSE' },
    'NIFTYPHARMA':      { symbol: 'NIFTYPHARMA',    name: 'NIFTY PHARMA',           type: 'Index', exchange: 'NSE' },
    'NIFTYAUTO':        { symbol: 'NIFTYAUTO',      name: 'NIFTY AUTO',             type: 'Index', exchange: 'NSE' },
    'NIFTYMETAL':       { symbol: 'NIFTYMETAL',     name: 'NIFTY METAL',            type: 'Index', exchange: 'NSE' },
    'NIFTYFMCG':        { symbol: 'NIFTYFMCG',      name: 'NIFTY FMCG',            type: 'Index', exchange: 'NSE' },
    'NIFTYREALTY':      { symbol: 'NIFTYREALTY',    name: 'NIFTY REALTY',            type: 'Index', exchange: 'NSE' },
    'NIFTYENERGY':      { symbol: 'NIFTYENERGY',    name: 'NIFTY ENERGY',           type: 'Index', exchange: 'NSE' },
    'NIFTYPSUBANK':     { symbol: 'NIFTYPSUBANK',   name: 'NIFTY PSU BANK',         type: 'Index', exchange: 'NSE' },
    'NIFTYMEDIA':       { symbol: 'NIFTYMEDIA',     name: 'NIFTY MEDIA',            type: 'Index', exchange: 'NSE' },
    'NIFTYPVTBANK':     { symbol: 'NIFTYPVTBANK',   name: 'NIFTY PRIVATE BANK',     type: 'Index', exchange: 'NSE' },
};

/**
 * Resolve a symbol to its correct instrument type and name.
 * Admin users prefer Groww MCP first for a faster app path.
 */
export async function resolveInstrument(symbol) {
    const clean = symbol.toUpperCase();
    if (KNOWN_INDICES[clean]) return { ...KNOWN_INDICES[clean] };
    const ck = `resolve:${clean}`;
    const cached = _sGet(ck);
    try {
        let result = null;
        if (_growwEnabled) {
            result = pickInstrumentMatch(await fetchGrowwSearch(clean, 'all'), clean);
        }
        if (!result) result = pickInstrumentMatch(await fetchNseSearch(clean), clean);
        if (result) { _sSet(ck, result, 600000); return result; }
        // If no search results but cache exists, use it
        if (cached) return cached;
        // Final fallback: assume Stock (most common instrument type)
        return { symbol: clean, name: clean, type: 'Stock', exchange: 'NSE' };
    } catch {
        if (cached) return cached;
        return { symbol: clean, name: clean, type: 'Stock', exchange: 'NSE' };
    }
}

// ─── LTP ─────────────────────────────────────────────────────────────────────
// Data priority: NSE first, Groww as fallback (admin only)
// BSE index symbols that should use the BSE API instead of NSE
const BSE_INDEX_SYMBOLS = new Set(['SENSEX', 'BSE SENSEX', 'BANKEX', 'BSE BANKEX']);

async function getNseLtpBatch(symbols) {
    const results = [];
    await Promise.all(symbols.map(async (sym) => {
        const upper = sym.toUpperCase();
        try {
            // Use BSE API for BSE indices
            if (BSE_INDEX_SYMBOLS.has(upper)) {
                const res = await fetch(`/api/bse/quote?symbol=${encodeURIComponent(upper)}`, {
                    signal: AbortSignal.timeout(10000),
                });
                if (!res.ok) return null;
                const json = await res.json();
                if (!json.success || !json.data) return null;
                const d = json.data;
                if (d.ltp != null) results.push({ symbol: upper, trading_symbol: upper, ltp: d.ltp, change: d.change ?? 0, changePct: d.changePct ?? 0, day_change: d.change, day_change_perc: d.changePct });
                return;
            }
            const res = await fetch(`/api/nse/quote?symbol=${encodeURIComponent(upper)}`, {
                signal: AbortSignal.timeout(6000),
            });
            if (!res.ok) return null;
            const json = await res.json();
            if (!json.success || !json.data) return null;
            const d = json.data;
            const priceInfo = d.priceInfo || d;
            const ltp = parseFloat(priceInfo.lastPrice ?? priceInfo.ltp ?? priceInfo.closePrice) || null;
            const prevClose = parseFloat(priceInfo.previousClose ?? priceInfo.closePrice) || ltp;
            const change = ltp != null && prevClose ? ltp - prevClose : null;
            const changePct = change != null && prevClose ? (change / prevClose) * 100 : null;
            if (ltp != null) results.push({ symbol: sym, trading_symbol: sym, ltp, change: change ?? 0, changePct: changePct ?? 0, day_change: change, day_change_perc: changePct });
        } catch { /* skip */ }
    }));
    return results;
}

export async function getLtp(symbols = ['NIFTY'], type = 'stocks') {
    const list = Array.isArray(symbols) ? symbols : [symbols];
    const ltpCk = `ltp:${list.join(',')}:${type}`;
    const cached = _sGet(ltpCk);
    if (cached) return cached;
    let result;
    if (_growwEnabled) {
        const { data: gwData, live: gwLive } = await fetchProxy(
            `/api/ltp?symbols=${list.join(',')}&type=${type}`,
            []
        );
        const gwArr = Array.isArray(gwData) ? gwData : (gwData ? [gwData] : []);
        const missing = list.filter(symbol => !gwArr.some(item => isSameSymbol(item, symbol)));
        const nseData = missing.length > 0 ? await getNseLtpBatch(missing) : [];
        result = {
            data: orderLtpResults(list, gwArr, nseData),
            live: gwLive || nseData.length > 0,
        };
    } else {
        // NSE first (always)
        const nseData = await getNseLtpBatch(list);
        const missing = list.filter(s => !nseData.some(d => (d.symbol || d.trading_symbol || '').toUpperCase() === s.toUpperCase()));
        if (missing.length === 0 && nseData.length > 0) {
            result = { data: nseData, live: true };
        } else if (_growwEnabled && missing.length > 0) {
            // Groww fallback (admin only) for missing symbols
            const { data: gwData, live } = await fetchProxy(
                `/api/ltp?symbols=${missing.join(',')}&type=${type}`,
                null
            );
            const gwArr = Array.isArray(gwData) ? gwData : (gwData ? [gwData] : []);
            result = { data: [...nseData, ...gwArr], live: live || nseData.length > 0 };
        } else {
            result = { data: nseData, live: nseData.length > 0 };
        }
    }
    if (result.live) _sSet(ltpCk, result, 30000); // 30s TTL — prices change frequently
    return result;
}

// ─── Technicals (Groww MCP primary, Yahoo Finance fallback — handled by proxy) ──
// Fetches daily OHLC candles and computes RSI/MACD/ADX etc. server-side.
export async function getYahooTechnicals(symbol, exchange = 'NSE') {
    const ck = `yahoo:${symbol.toUpperCase()}:${exchange}`;
    const cached = _sGet(ck);
    try {
        const res = await fetch(
            `/api/etf-technicals?symbol=${encodeURIComponent(symbol)}&exchange=${exchange}&days=130`,
            { signal: AbortSignal.timeout(15000) }
        );
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        if (json.success && json.indicators) {
            const result = { live: true, indicators: json.indicators, lastClose: json.lastClose, candleData: json.candleData || [], source: json.source || 'groww' };
            _sSet(ck, result, 300000);
            return result;
        }
        throw new Error(json.error || 'No indicators returned');
    } catch (e) {
        console.warn(`[GrowwService] Technicals failed for ${symbol}:`, e.message);
        if (cached) return { ...cached, live: false };
        return { live: false, indicators: null, candleData: [], source: null };
    }
}
// Backward compat alias
export const getEtfTechnicals = getYahooTechnicals;


// ─── Fundamentals ─────────────────────────────────────────────────────────────
export async function getFundamentals(symbol) {
    const ck = `fund:${symbol.toUpperCase()}`;
    const cached = _sGet(ck);
    const { data, live } = await fetchProxy(
        `/api/fundamentals?symbol=${encodeURIComponent(symbol)}`,
        null
    );

    if (live && data?.stats) {
        const result = {
            live: true,
            companyName: data.companyName || symbol,
            symbol: symbol.toUpperCase(),
            exchange: 'NSE',
            sector: '',
            stats: data.stats,
        };
        _sSet(ck, result, 300000);
        return result;
    }

    if (cached) return cached;
    const s = sampleFundamentalData[symbol.toUpperCase()] || sampleFundamentalData['RELIANCE'];
    return { live: false, ...s };
}

// ─── Technicals ───────────────────────────────────────────────────────────────
export async function getTechnicals(symbol, days = 60, exchange = 'NSE') {
    const ck = `tech:${symbol.toUpperCase()}:${days}:${exchange}`;
    const cached = _sGet(ck);
    if (cached) return cached;
    const { data, live } = await fetchProxy(
        `/api/technicals?symbol=${encodeURIComponent(symbol)}&days=${days}&exchange=${exchange}`,
        null
    );

    if (live && Array.isArray(data) && data.length > 0) {
        const result = { live: true, indicators: data };
        _sSet(ck, result, 120000); // 2min TTL
        return result;
    }

    const sample = sampleTechnicalData[symbol.toUpperCase()] || sampleTechnicalData['RELIANCE'];
    return { live: false, indicators: sample };
}

// ─── Patterns ─────────────────────────────────────────────────────────────────
export async function getPatterns(symbol, days = 30) {
    const ck = `pat:${symbol.toUpperCase()}:${days}`;
    const cached = _sGet(ck);
    if (cached) return cached;
    const { data, live } = await fetchProxy(
        `/api/patterns?symbol=${encodeURIComponent(symbol)}&days=${days}`,
        null
    );

    if (live && Array.isArray(data)) {
        const result = { live: true, patterns: data };
        _sSet(ck, result, 300000); // 5min TTL
        return result;
    }

    const sample = samplePatternData[symbol.toUpperCase()] || samplePatternData['RELIANCE'];
    return { live: false, patterns: sample };
}

// ─── Market Movers ────────────────────────────────────────────────────────────
export async function getMarketMovers() {
    const { data, live } = await fetchProxy(
        `/api/movers?filters=TOP_GAINERS,TOP_LOSERS,VOLUME_SHOCKERS`,
        null
    );

    if (live && data) {
        const { gainers = [], losers = [], volumeShockers = [] } = data;
        if (gainers.length > 0 || losers.length > 0) {
            return { live: true, gainers, losers, volumeShockers };
        }
    }

    return { live: false, ...sampleMarketMovers };
}

// ─── Search (with in-memory cache for fast partial matching) ────────────────
const _searchCache = new Map(); // key → { ts, data }
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

export async function searchStocks(query, type = 'all') {
    if (!query || query.length < 2) return [];
    const sourceKey = _growwEnabled ? 'groww' : 'public';
    const key = `${sourceKey}:${type}:${query.toLowerCase().trim()}`;

    const cached = _searchCache.get(key);
    if (cached && Date.now() - cached.ts < CACHE_TTL) return cached.data;

    let results = [];

    if (_growwEnabled) {
        results = await fetchGrowwSearch(query, type);
        if (results.length === 0) {
            results = await fetchNseSearch(query);
        }
    } else {
        results = await fetchNseSearch(query);
    }

    // Client-side type filter — NSE search returns all types regardless of filter
    if (type !== 'all' && results.length > 0) {
        const filtered = results.filter(r => (r.type || '').toLowerCase() === type.toLowerCase());
        if (filtered.length > 0) results = filtered;
    }

    _searchCache.set(key, { ts: Date.now(), data: results });
    if (_searchCache.size > 30) _searchCache.delete(_searchCache.keys().next().value);

    return results;
}

// ─── NSE ETF iNAV info ───────────────────────────────────────────────────────
export async function getNseEtfInfo(symbol) {
    const ck = `etf:${symbol.toUpperCase()}`;
    const cached = _sGet(ck);
    try {
        const res = await fetch(`/api/nse/etf?symbol=${encodeURIComponent(symbol.toUpperCase())}`, {
            signal: AbortSignal.timeout(8000),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        if (!json.success || !json.data) throw new Error('no data');
        _sSet(ck, json.data, 300000);
        return json.data;
    } catch {
        return cached || null;
    }
}

export async function getNseInav(symbol) {
    const ck = `inav:${symbol.toUpperCase()}`;
    const cached = _sGet(ck);
    try {
        const res = await fetch(`/api/inav?symbol=${encodeURIComponent(symbol.toUpperCase())}`, {
            signal: AbortSignal.timeout(8000),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        if (!json.success || !json.inav) throw new Error('no inav');
        _sSet(ck, json.inav, 60000);
        return json.inav;
    } catch {
        return cached || null;
    }
}

// ─── Stock News ──────────────────────────────────────────────────────────────
export async function getStockNews(symbol, name = '') {
    const ck = `news:${symbol.toUpperCase()}`;
    const cached = _sGet(ck);
    if (cached) return cached;
    try {
        const params = new URLSearchParams({ symbol: symbol.toUpperCase() });
        if (name) params.set('name', name);
        const res = await fetch(`/api/news?${params}`, { signal: AbortSignal.timeout(10000) });
        if (!res.ok) return { data: [], source: null };
        const json = await res.json();
        const result = { data: json.data || [], source: json.source || null };
        if (result.data.length > 0) _sSet(ck, result, 300000); // 5min TTL
        return result;
    } catch {
        return cached || { data: [], source: null };
    }
}

// ─── NSE India Live Quote ──────────────────────────────────────────────────────
// Uses the NSE quote-equity API via proxy (handles session cookies server-side).
export async function getNseQuote(symbol) {
    const ck = `quote:${symbol.toUpperCase()}`;
    const cached = _sGet(ck);
    try {
        const res = await fetch(`/api/nse/quote?symbol=${encodeURIComponent(symbol.toUpperCase())}`, {
            signal: AbortSignal.timeout(8000),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        if (!json.success || !json.data) throw new Error('no data');
        const result = { ...json.data, live: true, source: 'NSE' };
        _sSet(ck, result, 120000);
        return result;
    } catch {
        return cached || null;
    }
}

// ─── NSE Index Info (P/E, P/B, Div Yield, Advance/Decline) ──────────────────
export async function getNseIndexInfo(symbol) {
    const ck = `idxInfo:${symbol.toUpperCase()}`;
    const cached = _sGet(ck);
    try {
        const res = await fetch(`/api/nse/index-info?symbol=${encodeURIComponent(symbol.toUpperCase())}`, {
            signal: AbortSignal.timeout(15000),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        if (!json.success || !json.data) throw new Error('no data');
        _sSet(ck, json.data, 300000);
        return json.data;
    } catch {
        return cached || null;
    }
}

// ─── NSE Index Constituents ─────────────────────────────────────────────────
export async function getNseIndexConstituents(symbol) {
    const ck = `idxConst:${symbol.toUpperCase()}`;
    const cached = _sGet(ck);
    try {
        const res = await fetch(`/api/nse/index-constituents?symbol=${encodeURIComponent(symbol.toUpperCase())}`, {
            signal: AbortSignal.timeout(15000),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        if (!json.success || !json.data) throw new Error('no data');
        _sSet(ck, json.data, 300000);
        return json.data;
    } catch {
        return cached || [];
    }
}

// ─── NSE Trade Info (market depth, delivery%, volatility) ───────────────────
export async function getNseTradeInfo(symbol) {
    const ck = `trade:${symbol.toUpperCase()}`;
    const cached = _sGet(ck);
    try {
        const res = await fetch(`/api/nse/trade-info?symbol=${encodeURIComponent(symbol.toUpperCase())}`, {
            signal: AbortSignal.timeout(10000),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        if (!json.success || !json.data) throw new Error('no data');
        _sSet(ck, json.data, 300000);
        return json.data;
    } catch {
        return cached || null;
    }
}

// ─── NSE Corporate Info (announcements, dividends, results, shareholding) ───
export async function getNseCorporateInfo(symbol) {
    const ck = `corp:${symbol.toUpperCase()}`;
    const cached = _sGet(ck);
    try {
        const res = await fetch(`/api/nse/corporate-info?symbol=${encodeURIComponent(symbol.toUpperCase())}`, {
            signal: AbortSignal.timeout(10000),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        if (!json.success || !json.data) throw new Error('no data');
        _sSet(ck, json.data, 600000);
        return json.data;
    } catch {
        return cached || null;
    }
}

// ─── NSE Market Status (open/close, Gift Nifty) ────────────────────────────
export async function getNseMarketStatus() {
    const ck = 'mktStatus';
    const cached = _sGet(ck);
    if (cached) return cached;
    try {
        const res = await fetch('/api/nse/market-status', {
            signal: AbortSignal.timeout(8000),
        });
        if (!res.ok) return cached || null;
        const json = await res.json();
        if (!json.success || !json.data) return cached || null;
        _sSet(ck, json.data, 60000); // 1min TTL
        return json.data;
    } catch {
        return cached || null;
    }
}

// ─── NSE Option Chain (index or equity) ──────────────────────────────────────
export async function getNseOptionChain(symbol, type = 'index') {
    try {
        const res = await fetch(`/api/nse/option-chain?symbol=${encodeURIComponent(symbol.toUpperCase())}&type=${type}`, {
            signal: AbortSignal.timeout(15000),
        });
        if (!res.ok) return null;
        const json = await res.json();
        if (!json.success || !json.data) return null;
        return json.data;
    } catch {
        return null;
    }
}

// ─── NSE Pre-Open Market Data ───────────────────────────────────────────────
export async function getNsePreOpenData() {
    try {
        const res = await fetch('/api/nse/pre-open', {
            signal: AbortSignal.timeout(10000),
        });
        if (!res.ok) return [];
        const json = await res.json();
        if (!json.success || !json.data) return [];
        return json.data;
    } catch {
        return [];
    }
}

// ─── NSE Gainers & Losers by Index ──────────────────────────────────────────
export async function getNseGainersLosers(index = 'NIFTY 50') {
    try {
        const res = await fetch(`/api/nse/gainers-losers?index=${encodeURIComponent(index)}`, {
            signal: AbortSignal.timeout(10000),
        });
        if (!res.ok) return null;
        const json = await res.json();
        if (!json.success || !json.data) return null;
        return json.data;
    } catch {
        return null;
    }
}
