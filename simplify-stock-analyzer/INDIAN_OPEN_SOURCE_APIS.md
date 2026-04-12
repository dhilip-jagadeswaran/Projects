# Indian Open-Source APIs & Free Data Sources

A focused reference of **India-specific** open-source APIs, free-tier APIs, direct endpoints, open-source libraries, WebSocket feeds, RSS feeds, broker APIs, MCP servers, and government data sources for Indian stock market analysis.

> **Last Updated:** March 21, 2026
> **Scope:** Indian markets only — NSE, BSE, MCX, NCDEX, mutual funds, IPOs, ETFs, F&O, government/regulatory data
> **Total Entries:** 150+ Indian-specific APIs, libraries, endpoints, and data sources

---

## Table of Contents

1. [NSE India — Direct Endpoints](#1-nse-india--direct-endpoints)
2. [BSE India — Direct Endpoints](#2-bse-india--direct-endpoints)
3. [Indian Open-Source Libraries](#3-indian-open-source-libraries)
4. [Yahoo Finance for Indian Stocks](#4-yahoo-finance-for-indian-stocks)
5. [Indian Mutual Funds APIs](#5-indian-mutual-funds-apis)
6. [Indian ETF APIs](#6-indian-etf-apis)
7. [Indian IPO Data](#7-indian-ipo-data)
8. [Indian Broker APIs (Free Tier)](#8-indian-broker-apis-free-tier)
9. [Indian Broker WebSocket Streaming](#9-indian-broker-websocket-streaming)
10. [Indian News & Sentiment — RSS Feeds](#10-indian-news--sentiment--rss-feeds)
11. [Indian Government & Regulatory Data](#11-indian-government--regulatory-data)
12. [Indian Fintech Platforms — API Availability](#12-indian-fintech-platforms--api-availability)
13. [Indian Credit Rating Agencies](#13-indian-credit-rating-agencies)
14. [Indian Commodity Exchanges](#14-indian-commodity-exchanges)
15. [Indian Crypto Exchanges](#15-indian-crypto-exchanges)
16. [Depositories & RTAs (NSDL, CDSL, CAMS, KFintech)](#16-depositories--rtas-nsdl-cdsl-cams-kfintech)
17. [CAS / Portfolio Parsers](#17-cas--portfolio-parsers)
18. [MCP Servers for Indian Markets](#18-mcp-servers-for-indian-markets)
19. [Indian Company Data & Filings](#19-indian-company-data--filings)
20. [Alternative Data — Indian Economic Proxies](#20-alternative-data--indian-economic-proxies)
21. [Indian Market Screeners & Research Portals](#21-indian-market-screeners--research-portals)
22. [Quick Reference — Fastest Indian Endpoints](#22-quick-reference--fastest-indian-endpoints)
23. [Indian Broker API Comparison Matrix](#23-indian-broker-api-comparison-matrix)
24. [What Has NO Free API — Indian Dead Ends](#24-what-has-no-free-api--indian-dead-ends)
25. [INR Forex & Currency APIs](#25-inr-forex--currency-apis)

---

## 1. NSE India — Direct Endpoints

> **Base URL:** `https://www.nseindia.com`
> **Auth:** No API key. Requires session cookies — hit homepage first, use cookies for all subsequent calls.
> **Rate Limiting:** Aggressive. Server-side proxy mandatory. CORS blocked.
> **Headers Required:** `User-Agent` (modern browser string), `Accept`, `Referer`

### Cookie Initialization

```bash
# Step 1: Get cookies from homepage
curl -c nse_cookies.txt -H "User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36" \
  "https://www.nseindia.com"

# Step 2: Use cookies for all API calls
curl -b nse_cookies.txt -H "User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36" \
  "https://www.nseindia.com/api/quote-equity?symbol=RELIANCE"
```

### Equity Endpoints

| Endpoint | URL | Data Returned |
|:---|:---|:---|
| **Stock Quote** | `/api/quote-equity?symbol=RELIANCE` | Live price, OHLC, volume, delivery %, 52w range, market cap |
| **Trade Info** | `/api/quote-equity?symbol=RELIANCE&section=trade_info` | Market depth (5 levels), trade stats, delivery data |
| **Corporate Info** | `/api/quote-equity?symbol=RELIANCE&section=corp_info` | Board meetings, corporate actions, announcements |
| **Search/Autocomplete** | `/api/search/autocomplete?q=RELI` | Symbol search suggestions |
| **52-Week High/Low** | `/api/live-analysis-52-week-high-low?index=NIFTY%2050` | 52-week highs and lows |
| **Most Active** | `/api/live-analysis-most-active-securities?index=volume` | Most active by volume/value |

### Index Endpoints

| Endpoint | URL | Data Returned |
|:---|:---|:---|
| **All Indices** | `/api/allIndices` | All index values, changes, advances/declines |
| **Index Constituents** | `/api/equity-stockIndices?index=NIFTY%2050` | Specific index constituents + metrics |
| **Chart Data (Intraday)** | `/api/chart-databyindex?index=NIFTY%2050&indices=true` | Intraday chart data points |

### Market Status & Analysis

| Endpoint | URL | Data Returned |
|:---|:---|:---|
| **Market Status** | `/api/marketStatus` | Market open/closed/pre-open status |
| **Pre-Open Market** | `/api/market-data-pre-open?key=NIFTY` | Pre-open session data |
| **Gainers & Losers** | `/api/live-analysis-variations?index=gainers` | Top gainers/losers by index |
| **Market Turnover** | `/api/market-turnover` | Market-wide turnover data |
| **Holidays** | `/api/holiday-master?type=trading` | Trading holidays calendar |

### ETF Endpoints

| Endpoint | URL | Data Returned |
|:---|:---|:---|
| **All ETFs** | `/api/etf` | All ETF listings with NAV, volume, AUM |
| **ETF Quote** | `/api/quote-equity?symbol=NIFTYBEES` | ETF-specific quote |
| **iNAV** | `/api/etf-inav?isin=INF204KA1B64` | Intraday NAV for ETFs |

### F&O (Futures & Options) Endpoints

| Endpoint | URL | Data Returned |
|:---|:---|:---|
| **Option Chain (Equity)** | `/api/option-chain-equities?symbol=RELIANCE` | Full option chain with OI, volume, IV, Greeks |
| **Option Chain (Index)** | `/api/option-chain-indices?symbol=NIFTY` | Index option chain |
| **FO Bhavcopy** | `https://archives.nseindia.com/content/historical/DERIVATIVES/{YYYY}/{MON}/fo{DDMONYYYY}bhav.csv.zip` | F&O daily bhavcopy |

### Corporate & Institutional Data

| Endpoint | URL | Data Returned |
|:---|:---|:---|
| **FII/DII Activity** | `/api/fiidiiActivity` | FII and DII daily buy/sell data |
| **Insider Trading (PIT/SAST)** | `/api/corporates-pit?index=equities&from_date=01-01-2026&to_date=21-03-2026` | SAST/PIT insider trade disclosures |
| **Board Meetings** | `/api/corporate-board-meetings?index=equities` | Upcoming board meetings |
| **Corporate Actions** | `/api/corporates-corporateActions?index=equities` | Dividends, splits, bonuses |
| **Block Deals** | `/api/block-deal` | Block deal data |
| **Bulk Deals** | `/api/bulk-deal-data` | Bulk deal data |

### Historical Data (Archives)

| Endpoint | URL | Data Returned |
|:---|:---|:---|
| **Equity Bhavcopy** | `https://archives.nseindia.com/content/historical/EQUITIES/{YYYY}/{MON}/cm{DDMONYYYY}bhav.csv.zip` | Daily end-of-day CSV for all equities |
| **FO Bhavcopy** | `https://archives.nseindia.com/content/historical/DERIVATIVES/{YYYY}/{MON}/fo{DDMONYYYY}bhav.csv.zip` | Daily F&O settlement data |

---

## 2. BSE India — Direct Endpoints

> **Base URL:** `https://api.bseindia.com/BseIndiaAPI/api`
> **Auth:** No API key. Simpler than NSE — basic headers suffice.
> **Note:** Some endpoints use a session parameter (`Ession`, `GLession`) which can be any string.

| Endpoint | URL | Data Returned |
|:---|:---|:---|
| **Stock Quote** | `/getScripHeaderData/w?Ession=abcdef&scripcode=500325` | BSE quote — price, OHLC, volume |
| **Index Data (SENSEX)** | `/Aborad/w?GLession=abcdef&strType=&Group=S&flag=C` | SENSEX data |
| **Stock Search** | `/SuggestScrip/w?flag=suggest&val=RELI` | BSE search suggestions |
| **Corporate Actions** | `/CorporateAction/w?scripcode=500325` | BSE corporate actions |
| **Top Gainers** | `/MktRGainerLoser/w?GLession=abcdef&Type=Group&Group=A&indexcode=&orderby=pchange&order=desc` | BSE top gainers |
| **Top Losers** | `/MktRGainerLoser/w?GLession=abcdef&Type=Group&Group=A&indexcode=&orderby=pchange&order=asc` | BSE top losers |
| **Market Watch** | `/MarketWatch/w?GLession=abcdef&Group=A` | Market watch data |
| **Annual Reports** | `/AnnualReport/w?scripcode=500325` | Annual report links |
| **Board Meetings** | `/BoardMeeting/w?scripcode=500325` | Board meeting dates |
| **Bhavcopy** | `https://www.bseindia.com/download/BhavCopy/Equity/EQ_ISINCODE_{DDMMYY}.zip` | Daily bhavcopy |

---

## 3. Indian Open-Source Libraries

### Python Libraries

| Library | GitHub | Stars | Status | Description | Coverage |
|:---|:---|:---|:---|:---|:---|
| **jugaad-data** | [jugaad-py/jugaad-data](https://github.com/jugaad-py/jugaad-data) | 499+ | **Active** (v0.33.1, Mar 2026) | NSE/BSE live + historical data, F&O, bhavcopy, RBI reference rates. Built-in caching, CLI. **Best Indian library.** | NSE stocks, F&O, indices, RBI rates |
| **nsetools** | [vsjha18/nsetools](https://github.com/vsjha18/nsetools) | 500+ | Stale (2023) | Get live quotes, historical data from NSE | NSE live quotes, all indices |
| **nsepy** | [swapniljariwala/nsepy](https://github.com/swapniljariwala/nsepy) | 700+ | Stale (2021) | Historical NSE data including derivatives. Breaks periodically | NSE historical, derivatives |
| **nsepython** | [unofficed/nsepython](https://github.com/unofficed/nsepython) | 200+ | Active | Complete NSE data fetcher — full API coverage | NSE full API |
| **bsedata** | [sdrdis/bsedata](https://github.com/sdrdis/bsedata) | 100+ | Maintained | BSE stock data in Python | BSE quotes, top gainers/losers |
| **BseIndiaApi** | [cybercoder-naj/BseIndiaApi](https://github.com/cybercoder-naj/BseIndiaApi) | 62+ | Active | Python BSE India API — quotes, corporate actions, annual reports | BSE equities, indices, corporate data |
| **pynse** | [RuchiTanmay/pynse](https://github.com/RuchiTanmay/pynse) | 100+ | Maintained | Python NSE data library | NSE equity, derivatives |
| **mftool** | [NayakwadiS/mftool](https://github.com/NayakwadiS/mftool) | 229+ | Active | Indian MF data from AMFI — scheme codes, NAVs, historical NAV | All Indian MF NAVs |
| **CASParser** | [codereverser/casparser](https://github.com/codereverser/casparser) | 100+ | Active | Parse CAS PDF statements from NSDL/CDSL/CAMS/KFintech | Demat portfolio extraction |
| **Aio-Trader** | [BennyThadikaran/Aio-Trader](https://github.com/BennyThadikaran/Aio-Trader) | 30+ | Active | Async Indian broker API + WebSocket library. Unified interface | Multiple Indian broker WebSockets |
| **yfinance** (India) | [ranaroussi/yfinance](https://github.com/ranaroussi/yfinance) | 22.3k | **Active** (v0.2.54+) | Yahoo Finance — supports `.NS` (NSE) and `.BO` (BSE) suffixes | Indian stocks via `RELIANCE.NS` |
| **tvDatafeed** | [StreamAlpha/tvdatafeed](https://github.com/StreamAlpha/tvdatafeed) | 500+ | Active | TradingView data feed — NSE, BSE live charts | NSE, BSE via TradingView |
| **Indian-Stock-Market-API** | [0xramm/Indian-Stock-Market-API](https://github.com/0xramm/Indian-Stock-Market-API) | 51+ | Active | Free REST API for NSE/BSE via Yahoo Finance (Flask) | No auth, REST, JSON |
| **kiteconnect-python** | [zerodha/pykiteconnect](https://github.com/zerodha/pykiteconnect) | 900+ | Active | Official Zerodha Kite Connect Python client | Zerodha trading + data (**paid**) |
| **smartapi-python** | [angelone/smartapi-python](https://github.com/angelone/smartapi-python) | 300+ | Active | Angel One SmartAPI Python client | Angel One trading + data (free) |
| **akshare** | [akfamily/akshare](https://github.com/akfamily/akshare) | 17.5k | Active | Chinese/Asian financial data interface — supports BSE India | BSE India data, global markets |
| **pytrends** (India geo) | [GeneralMills/pytrends](https://github.com/GeneralMills/pytrends) | 3k+ | Active (v4.9.4) | Google Trends API — use `geo='IN'` for Indian market sentiment overlays | Indian search trends |

### JavaScript/Node.js Libraries

| Library | GitHub/NPM | Description | Status |
|:---|:---|:---|:---|
| **yahoo-finance2** | [gadicc/node-yahoo-finance2](https://github.com/gadicc/node-yahoo-finance2) | Node.js Yahoo Finance — quotes, charts, fundamentals. `.NS`/`.BO` suffixes for India. **Used in this project.** | Active, recommended |
| **nse-js** | npm: `nse-js` | Unofficial NSE India API wrapper for Node.js | Small |
| **indian-stock-exchange** | npm: `indian-stock-exchange` | NSE/BSE data for Node.js | Small, may be stale |
| **stock-nse-india** | npm: `stock-nse-india` | NSE India data fetcher for Node.js | Maintained |
| **bse-india-api** | npm: `bse-india-api` | BSE India data for Node.js | Small |
| **nse-data** | [ArunVenkata/nse-data](https://github.com/ArunVenkata/nse-data) | Node.js NSE data fetcher | Small (20+★) |

---

## 4. Yahoo Finance for Indian Stocks

> Yahoo Finance is a critical data source for Indian stocks. It provides OHLCV charts, fundamentals, and search with NO authentication required. **Already used in this project** via `server/proxy.js`.

### Indian Ticker Format

| Exchange | Suffix | Examples |
|:---|:---|:---|
| NSE | `.NS` | `RELIANCE.NS`, `TCS.NS`, `INFY.NS`, `HDFCBANK.NS` |
| BSE | `.BO` | `RELIANCE.BO`, `500325.BO` |

### Index Mapping (used in proxy.js)

| Indian Index | Yahoo Symbol |
|:---|:---|
| NIFTY 50 | `^NSEI` |
| SENSEX | `^BSESN` |
| NIFTY BANK | `^NSEBANK` |
| NIFTY IT | `^CNXIT` |
| NIFTY NEXT 50 | `^NSMIDCP` |

### Key Yahoo Finance Endpoints for Indian Stocks

| Endpoint | URL | Data |
|:---|:---|:---|
| **Quote** | `https://query1.finance.yahoo.com/v7/finance/quote?symbols=RELIANCE.NS` | Real-time quote (~15 min delay) |
| **Chart (Daily)** | `https://query1.finance.yahoo.com/v8/finance/chart/RELIANCE.NS?range=6mo&interval=1d` | OHLCV candle data |
| **Chart (Intraday)** | `https://query1.finance.yahoo.com/v8/finance/chart/RELIANCE.NS?range=1d&interval=1m` | 1-min intraday candles |
| **Batch Quotes** | `https://query1.finance.yahoo.com/v7/finance/quote?symbols=RELIANCE.NS,TCS.NS,INFY.NS` | Multiple stocks at once |
| **Search** | `https://query2.finance.yahoo.com/v1/finance/search?q=Reliance` | Ticker search |
| **Fundamentals** | `https://query2.finance.yahoo.com/v10/finance/quoteSummary/RELIANCE.NS?modules=financialData,defaultKeyStatistics` | Financial ratios, key stats |
| **Financial Statements** | `https://query2.finance.yahoo.com/v10/finance/quoteSummary/RELIANCE.NS?modules=incomeStatementHistory,balanceSheetHistory,cashflowStatementHistory` | Full P&L, balance sheet, cash flow |
| **ETF Holdings** | `https://query2.finance.yahoo.com/v10/finance/quoteSummary/NIFTYBEES.NS?modules=topHoldings` | ETF/MF top holdings |
| **Options Chain** | `https://query1.finance.yahoo.com/v7/finance/options/RELIANCE.NS` | Options chain |
| **Trending (India)** | `https://query1.finance.yahoo.com/v1/finance/trending/IN` | Trending tickers in India |
| **Spark (Mini Chart)** | `https://query1.finance.yahoo.com/v8/finance/spark?symbols=RELIANCE.NS&range=1d&interval=5m` | Lightweight chart data |
| **Recommendations** | `https://query2.finance.yahoo.com/v10/finance/quoteSummary/RELIANCE.NS?modules=recommendationTrend,upgradeDowngradeHistory` | Analyst recommendations |

### All v10 quoteSummary Modules

```
assetProfile, balanceSheetHistory, balanceSheetHistoryQuarterly,
calendarEvents, cashflowStatementHistory, cashflowStatementHistoryQuarterly,
defaultKeyStatistics, earnings, earningsHistory, earningsTrend,
esgScores, financialData, fundOwnership, incomeStatementHistory,
incomeStatementHistoryQuarterly, indexTrend, industryTrend,
insiderHolders, insiderTransactions, institutionOwnership,
majorHoldersBreakdown, netSharePurchaseActivity, price,
quoteType, recommendationTrend, secFilings, sectorTrend,
summaryDetail, summaryProfile, topHoldings, upgradeDowngradeHistory
```

---

## 5. Indian Mutual Funds APIs

| API | URL | Auth | Free Tier | Data |
|:---|:---|:---|:---|:---|
| **MFAPI.in** | [mfapi.in](https://www.mfapi.in/) | **None** | **Unlimited** | All Indian MF NAVs, historical data, scheme info. REST JSON API. Best free MF data source. |
| **AMFI India (NAV text)** | `https://www.amfiindia.com/spages/NAVAll.txt` | **None** | **Unlimited** | Daily NAV of ALL mutual funds (plain text, ~15k schemes). Always available. |
| **AMFI NAV History** | `https://portal.amfiindia.com/DownloadNAVHistoryReport_Po.aspx?frmdt=01-Jan-2026&todt=21-Mar-2026` | **None** | **Unlimited** | Historical NAV download by date range |
| **mftool** (Python) | [NayakwadiS/mftool](https://github.com/NayakwadiS/mftool) | **None** | **Unlimited** (scrapes AMFI) | All MF scheme codes, NAVs, historical data. `pip install mftool` |
| **Kuvera** | [kuvera.in](https://kuvera.in/) | None (web) | Web scraping | MF data, returns, portfolio tracking |
| **Groww MF** | [groww.in/mutual-funds](https://groww.in/mutual-funds) | None (web) | Web scraping | MF data, returns, comparisons |
| **Value Research** | [valueresearchonline.com](https://www.valueresearchonline.com/) | None (web) | Web scraping | MF ratings, analysis, comparison |
| **Morning Star India** | [morningstar.in](https://www.morningstar.in/) | None (web) | Web scraping | MF ratings, analysis |
| **RapidAPI — Latest MF NAV** | [rapidapi.com](https://rapidapi.com/suneetk92/api/latest-mutual-fund-nav/) | API Key | 500/month | Indian MF NAVs |

### MFAPI.in Usage Examples

```bash
# Get all scheme codes
curl "https://api.mfapi.in/mf"

# Get latest NAV for a scheme
curl "https://api.mfapi.in/mf/119551"

# Get historical NAV
curl "https://api.mfapi.in/mf/119551?date=2026-01-01"

# Search schemes
curl "https://api.mfapi.in/mf/search?q=nifty+50+index"
```

---

## 6. Indian ETF APIs

| API | URL | Auth | Data |
|:---|:---|:---|:---|
| **NSE ETF Endpoint** | `https://www.nseindia.com/api/etf` | Cookies | All NSE-listed ETFs — NAV, AUM, volume, 52w range |
| **NSE iNAV** | `https://www.nseindia.com/api/etf-inav?isin=INF204KA1B64` | Cookies | Intraday NAV for ETFs |
| **Yahoo Finance ETF** | `https://query1.finance.yahoo.com/v10/finance/quoteSummary/NIFTYBEES.NS?modules=topHoldings,price,summaryDetail` | None | ETF holdings, NAV, performance |
| **NSE ETF Quote** | `https://www.nseindia.com/api/quote-equity?symbol=NIFTYBEES` | Cookies | ETF-specific quote data |

---

## 7. Indian IPO Data

| API | URL | Auth | Data |
|:---|:---|:---|:---|
| **NSE Forthcoming IPOs** | `https://www.nseindia.com/market-data/all-upcoming-issues-ipo` | None (web) | NSE upcoming IPO list |
| **SEBI IPO Filings** | `https://www.sebi.gov.in/sebiweb/other/OtherAction.do?doRecognisedFpi=yes&intmId=35` | None (web) | SEBI registered IPO filings |
| **Investorgain** | [investorgain.com](https://www.investorgain.com/report/ipo-performance-tracker/1) | None (web) | Indian IPO tracker, subscription status, listing gains |
| **Chittorgarh IPO** | [chittorgarh.com/ipo](https://www.chittorgarh.com/ipo/ipo-dashboard/33/) | None (web) | Indian IPO dashboard — subscription, GMP, allotment |
| **IPO Watch** | [ipowatch.in](https://ipowatch.in/) | None (web) | Indian IPO GMP, subscription status |
| **Groww MCP** (IPO) | Internal (this project) | Admin | IPO data via Groww MCP server. **Already integrated.** |

---

## 8. Indian Broker APIs (Free Tier)

> All Indian brokers except Zerodha offer **free API access** with a demat account. No subscription fees for data APIs.

| Broker | API Docs | Auth | Free? | Key Features |
|:---|:---|:---|:---|:---|
| **Angel One SmartAPI** | [smartapi.angelone.in](https://smartapi.angelone.in/docs) | API Key (free) | ✅ Free | Quotes, historical, orders, portfolio, **free WebSocket streaming**, option chain, market depth. Well-documented. |
| **Upstox** | [upstox.com/developer/api](https://upstox.com/developer/api-documentation/) | API Key (free) | ✅ Free | Quotes, historical, orders, portfolio, WebSocket (Protobuf binary). All NSE/BSE segments. |
| **Dhan** | [dhanhq.co/docs](https://dhanhq.co/docs/v2/) | API Key (free) | ✅ Free | Market data, orders, portfolio, **WebSocket** (100 instruments free, full market depth), historical data (tick-by-tick for 5 days), option chain, expired options data. Rate limits: 10 orders/sec, 5 data/sec, 100k data calls/day |
| **Fyers** | [myapi.fyers.in/docs](https://myapi.fyers.in/docs/) | API Key (free) | ✅ Free | Quotes, historical, orders, WebSocket. All NSE/BSE, MCX. |
| **Shoonya (Finvasia)** | [shoonya.com](https://www.shoonya.com/) | API Key (free) | ✅ Free (**zero brokerage**) | Full trading + data API. WebSocket for all instruments. NorenAPI-based. |
| **Flattrade** | [flattrade.in](https://flattrade.in/) | API Key (free) | ✅ Free | Trading + data API. NorenAPI-based WebSocket. |
| **Alice Blue** | [v2api.aliceblueonline.com](https://v2api.aliceblueonline.com/) | API Key (free) | ✅ Free | Trading + data API. Ant WebSocket. |
| **5Paisa** | [5paisa.com/developerapi](https://www.5paisa.com/developerapi) | API Key (free) | ✅ Free | Quotes, orders, portfolio. SDK WebSocket. |
| **IIFL Markets** | [iiflsecurities.com](https://www.iiflsecurities.com/) | API Key | Limited | Trading API |
| **Zerodha Kite Connect** | [kite.trade/docs](https://kite.trade/docs/connect/v3/) | API Key (**paid**) | ❌ **₹2,000/month** | Streaming quotes, historical, orders, portfolio. **Only paid Indian broker API.** |

---

## 9. Indian Broker WebSocket Streaming

> All Indian broker WebSockets require a demat account but are **FREE** (except Zerodha ₹2,000/month). This is the **#1 recommended addition** for this project — currently the app only polls for price updates.

| Broker | WebSocket URL | Auth | Instruments | Protocol | Latency | Best For |
|:---|:---|:---|:---|:---|:---|:---|
| **Dhan** | `wss://api-feed.dhan.co` | Access Token | 100 instruments (free), full (paid) | Binary (Protobuf) | **~50ms** | Best latency, easiest integration |
| **Upstox** | `wss://api.upstox.com/v2/feed/market-data-feed` | OAuth2 + Token | All NSE/BSE segments | Protobuf binary | ~100ms | All instruments, Protobuf |
| **Fyers** | `wss://api-t1.fyers.in/socket/v3` | App ID + Token | All NSE/BSE, MCX | JSON | ~150ms | MCX coverage |
| **Angel One** | Via SmartAPI WebSocket | API Key + JWT | All NSE/BSE, MCX | Binary | ~200ms | Well-documented |
| **Shoonya** | Via NorenAPI WebSocket | Access Token | All NSE/BSE, MCX, CDS | JSON | ~200ms | Zero brokerage, all instruments |
| **Flattrade** | Via NorenAPI WebSocket | Access Token | All NSE/BSE, MCX | JSON | ~200ms | NorenAPI compatible |
| **Alice Blue** | Via Ant WebSocket | API Key + Token | All NSE/BSE, MCX | JSON | ~200ms | Ant framework |
| **5Paisa** | Via 5Paisa SDK | API Key + Token | All NSE/BSE, MCX | JSON | ~300ms | SDK-based |
| **Zerodha** | `wss://ws.kite.trade/` | API Key + Token | All NSE/BSE, MCX | Binary | **~50ms** | Best but **PAID** |

> **Recommendation for this project:** Start with **Dhan** (fastest free, 100 instruments) or **Shoonya** (truly free, all instruments, zero brokerage). Use **Aio-Trader** library for a unified interface across multiple brokers.

### Node.js WebSocket Example (Upstox)

```javascript
const WebSocket = require('ws');

const ws = new WebSocket('wss://api.upstox.com/v2/feed/market-data-feed', {
  headers: { 'Authorization': `Bearer ${accessToken}` }
});

ws.on('open', () => {
  ws.send(JSON.stringify({
    guid: "unique-id",
    method: "sub",
    data: { mode: "full", instrumentKeys: ["NSE_EQ|INE002A01018"] }  // RELIANCE
  }));
});

ws.on('message', (data) => {
  const decoded = MarketDataFeed.decode(new Uint8Array(data));
  console.log(decoded);  // { ltp, open, high, low, close, volume, oi, ... }
});
```

---

## 10. Indian News & Sentiment — RSS Feeds

> RSS feeds require **no auth**, return XML, and are always available. **Google News RSS is already used** in this project.

### Financial News RSS Feeds

| Feed | URL | Data |
|:---|:---|:---|
| **Google News — Stock** | `https://news.google.com/rss/search?q=RELIANCE+NSE+stock&hl=en-IN&gl=IN&ceid=IN:en` | Stock-specific news (**used in this project**) |
| **Google News — Market** | `https://news.google.com/rss/search?q=Indian+stock+market&hl=en-IN&gl=IN&ceid=IN:en` | Indian market news |
| **Moneycontrol RSS** | `https://www.moneycontrol.com/rss/MCtopnews.xml` | Top financial news |
| **Economic Times RSS** | `https://economictimes.indiatimes.com/rssfeedstopstories.cms` | Business/market news |
| **Livemint RSS** | `https://www.livemint.com/rss/markets` | Market news |
| **Business Standard RSS** | `https://www.business-standard.com/rss/markets-106.rss` | Market news |
| **NDTV Profit RSS** | `https://feeds.feedburner.com/ndtvprofit-latest` | Business news |
| **Financial Express RSS** | `https://www.financialexpress.com/market/feed/` | Market feed |
| **Bloomberg Quint (NDTV Profit)** | `https://www.ndtvprofit.com/rss` | Indian business news |
| **Yahoo Finance RSS** | `https://feeds.finance.yahoo.com/rss/2.0/headline?s=RELIANCE.NS&region=IN&lang=en-IN` | Stock-specific Yahoo news |
| **SEBI RSS** | `https://www.sebi.gov.in/sebi_data/RSSFeeds/RSSFeed.xml` | Regulatory circulars, press releases, orders |

### Indian Reddit Communities (Sentiment via Reddit API)

| Subreddit | Members | Use Case |
|:---|:---|:---|
| **r/IndianStreetBets** | 400k+ | Meme-heavy, retail sentiment, IPO hype |
| **r/IndiaInvestments** | 300k+ | Serious investment discussion |
| **r/IndianStockMarket** | 100k+ | Stock-specific discussions |
| **r/DalalStreetBets** | 50k+ | Options/F&O discussion |

> **Libraries:** Python `praw`, Node.js `snoowrap`. Reddit API free: 60 calls/min.

---

## 11. Indian Government & Regulatory Data

### RBI (Reserve Bank of India)

| Source | URL | Auth | Access Method | Data |
|:---|:---|:---|:---|:---|
| **RBI DBIE** | [dbie.rbi.org.in](https://dbie.rbi.org.in/) | None | Form-based portal (scraping required) | Repo rate, CRR, SLR, forex reserves, money supply, WPI, credit growth, monetary aggregates |
| **RBI Weekly Statistical Supplement** | [rbi.org.in/scripts/WSSView.aspx](https://www.rbi.org.in/scripts/WSSView.aspx) | None | HTML/PDF scraping | Weekly money market, forex, government securities |
| **RBI Handbook of Statistics** | [rbi.org.in](https://www.rbi.org.in/scripts/AnnualPublications.aspx?head=Handbook%20of%20Statistics%20on%20Indian%20Economy) | None | PDF/Excel download | Annual economic statistics |
| **RBI via jugaad-data** | PyPI: `jugaad-data` | None | Python library (**recommended**) | RBI reference rates (USD/INR, EUR/INR, GBP/INR, JPY/INR), historical from 2000+ |
| **RBI Press Releases** | [rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx](https://www.rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx) | None | RSS/HTML scraping | Monetary policy decisions, circulars |

> **Key insight:** RBI has NO REST API. Best programmatic access: **jugaad-data** for exchange rates, web scraping for DBIE.

### SEBI (Securities and Exchange Board of India)

| Source | URL | Auth | Access Method | Data |
|:---|:---|:---|:---|:---|
| **SEBI Data Portal** | [sebi.gov.in/statistics](https://www.sebi.gov.in/statistics.html) | None | HTML/PDF/Excel download | FPI flows, MF statistics, trading volumes, registered intermediaries |
| **SEBI RSS Feed** | `https://www.sebi.gov.in/sebi_data/RSSFeeds/RSSFeed.xml` | None | RSS (XML) | Circulars, press releases, orders |
| **SEBI SCORES** | [scores.sebi.gov.in](https://scores.sebi.gov.in/) | None | Web portal | Investor complaints data |
| **SEBI FPI Register** | [sebi.gov.in/fpi](https://www.sebi.gov.in/sebiweb/other/OtherAction.do?doRecognisedFpi=yes&intmId=14) | None | Web download | Registered FPIs list |

### data.gov.in (India Open Government Data)

| Detail | Value |
|:---|:---|
| **URL** | [data.gov.in](https://data.gov.in/) |
| **Auth** | API Key (free registration) |
| **Free Tier** | Unlimited API calls |
| **API Format** | REST JSON — `https://api.data.gov.in/resource/{resource_id}?api-key={key}&format=json` |
| **Total Datasets** | 4,000+ datasets |
| **Financial Data** | CPI, WPI, IIP, agricultural commodity prices, import/export stats, employment, infrastructure |

### Other Government Sources

| Source | URL | Auth | Data |
|:---|:---|:---|:---|
| **MOSPI** | [mospi.gov.in](https://mospi.gov.in/) | None | GDP, IIP, CPI (PDF/Excel only, NO API) |
| **MCA** | [mca.gov.in](https://www.mca.gov.in/) | Login required | Company filings, annual returns (NO public API) |
| **DGFT** | [dgft.gov.in](https://www.dgft.gov.in/) | None | Import/export trade data by HS code |
| **Commerce Ministry Trade** | [tradestat.commerce.gov.in](https://tradestat.commerce.gov.in/) | None | Detailed India trade statistics |
| **NSE Archives** | [archives.nseindia.com](https://archives.nseindia.com/) | None | Historical bhavcopy, circulars |

---

## 12. Indian Fintech Platforms — API Availability

| Platform | Public API? | What's Available | Notes |
|:---|:---|:---|:---|
| **Tickertape** | ❌ No API | Web scraping only | URL pattern: `tickertape.in/stocks/{slug}` |
| **Smallcase** | ❌ Partner API only | Not for public developers | Requires business partnership |
| **INDMoney** | ❌ No API | App-only | Portfolio tracking, US stocks |
| **ET Money** | ❌ No API | App/web only | MF, NPS, insurance |
| **Paytm Money** | ❌ No API | App/web only | Had API briefly, now discontinued |
| **Groww** | ⚠️ Unofficial only | Web scraping, Groww MCP | **Already used in this project via MCP** |
| **Kuvera** | ❌ No API | Web scraping possible | MF investments |
| **Coin by Zerodha** | ❌ No API | App only | Direct MF |
| **Upstox** | ✅ Full API | REST + WebSocket | See Section 8 & 9 |

---

## 13. Indian Credit Rating Agencies

> **No Indian credit rating agency offers a public API.** All require web scraping.

| Agency | URL | Data |
|:---|:---|:---|
| **CRISIL** | [crisil.com](https://www.crisil.com/) | Company ratings, research reports |
| **ICRA** | [icra.in](https://www.icra.in/) | Credit ratings, research |
| **CARE Ratings** | [careratings.com](https://www.careratings.com/) | Credit ratings |
| **India Ratings (Fitch)** | [indiaratings.co.in](https://www.indiaratings.co.in/) | Credit ratings, research |
| **Acuité** | [acuite.in](https://www.acuite.in/) | SME and mid-market ratings |

---

## 14. Indian Commodity Exchanges

| Exchange | URL | Public API? | Data |
|:---|:---|:---|:---|
| **MCX** | [mcxindia.com](https://www.mcxindia.com/) | ❌ Paid data feed only | Gold, silver, crude, natural gas, metals, agri |
| **MCX Bhavcopy** | [mcxindia.com/market-data/bhavcopy](https://www.mcxindia.com/market-data/bhavcopy) | ✅ Free download | Daily settlement prices (Excel/CSV) |
| **MCX Market Watch** | [mcxindia.com/market-data/spot-market-price](https://www.mcxindia.com/market-data/spot-market-price) | Web scraping | Live spot prices |
| **NCDEX** | [ncdex.com](https://www.ncdex.com/) | ❌ Paid feed | Agricultural commodity futures |
| **NCDEX Bhavcopy** | [ncdex.com/MarketData](https://www.ncdex.com/MarketData/BhavCopy.aspx) | ✅ Free download | Daily agri commodity prices |

> **Workaround:** Use Yahoo Finance for commodity futures: `GC=F` (gold), `SI=F` (silver), `CL=F` (crude oil).

---

## 15. Indian Crypto Exchanges

| Exchange | URL | Auth | Free Tier | Data |
|:---|:---|:---|:---|:---|
| **WazirX** | [docs.wazirx.com](https://docs.wazirx.com/) | **None** (public) | **Unlimited** | Indian crypto exchange — all tickers, order book, trades, 24hr stats |
| **CoinDCX** | [docs.coindcx.com](https://docs.coindcx.com/) | **None** (public) | **Unlimited** | Indian crypto exchange — tickers, OHLCV, order book |

### Quick Hit

```bash
# WazirX — all tickers (INR pairs)
curl "https://api.wazirx.com/sapi/v1/tickers/24hr"

# WazirX — BTC/INR
curl "https://api.wazirx.com/sapi/v1/ticker/24hr?symbol=btcinr"
```

---

## 16. Depositories & RTAs (NSDL, CDSL, CAMS, KFintech)

> **None of these have public APIs.** All require investor login.

| Source | URL | Public API? | Notes |
|:---|:---|:---|:---|
| **NSDL** | [nsdl.co.in](https://nsdl.co.in/) | ❌ Investor login | CAS via login only |
| **CDSL** | [cdslindia.com](https://www.cdslindia.com/) | ❌ Investor login | CAS via login only |
| **NSDL Corporate Announcements** | [nsdl.co.in/downloadables](https://nsdl.co.in/downloadables/index.php) | ✅ Download | Corporate action data files |
| **CDSL Beneficial Owner Count** | [cdslindia.com/Publications/BOPosition.html](https://www.cdslindia.com/Publications/BOPosition.html) | ✅ Download | Demat account stats — retail participation trends |
| **CAMS (CAMSOnline)** | [camsonline.com](https://www.camsonline.com/) | ❌ Investor login | MF Consolidated Account Statement |
| **KFintech** | [kfintech.com](https://www.kfintech.com/) | ❌ Investor login | MF Consolidated Account Statement |
| **MF Central** | [mfcentral.com](https://www.mfcentral.com/) | ❌ Investor login | Unified MF view across RTAs |

> **Alternative for MF data:** Use **MFAPI.in** or **AMFI NAV** text file instead.

---

## 17. CAS / Portfolio Parsers

> Parse demat Consolidated Account Statements (CAS) from NSDL, CDSL, CAMS, KFintech to extract portfolio holdings programmatically.

| Library | GitHub | Language | Description |
|:---|:---|:---|:---|
| **CASParser** | [codereverser/casparser](https://github.com/codereverser/casparser) | Python | Parse NSDL/CDSL/CAMS/KFintech CAS PDFs → structured portfolio data. Supports multiple statement formats. |
| **casparser-isin** | [codereverser/casparser-isin](https://github.com/codereverser/casparser-isin) | Python | ISIN database companion — maps ISINs to fund names |
| **hisaab** | [BennyThadikaran/hisaab](https://github.com/BennyThadikaran/hisaab) | Python | Trading journal for Indian brokers — import trades from contract notes |

### CASParser Usage

```python
import casparser

# Parse CAS PDF
data = casparser.read_cas_pdf("path/to/cas.pdf", password="PAN+DOB")
# Returns: {"investor_info": {...}, "folios": [{...}], "summary": {...}}
```

---

## 18. MCP Servers for Indian Markets

> MCP (Model Context Protocol) servers expose Indian market data to AI assistants via JSON-RPC 2.0.

| MCP Server | GitHub | Auth | Data | Notes |
|:---|:---|:---|:---|:---|
| **Groww MCP** ⭐ | Internal (stdio) | Admin-only | Fundamentals, patterns, screener, IPOs, portfolio, MF, calendar | **Already used in this project** — spawned as child process. Admin-gated. |
| **nse-bse-mcp** | [SearchingAlpha/nse-bse-mcp](https://github.com/SearchingAlpha/nse-bse-mcp) | None | NSE/BSE quotes, market status, indices, gainers/losers | Open-source, for Claude/Cursor/etc. |
| **indian-trading-skills** | [rk-vashista/indian-trading-skills](https://github.com/rk-vashista/indian-trading-skills) | None | NSE/BSE data via Claude skills | Claude AI skills for Indian markets |

### MCP Integration (from this project's proxy.js)

```javascript
const { Client } = require('@anthropic-ai/sdk');
const mcpClient = new Client({
  transport: new StdioClientTransport({ command: 'node', args: ['path/to/groww-mcp'] })
});
const result = await mcpClient.callTool({
  name: 'get_stock_fundamentals',
  arguments: { symbol: 'RELIANCE' }
});
```

---

## 19. Indian Company Data & Filings

| Source | URL | Auth | Data |
|:---|:---|:---|:---|
| **MCA** | [mca.gov.in](https://www.mca.gov.in/) | Login required | Company master data, director details, annual filings, charges |
| **MCA V3** | [mca.gov.in/mca-v3](https://www.mca.gov.in/content/mca/global/en/mca-v3.html) | Login required | New integrated portal |
| **SEBI** | [sebi.gov.in](https://www.sebi.gov.in/) | None | Registered entities, orders, circulars |
| **Tofler** | [tofler.in](https://www.tofler.in/) | None (web) | Indian company financials, directors (scrapes MCA) |
| **Zauba Corp** | [zaubacorp.com](https://www.zaubacorp.com/) | None (web) | Indian company info, directors, charges |
| **Screener.in** | [screener.in](https://www.screener.in/) | None (web) | Financials, ratios, peer comparison, charts |
| **Tijori Finance** | [tijorifinance.com](https://tijorifinance.com/) | None (web) | Deep company analysis |

---

## 20. Alternative Data — Indian Economic Proxies

> Non-traditional data sources that serve as economic proxies for Indian market analysis.

### Vehicle Registration Data (Auto Sector Proxy)

| Detail | Value |
|:---|:---|
| **URL** | [vahan.parivahan.gov.in](https://vahan.parivahan.gov.in/vahan4dashboard/) |
| **Auth** | None (public dashboard) |
| **Data** | Monthly vehicle registrations by manufacturer, fuel type, vehicle class, state-wise |
| **Relevance** | Proxy for **auto sector stocks** — Maruti Suzuki, Tata Motors, M&M, Hero MotoCorp, Bajaj Auto, TVS Motor |
| **Update Frequency** | Monthly (~15 day lag) |

### GST Revenue Data (Economic Health Proxy)

| Detail | Value |
|:---|:---|
| **URL** | [gst.gov.in](https://www.gst.gov.in/) / PIB press releases |
| **Data** | Monthly GST collection figures (1st of each month) |
| **Relevance** | Higher GST = more consumption = bullish signal |

### Electricity Generation (Industrial Proxy)

| Detail | Value |
|:---|:---|
| **URL** | [cea.nic.in](https://cea.nic.in/) — Central Electricity Authority |
| **Data** | Daily power generation — thermal, hydro, nuclear, renewable; plant-wise, state-wise |
| **Relevance** | Proxy for **power sector stocks** — NTPC, Power Grid, Tata Power, Adani Green |

### Railway Freight Data (Logistics Proxy)

| Detail | Value |
|:---|:---|
| **URL** | [indianrailways.gov.in](https://indianrailways.gov.in/) |
| **Data** | Monthly freight loading (million tonnes), revenue freight traffic |
| **Relevance** | Correlates with **mining, steel, cement stocks** |

### Cement & Steel Production

| Source | URL | Data | Relevance |
|:---|:---|:---|:---|
| **JPC** | [jpcindiansteel.nic.in](https://www.jpcindiansteel.nic.in/) | Monthly steel production/consumption | Tata Steel, JSW, SAIL |
| **CMA** | [cmaindia.org](https://www.cmaindia.org/) | Cement dispatch data | UltraTech, Ambuja, ACC |

### Weather Data (Agriculture/FMCG Proxy)

| Source | URL | Data | Relevance |
|:---|:---|:---|:---|
| **IMD** | [mausam.imd.gov.in](https://mausam.imd.gov.in/) | Rainfall, cyclone alerts, monsoon forecasts | Kharif crop → agri, FMCG, rural economy stocks |

### India Trade Data

| Source | URL | Data |
|:---|:---|:---|
| **Commerce Ministry** | [tradestat.commerce.gov.in](https://tradestat.commerce.gov.in/) | Export/import by commodity, country, HS code |
| **DGFT** | [dgft.gov.in](https://dgft.gov.in/) | IEC data, export incentives, trade policy |
| **data.gov.in** | [data.gov.in](https://data.gov.in/) | India trade statistics via REST API |

### Google Trends (Indian Market Sentiment)

```python
from pytrends.request import TrendReq
pytrends = TrendReq(hl='en-IN', geo='IN')
pytrends.build_payload(kw_list=['Nifty', 'stock market crash', 'SIP', 'mutual fund'])
df = pytrends.interest_over_time()
```

---

## 21. Indian Market Screeners & Research Portals

> These are web-based platforms — **no public APIs**. Use for web scraping or manual research.

| Platform | URL | What to Scrape |
|:---|:---|:---|
| **Screener.in** | `https://www.screener.in/company/RELIANCE/consolidated/` | Financials, ratios, peer comparison, charts |
| **Trendlyne** | `https://trendlyne.com/equity/RELIANCE/` | Technicals, fundamentals, DVM scores |
| **Moneycontrol** | `https://www.moneycontrol.com/india/stockpricequote/refineries/relianceindustries/RI` | Full stock data, news |
| **Tickertape** | `https://www.tickertape.in/stocks/reliance-industries-RELI` | Analysis, forecasts, peer comparison |
| **TradingView (NSE)** | `https://www.tradingview.com/symbols/NSE-RELIANCE/` | Charts, technicals |
| **ET Markets** | `https://economictimes.indiatimes.com/reliance-industries-ltd/stocks/companyid-13215.cms` | Stock page |
| **Groww** | `https://groww.in/stocks/reliance-industries-ltd` | Stock data, MF data |
| **Tijori Finance** | `https://tijorifinance.com/` | Deep company analysis |
| **Zerodha Varsity** | `https://zerodha.com/varsity/` | Educational content |

---

## 22. Quick Reference — Fastest Indian Endpoints

### No Auth, Instant JSON

```bash
# AMFI — all MF NAVs (plain text, ~15k schemes)
curl "https://www.amfiindia.com/spages/NAVAll.txt"

# MFAPI — specific MF scheme NAV
curl "https://api.mfapi.in/mf/119551"

# WazirX — all Indian crypto tickers
curl "https://api.wazirx.com/sapi/v1/tickers/24hr"

# CoinDCX — Indian crypto tickers
curl "https://api.coindcx.com/exchange/ticker"

# Yahoo Finance — Indian stock chart (may need headers)
curl "https://query1.finance.yahoo.com/v8/finance/chart/RELIANCE.NS?range=5d&interval=1d"

# Yahoo Finance — batch Indian quotes
curl "https://query1.finance.yahoo.com/v7/finance/quote?symbols=RELIANCE.NS,TCS.NS,INFY.NS,HDFCBANK.NS"

# Yahoo Finance — search Indian stocks
curl "https://query2.finance.yahoo.com/v1/finance/search?q=Reliance"

# Historical CSV (Stooq)
curl "https://stooq.com/q/d/l/?s=reliance.ns&i=d"

# Frankfurter — USD/INR rate
curl "https://frankfurter.app/latest?from=USD&to=INR"
```

### Requires NSE Cookies (Server-Side Only)

```bash
# NSE quote
curl -b nse_cookies.txt -H "User-Agent: Mozilla/5.0" \
  "https://www.nseindia.com/api/quote-equity?symbol=RELIANCE"

# NSE market status
curl -b nse_cookies.txt -H "User-Agent: Mozilla/5.0" \
  "https://www.nseindia.com/api/marketStatus"

# NSE option chain
curl -b nse_cookies.txt -H "User-Agent: Mozilla/5.0" \
  "https://www.nseindia.com/api/option-chain-equities?symbol=NIFTY"

# NSE all ETFs
curl -b nse_cookies.txt -H "User-Agent: Mozilla/5.0" \
  "https://www.nseindia.com/api/etf"

# NSE FII/DII activity
curl -b nse_cookies.txt -H "User-Agent: Mozilla/5.0" \
  "https://www.nseindia.com/api/fiidiiActivity"

# NSE all indices
curl -b nse_cookies.txt -H "User-Agent: Mozilla/5.0" \
  "https://www.nseindia.com/api/allIndices"
```

### Indian RSS Feeds (XML, Always Available)

```bash
# Google News — Indian stock
curl "https://news.google.com/rss/search?q=RELIANCE+NSE+stock&hl=en-IN&gl=IN&ceid=IN:en"

# Moneycontrol top news
curl "https://www.moneycontrol.com/rss/MCtopnews.xml"

# Economic Times
curl "https://economictimes.indiatimes.com/rssfeedstopstories.cms"

# Livemint Markets
curl "https://www.livemint.com/rss/markets"

# Business Standard
curl "https://www.business-standard.com/rss/markets-106.rss"

# SEBI circulars
curl "https://www.sebi.gov.in/sebi_data/RSSFeeds/RSSFeed.xml"
```

---

## 23. Indian Broker API Comparison Matrix

| Feature | Dhan | Upstox | Angel One | Fyers | Shoonya | Zerodha |
|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| **Cost** | Free | Free | Free | Free | Free (₹0 brokerage) | **₹2,000/month** |
| **WebSocket** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **WS Latency** | ~50ms | ~100ms | ~200ms | ~150ms | ~200ms | ~50ms |
| **WS Protocol** | Protobuf | Protobuf | Binary | JSON | JSON | Binary |
| **Free WS Instruments** | 100 | All | All | All | All | All (paid) |
| **Historical Data** | Tick (5d), candle (full) | Candle | Candle | Candle | Candle | Candle |
| **Option Chain** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Expired Options** | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Market Depth** | Full (20 levels) | 5 levels | 5 levels | 5 levels | 5 levels | 5 levels |
| **Rate Limit (data)** | 5/sec, 100k/day | 25/sec | 10/sec | 10/sec | 10/sec | 10/sec |
| **MCX Coverage** | ✅ | ❌ | ✅ | ✅ | ✅ | ✅ |
| **Python SDK** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Node.js SDK** | ❌ | ✅ | ❌ | ❌ | ❌ | ✅ |
| **Documentation** | Good | Excellent | Good | Good | Basic | Excellent |
| **Community** | Growing | Large | Large | Medium | Small | Largest |

> **For this project (Node.js):** Best options are **Upstox** (has Node.js SDK, all instruments, Protobuf) or **Dhan** (best latency, full depth, but no Node.js SDK — use raw WebSocket).

---

## 24. What Has NO Free API — Indian Dead Ends

> Exhaustive list of Indian platforms that do NOT have free APIs, to save research time.

### No Public API

| Platform | Category | Alternative |
|:---|:---|:---|
| **Tickertape** | Stock screener | Web scraping |
| **Smallcase** | Thematic investing | None (partner-only) |
| **INDMoney** | Portfolio tracker | None (app-only) |
| **ET Money** | MF platform | MFAPI.in |
| **Paytm Money** | MF/Stocks | Broker APIs |
| **CAMS/KFintech** | MF RTAs | MFAPI.in, AMFI NAV |
| **MF Central** | MF aggregator | MFAPI.in |
| **CRISIL/ICRA/CARE** | Credit ratings | Web scraping |
| **MCX** | Commodity exchange | Bhavcopy download, broker APIs |
| **NCDEX** | Agri commodities | Bhavcopy download |
| **NSDL/CDSL** | Depositories | CASParser (parse PDF) |
| **MCA** | Company filings | Tofler, Zauba Corp |
| **RBI DBIE** | Central bank data | jugaad-data library |
| **MOSPI** | Government stats | data.gov.in |
| **CMIE** | Economic database | **Paid only** (expensive) |

### Dead/Deprecated Indian Libraries

| Library | Reason | Replacement |
|:---|:---|:---|
| **investpy** | Archived — Investing.com blocks scraping | yfinance, jugaad-data |
| **nsetools** (partially) | Breaks with NSE website changes | jugaad-data, nsepython |
| **nsepy** (partially) | Last release 2021, breaks periodically | jugaad-data |

### Zerodha — The Only Paid Indian Broker API

> Zerodha Kite Connect is the **ONLY** Indian broker that charges for API access: **₹2,000/month**. Every other broker (Upstox, Fyers, Angel One, Dhan, Shoonya, Flattrade, Alice Blue, 5Paisa) offers free API with a demat account.

---

## 25. INR Forex & Currency APIs

| API | URL | Auth | Free Tier | Data |
|:---|:---|:---|:---|:---|
| **RBI Reference Rate** | [rbi.org.in/scripts/ReferenceRateArchive.aspx](https://www.rbi.org.in/scripts/ReferenceRateArchive.aspx) | None | Unlimited | Official RBI reference rates for INR |
| **RBI via jugaad-data** | PyPI: `jugaad-data` | None | Unlimited | Historical RBI rates (USD/INR, EUR/INR, GBP/INR, JPY/INR) |
| **Frankfurter** | [frankfurter.app](https://www.frankfurter.app/) | None | Unlimited | ECB rates — supports INR |
| **exchangerate.host** | [exchangerate.host](https://exchangerate.host/) | None | Unlimited | 170+ currencies including INR |
| **ExchangeRate-API** | [exchangerate-api.com](https://www.exchangerate-api.com/) | API Key (free) | 1500/month | INR rates |
| **Open Exchange Rates** | [openexchangerates.org](https://openexchangerates.org/) | API Key (free) | 1000/month | INR rates |

```bash
# Quick INR rates
curl "https://frankfurter.app/latest?from=USD&to=INR,EUR,GBP"
```

---

## License & Legal Notes

- NSE/BSE endpoints are intended for **personal use** — check TOS before commercial redistribution.
- All broker APIs are free for personal trading — commercial use may require separate agreements.
- Web scraping should respect `robots.txt` and terms of service.
- Yahoo Finance data has ~15 min delay for Indian stocks. NSE direct endpoints are real-time.
- Rate limiting is the primary constraint — implement caching (which this project already does via `server/proxy.js`).

---

> **This document is a living reference** focused exclusively on Indian market data sources. For global APIs (Alpha Vantage, Finnhub, FMP, Polygon, etc.), see [OPEN_SOURCE_APIS.md](./OPEN_SOURCE_APIS.md).
