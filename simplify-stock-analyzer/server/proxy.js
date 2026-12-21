/**
 * Groww MCP Proxy Server — ALL TOOLS ENABLED
 * 
 * Spawns mcp-remote (same as mcp_config.json), communicates over stdio,
 * exposes clean REST JSON to the React frontend.
 * 
 * Tools NOT proxied (not needed for analysis app):
 *   place_order, modify_order, cancel_order (users trade in Groww app)
 * 
 * Run: node server/proxy.js  →  http://localhost:3001
 */

import express from 'express';
import cors from 'cors';
import compression from 'compression';
import { spawn } from 'child_process';
import { createInterface } from 'readline';
import { randomUUID } from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { OAuth2Client } from 'google-auth-library';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3001;
app.use(cors());
app.use(compression());
app.use(express.json());

// ─── Google OAuth Config (loaded from .env via --env-file) ───────────────────
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET;
const oauthClient = GOOGLE_CLIENT_ID ? new OAuth2Client(GOOGLE_CLIENT_ID) : null;

if (!GOOGLE_CLIENT_ID) {
    console.warn('⚠️  GOOGLE_CLIENT_ID not set — /api/auth/verify will be unavailable');
}

// ─── Multi-layer Cache (TTL + stale-while-revalidate + versioning + stats) ───
const _cache = new Map();
let _cacheVersion = 0;
const _cacheStats = { hits: 0, misses: 0, staleHits: 0, sets: 0, evictions: 0 };

function cacheGet(key) {
    const entry = _cache.get(key);
    if (!entry) { _cacheStats.misses++; return null; }
    if (Date.now() > entry.expiry) {
        // Return stale data if within 5× TTL (stale-while-revalidate)
        if (Date.now() < entry.expiry + (entry.ttl || 60000) * 4) {
            _cacheStats.staleHits++;
            return entry.data;
        }
        _cache.delete(key); _cacheStats.misses++; return null;
    }
    _cacheStats.hits++;
    entry.accessCount = (entry.accessCount || 0) + 1;
    entry.lastAccess = Date.now();
    return entry.data;
}
// Returns data even if expired (for fallback on failure)
function cacheGetStale(key) {
    const entry = _cache.get(key);
    if (entry) { _cacheStats.staleHits++; return entry.data; }
    return null;
}
function cacheSet(key, data, ttlMs = 60000) {
    _cacheVersion++;
    _cacheStats.sets++;
    const now = Date.now();
    _cache.set(key, { data, expiry: now + ttlMs, ttl: ttlMs, ver: _cacheVersion, createdAt: now, accessCount: 0, lastAccess: now });
    // Prune cache: evict expired + LRU beyond 800 entries
    if (_cache.size > 800) {
        const entries = [..._cache.entries()].sort((a, b) => a[1].lastAccess - b[1].lastAccess);
        for (const [k, v] of entries) {
            if (_cache.size <= 500) break;
            _cache.delete(k);
            _cacheStats.evictions++;
        }
    }
}
function cacheGetMeta(key) {
    const entry = _cache.get(key);
    if (!entry) return null;
    return { ver: entry.ver, createdAt: entry.createdAt, expiry: entry.expiry, ttl: entry.ttl, accessCount: entry.accessCount, stale: Date.now() > entry.expiry };
}

// ─── Smart TTL (market-hours-aware) ──────────────────────────────────────────
// Indian market hours: 9:15 AM – 3:30 PM IST (UTC+5:30), Mon–Fri
// Pre-market: 9:00 AM – 9:15 AM IST
// After hours: data is stale, extend TTLs aggressively to save API calls
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

function getISTTime() {
    const now = new Date();
    const utcMs = now.getTime() + now.getTimezoneOffset() * 60000;
    const istDate = new Date(utcMs + IST_OFFSET_MS);
    return {
        hours: istDate.getHours(),
        minutes: istDate.getMinutes(),
        day: istDate.getDay(), // 0=Sun, 6=Sat
        totalMinutes: istDate.getHours() * 60 + istDate.getMinutes(),
    };
}

// NSE holidays 2026 (known dates — update annually)
const NSE_HOLIDAYS_2026 = new Set([
    '2026-01-26', '2026-03-10', '2026-03-17', '2026-03-30', '2026-03-31',
    '2026-04-03', '2026-04-14', '2026-05-01', '2026-06-25', '2026-07-07',
    '2026-08-15', '2026-08-17', '2026-10-02', '2026-10-20', '2026-10-21',
    '2026-10-23', '2026-11-04', '2026-11-09', '2026-12-25',
]);

function isMarketHoliday() {
    const now = new Date();
    const utcMs = now.getTime() + now.getTimezoneOffset() * 60000;
    const ist = new Date(utcMs + IST_OFFSET_MS);
    const dateStr = ist.toISOString().slice(0, 10);
    return NSE_HOLIDAYS_2026.has(dateStr);
}

/**
 * getSmartTTL(baseTTL) — Returns an adjusted TTL based on market hours.
 *
 * During market hours (9:00–15:45 IST, Mon–Fri, non-holiday): returns baseTTL as-is.
 * Pre-market (7:00–9:00 IST): 2× baseTTL (some pre-open data changes, but slowly).
 * Post-market buffer (15:30–16:30 IST): 3× baseTTL (closing auction, final prints).
 * Evening (16:30–23:59 IST): 10× baseTTL (data frozen until next day).
 * Night/early morning (00:00–7:00 IST): 10× baseTTL.
 * Weekends & holidays: 6 hours (data won't change).
 *
 * @param {number} baseTTL — TTL in ms during market hours (e.g. 60000 = 60s)
 * @returns {number} — Adjusted TTL in ms
 */
function getSmartTTL(baseTTL) {
    const { totalMinutes, day } = getISTTime();

    // Weekends (Sat=6, Sun=0) or holidays → 6 hours
    if (day === 0 || day === 6 || isMarketHoliday()) {
        return Math.max(baseTTL, 6 * 60 * 60 * 1000);
    }

    const MARKET_OPEN   = 9 * 60;          // 9:00 AM
    const MARKET_PRE    = 9 * 60 + 15;     // 9:15 AM
    const MARKET_CLOSE  = 15 * 60 + 30;    // 3:30 PM
    const POST_BUFFER   = 16 * 60 + 30;    // 4:30 PM (closing auction window)
    const EARLY_MORNING = 7 * 60;          // 7:00 AM

    // Night / early morning (midnight–7 AM): 10× or min 30 min
    if (totalMinutes < EARLY_MORNING) {
        return Math.max(baseTTL * 10, 30 * 60 * 1000);
    }

    // Pre-market (7:00–9:00 IST): 2× (some pre-open data flows in)
    if (totalMinutes >= EARLY_MORNING && totalMinutes < MARKET_OPEN) {
        return baseTTL * 2;
    }

    // Pre-open session (9:00–9:15 IST): 1× (pre-open data changes rapidly)
    if (totalMinutes >= MARKET_OPEN && totalMinutes < MARKET_PRE) {
        return baseTTL;
    }

    // Market hours (9:15–15:30 IST): base TTL
    if (totalMinutes >= MARKET_PRE && totalMinutes <= MARKET_CLOSE) {
        return baseTTL;
    }

    // Post-market buffer (15:30–16:30 IST): 3× (closing auction, final prints settle)
    if (totalMinutes > MARKET_CLOSE && totalMinutes <= POST_BUFFER) {
        return baseTTL * 3;
    }

    // Evening (16:30–midnight): 10× or min 30 min
    return Math.max(baseTTL * 10, 30 * 60 * 1000);
}

// ─── Request Coalescing (dedup in-flight requests) ───────────────────────────
// If the same cache key is already being fetched, new callers await the same
// Promise instead of firing duplicate API calls.
const _inflight = new Map(); // key → Promise

/**
 * coalescedFetch(key, fetchFn) — Deduplicates concurrent requests for the same key.
 * If a request for `key` is already in-flight, returns the existing Promise.
 * Otherwise, starts a new fetch and shares the result with all concurrent callers.
 *
 * @param {string} key — Cache key (used for dedup grouping)
 * @param {() => Promise<T>} fetchFn — The actual fetch function
 * @returns {Promise<T>}
 */
function coalescedFetch(key, fetchFn) {
    if (_inflight.has(key)) {
        return _inflight.get(key);
    }
    const promise = fetchFn().finally(() => {
        _inflight.delete(key);
    });
    _inflight.set(key, promise);
    return promise;
}

// ─── File-based Cache Persistence ────────────────────────────────────────────
// Saves non-expired cache entries to disk on shutdown, restores on startup
// to avoid cold-start API hammering after restarts.
const CACHE_SNAPSHOT_PATH = path.join(__dirname, '.cache-snapshot.json');
let _snapshotRestoredCount = 0;
let _snapshotRestoredAt = null;

/**
 * saveCacheSnapshot() — Serializes non-expired cache entries to disk.
 * Called on SIGTERM/SIGINT for graceful shutdown.
 */
function saveCacheSnapshot() {
    try {
        const now = Date.now();
        const entries = [];
        for (const [key, entry] of _cache.entries()) {
            // Only persist entries that haven't fully expired (within stale-while-revalidate window)
            if (now < entry.expiry + (entry.ttl || 60000) * 4) {
                entries.push({ key, data: entry.data, expiry: entry.expiry, ttl: entry.ttl, ver: entry.ver, createdAt: entry.createdAt });
            }
        }
        writeFileSync(CACHE_SNAPSHOT_PATH, JSON.stringify({ savedAt: now, count: entries.length, entries }), 'utf-8');
        console.log(`💾 Cache snapshot saved: ${entries.length} entries → ${CACHE_SNAPSHOT_PATH}`);
    } catch (e) {
        console.error(`⚠️  Cache snapshot save failed: ${e.message}`);
    }
}

/**
 * restoreCacheSnapshot() — Restores cache entries from disk if snapshot exists
 * and entries are still within their TTL or stale-while-revalidate window.
 */
function restoreCacheSnapshot() {
    try {
        if (!existsSync(CACHE_SNAPSHOT_PATH)) return;
        const raw = readFileSync(CACHE_SNAPSHOT_PATH, 'utf-8');
        const snapshot = JSON.parse(raw);
        const now = Date.now();
        let restored = 0;
        for (const entry of (snapshot.entries || [])) {
            // Restore if still within stale-while-revalidate window (expiry + 4× TTL)
            if (now < entry.expiry + (entry.ttl || 60000) * 4) {
                _cache.set(entry.key, {
                    data: entry.data,
                    expiry: entry.expiry,
                    ttl: entry.ttl,
                    ver: entry.ver || 0,
                    createdAt: entry.createdAt || now,
                    accessCount: 0,
                    lastAccess: now,
                });
                restored++;
            }
        }
        _snapshotRestoredCount = restored;
        _snapshotRestoredAt = new Date().toISOString();
        console.log(`📂 Cache snapshot restored: ${restored}/${snapshot.count || 0} entries from ${CACHE_SNAPSHOT_PATH} (saved ${Math.round((now - snapshot.savedAt) / 1000)}s ago)`);
    } catch (e) {
        console.warn(`⚠️  Cache snapshot restore failed: ${e.message}`);
    }
}

// Graceful shutdown: save cache snapshot before exiting
function gracefulShutdown(signal) {
    console.log(`\n🛑 ${signal} received — saving cache snapshot…`);
    saveCacheSnapshot();
    process.exit(0);
}
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

// ─── Circuit Breaker (per external API provider) ─────────────────────────────
class CircuitBreaker {
    constructor(name, { threshold = 5, cooldownMs = 30000 } = {}) {
        this.name = name;
        this.state = 'CLOSED';    // CLOSED | OPEN | HALF_OPEN
        this.failures = 0;
        this.threshold = threshold;
        this.cooldownMs = cooldownMs;
        this.openedAt = null;
        this.totalCalls = 0;
        this.totalFailures = 0;
    }
    async execute(fn, fallback) {
        this.totalCalls++;
        if (this.state === 'OPEN') {
            if (Date.now() - this.openedAt > this.cooldownMs) {
                this.state = 'HALF_OPEN';
                console.log(`[CircuitBreaker:${this.name}] HALF_OPEN — probing…`);
            } else {
                console.log(`[CircuitBreaker:${this.name}] OPEN — using fallback`);
                return fallback();
            }
        }
        try {
            const result = await fn();
            this._onSuccess();
            return result;
        } catch (err) {
            this._onFailure(err);
            return fallback();
        }
    }
    _onSuccess() { this.failures = 0; this.state = 'CLOSED'; }
    _onFailure(err) {
        this.failures++;
        this.totalFailures++;
        console.log(`[CircuitBreaker:${this.name}] Failure ${this.failures}/${this.threshold}: ${err.message}`);
        if (this.failures >= this.threshold) {
            this.state = 'OPEN';
            this.openedAt = Date.now();
            console.log(`[CircuitBreaker:${this.name}] → OPEN (cooldown ${this.cooldownMs / 1000}s)`);
        }
    }
    status() { return { name: this.name, state: this.state, failures: this.failures, totalCalls: this.totalCalls, totalFailures: this.totalFailures }; }
}

const nseBreaker   = new CircuitBreaker('NSE',   { threshold: 5, cooldownMs: 30000 });
const yahooBreaker = new CircuitBreaker('Yahoo', { threshold: 4, cooldownMs: 20000 });
const bseBreaker   = new CircuitBreaker('BSE',   { threshold: 4, cooldownMs: 25000 });

// ─── Rate Limiter (token-bucket per provider) ────────────────────────────────
class RateLimiter {
    constructor(name, perSecond, perMinute) {
        this.name = name;
        this.perSecond = perSecond;
        this.perMinute = perMinute;
        this._secTokens = perSecond;
        this._minTokens = perMinute;
        this._secTimer = setInterval(() => { this._secTokens = Math.min(this._secTokens + perSecond, perSecond * 2); }, 1000);
        this._minTimer = setInterval(() => { this._minTokens = Math.min(this._minTokens + perMinute, perMinute); }, 60000);
        this.rejected = 0;
    }
    canProceed() {
        if (this._secTokens > 0 && this._minTokens > 0) {
            this._secTokens--;
            this._minTokens--;
            return true;
        }
        this.rejected++;
        return false;
    }
    status() { return { name: this.name, secTokens: this._secTokens, minTokens: this._minTokens, rejected: this.rejected }; }
}

const nseLimiter    = new RateLimiter('NSE',    5, 200);
const yahooLimiter  = new RateLimiter('Yahoo', 10, 400);
const bseLimiter    = new RateLimiter('BSE',    5, 150);

// ─── Background Refresh (hot symbols) ────────────────────────────────────────
const _symbolPopularity = new Map();   // symbol → access count
const _bgRefreshEnabled = true;

function trackSymbolAccess(symbol) {
    if (!symbol) return;
    const upper = symbol.toUpperCase();
    _symbolPopularity.set(upper, (_symbolPopularity.get(upper) || 0) + 1);
}

function getHotSymbols(topN = 30) {
    return [..._symbolPopularity.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, topN)
        .map(([sym]) => sym);
}

// Background refresh loop — refreshes hot quote symbols every 60s
let _bgTimer = null;
function startBackgroundRefresh() {
    if (_bgTimer) return;
    _bgTimer = setInterval(async () => {
        if (!_bgRefreshEnabled) return;
        const hotSymbols = getHotSymbols(20);
        if (hotSymbols.length === 0) return;
        console.log(`[BgRefresh] Refreshing ${hotSymbols.length} hot symbols: ${hotSymbols.slice(0, 5).join(',')}…`);
        for (const sym of hotSymbols) {
            const ck = `nse_quote_${sym}`;
            const meta = cacheGetMeta(ck);
            // Only refresh if cache is expired or about to expire (within 15s)
            if (meta && !meta.stale && (meta.expiry - Date.now()) > 15000) continue;
            try {
                if (!nseLimiter.canProceed()) { console.log(`[BgRefresh] Rate limited, stopping`); break; }
                const data = await nseGet(`/api/quote-equity?symbol=${encodeURIComponent(sym)}`);
                const p = data.priceInfo || {};
                const trade = data.marketDeptOrderBook?.tradeInfo || {};
                const company = data.info || {};
                const quote = {
                    symbol: sym,
                    companyName: company.companyName || sym,
                    isin: company.isin || '',
                    sector: company.sector || '',
                    industry: company.industry || '',
                    ltp: p.lastPrice ?? 0,
                    open: p.open ?? 0,
                    high: p.intraDayHighLow?.max ?? p.weekHighLow?.max ?? 0,
                    low: p.intraDayHighLow?.min ?? p.weekHighLow?.min ?? 0,
                    prevClose: p.previousClose ?? 0,
                    change: p.change ?? 0,
                    changePct: p.pChange ?? 0,
                    vwap: p.vwap ?? 0,
                    week52High: p.weekHighLow?.max ?? 0,
                    week52Low: p.weekHighLow?.min ?? 0,
                    volume: trade.totalTradedVolume ?? 0,
                    deliveryVolume: trade.deliveryQuantity ?? 0,
                    deliveryPct: trade.deliveryToTradedQuantity ?? 0,
                };
                cacheSet(ck, quote, getSmartTTL(60000));
            } catch (e) {
                console.log(`[BgRefresh] Failed ${sym}: ${e.message}`);
            }
            // Small delay between requests to avoid hammering NSE
            await new Promise(r => setTimeout(r, 500));
        }
    }, 60000);
    console.log('🔄 Background refresh started (hot symbols every 60s)');
}

