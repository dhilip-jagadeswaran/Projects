/**
 * SEBI Fund Category Definitions
 * All 36+ sub-categories organized by major category
 */

export const CATEGORY_COLORS = {
  equity:  { bg: 'rgba(59, 130, 246, 0.12)', text: '#3b82f6', border: 'rgba(59, 130, 246, 0.25)' },
  debt:    { bg: 'rgba(245, 158, 11, 0.12)', text: '#f59e0b', border: 'rgba(245, 158, 11, 0.25)' },
  hybrid:  { bg: 'rgba(34, 197, 94, 0.12)', text: '#22c55e', border: 'rgba(34, 197, 94, 0.25)' },
  index:   { bg: 'rgba(249, 115, 22, 0.12)', text: '#f97316', border: 'rgba(249, 115, 22, 0.25)' },
  solution:{ bg: 'rgba(244, 63, 94, 0.12)', text: '#f43f5e', border: 'rgba(244, 63, 94, 0.25)' },
  fof:     { bg: 'rgba(168, 85, 247, 0.12)', text: '#a855f7', border: 'rgba(168, 85, 247, 0.25)' },
  bond:    { bg: 'rgba(20, 184, 166, 0.12)', text: '#14b8a6', border: 'rgba(20, 184, 166, 0.25)' },
};

