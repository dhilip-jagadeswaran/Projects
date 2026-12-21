/**
 * Sector Screener (temporary, one-off analysis script)
 *
 * Purpose: screen a curated universe of liquid NSE stocks across major sectors,
 * score each with the app's own engines (fundamentalScorer, fairValueCalculator),
 * and rank the top candidates per sector by (a) Graham undervaluation and
 * (b) fundamental quality score.
 *
 * Data sources (via local proxy, must be running on PROXY_BASE_URL):
 *   - /api/fundamentals        → Groww MCP fundamental stats (real, live)
 *   - /api/etf-technicals      → Yahoo Finance OHLC + self-computed indicators (real, live)
 *     (Groww's /api/technicals and /api/candles are currently broken/empty in this
 *      environment — MCP schema mismatch / auth-gated — so we use the Yahoo-backed
 *      etf-technicals endpoint instead, which works for plain equities too.)
 *
 * Usage: node scripts/sector-screen.mjs
 * Delete this file after use — it is not part of the app.
 */

import { calculateFundamentalScore } from '../src/engine/fundamentalScorer.js';
import { calculateGrahamFairValue } from '../src/engine/fairValueCalculator.js';

const PROXY_BASE_URL = process.env.PROXY_BASE_URL || 'http://localhost:3001';
const REQUEST_TIMEOUT_MS = 20000;
const CONCURRENCY = 4;

// Curated universe: liquid, well-known NSE large/mid-cap stocks per sector.
const SECTOR_STOCKS = {
    'Banking & Financials': ['HDFCBANK', 'ICICIBANK', 'KOTAKBANK', 'AXISBANK', 'SBIN', 'INDUSINDBK'],
    'IT Services': ['TCS', 'INFY', 'HCLTECH', 'WIPRO', 'TECHM', 'LTIM'],
    'Automobiles': ['MARUTI', 'TATAMOTORS', 'M&M', 'BAJAJ-AUTO', 'EICHERMOT', 'HEROMOTOCO'],
    'Pharma & Healthcare': ['SUNPHARMA', 'DRREDDY', 'CIPLA', 'DIVISLAB', 'LUPIN', 'AUROPHARMA'],
    'FMCG': ['HINDUNILVR', 'ITC', 'NESTLEIND', 'BRITANNIA', 'DABUR', 'MARICO'],
    'Metals & Mining': ['TATASTEEL', 'JSWSTEEL', 'HINDALCO', 'VEDL', 'SAIL', 'NMDC'],
    'Energy & Oil-Gas': ['RELIANCE', 'ONGC', 'IOC', 'BPCL', 'GAIL', 'PETRONET'],
    'Realty': ['DLF', 'GODREJPROP', 'OBEROIRLTY', 'PRESTIGE', 'BRIGADE', 'SOBHA'],
};

function withTimeout(promise, ms) {
    return Promise.race([
        promise,
        new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms)),
    ]);
}

async function fetchJson(path) {
    try {
        const res = await withTimeout(fetch(`${PROXY_BASE_URL}${path}`), REQUEST_TIMEOUT_MS);
        if (!res.ok) return { success: false, error: `HTTP ${res.status}` };
        const json = await res.json();
        return { success: true, data: json };
    } catch (e) {
        return { success: false, error: e.message };
    }
}

async function fetchFundamentals(symbol) {
    const { success, data, error } = await fetchJson(`/api/fundamentals?symbol=${encodeURIComponent(symbol)}`);
    if (!success || !data?.success || !data?.data?.stats) {
        return { success: false, error: error || data?.error || 'no fundamentals data' };
    }
    return { success: true, data: data.data };
}

async function fetchTechnicals(symbol) {
    const { success, data, error } = await fetchJson(
        `/api/etf-technicals?symbol=${encodeURIComponent(symbol)}&exchange=NSE&days=90`
    );
    if (!success || !data?.success || !data?.indicators) {
        return { success: false, error: error || data?.error || 'no technicals data' };
    }
    return { success: true, indicators: data.indicators, lastClose: data.lastClose, source: data.source };
}

function isUnderpriced(fairValueResult) {
    return fairValueResult.isValid && fairValueResult.differencePct > 0;
}

function summarizeTechnicals(indicators) {
    if (!indicators) return null;
    const { rsi_14, supertrend_label, macd, macd_signal } = indicators;
    const bullish = supertrend_label === 'BULLISH';
    const macdBullish = typeof macd === 'number' && typeof macd_signal === 'number' && macd > macd_signal;
    return {
        rsi: rsi_14,
        trend: supertrend_label,
        macdBullish,
        // Simple 0-100 read: trend + macd + a neutral-band RSI bonus
        quickScore: (bullish ? 50 : 10) + (macdBullish ? 30 : 5) +
            (rsi_14 >= 40 && rsi_14 <= 70 ? 20 : 5),
    };
}