// ─── Cache monitoring endpoint ───────────────────────────────────────────────
app.get('/api/cache-stats', (_req, res) => {
    const hitRate = (_cacheStats.hits + _cacheStats.staleHits + _cacheStats.misses) > 0
        ? ((_cacheStats.hits + _cacheStats.staleHits) / (_cacheStats.hits + _cacheStats.staleHits + _cacheStats.misses) * 100).toFixed(1)
        : '0.0';
    const ist = getISTTime();
    res.json({
        cache: { size: _cache.size, version: _cacheVersion, hitRate: `${hitRate}%`, ..._cacheStats },
        smartTTL: {
            sample60s: getSmartTTL(60000),
            currentIST: `${String(ist.hours).padStart(2, '0')}:${String(ist.minutes).padStart(2, '0')}`,
            dayOfWeek: ist.day,
            isHoliday: isMarketHoliday(),
        },
        coalescing: { inflightKeys: _inflight.size },
        persistence: {
            snapshotPath: CACHE_SNAPSHOT_PATH,
            restoredCount: _snapshotRestoredCount,
            restoredAt: _snapshotRestoredAt,
        },
        circuitBreakers: { nse: nseBreaker.status(), yahoo: yahooBreaker.status(), bse: bseBreaker.status() },
        rateLimiters: { nse: nseLimiter.status(), yahoo: yahooLimiter.status(), bse: bseLimiter.status() },
        hotSymbols: getHotSymbols(10),
        uptime: Math.floor(process.uptime()),
    });
});

// ─── BSE India API ────────────────────────────────────────────────────────────
const BSE_INDEX_CODES = {
    'SENSEX': '16', 'BSE SENSEX': '16', 'S&P BSE SENSEX': '16',
    'BANKEX': '90', 'BSE BANKEX': '90', 'S&P BSE BANKEX': '90',
};

const BSE_HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
    'Accept': 'application/json, text/plain, */*',
    'Accept-Language': 'en-US,en;q=0.9',
    'Referer': 'https://www.bseindia.com/',
    'Origin': 'https://www.bseindia.com',
};

async function fetchBseIndex(indexCode) {
    const cacheKey = `bse_index_${indexCode}`;
    const cached = cacheGet(cacheKey);
    if (cached) { console.log(`[BSE] Cache hit for index code ${indexCode}`); return cached; }

    return bseBreaker.execute(
        async () => {
            if (!bseLimiter.canProceed()) throw new Error('BSE rate limit exceeded');
            console.log(`[BSE] Fetching index code ${indexCode} from BSE India API...`);
            const url = `https://api.bseindia.com/BseIndiaAPI/api/Sensex/getSensexData?json=true&code=${indexCode}`;
            const resp = await fetch(url, {
                headers: BSE_HEADERS,
                signal: AbortSignal.timeout(10000),
            });
            if (!resp.ok) throw new Error(`BSE HTTP ${resp.status}`);
            const data = await resp.json();
            cacheSet(cacheKey, data, getSmartTTL(60000));
            console.log(`[BSE] Got data for code ${indexCode}: value=${data.currentvalue}`);
            return data;
        },
        () => {
            const stale = cacheGetStale(cacheKey);
            if (stale) { console.log(`[BSE] Using stale cache for ${indexCode}`); return stale; }
            throw new Error(`BSE unavailable for ${indexCode} (circuit open, no stale cache)`);
        }
    );
}

// ─── MCP stdio transport ──────────────────────────────────────────────────────
let mcpProcess = null;
let initialized = false;
let authUrl = null;
const pending = new Map();

function sendRaw(msg) {
    if (mcpProcess?.stdin?.writable) mcpProcess.stdin.write(JSON.stringify(msg) + '\n');
}

function callTool(name, args) {
    return new Promise((resolve, reject) => {
        if (!initialized) return reject(new Error('MCP not ready yet.'));
        const id = randomUUID();
        pending.set(id, { resolve, reject });
        sendRaw({ jsonrpc: '2.0', id, method: 'tools/call', params: { name, arguments: args } });
        setTimeout(() => {
            if (pending.has(id)) { pending.delete(id); reject(new Error(`Tool "${name}" timed out`)); }
        }, 30000);
    });
}

function parseResult(result) {
    if (!result) return null;
    const textBlock = result.content?.find?.(c => c.type === 'text');
    if (textBlock) { try { return JSON.parse(textBlock.text); } catch { return textBlock.text; } }
    return result;
}

function startMcp() {
    console.log('🔌 Spawning mcp-remote...');
    mcpProcess = spawn('npx', ['mcp-remote@0.1.18', 'https://mcp.groww.in/mcp', '52155'], {
        stdio: ['pipe', 'pipe', 'pipe'], shell: true,
    });
    const rl = createInterface({ input: mcpProcess.stdout });
    rl.on('line', (line) => {
        try {
            const msg = JSON.parse(line.trim());
            if (msg.id && pending.has(msg.id)) {
                const { resolve, reject } = pending.get(msg.id);
                pending.delete(msg.id);
                if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
                else resolve(msg.result);
            }
        } catch { }
    });
    mcpProcess.stderr.on('data', (d) => {
        const txt = d.toString();
        const match = txt.match(/https?:\/\/[^\s"]+/g);
        if (match) { authUrl = match[match.length - 1]; console.log('\n🔐 LOGIN:', authUrl, '\n'); }
    });
    mcpProcess.on('exit', () => {
        initialized = false; mcpProcess = null;
        setTimeout(startMcp, 3000);
    });
    sendRaw({
        jsonrpc: '2.0', id: 'init', method: 'initialize',
        params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'simplify-proxy', version: '1.0.0' } }
    });
    setTimeout(() => {
        sendRaw({ jsonrpc: '2.0', method: 'notifications/initialized', params: {} });
        initialized = true;
        console.log('✅ MCP ready — All Groww tools live!');
    }, 2500);
}

// ─── Normalizers ──────────────────────────────────────────────────────────────
function normalizeLtp(raw, sym) {
    const upper = sym.toUpperCase();

    // Shape 1: { result: { ltp_results: { 'NSE-SILVERBEES': { symbol, ltp, ... } } } }
    const ltpResults = raw?.result?.ltp_results || {};
    if (Object.keys(ltpResults).length > 0) {
        const match = Object.entries(ltpResults).find(([k, v]) => v?.symbol?.toUpperCase() === upper)
            || Object.entries(ltpResults).find(([k, v]) => k.toUpperCase().includes(upper));
        if (match) {
            const [, val] = match;
            return { symbol: val.symbol || upper, name: val.name || '', ltp: val.ltp, change: val.day_change, changePct: val.day_change_perc };
        }
    }

    // Shape 2: { result: [ { symbol, ltp, ... }, ... ] } or { result: { matches: [...] } }
    const resultArr = Array.isArray(raw?.result) ? raw.result
        : Array.isArray(raw?.result?.matches) ? raw.result.matches
            : Array.isArray(raw) ? raw
                : null;
    if (resultArr) {
        const match = resultArr.find(r => (r.symbol || r.trading_symbol || '').toUpperCase() === upper)
            || resultArr[0];
        if (match) {
            return {
                symbol: match.symbol || match.trading_symbol || upper,
                name: match.name || match.company_name || '',
                ltp: match.ltp ?? match.last_traded_price ?? 0,
                change: match.day_change ?? match.change ?? 0,
                changePct: match.day_change_perc ?? match.change_perc ?? 0,
            };
        }
    }

    return null;
}


// ─── BSE + Yahoo fundamentals helpers ───────────────────────────────────
function _fmtMarketCapCr(raw) {
    if (!raw) return null;
    const cr = raw / 1e7;
    if (cr >= 1e5) return `₹${(cr / 1e5).toFixed(2)}L Cr`;
    return `₹${Math.round(cr).toLocaleString('en-IN')}Cr`;
}

// BSE equity list — cached in memory (maps NSE symbol → BSE scrip code)
let _bseScripMap = null; // { 'ITC': '500875', ... }
let _bseScripMapExpiry = 0;

async function getBseScripCode(nseSymbol) {
    if (!_bseScripMap || Date.now() > _bseScripMapExpiry) {
        try {
            const r = await fetch(
                'https://api.bseindia.com/BseIndiaAPI/api/ListofScripData/w?Group=&Scripcode=&industry=&segment=Equity&status=Active&scripname=',
                { headers: { 'User-Agent': 'Mozilla/5.0', 'Referer': 'https://www.bseindia.com/' }, signal: AbortSignal.timeout(15000) }
            );
            if (r.ok) {
                const j = await r.json();
                const list = j?.Table || (Array.isArray(j) ? j : []);
                _bseScripMap = {};
                for (const s of list) {
                    if (s.scrip_id && s.SCRIP_CD) _bseScripMap[s.scrip_id.toUpperCase()] = s.SCRIP_CD;
                }
                _bseScripMapExpiry = Date.now() + 24 * 60 * 60 * 1000; // 24h
                console.log(`[bse-map] Loaded ${Object.keys(_bseScripMap).length} BSE scrip codes`);
            }
        } catch (e) { console.log(`[bse-map] Failed to load: ${e.message}`); }
    }
    return _bseScripMap?.[nseSymbol.toUpperCase()] || null;
}

async function fetchBseFundamentals(symbol) {
    const scripCode = await getBseScripCode(symbol);
    if (!scripCode) { console.log(`[bse-fundamentals] No scrip code for ${symbol}`); return null; }

    const url = `https://api.bseindia.com/BseIndiaAPI/api/ComHeader/w?quotetype=EQ&scripcode=${scripCode}&seriesid=`;
    const r = await fetch(url, {
        headers: { 'User-Agent': 'Mozilla/5.0', 'Referer': 'https://www.bseindia.com/', 'Accept': 'application/json' },
        signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) throw new Error(`BSE ComHeader HTTP ${r.status}`);
    const j = await r.json();
    if (!j?.SecurityId) return null;

    const num = (v) => { const n = parseFloat(v); return isNaN(n) || v === '-' ? null : n; };
    console.log(`[bse-fundamentals] OK for ${symbol} (${scripCode}): PE=${j.PE} EPS=${j.EPS}`);
    return {
        slug: symbol.toLowerCase(),
        companyName: j.SecurityId || symbol,
        stats: {
            marketCap:             null,          // not in this endpoint
            peRatio:               num(j.PE),
            pbRatio:               num(j.PB),
            roe:                   num(j.ROE),
            epsTtm:                num(j.EPS),
            dividendYieldInPercent: null,         // not in this endpoint
            bookValue:             null,
            debtToEquity:          null,
            operatingProfitMargin: num(j.OPM),
            netProfitMargin:       num(j.NPM),
            currentRatio:          null,
            evToEbitda:            null,
            priceToSales:          null,
            pegRatio:              null,
            roic:                  null,
            faceValue:             num(j.FaceVal),
        },
        _source: 'bse',
    };
}

async function enrichFromYahoo(symbol, data) {
    const CRITICAL = ['peRatio', 'pbRatio', 'epsTtm', 'debtToEquity', 'netProfitMargin'];
    const stats = data?.stats || {};
    const missing = CRITICAL.filter(f => stats[f] == null).length;
    if (missing < 3) return data; // Groww data is mostly complete, skip enrichment

    // Strategy 1: Yahoo quoteSummary via in.finance.yahoo.com crumb (full dataset)
    try {
        const yData = await fetchYahooFundamentals(symbol);
        if (yData) {
            const mergedStats = { ...yData.stats };
            for (const [k, v] of Object.entries(stats)) { if (v != null) mergedStats[k] = v; }
            return { ...data, stats: mergedStats, _enriched: 'yahoo' };
        }
    } catch (e) { console.log(`[enrich] Yahoo failed for ${symbol}: ${e.message}`); }

    // Strategy 2: BSE ComHeader (PE/EPS/FaceVal/OPM/NPM/PB/ROE — no auth needed)
    try {
        const bseData = await fetchBseFundamentals(symbol);
        if (bseData) {
            const mergedStats = { ...bseData.stats };
            for (const [k, v] of Object.entries(stats)) { if (v != null) mergedStats[k] = v; }
            return { ...data, stats: mergedStats, _enriched: 'bse' };
        }
    } catch (e) { console.log(`[enrich] BSE failed for ${symbol}: ${e.message}`); }

    return data;
}


// Yahoo crumb — required for quoteSummary since late 2024
let _yahooCrumb = null;
let _yahooCrumbExpiry = 0;
let _yahooCookies = '';

async function getYahooCrumb() {
    if (_yahooCrumb && Date.now() < _yahooCrumbExpiry) return { crumb: _yahooCrumb, cookies: _yahooCookies };
    try {
        // in.finance.yahoo.com is reachable (finance.yahoo.com is blocked by CDN from this server)
        const pageResp = await fetch('https://in.finance.yahoo.com/quote/RELIANCE.NS/', {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
                'Accept': 'text/html',
                'Accept-Language': 'en-IN,en;q=0.9',
            },
            signal: AbortSignal.timeout(10000),
            redirect: 'follow',
        });
        const rawCookies = pageResp.headers.getSetCookie ? pageResp.headers.getSetCookie() : [];
        _yahooCookies = rawCookies.map(c => c.split(';')[0]).join('; ');

        if (_yahooCookies) {
            const crumbResp = await fetch('https://query1.finance.yahoo.com/v1/test/getcrumb', {
                headers: {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                    'Cookie': _yahooCookies,
                    'Referer': 'https://in.finance.yahoo.com/',
                },
                signal: AbortSignal.timeout(6000),
            });
            if (crumbResp.ok) {
                _yahooCrumb = (await crumbResp.text()).trim();
                _yahooCrumbExpiry = Date.now() + 30 * 60 * 1000; // 30 min
                console.log(`[yahoo-crumb] ✅ Crumb obtained via in.finance.yahoo.com`);
            } else {
                console.log(`[yahoo-crumb] crumb fetch ${crumbResp.status}`);
            }
        }
    } catch (e) {
        console.log(`[yahoo-crumb] Failed: ${e.message}`);
    }
    return { crumb: _yahooCrumb, cookies: _yahooCookies };
}