export const CATEGORIES = [
  {
    id: 'equity',
    name: 'Equity Funds', experienceLevel: 'intermediate',
    emoji: '🔵',
    color: CATEGORY_COLORS.equity,
    description: 'Invest primarily in stocks. Higher risk, higher potential returns over long term.',
    subCategories: [
      {
        id: 'large-cap', name: 'Large Cap Fund', experienceLevel: 'beginner',
        description: 'Top 100 companies by market cap. Most stable among equity.',
        risk: 'Moderately High', horizon: '5+ years', taxation: 'Equity (LTCG 12.5% after ₹1.25L)',
        suitability: 'Investors seeking stable equity growth with lower volatility than mid/small cap.',
        facts: [
          'Must invest min 80% in top 100 stocks by market cap (SEBI mandated).',
          'Blue-chip companies — Reliance, TCS, HDFC Bank typically dominate.',
          'Suitable as a core portfolio holding for most equity investors.',
        ],
      },
      {
        id: 'mid-cap', name: 'Mid Cap Fund', experienceLevel: 'intermediate',
        description: 'Companies ranked 101–250 by market cap. Growth-oriented with higher volatility.',
        risk: 'High', horizon: '7+ years', taxation: 'Equity (LTCG 12.5% after ₹1.25L)',
        suitability: 'Investors with above-average risk appetite seeking higher long-term growth.',
        facts: [
          'Must invest min 65% in mid cap stocks (SEBI mandated).',
          'Higher return potential than large cap but steeper drawdowns in corrections.',
          'Historically outperformed large cap over 10-year rolling periods.',
        ],
      },
      {
        id: 'small-cap', name: 'Small Cap Fund', experienceLevel: 'advanced',
        description: 'Companies ranked 251+ by market cap. Highest growth potential — and highest risk.',
        risk: 'Very High', horizon: '8–10+ years', taxation: 'Equity (LTCG 12.5% after ₹1.25L)',
        suitability: 'Aggressive investors with long time horizon and tolerance for steep short-term losses.',
        facts: [
          'Must invest min 65% in small cap stocks (SEBI mandated).',
          'Can fall 50–60% in market downturns — requires conviction & patience.',
          'Liquidity risk is real — fund managers may gate redemptions during stress.',
        ],
      },
      {
        id: 'large-mid-cap', name: 'Large & Mid Cap Fund', experienceLevel: 'intermediate',
        description: 'Mandatory blend of top 100 and 101–250 ranked companies.',
        risk: 'High', horizon: '5–7+ years', taxation: 'Equity (LTCG 12.5% after ₹1.25L)',
        suitability: 'Investors wanting exposure to both stability and growth in a single fund.',
        facts: [
          'Min 35% each in large cap and mid cap (SEBI mandated).',
          'No flexibility to go all-in on large cap in downturns — always mid cap exposure.',
          'Good middle-ground for investors unsure about pure mid cap risk.',
        ],
      },
      {
        id: 'multi-cap', name: 'Multi Cap Fund', experienceLevel: 'advanced',
        description: 'Mandatory 25% each in large, mid, and small cap — truly diversified.',
        risk: 'Very High', horizon: '7+ years', taxation: 'Equity (LTCG 12.5% after ₹1.25L)',
        suitability: 'Investors seeking broad market exposure across all market cap segments.',
        facts: [
          'Introduced in 2020 — stricter than flexi cap (min 25% each enforced by SEBI).',
          'More volatile than large cap due to forced small cap exposure.',
          'Better diversification across economic cycles than single-cap funds.',
        ],
      },
      {
        id: 'flexi-cap', name: 'Flexi Cap Fund', experienceLevel: 'intermediate',
        description: 'No fixed allocation — fund manager freely decides the market cap mix.',
        risk: 'High', horizon: '5+ years', taxation: 'Equity (LTCG 12.5% after ₹1.25L)',
        suitability: 'Investors who trust active management and want tactical market cap flexibility.',
        facts: [
          'Min 65% in equity — manager can shift entire equity to large or small cap.',
          'Among the most popular categories with the largest AUM.',
          'Performance varies widely based on manager\'s market-cap calls.',
        ],
      },
      {
        id: 'dividend-yield', name: 'Dividend Yield Fund', experienceLevel: 'intermediate',
        description: 'Invests in stocks with high dividend payouts relative to price.',
        risk: 'Moderately High', horizon: '5+ years', taxation: 'Equity (LTCG 12.5% after ₹1.25L)',
        suitability: 'Investors preferring relatively stable companies with income-generating characteristics.',
        facts: [
          'Min 65% in dividend-yielding stocks (SEBI mandated).',
          'Dividend from the fund is taxed at slab rate — only NAV growth is tax-efficient.',
          'Typically less volatile than growth funds; companies tend to be mature and cash-generative.',
        ],
      },
      {
        id: 'value-contra', name: 'Value Fund', experienceLevel: 'intermediate',
        description: 'Invests in undervalued or out-of-favour stocks trading below intrinsic value.',
        risk: 'High', horizon: '5–7+ years', taxation: 'Equity (LTCG 12.5% after ₹1.25L)',
        suitability: 'Patient, contrarian investors comfortable with extended periods of underperformance.',
        facts: [
          'Min 65% in value or contra stocks (SEBI mandated).',
          'Value funds can underperform for years before the market re-rates stocks.',
          'Ex-Wipro, ITC, PSU banks have been classic value plays in Indian markets.',
        ],
      },
      {
        id: 'focused', name: 'Focused Fund', experienceLevel: 'intermediate',
        description: 'High-conviction portfolio of maximum 30 stocks across market caps.',
        risk: 'High', horizon: '5–7+ years', taxation: 'Equity (LTCG 12.5% after ₹1.25L)',
        suitability: 'Investors seeking concentrated alpha from a manager\'s best ideas.',
        facts: [
          'SEBI cap: max 30 stocks — every pick must count.',
          'Can significantly outperform or underperform broad index.',
          'Higher stock-specific risk — one bad bet has outsized impact.',
        ],
      },
      {
        id: 'sectoral-thematic', name: 'Sectoral / Thematic', experienceLevel: 'advanced',
        description: 'Concentrated in a specific sector (IT, Pharma, Banking) or theme (ESG, Manufacturing, Consumption).',
        risk: 'Very High', horizon: '5–7+ years', taxation: 'Equity (LTCG 12.5% after ₹1.25L)',
        suitability: 'Investors with high conviction in a specific sector or macro theme.',
        facts: [
          'Min 80% in the designated sector or theme (SEBI mandated).',
          'NO diversification benefit — entire downside concentrated in one area.',
          'Timing matters enormously; entry at peak of a cycle destroys returns.',
        ],
      },
    ],
  },
  {
    id: 'debt',
    name: 'Debt Funds', experienceLevel: 'intermediate',
    emoji: '🟡',
    color: CATEGORY_COLORS.debt,
    description: 'Invest in bonds and fixed-income instruments. Lower risk than equity.',
    subCategories: [
      {
        id: 'overnight', name: 'Overnight Fund', experienceLevel: 'beginner',
        description: 'Invests in securities with a 1-day maturity — virtually zero interest rate risk.',
        risk: 'Very Low', horizon: '1 day – 1 week', taxation: 'Debt (slab rate)',
        suitability: 'Parking surplus cash for a day or a few days. Better than a savings account for very short duration.',
        facts: [
          'Invests in TREPS (Tri-party repos) maturing the next day.',
          'No credit risk, no duration risk — safest debt fund category.',
          'Returns track the overnight RBI repo rate closely.',
        ],
      },
      {
        id: 'liquid', name: 'Liquid Fund', experienceLevel: 'beginner',
        description: 'Invests in money market instruments with up to 91-day maturity.',
        risk: 'Very Low', horizon: '1 week – 3 months', taxation: 'Debt (slab rate)',
        suitability: 'Emergency fund parking, short-term surplus; alternative to savings account.',
        facts: [
          'SEBI mandates max 91-day maturity for all instruments.',
          'Redemption same or next business day — highly liquid.',
          'Historically returns 0.5–1% more than savings account.',
        ],
      },
      {
        id: 'ultra-short', name: 'Ultra Short Duration Fund', experienceLevel: 'intermediate',
        description: 'Portfolio Macaulay duration of 3–6 months.',
        risk: 'Low', horizon: '3–6 months', taxation: 'Debt (slab rate)',
        suitability: 'Short-term goals, better yields than liquid fund with marginally more risk.',
        facts: [
          'Slightly higher credit risk than liquid — some funds hold lower-rated paper.',
          'Duration 3–6 months means modest sensitivity to interest rate changes.',
          'Good alternative to FDs for a 3–6 month horizon.',
        ],
      },
      {
        id: 'low-duration', name: 'Low Duration Fund', experienceLevel: 'intermediate',
        description: 'Portfolio Macaulay duration of 6–12 months.',
        risk: 'Low to Moderate', horizon: '6–12 months', taxation: 'Debt (slab rate)',
        suitability: 'Investors with a 6–12 month horizon seeking better returns than ultra-short funds.',
        facts: [
          'Higher yield potential than ultra-short but slightly more rate sensitivity.',
          'Can include instruments with up to 2-year maturities.',
          'Watch for credit quality — some funds chase yield with lower-rated paper.',
        ],
      },
      {
        id: 'money-market', name: 'Money Market Fund', experienceLevel: 'beginner',
        description: 'Invests in instruments with up to 1-year maturity — T-Bills, CDs, CPs.',
        risk: 'Low', horizon: '3–12 months', taxation: 'Debt (slab rate)',
        suitability: 'Conservative investors seeking stable, liquid returns for up to 1 year.',
        facts: [
          'Typically high credit quality — mostly AAA or sovereign instruments.',
          'Good option for corporate treasury management.',
          'Less common than liquid/ultra-short but very stable return profile.',
        ],
      },
      {
        id: 'short-duration', name: 'Short Duration Fund', experienceLevel: 'intermediate',
        description: 'Portfolio Macaulay duration of 1–3 years.',
        risk: 'Moderate', horizon: '1–3 years', taxation: 'Debt (slab rate)',
        suitability: 'Investors with 1–3 year goals wanting better returns than FDs with moderate risk.',
        facts: [
          'Benefits when interest rates fall (bond prices rise).',
          'Hurt when rates rise — check portfolio duration before investing.',
          'Often used as a FD alternative for the 1–3 year window.',
        ],
      },
      {
        id: 'medium-duration', name: 'Medium Duration Fund', experienceLevel: 'intermediate',
        description: 'Portfolio Macaulay duration of 3–4 years.',
        risk: 'Moderate to High', horizon: '3–4 years', taxation: 'Debt (slab rate)',
        suitability: 'Investors comfortable with some volatility seeking better medium-term yields.',
        facts: [
          'More sensitive to rate changes than short duration funds.',
          'Returns can be lumpy — can deliver 12%+ or near 0% depending on rate cycle.',
          'Ideal to invest when rates are near peak and expected to fall.',
        ],
      },
      {
        id: 'medium-long', name: 'Medium to Long Duration Fund', experienceLevel: 'intermediate',
        description: 'Portfolio Macaulay duration of 4–7 years.',
        risk: 'High', horizon: '4–7 years', taxation: 'Debt (slab rate)',
        suitability: 'Tactical investors betting on falling interest rates over 4–7 year horizon.',
        facts: [
          'High duration = amplified gains when rates fall, significant losses when rates rise.',
          'Not suitable as a buy-and-hold for most retail investors.',
          'Institutional and sophisticated investors dominate this category.',
        ],
      },
      {
        id: 'long-duration', name: 'Long Duration Fund', experienceLevel: 'advanced',
        description: 'Portfolio Macaulay duration of 7+ years — maximum interest rate sensitivity.',
        risk: 'Very High', horizon: '7+ years', taxation: 'Debt (slab rate)',
        suitability: 'Sophisticated investors with a strong view on long-term rate trajectory.',
        facts: [
          '30-year G-Secs are common holdings — very high duration.',
          'A 1% fall in rates can boost returns by 7–10%+ in this category.',
          'Can lose heavily if rates rise — not for the faint-hearted.',
        ],
      },
      {
        id: 'dynamic-bond', name: 'Dynamic Bond Fund', experienceLevel: 'intermediate',
        description: 'Fund manager actively shifts duration across short to long based on rate outlook.',
        risk: 'Moderate to High', horizon: '3+ years', taxation: 'Debt (slab rate)',
        suitability: 'Investors who want a "hands-off" approach to rate cycle investing.',
        facts: [
          'Manager can move from overnight to 30-year duration — wide mandate.',
          'Quality of returns depends heavily on manager\'s interest rate calls.',
          'Ideal when you\'re unsure about rates but want debt with some upside.',
        ],
      },
      {
        id: 'corporate-bond', name: 'Corporate Bond Fund', experienceLevel: 'intermediate',
        description: 'Min 80% invested in highest-rated (AA+ and above) corporate bonds.',
        risk: 'Low to Moderate', horizon: '1–3 years', taxation: 'Debt (slab rate)',
        suitability: 'Conservative investors wanting higher yields than sovereign funds with tight credit controls.',
        facts: [
          'SEBI mandates min 80% in AA+ or above — very high credit quality.',
          'Slightly higher yields than gilt/PSU funds due to corporate credit spread.',
          'Relatively stable category — popular with both retail and institutional.',
        ],
      },
      {
        id: 'credit-risk', name: 'Credit Risk Fund', experienceLevel: 'advanced',
        description: 'Min 65% in below-AA rated bonds — higher yield, higher default risk.',
        risk: 'High', horizon: '3+ years', taxation: 'Debt (slab rate)',
        suitability: 'Risk-tolerant investors seeking higher fixed-income yields; NOT for conservative investors.',
        facts: [
          'Franklin Templeton crisis (2020) exposed the liquidity risk in this category.',
          'One default can wipe out months of yield advantage.',
          'Requires careful fund house due diligence — credit research quality is critical.',
        ],
      },
      {
        id: 'banking-psu', name: 'Banking and PSU Fund', experienceLevel: 'intermediate',
        description: 'Min 80% in debt of banks, PSUs, and Public Financial Institutions.',
        risk: 'Low to Moderate', horizon: '1–3 years', taxation: 'Debt (slab rate)',
        suitability: 'Conservative investors wanting credit-safe debt with slightly better yields than gilt.',
        facts: [
          'Implicitly backed by the government — near-sovereign credit quality.',
          'Popular with risk-averse investors post the credit crises of 2018–2020.',
          'Generally higher yielding than gilts due to PSU credit spread over G-Sec.',
        ],
      },
      {
        id: 'gilt', name: 'Gilt Fund', experienceLevel: 'intermediate',
        description: 'Min 80% in central or state government securities — zero credit risk.',
        risk: 'Moderate to High', horizon: '3–5+ years', taxation: 'Debt (slab rate)',
        suitability: 'Investors seeking sovereign safety, willing to accept duration/rate risk.',
        facts: [
          'No credit risk — backed by Government of India.',
          'Duration risk is key — returns swing widely with RBI rate changes.',
          'Best entry point: when RBI is at peak rate cycle and cuts are expected.',
        ],
      },
      {
        id: 'gilt-10y', name: 'Gilt (10-Year Constant Duration)', experienceLevel: 'intermediate',
        description: 'Maintains portfolio duration at exactly 10 years using government securities.',
        risk: 'High', horizon: '5–7+ years', taxation: 'Debt (slab rate)',
        suitability: 'Tactical investors specifically targeting the 10-year rate benchmark.',
        facts: [
          'Duration is always maintained at 10 years — unique mandate.',
          'Highly sensitive to the 10-year G-Sec yield movement.',
          'Used by institutional investors to take a precise rate bet.',
        ],
      },
      {
        id: 'floater', name: 'Floater Fund', experienceLevel: 'intermediate',
        description: 'Min 65% in floating rate instruments — coupon resets with market rates.',
        risk: 'Low', horizon: '6 months – 2 years', taxation: 'Debt (slab rate)',
        suitability: 'Investors in a rising rate environment wanting protection against rate hikes.',
        facts: [
          'Floating rate bonds reset coupon periodically (e.g., every 90 days).',
          'When RBI hikes, yields on floating paper rise — less NAV impact than fixed rate.',
          'Some funds use derivatives to convert fixed bonds into synthetic floaters.',
        ],
      },
    ],
  },
  {
    id: 'hybrid',
    name: 'Hybrid Funds', experienceLevel: 'intermediate',
    emoji: '🟢',
    color: CATEGORY_COLORS.hybrid,
    description: 'Mix of equity and debt. Balance between growth and stability.',
    subCategories: [
      {
        id: 'conservative-hybrid', name: 'Conservative Hybrid Fund', experienceLevel: 'beginner',
        description: '75–90% in debt, 10–25% in equity — predominantly a debt fund.',
        risk: 'Low to Moderate', horizon: '2–3+ years', taxation: 'Debt (slab rate on gains)',
        suitability: 'Retirees or conservative investors wanting a small equity upside without equity risk.',
        facts: [
          'Taxed as debt fund — equity allocation less than 65%.',
          'Provides modest equity upside while anchoring the portfolio in fixed income.',
          'Less volatile than aggressive hybrid; returns likely beat pure debt over 3+ years.',
        ],
      },
      {
        id: 'balanced-hybrid', name: 'Balanced Hybrid Fund', experienceLevel: 'intermediate',
        description: '40–60% equity, 40–60% debt — no arbitrage allowed by SEBI.',
        risk: 'Moderate', horizon: '3–5 years', taxation: 'Debt (slab rate)',
        suitability: 'True balanced exposure seekers — equal weight to growth and stability.',
        facts: [
          'Very few funds exist in this category — most migrated to aggressive hybrid.',
          'Taxed as debt — less than 65% equity.',
          'No arbitrage overlay allowed — simpler, cleaner allocation vs aggressive hybrid.',
        ],
      },
      {
        id: 'aggressive-hybrid', name: 'Aggressive Hybrid Fund', experienceLevel: 'intermediate',
        description: '65–80% equity, 20–35% debt — equity-dominant hybrid.',
        risk: 'High', horizon: '5+ years', taxation: 'Equity (LTCG 12.5% after ₹1.25L)',
        suitability: 'Investors wanting equity growth with a built-in debt cushion to dampen drawdowns.',
        facts: [
          'Tax-efficient — equity treatment due to 65%+ in stocks.',
          'Known as "Balanced Advantage" by marketing but SEBI calls it Aggressive Hybrid.',
          'Debt portion provides partial downside buffer vs pure equity funds.',
        ],
      },
      {
        id: 'dynamic-allocation', name: 'Dynamic Asset Allocation (BAF)', experienceLevel: 'intermediate',
        description: 'Fund manager can move equity from 0–100% dynamically based on valuation models.',
        risk: 'Moderate to High', horizon: '3–5+ years', taxation: 'Equity (LTCG 12.5% after ₹1.25L)',
        suitability: 'Investors wanting a "set and forget" all-weather fund that auto-adjusts to market conditions.',
        facts: [
          'Also marketed as "Balanced Advantage Fund" — most popular hybrid category by AUM.',
          'Uses P/E, P/B or proprietary models to determine equity allocation.',
          'Reduces behavioural mistakes — investor doesn\'t need to time the market.',
        ],
      },
      {
        id: 'multi-asset', name: 'Multi Asset Allocation', experienceLevel: 'intermediate',
        description: 'Min 10% each in at least 3 asset classes — equity, debt, gold, REITs, etc.',
        risk: 'Moderate to High', horizon: '3–5+ years', taxation: 'Varies (usually equity if >65% equity)',
        suitability: 'Investors seeking true diversification across uncorrelated asset classes.',
        facts: [
          'Can include gold, silver, REITs, international equity alongside regular equity-debt.',
          'Highly dependent on fund manager\'s asset allocation calls.',
          'Best suited when you want a one-fund portfolio with real diversification.',
        ],
      },
      {
        id: 'arbitrage', name: 'Arbitrage Fund', experienceLevel: 'beginner',
        description: 'Profits from price difference between cash and futures market — near-zero directional risk.',
        risk: 'Very Low', horizon: '3–6 months', taxation: 'Equity (LTCG 12.5% after ₹1.25L)',
        suitability: 'Investors in 30%+ tax bracket looking for a liquid, tax-efficient parking option.',
        facts: [
          'Returns = futures-cash spread — typically tracks short-term rates.',
          'Listed as equity fund: gains held 12+ months taxed at just 12.5% vs 30% for FD.',
          'Safest way to get equity taxation benefit with minimal market risk.',
        ],
      },
      {
        id: 'equity-savings', name: 'Equity Savings Fund', experienceLevel: 'intermediate',
        description: 'Three-way blend: equity (unhedged) + arbitrage + debt at varying proportions.',
        risk: 'Low to Moderate', horizon: '1–3 years', taxation: 'Equity (LTCG 12.5% after ₹1.25L)',
        suitability: 'Conservative investors who want equity tax treatment with lower volatility than pure equity.',
        facts: [
          'Typically: 20–30% net equity, 25–40% arbitrage, 30–40% debt.',
          'Equity taxation because total equity + arbitrage usually exceeds 65%.',
          'Lower volatility than aggressive hybrid — good transition fund from FD to equity.',
        ],
      },
    ],
  },
  {
    id: 'index',
    name: 'Index Funds & ETFs', experienceLevel: 'intermediate',
    emoji: '🟠',
    color: CATEGORY_COLORS.index,
    description: 'Passively track an index. Lowest cost, no active management.',
    subCategories: [
      {
        id: 'all-index', name: 'Index Funds', experienceLevel: 'intermediate',
        description: 'Passively replicate an index like Nifty 50, Sensex, Midcap 150, Smallcap 250, etc.',
        risk: 'Varies by index', horizon: '5+ years', taxation: 'Equity (LTCG 12.5% after ₹1.25L)',
        suitability: 'All investors — especially beginners. Low-cost, transparent, and beats most active funds long-term.',
        facts: [
          'Expense ratios as low as 0.05–0.2% — far cheaper than active funds.',
          'No fund manager risk — returns mirror the index (minus tracking error).',
          'Academic research shows index funds beat 80–90% of active funds over 10+ years.',
        ],
      },
      {
        id: 'gold-etf', name: 'Gold ETF', experienceLevel: 'intermediate',
        description: 'ETF units backed by 99.5% pure physical gold held in demat form.',
        risk: 'Moderate', horizon: '5+ years', taxation: 'Debt (slab rate if <3 years, else slab)',
        suitability: 'Investors seeking gold exposure as a hedge against inflation and equity volatility.',
        facts: [
          'Each unit represents approximately 1 gram of gold.',
          'No storage risk, no making charges, no impurity — unlike physical gold.',
          'LTCG after 2 years — taxation tightened in Budget 2024.',
        ],
      },
      {
        id: 'international', name: 'FoF Overseas (International)', experienceLevel: 'intermediate',
        description: 'Indian AMC schemes that invest in global funds — NASDAQ 100, S&P 500, US Bluechip, etc.',
        risk: 'High', horizon: '7+ years', taxation: 'Debt (slab rate)',
        suitability: 'Investors wanting geographic diversification and USD-denominated growth.',
        facts: [
          'Currency tailwind: if INR weakens vs USD, returns get a natural boost.',
          'SEBI put a $7B industry-wide overseas investment cap — some funds temporarily stopped.',
          'Taxed as debt funds (non-equity FoFs) since 2023 — less tax-efficient.',
        ],
      },
    ],
  },
  {
    id: 'solution',
    name: 'Solution-Oriented Funds', experienceLevel: 'intermediate',
    emoji: '🔴',
    color: CATEGORY_COLORS.solution,
    description: 'Goal-specific funds with mandatory lock-in periods.',
    subCategories: [
      {
        id: 'elss', name: 'ELSS (Tax Saver)', experienceLevel: 'beginner',
        description: 'Equity Linked Savings Scheme — 3-year lock-in with ₹1.5L annual tax deduction under Section 80C.',
        risk: 'High', horizon: '3 years (min lock-in), ideally 5+', taxation: 'Equity (LTCG 12.5% after ₹1.25L)',
        suitability: 'Tax-planning investors. Shortest lock-in among all 80C instruments (PPF=15y, NSC=5y).',
        facts: [
          'Only mutual fund category eligible for 80C tax deduction — saves up to ₹46,800/year.',
          '3-year lock-in per SIP installment (each investment locked separately).',
          'After lock-in, treat it like any diversified equity fund — no need to redeem.',
        ],
      },
      {
        id: 'retirement', name: 'Retirement Fund', experienceLevel: 'intermediate',
        description: '5-year lock-in (or until age 60, whichever is earlier). Long-term wealth building.',
        risk: 'Moderate to High', horizon: '5+ years', taxation: 'Depends on sub-plan (equity or debt)',
        suitability: 'Long-term retirement savers who want a goal-specific, disciplined investment vehicle.',
        facts: [
          'Most offer equity and debt sub-options within the fund.',
          'Lock-in discourages premature withdrawals — enforces savings discipline.',
          'No specific tax benefit unlike NPS or PPF; just a constrained equity/hybrid fund.',
        ],
      },
      {
        id: 'childrens', name: "Children's Fund",
        description: "5-year lock-in or until child's majority (18 years) — whichever is earlier.",
        risk: 'Moderate to High', horizon: '5+ years', taxation: 'Depends on plan',
        suitability: 'Parents investing for a child\'s education or marriage milestone.',
        facts: [
          'Forces a savings habit with a goal-oriented narrative.',
          'No special tax benefit — similar to investing in a regular equity fund.',
          'Lock-in prevents emotional redemption during market corrections.',
        ],
      },
    ],
  },
  {
    id: 'fof',
    name: 'Fund of Funds', experienceLevel: 'intermediate',
    emoji: '🟣',
    color: CATEGORY_COLORS.fof,
    description: 'Invest in other mutual funds — adds a layer of diversification and a second expense ratio.',
    subCategories: [
      {
        id: 'domestic-fof', name: 'FoF (Domestic)', experienceLevel: 'intermediate',
        description: 'Invests in other Indian mutual fund schemes — AMC\'s own funds or third-party schemes.',
        risk: 'Varies by underlying', horizon: '3+ years', taxation: 'Debt (slab rate)',
        suitability: 'Investors who want professional asset allocation across multiple funds without doing it themselves.',
        facts: [
          'Double expense ratio: top-level fund charges + underlying fund charges.',
          'Taxed as debt fund regardless of underlying equity exposure — SEBI clarified post-2023.',
          'Popular for asset allocator funds (mix of equity + debt + gold under one roof).',
        ],
      },
      {
        id: 'overseas-fof', name: 'FoF (Overseas)', experienceLevel: 'intermediate',
        description: 'Invests in international mutual funds or ETFs — provides global equity exposure.',
        risk: 'High', horizon: '7+ years', taxation: 'Debt (slab rate)',
        suitability: 'Investors wanting indirect access to global markets like NASDAQ, S&P 500, Europe, etc.',
        facts: [
          'Taxed as debt fund — less tax-efficient than investing directly via US brokerage.',
          'Currency risk: NAV fluctuates with USD/INR exchange rate movements.',
          'Under SEBI\'s $7B overseas cap — some funds have stopped fresh inflows.',
        ],
      },
    ],
  },
  {
    id: 'bond',
    name: 'Bond Market', experienceLevel: 'intermediate',
    emoji: '🩵',
    color: CATEGORY_COLORS.bond,
    description: 'Direct fixed-income instruments — G-Secs, Corporate Bonds, T-Bills, SDLs, SGBs & more.',
    subCategories: [
      {
        id: 'g-sec', name: 'Government Securities (G-Sec)', experienceLevel: 'intermediate',
        description: 'Central government bonds issued by RBI on behalf of GoI — the benchmark risk-free rate.',
        risk: 'Low (Credit) / High (Duration)', horizon: '1–40 years', taxation: 'Slab rate (interest); 10% LTCG on gains',
        suitability: 'Investors wanting sovereign safety for long-duration fixed-income allocation.',
        facts: [
          'No credit risk — backed by Government of India; only risk is interest rate movement.',
          'Tradeable on NSE/BSE via RBI Retail Direct or broker platforms.',
          'Coupon (interest) is paid semi-annually and taxed at applicable income slab rate.',
        ],
      },
      {
        id: 'sdl', name: 'State Development Loans (SDL)', experienceLevel: 'intermediate',
        description: 'Bonds issued by state governments — slightly higher yield than central G-Secs.',
        risk: 'Very Low (Credit) / High (Duration)', horizon: '5–20 years', taxation: 'Slab rate (interest); 10% LTCG on gains',
        suitability: 'Investors seeking marginally better yields over G-Secs with near-sovereign credit quality.',
        facts: [
          'Typically 25–50 bps higher yield than equivalent maturity G-Secs.',
          'Considered near-sovereign — state default is politically near-impossible in India.',
          'Lower liquidity than central G-Secs; wider bid-ask spreads in secondary market.',
        ],
      },
      {
        id: 't-bill', name: 'Treasury Bills (T-Bills)', experienceLevel: 'beginner',
        description: 'Short-term sovereign instruments with maturities of 91, 182, or 364 days — zero coupon.',
        risk: 'Very Low', horizon: '91 / 182 / 364 days', taxation: 'Slab rate (discount gain on maturity)',
        suitability: 'Very short-term parking of surplus with guaranteed sovereign safety.',
        facts: [
          'Issued at a discount; redeemed at face value — no periodic coupon.',
          'Considered the true risk-free rate benchmark for India.',
          'RBI auctions T-Bills every week; accessible via RBI Retail Direct or NSE goBID.',
        ],
      },
      {
        id: 'corporate-bond-direct', name: 'Corporate Bonds (Direct)', experienceLevel: 'advanced',
        description: 'Fixed-income securities issued by companies to raise debt capital — rated AAA to D.',
        risk: 'Low to Very High (by rating)', horizon: '1–10 years', taxation: 'Slab rate (interest); 10% LTCG on gains',
        suitability: 'Investors wanting higher fixed-income yields, comfortable with credit and liquidity risk.',
        facts: [
          'Higher yield than G-Secs — credit spread compensates for default risk.',
          'Minimum investment often ₹1L–₹10L; liquidity in secondary market can be limited.',
          'Always check credit rating (CRISIL/ICRA/CARE) and issuer fundamentals before investing.',
        ],
      },
      {
        id: 'sgb', name: 'Sovereign Gold Bond (SGB)', experienceLevel: 'beginner',
        description: 'RBI-issued bonds denominated in grams of gold — earn 2.5% p.a. plus gold price appreciation.',
        risk: 'Moderate (gold price volatility)', horizon: '8 years (exit after 5th year)', taxation: 'Tax-free on maturity; 2.5% interest taxed at slab',
        suitability: 'Long-term gold investors seeking returns above physical gold with no storage risk.',
        facts: [
          'Capital gains on redemption at maturity (after 8 years) are completely tax-free.',
          'Earns 2.5% p.a. interest on initial investment value — physical gold gives nothing.',
          'Tradeable on exchanges after listing, but liquidity is thin — best held to maturity.',
        ],
      },
      {
        id: 'tax-free-bond', name: 'Tax-Free Bonds', experienceLevel: 'intermediate',
        description: 'Long-tenor bonds from government-backed entities (NHAI, HUDCO, REC) with tax-exempt interest.',
        risk: 'Very Low (quasi-sovereign)', horizon: '10–20 years', taxation: 'Interest fully exempt from tax; gains taxed at 10% LTCG',
        suitability: 'High-tax-bracket investors seeking stable, tax-efficient long-term income.',
        facts: [
          'Interest income is 100% exempt under Section 10(15)(iv)(h) — no tax up to 30% bracket.',
          'Effective post-tax yield is significantly higher than FD for investors in the 30% slab.',
          'No new issuances since 2016 — available only in secondary market on BSE/NSE.',
        ],
      },
      {
        id: 'reit-invit', name: 'REITs & InvITs', experienceLevel: 'intermediate',
        description: 'Trusts that own income-generating real estate (REITs) or infrastructure assets (InvITs), listed on exchanges.',
        risk: 'Moderate to High', horizon: '5+ years', taxation: 'Complex — dividend, interest & capital gain components taxed differently',
        suitability: 'Investors seeking regular income from real estate or infra assets with stock-market liquidity.',
        facts: [
          'SEBI mandates 90% of distributable cash flow to be paid out as distributions.',
          'Min investment is 1 unit (₹100–₹400 approx.) after SEBI reduced lot size in 2021.',
          'Indian REITs: Embassy, Mindspace, Brookfield. InvITs: IRB, PowerGrid, IndiGrid.',
        ],
      },
      {
        id: 'ncd', name: 'Non-Convertible Debentures (NCD)', experienceLevel: 'advanced',
        description: 'Publicly issued corporate debt that cannot be converted to equity — typically higher yields.',
        risk: 'Moderate to High (rating-dependent)', horizon: '2–10 years', taxation: 'Slab rate (interest); 10% LTCG on gains',
        suitability: 'Yield-seeking investors comfortable with corporate credit risk and lower liquidity.',
        facts: [
          'Secured NCDs have asset backing; unsecured NCDs carry higher default risk.',
          'Listed on BSE/NSE but secondary market liquidity is often very thin.',
          'Interest payout can be monthly, quarterly, annual, or cumulative — choose wisely.',
        ],
      },
    ],
  },
];

