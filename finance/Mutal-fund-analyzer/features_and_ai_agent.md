# FundLens — New Features & AI Agent Cost Analysis

---

## Part 1: New Features That Can Be Added

### 🔥 High Impact (Build Next)

| # | Feature | Tier | Why It Matters | Effort |
|---|---------|------|---------------|--------|
| 1 | **🤖 FundLens AI Agent** (detailed below) | Pro | The single biggest differentiator. "Ask anything about any fund in natural language." No competitor has this inline. | High |
| 2 | **Portfolio Overlap Detector** | Pro | "You own 3 large-cap funds — 60% of your holdings are the same stocks." Users on Reddit consistently ask for this. Kuvera has a basic version. | Medium |
| 3 | **Sector/Market-Cap Allocation Chart** | Trial+ | Pie chart showing where your portfolio actually sits (IT 25%, Banking 30%, etc). Groww shows this per-fund but not across portfolio. | Medium |
| 4 | **XIRR Calculator per Holding** | Pro | True annualized return for each holding based on purchase date + current NAV. Zerodha/Kuvera have this; FundLens doesn't yet. | Low |
| 5 | **Portfolio Health Score** | Pro | Single 0-100 score: diversification + overlap + expense ratio drag + concentration risk. ET Money has a version. | Medium |
| 6 | **Goal-Based SIP Planner** | Free | "I want ₹50L in 10 years" → "You need ₹25K/mo SIP at 12% CAGR." Drives organic SEO traffic. | Low |
| 7 | **Fund vs. Index Overlay Chart** | Trial+ | On Fund Detail page: overlay fund NAV against Nifty 50/Sensex to visually see alpha generation. | Low |
| 8 | **Tax Harvesting Calculator** | Pro | "Sell ₹1L of LTCG tax-free units this year before March 31." Actionable, unique. | Medium |
| 9 | **PDF Report Export** | Pro | One-click branded PDF of fund analysis or comparison. Key for advisors/RIAs. | Medium |
| 10 | **Peer Comparison** | Trial+ | On Fund Detail page: "This fund ranks #3 out of 47 in Large Cap category by Sharpe Ratio." | Medium |

### ✅ Quick Wins (Low Effort, High Value)

| # | Feature | Tier | Effort |
|---|---------|------|--------|
| 11 | **Shareable comparison links** (already works via URL params) | Free | Done ✅ |
| 12 | **Fund Detail → "Similar Funds" suggestions** | Free | Low |
| 13 | **Dark/Light mode toggle** | Free | Low |
| 14 | **PWA support** (installable on mobile) | Free | Low |
| 15 | **Keyboard shortcuts** (/ to search, Esc to close) | Free | Tiny |

### 🔮 Future / Phase 2

| # | Feature | Tier | Notes |
|---|---------|------|-------|
| 16 | **Debt Fund Metrics** (YTM, Modified Duration, Credit Quality) | Free | Placeholder already in categoryConfig.js |
| 17 | **ETF/Index Tracking Error Analysis** | Free | Placeholder exists |
| 18 | **WhatsApp/Email Alerts** ("NAV crossed ATH", "Drawdown > 10%") | Pro | Requires backend |
| 19 | **CAS Import** (parse CAMS/KFintech statement) | Pro | Complex but powerful |
| 20 | **White-Label Reports for RIAs** | ₹999/mo tier | B2B feature |

---

## Part 2: The AI Agent — Design & Architecture

### What It Does

A conversational AI assistant embedded in FundLens that can answer questions like:

```
"Compare SBI Blue Chip vs Axis Bluechip. Which has better risk-adjusted returns?"
"Is Parag Parikh Flexi Cap too concentrated in top holdings?"
"What's the best large cap fund by Sharpe ratio in the last 3 years?"
"My portfolio has 3 flexi-cap funds. Is there too much overlap?"
"Should I worry about the current drawdown in Mirae Asset Large Cap?"
"Explain what Sortino ratio means in simple terms"
```