async function fetchYahooFundamentals(symbol) {
    const sym = `${symbol.toUpperCase()}.NS`;
    const pct = (v) => v?.raw != null ? +(v.raw * 100).toFixed(2) : null;

    // ── Strategy 1: quoteSummary with crumb (full fundamentals) ──────────────
    try {
        const { crumb, cookies } = await getYahooCrumb();
        if (crumb) {
            const url = `https://query1.finance.yahoo.com/v10/finance/quoteSummary/${sym}?modules=summaryDetail,defaultKeyStatistics,financialData,price&crumb=${encodeURIComponent(crumb)}`;
            const resp = await fetch(url, {
                headers: {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                    'Accept': 'application/json',
                    'Cookie': cookies,
                },
                signal: AbortSignal.timeout(10000),
            });
            if (resp.ok) {
                const json = await resp.json();
                const q = json?.quoteSummary?.result?.[0];
                if (q) {
                    const sd = q.summaryDetail || {};
                    const ks = q.defaultKeyStatistics || {};
                    const fd = q.financialData || {};
                    const pr = q.price || {};
                    console.log(`[yahoo-fundamentals] quoteSummary OK for ${sym}`);
                    return {
                        slug: symbol.toLowerCase(),
                        companyName: pr.longName || pr.shortName || symbol,
                        stats: {
                            marketCap: _fmtMarketCapCr(pr.marketCap?.raw || sd.marketCap?.raw),
                            peRatio:   sd.trailingPE?.raw     ?? null,
                            pbRatio:   ks.priceToBook?.raw    ?? null,
                            roe:       pct(fd.returnOnEquity),
                            epsTtm:    ks.trailingEps?.raw    ?? null,
                            dividendYieldInPercent: sd.dividendYield?.raw != null ? +(sd.dividendYield.raw * 100).toFixed(2) : null,
                            bookValue:             ks.bookValue?.raw        ?? null,
                            debtToEquity:          fd.debtToEquity?.raw     ?? null,
                            operatingProfitMargin: pct(fd.operatingMargins),
                            netProfitMargin:       pct(fd.profitMargins),
                            currentRatio:          fd.currentRatio?.raw     ?? null,
                            evToEbitda:            ks.enterpriseToEbitda?.raw ?? null,
                            priceToSales:          ks.priceToSalesTrailing12Months?.raw ?? null,
                            pegRatio:              ks.pegRatio?.raw          ?? null,
                            roic:                  pct(fd.returnOnAssets),
                            faceValue:             null,
                        },
                        _source: 'yahoo-quoteSummary',
                    };
                }
            }
            if (resp.status === 401 || resp.status === 403) {
                // Crumb expired — invalidate so it's refreshed next time
                _yahooCrumb = null; _yahooCrumbExpiry = 0;
            }
            console.log(`[yahoo-fundamentals] quoteSummary ${resp.status} for ${sym}`);
        }
    } catch (e) {
        console.log(`[yahoo-fundamentals] quoteSummary failed for ${sym}: ${e.message}`);
    }

    // ── Strategy 2: v8 chart meta (always works, fewer fields) ───────────────
    if (!yahooLimiter.canProceed()) throw new Error('Yahoo rate limit');
    const chartUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${sym}?interval=1d&range=1mo&modules=price,summaryDetail`;
    const chartResp = await yahooBreaker.execute(
        async () => {
            const r = await fetch(chartUrl, {
                headers: { 'User-Agent': 'Mozilla/5.0', 'Accept': 'application/json' },
                signal: AbortSignal.timeout(10000),
            });
            if (!r.ok) throw new Error(`Yahoo chart ${r.status}`);
            return r;
        },
        () => { throw new Error('Yahoo circuit open'); }
    );
    const cj = await chartResp.json();
    const meta = cj?.chart?.result?.[0]?.meta || {};
    if (!meta.regularMarketPrice) throw new Error('Yahoo chart returned no meta');
    console.log(`[yahoo-fundamentals] v8 chart meta OK for ${sym}: PE=${meta.trailingPE}`);
    return {
        slug: symbol.toLowerCase(),
        companyName: meta.shortName || meta.longName || symbol,
        stats: {
            marketCap: _fmtMarketCapCr(meta.marketCap),
            peRatio:   meta.trailingPE    ?? null,
            pbRatio:   null,
            roe:       null,
            epsTtm:    meta.epsTrailingTwelveMonths ?? null,
            dividendYieldInPercent: meta.dividendYield != null ? +(meta.dividendYield * 100).toFixed(2) : null,
            bookValue:             null,
            debtToEquity:          null,
            operatingProfitMargin: null,
            netProfitMargin:       null,
            currentRatio:          null,
            evToEbitda:            null,
            priceToSales:          null,
            pegRatio:              null,
            roic:                  null,
            faceValue:             null,
        },
        _source: 'yahoo-chart',
    };
}

function normalizeFundamentals(raw, sym) {
    const content = raw?.result?.content || {};
    const slugs = Object.keys(content);
    if (!slugs.length) return null;
    const upper = sym.toUpperCase();
    const lowerSym = sym.toLowerCase().replace(/[^a-z0-9]/g, '');

    // Priority 1: slug that contains exact ticker as a whole word (e.g. 'bharat-electronics-limited' NOT matching 'belrise' for 'BEL')
    const exactWord = slugs.find(s => {
        const parts = s.split('-');
        return parts.some(p => p.toUpperCase() === upper);   // e.g. slug 'bel' or 'bel-corp'
    });
    if (exactWord) {
        const stats = content[exactWord]?.fundamentals_stats || {};
        const clean = {};
        for (const [k, v] of Object.entries(stats)) {
            clean[k] = typeof v === 'string' ? (parseFloat(v.replace(/[%₹,Cr]/g, '').trim()) || v) : v;
        }
        clean.marketCap = stats.marketCap;
        return { slug: exactWord, companyName: content[exactWord]?.companyName || exactWord.split('-').map(w => w[0]?.toUpperCase() + w.slice(1)).join(' '), stats: clean };
    }

    // Priority 2: first slug (Groww already ranked by relevance)
    const best = slugs[0];
    const stats = content[best]?.fundamentals_stats || {};
    const clean = {};
    for (const [k, v] of Object.entries(stats)) {
        clean[k] = typeof v === 'string' ? (parseFloat(v.replace(/[%₹,Cr]/g, '').trim()) || v) : v;
    }
    clean.marketCap = stats.marketCap;
    return { slug: best, companyName: content[best]?.companyName || best.split('-').map(w => w[0]?.toUpperCase() + w.slice(1)).join(' '), stats: clean };
}

function normalizeTechnicals(raw) {
    return raw?.result?.indicators || raw?.indicators || [];
}

function normalizePatterns(raw) {
    return (raw?.result?.patterns || raw?.patterns || []).filter(p => p.patterns);
}

function normalizeMovers(raw) {
    // Real shape: raw.result.data.TOP_GAINERS[].{ company:{nseScriptCode,companyName,imageUrl}, stats:{ltp,dayChange,dayChangePerc} }
    // Volume shockers: { companyName, ltp, close, volume, gsin }
    const src = raw?.result?.data || raw?.result || raw || {};

    const parseStocks = (list) => (list || []).slice(0, 6).map(s => ({
        symbol: s.company?.nseScriptCode || s.nseScriptCode || s.symbol || '',
        name: s.company?.companyName || s.companyName || s.name || '',
        ltp: s.stats?.ltp ?? s.ltp ?? 0,
        change: parseFloat(((s.stats?.dayChangePerc ?? s.dayChangePerc ?? 0)).toFixed(2)),
        logo: s.company?.imageUrl || null,
    })).filter(s => s.symbol);

    const parseVolume = (list) => (list || []).slice(0, 6).map(s => ({
        symbol: s.gsin || s.nseScriptCode || s.symbol || '',
        name: s.companyName || s.name || '',
        ltp: s.ltp ?? 0,
        change: (s.ltp && s.close) ? parseFloat(((s.ltp - s.close) / s.close * 100).toFixed(2)) : 0,
        volume: s.volume ? `${(s.volume / 1e7).toFixed(1)}Cr` : '',
    })).filter(s => s.name);

    return {
        gainers: parseStocks(src.TOP_GAINERS || []),
        losers: parseStocks(src.TOP_LOSERS || []),
        volumeShockers: parseVolume(src.VOLUME_SHOCKERS || []),
    };
}

function normalizeSearch(raw) {
    // search_stock_and_others_symbol returns array of stock objects
    const arr = raw?.result || raw;
    if (!Array.isArray(arr)) return [];
    return arr.slice(0, 10).map(s => ({
        symbol: s.nseScriptCode || s.symbol || s.trading_symbol || s.bseScriptCode || '',
        name: s.companyName || s.company_name || s.name || s.title || '',
        exchange: s.exchange || 'NSE',
        logo: s.imageUrl || null,
    })).filter(s => s.symbol);
}

// ─── Generic passthrough helper ───────────────────────────────────────────────
async function proxy(res, toolName, args) {
    try {
        const result = await callTool(toolName, args);
        res.json({ success: true, data: parseResult(result) });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
}

// ─── Staleness-aware JSON response helper ─────────────────────────────────────
function sendCachedJson(res, data, cacheKey, { stale = false, source = 'cache' } = {}) {
    const meta = cacheKey ? cacheGetMeta(cacheKey) : null;
    const ageMs = meta ? Date.now() - meta.createdAt : 0;
    res.set('X-Data-Source', source);
    if (meta) {
        res.set('X-Data-Timestamp', String(meta.createdAt));
        res.set('X-Data-Age-Ms', String(ageMs));
        res.set('X-Data-Version', String(meta.ver));
    }
    if (stale || (meta && meta.stale)) res.set('X-Data-Stale', 'true');
    res.set('Cache-Control', 'max-age=1, stale-while-revalidate=5');
    res.json({ success: true, data, _meta: { stale: stale || (meta?.stale ?? false), ageMs, source, ver: meta?.ver } });
}

// ─── Batch Quotes Endpoint (multi-symbol, single call) ───────────────────────
app.get('/api/batch-quotes', async (req, res) => {
    try {
        const symbols = (req.query.symbols || '').split(',').map(s => s.trim().toUpperCase()).filter(Boolean);
        if (symbols.length === 0) return res.status(400).json({ success: false, error: 'symbols required' });
        if (symbols.length > 50) return res.status(400).json({ success: false, error: 'Max 50 symbols per batch' });

        const results = {};
        const missing = [];

        // L1: Check cache for each symbol
        for (const sym of symbols) {
            trackSymbolAccess(sym);
            const ck = `nse_quote_${sym}`;
            const cached = cacheGet(ck);
            if (cached) {
                results[sym] = cached;
            } else {
                missing.push(sym);
            }
        }

        // L2: Fetch missing from NSE in parallel (with rate limiting)
        if (missing.length > 0) {
            const fetches = missing.map(async (sym) => {
                try {
                    const data = await nseGet(`/api/quote-equity?symbol=${encodeURIComponent(sym)}`);
                    const p = data.priceInfo || {};
                    const trade = data.marketDeptOrderBook?.tradeInfo || {};
                    const company = data.info || {};
                    const quote = {
                        symbol: sym,
                        companyName: company.companyName || sym,
                        ltp: p.lastPrice ?? 0,
                        open: p.open ?? 0,
                        high: p.intraDayHighLow?.max ?? 0,
                        low: p.intraDayHighLow?.min ?? 0,
                        prevClose: p.previousClose ?? 0,
                        change: p.change ?? 0,
                        changePct: p.pChange ?? 0,
                        volume: trade.totalTradedVolume ?? 0,
                    };
                    cacheSet(`nse_quote_${sym}`, quote, getSmartTTL(60000));
                    results[sym] = quote;
                } catch (e) {
                    // Stale fallback
                    const stale = cacheGetStale(`nse_quote_${sym}`);
                    if (stale) results[sym] = { ...stale, _stale: true };
                }
            });
            await Promise.allSettled(fetches);
        }

        const quotes = symbols.map(sym => results[sym] || null).filter(Boolean);
        res.set('Cache-Control', 'max-age=1, stale-while-revalidate=5');
        res.json({ success: true, data: quotes, cached: symbols.length - missing.length, fetched: missing.length });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});

// ─── REST Endpoints ───────────────────────────────────────────────────────────

// Health
app.get('/api/health', (req, res) =>
    res.json({ status: initialized ? 'ready' : 'initializing', authUrl }));

// ─── NSE India API (cookie-based session) ─────────────────────────────────────
// NSE requires a valid browser-like session (cookies) before API calls work.
// Strategy: hit the homepage once to collect Set-Cookie, reuse for 5 minutes.

const NSE_HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
    'Accept': 'application/json, text/plain, */*',
    'Accept-Language': 'en-US,en;q=0.9',
    'Accept-Encoding': 'gzip, deflate, br',
    'Connection': 'keep-alive',
    'Referer': 'https://www.nseindia.com/',
    'sec-ch-ua': '"Chromium";v="122", "Not(A:Brand";v="24", "Google Chrome";v="122"',
    'sec-ch-ua-mobile': '?0',
    'sec-ch-ua-platform': '"Windows"',
    'sec-fetch-dest': 'empty',
    'sec-fetch-mode': 'cors',
    'sec-fetch-site': 'same-origin',
};

let _nseCookies = '';
let _nseCookieExpiry = 0;

async function refreshNseCookies() {
    try {
        console.log('🔄 Refreshing NSE cookies...');
        const resp = await fetch('https://www.nseindia.com/', {
            headers: { ...NSE_HEADERS, Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8' },
            redirect: 'follow',
        });
        // Collect all Set-Cookie headers
        const raw = resp.headers.getSetCookie ? resp.headers.getSetCookie() : [];
        const cookieStr = raw.map(c => c.split(';')[0]).join('; ');
        if (cookieStr) {
            _nseCookies = cookieStr;
            _nseCookieExpiry = Date.now() + 5 * 60 * 1000; // 5 min TTL
            console.log('✅ NSE cookies refreshed');
        }
        return _nseCookies;
    } catch (e) {
        console.warn('⚠️  NSE cookie refresh failed:', e.message);
        return '';
    }
}

async function nseGet(path, timeoutMs = 15000) {
    if (!nseLimiter.canProceed()) throw new Error('NSE rate limit exceeded — try again shortly');
    if (!_nseCookies || Date.now() > _nseCookieExpiry) await refreshNseCookies();
    const url = `https://www.nseindia.com${path}`;
    return nseBreaker.execute(
        async () => {
            const resp = await fetch(url, {
                headers: { ...NSE_HEADERS, Cookie: _nseCookies },
                signal: AbortSignal.timeout(timeoutMs),
            });
            if (resp.status === 401 || resp.status === 403) {
                await refreshNseCookies();
                const retry = await fetch(url, { headers: { ...NSE_HEADERS, Cookie: _nseCookies }, signal: AbortSignal.timeout(timeoutMs) });
                if (!retry.ok) throw new Error(`NSE ${retry.status} for ${path}`);
                return retry.json();
            }
            if (!resp.ok) throw new Error(`NSE HTTP ${resp.status} for ${path}`);
            return resp.json();
        },
        () => { throw new Error(`NSE circuit open for ${path}`); }
    );
}

/** GET /api/nse/etf?symbol=SILVERBEES
 *  Returns NSE ETF details: 52W H/L, 1Y/1M returns, volume, trade value, underlying, iNAV if available */
app.get('/api/nse/etf', async (req, res) => {
    try {
        const symbol = (req.query.symbol || '').toUpperCase().trim();
        if (!symbol) return res.status(400).json({ success: false, error: 'symbol required' });
        trackSymbolAccess(symbol);

        // Check response cache (60s TTL)
        const etfCacheKey = `nse_etf_${symbol}`;
        const cachedResult = cacheGet(etfCacheKey);
        if (cachedResult) {
            console.log(`[nse/etf] Cache hit for ${symbol}`);
            return res.json({ success: true, data: cachedResult });
        }

        // NSE /api/etf returns ALL ETFs — cache the full list (changes at most daily)
        let row = null, meta = {};
        try {
            const listCk = 'nse_etf_full_list';
            let allEtfs = cacheGet(listCk);
            if (!allEtfs) {
                const etfPromise = nseGet(`/api/etf`);
                const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error('NSE ETF timeout')), 8000));
                const data = await Promise.race([etfPromise, timeoutPromise]);
                allEtfs = Array.isArray(data?.data) ? data.data : [];
                if (allEtfs.length > 0) cacheSet(listCk, allEtfs, getSmartTTL(1800000)); // 30min base, smart-extended
            }
            row = allEtfs.find(r => r.symbol === symbol) || null;
            meta = (row && row.meta) ? row.meta : {};
        } catch (fetchErr) {
            console.warn(`⚠️  NSE ETF list fetch failed for ${symbol}: ${fetchErr.message}`);
        }

        // Try the INAV series quote (e.g. SILVERBEESINAV with series IV) for live iNAV
        // NSE lists iNAV instruments separately with series "IV"
        let inavLtp = null;
        try {
            const inavSym = symbol + 'INAV';
            const inavData = await nseGet(`/api/quote-equity?symbol=${encodeURIComponent(inavSym)}`);
            const inavPrice = inavData?.priceInfo?.lastPrice ?? inavData?.priceInfo?.closePrice ?? null;
            if (inavPrice) inavLtp = parseFloat(inavPrice);
        } catch (_) { /* iNAV symbol may not exist for all ETFs */ }

        // Also try quote-equity for the ETF symbol itself if row still missing
        let qRow = null;
        if (!row) {
            try {
                const qData = await nseGet(`/api/quote-equity?symbol=${encodeURIComponent(symbol)}`);
                qRow = qData || null;
                meta = qRow?.info || {};
            } catch (_) { /* ignore */ }
        }

        const src = row || qRow;
        if (!src) return res.json({ success: true, data: null });

        // Extract from NSE ETF shape OR quote-equity shape
        // In NSE /api/etf response: `nav` field = iNAV (live during market hours, null after close)
        const priceInfo = src.priceInfo || {};
        // Best iNAV: prefer live INAV series quote, then nav field from ETF list
        const iNavRaw = inavLtp ?? parseFloat(src.nav ?? null) ?? null;
        const result = {
            symbol,
            isin: meta.isin || meta.isinCode || '',
            companyName: meta.companyName || '',
            // iNAV — populated during market hours; null after close (expected NSE behaviour)
            iNav: (iNavRaw && !isNaN(iNavRaw)) ? iNavRaw : null,
            nav: parseFloat(src.nav ?? priceInfo.closePrice ?? null) || null,
            // ETF fund details — populated when NSE provides them
            expenseRatio: parseFloat(src.expenseRatio ?? src.expense_ratio ?? null) || null,
            aum: parseFloat(src.aum ?? src.totalNetAssets ?? null) || null,
            trackingError: parseFloat(src.trackingError ?? src.tracking_error ?? null) || null,
            underlyingValue: parseFloat(src.underlyingValue ?? src.underlying_value ?? src.stockIndClosePrice ?? null) || null,
            // Underlying asset description (e.g. "Domestic price of Silver...")
            underlyingAsset: src.assets || src.underlying || '',
            // Price stats available from the ETF endpoint
            ltp: parseFloat(src.ltP ?? priceInfo.lastPrice ?? null) || null,
            prevClose: parseFloat(src.prevClose ?? priceInfo.previousClose ?? null) || null,
            week52High: parseFloat(src.wkhi ?? priceInfo.weekHighLow?.max ?? null) || null,
            week52Low: parseFloat(src.wklo ?? priceInfo.weekHighLow?.min ?? null) || null,
            // Returns
            return1Y: parseFloat(src.perChange365d ?? null),
            return1M: parseFloat(src.perChange30d ?? null),
            // Volume / trade value
            volume: parseInt(src.qty ?? 0) || null,
            tradeValue: parseFloat(src.trdVal ?? 0) || null,
        };
        cacheSet(etfCacheKey, result, getSmartTTL(300000)); // 5-min base, smart-extended after hours
        res.json({ success: true, data: result });
    } catch (e) {
        const stale = cacheGetStale(`nse_etf_${(req.query.symbol || '').toUpperCase().trim()}`);
        if (stale) return res.json({ success: true, data: stale, stale: true });
        res.status(500).json({ success: false, error: e.message });
    }
});

/** GET /api/nse/quote?symbol=RELIANCE
 *  Returns raw NSE quote-equity payload (priceInfo, tradeInfo, industryInfo, etc.) */
app.get('/api/nse/quote', async (req, res) => {
    const symbol = (req.query.symbol || '').toUpperCase().trim();
    if (!symbol) return res.status(400).json({ success: false, error: 'symbol required' });
    trackSymbolAccess(symbol);
    const ck = `nse_quote_${symbol}`;
    const cached = cacheGet(ck);
    if (cached) return sendCachedJson(res, cached, ck, { source: 'nse' });
    // ── Try NSE first ─────────────────────────────────────────────────────────
    try {
        const data = await nseGet(`/api/quote-equity?symbol=${encodeURIComponent(symbol)}`);
        const p = data.priceInfo || {};
        const trade = data.marketDeptOrderBook?.tradeInfo || {};
        const company = data.info || {};
        const quote = {
            symbol,
            companyName: company.companyName || symbol,
            isin: company.isin || '',
            sector: company.sector || '',
            industry: company.industry || '',
            ltp: p.lastPrice ?? 0,
            open: p.open ?? 0,
            high: p.intraDayHighLow?.max ?? p.weekHighLow?.max ?? 0,
            low: p.intraDayHighLow?.min ?? p.weekHighLow?.min ?? 0,
            prevClose: p.previousClose ?? 0,
            change: p.change ?? 0,
            changePct: p.pChange ?? 0,
            vwap: p.vwap ?? 0,
            week52High: p.weekHighLow?.max ?? 0,
            week52Low: p.weekHighLow?.min ?? 0,
            volume: trade.totalTradedVolume ?? 0,
            deliveryVolume: trade.deliveryQuantity ?? 0,
            deliveryPct: trade.deliveryToTradedQuantity ?? 0,
            _source: 'nse',
        };
        cacheSet(ck, quote, getSmartTTL(60000));
        return res.json({ success: true, data: quote, raw: data });
    } catch (nseErr) {
        console.log(`[nse/quote] NSE failed for ${symbol} (${nseErr.message}), trying Yahoo…`);
    }
    // ── Yahoo Finance fallback ─────────────────────────────────────────────────
    try {
        if (yahooLimiter.canProceed()) {
            const yahooSym = `${symbol}.NS`;
            const url = `https://query1.finance.yahoo.com/v8/finance/chart/${yahooSym}?interval=1d&range=5d`;
            const yr = await yahooBreaker.execute(
                async () => { const rr = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(8000) }); if (!rr.ok) throw new Error(`Yahoo ${rr.status}`); return rr; },
                () => { throw new Error('Yahoo circuit open'); }
            );
            const yj = await yr.json();
            const yResult = yj?.chart?.result?.[0];
            const ymeta = yResult?.meta || {};
            if (ymeta.regularMarketPrice) {
                const quote = {
                    symbol,
                    companyName: ymeta.shortName || symbol,
                    ltp: ymeta.regularMarketPrice,
                    open: ymeta.regularMarketOpen ?? 0,
                    high: ymeta.regularMarketDayHigh ?? 0,
                    low: ymeta.regularMarketDayLow ?? 0,
                    prevClose: ymeta.previousClose ?? ymeta.chartPreviousClose ?? 0,
                    change: ymeta.regularMarketPrice - (ymeta.previousClose || ymeta.chartPreviousClose || ymeta.regularMarketPrice),
                    changePct: ymeta.regularMarketChangePercent ?? 0,
                    week52High: ymeta.fiftyTwoWeekHigh ?? 0,
                    week52Low: ymeta.fiftyTwoWeekLow ?? 0,
                    volume: ymeta.regularMarketVolume ?? 0,
                    _source: 'yahoo',
                };
                cacheSet(ck, quote, getSmartTTL(60000));
                return res.json({ success: true, data: quote });
            }
        }
    } catch (yErr) {
        console.log(`[nse/quote] Yahoo also failed for ${symbol}: ${yErr.message}`);
    }
    const stale = cacheGetStale(ck);
    if (stale) return res.json({ success: true, data: stale, stale: true });
    res.status(500).json({ success: false, error: `Quote unavailable for ${symbol}` });
});