/**
 * Find main category by AMFI scheme type string
 */
export function classifyScheme(schemeType = '', schemeName = '') {
  const type = schemeType.toLowerCase();
  const name = schemeName.toLowerCase();

  if (type.includes('equity') || type.includes('elss')) {
    if (name.includes('index') || name.includes('nifty') || name.includes('sensex') || name.includes('etf')) return 'index';
    if (name.includes('elss') || name.includes('tax')) return 'solution';
    return 'equity';
  }
  if (type.includes('g-sec') || type.includes('gsec') || type.includes('t-bill') || type.includes('treasury') || type.includes('sdl') || type.includes('sgb') || type.includes('ncd') || type.includes('reit') || type.includes('invit') || type.includes('tax-free bond')) return 'bond';
  if (type.includes('gilt') || type.includes('bond') || type.includes('credit risk') || type.includes('banking and psu') || type.includes('floater')) return 'debt';
  if (type.includes('debt') || type.includes('liquid') || type.includes('money market')) return 'debt';
  if (type.includes('hybrid') || type.includes('balanced') || type.includes('arbitrage')) return 'hybrid';
  if (type.includes('solution') || type.includes('retirement') || type.includes('children')) return 'solution';
  if (type.includes('fof') || type.includes('fund of fund') || type.includes('overseas')) return 'fof';
  if (type.includes('index') || type.includes('etf')) return 'index';

  // Fallback heuristics from name
  if (name.includes('gilt') || name.includes('corporate bond') || name.includes('credit risk') || name.includes('floater')) return 'debt';
  if (name.includes('liquid') || name.includes('overnight')) return 'debt';
  if (name.includes('hybrid') || name.includes('balanced') || name.includes('arbitrage')) return 'hybrid';
  if (name.includes('index') || name.includes('nifty') || name.includes('sensex') || name.includes('etf')) return 'index';
  if (name.includes('elss') || name.includes('tax saver')) return 'solution';

  return 'equity'; // default
}

/**
 * Get category color object
 */
export function getCategoryColor(categoryId) {
  return CATEGORY_COLORS[categoryId] || CATEGORY_COLORS.equity;
}