### Architecture

```
┌──────────────────────────────────────────────────────┐
│  User types question in FundLens AI chat panel       │
└──────────────┬───────────────────────────────────────┘
               │
               ▼
┌──────────────────────────────────────────────────────┐
│  Client-Side Pre-Processing                          │
│  • Extract fund names/codes from query               │
│  • Fetch relevant metrics from cache/API             │
│  • Build structured context (JSON metrics)           │
└──────────────┬───────────────────────────────────────┘
               │
               ▼
┌──────────────────────────────────────────────────────┐
│  LLM API Call (via your proxy server)                │
│                                                      │
│  System Prompt (~800 tokens, CACHED):                │
│  "You are FundLens AI. You analyze Indian mutual     │
│   funds. You never give buy/sell advice. You only    │
│   explain data. Use the provided metrics JSON..."    │
│                                                      │
│  User Context (~500-2000 tokens):                    │
│  { fundA: { sharpe: 1.2, alpha: 3.1, ... },         │
│    fundB: { sharpe: 0.8, alpha: -1.2, ... },         │
│    userQuestion: "Which is better?" }                │
│                                                      │
│  Response (~300-800 tokens)                          │
└──────────────┬───────────────────────────────────────┘
               │
               ▼
┌──────────────────────────────────────────────────────┐
│  Response rendered in chat UI with:                  │
│  • Markdown formatting                               │
│  • Inline fund links                                 │
│  • Disclaimer footer                                 │
└──────────────────────────────────────────────────────┘
```

### Key Design Decisions

| Decision | Choice | Why |
|----------|--------|-----|
| **Where to run** | Server-side (proxy server already exists) | API keys must not be exposed client-side |
| **Context strategy** | Fetch metrics client-side → send as JSON to LLM | Avoids RAG complexity. FundLens already computes all metrics. Just serialize and send. |
| **Prompt caching** | System prompt cached (saves 90% on repeated calls) | System prompt is identical for every user |
| **Conversation memory** | Last 3 turns only (sliding window) | Controls token bloat. MF analysis doesn't need deep history. |
| **Safety** | Hard-coded disclaimer. System prompt prohibits "buy"/"sell"/"invest in" language | SEBI compliance. FundLens is not a registered advisor. |
| **Rate limiting** | Pro: 30 queries/day. Trial: 10 queries/day | Controls cost |

---

## Part 3: AI Agent Cost Analysis

### Model Comparison (April 2026 Pricing)

| Model | Input $/1M tokens | Output $/1M tokens | Quality for MF analysis | Recommendation |
|-------|-------------------|--------------------|-----------------------|----------------|
| **Gemini 2.5 Flash-Lite** | $0.10 | $0.40 | Good for simple Q&A | ✅ **Best for FundLens** |
| **Gemini 2.5 Flash** | $0.30 | $2.50 | Great for complex analysis | Fallback for hard queries |
| **GPT-4o mini** | $0.15 | $0.60 | Great, slightly better reasoning | Good alternative |
| **GPT-5.4 Nano** | $0.20 | $1.25 | Good for simple tasks | Overkill for simple, underkill for complex |
| **Claude Haiku 4.5** | $1.00 | $5.00 | Excellent quality | Too expensive for volume |

### Cost Per Query Breakdown

**Typical FundLens AI query:**

| Component | Tokens | Notes |
|-----------|--------|-------|
| System prompt | ~800 | Cached after first call (90% discount) |
| User context (metrics JSON) | ~1,200 | 2-3 fund metrics serialized |
| User question | ~50 | Short natural language |
| Conversation history (3 turns) | ~600 | Sliding window |
| **Total Input** | **~2,650** | ~800 cached + ~1,850 uncached |
| **Output (response)** | **~500** | Concise analysis paragraph |

#### Cost per query by model:

