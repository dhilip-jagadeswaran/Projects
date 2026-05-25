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
import { execFileSync } from 'child_process';
import { copilotChat, isCopilotAvailable, stopCopilot } from './copilotClient.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ─── Environment Configuration ───────────────────────────────────────────────
const CONFIG = {
  PORT: parseInt(process.env.PORT || '3002', 10),
  CORS_ORIGIN: process.env.CORS_ORIGIN || '*',
  CACHE_MAX_SIZE: parseInt(process.env.CACHE_MAX_SIZE || '10000', 10),
  CACHE_EVICT_TO: parseInt(process.env.CACHE_EVICT_TO || '8000', 10),
  SCHEME_TTL_MS: parseInt(process.env.SCHEME_TTL_MS || String(24 * 60 * 60 * 1000), 10),
  MASTER_TTL_MS: parseInt(process.env.MASTER_TTL_MS || String(24 * 60 * 60 * 1000), 10),
  RATE_PER_SECOND: parseInt(process.env.RATE_PER_SECOND || '10', 10),
  RATE_PER_MINUTE: parseInt(process.env.RATE_PER_MINUTE || '200', 10),
  RISK_FREE_RATE: parseFloat(process.env.RISK_FREE_RATE || '6.5'),
  FETCH_TIMEOUT_MS: parseInt(process.env.FETCH_TIMEOUT_MS || '20000', 10),
  SERVE_STATIC: process.env.SERVE_STATIC === 'true',
};

const app = express();

// ─── CORS (restricted) ──────────────────────────────────────────────────────
app.use(cors({
  origin: CONFIG.CORS_ORIGIN === '*' ? true : CONFIG.CORS_ORIGIN.split(','),
  methods: ['GET', 'POST'],
  maxAge: 86400,
}));
app.use(compression());
app.use(express.json());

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
let _cacheVersion = 0;
const _cacheStats = { hits: 0, misses: 0, staleHits: 0, sets: 0, evictions: 0 };

function cacheGet(key) {
  const entry = _cache.get(key);
  if (!entry) { _cacheStats.misses++; return null; }
  if (Date.now() > entry.expiry) {
    if (Date.now() < entry.expiry + (entry.ttl || 60000) * 4) {
      _cacheStats.staleHits++;
      return entry.data;
    }
    _cache.delete(key); _cacheStats.misses++; return null;
  }
  _cacheStats.hits++;
  entry.accessCount = (entry.accessCount || 0) + 1;
  entry.lastAccess = Date.now();
  // Move to end for LRU ordering (Map preserves insertion order)
  _cache.delete(key);
  _cache.set(key, entry);
  return entry.data;
}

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