/** GET /api/nse/index-info?symbol=NIFTY 50
 *  Returns index-level key metrics: P/E, P/B, Div Yield, 52W H/L, Advance/Decline, etc. */
const INDEX_NAME_MAP = {
    'NIFTY': 'NIFTY 50', 'NIFTY50': 'NIFTY 50', 'NIFTY 50': 'NIFTY 50',
    'BANKNIFTY': 'NIFTY BANK', 'NIFTYBANK': 'NIFTY BANK',
    'FINNIFTY': 'NIFTY FIN SERVICE', 'NIFTY FIN SERVICE': 'NIFTY FIN SERVICE',
    'NIFTYIT': 'NIFTY IT', 'NIFTY IT': 'NIFTY IT',
    'NIFTYMIDCAP': 'NIFTY MIDCAP 100', 'SENSEX': 'SENSEX',
    'NIFTY NEXT 50': 'NIFTY NEXT 50', 'NIFTYNEXT50': 'NIFTY NEXT 50',
    'MIDCPNIFTY': 'NIFTY MIDCAP SELECT',
};
app.get('/api/nse/index-info', async (req, res) => {
    try {
        const rawSymbol = (req.query.symbol || '').toUpperCase().trim();
        const indexName = INDEX_NAME_MAP[rawSymbol] || rawSymbol;
        if (!indexName) return res.status(400).json({ success: false, error: 'symbol required' });
        trackSymbolAccess(rawSymbol);

        // ── Check response cache first ──────────────────────────────────────
        const infoCacheKey = `index_info_${rawSymbol}`;
        const cachedInfo = cacheGet(infoCacheKey);
        if (cachedInfo) {
            console.log(`[index-info] Cache hit for ${rawSymbol}`);
            return sendCachedJson(res, cachedInfo, infoCacheKey, { source: 'nse' });
        }

        // ── BSE indices: use BSE India API directly ─────────────────────────
        const bseCode = BSE_INDEX_CODES[rawSymbol] || BSE_INDEX_CODES[indexName];
        if (bseCode) {
            console.log(`[index-info] BSE index detected — fetching from BSE India API (code=${bseCode})`);
            try {
                const bse = await fetchBseIndex(bseCode);
                const pv = (v) => { const n = parseFloat(String(v).replace(/,/g, '')); return isNaN(n) ? 0 : n; };
                const info = {
                    indexName: bse.IndName || indexName,
                    last:          pv(bse.currentvalue),
                    open:          pv(bse.open),
                    high:          pv(bse.high),
                    low:           pv(bse.low),
                    previousClose: pv(bse.prevclose),
                    change:        pv(bse.change),
                    changePct:     pv(bse.perchange),
                    yearHigh:      pv(bse['52wh']),
                    yearLow:       pv(bse['52wl']),
                    pe:            pv(bse.PE) || null,
                    pb:            pv(bse.PB) || null,
                    divYield:      pv(bse.Dy) || null,
                    advances:      parseInt(bse.adv) || 0,
                    declines:      parseInt(bse.dec) || 0,
                    unchanged:     parseInt(bse.unc) || 0,
                    totalStocks:   (parseInt(bse.adv) || 0) + (parseInt(bse.dec) || 0) + (parseInt(bse.unc) || 0),
                    return1Y:      null,
                    return1M:      null,
                    source:        'BSE',
                };
                console.log(`[index-info] BSE result: ${info.indexName} = ${info.last} (${info.changePct}%)`);
                cacheSet(infoCacheKey, info, getSmartTTL(300000));
                return res.json({ success: true, data: info });
            } catch (bseErr) {
                console.log(`[index-info] BSE API failed: ${bseErr.message}, falling back to Yahoo...`);
            }
        }

        console.log(`[index-info] Fetching NSE data for "${indexName}" (raw: "${rawSymbol}")`);

        // Fetch allIndices + equity-stockIndices in parallel.
        // allIndices has pe, pb, dy, advances, declines directly on each item.
        // equity-stockIndices has detailed metadata (open, high, low, yearHigh, yearLow).
        const [allIndicesResult, stockIndicesResult] = await Promise.allSettled([
            nseGet('/api/allIndices'),
            nseGet(`/api/equity-stockIndices?index=${encodeURIComponent(indexName)}`),
        ]);

        // Find our index in allIndices — this is the primary source for pe/pb/dy/advances
        let allItem = null;
        if (allIndicesResult.status === 'fulfilled') {
            const allData = allIndicesResult.value;
            allItem = allData?.data?.find(d =>
                d.index?.toUpperCase() === indexName.toUpperCase() ||
                d.indexSymbol?.toUpperCase() === rawSymbol.toUpperCase()
            ) || null;
            if (allItem) console.log(`[index-info] allIndices match: ${allItem.index} | PE=${allItem.pe} PB=${allItem.pb} DY=${allItem.dy}`);
        } else {
            console.log(`[index-info] allIndices failed: ${allIndicesResult.reason?.message}`);
        }

        // equity-stockIndices metadata (advance/decline objects + same price fields)
        let stockMeta = null, stockAdvance = null;
        if (stockIndicesResult.status === 'fulfilled') {
            stockMeta = stockIndicesResult.value?.metadata || null;
            stockAdvance = stockIndicesResult.value?.advance || null;
        } else {
            console.log(`[index-info] equity-stockIndices failed: ${stockIndicesResult.reason?.message}`);
        }

        // Detect effectively-empty allItem (BSE indices appear in NSE allIndices with all-zero data)
        const allItemEmpty = allItem && !allItem.last && !allItem.pe && !allItem.open;
        if (allItemEmpty) { console.log(`[index-info] allIndices match is empty/zero for ${rawSymbol}, ignoring`); allItem = null; }

        // If both NSE calls fail, try Yahoo Finance as last resort for price data
        let yFallback = null;
        if (!allItem && !stockMeta) {
            try {
                if (!yahooLimiter.canProceed()) throw new Error('Yahoo rate limit exceeded');
                const ySym = YAHOO_INDEX_MAP[rawSymbol] || YAHOO_INDEX_MAP[indexName] || `^${rawSymbol}`;
                // Try chart API first (more reliable for indices) then quoteSummary
                yFallback = await yahooBreaker.execute(
                    async () => {
                        const chartUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ySym)}?range=5d&interval=1d`;
                        const cResp = await fetch(chartUrl, {
                            headers: { 'User-Agent': 'Mozilla/5.0', 'Accept': 'application/json' },
                            signal: AbortSignal.timeout(8000),
                        });
                        if (cResp.ok) {
                            const cJson = await cResp.json();
                            const meta = cJson?.chart?.result?.[0]?.meta || {};
                            console.log(`[index-info] Yahoo chart fallback: price=${meta.regularMarketPrice} 52WH=${meta.fiftyTwoWeekHigh}`);
                            return {
                                chart: meta,
                                sd: {
                                    regularMarketPrice: { raw: meta.regularMarketPrice },
                                    previousClose: { raw: meta.chartPreviousClose || meta.previousClose },
                                    regularMarketDayHigh: { raw: meta.regularMarketDayHigh },
                                    regularMarketDayLow: { raw: meta.regularMarketDayLow },
                                    fiftyTwoWeekHigh: { raw: meta.fiftyTwoWeekHigh },
                                    fiftyTwoWeekLow: { raw: meta.fiftyTwoWeekLow },
                                },
                                ks: {},
                            };
                        }
                        // Fallback to quoteSummary
                        const qsUrl = `https://query1.finance.yahoo.com/v10/finance/quoteSummary/${encodeURIComponent(ySym)}?modules=summaryDetail%2CdefaultKeyStatistics`;
                        const yResp = await fetch(qsUrl, {
                            headers: { 'User-Agent': 'Mozilla/5.0', 'Accept': 'application/json' },
                            signal: AbortSignal.timeout(8000),
                        });
                        if (yResp.ok) {
                            const yJson = await yResp.json();
                            const sd = yJson?.quoteSummary?.result?.[0]?.summaryDetail || {};
                            const ks = yJson?.quoteSummary?.result?.[0]?.defaultKeyStatistics || {};
                            console.log(`[index-info] Yahoo quoteSummary fallback: PE=${sd.trailingPE?.raw} PB=${ks.priceToBook?.raw}`);
                            return { sd, ks };
                        }
                        throw new Error(`Yahoo HTTP ${cResp.status}/${yResp.status}`);
                    },
                    () => { throw new Error(`Yahoo circuit open for ${ySym}`); }
                );
            } catch (yErr) {
                console.log(`[index-info] Yahoo fallback failed: ${yErr.message}`);
                return res.status(404).json({ success: false, error: `No data available for index "${indexName}"` });
            }
        }

        // ── If allIndices failed (no P/E), try Yahoo quoteSummary specifically for fundamentals ──
        // This runs even when equity-stockIndices succeeded (which only gives price data, not P/E)
        if (!allItem) {
            try {
                if (!yahooLimiter.canProceed()) throw new Error('Yahoo rate limit exceeded');
                const ySym = YAHOO_INDEX_MAP[rawSymbol] || YAHOO_INDEX_MAP[indexName] || `^${rawSymbol}`;
                await yahooBreaker.execute(
                    async () => {
                        const qsUrl = `https://query2.finance.yahoo.com/v10/finance/quoteSummary/${encodeURIComponent(ySym)}?modules=summaryDetail%2CdefaultKeyStatistics`;
                        const yResp = await fetch(qsUrl, {
                            headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 'Accept': 'application/json' },
                            signal: AbortSignal.timeout(8000),
                        });
                        if (!yResp.ok) throw new Error(`Yahoo HTTP ${yResp.status}`);
                        const yJson = await yResp.json();
                        const sd = yJson?.quoteSummary?.result?.[0]?.summaryDetail || {};
                        const ks = yJson?.quoteSummary?.result?.[0]?.defaultKeyStatistics || {};
                        if (!yFallback) yFallback = { sd: {}, ks: {} };
                        if (sd.trailingPE?.raw) yFallback.sd.trailingPE = sd.trailingPE;
                        if (ks.priceToBook?.raw) yFallback.ks.priceToBook = ks.priceToBook;
                        if (sd.dividendYield?.raw != null) yFallback.sd.dividendYield = sd.dividendYield;
                        console.log(`[index-info] Yahoo fundamentals: PE=${sd.trailingPE?.raw} PB=${ks.priceToBook?.raw} DY=${sd.dividendYield?.raw}`);
                    },
                    () => { console.log(`[index-info] Yahoo circuit open — skipping fundamentals`); }
                );
            } catch (yPeErr) {
                console.log(`[index-info] Yahoo fundamentals fetch failed: ${yPeErr.message}`);
            }
        }

        // Merge: allItem (from allIndices) is authoritative for pe/pb/dy/advances
        // stockMeta (from equity-stockIndices) is authoritative for open/high/low/yearHigh/yearLow
        // yFallback is last resort; stale cache fills gaps when NSE is down
        const a = allItem || {};
        const m = stockMeta || {};
        const ySD = yFallback?.sd || {};
        const yKS = yFallback?.ks || {};
        const staleInfo = cacheGetStale(infoCacheKey) || {};

        // Advance/Decline: prefer stockAdvance object (has separate advances/declines keys),
        // fallback to allItem which has them as direct fields
        const advObj = stockAdvance || {};
        const advances  = Number(advObj.advances  ?? a.advances  ?? 0);
        const declines  = Number(advObj.declines  ?? a.declines  ?? 0);
        const unchanged = Number(advObj.unchanged ?? a.unchanged ?? 0);

        // Compute Yahoo-derived change if NSE doesn't have it
        const yPrice = ySD.regularMarketPrice?.raw || 0;
        const yPrev = ySD.previousClose?.raw || 0;
        const yChange = yPrice && yPrev ? yPrice - yPrev : 0;
        const yChangePct = yPrice && yPrev ? ((yPrice - yPrev) / yPrev) * 100 : 0;

        const info = {
            indexName: a.index || m.indexName || indexName,
            last:          a.last          ?? m.last          ?? (yPrice || 0),
            open:          a.open          ?? m.open          ?? ySD.regularMarketOpen?.raw ?? 0,
            high:          a.high          ?? m.high          ?? ySD.regularMarketDayHigh?.raw ?? 0,
            low:           a.low           ?? m.low           ?? ySD.regularMarketDayLow?.raw ?? 0,
            previousClose: a.previousClose ?? m.previousClose ?? (yPrev || 0),
            change:        a.variation     ?? m.change        ?? yChange,
            changePct:     a.percentChange ?? m.pChange       ?? +yChangePct.toFixed(2),
            yearHigh:      a.yearHigh      ?? m.yearHigh      ?? ySD.fiftyTwoWeekHigh?.raw ?? 0,
            yearLow:       a.yearLow       ?? m.yearLow       ?? ySD.fiftyTwoWeekLow?.raw ?? 0,
            // pe, pb, dy come from allIndices (most authoritative NSE source)
            // Falls back to Yahoo, then stale cache — ensures P/E, P/B survive temporary NSE outages
            pe:       a.pe  != null ? Number(a.pe)  : (ySD.trailingPE?.raw  ?? staleInfo.pe ?? null),
            pb:       a.pb  != null ? Number(a.pb)  : (yKS.priceToBook?.raw ?? staleInfo.pb ?? null),
            divYield: a.dy  != null ? Number(a.dy)  : (ySD.dividendYield?.raw != null ? ySD.dividendYield.raw * 100 : (staleInfo.divYield ?? null)),
            advances:  advances || staleInfo.advances  || 0,
            declines:  declines || staleInfo.declines  || 0,
            unchanged: unchanged || staleInfo.unchanged || 0,
            totalStocks: (advances + declines + unchanged) || staleInfo.totalStocks || 0,
            // Extra: 1Y / 1M returns from NSE
            return1Y: a.perChange365d ?? m.perChange365d ?? null,
            return1M: a.perChange30d  ?? m.perChange30d  ?? null,
        };

        console.log(`[index-info] Result: PE=${info.pe} PB=${info.pb} DY=${info.divYield} ADV=${info.advances} DEC=${info.declines}`);
        cacheSet(infoCacheKey, info, getSmartTTL(300000));
        res.json({ success: true, data: info });
    } catch (e) {
        console.log(`⚠️ NSE index-info failed for ${req.query.symbol}: ${e.message}`);
        const stale = cacheGetStale(`index_info_${(req.query.symbol || '').toUpperCase().trim()}`);
        if (stale) return res.json({ success: true, data: stale, stale: true });
        res.status(500).json({ success: false, error: e.message });
    }
});

/** GET /api/bse/quote?symbol=SENSEX
 *  Returns BSE index quote using BSE India API. Cached for 60s. */
