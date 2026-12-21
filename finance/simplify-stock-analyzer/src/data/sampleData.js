/**
 * Sample data for demo/development purposes.
 * In production, this will be replaced with live Groww MCP calls.
 */

export const sampleFundamentalData = {
    'RELIANCE': {
        companyName: 'Reliance Industries Ltd.',
        symbol: 'RELIANCE',
        exchange: 'NSE',
        sector: 'Oil & Gas / Conglomerate',
        stats: {
            marketCap: '₹18,86,836Cr',
            roe: '9.47',
            pbRatio: 2.15,
            peRatio: 19.3,
            epsTtm: 72.25,
            dividendYieldInPercent: '0.39',
            industryPe: 15.74,
            bookValue: 648.28,
            debtToEquity: 0.43,
            faceValue: 10,
            returnOnAssets: 3.72,
            operatingProfitMargin: 18.27,
            netProfitMargin: 6.66,
            currentRatio: 1.39,
            evToEbitda: 10.87,
            priceToSales: 1.84,
            pegRatio: -0.51,
            roic: 9.75,
        }
    },
    'TCS': {
        companyName: 'Tata Consultancy Services Ltd.',
        symbol: 'TCS',
        exchange: 'NSE',
        sector: 'Information Technology',
        stats: {
            marketCap: '₹13,45,000Cr',
            roe: '49.8',
            pbRatio: 14.5,
            peRatio: 28.5,
            epsTtm: 131.2,
            dividendYieldInPercent: '1.5',
            industryPe: 30.2,
            bookValue: 258.4,
            debtToEquity: 0.08,
            faceValue: 1,
            returnOnAssets: 22.3,
            operatingProfitMargin: 24.5,
            netProfitMargin: 18.9,
            currentRatio: 2.8,
            evToEbitda: 22.1,
            priceToSales: 7.2,
            pegRatio: 2.8,
            roic: 56.2,
        }
    },
    'HDFCBANK': {
        companyName: 'HDFC Bank Ltd.',
        symbol: 'HDFCBANK',
        exchange: 'NSE',
        sector: 'Banking',
        stats: {
            marketCap: '₹14,22,000Cr',
            roe: '16.8',
            pbRatio: 2.9,
            peRatio: 20.5,
            epsTtm: 92.3,
            dividendYieldInPercent: '1.1',
            industryPe: 15.2,
            bookValue: 653.1,
            debtToEquity: 1.2,
            faceValue: 1,
            returnOnAssets: 1.9,
            operatingProfitMargin: 42.1,
            netProfitMargin: 24.8,
            currentRatio: 1.1,
            evToEbitda: 12.4,
            priceToSales: 5.1,
            pegRatio: 1.3,
            roic: 12.8,
        }
    }
};

export const sampleTechnicalData = {
    'RELIANCE': [
        { timestamp: '2026-02-23', close: 1428.0, sma_20: 1442, ema_20: 1440, rsi_14: 38.5, 'macd_12_26_9': -12.5, 'macd_signal_12_26_9': -8.2, 'macd_histogram_12_26_9': -4.3, 'bb_upper_20_2.0': 1490, 'bb_middle_20_2.0': 1442, 'bb_lower_20_2.0': 1394, 'st_direction_10_3.0': -1.0, adx_14: 28.5, volume: 7758856, vwap: 1426 },
        { timestamp: '2026-02-24', close: 1428.8, sma_20: 1438, ema_20: 1436, rsi_14: 39.1, 'macd_12_26_9': -11.8, 'macd_signal_12_26_9': -8.9, 'macd_histogram_12_26_9': -2.9, 'bb_upper_20_2.0': 1488, 'bb_middle_20_2.0': 1438, 'bb_lower_20_2.0': 1388, 'st_direction_10_3.0': -1.0, adx_14: 27.2, volume: 12529409, vwap: 1424 },
        { timestamp: '2026-02-25', close: 1398.5, sma_20: 1435, ema_20: 1432, rsi_14: 32.4, 'macd_12_26_9': -15.2, 'macd_signal_12_26_9': -10.1, 'macd_histogram_12_26_9': -5.1, 'bb_upper_20_2.0': 1485, 'bb_middle_20_2.0': 1435, 'bb_lower_20_2.0': 1385, 'st_direction_10_3.0': -1.0, adx_14: 30.1, volume: 10728792, vwap: 1415 },
        { timestamp: '2026-02-26', close: 1406.8, sma_20: 1432, ema_20: 1428, rsi_14: 34.8, 'macd_12_26_9': -14.1, 'macd_signal_12_26_9': -10.9, 'macd_histogram_12_26_9': -3.2, 'bb_upper_20_2.0': 1482, 'bb_middle_20_2.0': 1432, 'bb_lower_20_2.0': 1382, 'st_direction_10_3.0': -1.0, adx_14: 29.4, volume: 16683858, vwap: 1403 },
        { timestamp: '2026-02-27', close: 1393.9, sma_20: 1428, ema_20: 1424, rsi_14: 30.2, 'macd_12_26_9': -16.8, 'macd_signal_12_26_9': -12.1, 'macd_histogram_12_26_9': -4.7, 'bb_upper_20_2.0': 1478, 'bb_middle_20_2.0': 1428, 'bb_lower_20_2.0': 1378, 'st_direction_10_3.0': -1.0, adx_14: 31.2, volume: 12031440, vwap: 1397 },
    ],
};

export const samplePatternData = {
    'RELIANCE': [
        { timestamp: '2026-02-19', patterns: 'Engulfing, Tweezer, Momentum' },
        { timestamp: '2026-02-20', patterns: 'Tweezer' },
        { timestamp: '2026-02-25', patterns: 'Engulfing, Momentum' },
        { timestamp: '2026-02-26', patterns: 'Tweezer' },
        { timestamp: '2026-02-27', patterns: 'Tweezer' },
    ],
};

export const sampleMarketMovers = {
    gainers: [
        { symbol: 'BHARTIARTL', name: 'Bharti Airtel', ltp: 1620.5, change: 3.2 },
        { symbol: 'LTIM', name: 'LTIMindtree', ltp: 4890.3, change: 2.8 },
        { symbol: 'WIPRO', name: 'Wipro', ltp: 295.6, change: 2.5 },
    ],
    losers: [
        { symbol: 'ADANIENT', name: 'Adani Enterprises', ltp: 2150.4, change: -4.1 },
        { symbol: 'TATAMOTORS', name: 'Tata Motors', ltp: 428.9, change: -3.6 },
        { symbol: 'RELIANCE', name: 'Reliance Industries', ltp: 1393.9, change: -0.9 },
    ],
    volumeShockers: [
        { symbol: 'ZOMATO', name: 'Zomato', ltp: 210.4, change: 5.2, volume: '12.3Cr' },
        { symbol: 'IRFC', name: 'IRFC', ltp: 89.5, change: -1.8, volume: '8.7Cr' },
    ],
};