| Model | Input Cost | Output Cost | **Total per Query** |
|-------|-----------|-------------|---------------------|
| **Gemini 2.5 Flash-Lite** | ₹0.013 | ₹0.017 | **₹0.03** (~$0.0003) |
| **Gemini 2.5 Flash** | ₹0.047 | ₹0.105 | **₹0.15** (~$0.0018) |
| **GPT-4o mini** | ₹0.033 | ₹0.025 | **₹0.06** (~$0.0007) |
| **Claude Haiku 4.5** | ₹0.221 | ₹0.209 | **₹0.43** (~$0.005) |

> [!TIP]
> **Gemini 2.5 Flash-Lite at ₹0.03 per query is absurdly cheap.** Even at 30 queries/day per user, that's only ₹0.90/user/day = ₹27/user/month.

### Monthly Infrastructure Cost Projections

#### Scenario A: 100 Active Pro Users (Early Stage)

| Item | Cost/month |
|------|-----------|
| Gemini API (100 users × 15 avg queries/day × 30 days) | ₹1,350 (~$16) |
| Server (existing proxy, minimal extra load) | ₹0 (already running) |
| **Total** | **~₹1,350/mo** |
| **Revenue** (100 × ₹149/mo) | **₹14,900/mo** |
| **Margin** | **91%** |

#### Scenario B: 1,000 Active Pro Users (Growth)

| Item | Cost/month |
|------|-----------|
| Gemini API (1K users × 15 queries/day × 30 days) | ₹13,500 (~$160) |
| Server upgrade (rate limiting, logging) | ₹2,000 (~$24) |
| **Total** | **~₹15,500/mo** |
| **Revenue** (1K × ₹149/mo) | **₹1,49,000/mo** |
| **Margin** | **90%** |

#### Scenario C: 10,000 Active Pro Users (Scale)

| Item | Cost/month |
|------|-----------|
| Gemini API (10K × 10 avg queries/day × 30 days) | ₹90,000 (~$1,070) |
| Server infrastructure (load balancing, caching) | ₹15,000 (~$178) |
| Monitoring & logging | ₹5,000 (~$60) |
| **Total** | **~₹1,10,000/mo** |
| **Revenue** (10K × ₹149/mo) | **₹14,90,000/mo** |
| **Margin** | **93%** |

> [!IMPORTANT]
> **The AI agent is extremely profitable.** At ₹0.03/query with Gemini Flash-Lite, the API cost is negligible compared to the ₹149/mo subscription revenue. The AI agent alone justifies the Pro subscription — it's the killer feature that makes FundLens irreplaceable.

### Free Tier Option (Using Gemini Free Tier)

Google offers **1,500 free requests/day** for Gemini 2.5 Flash. This means:

| Scenario | Allocation |
|----------|-----------|
| Give free users 3 AI queries/day | Supports ~500 free users/day before hitting limit |
| Give trial users 10 queries/day | Supports ~150 trial users/day |
| Pro users routed to paid API (no limit) | Unlimited within rate limit |

**Recommendation:** Use Google's free tier for Free/Trial users. Route Pro users through paid API with prompt caching. This means **zero AI cost until you have paying users.**

---

## Part 4: AI Agent — What Questions It Answers

### Category 1: Fund Analysis (Single Fund)
```
"Is HDFC Mid Cap good?"
→ Pulls metrics, generates: "HDFC Mid-Cap Opportunities has a 3Y CAGR 
   of 18.2% with a Sharpe of 1.1 (Good). Max drawdown is 28% which is 
   moderate for mid-caps. Positive months: 62%. The fund has generated 
   alpha of +3.2% over Nifty 50 — the manager is adding value."
```

### Category 2: Comparison (Multiple Funds)
```
"Compare SBI Blue Chip vs Axis Bluechip vs Mirae Asset Large Cap"
→ Pulls all 3 fund metrics, generates comparative analysis with 
   winner/loser per dimension.
```

