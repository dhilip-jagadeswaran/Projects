/**
 * FundLens Proxy Server
 * Express server that proxies mfapi.in + AMFI data, adds caching,
 * rate limiting, circuit breaking, and server-side metric computation.
 *
 * Run: node server/proxy.js  →  http://localhost:${PORT}
 */

import express from 'express';
import cors from 'cors';
import compression from 'compression';
import { readFileSync, writeFileSync, existsSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { isCopilotAvailable, stopCopilot } from './copilotClient.js';
import {
  dispatchAIChat,
  getProviderConfig,
  getProviderStatusList,
  testProviderConnection,
} from './aiProviders.js';
import {
  SYSTEM_PROMPT,
  buildAIModeInstruction,
  buildUserMessage,
} from './aiPrompts.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load local .env file if present (without overwriting explicit process.env vars)
const envFilePath = path.join(__dirname, '..', '.env');
if (existsSync(envFilePath)) {
  for (const line of readFileSync(envFilePath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    const rawVal = trimmed.slice(eq + 1).trim();
    const val = rawVal.replace(/^(['"])(.*)\1$/, '$2');
    if (key && !(key in process.env)) {
      process.env[key] = val;
    }
  }
}

// ─── Environment Configuration ───────────────────────────────────────────────
const parseIntSafe = (val, fallback) => {
  const n = parseInt(val, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};
const parseFloatSafe = (val, fallback) => {
  const n = parseFloat(val);
  return Number.isFinite(n) ? n : fallback;
};

const CONFIG = {
  HOST: process.env.HOST || '0.0.0.0',
  PORT: parseIntSafe(process.env.PORT, 3002),
  CORS_ORIGIN: process.env.CORS_ORIGIN || '*',
  CACHE_MAX_SIZE: parseIntSafe(process.env.CACHE_MAX_SIZE, 10000),
  CACHE_EVICT_TO: parseIntSafe(process.env.CACHE_EVICT_TO, 8000),
  SCHEME_TTL_MS: parseIntSafe(process.env.SCHEME_TTL_MS, 24 * 60 * 60 * 1000),
  MASTER_TTL_MS: parseIntSafe(process.env.MASTER_TTL_MS, 24 * 60 * 60 * 1000),
  RATE_PER_SECOND: parseIntSafe(process.env.RATE_PER_SECOND, 10),
  RATE_PER_MINUTE: parseIntSafe(process.env.RATE_PER_MINUTE, 200),
  RISK_FREE_RATE: parseFloatSafe(process.env.RISK_FREE_RATE, 6.5),
  FETCH_TIMEOUT_MS: parseIntSafe(process.env.FETCH_TIMEOUT_MS, 20000),
  SERVE_STATIC: process.env.SERVE_STATIC === 'true',
};

const app = express();
app.set('trust proxy', 1);

const allowedOrigins = CONFIG.CORS_ORIGIN === '*'
  ? true
  : CONFIG.CORS_ORIGIN.split(',').map(o => o.trim()).filter(Boolean);

// ─── CORS (restricted) ──────────────────────────────────────────────────────
app.use(cors({
  origin: allowedOrigins,
  methods: ['GET', 'POST'],
  allowedHeaders: ['Content-Type', 'x-ai-api-key'],
  maxAge: 86400,
}));
app.use(compression());
app.use(express.json({ limit: '512kb' }));
app.use((err, _req, res, next) => {
  if (err && (err.type === 'entity.parse.failed' || err.type === 'entity.too.large' || err instanceof SyntaxError)) {
    return res.status(err.status || 400).json({ success: false, error: 'Invalid or oversized JSON payload.' });
  }
  return next(err);
});

// ─── Request Logging Middleware ──────────────────────────────────────────────
app.use((req, _res, next) => {
  const start = Date.now();
  const originalEnd = _res.end;
  _res.end = function (...args) {
    const duration = Date.now() - start;
    const status = _res.statusCode;
    const level = status >= 500 ? '❌' : status >= 400 ? '⚠️' : '✅';
    console.log(`${level} ${req.method} ${req.originalUrl} → ${status} (${duration}ms)`);
    originalEnd.apply(_res, args);
  };
  next();
});

// ─── Client Rate Limiter Middleware ──────────────────────────────────────────
const _clientBuckets = new Map();

function clientRateLimiter(maxPerMinute = 60) {
  return (req, res, next) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    let bucket = _clientBuckets.get(ip);
    if (!bucket || now - bucket.windowStart > 60000) {
      bucket = { windowStart: now, count: 0 };
      _clientBuckets.set(ip, bucket);
    }
    bucket.count++;
    if (bucket.count > maxPerMinute) {
      return res.status(429).json({ success: false, error: 'Too many requests. Please slow down.' });
    }
    // Clean old buckets periodically
    if (_clientBuckets.size > 1000) {
      for (const [key, val] of _clientBuckets.entries()) {
        if (now - val.windowStart > 120000) _clientBuckets.delete(key);
      }
    }
    next();
  };
}

app.use('/api', clientRateLimiter(120));

// ─── Multi-layer Cache ───────────────────────────────────────────────────────
const _cache = new Map();
const _cacheStats = { hits: 0, misses: 0, staleHits: 0, sets: 0, evictions: 0 };

function cacheGet(key) {
  const entry = _cache.get(key);
  if (!entry) { _cacheStats.misses++; return null; }
  const now = Date.now();
  if (now > entry.expiry) {
    const staleGrace = Math.min(entry.ttl || 60000, 15 * 60 * 1000);
    if (now < entry.expiry + staleGrace) {
      _cacheStats.staleHits++;
      return entry.data;
    }
    _cache.delete(key); _cacheStats.misses++; return null;
  }
  _cacheStats.hits++;
  entry.accessCount = (entry.accessCount || 0) + 1;
  entry.lastAccess = now;
  // Move to end for LRU ordering (Map preserves insertion order)
  _cache.delete(key);
  _cache.set(key, entry);
  return entry.data;
}

function cacheGetStale(key) {
  const entry = _cache.get(key);
  if (!entry) return null;
  const maxStaleAge = Math.max((entry.ttl || 60000) * 2, 2 * 60 * 60 * 1000);
  if (Date.now() > entry.expiry + maxStaleAge) return null;
  _cacheStats.staleHits++;
  return entry.data;
}

function cacheSet(key, data, ttlMs = 60000) {
  _cacheStats.sets++;
  const now = Date.now();
  if (_cache.has(key)) _cache.delete(key);
  _cache.set(key, { data, expiry: now + ttlMs, ttl: ttlMs, createdAt: now, accessCount: 0, lastAccess: now });
  // LRU eviction: delete oldest entries (first in Map)
  if (_cache.size > CONFIG.CACHE_MAX_SIZE) {
    const iter = _cache.keys();
    while (_cache.size > CONFIG.CACHE_EVICT_TO) {
      const oldest = iter.next().value;
      if (oldest !== undefined) {
        _cache.delete(oldest);
        _cacheStats.evictions++;
      } else break;
    }
  }
}

// ─── Request Coalescing ──────────────────────────────────────────────────────
const _inflight = new Map();

function coalescedFetch(key, fetchFn) {
  if (_inflight.has(key)) return _inflight.get(key);
  const promise = fetchFn().finally(() => _inflight.delete(key));
  _inflight.set(key, promise);
  return promise;
}

// ─── Rate Limiter (outbound to mfapi) ────────────────────────────────────────
class RateLimiter {
  constructor(name, perSecond, perMinute) {
    this.name = name;
    this.perSecond = perSecond;
    this.perMinute = perMinute;
    this._secTokens = perSecond;
    this._minTokens = perMinute;
    this.rejected = 0;
    setInterval(() => {
      this._secTokens = Math.min(this._secTokens + perSecond, perSecond);
    }, 1000);
    setInterval(() => {
      this._minTokens = Math.min(this._minTokens + Math.ceil(perMinute / 6), perMinute);
    }, 10000);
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
}

const mfapiLimiter = new RateLimiter('mfapi', CONFIG.RATE_PER_SECOND, CONFIG.RATE_PER_MINUTE);

// ─── Circuit Breaker ─────────────────────────────────────────────────────────
class CircuitBreaker {
  constructor(name, { threshold = 5, cooldownMs = 30000 } = {}) {
    this.name = name;
    this.state = 'CLOSED';
    this.failures = 0;
    this.threshold = threshold;
    this.cooldownMs = cooldownMs;
    this.openedAt = null;
  }
  async execute(fn, fallback) {
    if (this.state === 'OPEN') {
      if (Date.now() - this.openedAt > this.cooldownMs) {
        this.state = 'HALF_OPEN';
      } else {
        return fallback();
      }
    }
    try {
      const result = await fn();
      this.failures = 0; this.state = 'CLOSED';
      return result;
    } catch (err) {
      this.failures++;
      if (this.failures >= this.threshold) {
        this.state = 'OPEN';
        this.openedAt = Date.now();
        console.log(`[CircuitBreaker:${this.name}] → OPEN (cooldown ${this.cooldownMs / 1000}s)`);
      }
      return fallback();
    }
  }
}

const mfapiBreaker = new CircuitBreaker('mfapi', { threshold: 5, cooldownMs: 30000 });

// ─── Cache Persistence ───────────────────────────────────────────────────────
const CACHE_SNAPSHOT_PATH = path.join(__dirname, '.cache-snapshot.json');

function saveCacheSnapshot() {
  try {
    const now = Date.now();
    const entries = [];
    for (const [key, entry] of _cache.entries()) {
      if (now < entry.expiry + (entry.ttl || 60000) * 4) {
        entries.push({ key, data: entry.data, expiry: entry.expiry, ttl: entry.ttl });
      }
    }
    writeFileSync(CACHE_SNAPSHOT_PATH, JSON.stringify({ savedAt: now, count: entries.length, entries }), 'utf-8');
    console.log(`Cache snapshot saved: ${entries.length} entries`);
  } catch (e) {
    console.error(`Cache snapshot save failed: ${e.message}`);
  }
}

function restoreCacheSnapshot() {
  try {
    if (!existsSync(CACHE_SNAPSHOT_PATH)) return;
    const raw = readFileSync(CACHE_SNAPSHOT_PATH, 'utf-8');
    const snapshot = JSON.parse(raw);
    const now = Date.now();
    let restored = 0;
    for (const entry of (snapshot.entries || [])) {
      if (now < entry.expiry + (entry.ttl || 60000) * 4) {
        _cache.set(entry.key, { data: entry.data, expiry: entry.expiry, ttl: entry.ttl, ver: 0, createdAt: now, accessCount: 0, lastAccess: now });
        restored++;
      }
    }
    console.log(`Cache snapshot restored: ${restored} entries`);
  } catch (e) {
    console.warn(`Cache snapshot restore failed: ${e.message}`);
  }
}

// ─── Graceful shutdown (drain in-flight) ─────────────────────────────────────
let _server = null;
let _shuttingDown = false;

async function gracefulShutdown(signal) {
  if (_shuttingDown) return;
  _shuttingDown = true;
  console.log(`\n${signal} — shutting down gracefully…`);

  if (AI_PROVIDER === 'copilot') {
    try {
      await stopCopilot();
    } catch (e) {
      console.warn(`Copilot stop error: ${e.message}`);
    }
  }

  saveCacheSnapshot();
  if (_server) {
    _server.close(() => {
      console.log('Server closed. Bye.');
      process.exit(0);
    });
    setTimeout(() => {
      console.log('Force exit after timeout.');
      process.exit(0);
    }, 5000).unref();
  } else {
    process.exit(0);
  }
}
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

// ─── Groww API Helpers (expense ratio + AUM) ─────────────────────────────────
const GROWW_SEARCH_BASE = 'https://groww.in/v1/api/search/v1/entity';
const GROWW_DETAIL_BASE = 'https://groww.in/v1/api/data/mf/web/v1/scheme/search';

/**
 * Fetch expense ratio + AUM from Groww's public API.
 * Two-step: 1) search by scheme name → get search_id, 2) fetch detail → get expense_ratio + aum
 * Returns { expenseRatio, aum, fundManager, exitLoad, holdings, riskRating } or null on failure.
 */
async function fetchGrowwSchemeInfo(schemeName) {
  if (!schemeName || typeof schemeName !== 'string') return null;

  const ck = `groww_info_${schemeName.toLowerCase().replace(/[^a-z0-9]/g, '_').slice(0, 80)}`;
  const cached = cacheGet(ck);
  if (cached) return cached._miss ? null : cached;

  try {
    const searchTerms = schemeName
      .replace(/\s*-\s*(Direct|Regular)\s*(Plan)?\s*-?\s*(Growth|IDCW|Dividend).*$/i, '')
      .trim()
      .slice(0, 80);

    const searchUrl = `${GROWW_SEARCH_BASE}?entity_type=scheme&q=${encodeURIComponent(searchTerms)}&size=5`;
    const searchRes = await fetch(searchUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0', 'Accept': 'application/json' },
      signal: AbortSignal.timeout(8000),
    });
    if (!searchRes.ok) throw new Error(`Groww search HTTP ${searchRes.status}`);
    const searchResult = await searchRes.json();
    const candidates = searchResult?.content || [];
    if (candidates.length === 0) {
      cacheSet(ck, { _miss: true }, 15 * 60 * 1000);
      return null;
    }

    const isDirect = /\bdirect\b/i.test(schemeName);
    const isRegular = /\bregular\b/i.test(schemeName);
    const isGrowth = /\bgrowth\b/i.test(schemeName);
    let match = candidates[0];
    if (isDirect) {
      match = candidates.find(c => (isGrowth ? /direct.*growth/i : /direct/i).test(c.search_id)) || candidates[0];
    } else if (isRegular) {
      match = candidates.find(c => (isGrowth ? /regular.*growth/i : /regular/i).test(c.search_id))
        || candidates.find(c => !/direct/i.test(c.search_id))
        || candidates[0];
    }

    const searchId = match.search_id;
    if (!searchId) {
      cacheSet(ck, { _miss: true }, 15 * 60 * 1000);
      return null;
    }

    // Step 2: Fetch scheme detail from Groww
    const detailUrl = `${GROWW_DETAIL_BASE}/${encodeURIComponent(searchId)}`;
    const detailRes = await fetch(detailUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0', 'Accept': 'application/json' },
      signal: AbortSignal.timeout(8000),
    });
    if (!detailRes.ok) throw new Error(`Groww detail HTTP ${detailRes.status}`);
    const detail = await detailRes.json();
    if (!detail || detail.error) {
      cacheSet(ck, { _miss: true }, 15 * 60 * 1000);
      return null;
    }

    const parseGrowwNum = (v) => {
      if (v === null || v === undefined || v === '') return null;
      const n = parseFloat(String(v).replace(/,/g, ''));
      return Number.isFinite(n) ? n : null;
    };

    const info = {
      expenseRatio: parseGrowwNum(detail.expense_ratio),
      aum: parseGrowwNum(detail.aum), // in Crores
      fundManager: detail.fund_manager || null,
      exitLoad: detail.exit_load || null,
      riskRating: detail.return_stats?.[0]?.risk || null,
      benchmark: detail.benchmark_name || detail.benchmark || null,
      minInvestment: detail.min_investment_amount ?? null,
      minSIP: detail.min_sip_investment ?? null,
      launchDate: detail.launch_date || null,
      category: detail.category || null,
      subCategory: detail.sub_category || null,
      growwRating: detail.groww_rating ?? null,
      growwSearchId: searchId,
    };

    // Extract top holdings if available
    const holdings = detail.holdings || detail.top_holdings || detail.scheme_holdings || [];
    if (Array.isArray(holdings) && holdings.length > 0) {
      info.holdings = holdings.slice(0, 20).map(h => ({
        name: h.company_name || h.name || h.holding_name || '',
        pct: h.corpus_per || h.percentage || h.weight || h.holding_percentage || 0,
        sector: h.sector_name || h.sector || '',
      })).filter(h => h.name);

      // Compute top-5 and top-10 concentration
      const sortedPcts = info.holdings.map(h => parseFloat(h.pct) || 0).sort((a, b) => b - a);
      if (sortedPcts.length >= 5) {
        info.top5HoldingsPct = parseFloat(sortedPcts.slice(0, 5).reduce((a, b) => a + b, 0).toFixed(2));
      }
      if (sortedPcts.length >= 10) {
        info.top10HoldingsPct = parseFloat(sortedPcts.slice(0, 10).reduce((a, b) => a + b, 0).toFixed(2));
      }
    }

    // Cache for 24 hours (TER/AUM don't change frequently)
    cacheSet(ck, info, 24 * 60 * 60 * 1000);
    console.log(`[Groww] Fetched info for "${searchTerms}": TER=${info.expenseRatio}%, AUM=₹${info.aum}Cr`);
    return info;
  } catch (err) {
    cacheSet(ck, { _miss: true }, 15 * 60 * 1000);
    console.warn(`[Groww] Failed for "${schemeName}": ${err.message?.substring(0, 80)}`);
    return null;
  }
}

// ─── mfapi.in Helpers (secure, using execFileSync) ──────────────────────────
const MFAPI_BASE = 'https://api.mfapi.in';

/**
 * Validate scheme code — must be a positive integer
 */
function isValidSchemeCode(code) {
  return /^\d{1,10}$/.test(String(code));
}

async function mfapiFetch(urlPath, timeoutMs = CONFIG.FETCH_TIMEOUT_MS) {
  if (!mfapiLimiter.canProceed()) throw new Error('Rate limited');
  const url = `${MFAPI_BASE}${urlPath}`;
  try {
    const response = await fetch(url, {
      headers: { 'Accept': 'application/json', 'User-Agent': 'FundLens/1.0' },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const parsed = await response.json();
    if (urlPath.startsWith('/mf/') && (!parsed || !Array.isArray(parsed.data))) {
      throw new Error('Invalid mfapi scheme payload');
    }
    return parsed;
  } catch (err) {
    throw new Error(`mfapi fetch failed: ${err.message?.substring(0, 100)}`);
  }
}

// ─── Scheme Master via AMFI NAV File ─────────────────────────────────────────
let _schemeMaster = null;
let _schemeMasterExpiry = 0;
let _amfiSchemeMap = null;
let _schemeSearchIndex = null;

function normalizeSearchText(text) {
  return String(text || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function buildSchemeSearchIndex(masterList = []) {
  return masterList.map(({ schemeCode, schemeName }) => {
    const lowerName = String(schemeName || '').toLowerCase();
    return {
      schemeCode,
      schemeName,
      normalizedName: normalizeSearchText(schemeName),
      isDirect: lowerName.includes('direct'),
      isGrowth: lowerName.includes('growth'),
      isIncomeOption: lowerName.includes('idcw') || lowerName.includes('dividend'),
      lengthPenalty: Math.floor(lowerName.length / 20),
    };
  });
}

async function fetchAMFIText() {
  const response = await fetch('https://www.amfiindia.com/spages/NAVAll.txt', {
    headers: { 'User-Agent': 'FundLens/1.0' },
    signal: AbortSignal.timeout(45000),
  });
  if (!response.ok) throw new Error(`AMFI HTTP ${response.status}`);
  return await response.text();
}

function parseAMFIText(text) {
  const lines = text.split('\n');
  const schemes = {};
  const masterList = [];
  let currentCategory = '';
  let currentAMC = '';

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    if (!trimmed.includes(';')) {
      if (trimmed.startsWith('Open Ended') || trimmed.startsWith('Close Ended') || trimmed.startsWith('Interval')) {
        currentCategory = trimmed;
      } else if (trimmed !== 'Scheme Code' && !trimmed.startsWith('Scheme Code')) {
        currentAMC = trimmed;
      }
      continue;
    }

    const parts = trimmed.split(';');
    if (parts.length >= 6) {
      const schemeCode = parts[0]?.trim();
      const baseName = parts[3]?.trim() || '';
      // AMFI NAVAll.txt supports both 6-column (legacy) and 8-column (Scheme Name;Plan;Option;NAV;Date) rows
      const isEightCol = parts.length >= 8;
      const plan = isEightCol ? parts[4]?.trim() : '';
      const option = isEightCol ? parts[5]?.trim() : '';
      const suffixParts = [plan, option].filter(v => v && v !== '-');
      const schemeName = suffixParts.length > 0 && !baseName.toLowerCase().includes(suffixParts[0].toLowerCase())
        ? `${baseName} - ${suffixParts.join(' - ')}`
        : baseName;
      const nav = isEightCol ? parts[6]?.trim() : parts[4]?.trim();
      const date = (isEightCol ? parts[7]?.trim() : parts[5]?.trim()) || '';

      if (schemeCode && !isNaN(parseInt(schemeCode)) && schemeName) {
        schemes[schemeCode] = {
          schemeCode,
          schemeName,
          nav: parseFloat(nav) || 0,
          date,
          category: currentCategory,
          amc: currentAMC,
        };
        masterList.push({ schemeCode: parseInt(schemeCode), schemeName });
      }
    }
  }

  return { schemes, masterList };
}

async function getSchemeMaster() {
  if (_schemeMaster && _amfiSchemeMap && Date.now() < _schemeMasterExpiry) return _schemeMaster;

  const ck = 'scheme_master';
  const cachedMaster = cacheGet(ck);
  const cachedNavAll = cacheGet('amfi_nav_all');
  if (cachedMaster && cachedNavAll) {
    _schemeMaster = cachedMaster;
    _amfiSchemeMap = cachedNavAll;
    _schemeSearchIndex = buildSchemeSearchIndex(cachedMaster);
    _schemeMasterExpiry = Date.now() + CONFIG.MASTER_TTL_MS;
    return cachedMaster;
  }

  return coalescedFetch(ck, async () => {
    console.log('[AMFI] Fetching scheme master from NAVAll.txt…');
    let text;
    try {
      text = await fetchAMFIText();
    } catch {
      console.log('[AMFI] First attempt failed, retrying…');
      try { text = await fetchAMFIText(); } catch (e2) {
        throw new Error(`AMFI fetch failed after retry: ${e2.message?.substring(0, 80)}`);
      }
    }

    if (!text || text.length < 1000) throw new Error('AMFI response too short: ' + (text?.length || 0));

    const { schemes, masterList } = parseAMFIText(text);
    _amfiSchemeMap = schemes;
    _schemeMaster = masterList;
    _schemeSearchIndex = buildSchemeSearchIndex(masterList);
    _schemeMasterExpiry = Date.now() + CONFIG.MASTER_TTL_MS;
    cacheSet(ck, masterList, CONFIG.MASTER_TTL_MS);
    cacheSet('amfi_nav_all', schemes, CONFIG.MASTER_TTL_MS);
    console.log(`[AMFI] Scheme master loaded: ${masterList.length} schemes from ${Object.keys(schemes).length} entries`);
    return masterList;
  });
}

async function parseAMFINAV() {
  const ck = 'amfi_nav_all';
  const cached = cacheGet(ck);
  if (cached) { _amfiSchemeMap = cached; return cached; }
  await getSchemeMaster();
  return _amfiSchemeMap || {};
}

// ─── Metric Computation (Server-side) ────────────────────────────────────────

function parseDate(dateStr) {
  if (!dateStr) return new Date();
  const parts = dateStr.split('-');
  if (parts.length === 3 && parts[0].length <= 2) {
    return new Date(`${parts[2]}-${parts[1]}-${parts[0]}`);
  }
  return new Date(dateStr);
}

function computeMetrics(navData) {
  if (!navData || navData.length < 2) return {};

  // Sort ONCE chronologically, derive reverse from it
  const chronological = [...navData].sort((a, b) => parseDate(a.date) - parseDate(b.date));
  const sorted = [...chronological].reverse(); // newest first

  const latestNAV = parseFloat(sorted[0].nav);
  const latestDate = parseDate(sorted[0].date);

  const metrics = { latestNAV, latestDate: sorted[0].date };

  // Trailing returns
  const periods = [
    { key: '1M', days: 30 },
    { key: '3M', days: 91 },
    { key: '6M', days: 182 },
    { key: '1Y', days: 365 },
    { key: '2Y', days: 730 },
    { key: '3Y', days: 1095 },
    { key: '5Y', days: 1825 },
  ];

  for (const { key, days } of periods) {
    const targetDate = new Date(latestDate);
    targetDate.setDate(targetDate.getDate() - days);
    const pastEntry = sorted.find(d => {
      const diff = Math.abs(parseDate(d.date) - targetDate);
      return diff < 10 * 24 * 60 * 60 * 1000;
    });
    if (pastEntry) {
      const pastNAV = parseFloat(pastEntry.nav);
      if (pastNAV > 0) {
        if (days > 365) {
          const years = days / 365;
          metrics[key] = parseFloat(((Math.pow(latestNAV / pastNAV, 1 / years) - 1) * 100).toFixed(2));
        } else {
          metrics[key] = parseFloat((((latestNAV - pastNAV) / pastNAV) * 100).toFixed(2));
        }
      }
    }
  }

  // Max drawdown (on full history — already sorted chronologically)
  let peak = 0;
  let maxDrawdown = 0;
  for (const point of chronological) {
    const nav = parseFloat(point.nav);
    if (nav > peak) peak = nav;
    const dd = peak > 0 ? ((peak - nav) / peak) * 100 : 0;
    if (dd > maxDrawdown) maxDrawdown = dd;
  }
  metrics.maxDrawdown = parseFloat(maxDrawdown.toFixed(2));

  // Volatility (1Y annualized std dev)
  const oneYearData = sorted.slice(0, Math.min(252, sorted.length));
  if (oneYearData.length > 30) {
    const returns = [];
    for (let i = 0; i < oneYearData.length - 1; i++) {
      const curr = parseFloat(oneYearData[i].nav);
      const prev = parseFloat(oneYearData[i + 1].nav);
      if (prev > 0) returns.push((curr - prev) / prev);
    }
    if (returns.length > 0) {
      const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
      const variance = returns.reduce((s, r) => s + Math.pow(r - mean, 2), 0) / returns.length;
      metrics.volatility = parseFloat((Math.sqrt(variance) * Math.sqrt(252) * 100).toFixed(2));
    }
  }

  // Sharpe ratio
  if (metrics['1Y'] !== undefined && metrics.volatility) {
    metrics.sharpe = parseFloat(((metrics['1Y'] - CONFIG.RISK_FREE_RATE) / metrics.volatility).toFixed(3));
  }

  // Sortino ratio
  if (metrics['1Y'] !== undefined && oneYearData.length > 30) {
    const returns = [];
    for (let i = 0; i < oneYearData.length - 1; i++) {
      const curr = parseFloat(oneYearData[i].nav);
      const prev = parseFloat(oneYearData[i + 1].nav);
      if (prev > 0) returns.push((curr - prev) / prev);
    }
    const negReturns = returns.filter(r => r < 0);
    if (negReturns.length > 0) {
      const downsideVariance = negReturns.reduce((s, r) => s + r * r, 0) / returns.length;
      const downsideDev = Math.sqrt(downsideVariance) * Math.sqrt(252) * 100;
      if (downsideDev > 0) {
        metrics.sortino = parseFloat(((metrics['1Y'] - CONFIG.RISK_FREE_RATE) / downsideDev).toFixed(3));
      }
    }
  }

  // Calmar Ratio
  if (metrics['3Y'] !== undefined && metrics.maxDrawdown > 0) {
    metrics.calmar = parseFloat((metrics['3Y'] / metrics.maxDrawdown).toFixed(3));
  }

  // Fund Age
  if (chronological.length > 1) {
    const firstDate = parseDate(chronological[0].date);
    const lastDate = parseDate(chronological[chronological.length - 1].date);
    metrics.fundAgeYears = parseFloat(((lastDate - firstDate) / (365.25 * 24 * 60 * 60 * 1000)).toFixed(1));
    metrics.inceptionDate = chronological[0].date;
  }

  // Since Inception CAGR
  if (chronological.length > 1 && metrics.fundAgeYears > 0) {
    const firstNAV = parseFloat(chronological[0].nav);
    if (firstNAV > 0) {
      metrics.sinceInception = parseFloat(((Math.pow(latestNAV / firstNAV, 1 / metrics.fundAgeYears) - 1) * 100).toFixed(2));
    }
  }

  // Monthly returns analysis
  if (chronological.length > 60) {
    const monthlyReturns = [];
    let prevMonthNav = null;
    let prevMonth = -1;
    for (const point of chronological) {
      const d = parseDate(point.date);
      const m = d.getMonth();
      if (m !== prevMonth) {
        if (prevMonthNav !== null) {
          const nav = parseFloat(point.nav);
          monthlyReturns.push((nav - prevMonthNav) / prevMonthNav * 100);
        }
        prevMonthNav = parseFloat(point.nav);
        prevMonth = m;
      }
    }
    if (monthlyReturns.length > 0) {
      const positiveMonths = monthlyReturns.filter(r => r > 0).length;
      metrics.positiveMonthsPct = parseFloat((positiveMonths / monthlyReturns.length * 100).toFixed(1));
      metrics.avgMonthlyReturn = parseFloat((monthlyReturns.reduce((a, b) => a + b, 0) / monthlyReturns.length).toFixed(2));
      metrics.bestMonth = parseFloat(Math.max(...monthlyReturns).toFixed(2));
      metrics.worstMonth = parseFloat(Math.min(...monthlyReturns).toFixed(2));
      metrics.totalMonths = monthlyReturns.length;
    }
  }

  // Daily return stats
  if (oneYearData.length > 30) {
    const dailyReturns = [];
    for (let i = 0; i < oneYearData.length - 1; i++) {
      const curr = parseFloat(oneYearData[i].nav);
      const prev = parseFloat(oneYearData[i + 1].nav);
      if (prev > 0) dailyReturns.push((curr - prev) / prev * 100);
    }
    if (dailyReturns.length > 0) {
      metrics.bestDay = parseFloat(Math.max(...dailyReturns).toFixed(2));
      metrics.worstDay = parseFloat(Math.min(...dailyReturns).toFixed(2));
      metrics.avgDailyReturn = parseFloat((dailyReturns.reduce((a, b) => a + b, 0) / dailyReturns.length).toFixed(4));
    }
  }

  // 3Y Standard Deviation
  const threeYearData = sorted.slice(0, Math.min(756, sorted.length));
  if (threeYearData.length > 200) {
    const returns3y = [];
    for (let i = 0; i < threeYearData.length - 1; i++) {
      const curr = parseFloat(threeYearData[i].nav);
      const prev = parseFloat(threeYearData[i + 1].nav);
      if (prev > 0) returns3y.push((curr - prev) / prev);
    }
    if (returns3y.length > 0) {
      const mean = returns3y.reduce((a, b) => a + b, 0) / returns3y.length;
      const variance = returns3y.reduce((s, r) => s + Math.pow(r - mean, 2), 0) / returns3y.length;
      metrics.volatility3Y = parseFloat((Math.sqrt(variance) * Math.sqrt(252) * 100).toFixed(2));
    }
  }

  // Current drawdown from ATH
  if (peak > 0) {
    metrics.currentDrawdown = parseFloat(((peak - latestNAV) / peak * 100).toFixed(2));
    metrics.ath = parseFloat(peak.toFixed(4));
  }

  metrics.dataPoints = navData.length;

  return metrics;
}

// ─── Benchmark Comparison (Alpha, Beta, R², Treynor) ─────────────────────────
const DEFAULT_BENCHMARK_CODE = 120716; // UTI Nifty 50 Index Fund - Direct Growth

function getBenchmarkCode(meta) {
  const text = `${meta.scheme_category || ''} ${meta.scheme_type || ''}`.toLowerCase();
  // Debt funds — equity benchmark not applicable
  if (/\b(debt scheme|liquid fund|gilt fund|overnight fund|money market|floater|corporate bond|credit risk|banking and psu)\b/.test(text)) {
    return null;
  }
  return DEFAULT_BENCHMARK_CODE;
}

async function fetchBenchmarkNAV(benchmarkCode) {
  const ck = `benchmark_${benchmarkCode}`;
  const cached = cacheGet(ck);
  if (cached) return cached;
  console.log(`[Benchmark] Fetching benchmark ${benchmarkCode}…`);
  const data = await mfapiFetch(`/mf/${benchmarkCode}`);
  cacheSet(ck, data, CONFIG.SCHEME_TTL_MS);
  return data;
}

function computeBenchmarkMetrics(fundNavData, benchmarkNavData, riskFreeRate) {
  const fundMap = new Map();
  for (const d of fundNavData) {
    const nav = parseFloat(d.nav);
    if (nav > 0) fundMap.set(d.date, nav);
  }
  const benchMap = new Map();
  for (const d of benchmarkNavData) {
    const nav = parseFloat(d.nav);
    if (nav > 0) benchMap.set(d.date, nav);
  }

  // Find common dates sorted chronologically
  const commonDates = [...fundMap.keys()]
    .filter(d => benchMap.has(d))
    .sort((a, b) => parseDate(a) - parseDate(b));

  // Use last 1 year of data (max 252 trading days)
  const dates = commonDates.slice(-Math.min(commonDates.length, 252));
  if (dates.length < 60) return {};

  // Compute aligned daily returns
  const fundReturns = [];
  const benchReturns = [];
  for (let i = 1; i < dates.length; i++) {
    const fPrev = fundMap.get(dates[i - 1]);
    const fCurr = fundMap.get(dates[i]);
    const bPrev = benchMap.get(dates[i - 1]);
    const bCurr = benchMap.get(dates[i]);
    if (fPrev > 0 && bPrev > 0) {
      fundReturns.push((fCurr - fPrev) / fPrev);
      benchReturns.push((bCurr - bPrev) / bPrev);
    }
  }

  const n = fundReturns.length;
  if (n < 30) return {};

  const meanF = fundReturns.reduce((a, b) => a + b, 0) / n;
  const meanB = benchReturns.reduce((a, b) => a + b, 0) / n;

  let covFB = 0, varB = 0, varF = 0;
  for (let i = 0; i < n; i++) {
    const df = fundReturns[i] - meanF;
    const db = benchReturns[i] - meanB;
    covFB += df * db;
    varB += db * db;
    varF += df * df;
  }
  covFB /= n;
  varB /= n;
  varF /= n;

  if (varB === 0 || varF === 0) return {};

  // Beta = Cov(Fund, Bench) / Var(Bench)
  const beta = covFB / varB;

  // R-Squared = Correlation²
  const correlation = covFB / (Math.sqrt(varF) * Math.sqrt(varB));
  const rSquared = correlation * correlation * 100;

  // Annualized returns from daily means
  const fundAnnualReturn = meanF * 252 * 100;
  const benchAnnualReturn = meanB * 252 * 100;

  // Jensen's Alpha = Fund Return − [RiskFree + Beta × (Bench Return − RiskFree)]
  const alpha = fundAnnualReturn - (riskFreeRate + beta * (benchAnnualReturn - riskFreeRate));

  // Treynor Ratio = (Fund Return − RiskFree) / Beta
  const treynor = Math.abs(beta) > 0.01 ? (fundAnnualReturn - riskFreeRate) / beta : null;

  // Information Ratio = (Fund − Bench) / Tracking Error
  const trackingDiffs = fundReturns.map((fr, i) => fr - benchReturns[i]);
  const meanDiff = trackingDiffs.reduce((a, b) => a + b, 0) / n;
  const trackingVariance = trackingDiffs.reduce((s, d) => s + Math.pow(d - meanDiff, 2), 0) / n;
  const trackingError = Math.sqrt(trackingVariance) * Math.sqrt(252) * 100;
  const informationRatio = trackingError > 0.01 ? (fundAnnualReturn - benchAnnualReturn) / trackingError : null;

  return {
    alpha: parseFloat(alpha.toFixed(2)),
    beta: parseFloat(beta.toFixed(3)),
    rSquared: parseFloat(rSquared.toFixed(1)),
    treynor: treynor !== null ? parseFloat(treynor.toFixed(3)) : null,
    informationRatio: informationRatio !== null ? parseFloat(informationRatio.toFixed(3)) : null,
    benchmarkReturn1Y: parseFloat(benchAnnualReturn.toFixed(2)),
    benchmarkCode: DEFAULT_BENCHMARK_CODE,
    benchmarkName: 'Nifty 50 (UTI Index Fund)',
  };
}

// ─── HTTP Cache Headers Helper ───────────────────────────────────────────────
function setCacheHeaders(res, maxAgeSec = 300) {
  res.set('Cache-Control', `public, max-age=${maxAgeSec}, stale-while-revalidate=${maxAgeSec * 2}`);
}

// ─── Input Validation Helper ─────────────────────────────────────────────────
function sanitizeQuery(str, maxLen = 100) {
  if (!str || typeof str !== 'string') return '';
  return str.trim().slice(0, maxLen);
}

// ─── REST Endpoints ──────────────────────────────────────────────────────────

// Health (with external dependency check)
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ready',
    aiProvider: AI_PROVIDER,
    cache: _cache.size,
    uptime: Math.floor(process.uptime()),
    schemeMasterLoaded: !!_schemeMaster,
    schemeMasterCount: _schemeMaster?.length || 0,
    circuitBreaker: mfapiBreaker.state,
  });
});

// Cache stats
app.get('/api/cache-stats', (_req, res) => {
  const total = _cacheStats.hits + _cacheStats.staleHits + _cacheStats.misses;
  const hitRate = total > 0
    ? ((_cacheStats.hits + _cacheStats.staleHits) / total * 100).toFixed(1)
    : '0.0';
  res.json({ cache: { size: _cache.size, hitRate: `${hitRate}%`, ..._cacheStats }, inflight: _inflight.size });
});

// All schemes (master list)
app.get('/api/schemes', async (_req, res) => {
  try {
    const data = await mfapiBreaker.execute(
      () => getSchemeMaster(),
      () => { const s = cacheGetStale('scheme_master'); if (s) return s; throw new Error('Scheme master unavailable'); }
    );
    setCacheHeaders(res, 3600);
    res.json({ success: true, data, count: data.length });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

// Funds by category
app.get('/api/category-funds', async (req, res) => {
  try {
    const q = sanitizeQuery(req.query.category).toLowerCase();
    if (!q) return res.json({ success: true, data: [], count: 0 });

    const amfi = await parseAMFINAV();
    // Normalize query: collapse spaces, strip special chars for comparison
    const normalizedQ = q.replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ').trim();

    const results = [];
    for (const [code, scheme] of Object.entries(amfi)) {
      const cat = (scheme.category || '').toLowerCase();

      // Normalize the category string the same way
      const normalizedCat = cat.replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ').trim();

      // Extract only the sub-category portion after the last " - " separator
      // e.g. "Open Ended Schemes/Equity Scheme - Large Cap Fund" → "large cap fund"
      const dashIdx = cat.lastIndexOf(' - ');
      const subCat = dashIdx !== -1 ? cat.slice(dashIdx + 3).trim() : cat;
      const normalizedSubCat = subCat.replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ').trim();

      // Exact match: the normalized query must equal (or be fully contained in) the normalized sub-category
      // This prevents "large cap" from matching "large mid cap fund"
      const matches = normalizedSubCat === normalizedQ ||
                      normalizedSubCat.startsWith(normalizedQ) ||
                      normalizedCat === normalizedQ;
      if (!matches) continue;

      results.push({
        schemeCode: parseInt(code),
        schemeName: scheme.schemeName,
        nav: scheme.nav,
        date: scheme.date,
        amc: scheme.amc || '',
        category: scheme.category || '',
      });
    }

    results.sort((a, b) => {
      const aName = a.schemeName.toLowerCase();
      const bName = b.schemeName.toLowerCase();
      const aDirectGrowth = aName.includes('direct') && aName.includes('growth') ? 1 : 0;
      const bDirectGrowth = bName.includes('direct') && bName.includes('growth') ? 1 : 0;
      if (aDirectGrowth !== bDirectGrowth) return bDirectGrowth - aDirectGrowth;
      return aName.localeCompare(bName);
    });

    setCacheHeaders(res, 1800);
    res.json({ success: true, data: results, count: results.length });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

// Search schemes
app.get('/api/search', async (req, res) => {
  try {
    const q = sanitizeQuery(req.query.q).toLowerCase();
    if (!q || q.length < 2) return res.json({ success: true, data: [] });

    await getSchemeMaster();
    // Strip hyphens, dots, etc. so 'mid-cap' or 'S.B.I' don't break matching
    const ultraCleanTerms = q.replace(/[^a-z0-9\s]/g, '').split(/\s+/).filter(Boolean);
    if (ultraCleanTerms.length === 0) return res.json({ success: true, data: [] });
    const searchIndex = _schemeSearchIndex || [];

    const matched = [];
    for (const s of searchIndex) {
      const name = (s.schemeName || '').toLowerCase();
      
      if (!ultraCleanTerms.every(t => s.normalizedName.includes(t))) continue;

      let score = 0;
      if (s.isDirect) score += 20;
      if (s.isGrowth) score += 15;
      if (s.isIncomeOption) score -= 10;
      if (name.startsWith(q)) score += 10;
      score -= s.lengthPenalty;

      matched.push({ ...s, _score: score });
    }

    matched.sort((a, b) => b._score - a._score);

    const results = matched
      .slice(0, 50)
      .map(s => ({ schemeCode: s.schemeCode, schemeName: s.schemeName }));

    setCacheHeaders(res, 60);
    res.json({ success: true, data: results });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

async function getEnrichedScheme(code) {
  const ck = `scheme_${code}`;
  const cached = cacheGet(ck);
  if (cached) {
    let dirty = false;
    if (!cached.metrics && Array.isArray(cached.data)) {
      cached.metrics = computeMetrics(cached.data);
      dirty = true;
    }

    const needsBenchmark = cached.metrics && cached.metrics.alpha == null && getBenchmarkCode(cached.meta || {}) !== null;
    if (needsBenchmark) {
      try {
        const benchmarkCode = getBenchmarkCode(cached.meta || {});
        const benchData = String(benchmarkCode) === String(code)
          ? cached
          : await fetchBenchmarkNAV(benchmarkCode);
        if (benchData?.data) {
          const bm = computeBenchmarkMetrics(cached.data, benchData.data, CONFIG.RISK_FREE_RATE);
          Object.assign(cached.metrics, bm);
          dirty = true;
        }
      } catch (e) {
        console.warn(`[Benchmark] Backfill failed for ${code}: ${e.message?.substring(0, 80)}`);
      }
    }

    const needsGroww = cached.metrics && cached.metrics.expenseRatio === undefined && !cached.growwInfo;
    if (needsGroww && cached.meta?.scheme_name) {
      try {
        const growwInfo = await fetchGrowwSchemeInfo(cached.meta.scheme_name);
        if (growwInfo) {
          cached.growwInfo = growwInfo;
          if (growwInfo.expenseRatio !== null) cached.metrics.expenseRatio = growwInfo.expenseRatio;
          if (growwInfo.aum !== null) cached.metrics.aum = growwInfo.aum;
          dirty = true;
        }
      } catch (e) {
        console.warn(`[Groww] Backfill failed for ${code}: ${e.message?.substring(0, 80)}`);
      }
    }

    if (dirty) cacheSet(ck, cached, CONFIG.SCHEME_TTL_MS);
    return cached;
  }

  return coalescedFetch(ck, async () => {
    return mfapiBreaker.execute(
      async () => {
        console.log(`[mfapi] Fetching scheme ${code}…`);
        const result = await mfapiFetch(`/mf/${code}`);
        result.metrics = computeMetrics(result.data);

        const benchmarkCode = getBenchmarkCode(result.meta || {});
        const [benchRes, growwRes] = await Promise.allSettled([
          benchmarkCode
            ? (String(benchmarkCode) === String(code) ? Promise.resolve(result) : fetchBenchmarkNAV(benchmarkCode))
            : Promise.resolve(null),
          fetchGrowwSchemeInfo(result.meta?.scheme_name || ''),
        ]);

        if (benchRes.status === 'fulfilled' && benchRes.value?.data) {
          const bm = computeBenchmarkMetrics(result.data, benchRes.value.data, CONFIG.RISK_FREE_RATE);
          Object.assign(result.metrics, bm);
        } else if (benchRes.status === 'rejected') {
          console.warn(`[Benchmark] Failed for ${code}: ${benchRes.reason?.message?.substring(0, 80)}`);
        }

        if (growwRes.status === 'fulfilled' && growwRes.value) {
          const growwInfo = growwRes.value;
          result.growwInfo = growwInfo;
          if (growwInfo.expenseRatio !== null) result.metrics.expenseRatio = growwInfo.expenseRatio;
          if (growwInfo.aum !== null) result.metrics.aum = growwInfo.aum;
        } else if (growwRes.status === 'rejected') {
          console.warn(`[Groww] Enrichment failed for ${code}: ${growwRes.reason?.message?.substring(0, 80)}`);
        }

        cacheSet(ck, result, CONFIG.SCHEME_TTL_MS);
        return result;
      },
      () => { const s = cacheGetStale(ck); if (s) return s; throw new Error(`Scheme ${code} unavailable`); }
    );
  });
}

// Scheme detail (NAV history + metrics)
app.get('/api/scheme/:code', async (req, res) => {
  try {
    const code = req.params.code;
    if (!isValidSchemeCode(code)) {
      return res.status(400).json({ success: false, error: 'Invalid scheme code. Must be a positive integer.' });
    }
    const data = await getEnrichedScheme(code);
    setCacheHeaders(res, 1800);
    res.json({ success: true, data });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

// Batch compare
app.get('/api/compare', async (req, res) => {
  try {
    const codes = [...new Set(sanitizeQuery(req.query.codes, 300).split(',').map(c => c.trim()).filter(Boolean))];
    if (codes.length === 0) return res.status(400).json({ success: false, error: 'codes required' });
    if (codes.length > 25) return res.status(400).json({ success: false, error: 'Max 25 schemes' });

    for (const code of codes) {
      if (!isValidSchemeCode(code)) {
        return res.status(400).json({ success: false, error: `Invalid scheme code: ${code}` });
      }
    }

    const results = [];
    const errors = [];
    const BATCH_SIZE = 5;
    for (let i = 0; i < codes.length; i += BATCH_SIZE) {
      const batchCodes = codes.slice(i, i + BATCH_SIZE);
      const allCached = batchCodes.every(c => Boolean(cacheGet(`scheme_${c}`)));
      const batchResults = await Promise.allSettled(batchCodes.map(code => getEnrichedScheme(code)));
      batchResults.forEach((r, idx) => {
        if (r.status === 'fulfilled') results.push(r.value);
        else errors.push({ code: batchCodes[idx], error: r.reason?.message || 'Failed to load scheme' });
      });
      if (!allCached && i + BATCH_SIZE < codes.length) {
        await new Promise(r => setTimeout(r, 50));
      }
    }

    setCacheHeaders(res, 900);
    res.json({ success: true, data: results, ...(errors.length > 0 ? { errors } : {}) });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

// Scheme info (expense ratio + AUM from Groww)
app.get('/api/scheme-info/:code', async (req, res) => {
  try {
    const code = req.params.code;
    if (!isValidSchemeCode(code)) {
      return res.status(400).json({ success: false, error: 'Invalid scheme code.' });
    }

    // Get scheme name from cache or AMFI master
    let schemeName = '';
    const schemeData = cacheGet(`scheme_${code}`);
    if (schemeData?.meta?.scheme_name) {
      schemeName = schemeData.meta.scheme_name;
    } else {
      const amfi = await parseAMFINAV();
      schemeName = amfi[code]?.schemeName || '';
    }

    if (!schemeName) {
      return res.status(404).json({ success: false, error: 'Scheme not found' });
    }

    const info = await fetchGrowwSchemeInfo(schemeName);
    if (!info) {
      return res.status(404).json({ success: false, error: 'Scheme info not available from external source' });
    }

    setCacheHeaders(res, 3600);
    res.json({ success: true, data: info });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

// AMFI NAV file (parsed)
app.get('/api/nav-all', async (_req, res) => {
  try {
    const data = await parseAMFINAV();
    setCacheHeaders(res, 3600);
    res.json({ success: true, data, count: Object.keys(data).length });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

// ─── Market PE (Nifty 50 P/E, P/B, DY from NSE) ─────────────────────────────
/**
 * Fetch Nifty 50 current P/E, P/B, Dividend Yield from NSE's allIndices API.
 * Returns { pe, pb, dy, indexValue, zone, asOf } or null on failure.
 */
async function fetchNiftyPE() {
  const ck = 'nifty50_pe';
  const cached = cacheGet(ck);
  if (cached) return cached;

  try {
    const response = await fetch('https://www.nseindia.com/api/allIndices', {
      headers: {
        'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36',
        'Accept': 'application/json',
        'Referer': 'https://www.nseindia.com/',
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error(`NSE HTTP ${response.status}`);
    const result = await response.json();
    const indices = result?.data || [];
    const nifty50 = indices.find(idx => idx.index === 'NIFTY 50' || idx.indexSymbol === 'NIFTY 50');

    if (!nifty50) return null;

    const pe = parseFloat(nifty50.pe) || null;
    const pb = parseFloat(nifty50.pb) || null;
    const dy = parseFloat(nifty50.dy) || null;
    const indexValue = parseFloat(nifty50.last) || null;

    // P/E zone classification based on Nifty 50 historical bands
    // Historical avg ~22 (consolidated EPS basis post-Apr 2021)
    let zone = 'fair';
    let zoneLabel = 'Fair Value';
    if (pe !== null) {
      if (pe < 18)       { zone = 'cheap';      zoneLabel = 'Undervalued'; }
      else if (pe < 22)  { zone = 'fair';        zoneLabel = 'Fair Value'; }
      else if (pe < 26)  { zone = 'elevated';    zoneLabel = 'Elevated'; }
      else               { zone = 'expensive';   zoneLabel = 'Expensive'; }
    }

    const data = {
      pe, pb, dy, indexValue,
      zone, zoneLabel,
      indexName: 'Nifty 50',
      asOf: new Date().toISOString().split('T')[0],
    };

    // Cache for 4 hours — NSE updates this ~once daily
    cacheSet(ck, data, 4 * 60 * 60 * 1000);
    console.log(`[MarketPE] Nifty 50 P/E: ${pe}, P/B: ${pb}, Zone: ${zoneLabel}`);
    return data;
  } catch (err) {
    console.warn(`[MarketPE] Failed to fetch Nifty 50 P/E: ${err.message?.substring(0, 80)}`);
    return null;
  }
}

app.get('/api/market-pe', async (_req, res) => {
  try {
    const data = await fetchNiftyPE();
    if (!data) {
      return res.status(503).json({ success: false, error: 'P/E data temporarily unavailable' });
    }
    setCacheHeaders(res, 4 * 3600);
    res.json({ success: true, data });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

// ─── AI Chat Endpoint (Multi-provider: Gemini, OpenAI, Claude, Groq, OpenRouter, Copilot) ─
const AI_PROVIDER = (process.env.AI_PROVIDER || 'gemini').toLowerCase();
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';

// Rate limiter: 15 queries per minute per IP for AI
const _aiRateBuckets = new Map();

function aiRateLimit(ip) {
  const now = Date.now();
  let bucket = _aiRateBuckets.get(ip);
  if (!bucket || now - bucket.start > 60000) {
    bucket = { start: now, count: 0 };
    _aiRateBuckets.set(ip, bucket);
  }
  bucket.count++;
  if (_aiRateBuckets.size > 1000) {
    for (const [key, val] of _aiRateBuckets.entries()) {
      if (now - val.start > 120000) _aiRateBuckets.delete(key);
    }
  }
  return bucket.count <= 15;
}

// Get available AI providers and connection status (never exposes server keys)
app.get('/api/ai/providers', async (_req, res) => {
  try {
    const providers = await getProviderStatusList(AI_PROVIDER);
    return res.json({
      success: true,
      defaultProvider: AI_PROVIDER,
      providers,
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// Test connectivity for a provider using either a submitted key or server env key
app.post('/api/ai/providers/test', async (req, res) => {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  if (!aiRateLimit(ip)) {
    return res.status(429).json({ success: false, error: 'AI rate limit reached. Try again in a minute.' });
  }

  const { provider, model } = req.body || {};
  const headerKey = req.get('x-ai-api-key');
  const apiKey = typeof headerKey === 'string' && headerKey.trim()
    ? headerKey.trim()
    : (typeof req.body?.apiKey === 'string' ? req.body.apiKey.trim() : '');

  const result = await testProviderConnection({ providerId: provider || AI_PROVIDER, apiKey, model });
  if (!result.success) {
    return res.status(result.status || 400).json(result);
  }
  return res.json(result);
});

// Get available AI models (optionally scoped to ?provider=...)
app.get('/api/ai/models', async (req, res) => {
  const requestedProvider = String(req.query.provider || AI_PROVIDER).toLowerCase();
  const cfg = getProviderConfig(requestedProvider);
  if (!cfg) {
    return res.status(400).json({ success: false, error: `Unsupported provider: ${requestedProvider}` });
  }

  if (cfg.id === 'copilot') {
    try {
      const { listCopilotModels } = await import('./copilotClient.js');
      const models = await listCopilotModels();
      return res.json({ success: true, provider: 'copilot', models });
    } catch (err) {
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  return res.json({
    success: true,
    provider: cfg.id,
    models: cfg.models.map(m => ({ id: m.id, name: m.name, badge: m.badge })),
  });
});

app.post('/api/ai/chat', async (req, res) => {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';

  if (!aiRateLimit(ip)) {
    return res.status(429).json({ success: false, error: 'AI rate limit reached. Try again in a minute.' });
  }

  const {
    message,
    context,
    contextData,
    history,
    model,
    provider,
    mode = 'analyze',
    pageId = 'general',
    pageName = '',
  } = req.body || {};

  if (!message || typeof message !== 'string' || message.length > 1000) {
    return res.status(400).json({ success: false, error: 'Invalid message' });
  }

  const targetProvider = String(provider || AI_PROVIDER).toLowerCase();
  const headerKey = req.get('x-ai-api-key');
  const apiKey = typeof headerKey === 'string' && headerKey.trim()
    ? headerKey.trim()
    : (typeof req.body?.apiKey === 'string' ? req.body.apiKey.trim() : '');

  const modeInstruction = buildAIModeInstruction(mode);
  const userMsg = buildUserMessage({ message, context, contextData, pageId, pageName, mode });

  try {
    console.log(`[AI/${targetProvider}] Processing query (${message.substring(0, 50)}...)`);
    const result = await dispatchAIChat({
      providerId: targetProvider,
      apiKey,
      model,
      systemPrompt: `${SYSTEM_PROMPT}\n\n${modeInstruction}`,
      history,
      userMessage: userMsg,
    });
    return res.json({ success: true, reply: result.reply, model: result.model, provider: result.provider });
  } catch (err) {
    console.error(`[AI/${targetProvider}] Error: ${err.message}`);
    return res.status(err.status || 502).json({
      success: false,
      error: err.message || 'AI request failed. Please try again.',
    });
  }
});

// ─── Static File Serving (production) ────────────────────────────────────────
if (CONFIG.SERVE_STATIC) {
  const distPath = path.join(__dirname, '..', 'dist');
  if (existsSync(distPath)) {
    app.use(express.static(distPath, {
      maxAge: '1d',
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('index.html')) {
          res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        }
      },
    }));
    // Express 5 SPA fallback — serve uncached index.html for client routes (never for missing /assets/*)
    app.use((req, res, next) => {
      if (req.method === 'GET' && !req.path.startsWith('/api') && !req.path.startsWith('/assets/')) {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        return res.sendFile(path.join(distPath, 'index.html'));
      }
      return next();
    });
    console.log(`Serving static files from ${distPath}`);
  }
}

// ─── Start Server ────────────────────────────────────────────────────────────
restoreCacheSnapshot();

_server = app.listen(CONFIG.PORT, CONFIG.HOST, () => {
  console.log(`\nFundLens proxy running on http://${CONFIG.HOST}:${CONFIG.PORT}`);
  console.log(`  Endpoints:`);
  console.log(`    GET /api/health`);
  console.log(`    GET /api/schemes`);
  console.log(`    GET /api/search?q=sbi`);
  console.log(`    GET /api/scheme/119551`);
  console.log(`    GET /api/compare?codes=119551,120503`);
  console.log(`    GET /api/category-funds?category=large+cap`);
  console.log(`    GET /api/scheme-info/119551`);
  console.log(`    GET /api/nav-all`);
  console.log(`    GET /api/cache-stats`);
  console.log(`    GET /api/ai/providers`);
  console.log(`    POST /api/ai/providers/test`);
  console.log(`    POST /api/ai/chat`);
  if (CONFIG.SERVE_STATIC) console.log(`    Static files from dist/`);
  console.log(`  Config: CORS=${CONFIG.CORS_ORIGIN}, Cache=${CONFIG.CACHE_MAX_SIZE}, Rate=${CONFIG.RATE_PER_SECOND}/s`);
  console.log(`  AI: ${AI_PROVIDER === 'copilot' ? 'Copilot CLI ✅' : GEMINI_API_KEY ? 'Gemini enabled ✅' : 'No API key ⚠️'}\n`);

  getSchemeMaster().catch(e => console.warn('Scheme master pre-warm failed:', e.message));

  // Pre-warm Popular Comparisons scheme cache in small batches so first clicks are instant
  const POPULAR_WARM_CODES = [
    '119598', '120586', '118989', '118834',
    '125497', '118778', '122639', '118825',
    '138440', '120847', '120716', '120594',
  ];
  (async () => {
    for (let i = 0; i < POPULAR_WARM_CODES.length; i += 4) {
      const batch = POPULAR_WARM_CODES.slice(i, i + 4);
      await Promise.allSettled(batch.map(code => getEnrichedScheme(code)));
      if (i + 4 < POPULAR_WARM_CODES.length) {
        await new Promise(r => setTimeout(r, 300));
      }
    }
  })().catch(() => {});

  // Validate Copilot CLI availability on startup
  if (AI_PROVIDER === 'copilot') {
    isCopilotAvailable().then(available => {
      if (available) {
        console.log('  Copilot SDK validated ✅');
      } else {
        console.warn('  ⚠️  Copilot SDK not available! AI chat will fail.');
        console.warn('     Run: copilot login');
      }
    });
  }
});
