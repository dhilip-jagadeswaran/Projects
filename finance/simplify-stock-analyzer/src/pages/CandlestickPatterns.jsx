/**
 * CandlestickPatterns.jsx
 * Full-page candlestick pattern analysis: detects patterns on the chart,
 * draws markers/annotations, and provides a detailed explanation guide below.
 */
import { useParams, useNavigate } from 'react-router-dom';
import { useState, useEffect, useRef, useMemo } from 'react';
import { motion } from 'framer-motion';
import {
    ArrowLeft, Activity, Loader2, AlertTriangle, ChevronDown, ChevronUp, Info, Flame,
} from 'lucide-react';
import PageFooter from '../components/ui/PageFooter';

// ─── Constants ───────────────────────────────────────────────────────────────
const CHART_RANGES = [
    { label: '1W', range: '5d', interval: '15m' },
    { label: '1M', range: '1mo', interval: '1d' },
    { label: '3M', range: '3mo', interval: '1d' },
    { label: '6M', range: '6mo', interval: '1d' },
    { label: '1Y', range: '1y', interval: '1d' },
];

const W = 900;
const CH = 400;
const PAD = { top: 24, right: 72, bottom: 28, left: 68 };

// ─── Candlestick Pattern Detection ──────────────────────────────────────────
function detectCandlePatterns(candles) {
    const patterns = [];
    const bodySize = c => Math.abs(c.close - (c.open ?? c.close));
    const wickUp = c => c.high - Math.max(c.close, c.open ?? c.close);
    const wickDn = c => Math.min(c.close, c.open ?? c.close) - c.low;
    const isBull = c => c.close >= (c.open ?? c.close);
    const range = c => c.high - c.low || 0.01;

    for (let i = 1; i < candles.length; i++) {
        const c = candles[i];
        const p = candles[i - 1];
        const bs = bodySize(c);
        const rng = range(c);
        const prng = range(p);

        // ── Doji ──
        if (bs / rng < 0.1 && rng > 0) {
            patterns.push({ idx: i, type: 'Doji', bullish: null, color: '#f59e0b', emoji: '✚' });
        }

        // ── Hammer ──
        if (wickDn(c) >= bs * 2 && wickUp(c) < bs * 0.5 && bs / rng > 0.15) {
            patterns.push({ idx: i, type: 'Hammer', bullish: true, color: '#22c55e', emoji: '🔨' });
        }

        // ── Inverted Hammer ──
        if (wickUp(c) >= bs * 2 && wickDn(c) < bs * 0.5 && bs / rng > 0.15) {
            patterns.push({ idx: i, type: 'Inverted Hammer', bullish: true, color: '#86efac', emoji: '⬆🔨' });
        }

        // ── Shooting Star ──
        if (i >= 3 && wickUp(c) >= bs * 2 && wickDn(c) < bs * 0.5 && bs / rng > 0.15) {
            const prevUp = candles.slice(Math.max(0, i - 3), i).every(cc => cc.close > (cc.open ?? cc.close));
            if (prevUp) {
                patterns.push({ idx: i, type: 'Shooting Star', bullish: false, color: '#ef4444', emoji: '💫' });
            }
        }

        // ── Bullish Engulfing ──
        if (!isBull(p) && isBull(c) && c.close > (p.open ?? p.close) && (c.open ?? c.close) < p.close && bs > bodySize(p)) {
            patterns.push({ idx: i, type: 'Bullish Engulfing', bullish: true, color: '#22c55e', emoji: '🟢' });
        }

        // ── Bearish Engulfing ──
        if (isBull(p) && !isBull(c) && c.close < (p.open ?? p.close) && (c.open ?? c.close) > p.close && bs > bodySize(p)) {
            patterns.push({ idx: i, type: 'Bearish Engulfing', bullish: false, color: '#ef4444', emoji: '🔴' });
        }

        // ── Tweezer Bottom ──
        if (Math.abs(c.low - p.low) / prng < 0.02 && !isBull(p) && isBull(c)) {
            patterns.push({ idx: i, type: 'Tweezer Bottom', bullish: true, color: '#06b6d4', emoji: '🔄⬆' });
        }

        // ── Tweezer Top ──
        if (Math.abs(c.high - p.high) / prng < 0.02 && isBull(p) && !isBull(c)) {
            patterns.push({ idx: i, type: 'Tweezer Top', bullish: false, color: '#f472b6', emoji: '🔄⬇' });
        }

        // ── Morning Star ──
        if (i >= 2) {
            const pp = candles[i - 2];
            if (!isBull(pp) && bodySize(pp) / range(pp) > 0.4 &&
                bodySize(p) / range(p) < 0.2 &&
                isBull(c) && bodySize(c) / rng > 0.4 &&
                c.close > ((pp.open ?? pp.close) + pp.close) / 2) {
                patterns.push({ idx: i, type: 'Morning Star', bullish: true, color: '#fbbf24', emoji: '⭐⬆' });
            }
        }

        // ── Evening Star ──
        if (i >= 2) {
            const pp = candles[i - 2];
            if (isBull(pp) && bodySize(pp) / range(pp) > 0.4 &&
                bodySize(p) / range(p) < 0.2 &&
                !isBull(c) && bodySize(c) / rng > 0.4 &&
                c.close < ((pp.open ?? pp.close) + pp.close) / 2) {
                patterns.push({ idx: i, type: 'Evening Star', bullish: false, color: '#f87171', emoji: '⭐⬇' });
            }
        }

        // ── Spinning Top ──
        if (bs / rng < 0.3 && bs / rng > 0.05 &&
            Math.abs(wickUp(c) - wickDn(c)) / rng < 0.15 &&
            wickUp(c) > bs && wickDn(c) > bs) {
            patterns.push({ idx: i, type: 'Spinning Top', bullish: null, color: '#94a3b8', emoji: '🌀' });
        }

        // ── Marubozu (Strong Momentum) ──
        if (bs / rng > 0.85) {
            patterns.push({
                idx: i, type: isBull(c) ? 'Bullish Marubozu' : 'Bearish Marubozu',
                bullish: isBull(c), color: isBull(c) ? '#22c55e' : '#ef4444',
                emoji: isBull(c) ? '💪⬆' : '💪⬇',
            });
        }

        // ── Hanging Man ── (hammer shape at top of uptrend)
        if (i >= 3 && wickDn(c) >= bs * 2 && wickUp(c) < bs * 0.5 && bs / rng > 0.15) {
            const prevUp = candles.slice(Math.max(0, i - 3), i).every(cc => cc.close > (cc.open ?? cc.close));
            if (prevUp) {
                patterns.push({ idx: i, type: 'Hanging Man', bullish: false, color: '#f97316', emoji: '🪢' });
            }
        }

        // ── Dragonfly Doji ── (doji with long lower wick, no upper wick)
        if (bs / rng < 0.1 && wickDn(c) > rng * 0.6 && wickUp(c) < rng * 0.1) {
            patterns.push({ idx: i, type: 'Dragonfly Doji', bullish: true, color: '#34d399', emoji: '🜸' });
        }

        // ── Gravestone Doji ── (doji with long upper wick, no lower wick)
        if (bs / rng < 0.1 && wickUp(c) > rng * 0.6 && wickDn(c) < rng * 0.1) {
            patterns.push({ idx: i, type: 'Gravestone Doji', bullish: false, color: '#fb7185', emoji: '🪦' });
        }

        // ── Bullish Harami ── (small green inside previous large red)
        if (!isBull(p) && isBull(c) && bodySize(p) > bs * 1.5 &&
            (c.open ?? c.close) > p.close && c.close < (p.open ?? p.close) &&
            c.high <= p.high && c.low >= p.low) {
            patterns.push({ idx: i, type: 'Bullish Harami', bullish: true, color: '#4ade80', emoji: '🤰⬆' });
        }

        // ── Bearish Harami ── (small red inside previous large green)
        if (isBull(p) && !isBull(c) && bodySize(p) > bs * 1.5 &&
            (c.open ?? c.close) < p.close && c.close > (p.open ?? p.close) &&
            c.high <= p.high && c.low >= p.low) {
            patterns.push({ idx: i, type: 'Bearish Harami', bullish: false, color: '#f87171', emoji: '🤰⬇' });
        }

        // ── Piercing Line ── (green candle closes above 50% of previous red body)
        if (!isBull(p) && isBull(c) && (c.open ?? c.close) < p.close &&
            c.close > ((p.open ?? p.close) + p.close) / 2 && c.close < (p.open ?? p.close)) {
            patterns.push({ idx: i, type: 'Piercing Line', bullish: true, color: '#38bdf8', emoji: '⚡⬆' });
        }

        // ── Dark Cloud Cover ── (red candle closes below 50% of previous green body)
        if (isBull(p) && !isBull(c) && (c.open ?? c.close) > p.close &&
            c.close < ((p.open ?? p.close) + p.close) / 2 && c.close > (p.open ?? p.close)) {
            patterns.push({ idx: i, type: 'Dark Cloud Cover', bullish: false, color: '#a855f7', emoji: '☁⬇' });
        }

        // ── Bullish Kicker ── (gap up after red candle, strong green)
        if (!isBull(p) && isBull(c) && (c.open ?? c.close) > (p.open ?? p.close) && bs / rng > 0.5) {
            patterns.push({ idx: i, type: 'Bullish Kicker', bullish: true, color: '#22d3ee', emoji: '🦵⬆' });
        }

        // ── Bearish Kicker ── (gap down after green candle, strong red)
        if (isBull(p) && !isBull(c) && (c.open ?? c.close) < (p.open ?? p.close) && bs / rng > 0.5) {
            patterns.push({ idx: i, type: 'Bearish Kicker', bullish: false, color: '#e879f9', emoji: '🦵⬇' });
        }

        // ── 3-candle patterns ──
        if (i >= 2) {
            const pp = candles[i - 2];

            // ── Morning Doji Star ── (big red → doji → big green)
            if (!isBull(pp) && bodySize(pp) / range(pp) > 0.4 &&
                bodySize(p) / range(p) < 0.1 &&
                isBull(c) && bs / rng > 0.4) {
                patterns.push({ idx: i, type: 'Morning Doji Star', bullish: true, color: '#facc15', emoji: '🌟⬆' });
            }

            // ── Evening Doji Star ── (big green → doji → big red)
            if (isBull(pp) && bodySize(pp) / range(pp) > 0.4 &&
                bodySize(p) / range(p) < 0.1 &&
                !isBull(c) && bs / rng > 0.4) {
                patterns.push({ idx: i, type: 'Evening Doji Star', bullish: false, color: '#fb923c', emoji: '🌟⬇' });
            }

            // ── Bullish Abandoned Baby ── (red → gap down doji → gap up green)
            if (!isBull(pp) && bodySize(p) / range(p) < 0.1 &&
                p.high < pp.low && c.low > p.high && isBull(c)) {
                patterns.push({ idx: i, type: 'Bullish Abandoned Baby', bullish: true, color: '#2dd4bf', emoji: '👶⬆' });
            }

            // ── Bearish Abandoned Baby ── (green → gap up doji → gap down red)
            if (isBull(pp) && bodySize(p) / range(p) < 0.1 &&
                p.low > pp.high && c.high < p.low && !isBull(c)) {
                patterns.push({ idx: i, type: 'Bearish Abandoned Baby', bullish: false, color: '#f472b6', emoji: '👶⬇' });
            }

            // ── Three White Soldiers ── (3 consecutive strong green candles)
            if (isBull(pp) && isBull(p) && isBull(c) &&
                bodySize(pp) / range(pp) > 0.5 && bodySize(p) / range(p) > 0.5 && bs / rng > 0.5 &&
                p.close > pp.close && c.close > p.close) {
                patterns.push({ idx: i, type: 'Three White Soldiers', bullish: true, color: '#10b981', emoji: '💂💂💂' });
            }

            // ── Three Black Crows ── (3 consecutive strong red candles)
            if (!isBull(pp) && !isBull(p) && !isBull(c) &&
                bodySize(pp) / range(pp) > 0.5 && bodySize(p) / range(p) > 0.5 && bs / rng > 0.5 &&
                p.close < pp.close && c.close < p.close) {
                patterns.push({ idx: i, type: 'Three Black Crows', bullish: false, color: '#dc2626', emoji: '🐦‍⬛🐦‍⬛🐦‍⬛' });
            }

            // ── Three Inside Up ── (bearish → bullish harami → green close above first)
            if (!isBull(pp) && isBull(p) && bodySize(p) < bodySize(pp) &&
                p.close < (pp.open ?? pp.close) && p.close > pp.close &&
                isBull(c) && c.close > (pp.open ?? pp.close)) {
                patterns.push({ idx: i, type: 'Three Inside Up', bullish: true, color: '#059669', emoji: '📈📈📈' });
            }

            // ── Three Inside Down ── (bullish → bearish harami → red close below first)
            if (isBull(pp) && !isBull(p) && bodySize(p) < bodySize(pp) &&
                p.close > (pp.open ?? pp.close) && p.close < pp.close &&
                !isBull(c) && c.close < (pp.open ?? pp.close)) {
                patterns.push({ idx: i, type: 'Three Inside Down', bullish: false, color: '#b91c1c', emoji: '📉📉📉' });
            }

            // ── Three Outside Up ── (bullish engulfing → green continuation)
            if (!isBull(pp) && isBull(p) && bodySize(p) > bodySize(pp) &&
                p.close > (pp.open ?? pp.close) && (p.open ?? p.close) < pp.close &&
                isBull(c) && c.close > p.close) {
                patterns.push({ idx: i, type: 'Three Outside Up', bullish: true, color: '#047857', emoji: '🔼🔼🔼' });
            }

            // ── Three Outside Down ── (bearish engulfing → red continuation)
            if (isBull(pp) && !isBull(p) && bodySize(p) > bodySize(pp) &&
                p.close < (pp.open ?? pp.close) && (p.open ?? p.close) > pp.close &&
                !isBull(c) && c.close < p.close) {
                patterns.push({ idx: i, type: 'Three Outside Down', bullish: false, color: '#991b1b', emoji: '🔽🔽🔽' });
            }

            // ── Three Line Strike (Bullish) ── (3 reds then 1 engulfing green)
            if (i >= 3) {
                const ppp = candles[i - 3];
                if (!isBull(ppp) && !isBull(pp) && !isBull(p) &&
                    isBull(c) && c.close > (ppp.open ?? ppp.close) && (c.open ?? c.close) < p.close) {
                    patterns.push({ idx: i, type: 'Three Line Strike', bullish: true, color: '#14b8a6', emoji: '⚡⚡⚡' });
                }
            }

            // ── Three Line Strike (Bearish) ── (3 greens then 1 engulfing red)
            if (i >= 3) {
                const ppp = candles[i - 3];
                if (isBull(ppp) && isBull(pp) && isBull(p) &&
                    !isBull(c) && c.close < (ppp.open ?? ppp.close) && (c.open ?? c.close) > p.close) {
                    patterns.push({ idx: i, type: 'Three Line Strike', bullish: false, color: '#e11d48', emoji: '⚡⚡⚡' });
                }
            }
        }
    }

    return patterns;
}