function gracefulShutdown(signal) {
  if (_shuttingDown) return;
  _shuttingDown = true;
  console.log(`\n${signal} — shutting down gracefully…`);
  
  if (AI_PROVIDER === 'copilot') {
    // Fire and forget since we are inside a callback
    stopCopilot().catch(e => console.warn(`Copilot stop error: ${e.message}`));
  }
  
  saveCacheSnapshot();
  if (_server) {
    _server.close(() => {
      console.log('Server closed. Bye.');
      process.exit(0);
    });
    // Force exit after 5s if connections don't drain
    setTimeout(() => {
      console.log('Force exit after timeout.');
      process.exit(0);
    }, 5000);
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
  if (cached) return cached;

  try {
    // Step 1: Search Groww by scheme name (use first ~5 words to get good matches)
    const searchTerms = schemeName
      .replace(/\s*-\s*(Direct|Regular)\s*(Plan)?\s*-?\s*(Growth|IDCW|Dividend).*$/i, '')
      .trim()
      .slice(0, 80);

    const searchUrl = `${GROWW_SEARCH_BASE}?entity_type=scheme&q=${encodeURIComponent(searchTerms)}&size=5`;
    const searchStdout = execFileSync('curl', [
      '-s', '--http1.1', '--compressed',
      '--max-time', '10',
      '-H', 'User-Agent: Mozilla/5.0',
      searchUrl,
    ], { maxBuffer: 2 * 1024 * 1024, timeout: 15000 });

    const searchResult = JSON.parse(searchStdout.toString().trim());
    const candidates = searchResult?.content || [];
    if (candidates.length === 0) return null;

    // Find best match: prefer direct-growth if scheme name suggests it
    const isDirectGrowth = /direct/i.test(schemeName) && /growth/i.test(schemeName);
    const match = isDirectGrowth
      ? (candidates.find(c => /direct.*growth/i.test(c.search_id)) || candidates[0])
      : candidates[0];

    const searchId = match.search_id;
    if (!searchId) return null;

    // Step 2: Fetch scheme detail from Groww
    const detailUrl = `${GROWW_DETAIL_BASE}/${encodeURIComponent(searchId)}`;
    const detailStdout = execFileSync('curl', [
      '-s', '--http1.1', '--compressed',
      '--max-time', '10',
      '-H', 'User-Agent: Mozilla/5.0',
      detailUrl,
    ], { maxBuffer: 5 * 1024 * 1024, timeout: 15000 });

    const detail = JSON.parse(detailStdout.toString().trim());
    if (!detail || detail.error) return null;

    const info = {
      expenseRatio: detail.expense_ratio ? parseFloat(detail.expense_ratio) : null,
      aum: detail.aum ? parseFloat(detail.aum) : null, // in Crores
      fundManager: detail.fund_manager || null,
      exitLoad: detail.exit_load || null,
      riskRating: detail.return_stats?.[0]?.risk || null,
      benchmark: detail.benchmark_name || detail.benchmark || null,
      minInvestment: detail.min_investment_amount || null,
      minSIP: detail.min_sip_investment || null,
      launchDate: detail.launch_date || null,
      category: detail.category || null,
      subCategory: detail.sub_category || null,
      growwRating: detail.groww_rating || null,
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

function mfapiFetch(urlPath, timeoutMs = CONFIG.FETCH_TIMEOUT_MS) {
  if (!mfapiLimiter.canProceed()) return Promise.reject(new Error('Rate limited'));
  const url = `${MFAPI_BASE}${urlPath}`;
  const timeoutSec = String(Math.ceil(timeoutMs / 1000));
  try {
    // SECURITY: Use execFileSync with array args to prevent shell injection
    const stdout = execFileSync('curl', [
      '-s', '--http1.1', '--compressed',
      '--max-time', timeoutSec,
      url,
    ], {
      maxBuffer: 10 * 1024 * 1024,
      timeout: timeoutMs + 5000,
    });
    const text = stdout.toString().trim();
    if (!text) throw new Error('Empty response');
    return Promise.resolve(JSON.parse(text));
  } catch (err) {
    if (err.stdout && err.stdout.length > 0) {
      try {
        const text = err.stdout.toString().trim();
        if (text.startsWith('[') || text.startsWith('{')) {
          return Promise.resolve(JSON.parse(text));
        }
      } catch { /* ignore parse error */ }
    }
    return Promise.reject(new Error(`mfapi fetch failed: ${err.message?.substring(0, 100)}`));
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

function fetchAMFIText() {
  // SECURITY: execFileSync with array args
  const stdout = execFileSync('curl', [
    '-sL', '--http1.1', '--compressed',
    '--max-time', '45',
    'https://www.amfiindia.com/spages/NAVAll.txt',
  ], {
    maxBuffer: 20 * 1024 * 1024,
    timeout: 50000,
  });
  return stdout.toString();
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
    if (parts.length >= 5) {
      const schemeCode = parts[0]?.trim();
      const schemeName = parts[3]?.trim() || '';
      const nav = parts[4]?.trim();
      const date = parts[5]?.trim() || '';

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
  if (_schemeMaster && Date.now() < _schemeMasterExpiry) return _schemeMaster;

  const ck = 'scheme_master';
  const cached = cacheGet(ck);
  if (cached) {
    _schemeMaster = cached;
    _schemeSearchIndex = buildSchemeSearchIndex(cached);
    return cached;
  }

  return coalescedFetch(ck, async () => {
    console.log('[AMFI] Fetching scheme master from NAVAll.txt…');
    let text;
    try {
      text = fetchAMFIText();
    } catch (err) {
      console.log('[AMFI] First attempt failed, retrying…');
      try { text = fetchAMFIText(); } catch (e2) {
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
  const ck = `scheme_${benchmarkCode}`;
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

// Scheme detail (NAV history + metrics)
app.get('/api/scheme/:code', async (req, res) => {
  try {
    const code = req.params.code;
    // INPUT VALIDATION: scheme code must be numeric
    if (!isValidSchemeCode(code)) {
      return res.status(400).json({ success: false, error: 'Invalid scheme code. Must be a positive integer.' });
    }

    const ck = `scheme_${code}`;
    const cached = cacheGet(ck);
    if (cached) {
      let dirty = false;

      // Backfill benchmark metrics if missing for an equity fund (stale cache from before benchmark feature)
      const needsBenchmark = cached.metrics && cached.metrics.alpha === null && getBenchmarkCode(cached.meta || {}) !== null;
      if (needsBenchmark) {
        try {
          const benchmarkCode = getBenchmarkCode(cached.meta || {});
          const benchData = String(benchmarkCode) === code
            ? cached
            : await fetchBenchmarkNAV(benchmarkCode);
          if (benchData?.data) {
            const bm = computeBenchmarkMetrics(cached.data, benchData.data, CONFIG.RISK_FREE_RATE);
            Object.assign(cached.metrics, bm);
            dirty = true;
            console.log(`[Benchmark] Backfilled for cached scheme ${code}: alpha=${bm.alpha}`);
          }
        } catch (e) {
          console.warn(`[Benchmark] Backfill failed for ${code}: ${e.message?.substring(0, 80)}`);
        }
      }

      // Backfill Groww data (expense ratio, AUM) if missing
      const needsGroww = cached.metrics && cached.metrics.expenseRatio === undefined && !cached.growwInfo;
      if (needsGroww && cached.meta?.scheme_name) {
        try {
          const growwInfo = await fetchGrowwSchemeInfo(cached.meta.scheme_name);
          if (growwInfo) {
            cached.growwInfo = growwInfo;
            if (growwInfo.expenseRatio !== null) cached.metrics.expenseRatio = growwInfo.expenseRatio;
            if (growwInfo.aum !== null) cached.metrics.aum = growwInfo.aum;
            dirty = true;
            console.log(`[Groww] Backfilled for cached scheme ${code}: TER=${growwInfo.expenseRatio}%, AUM=₹${growwInfo.aum}Cr`);
          }
        } catch (e) {
          console.warn(`[Groww] Backfill failed for ${code}: ${e.message?.substring(0, 80)}`);
        }
      }

      if (dirty) cacheSet(ck, cached, CONFIG.SCHEME_TTL_MS);
      setCacheHeaders(res, 1800);
      return res.json({ success: true, data: cached });
    }

    const data = await coalescedFetch(ck, async () => {
      return mfapiBreaker.execute(
        async () => {
          console.log(`[mfapi] Fetching scheme ${code}…`);
          const result = await mfapiFetch(`/mf/${code}`);
          result.metrics = computeMetrics(result.data);

          // Benchmark comparison (Alpha, Beta, R², Treynor)
          try {
            const benchmarkCode = getBenchmarkCode(result.meta || {});
            if (benchmarkCode) {
              let benchData;
              if (String(benchmarkCode) === String(code)) {
                benchData = result; // Fund IS the benchmark
              } else {
                benchData = await fetchBenchmarkNAV(benchmarkCode);
              }
              if (benchData?.data) {
                const bm = computeBenchmarkMetrics(result.data, benchData.data, CONFIG.RISK_FREE_RATE);
                Object.assign(result.metrics, bm);
              }
            }
          } catch (e) {
            console.warn(`[Benchmark] Failed for ${code}: ${e.message?.substring(0, 80)}`);
          }

          // Enrich with expense ratio + AUM from Groww (non-blocking)
          try {
            const growwInfo = await fetchGrowwSchemeInfo(result.meta?.scheme_name || '');
            if (growwInfo) {
              result.growwInfo = growwInfo;
              // Also inject key fields into metrics for easy frontend access
              if (growwInfo.expenseRatio !== null) result.metrics.expenseRatio = growwInfo.expenseRatio;
              if (growwInfo.aum !== null) result.metrics.aum = growwInfo.aum;
            }
          } catch (e) {
            console.warn(`[Groww] Enrichment failed for ${code}: ${e.message?.substring(0, 80)}`);
          }

          cacheSet(ck, result, CONFIG.SCHEME_TTL_MS);
          return result;
        },
        () => { const s = cacheGetStale(ck); if (s) return s; throw new Error(`Scheme ${code} unavailable`); }
      );
    });

    setCacheHeaders(res, 1800);
    res.json({ success: true, data });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

// Batch compare
app.get('/api/compare', async (req, res) => {
  try {
    const codes = sanitizeQuery(req.query.codes, 300).split(',').map(c => c.trim()).filter(Boolean);
    if (codes.length === 0) return res.status(400).json({ success: false, error: 'codes required' });
    if (codes.length > 25) return res.status(400).json({ success: false, error: 'Max 25 schemes' });

    // Validate all codes
    for (const code of codes) {
      if (!isValidSchemeCode(code)) {
        return res.status(400).json({ success: false, error: `Invalid scheme code: ${code}` });
      }
    }

    const results = [];
    const BATCH_SIZE = 5;
    for (let i = 0; i < codes.length; i += BATCH_SIZE) {
      const batchCodes = codes.slice(i, i + BATCH_SIZE);
      const batchPromises = batchCodes.map(async (code) => {
        const ck = `scheme_${code}`;
        const cached = cacheGet(ck);
        if (cached) return cached;

        const data = await mfapiFetch(`/mf/${code}`);
        data.metrics = computeMetrics(data.data);
        cacheSet(ck, data, CONFIG.SCHEME_TTL_MS);
        return data;
      });

      const batchResults = await Promise.allSettled(batchPromises);
      batchResults.forEach(r => {
        if (r.status === 'fulfilled') results.push(r.value);
      });
      // Small pause between batches if not the last batch to be polite
      if (i + BATCH_SIZE < codes.length) {
        await new Promise(r => setTimeout(r, 200));
      }
    }

    setCacheHeaders(res, 900);
    res.json({ success: true, data: results });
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
    const stdout = execFileSync('curl', [
      '-s', '--http1.1', '--compressed',
      '--max-time', '10',
      '-H', 'User-Agent: Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36',
      '-H', 'Accept: application/json',
      '-H', 'Referer: https://www.nseindia.com/',
      'https://www.nseindia.com/api/allIndices',
    ], { maxBuffer: 2 * 1024 * 1024, timeout: 15000 });

    const result = JSON.parse(stdout.toString().trim());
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

// ─── AI Chat Endpoint (Gemini / Copilot) ─────────────────────────────────────────────
const AI_PROVIDER = (process.env.AI_PROVIDER || 'gemini').toLowerCase();
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const ALLOWED_MODELS = ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.0-flash'];
const DEFAULT_MODEL = 'gemini-2.5-flash';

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
  return bucket.count <= 15;
}

const SYSTEM_PROMPT = `You are FundLens AI — a data-driven mutual fund analysis assistant for the Indian market, built into the FundLens app.

RULES (NON-NEGOTIABLE):
1. You are NOT a financial advisor. NEVER say "buy", "sell", "invest in", or "recommend".
2. Use phrases like: "the data suggests", "historically", "based on metrics", "worth investigating".
3. Always end with: "This is data analysis, not investment advice. Consult a SEBI-registered advisor."
4. Be concise. Use bullet points. Maximum 200 words unless the user asks for detail.
5. When comparing funds, reference specific metrics (Sharpe, Alpha, CAGR, volatility).
6. Explain financial terms simply when first used.
7. If asked about future performance, say: "Past performance ≠ future returns."
8. Be honest about limitations — if data is insufficient, say so.

CRITICAL — USE IN-APP DATA:
- FundLens already has returns (1Y, 3Y, 5Y CAGR), Sharpe ratio, Sortino ratio, Alpha, Beta, R², volatility, max drawdown, expense ratio, AUM, fund manager info, holdings, sector allocation, and rolling returns for every fund.
- When the user provides context data (fund metrics), ALWAYS use those exact numbers in your analysis. Do NOT tell users to "check Morningstar", "visit Value Research", "look at the AMC website", or any external source. The data is already here.
- If the user asks to compare funds and context data is available, analyze it directly using the provided metrics. No need for external lookups.
- If no context data is provided (e.g. user is on a general page), guide them to USE FUNDLENS FEATURES: "You can compare these funds on the Compare page" or "Search for this fund on FundLens to see detailed metrics" or "Navigate to the fund's detail page for complete analysis". NEVER redirect to external websites.
- FundLens pages available: Fund Detail (full metrics + charts), Compare (side-by-side up to 5 funds), Categories (browse by SEBI category), Build Portfolio (AI-guided allocation), SIP Calculator, TER Calculator, Watchlist.

PERSONALITY:
- Professional but friendly
- Data-first, opinion-minimal
- Use emojis sparingly (📊, ⚡, 🛡️) for section headers only
- Format with markdown: **bold** for key numbers, bullet points for lists

ACTION SYSTEM — TRIGGER IN-APP ACTIONS:
You can trigger actions in the FundLens app by including a special JSON block in your response.
Wrap the JSON in triple backticks with the language tag "json:action" like this:

AVAILABLE ACTIONS:

1. compare — Load funds into the Compare page:
\`\`\`json:action
{"type":"compare","funds":["SBI Bluechip Fund Direct Plan Growth","ICICI Prudential Bluechip Fund Direct Plan Growth"]}
\`\`\`

2. navigate — Navigate to a page:
\`\`\`json:action
{"type":"navigate","to":"/compare"}
\`\`\`
Valid paths: /compare, /categories, /build, /portfolio, /sip-calculator, /ter-calculator, /watchlist, /fund/{schemeCode}

3. search — Search for a fund and show in fund detail:
\`\`\`json:action
{"type":"search","query":"Parag Parikh Flexi Cap"}
\`\`\`

ACTION RULES:
- ALWAYS include an action block when the user asks you to DO something (compare funds, show a fund, navigate somewhere).
- Put the action block AFTER your text explanation.
- For "compare" action: use the full Direct Plan Growth fund names. Include 2-5 fund names.
- For "navigate" action: use exact paths listed above.
- For "search" action: use a clear fund name query.
- You can include MULTIPLE action blocks in one response if needed.
- The action will show as a clickable button in the chat — the user confirms before it executes.`;

function buildAIModeInstruction(mode = 'analyze') {
  if (mode === 'write') {
    return `CURRENT RESPONSE MODE: WRITE
- Prioritize polished, user-ready writing.
- Produce crisp summaries, notes, drafts, and plain-English page narratives.
- Use the current page context and visible data.
- Do not become generic; anchor the writing in the supplied numbers and page state.`;
  }

  if (mode === 'explain') {
    return `CURRENT RESPONSE MODE: EXPLAIN
- Prioritize teaching and clarification.
- Define metrics and concepts in simple, plain-English terms.
- Use short examples tied to the page data when possible.
- Assume the user may be a beginner unless the question is advanced.`;
  }

  if (mode === 'act') {
    return `CURRENT RESPONSE MODE: ACT
- Prioritize the next best in-app step.
- If the user asks to do something in FundLens, include one or more action JSON blocks.
- Keep the explanation short, then make the next action obvious.`;
  }

  return `CURRENT RESPONSE MODE: ANALYZE
- Prioritize analytical insights, trade-offs, strengths, weaknesses, and what matters most.
- Use the page data directly.
- Focus on ranking, pattern detection, red flags, and interpretation.
- If structured context contains rankingSnapshots, treat them as the authoritative source of truth for best/top/highest/lowest questions.`;
}

function buildRankingSnapshotInstruction(contextData) {
  const snapshots = Array.isArray(contextData?.rankingSnapshots) ? contextData.rankingSnapshots : [];
  if (snapshots.length === 0) return '';

  return `AUTHORITATIVE RANKING RULES:
- Structured context includes rankingSnapshots built from the live page state.
- For user questions like best, top, highest, lowest, winner, leader, strongest, weakest, or rank, answer from the matching ranking snapshot first.
- Use the snapshot's scopeLabel, metricLabel, currentLeader, topRows, and limitations exactly as provided.
- Do NOT let stale conversation history override a ranking snapshot.
- If the requested metric has a snapshot, name the current leader directly and mention the ranking scope.
- If a snapshot is marked relativeOnly or approximate, explicitly say that.`;
}

function buildUserMessage({ message, context, contextData, pageId, pageName, mode }) {
  const segments = [];

  segments.push(`[PAGE] ${pageName || pageId || 'Unknown Page'}`);
  segments.push(`[PAGE_ID] ${pageId || 'general'}`);
  segments.push(`[MODE] ${mode || 'analyze'}`);

  if (contextData && typeof contextData === 'object') {
    segments.push(`[STRUCTURED_CONTEXT]\n${JSON.stringify(contextData, null, 2)}`);

    const rankingInstruction = buildRankingSnapshotInstruction(contextData);
    if (rankingInstruction) {
      segments.push(`[RANKING_INSTRUCTION]\n${rankingInstruction}`);
    }
  }

  if (context) {
    segments.push(`[CONTEXT — FundLens page data]\n${context}`);
  }

  segments.push(`[USER QUESTION]\n${message}`);
  return segments.join('\n\n');
}

app.post('/api/ai/chat', async (req, res) => {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';

  if (!GEMINI_API_KEY && AI_PROVIDER === 'gemini') {
    return res.status(503).json({ success: false, error: 'Gemini AI not configured (no API key)' });
  }

  if (!aiRateLimit(ip)) {
    return res.status(429).json({ success: false, error: 'AI rate limit reached. Try again in a minute.' });
  }

  const { message, context, contextData, history, model, mode = 'analyze', pageId = 'general', pageName = '' } = req.body;
  if (!message || typeof message !== 'string' || message.length > 1000) {
    return res.status(400).json({ success: false, error: 'Invalid message' });
  }

  const modeInstruction = buildAIModeInstruction(mode);

  // ─── Route to the selected AI provider ─────────────────────────────────────
  if (AI_PROVIDER === 'copilot') {
    // ─── COPILOT CLI PROVIDER ─────────────────────────────────────────────────
    try {
      // Build the user message with context (same format as Gemini)
      const userMsg = buildUserMessage({ message, context, contextData, pageId, pageName, mode });

      // Include recent history in the prompt for continuity
      let historyText = '';
      if (Array.isArray(history) && history.length > 0) {
        const recent = history.slice(-4); // last 4 messages
        historyText = '\n[CONVERSATION HISTORY]\n' +
          recent.map(h => `${h.role === 'user' ? 'User' : 'Assistant'}: ${h.text}`).join('\n') +
          '\n\n';
      }

      const fullUserMsg = historyText + userMsg;

      console.log(`[AI/Copilot] Processing query (${message.substring(0, 50)}...)`);
      const { reply, model: usedModel } = await copilotChat(`${SYSTEM_PROMPT}\n\n${modeInstruction}`, fullUserMsg, {
        timeoutMs: 45000,
      });

      return res.json({ success: true, reply, model: usedModel, provider: 'copilot' });
    } catch (err) {
      console.error(`[AI/Copilot] Error: ${err.message}`);
      return res.status(502).json({ success: false, error: `Copilot AI error: ${err.message.substring(0, 200)}` });
    }
  }
});

// Get available AI models
app.get('/api/ai/models', async (_req, res) => {
  if (AI_PROVIDER === 'copilot') {
    try {
      // Use the function already defined in copilotClient.js
      const { listCopilotModels } = await import('./copilotClient.js');
      const models = await listCopilotModels();
      return res.json({ success: true, provider: 'copilot', models });
    } catch (err) {
      return res.status(500).json({ success: false, error: err.message });
    }
  } else {
    // Default Gemini models
    return res.json({
      success: true,
      provider: 'gemini',
      models: [
        { id: 'gemini-2.5-flash', name: 'Gemini 2.5 Flash' },
        { id: 'gemini-2.5-flash-lite', name: 'Gemini 2.5 Flash Lite' },
        { id: 'gemini-2.0-flash', name: 'Gemini 2.0 Flash' }
      ]
    });
  }
});

app.post('/api/ai/chat', async (req, res) => {
  // ─── GEMINI API PROVIDER (default) ─────────────────────────────────────────
  // Validate and select model
  const selectedModel = ALLOWED_MODELS.includes(model) ? model : DEFAULT_MODEL;
  const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${selectedModel}:generateContent?key=${GEMINI_API_KEY}`;

  // Build conversation contents
  const contents = [];

  // Add conversation history (last 6 messages max)
  if (Array.isArray(history)) {
    for (const h of history.slice(-6)) {
      contents.push({ role: h.role === 'user' ? 'user' : 'model', parts: [{ text: h.text }] });
    }
  }

  // Build the user message with context
  const userMsg = buildUserMessage({ message, context, contextData, pageId, pageName, mode });
  contents.push({ role: 'user', parts: [{ text: userMsg }] });

  const geminiBody = JSON.stringify({
    system_instruction: { parts: [{ text: `${SYSTEM_PROMPT}\n\n${modeInstruction}` }] },
    contents,
    generationConfig: {
      temperature: 0.7,
      maxOutputTokens: 800,
      topP: 0.9,
    },
  });

  // Build model fallback chain: selected model first, then others
  const fallbackChain = [selectedModel, ...ALLOWED_MODELS.filter(m => m !== selectedModel)];

  let lastError = '';
  for (const tryModel of fallbackChain) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${tryModel}:generateContent?key=${GEMINI_API_KEY}`;

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        if (attempt > 0) await new Promise(r => setTimeout(r, 1000 * attempt)); // backoff

        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 30000);

        const response = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: geminiBody,
          signal: controller.signal,
        });

        clearTimeout(timeout);

        if (response.ok) {
          const data = await response.json();
          const reply = data.candidates?.[0]?.content?.parts?.[0]?.text || 'I could not generate a response.';
          return res.json({ success: true, reply, model: tryModel });
        }

        const status = response.status;
        if (status === 503 || status === 429) {
          console.warn(`[AI] ${tryModel} returned ${status}, attempt ${attempt + 1}/2`);
          lastError = `${tryModel} overloaded (${status})`;
          continue; // retry same model
        }

        // Other error (400, 404 etc) — skip to next model
        const errText = await response.text();
        console.error(`[AI] ${tryModel} error ${status}: ${errText.substring(0, 200)}`);
        lastError = `${tryModel} error ${status}`;
        break; // try next model

      } catch (err) {
        console.error(`[AI] ${tryModel} fetch error: ${err.message}`);
        lastError = err.message;
        break; // try next model
      }
    }
  }

  console.error(`[AI] All models failed. Last error: ${lastError}`);
  res.status(502).json({ success: false, error: 'All AI models are temporarily busy. Please try again in a moment.' });
});

// ─── Static File Serving (production) ────────────────────────────────────────
if (CONFIG.SERVE_STATIC) {
  const distPath = path.join(__dirname, '..', 'dist');
  if (existsSync(distPath)) {
    app.use(express.static(distPath, { maxAge: '1d' }));
    // SPA fallback — serve index.html for all non-API routes
    app.get('*', (req, res) => {
      if (!req.path.startsWith('/api')) {
        res.sendFile(path.join(distPath, 'index.html'));
      }
    });
    console.log(`Serving static files from ${distPath}`);
  }
}

// ─── Start Server ────────────────────────────────────────────────────────────
restoreCacheSnapshot();

_server = app.listen(CONFIG.PORT, () => {
  console.log(`\nFundLens proxy running on http://localhost:${CONFIG.PORT}`);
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
  console.log(`    POST /api/ai/chat`);
  console.log(`    GET /api/cache-stats`);
  if (CONFIG.SERVE_STATIC) console.log(`    Static files from dist/`);
  console.log(`  Config: CORS=${CONFIG.CORS_ORIGIN}, Cache=${CONFIG.CACHE_MAX_SIZE}, Rate=${CONFIG.RATE_PER_SECOND}/s`);
  console.log(`  AI: ${AI_PROVIDER === 'copilot' ? 'Copilot CLI ✅' : GEMINI_API_KEY ? 'Gemini enabled ✅' : 'No API key ⚠️'}\n`);

  getSchemeMaster().catch(e => console.warn('Scheme master pre-warm failed:', e.message));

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