app.get('/api/bse/quote', async (req, res) => {
    try {
        const symbol = (req.query.symbol || '').toUpperCase().trim();
        if (!symbol) return res.status(400).json({ success: false, error: 'symbol required' });
        const bseCode = BSE_INDEX_CODES[symbol];
        if (!bseCode) return res.status(404).json({ success: false, error: `Unknown BSE index: ${symbol}` });

        const bse = await fetchBseIndex(bseCode);
        const pv = (v) => { const n = parseFloat(String(v).replace(/,/g, '')); return isNaN(n) ? 0 : n; };
        const quote = {
            symbol,
            companyName: bse.IndName || symbol,
            ltp: pv(bse.currentvalue),
            open: pv(bse.open),
            high: pv(bse.high),
            low: pv(bse.low),
            prevClose: pv(bse.prevclose),
            previousClose: pv(bse.prevclose),
            change: pv(bse.change),
            changePct: pv(bse.perchange),
            week52High: pv(bse['52wh']),
            week52Low: pv(bse['52wl']),
            source: 'BSE',
        };
        res.json({ success: true, data: quote });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});

/** GET /api/nse/index-constituents?symbol=NIFTY
 *  Returns the list of constituent stocks for an index from NSE equity-stockIndices. */
app.get('/api/nse/index-constituents', async (req, res) => {
    try {
        const rawSymbol = (req.query.symbol || '').toUpperCase().trim();
        const indexName = INDEX_NAME_MAP[rawSymbol] || rawSymbol;
        if (!indexName) return res.status(400).json({ success: false, error: 'symbol required' });

        console.log(`[index-constituents] Fetching for "${indexName}"`);
        const data = await nseGet(`/api/equity-stockIndices?index=${encodeURIComponent(indexName)}`);
        const stocks = data?.data || [];

        // Each stock has: symbol, identifier, open, dayHigh, dayLow, lastPrice, previousClose,
        // change, pChange, totalTradedVolume, totalTradedValue, yearHigh, yearLow, perChange365d, perChange30d, ...
        const constituents = stocks
            .filter(s => s.symbol && s.symbol !== indexName) // exclude the index itself (sometimes appears)
            .map(s => ({
                symbol: s.symbol,
                name: s.meta?.companyName || s.identifier || s.symbol,
                open: s.open ?? 0,
                high: s.dayHigh ?? 0,
                low: s.dayLow ?? 0,
                lastPrice: s.lastPrice ?? 0,
                previousClose: s.previousClose ?? 0,
                change: s.change ?? 0,
                pChange: s.pChange ?? 0,
                volume: s.totalTradedVolume ?? 0,
                yearHigh: s.yearHigh ?? 0,
                yearLow: s.yearLow ?? 0,
                return1Y: s.perChange365d ?? null,
                return1M: s.perChange30d ?? null,
            }));

        console.log(`[index-constituents] Found ${constituents.length} stocks for ${indexName}`);
        cacheSet(`idx_const_${rawSymbol}`, constituents, getSmartTTL(300000));
        res.json({ success: true, data: constituents, indexName });
    } catch (e) {
        console.log(`⚠️ index-constituents failed: ${e.message}`);
        const stale = cacheGetStale(`idx_const_${(req.query.symbol || '').toUpperCase().trim()}`);
        if (stale) return res.json({ success: true, data: stale, stale: true });
        res.status(500).json({ success: false, error: e.message });
    }
});

/** GET /api/nse/search?q=RELIANCE  — NSE autocomplete */
app.get('/api/nse/search', async (req, res) => {
    try {
        const q = (req.query.q || '').trim();
        if (!q) return res.status(400).json({ success: false, error: 'q required' });
        const data = await nseGet(`/api/search/autocomplete?q=${encodeURIComponent(q)}`);
        // NSE shape: { symbols: [{symbol, symbol_info, ...}], others: [...] }
        const symbols = [...(data.symbols || []), ...(data.others || [])];
        const results = symbols.slice(0, 12).map(s => {
            const info = (s.symbol_info || s.companyName || s.symbolDesc || s.cINs || '').trim();
            const sym = (s.symbol || s.id || '').trim();
            const isIndex = s.result_type === 'index' || s.result_sub_type === 'index';
            const isEtf = s.result_sub_type === 'etf'
                || /\bETF\b/i.test(info)
                || /\bETF\b/i.test(sym);
            return {
                symbol: sym,
                name: info,
                type: isIndex ? 'Index' : isEtf ? 'ETF' : 'Stock',
                isin: s.isin || '',
                exchange: 'NSE',
            };
        }).filter(s => s.symbol);
        res.json({ success: true, data: results });
    } catch (e) { res.status(500).json({ success: false, error: e.message }); }
});

/** GET /api/nse/trade-info?symbol=RELIANCE
 *  Returns detailed trade info: market depth, delivery%, volatility, market cap, VAR margin */
app.get('/api/nse/trade-info', async (req, res) => {
    const symbol = (req.query.symbol || '').toUpperCase().trim();
    if (!symbol) return res.status(400).json({ success: false, error: 'symbol required' });
    const tradeCk = `nse_trade_${symbol}`;
    // ── Try NSE first ─────────────────────────────────────────────────────────
    try {
        const data = await nseGet(`/api/quote-equity?symbol=${encodeURIComponent(symbol)}&section=trade_info`);
        const md = data?.marketDeptOrderBook || {};
        const dp = data?.securityWiseDP || {};
        const result = {
            symbol,
            totalBuyQuantity: md.totalBuyQuantity ?? 0,
            totalSellQuantity: md.totalSellQuantity ?? 0,
            buy: (md.bid || []).map(b => ({ price: b.price, quantity: b.quantity })),
            sell: (md.ask || []).map(a => ({ price: a.price, quantity: a.quantity })),
            tradeInfo: md.tradeInfo || {},
            quantityTraded: dp.quantityTraded ?? 0,
            deliveryQuantity: dp.deliveryQuantity ?? 0,
            deliveryToTradedQuantity: dp.deliveryToTradedQuantity ?? 0,
            secDate: dp.secDate || '',
            cm_adj_high_dt: data?.securityInfo?.cm_adj_high_dt || '',
            cm_adj_low_dt: data?.securityInfo?.cm_adj_low_dt || '',
            surv_indicator: data?.securityInfo?.surv_indicator || '',
            varMargin: data?.securityInfo?.var || null,
            applicableMargin: data?.securityInfo?.applicableMargin || null,
            _source: 'nse',
        };
        cacheSet(tradeCk, result, getSmartTTL(120000));
        return res.json({ success: true, data: result });
    } catch (nseErr) {
        console.log(`[nse/trade-info] NSE failed for ${symbol} (${nseErr.message}), trying Yahoo…`);
    }
    // ── Yahoo Finance fallback for basic volume + 52W data ────────────────────
    try {
        if (yahooLimiter.canProceed()) {
            const url = `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}.NS?interval=1d&range=5d`;
            const yr = await yahooBreaker.execute(
                async () => { const rr = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(8000) }); if (!rr.ok) throw new Error(`Yahoo ${rr.status}`); return rr; },
                () => { throw new Error('Yahoo circuit open'); }
            );
            const yj = await yr.json();
            const ymeta = yj?.chart?.result?.[0]?.meta || {};
            if (ymeta.regularMarketVolume) {
                const result = {
                    symbol,
                    tradeInfo: { totalTradedVolume: ymeta.regularMarketVolume },
                    quantityTraded: ymeta.regularMarketVolume ?? 0,
                    deliveryQuantity: 0, deliveryToTradedQuantity: 0,
                    totalBuyQuantity: 0, totalSellQuantity: 0,
                    buy: [], sell: [],
                    _source: 'yahoo',
                };
                cacheSet(tradeCk, result, getSmartTTL(120000));
                return res.json({ success: true, data: result });
            }
        }
    } catch (yErr) {
        console.log(`[nse/trade-info] Yahoo also failed for ${symbol}: ${yErr.message}`);
    }
    const stale = cacheGetStale(tradeCk);
    if (stale) return res.json({ success: true, data: stale, stale: true });
    res.status(500).json({ success: false, error: `Trade info unavailable for ${symbol}` });
});

/** GET /api/nse/corporate-info?symbol=RELIANCE
 *  Returns corporate announcements, actions (dividends/splits), financial results, shareholding */
app.get('/api/nse/corporate-info', async (req, res) => {
    try {
        const symbol = (req.query.symbol || '').toUpperCase().trim();
        if (!symbol) return res.status(400).json({ success: false, error: 'symbol required' });
        const data = await nseGet(`/api/top-corp-info?symbol=${encodeURIComponent(symbol)}&market=equities`);
        // NSE top-corp-info shape: { latest_announcements[], corporate_actions[], shareholding_patterns[], financial_results[], board_meetings[] }
        const result = {
            symbol,
            announcements: (data?.latest_announcements || []).slice(0, 10).map(a => ({
                subject: a.attchmntText || a.desc || '',
                date: a.an_dt || '',
                exchange: a.exchn || '',
            })),
            corporateActions: (data?.corporate_actions || []).slice(0, 10).map(a => ({
                subject: a.subject || '',
                exDate: a.exdt || '',
                recordDate: a.recdt || '',
                bcStartDate: a.bcstdt || '',
                bcEndDate: a.bcendt || '',
            })),
            financialResults: (data?.financial_results || []).slice(0, 5).map(r => ({
                period: r.re_forperiod || '',
                broadcastDate: r.re_broadcastdt || '',
                xbrl: r.xbrl || '',
            })),
            boardMeetings: (data?.board_meetings || []).slice(0, 5).map(m => ({
                purpose: m.bm_purpose || '',
                date: m.bm_date || '',
            })),
            shareholdingPatterns: (data?.shareholding_patterns || []).slice(0, 3),
        };
        cacheSet(`nse_corp_${symbol}`, result, getSmartTTL(600000));
        res.json({ success: true, data: result });
    } catch (e) {
        const stale = cacheGetStale(`nse_corp_${(req.query.symbol || '').toUpperCase().trim()}`);
        if (stale) return res.json({ success: true, data: stale, stale: true });
        res.status(500).json({ success: false, error: e.message });
    }
});

/** GET /api/nse/market-status
 *  Returns market open/close status, Gift Nifty, indicative Nifty */
app.get('/api/nse/market-status', async (req, res) => {
    const ck = 'nse_market_status';
    try {
        const cached = cacheGet(ck);
        if (cached) return sendCachedJson(res, cached, ck, { source: 'nse' });
        const data = await coalescedFetch(ck, () => nseGet('/api/marketStatus'));
        // Shape: { marketState: [{market, marketStatus, tradeDate, index, ...}], ...}
        const states = data?.marketState || [];
        const capitalMarket = states.find(s => s.market === 'Capital Market') || states[0] || {};
        const result = {
            market: capitalMarket.market || '',
            status: capitalMarket.marketStatus || '',
            tradeDate: capitalMarket.tradeDate || '',
            index: capitalMarket.index || '',
            last: capitalMarket.last || 0,
            variation: capitalMarket.variation || '',
            percentChange: capitalMarket.percentChange || '',
            marketStatusMessage: capitalMarket.marketStatusMessage || '',
            allStates: states.map(s => ({
                market: s.market || '',
                status: s.marketStatus || '',
                index: s.index || '',
                last: s.last || 0,
                variation: s.variation || '',
                percentChange: s.percentChange || '',
            })),
        };
        cacheSet(ck, result, getSmartTTL(60000));
        res.json({ success: true, data: result });
    } catch (e) {
        const stale = cacheGetStale(ck);
        if (stale) return sendCachedJson(res, stale, ck, { stale: true, source: 'nse' });
        res.status(500).json({ success: false, error: e.message });
    }
});

/** GET /api/nse/market-turnover
 *  Returns market turnover data (total traded value, volume, number of trades) */
app.get('/api/nse/market-turnover', async (req, res) => {
    try {
        const data = await nseGet('/api/market-turnover');
        res.json({ success: true, data });
    } catch (e) { res.status(500).json({ success: false, error: e.message }); }
});

/** GET /api/nse/option-chain?symbol=NIFTY&type=index
 *  Returns NSE option chain data with strike-wise OI for indices or equities */
app.get('/api/nse/option-chain', async (req, res) => {
    const symbol = (req.query.symbol || 'NIFTY').toUpperCase().trim();
    const type = (req.query.type || 'index').toLowerCase();
    const ck = `nse_optchain_${symbol}_${type}`;
    try {
        const cached = cacheGet(ck);
        if (cached) return sendCachedJson(res, cached, ck, { source: 'nse' });
        const nsePath = type === 'equity'
            ? `/api/option-chain-equities?symbol=${encodeURIComponent(symbol)}`
            : `/api/option-chain-indices?symbol=${encodeURIComponent(symbol)}`;
        const data = await coalescedFetch(ck, () => nseGet(nsePath));
        const records = data?.records || {};
        const filtered = data?.filtered || {};
        // Compute aggregate PCR from filtered data
        const totalCE_OI = filtered?.CE?.totOI || 0;
        const totalPE_OI = filtered?.PE?.totOI || 0;
        const pcr = totalCE_OI > 0 ? +(totalPE_OI / totalCE_OI).toFixed(4) : null;
        // Find max OI strikes
        const strikes = filtered?.data || records?.data || [];
        let maxCE_OI = 0, maxCE_Strike = 0, maxPE_OI = 0, maxPE_Strike = 0;
        for (const row of strikes) {
            if (row.CE && row.CE.openInterest > maxCE_OI) { maxCE_OI = row.CE.openInterest; maxCE_Strike = row.strikePrice; }
            if (row.PE && row.PE.openInterest > maxPE_OI) { maxPE_OI = row.PE.openInterest; maxPE_Strike = row.strikePrice; }
        }
        const result = {
            symbol,
            expiryDates: records.expiryDates || [],
            currentExpiry: filtered?.data?.[0]?.expiryDate || records.expiryDates?.[0] || '',
            strikePrices: records.strikePrices || [],
            underlyingValue: records.underlyingValue || filtered?.CE?.underlyingValue || 0,
            pcr,
            totalCE_OI,
            totalPE_OI,
            totalCE_Volume: filtered?.CE?.totVol || 0,
            totalPE_Volume: filtered?.PE?.totVol || 0,
            maxPainStrike: Math.round((maxCE_Strike + maxPE_Strike) / 2), // approx max pain
            maxCE_OI_Strike: maxCE_Strike,
            maxPE_OI_Strike: maxPE_Strike,
            // Top 15 strikes around ATM for display
            topStrikes: strikes.slice(0, 30).map(row => ({
                strikePrice: row.strikePrice,
                expiryDate: row.expiryDate || '',
                CE: row.CE ? {
                    oi: row.CE.openInterest || 0,
                    oiChange: row.CE.changeinOpenInterest || 0,
                    volume: row.CE.totalTradedVolume || 0,
                    iv: row.CE.impliedVolatility || 0,
                    ltp: row.CE.lastPrice || 0,
                    change: row.CE.change || 0,
                } : null,
                PE: row.PE ? {
                    oi: row.PE.openInterest || 0,
                    oiChange: row.PE.changeinOpenInterest || 0,
                    volume: row.PE.totalTradedVolume || 0,
                    iv: row.PE.impliedVolatility || 0,
                    ltp: row.PE.lastPrice || 0,
                    change: row.PE.change || 0,
                } : null,
            })),
        };
        cacheSet(ck, result, getSmartTTL(15000));
        res.json({ success: true, data: result });
    } catch (e) {
        const stale = cacheGetStale(ck);
        if (stale) return sendCachedJson(res, stale, ck, { stale: true, source: 'nse' });
        res.status(500).json({ success: false, error: e.message });
    }
});

/** GET /api/nse/pre-open
 *  Returns pre-market data for all stocks */
app.get('/api/nse/pre-open', async (req, res) => {
    const ck = 'nse_preopen';
    try {
        const cached = cacheGet(ck);
        if (cached) return sendCachedJson(res, cached, ck, { source: 'nse' });
        const data = await coalescedFetch(ck, () => nseGet('/api/market-data-pre-open?key=ALL'));
        const items = (data?.data || []).map(item => {
            const meta = item.metadata || {};
            const detail = item.detail?.preOpenMarket || {};
            return {
                symbol: meta.symbol || '',
                name: meta.companyName || '',
                ltp: meta.lastPrice ?? 0,
                change: meta.change ?? 0,
                pChange: meta.pChange ?? 0,
                prevClose: meta.previousClose ?? 0,
                iep: detail.IEP ?? meta.lastPrice ?? 0,  // Indicative Equilibrium Price
                finalQuantity: detail.finalQuantity ?? 0,
                year: meta.year || '',
            };
        }).filter(i => i.symbol);
        // Sort by absolute % change to find biggest movers
        items.sort((a, b) => Math.abs(b.pChange) - Math.abs(a.pChange));
        cacheSet(ck, items, getSmartTTL(30000));
        res.json({ success: true, data: items });
    } catch (e) {
        const stale = cacheGetStale(ck);
        if (stale) return sendCachedJson(res, stale, ck, { stale: true, source: 'nse' });
        res.status(500).json({ success: false, error: e.message });
    }
});

/** GET /api/nse/gainers-losers?index=NIFTY 50
 *  Returns top gainers and losers from an index */
app.get('/api/nse/gainers-losers', async (req, res) => {
    const rawSymbol = (req.query.index || 'NIFTY 50').toUpperCase().trim();
    const indexName = INDEX_NAME_MAP[rawSymbol] || rawSymbol;
    const ck = `nse_gainloss_${indexName.replace(/\s+/g, '_')}`;
    try {
        const cached = cacheGet(ck);
        if (cached) return sendCachedJson(res, cached, ck, { source: 'nse' });
        const data = await coalescedFetch(ck, () => nseGet(`/api/equity-stockIndices?index=${encodeURIComponent(indexName)}`));
        const stocks = (data?.data || []).filter(s => s.symbol && s.symbol !== indexName);
        const sorted = [...stocks].sort((a, b) => (b.pChange || 0) - (a.pChange || 0));
        const gainers = sorted.filter(s => s.pChange > 0).slice(0, 10).map(s => ({
            symbol: s.symbol, name: s.meta?.companyName || s.symbol,
            ltp: s.lastPrice, change: s.pChange, volume: s.totalTradedVolume,
        }));
        const losers = sorted.filter(s => s.pChange < 0).reverse().slice(0, 10).map(s => ({
            symbol: s.symbol, name: s.meta?.companyName || s.symbol,
            ltp: s.lastPrice, change: s.pChange, volume: s.totalTradedVolume,
        }));
        const result = { gainers, losers, indexName };
        cacheSet(ck, result, getSmartTTL(30000));
        res.json({ success: true, data: result });
    } catch (e) {
        const stale = cacheGetStale(ck);
        if (stale) return sendCachedJson(res, stale, ck, { stale: true, source: 'nse' });
        res.status(500).json({ success: false, error: e.message });
    }
});

// Warm up NSE cookies on startup
refreshNseCookies().catch(() => { });

// ── SEARCH & DISCOVERY ─────────────────────────────────────────────────────

/** Normalize search_stock_and_others_symbol output (multiple individual result objects from MCP) */
function normalizeStockSearch(raw) {
    // The tool returns an array-like response — each item has nse_symbol_ticker, bse_symbol_ticker, title
    const arr = Array.isArray(raw?.result) ? raw.result : raw?.result ? [raw.result] : (Array.isArray(raw) ? raw : []);
    return arr.map(s => ({
        symbol: s.nse_symbol_ticker || s.bse_symbol_ticker || s.symbol || '',
        name: s.title || s.company_short_name || s.companyName || '',
        exchange: s.nse_symbol_ticker ? 'NSE' : 'BSE',
        type: 'Stock',
    })).filter(s => s.symbol);
}