// ─── Pattern Descriptions (for guide) ───────────────────────────────────────
const PATTERN_GUIDE = [
    {
        name: 'Hammer', emoji: '🔨', color: '#22c55e', signal: 'Bullish Reversal',
        visual: 'Small body at the top, long lower wick (2x+ body), little/no upper wick.',
        meaning: 'Price fell sharply during the session but buyers pushed it back up near the open. Shows strong buying interest at lower levels.',
        action: 'Look for confirmation with a green candle next day. Entry above hammer high, stop-loss below hammer low.',
    },
    {
        name: 'Inverted Hammer', emoji: '⬆🔨', color: '#86efac', signal: 'Bullish Reversal',
        visual: 'Small body at the bottom, long upper wick (2x+ body), little/no lower wick.',
        meaning: 'Buyers tried to push price up but sellers pulled it back. However, it signals potential buying pressure emerging.',
        action: 'Needs next-day bullish confirmation to be reliable. More powerful at support levels.',
    },
    {
        name: 'Shooting Star', emoji: '💫', color: '#ef4444', signal: 'Bearish Reversal',
        visual: 'Same shape as inverted hammer but appears after an uptrend. Long upper wick, small body at bottom.',
        meaning: 'Buyers pushed price up but sellers overwhelmed them by close. Exhaustion signal at the top.',
        action: 'Sell/short if next candle confirms with a close below shooting star body. Stop-loss above the high.',
    },
    {
        name: 'Hanging Man', emoji: '🪢', color: '#f97316', signal: 'Bearish Reversal',
        visual: 'Same shape as hammer but appears at the top of an uptrend. Long lower wick, small body at top.',
        meaning: 'Despite recovery, the long lower wick shows increasing selling pressure. Warning that the uptrend may be ending.',
        action: 'Wait for bearish confirmation next day. More reliable at resistance levels.',
    },
    {
        name: 'Bullish Engulfing', emoji: '🟢', color: '#22c55e', signal: 'Bullish Reversal',
        visual: 'A large green candle that completely covers (engulfs) the previous red candle\'s body.',
        meaning: 'Buyers completely overwhelmed sellers. The bigger the green candle relative to the red one, the stronger the signal.',
        action: 'Enter long above the engulfing candle\'s high. Stop-loss below the engulfing candle\'s low. Very reliable at support.',
    },
    {
        name: 'Bearish Engulfing', emoji: '🔴', color: '#ef4444', signal: 'Bearish Reversal',
        visual: 'A large red candle that completely covers (engulfs) the previous green candle\'s body.',
        meaning: 'Sellers completely overwhelmed buyers. Strong signal that a top has formed.',
        action: 'Enter short/sell below the engulfing candle\'s low. Stop-loss above the high. Very reliable at resistance.',
    },
    {
        name: 'Doji', emoji: '✚', color: '#f59e0b', signal: 'Indecision / Reversal',
        visual: 'Open and close are nearly identical (cross-shaped or plus-shaped candle).',
        meaning: 'Perfect balance between buyers and sellers — market is undecided. At trend extremes, it can signal reversal.',
        action: 'Never trade a Doji alone. Wait for the next candle to confirm direction. More significant after strong trends.',
    },
    {
        name: 'Tweezer Bottom', emoji: '🔄⬆', color: '#06b6d4', signal: 'Bullish Reversal',
        visual: 'Two consecutive candles with matching lows. First is red, second is green.',
        meaning: 'Price tested the same support level twice and held — double rejection of lower prices.',
        action: 'Buy above the second candle\'s high. Strong signal at known support levels.',
    },
    {
        name: 'Tweezer Top', emoji: '🔄⬇', color: '#f472b6', signal: 'Bearish Reversal',
        visual: 'Two consecutive candles with matching highs. First is green, second is red.',
        meaning: 'Price tested the same resistance level twice and failed — double rejection of higher prices.',
        action: 'Sell below the second candle\'s low. Strong signal at known resistance levels.',
    },
    {
        name: 'Morning Star', emoji: '⭐⬆', color: '#fbbf24', signal: 'Bullish Reversal (Strong)',
        visual: '3-candle pattern: Big red → Small body (star) → Big green. The star gaps below.',
        meaning: 'Classic bottom pattern. The red candle shows selling, the star shows exhaustion, and the green candle confirms buyers have taken over.',
        action: 'One of the most reliable patterns. Enter on the third candle with stop-loss below the star. Target: size of the first red candle.',
    },
    {
        name: 'Evening Star', emoji: '⭐⬇', color: '#f87171', signal: 'Bearish Reversal (Strong)',
        visual: '3-candle pattern: Big green → Small body (star) → Big red. The star gaps above.',
        meaning: 'Classic top pattern. The green candle shows buying, the star shows exhaustion, and the red candle confirms sellers have taken over.',
        action: 'Very reliable. Sell on the third candle with stop-loss above the star. Target: size of the first green candle.',
    },
    {
        name: 'Spinning Top', emoji: '🌀', color: '#94a3b8', signal: 'Indecision',
        visual: 'Small body with nearly equal upper and lower wicks.',
        meaning: 'Both buyers and sellers were active but neither won. Market is undecided — potential trend pause or reversal.',
        action: 'Similar to Doji — wait for confirmation. Multiple spinning tops in a row suggest consolidation before a breakout.',
    },
    {
        name: 'Marubozu', emoji: '💪', color: '#818cf8', signal: 'Strong Momentum',
        visual: 'Full-body candle with almost no wicks. Green = bullish, Red = bearish.',
        meaning: 'One side had complete control from open to close. Extremely strong momentum signal.',
        action: 'Bullish Marubozu = strong buy momentum, consider entering. Bearish Marubozu = strong sell momentum, consider exiting.',
    },
    {
        name: 'Dragonfly Doji', emoji: '🜸', color: '#34d399', signal: 'Bullish Reversal',
        visual: 'Doji with a very long lower wick and almost no upper wick. Body at the top.',
        meaning: 'Sellers pushed price far down, but buyers pushed it all the way back up. Strong rejection of lower prices.',
        action: 'Bullish reversal when at support. Enter long on next green candle confirmation.',
    },
    {
        name: 'Gravestone Doji', emoji: '🪦', color: '#fb7185', signal: 'Bearish Reversal',
        visual: 'Doji with a very long upper wick and almost no lower wick. Body at the bottom.',
        meaning: 'Buyers pushed price up, but sellers brought it all the way back down. Strong rejection of higher prices.',
        action: 'Bearish reversal when at resistance. Confirm with next red candle.',
    },
    {
        name: 'Bullish Harami', emoji: '🤰⬆', color: '#4ade80', signal: 'Bullish Reversal',
        visual: 'Small green candle contained entirely within the previous large red candle\'s body.',
        meaning: 'Selling pressure is slowing. The small candle "pregnant" inside the larger one shows momentum loss.',
        action: 'Wait for confirmation with the next green candle. More reliable at support levels.',
    },
    {
        name: 'Bearish Harami', emoji: '🤰⬇', color: '#f87171', signal: 'Bearish Reversal',
        visual: 'Small red candle contained entirely within the previous large green candle\'s body.',
        meaning: 'Buying pressure is slowing. The small candle shows the uptrend may be losing steam.',
        action: 'Wait for confirmation with the next red candle. More reliable at resistance levels.',
    },
    {
        name: 'Piercing Line', emoji: '⚡⬆', color: '#38bdf8', signal: 'Bullish Reversal',
        visual: 'Green candle opens below previous red candle\'s low, then closes above the midpoint of the red body.',
        meaning: 'Strong buying came in from low levels, recovering more than half the previous loss.',
        action: 'Enter long above the green candle\'s high. Stop-loss below its low.',
    },
    {
        name: 'Dark Cloud Cover', emoji: '☁⬇', color: '#a855f7', signal: 'Bearish Reversal',
        visual: 'Red candle opens above previous green candle\'s high, then closes below the midpoint of the green body.',
        meaning: 'Strong selling after a gap up — bears overpowered bulls and erased more than half the gains.',
        action: 'Sell below the red candle\'s low. Stop-loss above its high.',
    },
    {
        name: 'Bullish Kicker', emoji: '🦵⬆', color: '#22d3ee', signal: 'Bullish Reversal (Very Strong)',
        visual: 'After a red candle, a strong green candle opens with a gap up above the previous open.',
        meaning: 'Complete sentiment reversal. One of the strongest reversal signals in candlestick analysis.',
        action: 'Immediate buy signal. Very reliable. Stop-loss below the green candle\'s low.',
    },
    {
        name: 'Bearish Kicker', emoji: '🦵⬇', color: '#e879f9', signal: 'Bearish Reversal (Very Strong)',
        visual: 'After a green candle, a strong red candle opens with a gap down below the previous open.',
        meaning: 'Complete sentiment reversal. One of the strongest bearish signals available.',
        action: 'Immediate sell/exit signal. Very reliable. Stop-loss above the red candle\'s high.',
    },
    {
        name: 'Morning Doji Star', emoji: '🌟⬆', color: '#facc15', signal: 'Bullish Reversal (Strong)',
        visual: '3-candle pattern: Big red → Doji (cross) → Big green. The Doji gaps below.',
        meaning: 'Like Morning Star but even more powerful. The Doji shows complete indecision before the reversal.',
        action: 'Stronger than regular Morning Star. Enter on third candle, stop below the Doji.',
    },
    {
        name: 'Evening Doji Star', emoji: '🌟⬇', color: '#fb923c', signal: 'Bearish Reversal (Strong)',
        visual: '3-candle pattern: Big green → Doji (cross) → Big red. The Doji gaps above.',
        meaning: 'Like Evening Star but more powerful. The Doji at the top signals exhaustion.',
        action: 'Stronger than regular Evening Star. Sell on third candle, stop above the Doji.',
    },
    {
        name: 'Bullish Abandoned Baby', emoji: '👶⬆', color: '#2dd4bf', signal: 'Bullish Reversal (Rare & Strong)',
        visual: '3-candle: Red → gap down Doji → gap up Green. The Doji is isolated by gaps on both sides.',
        meaning: 'Extremely rare and powerful. The isolated Doji shows a complete shift from selling to buying.',
        action: 'Very high reliability. Enter long immediately on the third candle.',
    },
    {
        name: 'Bearish Abandoned Baby', emoji: '👶⬇', color: '#f472b6', signal: 'Bearish Reversal (Rare & Strong)',
        visual: '3-candle: Green → gap up Doji → gap down Red. The Doji is isolated by gaps on both sides.',
        meaning: 'Extremely rare and powerful. Complete shift from buying to selling.',
        action: 'Very high reliability. Sell/exit immediately on the third candle.',
    },
    {
        name: 'Three White Soldiers', emoji: '💂💂💂', color: '#10b981', signal: 'Bullish Continuation (Strong)',
        visual: 'Three consecutive strong green candles, each closing higher and opening within the previous body.',
        meaning: 'Sustained buying momentum over 3 sessions. Very bullish — indicates strong demand.',
        action: 'Strong buy signal. Enter with trend. Stop-loss below the first soldier\'s low.',
    },
    {
        name: 'Three Black Crows', emoji: '🐦‍⬛🐦‍⬛🐦‍⬛', color: '#dc2626', signal: 'Bearish Continuation (Strong)',
        visual: 'Three consecutive strong red candles, each closing lower and opening within the previous body.',
        meaning: 'Sustained selling pressure over 3 sessions. Very bearish — indicates strong supply.',
        action: 'Strong sell signal. Exit longs. Stop-loss above the first crow\'s high.',
    },
    {
        name: 'Three Inside Up', emoji: '📈📈📈', color: '#059669', signal: 'Bullish Reversal',
        visual: 'Bearish candle → smaller bullish harami → green candle closes above the first candle.',
        meaning: 'Confirms the harami pattern. The third candle proves buyers have taken control.',
        action: 'More reliable than a standalone harami. Enter above the third candle\'s high.',
    },
    {
        name: 'Three Inside Down', emoji: '📉📉📉', color: '#b91c1c', signal: 'Bearish Reversal',
        visual: 'Bullish candle → smaller bearish harami → red candle closes below the first candle.',
        meaning: 'Confirms the bearish harami. The third candle proves sellers have taken control.',
        action: 'More reliable than a standalone harami. Sell below the third candle\'s low.',
    },
    {
        name: 'Three Outside Up', emoji: '🔼🔼🔼', color: '#047857', signal: 'Bullish Reversal',
        visual: 'Bearish candle → bullish engulfing → green continuation candle.',
        meaning: 'Confirms the bullish engulfing pattern. The third candle validates the reversal.',
        action: 'Strong confirmed reversal. Enter on third candle with stop below the engulfing low.',
    },
    {
        name: 'Three Outside Down', emoji: '🔽🔽🔽', color: '#991b1b', signal: 'Bearish Reversal',
        visual: 'Bullish candle → bearish engulfing → red continuation candle.',
        meaning: 'Confirms the bearish engulfing pattern. The third candle validates the reversal.',
        action: 'Strong confirmed reversal. Sell on third candle with stop above the engulfing high.',
    },
    {
        name: 'Three Line Strike', emoji: '⚡⚡⚡', color: '#14b8a6', signal: 'Reversal (Context-dependent)',
        visual: '3 candles in one direction, then 1 large candle in the opposite direction that engulfs all three.',
        meaning: 'The single large candle reverses the entire move of the previous 3 sessions. Shows extreme shift in momentum.',
        action: 'Bullish strike: buy on the engulfing green candle. Bearish strike: sell on the engulfing red candle.',
    },
];

