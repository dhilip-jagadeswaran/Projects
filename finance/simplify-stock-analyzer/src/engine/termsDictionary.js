/**
 * Terms Dictionary — The Learning Layer
 * Every financial term with definition + why it matters for your money.
 */
const termsDictionary = {
    // === Valuation Metrics ===
    pe_ratio: {
        term: 'P/E Ratio',
        definition: 'Price-to-Earnings Ratio. The stock price divided by earnings per share.',
        whyItMatters: 'Shows how much you pay for every ₹1 of profit. A lower P/E might mean the stock is undervalued; a higher P/E means investors expect high growth.',
        category: 'Valuation'
    },
    pb_ratio: {
        term: 'P/B Ratio',
        definition: 'Price-to-Book Ratio. The stock price divided by the book value per share.',
        whyItMatters: 'Tells you if you are overpaying for the company\'s hard assets. Below 1 might mean a bargain, above 3 is usually expensive.',
        category: 'Valuation'
    },
    peg_ratio: {
        term: 'PEG Ratio',
        definition: 'Price/Earnings-to-Growth. P/E divided by earnings growth rate.',
        whyItMatters: 'Adjusts the P/E for growth. PEG under 1 = potentially undervalued. PEG over 2 = you might be overpaying even for the growth.',
        category: 'Valuation'
    },
    ev_ebitda: {
        term: 'EV/EBITDA',
        definition: 'Enterprise Value to EBITDA. Values the entire business including debt.',
        whyItMatters: 'The go-to metric for comparing companies regardless of how they are financed. Lower is better. Below 10 is usually reasonable.',
        category: 'Valuation'
    },
    market_cap: {
        term: 'Market Cap',
        definition: 'Total market value of all outstanding shares.',
        whyItMatters: 'Tells you the size of the company. Large-cap (>₹20,000Cr) = stable but slower growth. Small-cap (<₹5,000Cr) = higher risk but potential for big returns.',
        category: 'Valuation'
    },
    price_to_sales: {
        term: 'Price/Sales',
        definition: 'Stock price divided by revenue per share.',
        whyItMatters: 'Useful for companies that are not yet profitable. Lower means you are paying less for each rupee of sales.',
        category: 'Valuation'
    },

    // === Profitability ===
    roe: {
        term: 'ROE (Return on Equity)',
        definition: 'Net income divided by shareholders\' equity.',
        whyItMatters: 'Measures how efficiently management uses your money. ROE above 15% is generally excellent. Consistently high ROE = compounding machine.',
        category: 'Profitability'
    },
    roic: {
        term: 'ROIC (Return on Invested Capital)',
        definition: 'Operating profit divided by total invested capital.',
        whyItMatters: 'Shows if the company creates value above its cost of capital. ROIC > 12% usually means the business has a competitive advantage.',
        category: 'Profitability'
    },
    roa: {
        term: 'ROA (Return on Assets)',
        definition: 'Net income divided by total assets.',
        whyItMatters: 'Shows how efficiently all assets generate profit. Higher is better. Compare within the same industry.',
        category: 'Profitability'
    },
    eps: {
        term: 'EPS (Earnings Per Share)',
        definition: 'Company\'s profit divided by outstanding shares.',
        whyItMatters: 'Your slice of the profit pie. Growing EPS year over year is the most direct sign that you are getting richer as a shareholder.',
        category: 'Profitability'
    },
    net_profit_margin: {
        term: 'Net Profit Margin',
        definition: 'Percentage of revenue kept as profit after all expenses.',
        whyItMatters: 'Higher margins = more pricing power. If a company keeps 20 paisa per rupee of revenue, it can weather downturns better than one keeping 2 paisa.',
        category: 'Profitability'
    },
    operating_margin: {
        term: 'Operating Profit Margin',
        definition: 'Operating profit as a percentage of revenue.',
        whyItMatters: 'Shows how efficiently the core business runs, stripping out taxes and interest. Expanding margins = improving efficiency.',
        category: 'Profitability'
    },

    // === Safety / Financial Health ===
    debt_to_equity: {
        term: 'Debt-to-Equity Ratio',
        definition: 'Total debt divided by shareholders\' equity.',
        whyItMatters: 'Measures how much the company relies on borrowed money. Below 0.5 = fortress balance sheet. Above 2 = risky, especially during rate hikes.',
        category: 'Safety'
    },
    current_ratio: {
        term: 'Current Ratio',
        definition: 'Current assets divided by current liabilities.',
        whyItMatters: 'Can the company pay its bills over the next 12 months? Above 1.5 = comfortable. Below 1 = potential cash crunch.',
        category: 'Safety'
    },
    interest_coverage: {
        term: 'Interest Coverage Ratio',
        definition: 'Operating profit divided by interest expenses.',
        whyItMatters: 'If below 3, the company barely earns enough to pay its loan interest — a major red flag.',
        category: 'Safety'
    },
    dividend_yield: {
        term: 'Dividend Yield',
        definition: 'Annual dividend per share divided by the stock price, in percentage.',
        whyItMatters: 'The passive income you earn just by holding the stock. Above 3% is usually attractive for income investors.',
        category: 'Safety'
    },

    // === Technical Indicators ===
    rsi: {
        term: 'RSI (Relative Strength Index)',
        definition: 'Momentum indicator measuring speed of price changes, on a scale of 0-100.',
        whyItMatters: 'Above 70 = overbought (might fall). Below 30 = oversold (might bounce). Between 40-60 = neutral zone.',
        category: 'Technical'
    },
    macd: {
        term: 'MACD',
        definition: 'Moving Average Convergence Divergence. Difference between two exponential moving averages.',
        whyItMatters: 'When MACD crosses above the signal line = bullish momentum. Below = bearish. The histogram shows strength of the move.',
        category: 'Technical'
    },
    sma: {
        term: 'SMA (Simple Moving Average)',
        definition: 'Average closing price over a set number of days.',
        whyItMatters: 'Price above 200-day SMA = long-term uptrend. Price below = downtrend. The 50-day crossing above 200-day is called a "Golden Cross" (bullish).',
        category: 'Technical'
    },
    ema: {
        term: 'EMA (Exponential Moving Average)',
        definition: 'Like SMA but gives more weight to recent prices.',
        whyItMatters: 'Reacts faster to price changes than SMA. Traders use it for short-term trend detection.',
        category: 'Technical'
    },
    bollinger_bands: {
        term: 'Bollinger Bands',
        definition: 'A moving average with two bands plotted at 2 standard deviations above and below.',
        whyItMatters: 'When bands squeeze tight = a big move is coming. Price touching the lower band often signals oversold conditions.',
        category: 'Technical'
    },
    supertrend: {
        term: 'SuperTrend',
        definition: 'A trend-following indicator that uses ATR (volatility) to determine trend direction.',
        whyItMatters: 'Green SuperTrend = uptrend (buy signal). Red = downtrend (sell signal). Simple and effective for trend trading.',
        category: 'Technical'
    },
    adx: {
        term: 'ADX (Average Directional Index)',
        definition: 'Measures the strength of a trend, regardless of direction, on a scale of 0-100.',
        whyItMatters: 'ADX above 25 = strong trend (follow it). Below 20 = no clear trend (stay cautious). It does NOT tell you direction, only strength.',
        category: 'Technical'
    },
    vwap: {
        term: 'VWAP (Volume Weighted Avg Price)',
        definition: 'Average price weighted by volume throughout the day.',
        whyItMatters: 'Institutional traders use this as a benchmark. Price above VWAP = bullish bias. Below = bearish bias.',
        category: 'Technical'
    },
    volume: {
        term: 'Volume',
        definition: 'Number of shares traded in a given period.',
        whyItMatters: 'High volume confirms a price move is real. A breakout on low volume is untrustworthy; on high volume, it\'s powerful.',
        category: 'Technical'
    },
    support: {
        term: 'Support Level',
        definition: 'A price level where buying interest is strong enough to prevent further decline.',
        whyItMatters: 'Acts as a "floor". If price bounces off support multiple times, it\'s a strong zone. If it breaks, expect a bigger drop.',
        category: 'Technical'
    },
    resistance: {
        term: 'Resistance Level',
        definition: 'A price level where selling pressure prevents the price from rising further.',
        whyItMatters: 'Acts as a "ceiling". A breakout above resistance on high volume is one of the strongest buy signals in trading.',
        category: 'Technical'
    },

    // === Chart Patterns ===
    engulfing: {
        term: 'Engulfing Pattern',
        definition: 'A candlestick pattern where a large candle completely engulfs the previous one.',
        whyItMatters: 'Bullish engulfing at support = strong reversal signal. Bearish engulfing at resistance = potential sell-off ahead.',
        category: 'Pattern'
    },
    tweezer: {
        term: 'Tweezer Pattern',
        definition: 'Two candles with matching highs (top) or lows (bottom), signaling indecision.',
        whyItMatters: 'Tweezer bottoms at support suggest the stock is finding a floor. Tweezer tops at resistance suggest a ceiling.',
        category: 'Pattern'
    },
    momentum: {
        term: 'Momentum Pattern',
        definition: 'A candle showing strong directional movement with high volume.',
        whyItMatters: 'Confirms strong buying or selling conviction. A momentum candle breaking resistance = powerful breakout.',
        category: 'Pattern'
    },

    // === Market Context ===
    pcr: {
        term: 'PCR (Put-Call Ratio)',
        definition: 'Ratio of put options traded vs call options traded.',
        whyItMatters: 'PCR above 1 = more puts (bearish sentiment). Below 0.7 = more calls (bullish). Extreme readings often signal reversals.',
        category: 'FnO'
    },
    open_interest: {
        term: 'Open Interest (OI)',
        definition: 'Total number of outstanding derivative contracts.',
        whyItMatters: 'Rising OI + rising price = fresh buying (bullish). Rising OI + falling price = fresh shorting (bearish).',
        category: 'FnO'
    },
    ltp: {
        term: 'LTP (Last Traded Price)',
        definition: 'The most recent price at which the stock was traded.',
        whyItMatters: 'The current market price. This is what you would approximately pay or receive if you trade right now.',
        category: 'General'
    },
    face_value: {
        term: 'Face Value',
        definition: 'The original value of the share as stated by the company.',
        whyItMatters: 'Used for calculating dividends and stock splits. A ₹10 face value stock paying ₹5 dividend = 50% on face value.',
        category: 'General'
    },
    book_value: {
        term: 'Book Value',
        definition: 'Company\'s total assets minus total liabilities, divided by number of shares.',
        whyItMatters: 'The theoretical liquidation value per share. If stock price is below book value, you may be getting assets at a discount.',
        category: 'General'
    },
};

export default termsDictionary;