/** Normalize curate_symbols matches */
function normalizeCurateMatches(raw, entityType) {
    const matches = raw?.result?.matches || [];
    // Determine type from groww_contract_id prefix + entity_type field
    // GIDX* = Index (reliable), GETF* = ETF (reliable), GSTK* = Stock OR ETF (ambiguous)
    // When contract ID is GSTK, fall through to entity_type for disambiguation
    const growwTypeMap = { 'stocks': 'Stock', 'etf': 'ETF', 'index': 'Index' };
    return matches.map(m => {
        const gid = (m.groww_contract_id || '');
        let type;
        if (gid.startsWith('GIDX')) type = 'Index';
        else if (gid.startsWith('GETF')) type = 'ETF';
        else type = growwTypeMap[m.entity_type] || (gid.startsWith('GSTK') ? 'Stock' : entityType);
        return {
            symbol: m.symbol || m.company_short_name || '',
            name: m.title || m.company_short_name || '',
            exchange: m.exchange || 'NSE',
            type,
        };
    }).filter(m => m.symbol);
}

app.get('/api/search', async (req, res) => {
    try {
        const q = req.query.q || '';
        const type = req.query.type || 'all'; // all | Stock | ETF | Index
        if (!q || q.length < 2) return res.json({ success: true, data: [] });

        let results = [];

        if (type === 'ETF') {
            const r = await callTool('curate_symbols', { query: q, entity_type: 'etf' });
            results = normalizeCurateMatches(parseResult(r), 'ETF');
        } else if (type === 'Index') {
            const r = await callTool('curate_symbols', { query: q, entity_type: 'index' });
            results = normalizeCurateMatches(parseResult(r), 'Index');
        } else if (type === 'Stock') {
            // curate_symbols(stocks) reliably returns multiple results
            try {
                const r = await callTool('curate_symbols', { query: q, entity_type: 'stocks' });
                results = normalizeCurateMatches(parseResult(r), 'Stock');
            } catch (_mcpErr) { /* MCP not ready */ }
            // Fallback: NSE autocomplete
            if (!results.length) {
                try {
                    const nseData = await nseGet(`/api/search/autocomplete?q=${encodeURIComponent(q)}`);
                    const symbols = [...(nseData.symbols || []), ...(nseData.others || [])];
                    results = symbols.slice(0, 12).map(s => ({
                        symbol: s.symbol || '',
                        name: s.companyName || s.symbolDesc || '',
                        type: 'Stock',
                        exchange: 'NSE',
                    })).filter(s => s.symbol);
                } catch (_nseErr) { /* NSE also unavailable */ }
            }
        } else {
            // All: curate_symbols for all three types in parallel
            const [stocksR, etfR, idxR] = await Promise.allSettled([
                callTool('curate_symbols', { query: q, entity_type: 'stocks' }),
                callTool('curate_symbols', { query: q, entity_type: 'etf' }),
                callTool('curate_symbols', { query: q, entity_type: 'index' }),
            ]);
            const stocks = stocksR.status === 'fulfilled' ? normalizeCurateMatches(parseResult(stocksR.value), 'Stock') : [];
            const etfs = etfR.status === 'fulfilled' ? normalizeCurateMatches(parseResult(etfR.value), 'ETF') : [];
            const indices = idxR.status === 'fulfilled' ? normalizeCurateMatches(parseResult(idxR.value), 'Index') : [];

            // Dedup by symbol — first occurrence wins.
            // normalizeCurateMatches now uses groww_contract_id for reliable typing,
            // so we simply keep the first (stocks array comes first = stock-sourced result).
            const seen = new Map();
            for (const m of [...stocks, ...etfs, ...indices]) {
                if (!seen.has(m.symbol)) seen.set(m.symbol, m);
            }
            results = [...seen.values()];
        }

        // Sort by relevance: exact match → starts with query → name match → rest
        const qUp = q.toUpperCase();
        results.sort((a, b) => {
            const score = (m) => {
                const sym = (m.symbol || '').toUpperCase();
                const name = (m.name || '').toUpperCase();
                if (sym === qUp) return 4;
                if (sym.startsWith(qUp)) return 3;
                if (name.startsWith(qUp)) return 2;
                if (name.includes(qUp)) return 1;
                return 0;
            };
            return score(b) - score(a);
        });

        res.json({ success: true, data: results.slice(0, 12) });
    } catch (e) { res.status(500).json({ success: false, error: e.message }); }
});


app.get('/api/curate', async (req, res) => {
    const { q, type = 'stocks' } = req.query;
    await proxy(res, 'curate_symbols', { query: q, entity_type: type });
});

// ── PRICE DATA ─────────────────────────────────────────────────────────────

app.get('/api/ltp', async (req, res) => {
    // get_ltp — accepts ?type=etf|stocks|fno to pick the right query_type
    try {
        const symbols = (req.query.symbols || 'NIFTY').split(',');
        const queryType = req.query.type || 'stocks'; // stocks | etf | fno
        const segment = queryType === 'fno' ? 'FNO' : 'CASH';
        const result = await callTool('get_ltp', {
            search_queries: symbols,
            segment,
            query_type: queryType,
        });
        const raw = parseResult(result);
        const data = symbols.map(s => normalizeLtp(raw, s)).filter(Boolean);
        res.json({ success: true, data });
    } catch (e) { res.status(500).json({ success: false, error: e.message }); }
});

app.get('/api/depth', async (req, res) => {
    // get_quotes_and_depth
    const { symbol = 'RELIANCE', segment = 'CASH', type = 'stocks' } = req.query;
    await proxy(res, 'get_quotes_and_depth', { search_query: symbol, segment, entity_type: type });
});

app.get('/api/candles', async (req, res) => {
    // fetch_historical_candle_data
    const { symbol = 'RELIANCE', start, end, interval = '1440', exchange = 'NSE', segment = 'CASH' } = req.query;
    await proxy(res, 'fetch_historical_candle_data', {
        trading_symbol: symbol.toUpperCase(), start_time: start, end_time: end,
        interval_in_minutes: interval, exchange, segment,
    });
});

// ── ETF TECHNICALS (self-computed from raw candles) ─────────────────────────
// Gets real OHLC candles then computes RSI/EMA/MACD/ADX/SuperTrend in JS.
// This avoids the MCP symbol-resolution bug where get_historical_technical_indicators
// maps ETF tickers to wrong stocks.

function computeEma(closes, period) {
    const k = 2 / (period + 1);
    let ema = closes.slice(0, period).reduce((a, b) => a + b, 0) / period;
    const result = new Array(period - 1).fill(null);
    result.push(ema);
    for (let i = period; i < closes.length; i++) {
        ema = closes[i] * k + ema * (1 - k);
        result.push(ema);
    }
    return result;
}

function computeRsi(closes, period = 14) {
    const result = new Array(period).fill(null);
    let gains = 0, losses = 0;
    for (let i = 1; i <= period; i++) {
        const diff = closes[i] - closes[i - 1];
        if (diff > 0) gains += diff; else losses -= diff;
    }
    let avgGain = gains / period, avgLoss = losses / period;
    result.push(avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss));
    for (let i = period + 1; i < closes.length; i++) {
        const diff = closes[i] - closes[i - 1];
        avgGain = (avgGain * (period - 1) + Math.max(diff, 0)) / period;
        avgLoss = (avgLoss * (period - 1) + Math.max(-diff, 0)) / period;
        result.push(avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss));
    }
    return result;
}

function computeAtr(candles, period = 14) {
    const trs = candles.map((c, i) => {
        if (i === 0) return c.high - c.low;
        const prev = candles[i - 1];
        return Math.max(c.high - c.low, Math.abs(c.high - prev.close), Math.abs(c.low - prev.close));
    });
    const result = new Array(period - 1).fill(null);
    let atr = trs.slice(0, period).reduce((a, b) => a + b, 0) / period;
    result.push(atr);
    for (let i = period; i < trs.length; i++) {
        atr = (atr * (period - 1) + trs[i]) / period;
        result.push(atr);
    }
    return result;
}

// ── NSE I-NAV FETCHING ────────────────────────────────────────────────────────
import https from 'https';

function fetchNse(url, headers = {}) {
    return new Promise((resolve, reject) => {
        https.get(url, { headers }, (res) => {
            let data = '';
            const setCookie = res.headers['set-cookie'];
            res.on('data', chunk => data += chunk);
            res.on('end', () => resolve({ data, setCookie, status: res.statusCode }));
        }).on('error', reject);
    });
}

app.get('/api/inav', async (req, res) => {
    try {
        const { symbol } = req.query;
        if (!symbol) return res.status(400).json({ success: false, error: 'Symbol required' });
        const upper = symbol.toUpperCase().trim();

        // Check cache first (30s TTL — iNAV changes frequently during market hours)
        const cacheKey = `inav_${upper}`;
        const cached = cacheGet(cacheKey);
        if (cached !== null) {
            console.log(`[iNAV] Cache hit for ${upper}: ${cached}`);
            return res.json({ success: true, symbol: upper, inav: cached });
        }

        let inav = null;

        // Strategy 1: NSE /api/etf list — the `nav` field is the live iNAV during market hours
        try {
            const data = await nseGet('/api/etf', 10000);
            if (Array.isArray(data?.data)) {
                const row = data.data.find(r => r.symbol === upper);
                if (row && row.nav) {
                    const val = parseFloat(row.nav);
                    if (!isNaN(val) && val > 0) inav = val;
                }
            }
            if (inav) console.log(`[iNAV] Got ${upper} from /api/etf list: ₹${inav}`);
        } catch (e) {
            console.log(`[iNAV] /api/etf list failed for ${upper}: ${e.message}`);
        }

        // Strategy 2: Dedicated iNAV quote symbol (e.g. SILVERBEESINAV)
        if (!inav) {
            try {
                const inavSym = upper + 'INAV';
                const qData = await nseGet(`/api/quote-equity?symbol=${encodeURIComponent(inavSym)}`, 8000);
                const price = qData?.priceInfo?.lastPrice ?? qData?.priceInfo?.closePrice ?? null;
                if (price) {
                    const val = parseFloat(price);
                    if (!isNaN(val) && val > 0) inav = val;
                }
                if (inav) console.log(`[iNAV] Got ${upper} from ${inavSym} quote: ₹${inav}`);
            } catch (_) { /* iNAV quote symbol may not exist for this ETF */ }
        }

        // Strategy 3: Regular quote-equity for the ETF itself — use closePrice as last known NAV
        if (!inav) {
            try {
                const qData = await nseGet(`/api/quote-equity?symbol=${encodeURIComponent(upper)}`, 8000);
                const price = qData?.priceInfo?.closePrice ?? null;
                if (price) {
                    const val = parseFloat(price);
                    if (!isNaN(val) && val > 0) inav = val;
                }
                if (inav) console.log(`[iNAV] Got ${upper} from regular quote (closePrice): ₹${inav}`);
            } catch (_) { /* ignore */ }
        }

        // Cache result (even null) for 30s base, smart-extended after hours
        cacheSet(cacheKey, inav, getSmartTTL(30000));
        res.json({ success: true, symbol: upper, inav });
    } catch (e) {
        console.error("[iNAV] fetch error:", e.message);
        res.status(500).json({ success: false, error: e.message });
    }
});

function computeAdx(candles, period = 14) {
    const plusDM = [], minusDM = [], trs = [];
    for (let i = 1; i < candles.length; i++) {
        const upMove = candles[i].high - candles[i - 1].high;
        const downMove = candles[i - 1].low - candles[i].low;
        plusDM.push(upMove > downMove && upMove > 0 ? upMove : 0);
        minusDM.push(downMove > upMove && downMove > 0 ? downMove : 0);
        const tr = Math.max(candles[i].high - candles[i].low,
            Math.abs(candles[i].high - candles[i - 1].close),
            Math.abs(candles[i].low - candles[i - 1].close));
        trs.push(tr);
    }
    const smooth = (arr, p) => {
        let s = arr.slice(0, p).reduce((a, b) => a + b, 0);
        const r = [s];
        for (let i = p; i < arr.length; i++) { s = s - s / p + arr[i]; r.push(s); }
        return r;
    };
    const sTr = smooth(trs, period), sPDM = smooth(plusDM, period), sMDM = smooth(minusDM, period);
    const pDI = sPDM.map((v, i) => sTr[i] ? 100 * v / sTr[i] : 0);
    const mDI = sMDM.map((v, i) => sTr[i] ? 100 * v / sTr[i] : 0);
    const dx = pDI.map((v, i) => (v + mDI[i]) ? 100 * Math.abs(v - mDI[i]) / (v + mDI[i]) : 0);
    const adxValues = [];
    let adx = dx.slice(0, period).reduce((a, b) => a + b, 0) / period;
    adxValues.push(...new Array(period - 1).fill(null), adx);
    for (let i = period; i < dx.length; i++) { adx = (adx * (period - 1) + dx[i]) / period; adxValues.push(adx); }
    return { adx: adxValues, pDI, mDI };
}

function computeSupertrend(candles, period = 10, multiplier = 3) {
    const atrs = computeAtr(candles, period);
    const directions = new Array(candles.length).fill(null);
    let upBand = null, downBand = null, direction = 1;
    for (let i = period; i < candles.length; i++) {
        const hl2 = (candles[i].high + candles[i].low) / 2;
        const atr = atrs[i];
        if (atr == null) continue;
        const newUp = hl2 - multiplier * atr;
        const newDown = hl2 + multiplier * atr;
        upBand = upBand !== null ? Math.max(newUp, upBand) : newUp;
        downBand = downBand !== null ? Math.min(newDown, downBand) : newDown;
        if (candles[i].close > downBand) direction = 1;
        else if (candles[i].close < upBand) direction = -1;
        directions[i] = direction;
        if (direction === 1) downBand = newDown;
        else upBand = newUp;
    }
    return directions;
}

function parseCandlesFromRaw(raw) {
    // Groww MCP sometimes returns candles as a numeric-keyed object {"0":[...],"1":[...],...}
    // (Python dict serialized). Detect and convert to a real array first.
    let resolved = raw;
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
        const keys = Object.keys(raw);
        const allNumeric = keys.length > 0 && keys.every(k => !isNaN(parseInt(k, 10)));
        if (allNumeric) {
            resolved = keys.sort((a, b) => parseInt(a) - parseInt(b)).map(k => raw[k]);
        }
    }

    const arr =
        resolved?.candle_data ||
        resolved?.result?.candle_data ||
        resolved?.data?.candle_data ||
        resolved?.ohlcData ||
        resolved?.result?.candles ||
        resolved?.candles ||
        resolved?.data?.candles ||
        resolved?.data ||
        resolved?.result ||
        (Array.isArray(resolved) ? resolved : null);

    if (!Array.isArray(arr) || arr.length === 0) {
        console.log('[parseCandlesFromRaw] could not find array. top-level keys:', raw ? Object.keys(raw).slice(0, 5) : 'null',
            'sample[0]:', resolved && typeof resolved === 'object' ? JSON.stringify(Object.values(resolved)[0])?.slice(0, 120) : 'n/a');
        return [];
    }
    console.log(`[parseCandlesFromRaw] found ${arr.length} candles ✅`);
    return arr.map(c => {
        if (Array.isArray(c)) {
            return { ts: c[0], open: +c[1], high: +c[2], low: +c[3], close: +c[4], volume: +c[5] };
        }
        return { ts: c.timestamp || c.ts, open: +c.open, high: +c.high, low: +c.low, close: +c.close, volume: +(c.volume || 0) };
    }).filter(c => c.close > 0).sort((a, b) => a.ts - b.ts);
}

// ── Shared helper: build technicals response payload from candle array ───────
function buildTechnicalsFromCandles(candles, symbol, source) {
    const lastClose = candles[candles.length - 1].close;
    const closes = candles.map(c => c.close);

    // RSI (14)
    const rsiArr = computeRsi(closes, 14);
    const rsi = rsiArr[rsiArr.length - 1];

    // EMA (20 and 12/26 for MACD)
    const ema20Arr = computeEma(closes, 20);
    const ema12Arr = computeEma(closes, 12);
    const ema26Arr = computeEma(closes, 26);

    // MACD line = EMA12 - EMA26
    const macdLine = ema12Arr.map((v, i) => (v != null && ema26Arr[i] != null) ? v - ema26Arr[i] : null);
    const macdReal = macdLine.filter(v => v != null);
    const signalArr = computeEma(macdReal, 9);

    const macd = macdReal[macdReal.length - 1];
    const signal = signalArr[signalArr.length - 1];
    const histogram = macd != null && signal != null ? macd - signal : null;

    // ADX (14)
    const { adx: adxArr } = computeAdx(candles, 14);
    const adx = adxArr[adxArr.length - 1];

    // SuperTrend (10, 3)
    const stDir = computeSupertrend(candles, 10, 3);
    const st = stDir[stDir.length - 1]; // 1 = bullish, -1 = bearish

    // SMA 20 (from actual candles — correct ₹ values)
    const sma20 = closes.slice(-20).reduce((a, b) => a + b, 0) / Math.min(20, closes.length);

    // EMA 20 last value
    const ema20 = ema20Arr[ema20Arr.length - 1];

    // Bollinger Bands (20, ±2σ)
    const bbCloses = closes.slice(-20);
    const bbMean = bbCloses.reduce((a, b) => a + b, 0) / bbCloses.length;
    const bbStd = Math.sqrt(bbCloses.reduce((s, v) => s + (v - bbMean) ** 2, 0) / bbCloses.length);
    const bbUpper = bbMean + 2 * bbStd;
    const bbLower = bbMean - 2 * bbStd;

    return {
        success: true,
        live: true,
        symbol,
        lastClose,
        source,
        candleData: candles.map(c => ({ ts: c.ts, open: +c.open.toFixed(2), high: +c.high.toFixed(2), low: +c.low.toFixed(2), close: +c.close.toFixed(2), volume: c.volume })),
        indicators: {
            rsi_14: rsi != null ? +rsi.toFixed(2) : null,
            sma_20: sma20 != null ? +sma20.toFixed(2) : null,
            ema_20: ema20 != null ? +ema20.toFixed(2) : null,
            macd: macd != null ? +macd.toFixed(4) : null,
            macd_signal: signal != null ? +signal.toFixed(4) : null,
            macd_histogram: histogram != null ? +histogram.toFixed(4) : null,
            adx_14: adx != null ? +adx.toFixed(2) : null,
            supertrend_direction: st,
            supertrend_label: st === 1 ? 'BULLISH' : st === -1 ? 'BEARISH' : null,
            bb_upper: +bbUpper.toFixed(2),
            bb_lower: +bbLower.toFixed(2),
        },
    };
}