// ─── SVG helpers ─────────────────────────────────────────────────────────────
function makePolyline(arr, xFor, yFor) {
    return arr.map((v, i) => v != null ? `${xFor(i).toFixed(1)},${yFor(v).toFixed(1)}` : null)
        .filter(Boolean).join(' ');
}

function Badge({ label, color = '#22c55e', small = false }) {
    const bg = color + '22';
    return (
        <span style={{ color, background: bg, border: `1px solid ${color}55` }}
            className={`inline-flex items-center rounded-full font-semibold ${small ? 'text-[10px] px-2 py-0.5' : 'text-xs px-2.5 py-1'}`}>
            {label}
        </span>
    );
}

// ─── Main Component ─────────────────────────────────────────────────────────
export default function CandlestickPatterns() {
    const { symbol } = useParams();
    const navigate = useNavigate();
    const upperSymbol = symbol?.toUpperCase() || 'RELIANCE';

    const [range, setRange] = useState('3M');
    const [candles, setCandles] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [hover, setHover] = useState(null);
    const [selectedPattern, setSelectedPattern] = useState(null);
    const [showAnnotations, setShowAnnotations] = useState(true);
    const svgRef = useRef(null);

    useEffect(() => {
        let cancelled = false;
        const rangeObj = CHART_RANGES.find(r => r.label === range) || CHART_RANGES[2];
        setLoading(true);
        setError(null);
        setHover(null);
        fetch(`/api/chart-candles?symbol=${encodeURIComponent(upperSymbol)}&exchange=NSE&range=${rangeObj.range}`)
            .then(r => r.json())
            .then(d => {
                if (cancelled) return;
                if (d.success && d.candles?.length > 3) setCandles(d.candles);
                else setError(d.error || 'No candle data returned');
            })
            .catch(e => { if (!cancelled) setError(e.message); })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, [range, upperSymbol]);

    const computed = useMemo(() => {
        if (candles.length < 5) return null;
        const patterns = detectCandlePatterns(candles);

        // Summary counts
        const typeCounts = {};
        for (const p of patterns) {
            typeCounts[p.type] = (typeCounts[p.type] || 0) + 1;
        }
        const bullishCount = patterns.filter(p => p.bullish === true).length;
        const bearishCount = patterns.filter(p => p.bullish === false).length;
        const neutralCount = patterns.filter(p => p.bullish === null).length;

        return { patterns, typeCounts, bullishCount, bearishCount, neutralCount };
    }, [candles]);

    // SVG coordinate helpers
    const { xFor, yFor } = useMemo(() => {
        if (!candles.length) return {};
        const n = candles.length;
        const allPrices = candles.flatMap(c => [c.open, c.high, c.low, c.close]).filter(Boolean);
        const minP = Math.min(...allPrices);
        const maxP = Math.max(...allPrices);
        const prRange = maxP - minP || 1;
        const pad = prRange * 0.08;

        const plotW = W - PAD.left - PAD.right;
        const plotH = CH - PAD.top - PAD.bottom;
        const xFor = i => PAD.left + (i / Math.max(n - 1, 1)) * plotW;
        const yFor = p => PAD.top + (1 - (p - minP + pad) / (prRange + 2 * pad)) * plotH;

        return { xFor, yFor };
    }, [candles]);

    const handleMouseMove = e => {
        if (!svgRef.current || !candles.length) return;
        const rect = svgRef.current.getBoundingClientRect();
        const rawX = (e.clientX - rect.left) / rect.width * W;
        const idx = Math.round((rawX - PAD.left) / (W - PAD.left - PAD.right) * (candles.length - 1));
        const i = Math.max(0, Math.min(candles.length - 1, idx));
        setHover({ i, x: xFor(i) });
    };

    const is1D = range === '1W';
    const fmtTs = ts => is1D
        ? new Date(ts).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
        : new Date(ts).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    const fmtP = p => p >= 1000 ? `₹${(p / 1000).toFixed(1)}k` : `₹${p?.toFixed(1)}`;

    const candleBodyW = Math.max(2, Math.min(10, (W - PAD.left - PAD.right) / Math.max(candles.length, 1) * 0.55));

    const labelIdxs = candles.length
        ? [0, Math.floor(candles.length * 0.25), Math.floor(candles.length * 0.5),
            Math.floor(candles.length * 0.75), candles.length - 1]
        : [];

    // Filter patterns to only show unique types per nearby region
    const visiblePatterns = computed?.patterns || [];

    return (
        <div className="min-h-screen pb-12 bg-bg-primary">
            {/* Header */}
            <header className="sticky top-0 z-40 bg-bg-primary/90 backdrop-blur-xl border-b border-border">
                <div className="max-w-screen-2xl mx-auto px-6 py-3 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                        <button onClick={() => navigate(`/stock/${upperSymbol}/technical`)}
                            className="p-2 hover:bg-bg-card rounded-lg transition-colors">
                            <ArrowLeft className="w-5 h-5 text-text-secondary" />
                        </button>
                        <div>
                            <h1 className="text-base font-bold text-text-highlight flex items-center gap-2">
                                <Flame className="w-4 h-4 text-accent-yellow" />
                                {upperSymbol} — Candlestick Patterns
                            </h1>
                            <p className="text-xs text-text-muted">Detected patterns drawn on {range} chart</p>
                        </div>
                    </div>
                    <div className="flex items-center gap-1">
                        {CHART_RANGES.map(r => (
                            <button key={r.label} onClick={() => setRange(r.label)}
                                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-all ${range === r.label
                                    ? 'bg-accent-yellow/20 text-accent-yellow border border-accent-yellow/40'
                                    : 'text-text-muted hover:text-text-secondary hover:bg-bg-card-hover'}`}>
                                {r.label}
                            </button>
                        ))}
                    </div>
                </div>
            </header>

            <div className="max-w-screen-2xl mx-auto px-4 pt-4 space-y-4">

                {/* Loading / Error */}
                {loading && (
                    <div className="flex items-center justify-center py-24 gap-3 text-text-muted">
                        <Loader2 className="w-5 h-5 animate-spin text-accent-yellow" />
                        <span className="text-sm">Detecting patterns on {range} candles for {upperSymbol}…</span>
                    </div>
                )}
                {!loading && error && (
                    <div className="flex items-center justify-center py-16 gap-3 text-accent-red">
                        <AlertTriangle className="w-5 h-5" />
                        <span className="text-sm">{error}</span>
                    </div>
                )}

                {!loading && !error && computed && (
                    <>
                        {/* ── Summary Stats ── */}
                        <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
                            className="flex flex-wrap items-center gap-3">
                            <span className="text-sm font-bold text-text-highlight">
                                {computed.patterns.length} patterns detected
                            </span>
                            <Badge label={`${computed.bullishCount} Bullish`} color="#22c55e" small />
                            <Badge label={`${computed.bearishCount} Bearish`} color="#ef4444" small />
                            <Badge label={`${computed.neutralCount} Neutral`} color="#f59e0b" small />

                            {/* Pattern type filter pills */}
                            <div className="ml-auto flex flex-wrap gap-1">
                                <button
                                    onClick={() => setShowAnnotations(prev => !prev)}
                                    className={`px-3 py-0.5 rounded-full text-[10px] font-semibold transition-all ${showAnnotations && selectedPattern === null
                                        ? 'bg-accent-yellow/20 text-accent-yellow border border-accent-yellow/40'
                                        : 'text-text-muted border border-border hover:bg-bg-card-hover'
                                        }`}>
                                    All
                                </button>
                                {Object.entries(computed.typeCounts).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([type, count]) => (
                                    <button key={type}
                                        onClick={() => {
                                            const isDeselecting = selectedPattern === type;
                                            if (isDeselecting) setShowAnnotations(false);
                                            else setShowAnnotations(true);
                                            setSelectedPattern(isDeselecting ? null : type);
                                        }}
                                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold transition-all ${showAnnotations && selectedPattern === type
                                            ? 'bg-accent-yellow/20 text-accent-yellow border border-accent-yellow/40'
                                            : 'text-text-muted border border-border hover:bg-bg-card-hover'
                                            }`}>
                                        {type} ({count})
                                    </button>
                                ))}
                            </div>
                        </motion.div>

                        {/* ── Chart with pattern annotations ── */}
                        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
                            className="glass-card p-3 overflow-x-auto">
                            <svg ref={svgRef}
                                viewBox={`0 0 ${W} ${CH + PAD.bottom}`}
                                className="w-full cursor-crosshair select-none"
                                style={{ minWidth: 600 }}
                                onMouseMove={handleMouseMove}
                                onMouseLeave={() => setHover(null)}
                            >
                                {/* Background */}
                                <rect x={PAD.left} y={PAD.top} width={W - PAD.left - PAD.right}
                                    height={CH - PAD.top - PAD.bottom} fill="#ffffff04" rx="2" />

                                {/* Y-axis price labels + grid */}
                                {[0, 0.25, 0.5, 0.75, 1].map(t => {
                                    const allP = candles.flatMap(c => [c.high, c.low]);
                                    const mn = Math.min(...allP), mx = Math.max(...allP);
                                    const p = mn + (mx - mn) * (1 - t);
                                    const yv = yFor(p);
                                    return (
                                        <g key={t}>
                                            <line x1={PAD.left} x2={W - PAD.right} y1={yv} y2={yv} stroke="#ffffff0e" strokeWidth="1" />
                                            <text x={PAD.left - 6} y={yv + 4} textAnchor="end" fontSize="10" fill="#555">{fmtP(p)}</text>
                                            <text x={W - PAD.right + 6} y={yv + 4} textAnchor="start" fontSize="10" fill="#555">{fmtP(p)}</text>
                                        </g>
                                    );
                                })}

                                {/* X-axis labels */}
                                {labelIdxs.map((idx, i) => (
                                    candles[idx] && (
                                        <text key={i} x={xFor(idx)} y={CH + 16} textAnchor="middle" fontSize="9" fill="#444">
                                            {fmtTs(candles[idx].ts)}
                                        </text>
                                    )
                                ))}

                                {/* Vertical grid */}
                                {labelIdxs.map((idx, i) => (
                                    <line key={i} x1={xFor(idx)} x2={xFor(idx)}
                                        y1={PAD.top} y2={CH - PAD.bottom}
                                        stroke="#ffffff07" strokeWidth="1" />
                                ))}

                                {/* ── Candlesticks ── */}
                                {candles.map((c, i) => {
                                    const open = c.open ?? c.close;
                                    const high = c.high ?? c.close;
                                    const low = c.low ?? c.close;
                                    const bull = c.close >= open;
                                    const col = bull ? '#22c55e' : '#ef4444';
                                    const cx = xFor(i);
                                    const bodyTop = yFor(Math.max(c.close, open));
                                    const bodyH = Math.max(1, yFor(Math.min(c.close, open)) - bodyTop);

                                    // Check if this candle has a pattern
                                    const hasPattern = visiblePatterns.some(p =>
                                        p.idx === i && (!selectedPattern || p.type === selectedPattern)
                                    );

                                    return (
                                        <g key={i}>
                                            {/* Highlight background for candles with patterns */}
                                            {showAnnotations && hasPattern && (
                                                <rect x={cx - candleBodyW * 1.5} y={PAD.top}
                                                    width={candleBodyW * 3} height={CH - PAD.top - PAD.bottom}
                                                    fill="#f59e0b" fillOpacity="0.06" />
                                            )}
                                            <line x1={cx} x2={cx} y1={yFor(high)} y2={yFor(low)}
                                                stroke={col} strokeWidth="1" strokeOpacity="0.7" />
                                            <rect x={cx - candleBodyW / 2} y={bodyTop}
                                                width={candleBodyW} height={bodyH}
                                                fill={col} fillOpacity={bull ? 0.8 : 0.95} rx="0.5" />
                                        </g>
                                    );
                                })}

                                {/* ── Pattern Markers (drawn ON the chart) ── */}
                                {showAnnotations && visiblePatterns
                                    .filter(p => !selectedPattern || p.type === selectedPattern)
                                    .map((p, pi) => {
                                        const c = candles[p.idx];
                                        if (!c) return null;
                                        const cx = xFor(p.idx);
                                        const isAbove = p.bullish === false || p.bullish === null;
                                        const markerY = isAbove
                                            ? yFor(c.high) - 14
                                            : yFor(c.low) + 14;

                                        return (
                                            <g key={pi}>
                                                {/* Connecting line from marker to candle */}
                                                <line x1={cx} x2={cx}
                                                    y1={isAbove ? yFor(c.high) - 3 : yFor(c.low) + 3}
                                                    y2={markerY}
                                                    stroke={p.color} strokeWidth="1" strokeOpacity="0.5"
                                                    strokeDasharray="2,2" />

                                                {/* Pattern marker dot */}
                                                <circle cx={cx} cy={markerY} r="4"
                                                    fill={p.color} fillOpacity="0.9"
                                                    stroke="#0d1017" strokeWidth="1" />

                                                {/* Pattern label (only show if enough space) */}
                                                {candles.length < 100 && (
                                                    <text x={cx} y={markerY + (isAbove ? -8 : 12)}
                                                        textAnchor="middle" fontSize="7"
                                                        fill={p.color} fontWeight="bold" opacity="0.8">
                                                        {p.type.length > 10 ? p.type.split(' ')[0] : p.type}
                                                    </text>
                                                )}
                                            </g>
                                        );
                                    })}

                                {/* ── Hover crosshair + tooltip ── */}
                                {hover && candles[hover.i] && (() => {
                                    const c = candles[hover.i];
                                    const open = c.open ?? c.close;
                                    const bull = c.close >= open;
                                    const col = bull ? '#22c55e' : '#ef4444';
                                    const hoverPatterns = visiblePatterns.filter(p => p.idx === hover.i);
                                    const tipW = 165, tipH = 70 + hoverPatterns.length * 14;
                                    const tipX = hover.x > W * 0.65 ? hover.x - tipW - 10 : hover.x + 10;
                                    return (
                                        <g>
                                            <line x1={hover.x} x2={hover.x} y1={PAD.top}
                                                y2={CH - PAD.bottom}
                                                stroke="#ffffff22" strokeWidth="1" strokeDasharray="4,3" />
                                            <circle cx={hover.x} cy={yFor(c.close)} r="3.5"
                                                fill={col} stroke="#fff" strokeWidth="1.2" />
                                            <g transform={`translate(${tipX},${PAD.top + 4})`}>
                                                <rect rx="6" width={tipW} height={tipH}
                                                    fill="#0d1017" stroke={col} strokeWidth="1" strokeOpacity="0.7" />
                                                <text x="9" y="14" fontSize="9" fill="#666">{fmtTs(c.ts)}</text>
                                                <text x="9" y="28" fontSize="11" fontWeight="bold" fill={col}>
                                                    {bull ? '▲' : '▼'} ₹{c.close.toFixed(2)}
                                                </text>
                                                <text x="9" y="42" fontSize="9" fill="#888">
                                                    O {open.toFixed(1)}  H {(c.high ?? c.close).toFixed(1)}
                                                </text>
                                                <text x="9" y="55" fontSize="9" fill="#888">
                                                    L {(c.low ?? c.close).toFixed(1)}
                                                    {c.volume ? `  V ${(c.volume / 1e5).toFixed(1)}L` : ''}
                                                </text>
                                                {hoverPatterns.map((hp, hi) => (
                                                    <text key={hi} x="9" y={68 + hi * 14} fontSize="9" fill={hp.color} fontWeight="bold">
                                                        {hp.emoji} {hp.type}
                                                    </text>
                                                ))}
                                            </g>
                                        </g>
                                    );
                                })()}
                            </svg>

                            {/* Legend */}
                            <div className="flex flex-wrap items-center gap-2 mt-2 px-2 text-xs text-text-muted">
                                <span className="font-medium text-text-secondary mr-1">Legend:</span>
                                <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#22c55e]" /> Bullish</span>
                                <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#ef4444]" /> Bearish</span>
                                <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#f59e0b]" /> Neutral</span>
                                <span className="text-text-muted ml-2">• Dots mark pattern locations • Hover for details</span>
                            </div>
                        </motion.div>

                        {/* ── Detected Patterns Timeline ── */}
                        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}
                            className="glass-card p-5">
                            <h3 className="text-sm font-bold text-text-highlight mb-4 flex items-center gap-2">
                                <Activity className="w-4 h-4 text-accent-yellow" />
                                Detected Patterns — By Date
                                <span className="text-[10px] text-text-muted font-normal ml-1">
                                    ({visiblePatterns.filter(p => !selectedPattern || p.type === selectedPattern).length} total)
                                </span>
                            </h3>
                            <div className="space-y-2 max-h-72 overflow-y-auto pr-2">
                                {visiblePatterns
                                    .filter(p => !selectedPattern || p.type === selectedPattern)
                                    .slice()
                                    .reverse()
                                    .map((p, i) => {
                                        const c = candles[p.idx];
                                        if (!c) return null;
                                        return (
                                            <div key={i}
                                                className="flex items-center gap-3 p-2.5 rounded-lg bg-bg-card-hover hover:bg-bg-primary/50 transition-colors group cursor-pointer"
                                                onMouseEnter={() => setHover({ i: p.idx, x: xFor(p.idx) })}
                                            >
                                                <span className="text-lg flex-shrink-0">{p.emoji}</span>
                                                <div className="flex-1 min-w-0">
                                                    <div className="flex items-center gap-2">
                                                        <span className="text-xs font-bold" style={{ color: p.color }}>{p.type}</span>
                                                        <Badge label={p.bullish === true ? 'Bullish' : p.bullish === false ? 'Bearish' : 'Neutral'}
                                                            color={p.bullish === true ? '#22c55e' : p.bullish === false ? '#ef4444' : '#f59e0b'} small />
                                                    </div>
                                                    <p className="text-[10px] text-text-muted mt-0.5">
                                                        {fmtTs(c.ts)} · ₹{c.close.toFixed(2)}
                                                        {c.volume ? ` · Vol: ${(c.volume / 1e5).toFixed(1)}L` : ''}
                                                    </p>
                                                </div>
                                                <span className="text-xs font-semibold" style={{ color: p.color }}>
                                                    ₹{c.close.toFixed(2)}
                                                </span>
                                            </div>
                                        );
                                    })}
                                {visiblePatterns.filter(p => !selectedPattern || p.type === selectedPattern).length === 0 && (
                                    <p className="text-xs text-text-muted text-center py-4">No patterns detected for current filter</p>
                                )}
                            </div>
                        </motion.div>

                        {/* ── Pattern Guide ── */}
                        <PatternGuide />
                    </>
                )}
            </div>
            <PageFooter />
        </div>
    );
}