### Category 3: Portfolio Questions
```
"I hold Parag Parikh Flexi, HDFC Mid Cap, and SBI Small Cap. 
 Am I diversified enough?"
→ Analyzes category spread, cap allocation, overlap potential.
```

### Category 4: Educational
```
"What is Calmar ratio and why does it matter?"
→ Plain English explanation with FundLens context.
```

### Category 5: Screening (Future)
```
"Show me large cap funds with Sharpe > 1 and alpha > 2%"
→ Queries FundLens data, returns filtered results.
```

---

## Part 5: Recommended Model Selection

### Two-Tier Routing Strategy

```
┌─────────────────┐     ┌──────────────────────────┐
│  Simple Query    │────▶│  Gemini 2.5 Flash-Lite   │
│  (educational,   │     │  Cost: ₹0.03/query       │
│   single metric) │     │  Latency: ~300ms          │
└─────────────────┘     └──────────────────────────┘

┌─────────────────┐     ┌──────────────────────────┐
│  Complex Query   │────▶│  Gemini 2.5 Flash        │
│  (comparison,    │     │  Cost: ₹0.15/query       │
│   portfolio,     │     │  Latency: ~800ms          │
│   multi-fund)    │     │  Better reasoning         │
└─────────────────┘     └──────────────────────────┘
```

**Simple vs Complex classifier:** Rule-based (no LLM needed)
- Contains 1 fund name → Simple
- Contains "compare", "vs", "better", multiple fund names → Complex
- Contains "portfolio", "diversif", "overlap" → Complex
- Educational keywords ("what is", "explain", "how does") → Simple

---

## Part 6: Implementation Roadmap

### Phase 1 (Week 1-2): Foundation
- [ ] Add AI chat panel UI component (slide-in drawer)
- [ ] Add `/api/ai/chat` endpoint to proxy server
- [ ] Implement Gemini Flash-Lite integration with system prompt
- [ ] Add prompt caching for system prompt
- [ ] Rate limiting (Pro: 30/day, Trial: 10/day, Free: 3/day)

### Phase 2 (Week 3): Intelligence
- [ ] Client-side metric serialization (fund → JSON for LLM context)
- [ ] Two-tier model routing (simple → Flash-Lite, complex → Flash)
- [ ] Conversation memory (3-turn sliding window)
- [ ] Inline fund links in AI responses

### Phase 3 (Week 4): Polish
- [ ] Suggested questions per page context
- [ ] "Ask about this fund" button on Fund Detail page
- [ ] "Analyze my comparison" button on Compare page
- [ ] Streaming responses (token-by-token rendering)
- [ ] Usage tracking dashboard for cost monitoring

### Phase 4 (Month 2+): Advanced Features
- [ ] Portfolio Overlap Detector
- [ ] Sector/Cap Allocation Chart
- [ ] XIRR per holding
- [ ] Portfolio Health Score
- [ ] Fund vs. Index overlay chart

---

## Summary

| Decision | Answer |
|----------|--------|
| **Best model** | Gemini 2.5 Flash-Lite (₹0.03/query) |
| **Fallback model** | Gemini 2.5 Flash (₹0.15/query) for complex queries |
| **Cost at 1K users** | ~₹15,500/mo total |
| **Revenue at 1K users** | ~₹1,49,000/mo |
| **Margin** | **90%+** |
| **Free tier AI** | Use Google's free 1,500 RPD for non-paying users |
| **Rate limits** | Free: 3/day, Trial: 10/day, Pro: 30/day |
| **Biggest risk** | Not cost. It's prompt quality. Must invest in prompt engineering to prevent hallucinated financial advice. |

> [!CAUTION]
> **SEBI Compliance:** The AI agent must NEVER give investment advice ("buy this fund", "sell that fund"). It must only explain data. Every response must include a disclaimer. The system prompt must hard-block advisory language. This is non-negotiable — FundLens is not a registered investment advisor.
