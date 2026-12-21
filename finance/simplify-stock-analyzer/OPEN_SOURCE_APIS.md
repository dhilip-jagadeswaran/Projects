# Open-Source APIs & Free Data Sources for Stock Analysis

A comprehensive reference of free/open-source APIs, libraries, direct endpoints, and fast-hit URLs relevant to the Simplify Stock Analyzer project. Organized by category with auth requirements, rate limits, and direct integration notes.

> **Last Updated:** March 21, 2026
> **Scope:** Indian markets primary, global markets secondary, all asset classes
> **Total Entries:** 200+ APIs, libraries, endpoints, and data sources

---

## Table of Contents

1. [Indian Market — Direct NSE/BSE Endpoints (No Auth)](#1-indian-market--direct-nsebse-endpoints-no-auth)
2. [Indian Market — Open-Source Libraries](#2-indian-market--open-source-libraries)
3. [Yahoo Finance — Endpoints & Libraries](#3-yahoo-finance--endpoints--libraries)
4. [Global Stock Data APIs (Free Tier)](#4-global-stock-data-apis-free-tier)
5. [Financial Statements & Fundamentals](#5-financial-statements--fundamentals)
6. [News & Sentiment APIs](#6-news--sentiment-apis)
7. [Technical Analysis APIs](#7-technical-analysis-apis)
8. [Economic & Macro Data](#8-economic--macro-data)
9. [IPO Data APIs](#9-ipo-data-apis)
10. [Mutual Funds & ETF APIs](#10-mutual-funds--etf-apis)
11. [Cryptocurrency APIs](#11-cryptocurrency-apis)
12. [Forex & Currency Exchange APIs](#12-forex--currency-exchange-apis)
13. [Commodities APIs](#13-commodities-apis)
14. [Company Data & Filings](#14-company-data--filings)
15. [RSS Feeds & Direct Scraping Endpoints](#15-rss-feeds--direct-scraping-endpoints)
16. [Open-Source Charting & Visualization](#16-open-source-charting--visualization)
17. [Broker APIs (Indian — Free Tier)](#17-broker-apis-indian--free-tier)
18. [Alternative & Miscellaneous Data](#18-alternative--miscellaneous-data)
19. [Quick Reference — Fastest No-Auth Endpoints](#19-quick-reference--fastest-no-auth-endpoints)
20. [Indian Government & Regulatory Data APIs](#20-indian-government--regulatory-data-apis)
21. [WebSocket & Real-Time Streaming Feeds](#21-websocket--real-time-streaming-feeds)
22. [Additional Indian-Specific APIs & Platforms](#22-additional-indian-specific-apis--platforms)
    - [MCP Servers for Indian Markets](#mcp-servers-for-indian-markets)
    - [CAS / Portfolio Parsers](#cas--portfolio-parsers)
23. [Alternative Data Sources (Non-Traditional)](#23-alternative-data-sources-non-traditional)
24. [Comprehensive Finance Libraries & Platforms](#24-comprehensive-finance-libraries--platforms)
    - [Portfolio Optimization Libraries](#portfolio-optimization-libraries)
    - [Backtesting Frameworks](#backtesting-frameworks-deep-dive)
    - [AI/ML for Finance](#aiml-for-finance)
    - [Data Storage for Financial Time-Series](#data-storage-for-financial-time-series)
25. [What Has NO Free API — Dead Ends Reference](#25-what-has-no-free-api--dead-ends-reference)
26. [API Comparison Matrix](#api-comparison-matrix)
27. [Integration Notes for Simplify Stock Analyzer](#notes-for-simplify-stock-analyzer-integration)

---

## 1. Indian Market — Direct NSE/BSE Endpoints (No Auth)

These are the raw endpoints exposed by NSE India and BSE India websites. **No API key required**, but they need proper headers (User-Agent, cookies) and server-side proxying to avoid CORS.

### NSE India (`https://www.nseindia.com`)

> **Important:** NSE requires a valid session cookie. Hit the homepage first to get cookies, then use those cookies for API calls. Rate-limited aggressively.

| Endpoint | URL | Data Returned |
|:---|:---|:---|
| **Homepage (Cookie Init)** | `https://www.nseindia.com` | Session cookies required for all subsequent calls |
| **Stock Quote** | `https://www.nseindia.com/api/quote-equity?symbol=RELIANCE` | Live price, OHLC, volume, delivery %, 52w range |
| **Trade Info** | `https://www.nseindia.com/api/quote-equity?symbol=RELIANCE&section=trade_info` | Market depth, trade stats, delivery data |
| **Corporate Info** | `https://www.nseindia.com/api/quote-equity?symbol=RELIANCE&section=corp_info` | Board meetings, corporate actions, announcements |
| **Search/Autocomplete** | `https://www.nseindia.com/api/search/autocomplete?q=RELI` | Symbol search suggestions |
| **Market Status** | `https://www.nseindia.com/api/marketStatus` | Market open/closed/pre-open status |
| **Gainers & Losers** | `https://www.nseindia.com/api/live-analysis-variations?index=gainers` | Top gainers/losers by index |
| **Option Chain** | `https://www.nseindia.com/api/option-chain-equities?symbol=RELIANCE` | Full option chain with OI, volume, Greeks |
| **Option Chain (Index)** | `https://www.nseindia.com/api/option-chain-indices?symbol=NIFTY` | Index option chain |
| **Index Data** | `https://www.nseindia.com/api/allIndices` | All index values, changes, advances/declines |
| **Index Info** | `https://www.nseindia.com/api/equity-stockIndices?index=NIFTY%2050` | Specific index constituents + metrics |
| **ETF Data** | `https://www.nseindia.com/api/etf` | All ETF listings with NAV, volume |
| **ETF Quote** | `https://www.nseindia.com/api/quote-equity?symbol=NIFTYBEES` | ETF-specific quote |
| **iNAV** | `https://www.nseindia.com/api/etf-inav?isin=INF204KA1B64` | Intraday NAV for ETFs |
| **Pre-Open Market** | `https://www.nseindia.com/api/market-data-pre-open?key=NIFTY` | Pre-open session data |
| **Bhavcopy (Daily)** | `https://archives.nseindia.com/content/historical/EQUITIES/{YYYY}/{MON}/cm{DDMONYYYY}bhav.csv.zip` | Daily end-of-day data CSV |
| **FO Bhavcopy** | `https://archives.nseindia.com/content/historical/DERIVATIVES/{YYYY}/{MON}/fo{DDMONYYYY}bhav.csv.zip` | F&O daily bhavcopy |
| **52-Week High/Low** | `https://www.nseindia.com/api/live-analysis-52-week-high-low?index=NIFTY%2050` | 52-week highs and lows |
| **Most Active** | `https://www.nseindia.com/api/live-analysis-most-active-securities?index=volume` | Most active by volume/value |
| **Block Deals** | `https://www.nseindia.com/api/block-deal` | Block deal data |
| **Bulk Deals** | `https://www.nseindia.com/api/bulk-deal-data` | Bulk deal data |
| **Holidays** | `https://www.nseindia.com/api/holiday-master?type=trading` | Trading holidays calendar |
| **FII/DII Activity** | `https://www.nseindia.com/api/fiidiiActivity` | FII and DII buy/sell data |
| **Insider Trading** | `https://www.nseindia.com/api/corporates-pit?index=equities&from_date=01-01-2026&to_date=21-03-2026` | SAST/PIT insider trades |
| **Board Meetings** | `https://www.nseindia.com/api/corporate-board-meetings?index=equities` | Upcoming board meetings |
| **Corporate Actions** | `https://www.nseindia.com/api/corporates-corporateActions?index=equities` | Dividends, splits, bonuses |
| **Chart Data** | `https://www.nseindia.com/api/chart-databyindex?index=NIFTY%2050&indices=true` | Intraday chart data points |

### BSE India (`https://api.bseindia.com`)

| Endpoint | URL | Data Returned |
|:---|:---|:---|
| **Stock Quote** | `https://api.bseindia.com/BseIndiaAPI/api/getScripHeaderData/w?Ession=abcdef&scripcode=500325` | BSE quote data |
| **Index Data (SENSEX)** | `https://api.bseindia.com/BseIndiaAPI/api/Aborad/w?GLession=abcdef&strType=&Group=S&flag=C` | SENSEX data |
| **Stock Search** | `https://api.bseindia.com/BseIndiaAPI/api/SuggestScrip/w?flag=suggest&val=RELI` | BSE search suggestions |
| **Corporate Actions** | `https://api.bseindia.com/BseIndiaAPI/api/CorporateAction/w?scripcode=500325` | BSE corporate actions |
| **Top Gainers** | `https://api.bseindia.com/BseIndiaAPI/api/MktRGainerLoser/w?GLession=abcdef&Type=Group&Group=A&indexcode=&orderby=pchange&order=desc` | BSE top gainers |
| **Top Losers** | `https://api.bseindia.com/BseIndiaAPI/api/MktRGainerLoser/w?GLession=abcdef&Type=Group&Group=A&indexcode=&orderby=pchange&order=asc` | BSE top losers |
| **Market Watch** | `https://api.bseindia.com/BseIndiaAPI/api/MarketWatch/w?GLession=abcdef&Group=A` | Market watch data |
| **Annual Reports** | `https://api.bseindia.com/BseIndiaAPI/api/AnnualReport/w?scripcode=500325` | Annual report links |
| **Board Meetings** | `https://api.bseindia.com/BseIndiaAPI/api/BoardMeeting/w?scripcode=500325` | Board meeting dates |
| **Bhavcopy** | `https://www.bseindia.com/download/BhavCopy/Equity/EQ_ISINCODE_{DDMMYY}.zip` | Daily bhavcopy |

### NSDL/CDSL

| Endpoint | URL | Data Returned |
|:---|:---|:---|
| **NSDL CAS** | `https://nsdl.co.in/` | Consolidated Account Statement |
| **CDSL CAS** | `https://www.cdslindia.com/` | CDSL Consolidated Account Statement |

---

## 2. Indian Market — Open-Source Libraries

### Python Libraries

| Library | GitHub | Stars | Description | Coverage |
|:---|:---|:---|:---|:---|
| **jugaad-data** | [jugaad-py/jugaad-data](https://github.com/jugaad-py/jugaad-data) | 499+ | Download live & historical NSE/BSE data, F&O, bhavcopy, RBI data | NSE stocks, F&O, indices, RBI rates |
| **nsetools** | [vsjha18/nsetools](https://github.com/vsjha18/nsetools) | 500+ | Get live quotes, historical data from NSE | NSE live quotes, all indices |
| **nsepy** | [swapniljariwala/nsepy](https://github.com/swapniljariwala/nsepy) | 700+ | Historical NSE data including derivatives | NSE historical, derivatives |
| **bsedata** | [sdrdis/bsedata](https://github.com/sdrdis/bsedata) | 100+ | BSE stock data in Python | BSE quotes, top gainers/losers |
| **nse-data** (npm) | [ArunVenkata/nse-data](https://github.com/ArunVenkata/nse-data) | 20+ | Node.js NSE data fetcher | NSE quotes via Node.js |
| **pynse** | [RuchiTanmay/pynse](https://github.com/RuchiTanmay/pynse) | 100+ | Python NSE data library | NSE equity, derivatives |
| **nsepython** | [unofficed/nsepython](https://github.com/unofficed/nsepython) | 200+ | Complete NSE data fetcher | NSE full API coverage |
| **Indian-Stock-Market-API** | [0xramm/Indian-Stock-Market-API](https://github.com/0xramm/Indian-Stock-Market-API) | 51+ | Free REST API for NSE/BSE via Yahoo Finance (Flask) | No auth, REST, JSON |
| **yfinance** (India support) | [ranaroussi/yfinance](https://github.com/ranaroussi/yfinance) | 22.3k | Yahoo Finance Python wrapper — supports `.NS` and `.BO` suffixes | Indian stocks via `RELIANCE.NS`, `RELIANCE.BO` |
| **tvDatafeed** | [StreamAlpha/tvdatafeed](https://github.com/StreamAlpha/tvdatafeed) | 500+ | TradingView data feed in Python | NSE, BSE live charts via TradingView |
| **kiteconnect-python** | [zerodha/pykiteconnect](https://github.com/zerodha/pykiteconnect) | 900+ | Official Zerodha Kite Connect Python client | Zerodha trading + data (paid) |
| **smartapi-python** | [angelone/smartapi-python](https://github.com/angelone/smartapi-python) | 300+ | Angel One SmartAPI Python client | Angel One trading + data |
| **BseIndiaApi** | [cybercoder-naj/BseIndiaApi](https://github.com/cybercoder-naj/BseIndiaApi) | 62+ | Python BSE India API — quotes, corporate actions, annual reports | BSE equities, indices, corporate data |
| **mftool** | [NayakwadiS/mftool](https://github.com/NayakwadiS/mftool) | 229+ | Python library for Indian MF data from AMFI | All Indian MF NAVs, scheme info, historical NAV |
| **CASParser** | [codereverser/casparser](https://github.com/codereverser/casparser) | 100+ | Parse CAS PDF statements from NSDL/CDSL/CAMS/KFintech | Portfolio holdings extraction from demat statements |
| **Aio-Trader** | [BennyThadikaran/Aio-Trader](https://github.com/BennyThadikaran/Aio-Trader) | 30+ | Async Indian broker API + WebSocket library | Unified interface for Indian broker WebSockets |
| **akshare** | [akfamily/akshare](https://github.com/akfamily/akshare) | 17.5k | Chinese/Asian financial data interface (supports BSE India) | BSE India data, global markets, extensive coverage |

### JavaScript/Node.js Libraries

| Library | GitHub/NPM | Description |
|:---|:---|:---|
| **yahoo-finance2** | [gadicc/node-yahoo-finance2](https://github.com/gadicc/node-yahoo-finance2) | Node.js Yahoo Finance client — quotes, charts, fundamentals |
| **nse-js** | npm: `nse-js` | Unofficial NSE India API wrapper for Node.js |
| **indian-stock-exchange** | npm: `indian-stock-exchange` | NSE/BSE data for Node.js |
| **stock-nse-india** | npm: `stock-nse-india` | NSE India data fetcher for Node.js |
| **bse-india-api** | npm: `bse-india-api` | BSE India data for Node.js |

---

## 3. Yahoo Finance — Endpoints & Libraries

### Direct Yahoo Finance Endpoints (No Auth, Rate-Limited)

| Endpoint | URL Pattern | Data |
|:---|:---|:---|
| **Quote** | `https://query1.finance.yahoo.com/v7/finance/quote?symbols=RELIANCE.NS` | Real-time quote |
| **Chart (OHLCV)** | `https://query1.finance.yahoo.com/v8/finance/chart/RELIANCE.NS?range=6mo&interval=1d` | OHLCV candle data |
| **Chart (Intraday)** | `https://query1.finance.yahoo.com/v8/finance/chart/RELIANCE.NS?range=1d&interval=1m` | 1-min intraday |
| **Search** | `https://query2.finance.yahoo.com/v1/finance/search?q=Reliance` | Ticker search |
| **Fundamentals** | `https://query2.finance.yahoo.com/v10/finance/quoteSummary/RELIANCE.NS?modules=financialData,defaultKeyStatistics,incomeStatementHistory` | Financial ratios, key stats |
| **Financials** | `https://query2.finance.yahoo.com/v10/finance/quoteSummary/RELIANCE.NS?modules=incomeStatementHistory,balanceSheetHistory,cashflowStatementHistory` | Full financial statements |
| **Recommendations** | `https://query2.finance.yahoo.com/v10/finance/quoteSummary/RELIANCE.NS?modules=recommendationTrend,upgradeDowngradeHistory` | Analyst recommendations |
| **Holdings (ETF/MF)** | `https://query2.finance.yahoo.com/v10/finance/quoteSummary/NIFTYBEES.NS?modules=topHoldings` | ETF/MF holdings |
| **Options** | `https://query1.finance.yahoo.com/v7/finance/options/RELIANCE.NS` | Options chain |
| **Trending** | `https://query1.finance.yahoo.com/v1/finance/trending/IN` | Trending tickers in India |
| **Spark (Mini Chart)** | `https://query1.finance.yahoo.com/v8/finance/spark?symbols=RELIANCE.NS&range=1d&interval=5m` | Lightweight chart data |
| **Market Summary** | `https://query1.finance.yahoo.com/v6/finance/quote/marketSummary` | Major indices summary |

**Yahoo Finance v10 Modules (all available via `quoteSummary`):**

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

### Indian Ticker Format for Yahoo Finance

| Exchange | Suffix | Example |
|:---|:---|:---|
| NSE | `.NS` | `RELIANCE.NS`, `NIFTY_50.NS` |
| BSE | `.BO` | `RELIANCE.BO`, `500325.BO` |

### Open-Source Yahoo Finance Libraries

| Library | Language | GitHub | Stars |
|:---|:---|:---|:---|
| **yfinance** | Python | [ranaroussi/yfinance](https://github.com/ranaroussi/yfinance) | 22.3k |
| **yahoo-finance2** | Node.js | [gadicc/node-yahoo-finance2](https://github.com/gadicc/node-yahoo-finance2) | 700+ |
| **yahoofinancials** | Python | [JECSand/yahoofinancials](https://github.com/JECSand/yahoofinancials) | 1.3k |
| **yahoo_fin** | Python | [atreadw1492/yahoo_fin](https://github.com/atreadw1492/yahoo_fin) | 500+ |
| **go-yahoo-finance** | Go | [piquette/finance-go](https://github.com/piquette/finance-go) | 500+ |

---

## 4. Global Stock Data APIs (Free Tier)

### Tier 1 — Generous Free Plans

| API | URL | Auth | Free Tier | Data Coverage | Speed |
|:---|:---|:---|:---|:---|:---|
| **Alpha Vantage** | [alphavantage.co](https://www.alphavantage.co/) | API Key (free) | 25 calls/day (free) | Global stocks, forex, crypto, technicals, fundamentals | Medium |
| **Finnhub** | [finnhub.io](https://finnhub.io/) | API Key (free) | 60 calls/min | Real-time US stocks, forex, crypto, news, fundamentals, earnings | Fast |
| **Twelve Data** | [twelvedata.com](https://twelvedata.com/) | API Key (free) | 800 calls/day, 8/min | Global stocks, forex, crypto, ETFs, technicals | Fast |
| **Polygon.io** | [polygon.io](https://polygon.io/) | API Key (free) | 5 calls/min (Basic) | US stocks, options, forex, crypto, reference data | Fast |
| **Marketstack** | [marketstack.com](https://marketstack.com/) | API Key (free) | 100 calls/month | 70+ exchanges, EOD data, intraday | Medium |
| **Financial Modeling Prep (FMP)** | [financialmodelingprep.com](https://site.financialmodelingprep.com/) | API Key (free) | 250 calls/day | Stocks, financials, charts, screener, ETFs, IPOs, news | Fast |
| **Tiingo** | [tiingo.com](https://www.tiingo.com/) | API Key (free) | 500 unique symbols/month, 50 req/hour | US stocks, IEX real-time, crypto, news | Medium |
| **IEX Cloud** | [iexcloud.io](https://iexcloud.io/) | API Key (free) | 50k credits/month | US stocks, fundamentals, real-time, crypto | Fast |
| **Stooq** | [stooq.com](https://stooq.com/) | No Auth | Unlimited (web scraping) | Global historical data, Indian indices | Slow |
| **EODHD** | [eodhd.com](https://eodhd.com/) | API Key (free) | 20 calls/day | 70+ exchanges, fundamentals, dividends, splits | Medium |

### Tier 2 — Limited Free / Open Data

| API | URL | Auth | Free Tier | Data |
|:---|:---|:---|:---|:---|
| **Quandl / Nasdaq Data Link** | [data.nasdaq.com](https://data.nasdaq.com/) | API Key (free) | 50 calls/day | Economic data, some stock data, alternative data |
| **World Trading Data** | [worldtradingdata.com](https://www.worldtradingdata.com/) | API Key (free) | 250 calls/day | Global stocks, forex, crypto |
| **Barchart OnDemand** | [barchart.com](https://www.barchart.com/ondemand) | API Key (free) | Limited | Stocks, futures, forex, technicals |
| **Intrinio** | [intrinio.com](https://intrinio.com/) | API Key (free) | Limited sandbox | US fundamentals, real-time, options |
| **Simfin** | [simfin.com](https://simfin.com/) | API Key (free) | Bulk download, delayed | US financials, share prices, fundamentals |
| **OpenFIGI** | [openfigi.com](https://www.openfigi.com/) | API Key (free) | 250 calls/min | Instrument identification, FIGI mapping |
| **Stockanalysis** | [stockanalysis.com](https://stockanalysis.com/) | No Auth (web) | Web scraping | US stock data, financials, IPOs |

### Tier 3 — Fully Open / No Auth

| Source | URL | Auth | Data |
|:---|:---|:---|:---|
| **Google Finance** | `https://www.google.com/finance/quote/RELIANCE:NSE` | None (web scraping) | Price, chart, news, financials |
| **Trading Economics** | [tradingeconomics.com](https://tradingeconomics.com/) | None (web) | Economic indicators, forecasts |
| **Stooq Historical** | `https://stooq.com/q/d/l/?s=RELIANCE.NS&d1=20200101&d2=20260321&i=d` | None | CSV download of historical data |
| **FRED (St. Louis Fed)** | [fred.stlouisfed.org](https://fred.stlouisfed.org/) | API Key (free) | Economic data — GDP, rates, inflation |
| **World Bank** | [data.worldbank.org](https://data.worldbank.org/) | None | Global economic indicators |
| **RBI Data** | [rbi.org.in](https://www.rbi.org.in/Scripts/Statistics.aspx) | None | Indian interest rates, money supply, forex reserves |

---

## 5. Financial Statements & Fundamentals

| API | URL | Auth | Free Tier | Data |
|:---|:---|:---|:---|:---|
| **Financial Modeling Prep** | [financialmodelingprep.com](https://site.financialmodelingprep.com/) | API Key | 250/day | Income statement, balance sheet, cash flow, ratios, key metrics, scores |
| **Alpha Vantage Fundamentals** | [alphavantage.co](https://www.alphavantage.co/documentation/#fundamentals) | API Key | 25/day | Income statement, balance sheet, cash flow, earnings |
| **Finnhub Fundamentals** | [finnhub.io](https://finnhub.io/docs/api/company-basic-financials) | API Key | 60/min | Key financials, peers, basic financials |
| **Yahoo Finance quoteSummary** | See Section 3 | None | Rate-limited | Full financial statements, key ratios |
| **Simfin** | [simfin.com/data/bulk](https://simfin.com/data/bulk) | API Key | Bulk CSV | US company fundamentals, standardized |
| **SEC EDGAR** | [sec.gov/edgar](https://www.sec.gov/edgar/searchedgar/companysearch) | None | Unlimited | US SEC filings (10-K, 10-Q, 8-K) |
| **SEC EDGAR Full-Text Search** | [efts.sec.gov/LATEST/search-index?q=](https://efts.sec.gov/LATEST/search-index?q=apple) | None | Unlimited | Full-text SEC filing search |
| **XBRL API (SEC)** | [xbrl.sec.gov/api](https://xbrl.sec.gov/) | None | Unlimited | Structured XBRL financial data |
| **MCA India** | [mca.gov.in](https://www.mca.gov.in/) | Auth | Limited | Indian company filings, annual returns |
| **Screener.in** | [screener.in](https://www.screener.in/) | None (web) | Web scraping | Indian company fundamentals, ratios, peer comparison |
| **Trendlyne** | [trendlyne.com](https://trendlyne.com/) | None (web) | Web scraping | Indian stock screener, technicals, fundamentals |
| **Moneycontrol** | [moneycontrol.com](https://www.moneycontrol.com/) | None (web) | Web scraping | Indian stock fundamentals, news, charts |
| **Tijori Finance** | [tijorifinance.com](https://tijorifinance.com/) | None (web) | Web scraping | Indian company deep-dive data |

---

## 6. News & Sentiment APIs

### Free News APIs

| API | URL | Auth | Free Tier | Data |
|:---|:---|:---|:---|:---|
| **Google News RSS** | `https://news.google.com/rss/search?q={query}&hl=en-IN&gl=IN` | None | Unlimited | Stock/topic-specific news headlines |
| **NewsAPI.org** | [newsapi.org](https://newsapi.org/) | API Key | 100 calls/day (dev only) | Multi-source news aggregation |
| **GNews.io** | [gnews.io](https://gnews.io/) | API Key | 100 calls/day | News articles from 60k+ sources |
| **Currents API** | [currentsapi.services](https://currentsapi.services/) | API Key | 600 calls/day | News from multiple sources |
| **MediaStack** | [mediastack.com](https://mediastack.com/) | API Key | 500 calls/month | Real-time news, 50+ countries |
| **The News API** | [thenewsapi.com](https://www.thenewsapi.com/) | API Key | 3 calls/day (free) | News articles by topic |
| **Finnhub News** | [finnhub.io/docs/api/market-news](https://finnhub.io/docs/api/market-news) | API Key | 60/min | Market news, company news, press releases |
| **Alpha Vantage News Sentiment** | [alphavantage.co/documentation/#news-sentiment](https://www.alphavantage.co/documentation/#news-sentiment) | API Key | 25/day | News with sentiment scores |
| **Event Registry** | [eventregistry.org](https://eventregistry.org/) | API Key | 2000 calls/month | Global news events, sentiment, analytics |
| **Spaceflight News** | [spaceflightnewsapi.net](https://www.spaceflightnewsapi.net/) | None | Unlimited | Space/tech news (niche) |

### RSS Feeds (No Auth, Instant)

| Feed | URL | Data |
|:---|:---|:---|
| **Google News — Stock** | `https://news.google.com/rss/search?q=RELIANCE+NSE+stock&hl=en-IN&gl=IN&ceid=IN:en` | Stock-specific news |
| **Google News — Market** | `https://news.google.com/rss/search?q=Indian+stock+market&hl=en-IN&gl=IN&ceid=IN:en` | Market news |
| **Moneycontrol RSS** | `https://www.moneycontrol.com/rss/MCtopnews.xml` | Top financial news |
| **Economic Times RSS** | `https://economictimes.indiatimes.com/rssfeedstopstories.cms` | Business/market news |
| **Livemint RSS** | `https://www.livemint.com/rss/markets` | Market news |
| **Business Standard RSS** | `https://www.business-standard.com/rss/markets-106.rss` | Market news |
| **NDTV Profit RSS** | `https://feeds.feedburner.com/ndtvprofit-latest` | Business news |
| **Financial Express RSS** | `https://www.financialexpress.com/market/feed/` | Market feed |
| **Bloomberg Quint RSS** | `https://www.ndtvprofit.com/rss` | Indian business news |
| **Yahoo Finance RSS** | `https://feeds.finance.yahoo.com/rss/2.0/headline?s=RELIANCE.NS&region=IN&lang=en-IN` | Stock-specific Yahoo news |
| **Reuters India RSS** | `https://www.reuters.com/news/archive/india?view=page&page=1&pageSize=10` | India news |
| **SEBI RSS** | `https://www.sebi.gov.in/sebi_data/RSSFeeds/RSSFeed.xml` | Regulatory updates |

---

## 7. Technical Analysis APIs

### APIs with Built-in Technical Indicators

| API | URL | Auth | Free Tier | Indicators Available |
|:---|:---|:---|:---|:---|
| **Alpha Vantage** | [alphavantage.co/documentation/#technical-indicators](https://www.alphavantage.co/documentation/#technical-indicators) | API Key | 25/day | SMA, EMA, RSI, MACD, Bollinger, VWAP, ADX, CCI, Stochastic, ATR, OBV, AD, AROON, MFI, TRIX, Williams %R, HT_TRENDLINE, plus 50+ more |
| **Twelve Data** | [twelvedata.com/docs](https://twelvedata.com/docs) | API Key | 800/day | 100+ indicators: SMA, EMA, RSI, MACD, BB, SuperTrend, Ichimoku, Pivot Points |
| **Financial Modeling Prep** | [financialmodelingprep.com](https://site.financialmodelingprep.com/developer/docs#technical-indicators) | API Key | 250/day | SMA, EMA, RSI, MACD, ADX, Williams%R, Stochastic |
| **Finnhub** | [finnhub.io](https://finnhub.io/docs/api/technical-indicator) | API Key | 60/min | Aggregate technical indicators, support/resistance |
| **Polygon.io** | [polygon.io](https://polygon.io/docs/stocks) | API Key | 5/min | SMA, EMA, RSI, MACD via endpoints |
| **TradingView** (unofficial) | Via tvdatafeed library | None | Rate-limited | All TradingView indicators via web scraping |
| **Barchart** | [barchart.com](https://www.barchart.com/ondemand/api/getQuote) | API Key | Limited | Technical signals, moving averages |

### Open-Source Technical Analysis Libraries (Compute Locally)

| Library | Language | GitHub | Description |
|:---|:---|:---|:---|
| **ta-lib** | Python/C | [ta-lib/ta-lib-python](https://github.com/ta-lib/ta-lib-python) | 200+ indicators — the gold standard |
| **pandas-ta** | Python | [twopirllc/pandas-ta](https://github.com/twopirllc/pandas-ta) | 130+ indicators, pandas-native |
| **ta** | Python | [bukosabino/ta](https://github.com/bukosabino/ta) | Technical analysis library for pandas |
| **technicalindicators** | JavaScript | [anandanand84/technicalindicators](https://github.com/anandanand84/technicalindicators) | 100+ indicators for JS/Node |
| **tulipindicators** | C | [TulipCharts/tulipindicators](https://github.com/TulipCharts/tulipindicators) | Blazing fast C library, 100+ indicators |
| **indicatorts** | TypeScript | [cinar/indicatorts](https://github.com/cinar/indicatorts) | Technical indicators in TypeScript/Go |
| **ta4j** | Java | [ta4j/ta4j](https://github.com/ta4j/ta4j) | Technical analysis for Java |
| **finta** | Python | [peerchemist/finta](https://github.com/peerchemist/finta) | Financial Technical Analysis — pandas DF extension with 80+ indicators |
| **talipp** | Python | [nardew/talipp](https://github.com/nardew/talipp) | Incremental/streaming technical indicators — memory-efficient for real-time |
| **streaming_indicators** | Python | [mr-ता/streaming_indicators](https://github.com/mr-ta/streaming_indicators) | Streaming technical indicators — feed data point-by-point |
| **pandas_talib** | Python | [femtotrader/pandas_talib](https://github.com/femtotrader/pandas_talib) | TA-Lib functions implemented in pure pandas |
| **ta.js** | JavaScript | [nicktomlin/ta.js](https://github.com/nicktomlin/ta.js) | Lightweight technical analysis in JavaScript |
| **lightweight-charts** | JavaScript | [tradingview/lightweight-charts](https://github.com/tradingview/lightweight-charts) | TradingView's charting library |

---

## 8. Economic & Macro Data

| API | URL | Auth | Free Tier | Data |
|:---|:---|:---|:---|:---|
| **FRED (Federal Reserve)** | [fred.stlouisfed.org/docs/api/](https://fred.stlouisfed.org/docs/api/fred/) | API Key (free) | 120 calls/min | 800k+ US/global economic series |
| **World Bank Open Data** | [data.worldbank.org/](https://data.worldbank.org/) | None | Unlimited | GDP, population, development indicators |
| **IMF Data** | [data.imf.org/](https://data.imf.org/) | None | Unlimited | Balance of payments, exchange rates, debt |
| **OECD Data** | [data.oecd.org/api/](https://data.oecd.org/) | None | Unlimited | OECD country indicators |
| **RBI DBIE** | [dbie.rbi.org.in/](https://dbie.rbi.org.in/) | None | Unlimited | Indian macro data — interest rates, inflation, forex reserves |
| **data.gov.in** | [data.gov.in/](https://data.gov.in/) | API Key (free) | Unlimited | Indian government open data |
| **Trading Economics** | [tradingeconomics.com/api/](https://tradingeconomics.com/) | API Key (free) | 1000 calls/day | Indicators, forecasts, calendar |
| **DBnomics** | [db-nomics.com](https://db-nomics.com/) | None | Unlimited | Aggregator of 80+ open-data providers |
| **Financial Modeling Prep — Economics** | [financialmodelingprep.com](https://site.financialmodelingprep.com/developer/docs#economics) | API Key | 250/day | GDP, CPI, treasury rates, economic calendar |
| **Open Exchange Rates** | [openexchangerates.org](https://openexchangerates.org/) | API Key (free) | 1000 calls/month | 170+ currency exchange rates |
| **exchangerate.host** | [exchangerate.host](https://exchangerate.host/) | None | Unlimited | Currency exchange rates, historical |
| **Fixer.io** | [fixer.io](https://fixer.io/) | API Key (free) | 100 calls/month | Forex rates |

---

## 9. IPO Data APIs

| API | URL | Auth | Free Tier | Data |
|:---|:---|:---|:---|:---|
| **Financial Modeling Prep — IPO** | `https://financialmodelingprep.com/stable/ipos-calendar` | API Key | 250/day | IPO calendar, prospectus, disclosure |
| **Finnhub — IPO Calendar** | `https://finnhub.io/api/v1/calendar/ipo?from=2026-01-01&to=2026-12-31` | API Key | 60/min | IPO calendar |
| **Alpha Vantage — IPO Calendar** | `https://www.alphavantage.co/query?function=IPO_CALENDAR&apikey=demo` | API Key | 25/day | CSV IPO data |
| **Investorgain** | [investorgain.com](https://www.investorgain.com/report/ipo-performance-tracker/1) | None (web) | Web scraping | Indian IPO tracker, subscription, listing |
| **Chittorgarh IPO** | [chittorgarh.com/ipo](https://www.chittorgarh.com/ipo/ipo-dashboard/33/) | None (web) | Web scraping | Indian IPO dashboard — subscription, GMP |
| **IPO Watch** | [ipowatch.in](https://ipowatch.in/) | None (web) | Web scraping | Indian IPO GMP, subscription status |
| **NSE — Forthcoming IPOs** | `https://www.nseindia.com/market-data/all-upcoming-issues-ipo` | None (web) | Rate-limited | NSE upcoming IPO list |
| **SEBI — IPO Filings** | `https://www.sebi.gov.in/sebiweb/other/OtherAction.do?doRecognisedFpi=yes&intmId=35` | None (web) | Unlimited | SEBI registered IPO filings |

---

## 10. Mutual Funds & ETF APIs

### Indian Mutual Funds

| API | URL | Auth | Free Tier | Data |
|:---|:---|:---|:---|:---|
| **MFAPI.in** | [mfapi.in](https://www.mfapi.in/) | None | Unlimited | All Indian mutual fund NAVs, historical data, scheme info |
| **AMFI India** | `https://www.amfiindia.com/spages/NAVAll.txt` | None | Unlimited | Daily NAV of all mutual funds (plain text) |
| **AMFI Nav History** | `https://portal.amfiindia.com/DownloadNAVHistoryReport_Po.aspx?frmdt=01-Jan-2026&todt=21-Mar-2026` | None | Unlimited | Historical NAV download |
| **Kuvera API** | [kuvera.in](https://kuvera.in/) | None (web) | Web scraping | MF data, returns, portfolio tracking |
| **Groww MF** | [groww.in/mutual-funds](https://groww.in/mutual-funds) | None (web) | Web scraping | MF data, returns, comparisons |
| **Value Research** | [valueresearchonline.com](https://www.valueresearchonline.com/) | None (web) | Web scraping | MF ratings, analysis, comparison |
| **Morning Star India** | [morningstar.in](https://www.morningstar.in/) | None (web) | Web scraping | MF ratings, analysis |
| **RapidAPI — Latest Mutual Fund NAV** | [rapidapi.com](https://rapidapi.com/suneetk92/api/latest-mutual-fund-nav/) | API Key | 500/month | Indian MF NAVs |
| **mftool** (Python library) | [NayakwadiS/mftool](https://github.com/NayakwadiS/mftool) | None | Unlimited (scrapes AMFI) | All Indian MF scheme codes, NAVs, historical data, scheme info. 229★ on GitHub. Install: `pip install mftool` |

### ETF APIs

| API | URL | Auth | Free Tier | Data |
|:---|:---|:---|:---|:---|
| **NSE ETF Endpoint** | `https://www.nseindia.com/api/etf` | None (needs cookies) | Rate-limited | All NSE-listed ETFs |
| **Yahoo Finance ETF** | `https://query1.finance.yahoo.com/v10/finance/quoteSummary/NIFTYBEES.NS?modules=topHoldings,price,summaryDetail` | None | Rate-limited | ETF holdings, NAV, performance |
| **FMP — ETF List** | `https://financialmodelingprep.com/stable/etf-list` | API Key | 250/day | Global ETFs |
| **FMP — ETF Holders** | `https://financialmodelingprep.com/stable/etf-holders?symbol=SPY` | API Key | 250/day | ETF holdings breakdown |

---

## 11. Cryptocurrency APIs

| API | URL | Auth | Free Tier | Data |
|:---|:---|:---|:---|:---|
| **CoinGecko** | [coingecko.com/api/v3](https://www.coingecko.com/api/v3) | None | 10-30 calls/min | 10k+ coins, prices, charts, market cap, exchanges |
| **CoinCap** | [coincap.io](https://docs.coincap.io/) | None | 200 calls/min | 1500+ coins, real-time prices, history |
| **CoinPaprika** | [coinpaprika.com](https://api.coinpaprika.com/) | None | Unlimited | 2500+ coins, OHLCV, market data |
| **CryptoCompare** | [cryptocompare.com](https://min-api.cryptocompare.com/) | API Key (free) | 100k calls/month | Historical, social, mining, wallets |
| **Binance** | [binance-docs.github.io](https://binance-docs.github.io/apidocs/spot/en/) | None (public) | Unlimited (public) | Spot, futures, OHLCV, order book, trades |
| **CoinMarketCap** | [coinmarketcap.com/api](https://coinmarketcap.com/api/) | API Key (free) | 10k calls/month | 9k+ coins, quotes, global metrics |
| **Messari** | [messari.io/api](https://messari.io/api) | API Key (free) | 20 calls/min | Crypto fundamentals, profiles, metrics |
| **Blockchain.com** | [blockchain.com/api](https://www.blockchain.com/api) | None | Unlimited | Bitcoin blockchain data, charts, stats |
| **WazirX** (Indian) | [wazirx.com/api](https://docs.wazirx.com/) | None (public) | Unlimited | Indian crypto exchange data, tickers |
| **CoinDCX** (Indian) | [coindcx.com/api](https://docs.coindcx.com/) | None (public) | Unlimited | Indian crypto exchange data |
| **Kraken** | [docs.kraken.com](https://docs.kraken.com/rest/) | None (public) | Unlimited (public) | OHLCV, order book, trades |

---

## 12. Forex & Currency Exchange APIs

| API | URL | Auth | Free Tier | Data |
|:---|:---|:---|:---|:---|
| **exchangerate.host** | [exchangerate.host](https://exchangerate.host/) | None | Unlimited | 170+ currencies, historical, conversion |
| **ExchangeRate-API** | [exchangerate-api.com](https://www.exchangerate-api.com/) | API Key (free) | 1500 calls/month | 160+ currencies |
| **Open Exchange Rates** | [openexchangerates.org](https://openexchangerates.org/) | API Key (free) | 1000 calls/month | 170+ currencies |
| **Fixer.io** | [fixer.io](https://fixer.io/) | API Key (free) | 100 calls/month | Real-time & historical forex |
| **Currency API (Free)** | [currencyapi.com](https://currencyapi.com/) | API Key (free) | 300 calls/month | 170+ currencies |
| **Frankfurter** | [frankfurter.app](https://www.frankfurter.app/) | None | Unlimited | ECB reference rates |
| **RBI Reference Rate** | [rbi.org.in](https://www.rbi.org.in/scripts/ReferenceRateArchive.aspx) | None | Unlimited | INR exchange rates |
| **OANDA (Rates)** | [oanda.com](https://www.oanda.com/currency-converter/) | None (web) | Web scraping | Real-time forex rates |
| **Twelve Data Forex** | [twelvedata.com](https://twelvedata.com/) | API Key | 800/day | 200+ forex pairs |
| **Alpha Vantage Forex** | [alphavantage.co](https://www.alphavantage.co/documentation/#fx) | API Key | 25/day | Forex rates, intraday, daily |

---

## 13. Commodities APIs

| API | URL | Auth | Free Tier | Data |
|:---|:---|:---|:---|:---|
| **Alpha Vantage Commodities** | [alphavantage.co](https://www.alphavantage.co/documentation/#commodities) | API Key | 25/day | WTI, Brent, Natural Gas, Copper, Wheat, etc. |
| **Metals API** | [metals-api.com](https://metals-api.com/) | API Key (free) | 50 calls/month | Gold, silver, platinum, palladium |
| **GoldAPI.io** | [goldapi.io](https://www.goldapi.io/) | API Key (free) | 300 calls/month | Precious metals prices |
| **MCX India** | [mcxindia.com](https://www.mcxindia.com/) | None (web) | Web scraping | Indian commodity prices |
| **FMP Commodities** | [financialmodelingprep.com](https://site.financialmodelingprep.com/developer/docs#commodity) | API Key | 250/day | Commodities quotes, historical |
| **Yahoo Finance Commodities** | `https://query1.finance.yahoo.com/v8/finance/chart/GC=F?range=6mo&interval=1d` | None | Rate-limited | Gold, silver, oil, etc. |
| **Oil Price API** | [oilpriceapi.com](https://www.oilpriceapi.com/) | API Key (free) | 100 calls/month | Crude oil prices |

---

## 14. Company Data & Filings

### Indian Company Data

| Source | URL | Auth | Data |
|:---|:---|:---|:---|
| **MCA (Ministry of Corporate Affairs)** | [mca.gov.in](https://www.mca.gov.in/) | Auth required | Company master data, annual returns, charges |
| **SEBI** | [sebi.gov.in](https://www.sebi.gov.in/) | None | Registered entities, orders, circulars |
| **Tofler** | [tofler.in](https://www.tofler.in/) | None (web) | Indian company financials, directors |
| **Zauba Corp** | [zaubacorp.com](https://www.zaubacorp.com/) | None (web) | Indian company info, directors, charges |
| **Screener.in** | [screener.in](https://www.screener.in/) | None (web) | Financials, peer comparison, charts |
| **Tijori Finance** | [tijorifinance.com](https://tijorifinance.com/) | None (web) | Deep company analysis |
| **Tickertape** | [tickertape.in](https://www.tickertape.in/) | None (web) | Stock screener, fundamentals, forecasts |

### US/Global Company Data

| Source | URL | Auth | Data |
|:---|:---|:---|:---|
| **SEC EDGAR** | [sec.gov/cgi-bin/browse-edgar](https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany) | None | All US SEC filings |
| **SEC EDGAR API** | `https://data.sec.gov/submissions/CIK{cik}.json` | None (rate-limited) | Company filings, facts |
| **SEC XBRL** | `https://data.sec.gov/api/xbrl/companyfacts/CIK{cik}.json` | None | Structured financial data |
| **OpenCorporates** | [opencorporates.com](https://opencorporates.com/) | None (limited) | Global company registry data |
| **Crunchbase** | [crunchbase.com](https://www.crunchbase.com/) | API Key | Limited | Startup/company data |
| **Clearbit** | [clearbit.com](https://clearbit.com/) | API Key (free) | 50 calls/month | Company logos, info |
| **FMP Company Profile** | `https://financialmodelingprep.com/stable/profile?symbol=AAPL` | API Key | 250/day | Full company profiles |

---

## 15. RSS Feeds & Direct Scraping Endpoints

### Fast-Hit Direct URLs (JSON/CSV, No Auth)

| URL | Data | Format |
|:---|:---|:---|
| `https://www.nseindia.com/api/marketStatus` | Market open/close status | JSON |
| `https://www.nseindia.com/api/allIndices` | All index values | JSON |
| `https://www.amfiindia.com/spages/NAVAll.txt` | All MF NAVs (daily) | TXT |
| `https://stooq.com/q/d/l/?s=RELIANCE.NS&i=d` | Historical prices (CSV) | CSV |
| `https://query1.finance.yahoo.com/v8/finance/chart/RELIANCE.NS?range=1d&interval=5m` | Intraday chart | JSON |
| `https://query1.finance.yahoo.com/v7/finance/quote?symbols=RELIANCE.NS,TCS.NS,INFY.NS` | Batch quotes | JSON |
| `https://news.google.com/rss/search?q=RELIANCE+stock&hl=en-IN` | Stock news RSS | XML |
| `https://www.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum&vs_currencies=inr` | Crypto prices in INR | JSON |
| `https://api.coincap.io/v2/assets` | Top crypto assets | JSON |
| `https://frankfurter.app/latest?from=USD&to=INR` | USD/INR rate | JSON |
| `https://api.coinpaprika.com/v1/tickers` | Crypto tickers | JSON |
| `https://data.sec.gov/submissions/CIK0000320193.json` | Apple SEC filings | JSON |
| `https://data.worldbank.org/indicator/NY.GDP.MKTP.CD?format=json` | World GDP data | JSON |
| `https://api.wazirx.com/sapi/v1/tickers/24hr` | Indian crypto tickers | JSON |
| `https://api.binance.com/api/v3/ticker/price` | All Binance prices | JSON |

### Scraping-Friendly Websites (Indian Market)

| Website | URL | What to Scrape |
|:---|:---|:---|
| **Screener.in** | `https://www.screener.in/company/RELIANCE/consolidated/` | Financials, ratios, charts |
| **Trendlyne** | `https://trendlyne.com/equity/RELIANCE/` | Technicals, fundamentals |
| **Moneycontrol** | `https://www.moneycontrol.com/india/stockpricequote/refineries/relianceindustries/RI` | Full stock data |
| **Tickertape** | `https://www.tickertape.in/stocks/reliance-industries-RELI` | Analysis, forecasts |
| **TradingView** | `https://www.tradingview.com/symbols/NSE-RELIANCE/` | Charts, technicals |
| **ET Markets** | `https://economictimes.indiatimes.com/reliance-industries-ltd/stocks/companyid-13215.cms` | Stock page |
| **Groww** | `https://groww.in/stocks/reliance-industries-ltd` | Stock data, MF data |
| **Zerodha Varsity** | `https://zerodha.com/varsity/` | Educational content |

---

## 16. Open-Source Charting & Visualization

| Library | GitHub | Language | Description |
|:---|:---|:---|:---|
| **Lightweight Charts** | [tradingview/lightweight-charts](https://github.com/tradingview/lightweight-charts) | JS/TS | TradingView's free charting library |
| **Recharts** | [recharts/recharts](https://github.com/recharts/recharts) | React | Composable charting for React (already in project) |
| **D3.js** | [d3/d3](https://github.com/d3/d3) | JS | Low-level data visualization |
| **Chart.js** | [chartjs/Chart.js](https://github.com/chartjs/Chart.js) | JS | Simple, flexible charts |
| **Apache ECharts** | [apache/echarts](https://github.com/apache/echarts) | JS | Full-featured charting with financial chart types |
| **Plotly.js** | [plotly/plotly.js](https://github.com/plotly/plotly.js) | JS | Scientific & financial charts |
| **Nivo** | [plouc/nivo](https://github.com/plouc/nivo) | React | Rich set of dataviz components |
| **Victory** | [FormidableLabs/victory](https://github.com/FormidableLabs/victory) | React | Composable React charting |
| **react-stockcharts** | [rrag/react-stockcharts](https://github.com/rrag/react-stockcharts) | React | Financial charting for React |
| **Visx** | [airbnb/visx](https://github.com/airbnb/visx) | React | Airbnb's low-level viz primitives |

---

## 17. Broker APIs (Indian — Free Tier)

| Broker | API URL | Auth | Free Tier | Features |
|:---|:---|:---|:---|:---|
| **Zerodha Kite Connect** | [kite.trade/docs](https://kite.trade/docs/connect/v3/) | API Key (paid) | Data free with subscription | Streaming quotes, historical, orders, portfolio |
| **Angel One SmartAPI** | [smartapi.angelone.in](https://smartapi.angelone.in/docs) | API Key (free) | Free | Quotes, historical data, orders, portfolio, **free WebSocket streaming**, option chain, market depth. Well-documented REST + WebSocket API |
| **Upstox** | [upstox.com/developer/api](https://upstox.com/developer/api-documentation/) | API Key (free) | Free | Quotes, historical, orders, portfolio, WebSocket |
| **5Paisa** | [5paisa.com](https://www.5paisa.com/developerapi) | API Key (free) | Free | Quotes, orders, portfolio |
| **Fyers** | [fyers.in/api](https://myapi.fyers.in/docs/) | API Key (free) | Free | Quotes, historical, orders, WebSocket |
| **Alice Blue** | [aliceblueonline.com](https://v2api.aliceblueonline.com/) | API Key (free) | Free | Trading + data API |
| **Dhan** | [dhanhq.co/docs](https://dhanhq.co/docs/v2/) | API Key (free) | Free | Market data, orders, portfolio, **WebSocket streaming** (100 instruments free, full market depth), historical data (tick-by-tick for 5 days), option chain, expired options data. Rate limits: 10 orders/sec, 5 data/sec, 100k data calls/day |
| **Shoonya (Finvasia)** | [shoonya.com](https://www.shoonya.com/) | API Key (free) | Free (zero brokerage) | Full trading + data API |
| **Flattrade** | [flattrade.in](https://flattrade.in/) | API Key (free) | Free | Trading + data API |
| **IIFL Markets** | [iiflsecurities.com](https://www.iiflsecurities.com/) | API Key | Limited | Trading API |

---

## 18. Alternative & Miscellaneous Data

### Social Sentiment & Alternative Data

| API | URL | Auth | Free Tier | Data |
|:---|:---|:---|:---|:---|
| **Reddit API** | [reddit.com/dev/api](https://www.reddit.com/dev/api/) | OAuth | 60 calls/min | r/IndianStreetBets, r/IndiaInvestments posts |
| **Twitter/X API** | [developer.twitter.com](https://developer.twitter.com/) | OAuth | Limited | FinTwit sentiment |
| **Stocktwits** | [stocktwits.com/developers](https://stocktwits.com/developers/docs) | None (public) | Unlimited public | Stock-specific social sentiment |
| **Google Trends** | [trends.google.com](https://trends.google.com/) | None | Unofficial API via pytrends | Search interest over time |
| **GitHub Trending** | [github.com/trending](https://github.com/trending) | None | Unlimited | Trending fintech repos |
| **Unusual Whales** | [unusualwhales.com](https://unusualwhales.com/) | API Key | Limited | Options flow, dark pool |

### Calendar & Events

| API | URL | Auth | Free Tier | Data |
|:---|:---|:---|:---|:---|
| **Finnhub Earnings Calendar** | [finnhub.io](https://finnhub.io/docs/api/earnings-calendar) | API Key | 60/min | Earnings dates, estimates |
| **FMP Earnings Calendar** | [financialmodelingprep.com](https://site.financialmodelingprep.com/developer/docs#calendar) | API Key | 250/day | Earnings, dividends, splits, IPOs, economic events |
| **Trading Economics Calendar** | [tradingeconomics.com](https://tradingeconomics.com/calendar) | API Key | Limited | Economic events, indicators |
| **Investing.com Calendar** | [investing.com](https://www.investing.com/economic-calendar/) | None (web) | Web scraping | Comprehensive economic calendar |

### Indian Government Data

| Source | URL | Auth | Data |
|:---|:---|:---|:---|
| **RBI DBIE** | [dbie.rbi.org.in](https://dbie.rbi.org.in/) | None | Interest rates, inflation, forex, money supply |
| **data.gov.in** | [data.gov.in](https://data.gov.in/) | API Key (free) | Economic indicators, census, demographics |
| **MOSPI** | [mospi.gov.in](https://mospi.gov.in/) | None | GDP, IIP, CPI statistics |
| **NSE Archives** | [archives.nseindia.com](https://archives.nseindia.com/) | None | Historical bhavcopy, circulars |
| **SEBI Data** | [sebi.gov.in](https://www.sebi.gov.in/) | None | FII/FPI data, mutual fund data, orders |

---

## 19. Quick Reference — Fastest No-Auth Endpoints

These endpoints require **zero authentication** and return data in **< 1 second**. Perfect for quick integration and prototyping.

### Instant JSON (No Auth, No Cookies)

```bash
# Crypto prices in INR
curl "https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum&vs_currencies=inr"

# All crypto tickers
curl "https://api.coincap.io/v2/assets?limit=100"

# Indian crypto exchange prices (WazirX)
curl "https://api.wazirx.com/sapi/v1/tickers/24hr"

# Binance all prices
curl "https://api.binance.com/api/v3/ticker/price"

# Currency exchange rates
curl "https://frankfurter.app/latest?from=USD&to=INR,EUR,GBP"

# Yahoo Finance quote (may need headers)
curl "https://query1.finance.yahoo.com/v8/finance/chart/RELIANCE.NS?range=5d&interval=1d"

# Yahoo Finance search
curl "https://query2.finance.yahoo.com/v1/finance/search?q=Reliance"

# CoinPaprika tickers
curl "https://api.coinpaprika.com/v1/tickers/btc-bitcoin"

# World Bank GDP
curl "https://api.worldbank.org/v2/country/IN/indicator/NY.GDP.MKTP.CD?format=json&date=2020:2025"

# All Indian MF NAVs (text)
curl "https://www.amfiindia.com/spages/NAVAll.txt"

# Historical stock CSV (Stooq)
curl "https://stooq.com/q/d/l/?s=reliance.ns&i=d"
```

### Requires Cookies/Headers (Server-Side Only)

```bash
# NSE quote (needs cookie from homepage first)
curl -H "User-Agent: Mozilla/5.0" -b "nse_cookies.txt" \
  "https://www.nseindia.com/api/quote-equity?symbol=RELIANCE"

# NSE market status
curl -H "User-Agent: Mozilla/5.0" -b "nse_cookies.txt" \
  "https://www.nseindia.com/api/marketStatus"

# NSE option chain
curl -H "User-Agent: Mozilla/5.0" -b "nse_cookies.txt" \
  "https://www.nseindia.com/api/option-chain-equities?symbol=NIFTY"
```

### RSS Feeds (XML, Always Available)

```bash
# Google News for a stock
curl "https://news.google.com/rss/search?q=RELIANCE+NSE+stock&hl=en-IN&gl=IN&ceid=IN:en"

# Moneycontrol top news
curl "https://www.moneycontrol.com/rss/MCtopnews.xml"

# Economic Times
curl "https://economictimes.indiatimes.com/rssfeedstopstories.cms"

# Livemint Markets
curl "https://www.livemint.com/rss/markets"
```

---

## API Comparison Matrix

| Feature | Yahoo Finance | NSE Direct | Alpha Vantage | Finnhub | FMP | Twelve Data | Dhan | CoinGecko |
|:---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| **Auth Required** | No | Cookies | API Key | API Key | API Key | API Key | OAuth | No |
| **Indian Stocks** | Yes (.NS/.BO) | Yes | Limited | No | Limited | Limited | Yes (all NSE/BSE) | No |
| **Real-time Quotes** | ~15min delay | Real-time | 15min delay | Real-time (US) | Real-time | Real-time | Real-time | Real-time (crypto) |
| **WebSocket Streaming** | No | No | No | Yes (US) | No | Yes (8 sym) | **Yes (free)** | No |
| **OHLCV Charts** | Yes | Intraday only | Yes | Yes | Yes | Yes | Yes | Yes (crypto) |
| **Fundamentals** | Yes | No | Yes | Yes | Yes | Yes | No | No |
| **F&O / Options** | Basic | Full chain | No | Yes (US) | No | No | Yes (full chain) | No |
| **News** | No | No | Yes | Yes | Yes | No | No | No |
| **Technical Indicators** | No (local) | No | 50+ | Aggregate | 7+ | 100+ | No | No |
| **Free Tier Calls** | Rate-limited | Aggressive | 25/day | 60/min | 250/day | 800/day | 100k/day | 10-30/min |
| **Indian Market Focus** | ⭐⭐⭐ Good | ⭐⭐⭐⭐⭐ | ⭐ Poor | ⭐ Poor | ⭐ Poor | ⭐⭐ Fair | ⭐⭐⭐⭐⭐ | N/A |
| **Speed** | Fast | Fast (cookies) | Medium | Fast | Fast | Fast | Fast | Fast |
| **CORS Friendly** | No (proxy) | No (proxy) | Yes | Yes | Yes | Yes | Yes | Yes |
| **Best For** | Charts + fundamentals | Indian market data | US technicals | US real-time | US fundamentals | Global technicals | Indian real-time | Crypto |

---

## Notes for Simplify Stock Analyzer Integration

### Currently Used in This Project

> All external API communication is handled via `server/proxy.js` (2678 lines) — a sophisticated Express proxy with cookie-managed NSE sessions, per-provider circuit breakers, token-bucket rate limiters, market-hours-aware TTL caching, request coalescing, LRU eviction, and file-based cache persistence.

**5 External Data Sources:**

| Source | Proxy Endpoints | What It Provides | Architecture Notes |
|:---|:---|:---|:---|
| **NSE India** | `/api/nse/quote`, `/api/nse/etf`, `/api/nse/index-info`, `/api/nse/index-constituents`, `/api/nse/option-chain`, `/api/nse/market-status`, `/api/nse/gainers-losers`, `/api/nse/trade-info`, `/api/nse/corporate-info`, `/api/nse/search`, `/api/nse/pre-open`, `/api/nse/market-turnover`, `/api/inav` | Live quotes, trade info (delivery %, market depth), option chains, market status, gainers/losers, ETF listings + iNAV, index data + constituents, pre-open data, turnover, search, corporate actions | Cookie jar (auto-refresh from homepage), aggressive rate limiting, circuit breaker with exponential backoff |
| **Yahoo Finance** | `/api/chart-candles`, `/api/etf-technicals`, `/api/technicals`, `/api/patterns`, `/api/fundamentals`, `/api/ltp`, `/api/depth`, `/api/search`, `/api/batch-quotes` | OHLCV candles (all timeframes), quoteSummary fallback for fundamentals, search, batch quotes. **Technical indicators computed locally** from raw candles: RSI, EMA, SMA, MACD, ADX, SuperTrend, Bollinger Bands | Indian tickers via `.NS`/`.BO` suffixes. Index mapping: NIFTY→^NSEI, SENSEX→^BSESN |
| **BSE India** | `/api/bse/quote` | BSE quote data for stocks not well-covered by NSE endpoint | Simpler integration — REST calls with basic headers |
| **Google News RSS** | `/api/news` | Stock-specific news headlines via RSS XML parsing | No auth, no rate limit, always available. Parsed server-side |
| **Groww MCP** | `/api/screener/fundamental`, `/api/screener/technical`, `/api/fno/*`, `/api/ipo`, `/api/portfolio`, `/api/positions`, `/api/margin`, `/api/mf`, `/api/calendar` | Fundamentals, pattern recognition, F&O analysis, IPO data, portfolio tracking, MF data, market calendar | JSON-RPC 2.0 via stdio subprocess (`@anthropic-ai/sdk` MCP client). **Admin-only** — gated behind auth verification |

**Additional Proxy Endpoints (computed/aggregated):**

| Endpoint | What It Does |
|:---|:---|
| `/api/movers` | Aggregates top gainers/losers across NSE indices |
| `/api/health` | Proxy health check — upstream connectivity, cache stats, circuit breaker status |
| `/api/cache-stats` | Cache hit/miss ratios, entry count, eviction stats |
| `/api/auth/verify` | Admin authentication for MCP-gated endpoints |

**Caching Architecture (3-tier):**
1. **Backend**: In-memory Map with LRU eviction (800 entries max), market-hours-aware TTLs via `getSmartTTL()`, file-based snapshot on shutdown
2. **Frontend**: sessionStorage with pre-population from stale cache via `peekCache()`
3. **Request coalescing**: `coalescedFetch()` deduplicates identical in-flight requests

### Recommended Additions (Prioritized by Impact)

> Prioritized based on actual project gaps identified in `living-notes.md` and proxy.js analysis.

#### 🔴 Priority 1 — Biggest Gap: Real-Time WebSocket Streaming

The project currently **polls** for price updates. Adding WebSocket streaming would eliminate polling overhead and provide true real-time data.

| Option | Cost | Instruments | Latency | Best For |
|:---|:---|:---|:---|:---|
| **Dhan WebSocket** | Free (with demat) | 100 instruments (free tier) | ~50ms | Best latency, easiest integration |
| **Shoonya (Finvasia) WebSocket** | Free (zero brokerage) | All NSE/BSE/MCX | ~200ms | All instruments, truly free |
| **Upstox WebSocket** | Free (with demat) | All NSE/BSE | ~100ms | All instruments, Protobuf binary |
| **Binance WebSocket** | Free (no auth) | All crypto pairs | ~100ms | Crypto dashboard (no account needed) |
| **CoinCap WebSocket** | Free (no auth) | 1500+ crypto | ~500ms | Simple crypto price ticker |

#### 🟡 Priority 2 — Easy Data Wins (No Auth Required)

| API | Use Case | Effort | Value |
|:---|:---|:---|:---|
| **MFAPI.in** | Indian mutual fund NAVs, historical data, scheme info | Low — simple REST, no auth | High — enables MF dashboard |
| **CoinGecko** | Crypto prices in INR, market cap, charts | Low — simple REST, no auth | Medium — crypto dashboard |
| **AMFI NAV txt** | Raw daily NAV file for all Indian MFs | Trivial — single text file parse | Medium — backup/complement to MFAPI |
| **Frankfurter** | USD/INR and other forex rates | Trivial — no auth | Medium — currency conversion |
| **WazirX** | Indian crypto exchange prices | Low — no auth | Low-Medium — Indian crypto context |

#### 🟢 Priority 3 — Enhanced Analytics (API Key Required)

| API | Use Case | Effort | Value |
|:---|:---|:---|:---|
| **Finnhub News + Sentiment** | Structured financial news with sentiment scores | Medium — API key, 60/min | High — sentiment overlays |
| **FMP Financial Scores** | Altman Z-Score, Piotroski Score, Dupont analysis | Medium — API key, 250/day | High — enhance scoring engine |
| **Alpha Vantage Technicals** | Pre-computed indicators to supplement local computation | Medium — API key, 25/day | Medium — reduce computation |

#### 🔵 Priority 4 — Advanced Features

| Addition | Use Case | Effort | Value |
|:---|:---|:---|:---|
| **CASParser** (Python) | Import portfolio from demat CAS statements | High — Python dependency | High — portfolio import feature |
| **mftool** (Python) | Programmatic MF data from AMFI | Medium — Python dependency | Medium — supplement MFAPI |
| **OpenBB Platform** | Unified data aggregator across 30+ sources | High — Python service | High — single API for everything |
| **NSE FII/DII endpoint** | Institutional buy/sell activity | Low — already have NSE cookies | Medium — institutional flow overlay |

---

## 20. Indian Government & Regulatory Data APIs

> **Round 3 Research** — Deep-dive into Indian government and regulatory data sources. Most of these do NOT have REST APIs; they are form-based portals requiring scraping or manual download.

### RBI (Reserve Bank of India)

| Source | URL | Auth | Access Method | Data |
|:---|:---|:---|:---|:---|
| **RBI DBIE (Database on Indian Economy)** | [dbie.rbi.org.in](https://dbie.rbi.org.in/) | None | Form-based portal (scraping required) | Repo rate, CRR, SLR, forex reserves, money supply, WPI, credit growth, monetary aggregates, banking statistics |
| **RBI Weekly Statistical Supplement** | [rbi.org.in/scripts/WSSView.aspx](https://www.rbi.org.in/scripts/WSSView.aspx) | None | HTML/PDF scraping | Weekly money market, forex, government securities data |
| **RBI Handbook of Statistics** | [rbi.org.in](https://www.rbi.org.in/scripts/AnnualPublications.aspx?head=Handbook%20of%20Statistics%20on%20Indian%20Economy) | None | PDF/Excel download | Comprehensive annual economic statistics |
| **RBI via jugaad-data** | PyPI: `jugaad-data` | None | Python library (recommended) | RBI reference rates (USD/INR, EUR/INR, GBP/INR, JPY/INR), historical rates from 2000+ |
| **RBI Press Releases** | [rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx](https://www.rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx) | None | RSS/HTML scraping | Monetary policy decisions, circulars, notifications |

> **Key insight:** RBI has NO REST API. Best programmatic access is via **jugaad-data** Python library for exchange rates, or web scraping for DBIE data.

### SEBI (Securities and Exchange Board of India)

| Source | URL | Auth | Access Method | Data |
|:---|:---|:---|:---|:---|
| **SEBI Data Portal** | [sebi.gov.in/statistics](https://www.sebi.gov.in/statistics.html) | None | HTML/PDF/Excel download | FPI flows, MF statistics, trading volumes, registered intermediaries |
| **SEBI RSS Feed** | `https://www.sebi.gov.in/sebi_data/RSSFeeds/RSSFeed.xml` | None | RSS (XML) | Circulars, press releases, orders |
| **SEBI SCORES** | [scores.sebi.gov.in](https://scores.sebi.gov.in/) | None | Web portal | Investor complaints data |
| **SEBI FPI Register** | [sebi.gov.in/fpi](https://www.sebi.gov.in/sebiweb/other/OtherAction.do?doRecognisedFpi=yes&intmId=14) | None | Web download | Registered Foreign Portfolio Investors list |

### data.gov.in (India Open Government Data)

| Detail | Value |
|:---|:---|
| **URL** | [data.gov.in](https://data.gov.in/) |
| **Auth** | API Key (free registration) |
| **Free Tier** | Unlimited API calls |
| **API Format** | REST JSON — `https://api.data.gov.in/resource/{resource_id}?api-key={key}&format=json` |
| **Total Datasets** | 4,000+ datasets |
| **Relevant Data** | CPI (Consumer Price Index), WPI (Wholesale Price Index), IIP (Index of Industrial Production), agricultural commodity prices, import/export trade statistics, census data, employment statistics, infrastructure data |
| **Integration** | Easy — standard REST with JSON response, pagination via `offset` and `limit` params |

### MOSPI (Ministry of Statistics)

| Source | URL | Auth | Data |
|:---|:---|:---|:---|
| **MOSPI Portal** | [mospi.gov.in](https://mospi.gov.in/) | None | GDP estimates (advance, quarterly), IIP, CPI, annual survey of industries |
| **NSO Publications** | [mospi.gov.in/publication](https://mospi.gov.in/publication) | None | Statistical Year Book India, national accounts |

> **Note:** MOSPI has NO API. Data is available as PDF/Excel publications only. Useful as reference but not for automated integration.

### MCA (Ministry of Corporate Affairs)

| Source | URL | Auth | Data |
|:---|:---|:---|:---|
| **MCA Portal** | [mca.gov.in](https://www.mca.gov.in/) | Login required | Company master data, director details, annual filings, charges |
| **MCA V3** | [mca.gov.in/content/mca/global/en/mca-v3.html](https://www.mca.gov.in/content/mca/global/en/mca-v3.html) | Login required | New integrated portal for company filings |

> **Note:** MCA requires authenticated login. No public API available. Third-party services like Tofler, Zauba Corp scrape MCA data.

### DGFT (Directorate General of Foreign Trade)

| Source | URL | Auth | Data |
|:---|:---|:---|:---|
| **DGFT Trade Statistics** | [dgft.gov.in](https://www.dgft.gov.in/) | None | Import/export trade data by HS code, country-wise trade stats |
| **Commerce Ministry Trade Data** | [tradestat.commerce.gov.in](https://tradestat.commerce.gov.in/) | None | Detailed India trade statistics, commodity-wise, country-wise |

---

## 21. WebSocket & Real-Time Streaming Feeds

> **Round 3 Research** — Comprehensive analysis of WebSocket streaming options. All Indian broker WebSockets require a demat account but are FREE (except Zerodha).

### Indian Broker WebSockets

| Broker | WebSocket URL | Auth | Free? | Instruments | Protocol | Latency |
|:---|:---|:---|:---|:---|:---|:---|
| **Upstox** | `wss://api.upstox.com/v2/feed/market-data-feed` | OAuth2 + Access Token | Yes (free with demat) | All NSE/BSE segments | Protobuf binary | ~100ms |
| **Fyers** | `wss://api-t1.fyers.in/socket/v3` | App ID + Access Token | Yes (free with demat) | All NSE/BSE, MCX | JSON | ~150ms |
| **Angel One** | Via SmartAPI WebSocket | API Key + JWT | Yes (free with demat) | All NSE/BSE, MCX | Binary | ~200ms |
| **Dhan** | `wss://api-feed.dhan.co` | Access Token | Yes (free with demat) | 100 instruments (free), full (paid) | Binary (Protobuf) | ~50ms |
| **Shoonya (Finvasia)** | Via NorenAPI WebSocket | Access Token | Yes (completely free, zero brokerage) | All NSE/BSE, MCX, CDS | JSON | ~200ms |
| **Flattrade** | Via NorenAPI WebSocket | Access Token | Yes (free with demat) | All NSE/BSE, MCX | JSON | ~200ms |
| **Alice Blue** | Via Ant WebSocket | API Key + Token | Yes (free with demat) | All NSE/BSE, MCX | JSON | ~200ms |
| **5Paisa** | Via 5Paisa SDK WebSocket | API Key + Token | Yes (free with demat) | All NSE/BSE, MCX | JSON | ~300ms |
| **Zerodha Kite Connect** | `wss://ws.kite.trade/` | API Key + Access Token | **PAID (₹2000/month)** | All NSE/BSE, MCX | Binary | ~50ms |

> **Recommendation:** For free real-time Indian market data, use **Dhan** (fastest, 100 free instruments), **Shoonya** (zero brokerage, all instruments), or **Upstox** (Protobuf, all instruments). Zerodha is the only paid option.

### Global Free WebSockets

| Source | WebSocket URL | Auth | Data | Notes |
|:---|:---|:---|:---|:---|
| **Binance** | `wss://stream.binance.com:9443/ws/{stream}` | None | Crypto spot — trades, kline, depth, ticker | Unlimited connections, most reliable |
| **Binance Futures** | `wss://fstream.binance.com/ws/{stream}` | None | Crypto futures — trades, kline, depth | Separate from spot |
| **CoinCap** | `wss://ws.coincap.io/prices?assets=bitcoin,ethereum` | None | Real-time crypto prices in USD | Simple JSON, good for dashboards |
| **Kraken** | `wss://ws.kraken.com` | None (public) | Crypto OHLCV, trades, order book, spread | Reliable, well-documented |
| **Finnhub** | `wss://ws.finnhub.io?token={api_key}` | API Key (free) | US stock trades (real-time), forex, crypto | Free tier: 50 symbols, delayed for some |
| **Polygon.io** | `wss://socket.polygon.io/stocks` | API Key (free) | US stock quotes, trades, aggregates | Free tier: 5 connections |
| **Twelve Data** | `wss://ws.twelvedata.com/v1` | API Key (free) | Stocks, forex, crypto price updates | Free tier: 8 symbols |
| **yliveticker** | PyPI: `yliveticker` | None | Yahoo Finance live price ticks | Unofficial, may break |
| **TradingView WebSocket** | Via tvdatafeed library (unofficial) | None | Global real-time charts | Scraping-based, fragile |

### WebSocket Integration Pattern (Node.js)

```javascript
// Example: Upstox WebSocket (Protobuf)
const WebSocket = require('ws');
const protobuf = require('protobufjs');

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
  // Decode protobuf binary → JSON
  const decoded = MarketDataFeed.decode(new Uint8Array(data));
  console.log(decoded);
});
```

```javascript
// Example: Binance WebSocket (No Auth)
const ws = new WebSocket('wss://stream.binance.com:9443/ws/btcusdt@ticker');
ws.on('message', (data) => {
  const ticker = JSON.parse(data);
  console.log(`BTC/USDT: ${ticker.c}`);  // Current price
});
```

```javascript
// Example: CoinCap WebSocket (No Auth)
const ws = new WebSocket('wss://ws.coincap.io/prices?assets=bitcoin,ethereum,dogecoin');
ws.on('message', (data) => {
  const prices = JSON.parse(data);
  console.log(prices);  // { bitcoin: "67234.12", ethereum: "3456.78" }
});
```

---

## 22. Additional Indian-Specific APIs & Platforms

> **Round 3 Research** — Indian fintech platforms, credit rating agencies, commodity exchanges, and depositories. Most of these do NOT have public APIs.

### Indian Fintech Platforms — API Availability

| Platform | Public API? | What's Available | Notes |
|:---|:---|:---|:---|
| **Tickertape** | **No API** | Web scraping only | Great stock screener, forecasts, peer comparison. URL pattern: `tickertape.in/stocks/{slug}` |
| **Smallcase** | **Partner API only** | Not available to public developers | Requires business partnership agreement |
| **INDMoney** | **No API** | App-only | Portfolio tracking, US stocks for Indian investors |
| **ET Money** | **No API** | App/web only | MF investments, NPS, insurance |
| **Paytm Money** | **No API** | App/web only | MF, stocks, IPO. Had an API briefly, now discontinued |
| **Groww** | **Unofficial endpoints only** | Web scraping, Groww MCP | Stocks, MF, IPO data. Already used in this project via MCP |
| **Kuvera** | **No API** | Web scraping possible | MF investments, goal-based planning |
| **Coin by Zerodha** | **No API** | App only | Direct MF investments |
| **Upstox** | **Yes — Full API** | REST + WebSocket | Already covered in Section 17 & 21 |

### Credit Rating Agencies (Indian)

| Agency | URL | Public API? | Data Available |
|:---|:---|:---|:---|
| **CRISIL** | [crisil.com](https://www.crisil.com/) | **No API** | Company ratings, research reports. Web scraping of rating lists possible |
| **ICRA** | [icra.in](https://www.icra.in/) | **No API** | Credit ratings, research. Rating search on website |
| **CARE Ratings** | [careratings.com](https://www.careratings.com/) | **No API** | Credit ratings. Rating search available |
| **India Ratings (Fitch)** | [indiaratings.co.in](https://www.indiaratings.co.in/) | **No API** | Credit ratings, research |
| **Acuité** | [acuite.in](https://www.acuite.in/) | **No API** | SME and mid-market ratings |

> **Note:** No Indian credit rating agency offers a public API. All require web scraping for programmatic access. Best approach: scrape rating lists periodically, cache results.

### Indian Commodity Exchanges

| Exchange | URL | Public API? | Data Available |
|:---|:---|:---|:---|
| **MCX (Multi Commodity Exchange)** | [mcxindia.com](https://www.mcxindia.com/) | **No free API** (paid data feed) | Gold, silver, crude, natural gas, metals, agri commodities |
| **MCX Bhavcopy** | [mcxindia.com/market-data](https://www.mcxindia.com/market-data/bhavcopy) | None (download) | Daily settlement prices, historical (Excel/CSV download) |
| **MCX Market Watch** | [mcxindia.com/market-data/spot-market-price](https://www.mcxindia.com/market-data/spot-market-price) | None (web scraping) | Live spot prices on web page |
| **NCDEX** | [ncdex.com](https://www.ncdex.com/) | **No free API** | Agricultural commodity futures — soybean, chana, castor seed, etc. |
| **NCDEX Bhavcopy** | [ncdex.com/MarketData](https://www.ncdex.com/MarketData/BhavCopy.aspx) | None (download) | Daily agricultural commodity prices |

> **Key insight:** MCX has NO free API — data feed is a paid subscription. However, bhavcopy (daily settlement prices) can be downloaded for free, and the market watch page can be scraped.

### NSDL / CDSL (Depositories)

| Source | URL | Public Data? | Notes |
|:---|:---|:---|:---|
| **NSDL** | [nsdl.co.in](https://nsdl.co.in/) | **No public API** | CAS (Consolidated Account Statement) via investor login only |
| **CDSL** | [cdslindia.com](https://www.cdslindia.com/) | **No public API** | CAS via investor login only |
| **NSDL Corporate Announcements** | [nsdl.co.in/downloadables](https://nsdl.co.in/downloadables/index.php) | Download | Corporate action data files |
| **CDSL Beneficial Owner Count** | [cdslindia.com](https://www.cdslindia.com/Publications/BOPosition.html) | Download | Demat account statistics — useful for retail participation trends |

### CAMS / KFintech (MF RTAs)

| Source | URL | Public API? | Notes |
|:---|:---|:---|:---|
| **CAMS (CAMSOnline)** | [camsonline.com](https://www.camsonline.com/) | **Investor login only** | MF Consolidated Account Statement |
| **KFintech (Karvvy)** | [kfintech.com](https://www.kfintech.com/) | **Investor login only** | MF Consolidated Account Statement |
| **MF Central** | [mfcentral.com](https://www.mfcentral.com/) | **Investor login only** | Unified MF view across RTAs |

> **Note:** CAMS and KFintech do NOT have public APIs. Access to mutual fund portfolio data requires investor PAN-based login. For MF data, use **MFAPI.in** or **AMFI NAV data** instead.

### MCP Servers for Indian Markets

> MCP (Model Context Protocol) servers expose Indian market data to AI assistants via JSON-RPC 2.0. Groww MCP is already integrated in this project.

| MCP Server | GitHub | Auth | Data | Notes |
|:---|:---|:---|:---|:---|
| **Groww MCP** ⭐ | Internal (stdio subprocess) | Admin-only | Fundamentals, patterns, screener, IPOs, portfolio, MF, calendar | **Already used in this project** — spawned as child process via `@anthropic-ai/sdk` MCP client. Admin-gated. |
| **nse-bse-mcp** | [GitHub: nse-bse-mcp](https://github.com/SearchingAlpha/nse-bse-mcp) | None | NSE/BSE quotes, market status, indices, gainers/losers | Open-source MCP server wrapping NSE/BSE APIs. Can be used with Claude, Cursor, etc. |
| **indian-trading-skills** | [GitHub: indian-trading-skills](https://github.com/rk-vashista/indian-trading-skills) | None | NSE/BSE data via Claude skills | Claude AI skills for Indian stock market analysis |

**MCP Integration Pattern (already in proxy.js):**

```javascript
// How Groww MCP is used in this project (server/proxy.js)
const { Client } = require('@anthropic-ai/sdk');
const mcpClient = new Client({ transport: new StdioClientTransport({ command: 'node', args: ['path/to/groww-mcp'] }) });
// JSON-RPC 2.0 calls:
const result = await mcpClient.callTool({ name: 'get_stock_fundamentals', arguments: { symbol: 'RELIANCE' } });
```

### CAS / Portfolio Parsers

> Parse demat Consolidated Account Statements (CAS) from NSDL, CDSL, CAMS, and KFintech to extract portfolio holdings programmatically.

| Library | GitHub | Language | Description |
|:---|:---|:---|:---|
| **CASParser** | [codereverser/casparser](https://github.com/codereverser/casparser) | Python | Parse NSDL/CDSL/CAMS/KFintech CAS PDFs → structured portfolio data. Supports multiple statement formats. |
| **casparser-isin** | [codereverser/casparser-isin](https://github.com/codereverser/casparser-isin) | Python | ISIN database companion for CASParser — maps ISINs to fund names |
| **hisaab** | [BennyThadikaran/hisaab](https://github.com/BennyThadikaran/hisaab) | Python | Trading journal for Indian brokers — import trades from broker contract notes |

---

## 23. Alternative Data Sources (Non-Traditional)

> **Round 3 Research** — Non-traditional/alternative data sources that can serve as economic proxies and sentiment indicators for the Indian market.

### Google Trends (Search Interest as Market Proxy)

| Detail | Value |
|:---|:---|
| **URL** | [trends.google.com](https://trends.google.com/) |
| **Library** | `pytrends` — Python library (PyPI: `pytrends`, v4.9.4, actively maintained) |
| **Auth** | None (but rate-limited, may require rotating proxies for heavy use) |
| **Indian Market Use Cases** | Track search interest for "Nifty", "stock market crash", "SIP", "mutual fund", specific company names |
| **Data** | Interest over time (0-100 scale), related queries, regional interest, real-time trending |
| **Integration** | `from pytrends.request import TrendReq; pytrends = TrendReq(hl='en-IN', geo='IN')` |
| **Gotchas** | Google may block aggressive scraping; use with delays. Not suitable for real-time, best for weekly/monthly trend overlays |

### Vehicle Registration Data (Auto Sector Proxy)

| Detail | Value |
|:---|:---|
| **URL** | [vahan.parivahan.gov.in/vahan4dashboard](https://vahan.parivahan.gov.in/vahan4dashboard/) |
| **Auth** | None (public dashboard) |
| **Data** | Monthly vehicle registrations by manufacturer, fuel type, vehicle class, state-wise |
| **Indian Market Relevance** | **Excellent proxy for auto sector stocks** — Maruti Suzuki, Tata Motors, M&M, Hero MotoCorp, Bajaj Auto, TVS Motor |
| **Integration** | Web scraping of dashboard (JavaScript-rendered, may need Puppeteer/Playwright) |
| **Update Frequency** | Monthly, ~15 day lag |

### GST Revenue Data (Economic Health Proxy)

| Detail | Value |
|:---|:---|
| **URL** | [gst.gov.in](https://www.gst.gov.in/) / Press releases from PIB |
| **Auth** | None |
| **Data** | Monthly GST collection figures (published via press release on 1st of each month) |
| **Relevance** | Strong proxy for economic activity — higher GST = more consumption = bullish |
| **Integration** | Scrape PIB press releases or set up RSS monitoring. Manual dataset available on data.gov.in |

### Electricity Generation Data (Industrial Proxy)

| Detail | Value |
|:---|:---|
| **URL** | [cea.nic.in](https://cea.nic.in/) — Central Electricity Authority |
| **Auth** | None |
| **Data** | Daily power generation (thermal, hydro, nuclear, renewable), plant-wise, state-wise |
| **Relevance** | Proxy for industrial activity — power sector stocks (NTPC, Power Grid, Tata Power, Adani Green) |
| **Integration** | Excel/PDF download from CEA portal. Also available on data.gov.in API |

### Railway Freight Data (Logistics Proxy)

| Detail | Value |
|:---|:---|
| **URL** | [indianrailways.gov.in](https://indianrailways.gov.in/) |
| **Auth** | None |
| **Data** | Monthly freight loading data (million tonnes), revenue earning freight traffic |
| **Relevance** | Proxy for industrial output and logistics demand — correlates with mining, steel, cement stocks |
| **Integration** | Monthly press releases, data.gov.in |

### Cement & Steel Production Data

| Source | URL | Data | Relevance |
|:---|:---|:---|:---|
| **DIPP Dashboard** | [dpiit.gov.in](https://dpiit.gov.in/) | Index of Industrial Production (IIP) by sector | Manufacturing proxy |
| **JPC (Joint Plant Committee)** | [jpcindiansteel.nic.in](https://www.jpcindiansteel.nic.in/) | Monthly steel production/consumption stats | Steel sector proxy (Tata Steel, JSW, SAIL) |
| **CMA (Cement Manufacturers)** | [cmaindia.org](https://www.cmaindia.org/) | Cement dispatch data | Cement sector (UltraTech, Ambuja, ACC) |

### Reddit Sentiment (Indian Market Communities)

| Detail | Value |
|:---|:---|
| **URL** | [reddit.com/r/IndianStreetBets](https://reddit.com/r/IndianStreetBets), [reddit.com/r/IndiaInvestments](https://reddit.com/r/IndiaInvestments) |
| **Auth** | Reddit API (OAuth, free, 60 calls/min) |
| **Data** | Post titles, comments, upvotes — sentiment analysis |
| **Relevant Subreddits** | `r/IndianStreetBets` (400k+ members, meme-heavy), `r/IndiaInvestments` (300k+ members, serious discussion), `r/IndianStockMarket`, `r/DalalStreetBets` |
| **Libraries** | Python: `praw` (Python Reddit API Wrapper), Node.js: `snoowrap` |
| **Use Case** | Retail sentiment indicator, trending stock detection, IPO hype gauge |

### Weather Data (Agriculture Proxy)

| API | URL | Auth | Free Tier | Relevance |
|:---|:---|:---|:---|:---|
| **Open-Meteo** | [open-meteo.com](https://open-meteo.com/) | None | Unlimited | Monsoon prediction affects agri, FMCG, rural economy stocks |
| **OpenWeatherMap** | [openweathermap.org](https://openweathermap.org/) | API Key (free) | 1000 calls/day | Historical weather, forecasts, Indian cities |
| **IMD (India Meteorological Dept)** | [mausam.imd.gov.in](https://mausam.imd.gov.in/) | None | Rainfall data, cyclone alerts | Monsoon forecasts (critical for Kharif crop) |
| **Visual Crossing** | [visualcrossing.com](https://www.visualcrossing.com/) | API Key (free) | 1000 records/day | Historical weather data for India |

### India Trade Data (Import/Export)

| Source | URL | Auth | Data |
|:---|:---|:---|:---|
| **Commerce Ministry** | [tradestat.commerce.gov.in](https://tradestat.commerce.gov.in/) | None | Export/import by commodity, country, HS code |
| **DGFT** | [dgft.gov.in](https://dgft.gov.in/) | None | IEC data, export incentives, trade policy |
| **data.gov.in Trade Datasets** | [data.gov.in](https://data.gov.in/) | API Key (free) | India trade statistics via REST API |
| **UN Comtrade** | [comtrade.un.org](https://comtrade.un.org/) | API Key (free) | Global bilateral trade data (India-specific filters) |
| **World Bank WITS** | [wits.worldbank.org](https://wits.worldbank.org/) | None | Trade indicators, tariffs, NTMs for India |

---

## 24. Comprehensive Finance Libraries & Platforms

> **Round 3 Research** — Analysis of major finance libraries, their maintenance status, and Indian market coverage.

### Library Status Matrix

| Library | Language | Version | Last Updated | Status | Indian Market? | Notes |
|:---|:---|:---|:---|:---|:---|:---|
| **jugaad-data** | Python | v0.33.1 | Mar 2026 | **Active** | **Excellent** | NSE stocks, F&O, indices, bhavcopy, RBI rates. Best Indian library |
| **yfinance** | Python | v0.2.54+ | Mar 2026 | **Active** | Good (`.NS`, `.BO`) | 22k+ GitHub stars. Works for Indian stocks via Yahoo Finance |
| **OpenBB Platform** | Python | v4.7.1 | Mar 2026 | **Active** | Indirect (via yfinance) | 30+ data providers, unified API. `RELIANCE.NS` works. No native NSE provider |
| **FinanceToolkit** | Python | v1.9.8 | Mar 2026 | **Active** | Limited | 150+ financial ratios, models. US-focused but works with any data |
| **pandas-ta** | Python | v0.3.14b1 | 2023 | **Maintained** | N/A (compute-only) | 130+ technical indicators. Works with any OHLCV data |
| **ta-lib** | Python/C | v0.5.1 | 2024 | **Maintained** | N/A (compute-only) | 200+ indicators. Gold standard for technical analysis |
| **yahoo-finance2** | Node.js | v2.13+ | 2026 | **Active** | Good (`.NS`, `.BO`) | Best Node.js Yahoo Finance library |
| **bsedata** | Python | v0.6.0 | 2024 | **Maintained** | BSE only | BSE stock quotes, top gainers/losers |
| **nsetools** | Python | v1.0.12 | 2023 | **Stale** | NSE only | May break with NSE website changes |
| **nsepy** | Python | v0.8 | 2021 | **Stale** | NSE only | Historical data fetcher. Breaks periodically |
| **pandas-datareader** | Python | v0.10.0 | Jul 2021 | **Stale/Dead** | No | Many data sources broken (Yahoo, Google). Use yfinance instead |
| **investpy** | Python | — | Archived | **Dead** | Was good | Investing.com blocked scraping. Repository archived. Do NOT use |
| **pytrends** | Python | v4.9.4 | 2025 | **Active** | Yes (geo='IN') | Google Trends API. Useful for sentiment overlays |

### OpenBB Platform (Deep Dive)

| Detail | Value |
|:---|:---|
| **URL** | [openbb.co](https://openbb.co/) / [GitHub](https://github.com/OpenBB-finance/OpenBB) |
| **Version** | v4.7.1 (Mar 2026) |
| **Stars** | 34k+ |
| **Auth** | Free (open-source), some data providers need their own API keys |
| **Architecture** | Platform SDK with pluggable data providers (extensions) |
| **Data Providers** | 30+ including: yfinance, Alpha Vantage, FMP, Polygon, Tiingo, FRED, Intrinio, SEC, CoinGecko, etc. |
| **Indian Stocks** | Via yfinance provider — `obb.equity.price.historical("RELIANCE.NS", provider="yfinance")` |
| **Key Features** | Unified API across all providers, automatic data standardization, extensible, CLI + Python SDK + API server |
| **Limitation** | No native NSE/BSE provider. Indian data quality depends on Yahoo Finance |
| **Integration Complexity** | Medium — Python SDK or self-hosted API server. Could serve as a backend aggregator |

### FinanceToolkit (Deep Dive)

| Detail | Value |
|:---|:---|
| **URL** | [GitHub: JerBouma/FinanceToolkit](https://github.com/JerBouma/FinanceToolkit) |
| **Version** | v1.9.8 (Mar 2026) |
| **Stars** | 4k+ |
| **Auth** | FMP API key (free tier works) |
| **Features** | 150+ financial ratios, Dupont analysis, DCF models, risk metrics, technical indicators, economics |
| **Indian Stocks** | Works with FMP tickers — `RELIANCE.NS` may be available depending on FMP coverage |
| **Limitation** | Primarily designed for US/global stocks with FMP data. Indian coverage depends on FMP |

### awesome-quant Highlights (GitHub)

| Library | Stars | Language | Description | Indian Relevance |
|:---|:---|:---|:---|:---|
| **Zipline** | 17k+ | Python | Algorithmic trading backtester (Quantopian) | Can backtest Indian strategies with custom data |
| **Backtrader** | 13k+ | Python | Python backtesting framework | Works with any OHLCV data including Indian stocks |
| **QuantLib** | 5k+ | C++/Python | Quantitative finance library — pricing, risk | Universal financial math |
| **bt** | 2k+ | Python | Flexible backtesting framework | Works with pandas DataFrames |
| **vectorbt** | 4k+ | Python | Fast vectorized backtesting | Works with any data |
| **lean** | 9k+ | C# | QuantConnect's algo trading engine | Has India data provider |
| **freqtrade** | 31k+ | Python | Crypto trading bot | Supports Indian crypto exchanges (WazirX) |
| **jesse** | 5k+ | Python | Algo-trading framework | Crypto-focused |
| **FinRL** | 10k+ | Python | Deep reinforcement learning for finance | Research-oriented |
| **alphalens** | 3k+ | Python | Performance analysis of alpha factors | Works with any stock data |

### Portfolio Optimization Libraries

| Library | Stars | Language | GitHub | Description |
|:---|:---|:---|:---|:---|
| **PyPortfolioOpt** | 4.5k+ | Python | [robertmartin8/PyPortfolioOpt](https://github.com/robertmartin8/PyPortfolioOpt) | Mean-variance optimization, Black-Litterman, HRP, efficient frontier. Works with any return data. |
| **Riskfolio-Lib** | 3k+ | Python | [dcajasn/Riskfolio-Lib](https://github.com/dcajasn/Riskfolio-Lib) | Portfolio optimization with risk budgeting, CVaR, hierarchical clustering. 30+ risk measures. |
| **skfolio** | 1k+ | Python | [skfolio/skfolio](https://github.com/skfolio/skfolio) | Scikit-learn compatible portfolio optimization — mean-risk, HRP, ensemble methods, cross-validation. |
| **empyrical** | 1.2k+ | Python | [quantopian/empyrical](https://github.com/quantopian/empyrical) | Risk/return metrics — Sharpe, Sortino, max drawdown, alpha, beta. Used by pyfolio. |
| **quantstats** | 4.5k+ | Python | [ranaroussi/quantstats](https://github.com/ranaroussi/quantstats) | Portfolio analytics & reporting — tearsheets, HTML reports, 50+ risk metrics. |
| **pyfolio** | 5.5k+ | Python | [quantopian/pyfolio](https://github.com/quantopian/pyfolio) | Portfolio & risk analytics — tearsheets, round-trip analysis, Bayesian analysis. |

### Backtesting Frameworks (Deep Dive)

| Library | Stars | Language | GitHub | Key Features |
|:---|:---|:---|:---|:---|
| **backtrader** | 13k+ | Python | [mementum/backtrader](https://github.com/mementum/backtrader) | Event-driven, live trading support, 100+ indicators, broker emulation. Works with any OHLCV. |
| **zipline-reloaded** | 1k+ | Python | [stefan-jansen/zipline-reloaded](https://github.com/stefan-jansen/zipline-reloaded) | Modernized Zipline (Quantopian). Pipeline API, event-driven, extensible data bundles. |
| **vectorbt** | 4k+ | Python | [polakowo/vectorbt](https://github.com/polakowo/vectorbt) | Blazing fast vectorized backtesting with NumPy. 1000x faster than event-driven for simple strategies. |
| **Backtesting.py** | 5k+ | Python | [kernc/Backtesting.py](https://github.com/kernc/Backtesting.py) | Lightweight backtesting with interactive Bokeh plots. Simple API, good for rapid prototyping. |
| **nautilus_trader** | 2k+ | Python/Rust | [nautechsystems/nautilus_trader](https://github.com/nautechsystems/nautilus_trader) | High-performance algo trading platform. Rust core, Python API, live + backtest. |
| **hftbacktest** | 2k+ | Rust/Python | [nkaz001/hftbacktest](https://github.com/nkaz001/hftbacktest) | High-frequency trading backtester. Tick-by-tick simulation, latency modeling. |
| **freqtrade** | 31k+ | Python | [freqtrade/freqtrade](https://github.com/freqtrade/freqtrade) | Crypto trading bot — backtesting, hyperparameter optimization, Telegram integration. |

### AI/ML for Finance

| Library | Stars | Language | GitHub | Description |
|:---|:---|:---|:---|:---|
| **FinRL** | 10k+ | Python | [AI4Finance-Foundation/FinRL](https://github.com/AI4Finance-Foundation/FinRL) | Deep reinforcement learning for automated trading. Supports stock, crypto, forex. |
| **Qlib** | 15k+ | Python | [microsoft/qlib](https://github.com/microsoft/qlib) | Microsoft's AI-oriented quantitative platform. Factor mining, model training, backtesting pipeline. |
| **vnpy** | 24k+ | Python | [vnpy/vnpy](https://github.com/vnpy/vnpy) | Python-based open-source quantitative trading system. Event-driven, supports CTP and many exchanges. |

### Data Storage for Financial Time-Series

| Library | Stars | Language | GitHub | Description |
|:---|:---|:---|:---|:---|
| **ArcticDB** | 1.5k+ | Python/C++ | [man-group/ArcticDB](https://github.com/man-group/ArcticDB) | High-performance time-series database by Man Group. Stores DataFrames efficiently, versioned. |
| **exchange_calendars** | 400+ | Python | [geiger-to/exchange_calendars](https://github.com/geiger-to/exchange_calendars) | Trading calendars for 50+ exchanges including NSE India (XNSE) and BSE (XBOM). |
| **pandas_market_calendars** | 700+ | Python | [rsheftel/pandas_market_calendars](https://github.com/rsheftel/pandas_market_calendars) | Market calendars as pandas extensions. NSE India supported. |

### Node.js / JavaScript Finance Libraries

| Library | NPM Package | Description | Status |
|:---|:---|:---|:---|
| **yahoo-finance2** | `yahoo-finance2` | Yahoo Finance API wrapper | Active, recommended |
| **technicalindicators** | `technicalindicators` | 100+ technical indicators | Maintained |
| **stock-nse-india** | `stock-nse-india` | NSE India data fetcher | Small, maintained |
| **indian-stock-exchange** | `indian-stock-exchange` | NSE/BSE data | Small, may be stale |
| **nse-js** | `nse-js` | NSE API wrapper | Small |
| **ta.js** | `ta.js` | Technical analysis in JavaScript | Small |

---

## 25. What Has NO Free API — Dead Ends Reference

> **Round 3 Research** — Exhaustive list of platforms/services that do NOT have free APIs, to save future research time.

### No Public API Available

| Platform/Service | Category | Why No API | Alternative |
|:---|:---|:---|:---|
| **Tickertape** | Indian stock screener | No API program | Web scraping |
| **Smallcase** | Thematic investing | Partner-only API | None |
| **INDMoney** | Portfolio tracker | App-only | None |
| **ET Money** | MF platform | App-only | MFAPI.in for MF data |
| **Paytm Money** | MF/Stocks | Discontinued API | Use broker APIs |
| **CAMS/KFintech** | MF RTAs | Investor login only | MFAPI.in for NAV data |
| **MF Central** | MF aggregator | Investor login only | MFAPI.in for NAV data |
| **CRISIL/ICRA/CARE** | Credit ratings | No API | Scrape rating pages |
| **MCX** | Commodity exchange | Paid data feed only | Bhavcopy download, broker APIs |
| **NCDEX** | Agri commodities | Paid data feed | Bhavcopy download |
| **NSDL/CDSL** | Depositories | Investor login only | None |
| **MCA** | Company filings | Login required | Tofler, Zauba Corp (scrapers) |
| **RBI DBIE** | Central bank data | Form-based portal | jugaad-data library, web scraping |
| **MOSPI** | Government statistics | PDF/Excel only | data.gov.in for some datasets |
| **CMIE** | Economic database | **Paid only** (expensive) | data.gov.in, RBI DBIE |

### Dead/Deprecated Libraries (Do NOT Use)

| Library | Reason | Replacement |
|:---|:---|:---|
| **investpy** | Repository archived, Investing.com blocks scraping | yfinance, jugaad-data |
| **pandas-datareader** | Last release Jul 2021, many sources broken | yfinance (for Yahoo), direct API calls |
| **fix-yahoo-finance** | Deprecated, merged into yfinance | yfinance |
| **googlefinance** | Google Finance API was shut down | yfinance |
| **iexfinance** | IEX Cloud restructured, old library broken | Direct IEX API calls |

### Zerodha Kite Connect — Paid Exception

> Zerodha is the ONLY Indian broker that charges for API access: **₹2,000/month** for Kite Connect. All other brokers (Upstox, Fyers, Angel One, Dhan, Shoonya, Flattrade, Alice Blue, 5Paisa) offer free API access with a demat account.

---

## License & Legal Notes

- Most APIs listed here are free for **personal and educational use**.
- Some APIs (Yahoo Finance, NSE, BSE) are meant for personal use and may have terms restricting commercial redistribution.
- Always check individual API terms of service before production deployment.
- Rate limiting is the primary constraint — implement caching (which this project already does well).
- Web scraping should respect `robots.txt` and terms of service.

---

> **This document is a living reference.** APIs change, rate limits shift, and new services emerge. Contributions welcome.