// ─── Pattern Guide (always shown) ───────────────────────────────────────────
function PatternGuide() {
    const [open, setOpen] = useState(true);

    return (
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}
            className="glass-card">
            <button
                onClick={() => setOpen(p => !p)}
                className="w-full flex items-center justify-between p-5 text-left"
            >
                <h3 className="text-sm font-bold text-text-highlight flex items-center gap-2">
                    <Info className="w-4 h-4 text-accent-yellow" />
                    📖 Candlestick Patterns Guide
                    <span className="text-[10px] text-text-muted font-normal ml-1">— What each pattern means & how to trade it</span>
                </h3>
                {open ? <ChevronUp className="w-4 h-4 text-text-muted" /> : <ChevronDown className="w-4 h-4 text-text-muted" />}
            </button>

            {open && (
                <div className="px-5 pb-5 space-y-3">
                    {PATTERN_GUIDE.map((p, i) => (
                        <div key={i} className="rounded-xl bg-bg-card-hover p-4 border-l-4" style={{ borderColor: p.color }}>
                            <div className="flex items-center gap-2 mb-2">
                                <span className="text-lg">{p.emoji}</span>
                                <h4 className="text-sm font-bold" style={{ color: p.color }}>{p.name}</h4>
                                <Badge label={p.signal} color={p.color} small />
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                                <div>
                                    <p className="text-text-muted font-semibold uppercase tracking-wider mb-1">What it looks like</p>
                                    <p className="text-text-secondary leading-relaxed">{p.visual}</p>
                                </div>
                                <div>
                                    <p className="text-text-muted font-semibold uppercase tracking-wider mb-1">What it means</p>
                                    <p className="text-text-secondary leading-relaxed">{p.meaning}</p>
                                </div>
                                <div>
                                    <p className="text-text-muted font-semibold uppercase tracking-wider mb-1">How to trade</p>
                                    <p className="text-text-secondary leading-relaxed">{p.action}</p>
                                </div>
                            </div>
                        </div>
                    ))}
                    <div className="rounded-2xl bg-gradient-to-r from-accent-yellow/10 to-accent-cyan/10 border border-accent-yellow/30 p-6 mt-6 text-center">
                        <p className="text-lg text-text-highlight font-bold leading-relaxed">
                            💡 No single pattern guarantees a move. Always combine with volume, trend, and support/resistance levels.
                        </p>
                        <p className="text-sm text-text-secondary mt-2 font-medium">⚠️ This is educational content, not financial advice.</p>
                    </div>
                </div>
            )}
        </motion.div>
    );
}