app.get('/api/etf-technicals', async (req, res) => {
    try {
        const symbol = (req.query.symbol || '').toUpperCase();
        const exchange = (req.query.exchange || 'NSE').toUpperCase();
        const days = parseInt(req.query.days || '90');

        // Cache check (5 min for technicals)
        const techCk = `tech_${symbol}_${exchange}_${days}`;
        const cachedTech = cacheGet(techCk);
        if (cachedTech) {
            console.log(`[etf-technicals] Cache hit for ${symbol}`);
            return res.json(cachedTech);
        }

        let candles = null;
        let source = null;

        // ── Try 1: Groww MCP (primary) ──────────────────────────────────────
        try {
            const now = new Date();
            const start = new Date(now.getTime() - days * 86400000);
            const fmt = d => d.toISOString().slice(0, 10) + ' 00:00:00';

            const result = await callTool('fetch_historical_candle_data', {
                trading_symbol: symbol,
                start_time: fmt(start),
                end_time: fmt(now),
                interval_in_minutes: '1440',
                exchange,
                segment: 'CASH',
            });
            const parsed = parseResult(result);
            const rawCandles = parsed?.data || parsed?.result?.data || (Array.isArray(parsed) ? parsed : []);
            candles = rawCandles.map(c => ({
                ts: c.timestamp || c.ts || (c.date ? new Date(c.date).getTime() : 0),
                open: +(c.open ?? 0),
                high: +(c.high ?? 0),
                low: +(c.low ?? 0),
                close: +(c.close ?? 0),
                volume: +(c.volume ?? 0),
            })).filter(c => c.close > 0 && c.ts > 0);

            if (candles.length >= 15) {
                source = 'groww';
                console.log(`[etf-technicals] Groww MCP: ${candles.length} candles for ${symbol}`);
            } else {
                console.log(`[etf-technicals] Groww MCP returned too few candles (${candles.length}) for ${symbol}, trying Yahoo…`);
                candles = null;
            }
        } catch (growwErr) {
            console.log(`[etf-technicals] Groww MCP failed for ${symbol}: ${growwErr.message}, trying Yahoo…`);
        }

        // ── Try 2: Yahoo Finance (fallback) ─────────────────────────────────
        if (!candles) {
            const yahooSym = YAHOO_INDEX_MAP[symbol] || `${symbol}${exchange === 'BSE' ? '.BO' : '.NS'}`;
            const range = days <= 30 ? '1mo' : days <= 90 ? '3mo' : '6mo';
            const url = `https://query1.finance.yahoo.com/v8/finance/chart/${yahooSym}?interval=1d&range=${range}`;

            console.log(`[etf-technicals] Fetching Yahoo Finance: ${url}`);

            if (!yahooLimiter.canProceed()) throw new Error('Yahoo rate limit exceeded');
            const fetchRes = await yahooBreaker.execute(
                async () => {
                    const r = await fetch(url, {
                        headers: { 'User-Agent': 'Mozilla/5.0', 'Accept': 'application/json' },
                        signal: AbortSignal.timeout(15000),
                    });
                    if (!r.ok) throw new Error(`Yahoo Finance HTTP ${r.status} for ${yahooSym}`);
                    return r;
                },
                () => { throw new Error(`Yahoo circuit open for ${yahooSym}`); }
            );
            const yData = await fetchRes.json();

            const result = yData?.chart?.result?.[0];
            if (!result) throw new Error(`Yahoo Finance returned no result for ${yahooSym}`);

            const timestamps = result.timestamp || [];
            const q = result.indicators?.quote?.[0] || {};
            candles = timestamps.map((ts, i) => ({
                ts: ts * 1000,
                open: +(q.open?.[i] ?? 0),
                high: +(q.high?.[i] ?? 0),
                low: +(q.low?.[i] ?? 0),
                close: +(q.close?.[i] ?? 0),
                volume: +(q.volume?.[i] ?? 0),
            })).filter(c => c.close > 0);

            console.log(`[etf-technicals] Yahoo: ${candles.length} candles for ${yahooSym}`);
            source = 'yahoo';
        }

        if (!candles || candles.length < 15) {
            return res.json({ success: false, error: `Not enough candles (${candles?.length || 0}) for ${symbol}` });
        }

        const respPayload = buildTechnicalsFromCandles(candles, symbol, source);
        cacheSet(techCk, respPayload, getSmartTTL(300000)); // 5-min base, smart-extended after hours
        res.json(respPayload);
    } catch (e) {
        const stale = cacheGetStale(`tech_${(req.query.symbol || '').toUpperCase()}_${(req.query.exchange || 'NSE').toUpperCase()}_${parseInt(req.query.days || '90')}`);
        if (stale) return res.json({ ...stale, stale: true });
        res.status(500).json({ success: false, error: e.message });
    }
});


// ── CHART CANDLES (Groww MCP primary + Yahoo Finance fallback) ───────────────
// Yahoo index symbol mapping for Indian indices
const YAHOO_INDEX_MAP = {
    'NIFTY': '^NSEI', 'NIFTY 50': '^NSEI', 'NIFTY50': '^NSEI',
    'BANKNIFTY': '^NSEBANK', 'NIFTYBANK': '^NSEBANK',
    'FINNIFTY': 'NIFTY_FIN_SERVICE.NS',
    'NIFTYIT': '^CNXIT', 'NIFTY IT': '^CNXIT',
    'SENSEX': '^BSESN', 'BSE SENSEX': '^BSESN',
};

app.get('/api/chart-candles', async (req, res) => {
    const symbol = (req.query.symbol || '').toUpperCase();
    const exchange = (req.query.exchange || 'NSE').toUpperCase();
    const range = req.query.range || '3mo';
    trackSymbolAccess(symbol);

    // ── Cache check ─────────────────────────────────────────────────────────
    const candleCk = `chart_candles_${symbol}_${exchange}_${range}`;
    const cachedCandles = cacheGet(candleCk);
    if (cachedCandles) {
        console.log(`[chart-candles] Cache hit for ${symbol} ${range}`);
        return res.json(cachedCandles);
    }

    // Pick best interval for each range
    const intervalMap = { '1d': '5m', '5d': '15m', '1mo': '1d', '3mo': '1d', '6mo': '1d', '1y': '1d', '2y': '1wk', '5y': '1wk', 'max': '1mo' };
    const interval = intervalMap[range] || '1d';

    // Intraday ranges get shorter cache, daily+ get longer
    const baseTTL = ['1d', '5d'].includes(range) ? 120000 : 300000; // 2min intraday, 5min daily+

    // ── Try 1: Groww MCP (primary for all users) ────────────────────────────
    try {
        const rangeDaysMap = { '1d': 1, '5d': 5, '1mo': 30, '3mo': 90, '6mo': 180, '1y': 365, '2y': 730, '5y': 1825, 'max': 3650 };
        const days = rangeDaysMap[range] || 90;
        const mcpIntervalMap = { '5m': '5', '15m': '10', '1d': '1440', '1wk': '10080', '1mo': '10080' };
        const mcpInterval = mcpIntervalMap[interval] || '1440';

        const now = new Date();
        const start = new Date(now.getTime() - days * 86400000);
        const fmt = d => d.toISOString().slice(0, 10) + ' 00:00:00';

        const result = await callTool('fetch_historical_candle_data', {
            trading_symbol: symbol,
            start_time: fmt(start),
            end_time: fmt(now),
            interval_in_minutes: mcpInterval,
            exchange,
            segment: 'CASH',
        });
        const candles = parseCandlesFromRaw(parseResult(result));

        if (candles.length > 3) {
            const payload = { success: true, candles, interval: mcpInterval, range, source: 'groww' };
            cacheSet(candleCk, payload, getSmartTTL(baseTTL));
            return res.json(payload);
        }
        throw new Error('Groww MCP returned too few candles');
    } catch (growwErr) {
        console.log(`⚠️ chart-candles Groww MCP failed for ${symbol}: ${growwErr.message}, falling back to Yahoo…`);
    }

    // ── Try 2: Yahoo Finance (fallback) ─────────────────────────────────────
    try {
        const yahooSym = YAHOO_INDEX_MAP[symbol] || `${symbol}${exchange === 'BSE' ? '.BO' : '.NS'}`;
        const url = `https://query1.finance.yahoo.com/v8/finance/chart/${yahooSym}?interval=${interval}&range=${range}`;

        if (!yahooLimiter.canProceed()) throw new Error('Yahoo rate limit exceeded');
        const fetchRes = await yahooBreaker.execute(
            async () => {
                const r = await fetch(url, {
                    headers: { 'User-Agent': 'Mozilla/5.0', 'Accept': 'application/json' },
                    signal: AbortSignal.timeout(12000),
                });
                if (!r.ok) throw new Error(`Yahoo HTTP ${r.status}`);
                return r;
            },
            () => { throw new Error(`Yahoo circuit open for ${yahooSym}`); }
        );
        const yData = await fetchRes.json();

        const result = yData?.chart?.result?.[0];
        if (!result) throw new Error('No chart result from Yahoo Finance');

        const timestamps = result.timestamp || [];
        const q = result.indicators?.quote?.[0] || {};
        const candles = timestamps.map((ts, i) => ({
            ts: ts * 1000,
            open: +(q.open?.[i] ?? 0),
            high: +(q.high?.[i] ?? 0),
            low: +(q.low?.[i] ?? 0),
            close: +(q.close?.[i] ?? 0),
        })).filter(c => c.close > 0);

        if (candles.length > 3) {
            const payload = { success: true, candles, interval, range, source: 'yahoo' };
            cacheSet(candleCk, payload, getSmartTTL(baseTTL));
            return res.json(payload);
        }
        throw new Error('Yahoo returned too few candles');
    } catch (yahooErr) {
        console.log(`⚠️ chart-candles Yahoo also failed for ${symbol}: ${yahooErr.message}`);
        const stale = cacheGetStale(candleCk);
        if (stale) return res.json({ ...stale, _stale: true });
        res.status(500).json({ success: false, error: `Chart data unavailable for ${symbol} (Groww + Yahoo both failed)` });
    }
});

// ── TECHNICALS ─────────────────────────────────────────────────────────────

app.get('/api/technicals', async (req, res) => {
    // get_historical_technical_indicators — cached 2min base, smart-extended
    const symbol = (req.query.symbol || 'RELIANCE').toUpperCase();
    const days = parseInt(req.query.days || '60');
    const exchange = (req.query.exchange || 'NSE').toUpperCase();
    const ck = `tech_ind_${symbol}_${exchange}_${days}`;
    const cached = cacheGet(ck);
    if (cached) return res.json({ success: true, data: cached });
    try {
        const now = new Date(); const start = new Date(now - days * 86400000);
        const fmt = d => d.toISOString().slice(0, 10) + ' 00:00:00';
        const result = await callTool('get_historical_technical_indicators', {
            trading_symbol: symbol, start_time: fmt(start), end_time: fmt(now),
            interval_in_minutes: '1440', exchange,
            indicators: ['sma', 'ema', 'rsi', 'macd', 'bollinger', 'supertrend', 'adx', 'vwap'],
        });
        const data = normalizeTechnicals(parseResult(result));
        cacheSet(ck, data, getSmartTTL(120000));
        res.json({ success: true, data });
    } catch (e) {
        const stale = cacheGetStale(ck);
        if (stale) return res.json({ success: true, data: stale, _stale: true });
        res.status(500).json({ success: false, error: e.message });
    }
});

app.get('/api/patterns', async (req, res) => {
    // get_historical_candlestick_patterns — cached 5min base, smart-extended
    const symbol = (req.query.symbol || 'RELIANCE').toUpperCase();
    const days = parseInt(req.query.days || '30');
    const ck = `patterns_${symbol}_${days}`;
    const cached = cacheGet(ck);
    if (cached) return res.json({ success: true, data: cached });
    try {
        const now = new Date(); const start = new Date(now - days * 86400000);
        const fmt = d => d.toISOString().slice(0, 10) + ' 00:00:00';
        const result = await callTool('get_historical_candlestick_patterns', {
            trading_symbol: symbol, start_time: fmt(start), end_time: fmt(now),
            interval_in_minutes: '1440',
        });
        const data = normalizePatterns(parseResult(result));
        cacheSet(ck, data, getSmartTTL(300000));
        res.json({ success: true, data });
    } catch (e) {
        const stale = cacheGetStale(ck);
        if (stale) return res.json({ success: true, data: stale, _stale: true });
        res.status(500).json({ success: false, error: e.message });
    }
});

// ── SCREENERS ──────────────────────────────────────────────────────────────

app.get('/api/screener/technical', async (req, res) => {
    // fetch_technical_screener
    const { filters } = req.query;
    let request = {};
    try { request = JSON.parse(decodeURIComponent(filters || '{}')); } catch { }
    await proxy(res, 'fetch_technical_screener', { request });
});