async function analyzeStock(symbol) {
    const [fundRes, techRes] = await Promise.all([fetchFundamentals(symbol), fetchTechnicals(symbol)]);

    if (!fundRes.success) {
        return { symbol, success: false, error: `fundamentals: ${fundRes.error}` };
    }

    const stats = fundRes.data.stats;
    const fundamental = calculateFundamentalScore(stats);
    const currentPrice = techRes.success ? techRes.lastClose : (stats.peRatio && stats.epsTtm ? stats.peRatio * stats.epsTtm : 0);
    const fairValue = calculateGrahamFairValue(currentPrice, stats.epsTtm, stats.bookValue);
    const technicalSummary = techRes.success ? summarizeTechnicals(techRes.indicators) : null;

    return {
        symbol,
        success: true,
        companyName: fundRes.data.companyName || symbol,
        currentPrice,
        stats,
        fundamental,
        fairValue,
        technicalSummary,
        technicalsAvailable: techRes.success,
    };
}

async function runWithConcurrency(items, limit, worker) {
    const results = new Array(items.length);
    let cursor = 0;
    async function next() {
        while (cursor < items.length) {
            const i = cursor++;
            results[i] = await worker(items[i]);
        }
    }
    await Promise.all(Array.from({ length: Math.min(limit, items.length) }, next));
    return results;
}

function rankSectorStocks(analyzed) {
    const successful = analyzed.filter(a => a.success);
    return [...successful].sort((a, b) => {
        // Prefer underpriced first, then higher fundamental score, then higher Graham upside
        const aUnder = isUnderpriced(a.fairValue) ? 1 : 0;
        const bUnder = isUnderpriced(b.fairValue) ? 1 : 0;
        if (aUnder !== bUnder) return bUnder - aUnder;
        if (b.fundamental.score !== a.fundamental.score) return b.fundamental.score - a.fundamental.score;
        return (b.fairValue.differencePct || -Infinity) - (a.fairValue.differencePct || -Infinity);
    });
}

async function main() {
    const health = await fetchJson('/api/health');
    if (!health.success) {
        console.error(`Proxy not reachable at ${PROXY_BASE_URL}. Start it with: npm run proxy`);
        process.exit(1);
    }

    const report = {};
    for (const [sector, symbols] of Object.entries(SECTOR_STOCKS)) {
        console.error(`\n[sector-screen] Analyzing ${sector} (${symbols.length} stocks)...`);
        const analyzed = await runWithConcurrency(symbols, CONCURRENCY, analyzeStock);

        const failed = analyzed.filter(a => !a.success);
        if (failed.length > 0) {
            failed.forEach(f => console.error(`  ⚠ ${f.symbol}: ${f.error}`));
        }

        const ranked = rankSectorStocks(analyzed);
        report[sector] = ranked.slice(0, 3);
    }

    console.log('\n\n=== SECTOR SCREEN RESULTS (top 3 per sector) ===\n');
    for (const [sector, top3] of Object.entries(report)) {
        console.log(`\n## ${sector}`);
        if (top3.length === 0) {
            console.log('  No data available (all symbols failed).');
            continue;
        }
        top3.forEach((s, i) => {
            const fv = s.fairValue;
            console.log(
                `${i + 1}. ${s.symbol} (${s.companyName}) — Fund. Score: ${s.fundamental.score}/100 (${s.fundamental.grade})`
            );
            console.log(
                `   Price: ₹${s.currentPrice?.toFixed?.(2) ?? s.currentPrice} | Graham Fair Value: ${fv.isValid ? '₹' + fv.fairValue : 'N/A'} | ${fv.assessment} (${fv.isValid ? fv.differencePct + '%' : 'n/a'})`
            );
            console.log(
                `   P/E: ${s.stats.peRatio ?? 'n/a'} (industry: ${s.stats.industryPe ?? 'n/a'}) | ROE: ${s.stats.roe ?? 'n/a'}% | D/E: ${s.stats.debtToEquity ?? 'n/a'}`
            );
            if (s.technicalSummary) {
                console.log(
                    `   Technicals: RSI ${s.technicalSummary.rsi?.toFixed?.(1)} | Trend: ${s.technicalSummary.trend} | MACD bullish: ${s.technicalSummary.macdBullish}`
                );
            } else {
                console.log('   Technicals: unavailable');
            }
        });
    }

    console.log('\n\n(JSON dump follows for programmatic use)');
    console.log(JSON.stringify(report, null, 2));
}

main().catch(e => {
    console.error('[sector-screen] Fatal error:', e);
    process.exit(1);
});