app.get('/api/screener/fundamental', async (req, res) => {
    const { q = '', limit = 20 } = req.query;
    const query = q.toLowerCase();

    // Map query keywords → Groww discovery filter types (always reliable)
    const FILTER_MAP = [
        { keys: ['dividend', 'income', 'yield', 'payout'], filters: ['HIGH_DIVIDEND', 'POPULAR_STOCKS_DIVIDEND'] },
        { keys: ['momentum', '52 week', '52w', 'breakout'], filters: ['HIGH_MOMENTUM', 'YEARLY_HIGH'] },
        { keys: ['growth', 'revenue', 'earnings', 'eps'], filters: ['HIGH_GROWTH', 'POPULAR_STOCKS_MOST_BOUGHT_BY_TURNOVER'] },
        { keys: ['oversold', 'rsi', 'technically', 'buyzone'], filters: ['POPULAR_STOCKS_INTRADAY_VOLUME', 'VOLUME_SHOCKERS'] },
        { keys: ['value', 'pe', 'pb', 'undervalued', 'cheap'], filters: ['POPULAR_STOCKS_MOST_BOUGHT_DELIVERY', 'ANALYST_RATING'] },
        { keys: ['debt', 'balance sheet', 'cash', 'zero debt'], filters: ['POPULAR_STOCKS_BLUECHIP', 'ANALYST_RATING'] },
        { keys: ['roce', 'roic', 'margins', 'quality'], filters: ['ANALYST_RATING', 'POPULAR_STOCKS_BLUECHIP'] },
        { keys: ['bluechip', 'large cap', 'blue chip'], filters: ['POPULAR_STOCKS_BLUECHIP', 'TOP_GAINERS_LARGE'] },
        { keys: ['small cap', 'smallcap', 'gem'], filters: ['TOP_GAINERS_SMALL', 'HIGH_GROWTH'] },
        { keys: ['turnaround', 'recovery', 'improving'], filters: ['VOLUME_SHOCKERS', 'TOP_GAINERS', 'HIGH_MOMENTUM'] },
        { keys: ['peg', 'garp', 'reasonable price'], filters: ['ANALYST_RATING', 'HIGH_GROWTH'] },
        { keys: ['it', 'tech', 'technology', 'software'], filters: ['POPULAR_STOCKS_MOST_BOUGHT_BY_TURNOVER', 'TOP_GAINERS'] },
        { keys: ['pharma', 'healthcare', 'medicine'], filters: ['ANALYST_RATING', 'TOP_GAINERS'] },
        { keys: ['deep value', 'ev', 'ebitda'], filters: ['POPULAR_STOCKS_MOST_BOUGHT_DELIVERY', 'TOP_GAINERS_LARGE'] },
        { keys: ['psu', 'public sector', 'government'], filters: ['HIGH_DIVIDEND', 'POPULAR_STOCKS_BLUECHIP', 'TOP_GAINERS'] },
        { keys: ['railway', 'defense', 'order book'], filters: ['HIGH_MOMENTUM', 'HIGH_GROWTH'] },
    ];

    // Find best matching filter set — use valid Groww filter as fallback
    let discoveryFilters = ['ANALYST_RATING', 'HIGH_GROWTH'];
    for (const { keys, filters } of FILTER_MAP) {
        if (keys.some(k => query.includes(k))) { discoveryFilters = filters; break; }
    }

    // Cache key based on the resolved filter set (not raw query) to maximise cache hits across similar queries
    const screenerCk = `screener_fund_${discoveryFilters.join('_')}`;
    const cachedScreener = cacheGet(screenerCk);
    if (cachedScreener) {
        // Still apply PSU post-filter and limit on the cached set
        let cached = [...cachedScreener];
        if (query.includes('psu') || query.includes('public sector') || query.includes('government')) {
            const PSU_SYMBOLS = new Set([
                'SBIN', 'PNB', 'BOB', 'CANBK', 'UNIONBANK', 'INDIANB', 'BANKINDIA', 'IOB', 'CENTRALBK', 'MAHABANK', 'UCOBANK', 'PSB',
                'ONGC', 'OIL', 'COALINDIA', 'NTPC', 'POWERGRID', 'GAIL', 'IOC', 'BPCL', 'HPCL',
                'BHEL', 'BEL', 'HAL', 'MAZDOCK', 'COCHINSHIP', 'GRSE', 'BDL',
                'IRFC', 'RVNL', 'IRCTC', 'RAILTEL', 'RITES', 'SJVN', 'NHPC', 'NLCINDIA', 'HUDCO', 'IREDA', 'PFC', 'RECLTD',
                'SAIL', 'NMDC', 'MOIL', 'LICI', 'GICRE', 'NIACL', 'IRCON', 'ENGINERSIN', 'NBCC', 'MMTC', 'ITI'
            ]);
            cached = cached.filter(s => PSU_SYMBOLS.has(s.symbol) || PSU_SYMBOLS.has(s.symbol.replace('.NS', '').replace('.BO', '')));
        }
        return res.json({ success: true, data: cached.slice(0, parseInt(limit)), filters_used: discoveryFilters, _cached: true });
    }

    try {
        const isPsuQuery = query.includes('psu') || query.includes('public sector') || query.includes('government');
        const result = await callTool('fetch_market_movers_and_trending_stocks_funds', {
            discovery_filter_types: discoveryFilters,
            size: isPsuQuery ? 250 : parseInt(limit) * 3,
            page: 0,
        });
        const raw = parseResult(result);
        // Groww movers shape: raw.result.data.FILTER_KEY[].{ company:{nseScriptCode,companyName,imageUrl}, stats:{ltp,dayChange,...} }
        const src = raw?.result?.data || raw?.data || raw?.result || raw || {};

        // Known ETF/Index Fund symbol patterns to filter out from stock screener
        const ETF_PATTERNS = /BEES$|NIFTY|GOLDETF|SILV|GOLD|LIQUIDETF|LIQUIDCASE|LIQUID|ARBITRAGE|ETF|MIDCAPETF|SENSEXETF|CPSE|MAFANG|GROWW50|GROWWNIFTY|CPSEETF|BANKBEES|JUNIORBEES|ICICIB22|HDFCNIFTY|SBINIFTY|^(TATAGOLD|TATSILV|GOLDBEES|SILVERBEES|LIQUIDBEES|ICICILIQ|AXISLIQUID|KOTAKGOLD|HDFCGOLD|NIPPONBEES|MIRAE|HDFC|KOTAK|SBI|UTI|AXIS|NIPPON|ICICIH)/;

        // Collect stocks from all returned filter buckets, excluding ETFs/MFs
        let stocks = [];
        for (const key of Object.keys(src)) {
            const bucket = src[key];
            if (!Array.isArray(bucket)) continue;
            stocks = stocks.concat(bucket.map(s => ({
                symbol: s.company?.nseScriptCode || s.nseScriptCode || s.symbol || '',
                company_name: s.company?.companyName || s.companyName || s.name || '',
                ltp: s.stats?.ltp ?? s.ltp ?? 0,
                day_change_perc: +(s.stats?.dayChangePerc ?? s.dayChangePerc ?? 0).toFixed(2),
                logo: s.company?.imageUrl || null,
                filter: key,
            }))).filter(s => s.symbol && !ETF_PATTERNS.test(s.symbol));
        }

        // Also filter out items where company name contains ETF/Fund indicators
        stocks = stocks.filter(s => {
            const cn = (s.company_name || '').toLowerCase();
            return !cn.includes(' etf') && !cn.includes('exchange traded') && !cn.includes('index fund') && !cn.includes('liquid fund');
        });

        // Deduplicate by symbol
        const seen = new Set();
        stocks = stocks.filter(s => { if (seen.has(s.symbol)) return false; seen.add(s.symbol); return true; });

        // Cache the full deduped stock list (before PSU filter and limit)
        cacheSet(screenerCk, stocks, getSmartTTL(300000)); // 5-min cache

        // Apply strict filtering for PSU
        if (isPsuQuery) {
            const PSU_SYMBOLS = new Set([
                'SBIN', 'PNB', 'BOB', 'CANBK', 'UNIONBANK', 'INDIANB', 'BANKINDIA', 'IOB', 'CENTRALBK', 'MAHABANK', 'UCOBANK', 'PSB',
                'ONGC', 'OIL', 'COALINDIA', 'NTPC', 'POWERGRID', 'GAIL', 'IOC', 'BPCL', 'HPCL',
                'BHEL', 'BEL', 'HAL', 'MAZDOCK', 'COCHINSHIP', 'GRSE', 'BDL',
                'IRFC', 'RVNL', 'IRCTC', 'RAILTEL', 'RITES', 'SJVN', 'NHPC', 'NLCINDIA', 'HUDCO', 'IREDA', 'PFC', 'RECLTD',
                'SAIL', 'NMDC', 'MOIL', 'LICI', 'GICRE', 'NIACL', 'IRCON', 'ENGINERSIN', 'NBCC', 'MMTC', 'ITI'
            ]);
            stocks = stocks.filter(s => PSU_SYMBOLS.has(s.symbol) || PSU_SYMBOLS.has(s.symbol.replace('.NS', '').replace('.BO', '')));
        }
        
        // Slice to limit
        stocks = stocks.slice(0, parseInt(limit));

        res.json({ success: true, data: stocks, filters_used: discoveryFilters });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});

// ── FUNDAMENTALS ───────────────────────────────────────────────────────────

app.get('/api/fundamentals', async (req, res) => {
    // fetch_stocks_fundamental_data — cached 10min base, smart-extended
    const symbol = req.query.symbol || 'reliance';
    const view = req.query.view || 'stats_only';
    const ck = `fundamentals_${symbol.toUpperCase()}_${view}`;
    const cached = cacheGet(ck);
    if (cached) {
        // Skip incomplete cached data so Yahoo enrichment can fill gaps
        const _CRITICAL = ['peRatio', 'pbRatio', 'epsTtm', 'debtToEquity', 'netProfitMargin'];
        const _cachedStats = cached?.stats || {};
        const _present = _CRITICAL.filter(f => _cachedStats[f] != null).length;
        if (_present >= 3) return res.json({ success: true, data: cached }); // Good enough — serve it
        // else fall through and re-fetch with Yahoo enrichment
        console.log(`[fundamentals] Cache for ${symbol} is incomplete (${_present}/5 critical fields) — re-fetching…`);
    }
    try {
        let resolved = symbol;
        // Step 1: Resolve NSE ticker → proper company name to avoid fuzzy mismatches (e.g. BEL → Belrise)
        try {
            const curateRes = await callTool('curate_symbols', { query: symbol, entity_type: 'stocks' });
            const curated = parseResult(curateRes);
            const matches = Array.isArray(curated?.result) ? curated.result
                : Array.isArray(curated) ? curated : [];
            const exact = matches.find(m => (m.symbol || '').toUpperCase() === symbol.toUpperCase());
            if (exact) {
                resolved = exact.company_short_name || exact.title || symbol;
            }
        } catch { /* fallback to raw ticker */ }

        const result = await callTool('fetch_stocks_fundamental_data', {
            company_names: [resolved.toLowerCase()], view,
            stats: ['marketCap', 'peRatio', 'pbRatio', 'roe', 'epsTtm', 'dividendYieldInPercent',
                'industryPe', 'bookValue', 'debtToEquity', 'faceValue', 'returnOnAssets',
                'operatingProfitMargin', 'netProfitMargin', 'currentRatio', 'evToEbitda',
                'priceToSales', 'pegRatio', 'roic'],
        });
        const raw = parseResult(result);
        let data = normalizeFundamentals(raw, symbol);
        if (!data) throw new Error('No data from Groww');
        // Enrich with Yahoo if Groww returned incomplete fundamentals
        data = await enrichFromYahoo(symbol, data);
        cacheSet(ck, data, getSmartTTL(600000));
        res.json({ success: true, data });
    } catch (e) {
        // Full BSE fallback — when Groww MCP fails entirely
        try {
            console.log(`[fundamentals] Groww failed (${e.message}), trying BSE for ${symbol}…`);
            const bseData = await fetchBseFundamentals(symbol);
            if (bseData) {
                cacheSet(ck, bseData, getSmartTTL(600000));
                return res.json({ success: true, data: bseData });
            }
        } catch (bErr) {
            console.log(`[fundamentals] BSE also failed for ${symbol}: ${bErr.message}`);
        }
        const stale = cacheGetStale(ck);
        if (stale) return res.json({ success: true, data: stale, _stale: true });
        res.status(500).json({ success: false, error: e.message });
    }
});

// ── MARKET MOVERS ──────────────────────────────────────────────────────────

app.get('/api/movers', async (req, res) => {
    // fetch_market_movers_and_trending_stocks_funds — cached 1min base, smart-extended
    const filters = (req.query.filters || 'TOP_GAINERS,TOP_LOSERS,VOLUME_SHOCKERS').split(',');
    const ck = `movers_${filters.join('_')}`;
    const cached = cacheGet(ck);
    if (cached) return res.json({ success: true, data: cached });
    try {
        const result = await callTool('fetch_market_movers_and_trending_stocks_funds', {
            discovery_filter_types: filters, size: 6,
        });
        const data = normalizeMovers(parseResult(result));
        cacheSet(ck, data, getSmartTTL(60000));
        res.json({ success: true, data });
    } catch (e) {
        const stale = cacheGetStale(ck);
        if (stale) return res.json({ success: true, data: stale, _stale: true });
        res.status(500).json({ success: false, error: e.message });
    }
});

// ── FNO ────────────────────────────────────────────────────────────────────

app.get('/api/fno/curated', async (req, res) => {
    // fetch_curated_fno
    const { filters = 'GAINERS,LOSERS,TOP_TRADED', size = 10 } = req.query;
    await proxy(res, 'fetch_curated_fno', {
        fno_filter_types: filters.split(','), size: parseInt(size),
    });
});

app.get('/api/fno/contracts', async (req, res) => {
    // fno_mcx_contracts_search_tool
    await proxy(res, 'fno_mcx_contracts_search_tool', { search_term: req.query.q || '' });
});

app.get('/api/fno/straddle', async (req, res) => {
    // get_atm_straddle_chart
    const { symbol = 'NIFTY', expiry, date, interval = 5 } = req.query;
    await proxy(res, 'get_atm_straddle_chart', {
        symbol, expiry_date: expiry || null, trading_date: date || null, interval: parseInt(interval),
    });
});

app.get('/api/fno/oi', async (req, res) => {
    // get_open_interest_analysis
    const { symbol = 'NIFTY', view = 'all', start, end, expiry } = req.query;
    await proxy(res, 'get_open_interest_analysis', {
        symbol, view, start_time: start || null, end_time: end || null, expiry_date: expiry || null,
    });
});

// ── IPO ────────────────────────────────────────────────────────────────────

app.get('/api/ipo', async (req, res) => {
    // fetch_ipo_listings — cached (IPO data changes infrequently)
    const { view = 'all' } = req.query;
    const ck = `ipo_listings_${view}`;
    const cached = cacheGet(ck);
    if (cached) return sendCachedJson(res, cached, ck, { source: 'groww-mcp' });
    try {
        const result = await coalescedFetch(ck, async () => {
            const raw = await callTool('fetch_ipo_listings', { view });
            return parseResult(raw);
        });
        cacheSet(ck, result, getSmartTTL(900000));
        res.json({ success: true, data: result });
    } catch (e) {
        const stale = cacheGetStale(ck);
        if (stale) return sendCachedJson(res, stale, ck, { stale: true, source: 'groww-mcp' });
        res.status(500).json({ success: false, error: e.message });
    }
});

app.get('/api/ipo/details', async (req, res) => {
    // fetch_ipo_details
    const names = (req.query.names || '').split(',').filter(Boolean);
    await proxy(res, 'fetch_ipo_details', { company_names: names });
});

// ── PORTFOLIO & POSITIONS ──────────────────────────────────────────────────

app.get('/api/portfolio', async (req, res) => {
    // get_equity_portfolio_holdings
    await proxy(res, 'get_equity_portfolio_holdings', {
        extra_cols: ['quantity', 'average_price', 'invested_value', 'title'],
    });
});

app.get('/api/positions', async (req, res) => {
    // get_my_trading_positions_today
    await proxy(res, 'get_my_trading_positions_today', {});
});

app.get('/api/position', async (req, res) => {
    // get_specific_stock_position
    const { symbol = 'RELIANCE', segment = 'CASH' } = req.query;
    await proxy(res, 'get_specific_stock_position', { trading_symbol: symbol.toUpperCase(), segment });
});

// ── MARGIN ─────────────────────────────────────────────────────────────────

app.get('/api/margin', async (req, res) => {
    // get_available_margin_details
    await proxy(res, 'get_available_margin_details', {});
});

// ── MUTUAL FUNDS ───────────────────────────────────────────────────────────

app.get('/api/mf', async (req, res) => {
    // get_mutualfund_details
    await proxy(res, 'get_mutualfund_details', {});
});

// ── CALENDAR ───────────────────────────────────────────────────────────────

app.get('/api/calendar', async (req, res) => {
    // resolve_market_time_and_calendar
    const { unit, position, periods } = req.query;
    await proxy(res, 'resolve_market_time_and_calendar', {
        time_period_unit: unit || null,
        period_relative_position: position || null,
        number_of_periods: periods ? parseInt(periods) : null,
    });
});

// ── SCREENER ────────────────────────────────────────────────────────────────
// Note: /api/screener/fundamental is defined above at line ~2616
// Note: /api/screener/technical is defined above at line ~2608 — no duplicate needed

// ── GREEKS ─────────────────────────────────────────────────────────────────

app.get('/api/greeks', async (req, res) => {
    // get_greeks_for_fno_contract
    const { queries, expiry } = req.query;
    await proxy(res, 'get_greeks_for_fno_contract', {
        search_queries: queries.split(','), expiry,
    });
});

// ─── Stock News ─────────────────────────────────────────────────────────────
const NEWS_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';

function parseRssItems(xml, limit = 10) {
    const items = [];
    for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
        const b = m[1];
        const strip = s => (s || '').replace(/<!\[CDATA\[/g, '').replace(/\]\]>/g, '').replace(/<[^>]+>/g, '').trim();
        const title = strip(b.match(/<title[^>]*>([\s\S]*?)<\/title>/)?.[1]);
        const link = strip(b.match(/<link>([\s\S]*?)<\/link>/)?.[1])
            || strip(b.match(/<guid[^>]*>([\s\S]*?)<\/guid>/)?.[1]);
        const pubDate = strip(b.match(/<pubDate>([\s\S]*?)<\/pubDate>/)?.[1]);
        const publisher = strip(b.match(/<source[^>]*>([\s\S]*?)<\/source>/)?.[1])
            || strip(b.match(/<dc:creator>([\s\S]*?)<\/dc:creator>/)?.[1]);
        const thumb = b.match(/url="([^"]+\.(jpg|jpeg|png|webp)[^"]*)"/i)?.[1] || null;
        if (title && link) items.push({ title, link, publisher, publishedAt: pubDate ? new Date(pubDate).toISOString() : null, thumbnail: thumb });
        if (items.length >= limit) break;
    }
    return items;
}

/** GET /api/news?symbol=RELIANCE&name=Reliance+Industries&limit=8
 *  Returns latest stock-specific news. Uses 30-day date filter (widens to 90 if sparse). */
app.get('/api/news', async (req, res) => {
    const symbol = (req.query.symbol || '').toUpperCase().trim();
    const name = (req.query.name || symbol).trim();
    const limit = Math.min(parseInt(req.query.limit) || 8, 15);
    if (!symbol) return res.status(400).json({ success: false, error: 'symbol required' });

    const ck = `news_${symbol}`;
    const cached = cacheGet(ck);
    if (cached) return sendCachedJson(res, cached, ck, { source: 'google-news' });

    const fetchGNews = async (daysBack) => {
        const after = new Date(Date.now() - daysBack * 864e5).toISOString().slice(0, 10);
        const q = encodeURIComponent(`"${name}" OR "${symbol}" NSE India after:${after}`);
        const resp = await fetch(`https://news.google.com/rss/search?q=${q}&hl=en-IN&gl=IN&ceid=IN:en`, {
            headers: { 'User-Agent': NEWS_UA, 'Accept-Language': 'en-IN,en;q=0.9' },
            signal: AbortSignal.timeout(9000),
        });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        return parseRssItems(await resp.text(), limit);
    };

    try {
        const items = await coalescedFetch(ck, async () => {
            let results = await fetchGNews(30);
            if (results.length < 3) results = await fetchGNews(90);
            return results;
        });
        cacheSet(ck, items, getSmartTTL(300000));
        return res.json({ success: true, data: items, source: 'Google News' });
    } catch (e) {
        const stale = cacheGetStale(ck);
        if (stale) return sendCachedJson(res, stale, ck, { stale: true, source: 'google-news' });
        return res.json({ success: false, data: [], source: null, error: e.message });
    }
});

// ─── Auth: Server-side Google token verification ─────────────────────────────
app.post('/api/auth/verify', async (req, res) => {
    if (!oauthClient) {
        return res.status(503).json({ success: false, error: 'Google OAuth not configured on server' });
    }
    const { credential } = req.body;
    if (!credential) {
        return res.status(400).json({ success: false, error: 'credential required' });
    }
    try {
        const ticket = await oauthClient.verifyIdToken({
            idToken: credential,
            audience: GOOGLE_CLIENT_ID,
        });
        const payload = ticket.getPayload();
        res.json({
            success: true,
            data: {
                sub: payload.sub,
                email: payload.email,
                name: payload.name,
                picture: payload.picture,
                emailVerified: payload.email_verified,
                exp: payload.exp,
            },
        });
    } catch (e) {
        res.status(401).json({ success: false, error: 'Invalid token', detail: e.message });
    }
});

// ─── Serve Vite build (production) ────────────────────────────────────────────
const distPath = path.join(__dirname, '..', 'dist');
app.use(express.static(distPath));
app.get('{*path}', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(distPath, 'index.html'));
});

// ─── Start ────────────────────────────────────────────────────────────────────
restoreCacheSnapshot();
startMcp();
startBackgroundRefresh();
app.listen(PORT, () => {
    console.log(`\n🚀 Simplify Proxy → http://localhost:${PORT}`);
    console.log(`\nAll Groww MCP tools enabled:`);
    console.log(`  GET /api/ltp?symbols=RELIANCE,TCS`);
    console.log(`  GET /api/fundamentals?symbol=RELIANCE`);
    console.log(`  GET /api/technicals?symbol=RELIANCE&days=60`);
    console.log(`  GET /api/patterns?symbol=RELIANCE`);
    console.log(`  GET /api/candles?symbol=RELIANCE&start=2026-01-01&end=2026-03-01`);
    console.log(`  GET /api/depth?symbol=RELIANCE`);
    console.log(`  GET /api/search?q=reliance`);
    console.log(`  GET /api/screener/fundamental?q=high ROE low debt`);
    console.log(`  GET /api/screener/technical`);
    console.log(`  GET /api/movers?filters=TOP_GAINERS,TOP_LOSERS`);
    console.log(`  GET /api/fno/curated`);
    console.log(`  GET /api/fno/oi?symbol=NIFTY`);
    console.log(`  GET /api/fno/straddle?symbol=NIFTY`);
    console.log(`  GET /api/ipo`);
    console.log(`  GET /api/portfolio`);
    console.log(`  GET /api/positions`);
    console.log(`  GET /api/margin`);
    console.log(`  GET /api/calendar`);
    console.log(`  GET /api/mf\n`);
});
