import { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Compass,
  ShieldAlert,
  Clock,
  Landmark,
  CheckCircle,
  ArrowRight,
  X,
  Plus,
  Search,
  Sparkles,
  GitCompare,
  Trash2,
  RefreshCw,
  IndianRupee,
  Target,
  BarChart3,
  ChevronRight,
  Layers,
  History,
  Receipt,
  ShieldCheck,
  Loader2,
} from 'lucide-react';
import { CATEGORIES } from '../data/categories';
import { STRATEGY_BLUEPRINTS } from '../data/strategyBlueprints';
import { getCategoryFunds, batchCompare } from '../services/mfService';
import AIChat from '../components/ai/LazyAIChat';
import useAIActions from '../hooks/useAIActions';
import usePageTitle from '../hooks/usePageTitle';
import Disclaimer from '../components/ui/Disclaimer';
import CategoryIcon from '../components/ui/CategoryIcon';
import PortfolioPlanCard from '../components/ai/PortfolioPlanCard';
import PortfolioAnalyticsPanel from '../components/portfolio/PortfolioAnalyticsPanel';
import { useAssistant } from '../context/AssistantContext';
import { buildPortfolioWizardContext, PORTFOLIO_BUILDER_SUGGESTIONS } from '../services/portfolioWizardContext';
import { buildPortfolioBuilderPageContext, SUGGESTIONS } from '../services/pageAI';
import {
  getSchemeCode,
  equalizeWeights,
  computeWeightedMetrics,
  analyzeDiversification,
  projectStepUpSIP,
  slimFundForStorage,
  pickDiversifiedBlueprintFunds,
} from '../utils/portfolioBuilderEngine';

const PLAN_STORAGE_KEY = 'fundlens_planned_portfolio';

const EXPERIENCE_FILTERS = [
  { id: 'all', label: 'All Levels' },
  { id: 'beginner', label: 'Beginner' },
  { id: 'intermediate', label: 'Intermediate' },
  { id: 'advanced', label: 'Advanced' },
];

const VALUE_BENEFITS = [
  { icon: Layers, title: 'AMC & Overlap Guard', desc: 'Auto-flags single-AMC & same-category concentration before you invest.' },
  { icon: History, title: 'Real NAV SIP Backtest', desc: 'Actual historical units & exact XIRR — never marketing point-to-point CAGR.' },
  { icon: Receipt, title: 'Tax-Free Rebalancing', desc: 'Redirect fresh SIPs to underweight funds without triggering STCG/LTCG tax.' },
  { icon: ShieldCheck, title: 'Zero Bias · Zero Paywall', desc: 'No broker push, no NFO promotions — 100% AMFI/mfapi data free to inspect.' },
];

const SORT_OPTIONS = [
  { id: '5Y', label: '5Y' },
  { id: '3Y', label: '3Y' },
  { id: 'sharpe', label: 'Sharpe' },
  { id: 'sortino', label: 'Sortino' },
  { id: 'calmar', label: 'Calmar' },
  { id: 'lowDD', label: 'Low DD' },
  { id: 'consistency', label: '+Months%' },
];

function formatReturnPct(val) {
  if (val === undefined || val === null || Number.isNaN(Number(val))) return 'N/A';
  const num = Number(val);
  return `${num >= 0 ? '+' : ''}${num.toFixed(1)}%`;
}

function formatNum(val, decimals = 2) {
  if (val === undefined || val === null || Number.isNaN(Number(val))) return null;
  return Number(val).toFixed(decimals);
}

function formatINR(value) {
  if (!Number.isFinite(value)) return '₹0';
  if (value >= 10000000) return `₹${(value / 10000000).toFixed(2)} Cr`;
  if (value >= 100000) return `₹${(value / 100000).toFixed(2)} L`;
  return `₹${Math.round(value).toLocaleString('en-IN')}`;
}

function shortTaxLabel(taxation) {
  if (!taxation) return '—';
  // Keep card strip crisp and scannable while full text stays in tooltip
  return String(taxation).replace(/^Equity\s*\(/i, '').replace(/^Debt\s*\(/i, '').replace(/\)$/, '');
}

function loadSavedPlan() {
  const defaults = {
    funds: [],
    weights: {},
    monthlySIP: 10000,
    stepUpPct: 10,
    horizonYears: 10,
    inflationPct: 6,
    adjustInflation: false,
  };
  try {
    const raw = localStorage.getItem(PLAN_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return { ...defaults, funds: parsed, weights: equalizeWeights(parsed) };
    }
    if (parsed && typeof parsed === 'object') {
      const funds = Array.isArray(parsed.funds) ? parsed.funds : [];
      return {
        funds,
        weights: parsed.weights && typeof parsed.weights === 'object' ? parsed.weights : equalizeWeights(funds),
        monthlySIP: Number(parsed.monthlySIP) || defaults.monthlySIP,
        stepUpPct: Number.isFinite(Number(parsed.stepUpPct)) ? Number(parsed.stepUpPct) : defaults.stepUpPct,
        horizonYears: Number(parsed.horizonYears) || defaults.horizonYears,
        inflationPct: Number.isFinite(Number(parsed.inflationPct)) ? Number(parsed.inflationPct) : defaults.inflationPct,
        adjustInflation: Boolean(parsed.adjustInflation),
      };
    }
    return defaults;
  } catch {
    return defaults;
  }
}

export default function BuildPortfolio() {
  usePageTitle('Build Your Portfolio');
  const navigate = useNavigate();
  const handleAIAction = useAIActions();
  const { enabled: aiEnabled, isConnected: aiConnected, enableAssistant } = useAssistant();
  const fundsPanelRef = useRef(null);

  const initialPlan = useMemo(() => loadSavedPlan(), []);
  const wizardContext = useMemo(() => buildPortfolioWizardContext(CATEGORIES), []);
  const analyticsRef = useRef(null);

  const [activeCategoryId, setActiveCategoryId] = useState(CATEGORIES[0]?.id || 'equity');
  const [activeExplorerSubCategory, setActiveExplorerSubCategory] = useState(null);
  const [activeBlueprint, setActiveBlueprint] = useState(null);
  const [loadingBlueprintId, setLoadingBlueprintId] = useState(null);
  const [blueprintError, setBlueprintError] = useState('');
  const [hydratingNav, setHydratingNav] = useState(false);

  const [experienceFilter, setExperienceFilter] = useState('all');
  const [searchText, setSearchText] = useState('');
  const [sortBy, setSortBy] = useState('5Y');

  const [fundsLoading, setFundsLoading] = useState(false);
  const [fundsError, setFundsError] = useState('');
  const [rawSubCategoryFunds, setRawSubCategoryFunds] = useState([]);

  // Planned portfolio + weights + simulator controls (persisted)
  const [plannedFunds, setPlannedFunds] = useState(initialPlan.funds);
  const [weights, setWeights] = useState(initialPlan.weights);
  const [monthlySIP, setMonthlySIP] = useState(initialPlan.monthlySIP);
  const [stepUpPct, setStepUpPct] = useState(initialPlan.stepUpPct);
  const [horizonYears, setHorizonYears] = useState(initialPlan.horizonYears);
  const [inflationPct, setInflationPct] = useState(initialPlan.inflationPct);
  const [adjustInflation, setAdjustInflation] = useState(initialPlan.adjustInflation);

  const [aiPlan, setAiPlan] = useState(null);
  const handlePlanGenerated = useCallback((plan) => setAiPlan(plan), []);

  useEffect(() => {
    try {
      // Strip bulky daily NAV arrays before writing to localStorage (prevents quota errors)
      const slimFunds = plannedFunds.map(slimFundForStorage).filter(Boolean);
      localStorage.setItem(PLAN_STORAGE_KEY, JSON.stringify({
        funds: slimFunds,
        weights,
        monthlySIP,
        stepUpPct,
        horizonYears,
        inflationPct,
        adjustInflation,
      }));
    } catch {
      // Ignore quota errors
    }
  }, [plannedFunds, weights, monthlySIP, stepUpPct, horizonYears, inflationPct, adjustInflation]);

  // Lazy-hydrate full historical NAV arrays when funds were restored from slim localStorage
  const hydrateMissingNavs = useCallback(async (targetFunds) => {
    const missingCodes = targetFunds
      .filter(f => !Array.isArray(f?.data) || f.data.length < 2)
      .map(getSchemeCode)
      .filter(Boolean);
    if (missingCodes.length === 0) return;

    setHydratingNav(true);
    try {
      const details = await batchCompare(missingCodes);
      const dataByCode = new Map(details.map(d => [getSchemeCode(d), d]));
      setPlannedFunds(prev => prev.map(f => {
        const fresh = dataByCode.get(getSchemeCode(f));
        return fresh?.data ? { ...f, data: fresh.data, metrics: fresh.metrics || f.metrics } : f;
      }));
    } catch (err) {
      console.error('Failed to hydrate NAV history:', err);
    } finally {
      setHydratingNav(false);
    }
  }, []);

  useEffect(() => {
    if (initialPlan.funds.length > 0) {
      hydrateMissingNavs(initialPlan.funds);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const activeCategory = useMemo(
    () => CATEGORIES.find(c => c.id === activeCategoryId) || CATEGORIES[0],
    [activeCategoryId]
  );

  // When searching, match across ALL categories; otherwise show the active category's sub-categories
  const visibleSubCategories = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    const sourceCats = q ? CATEGORIES : [activeCategory].filter(Boolean);
    const list = [];
    for (const cat of sourceCats) {
      for (const sub of cat.subCategories) {
        const expMatch = experienceFilter === 'all' || sub.experienceLevel === experienceFilter;
        const textMatch = !q ||
          sub.name.toLowerCase().includes(q) ||
          sub.description.toLowerCase().includes(q) ||
          (sub.suitability || '').toLowerCase().includes(q) ||
          cat.name.toLowerCase().includes(q);
        if (expMatch && textMatch) {
          list.push({ ...sub, _category: cat });
        }
      }
    }
    return list;
  }, [activeCategory, experienceFilter, searchText]);

  // Ranked top 5 funds across all 7 real metrics
  const subCategoryFunds = useMemo(() => {
    if (!rawSubCategoryFunds.length) return [];
    const score = (f) => {
      const m = f.metrics || {};
      switch (sortBy) {
        case '3Y': return m['3Y'] ?? -99999;
        case 'sharpe': return m.sharpe ?? m.sharpeRatio ?? -99999;
        case 'sortino': return m.sortino ?? -99999;
        case 'calmar': return m.calmar ?? -99999;
        case 'lowDD': return Number.isFinite(Number(m.maxDrawdown)) ? -Number(m.maxDrawdown) : -99999;
        case 'consistency': return m.positiveMonthsPct ?? -99999;
        default: return m['5Y'] ?? -99999;
      }
    };
    return [...rawSubCategoryFunds]
      .sort((a, b) => score(b) - score(a))
      .slice(0, 5);
  }, [rawSubCategoryFunds, sortBy]);

  // Live weighted metrics, diversification & step-up SIP summary
  const weighted = useMemo(() => computeWeightedMetrics(plannedFunds, weights), [plannedFunds, weights]);
  const diversification = useMemo(() => analyzeDiversification(plannedFunds, weights), [plannedFunds, weights]);

  const aiContext = buildPortfolioBuilderPageContext({
    wizardContext,
    plannedFunds,
    weights: weighted.weights,
    weightedMetrics: weighted,
    diversification,
    monthlySIP,
    stepUpPct,
    horizonYears,
    inflationPct,
    adjustInflation,
    sortBy,
    aiPlan,
    activeSubCategory: activeExplorerSubCategory,
    subCategoryFunds,
  });
  const projectionRate = weighted.return5Y.value !== null
    ? Math.max(0, weighted.return5Y.value)
    : weighted.return3Y.value !== null
    ? Math.max(0, weighted.return3Y.value)
    : 12;
  const rateSource = weighted.return5Y.value !== null
    ? 'Weighted 5Y CAGR'
    : weighted.return3Y.value !== null
    ? 'Weighted 3Y CAGR'
    : 'Illustrative 12%';

  const projection = useMemo(
    () => projectStepUpSIP({ monthlySIP, stepUpPct, annualRatePct: projectionRate, horizonYears, inflationPct }),
    [monthlySIP, stepUpPct, projectionRate, horizonYears, inflationPct]
  );

  const explorerReqRef = useRef(0);

  const handleExploreFunds = async (subCat, { forceReload = false } = {}) => {
    if (!forceReload && activeExplorerSubCategory?.id === subCat.id) {
      explorerReqRef.current++;
      setActiveExplorerSubCategory(null);
      setRawSubCategoryFunds([]);
      setFundsError('');
      setFundsLoading(false);
      return;
    }

    const reqId = ++explorerReqRef.current;
    setActiveExplorerSubCategory(subCat);
    setFundsLoading(true);
    setFundsError('');
    setRawSubCategoryFunds([]);

    // Smoothly bring the ranked panel into view
    window.setTimeout(() => {
      fundsPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 60);

    try {
      const allFundsRes = await getCategoryFunds(subCat.name);
      if (reqId !== explorerReqRef.current) return;
      const directGrowthFunds = allFundsRes.filter(f => {
        const name = f.schemeName.toLowerCase();
        return name.includes('direct') &&
               name.includes('growth') &&
               !name.includes('bonus') &&
               !name.includes('dividend') &&
               !name.includes('idcw');
      });

      const codes = directGrowthFunds.slice(0, 25).map(f => f.schemeCode);
      if (codes.length === 0) return;

      const details = await batchCompare(codes);
      if (reqId !== explorerReqRef.current) return;
      const valid = details.filter(
        f => f.metrics && (f.metrics['5Y'] !== undefined || f.metrics['3Y'] !== undefined)
      );
      setRawSubCategoryFunds(valid);
    } catch (err) {
      if (reqId !== explorerReqRef.current) return;
      console.error('Error fetching funds:', err);
      setFundsError('Could not load fund rankings right now. Please try again.');
    } finally {
      if (reqId === explorerReqRef.current) {
        setFundsLoading(false);
      }
    }
  };

  const togglePlanFund = (fund) => {
    const code = getSchemeCode(fund);
    setPlannedFunds(prev => {
      const exists = prev.some(p => getSchemeCode(p) === code);
      let next;
      if (exists) {
        next = prev.filter(p => getSchemeCode(p) !== code);
      } else {
        if (prev.length >= 5) return prev;
        next = [...prev, fund];
      }
      setWeights(equalizeWeights(next));
      return next;
    });
  };

  const handleWeightChange = (code, val) => setWeights(prev => ({ ...prev, [code]: val }));
  const handleEqualizeWeights = () => setWeights(equalizeWeights(plannedFunds));
  const handleClearPlan = () => {
    setPlannedFunds([]);
    setWeights({});
    setActiveBlueprint(null);
  };

  const handleLoadBlueprint = async (blueprint) => {
    setLoadingBlueprintId(blueprint.id);
    setBlueprintError('');
    try {
      // Fetch top direct-growth candidates sequentially per sleeve (keeps Render free-tier memory/connections healthy)
      const sleeveCandidatesList = [];
      for (const sleeve of blueprint.sleeves) {
        const allFunds = await getCategoryFunds(sleeve.query);
        const directGrowth = allFunds
          .filter(f => {
            const name = f.schemeName.toLowerCase();
            return name.includes('direct') &&
                   name.includes('growth') &&
                   !name.includes('bonus') &&
                   !name.includes('dividend') &&
                   !name.includes('idcw');
          })
          .slice(0, 6);
        if (directGrowth.length === 0) {
          sleeveCandidatesList.push([]);
          continue;
        }
        const details = await batchCompare(directGrowth.map(f => f.schemeCode));
        sleeveCandidatesList.push(details);
      }

      const { funds, weights: bpWeights } = pickDiversifiedBlueprintFunds(blueprint, sleeveCandidatesList);
      if (funds.length === 0) {
        setBlueprintError(`Could not find enough Direct Growth funds for "${blueprint.name}".`);
        return;
      }

      setPlannedFunds(funds);
      setWeights(bpWeights);
      setActiveBlueprint(blueprint);
      setMonthlySIP(blueprint.defaultSIP);
      setHorizonYears(blueprint.horizonYears);
      setStepUpPct(blueprint.defaultStepUp);

      window.setTimeout(() => {
        analyticsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 120);
    } catch (err) {
      console.error('Blueprint load failed:', err);
      setBlueprintError('Could not load strategy blueprint right now. Please try again.');
    } finally {
      setLoadingBlueprintId(null);
    }
  };

  const handleOpenAIWizard = () => {
    if (!aiEnabled || !aiConnected) {
      enableAssistant();
      navigate('/assistant?from=%2Fbuild-portfolio');
    } else {
      const bubble = document.querySelector('button[title="Ask FundLens AI"]');
      if (bubble) bubble.click();
    }
  };

  const getExperienceDot = (level) => {
    switch (level) {
      case 'beginner':
        return (
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-accent-green whitespace-nowrap">
            <span className="w-1.5 h-1.5 rounded-full bg-accent-green" />
            Beginner
          </span>
        );
      case 'intermediate':
        return (
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-accent-amber whitespace-nowrap">
            <span className="w-1.5 h-1.5 rounded-full bg-accent-amber" />
            Moderate
          </span>
        );
      case 'advanced':
        return (
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-accent-rose whitespace-nowrap">
            <span className="w-1.5 h-1.5 rounded-full bg-accent-rose" />
            Advanced
          </span>
        );
      default:
        return null;
    }
  };

  const handleComparePlanned = () => {
    if (plannedFunds.length > 0) {
      const codes = plannedFunds.map(f => getSchemeCode(f)).join(',');
      navigate(`/compare?codes=${codes}`);
    }
  };

  return (
    <div className="min-h-screen bg-bg-primary pb-28 lg:pb-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
        {/* Hero Header */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-7">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-accent-amber/10 border border-accent-amber/20 text-accent-amber text-xs font-semibold mb-3">
              <Compass className="w-3.5 h-3.5" />
              Unbiased DIY Portfolio Lab · Zero Paywalls
            </div>
            <h1 className="text-3xl font-bold text-text-highlight mb-2">Build Your Portfolio</h1>
            <p className="text-sm text-text-secondary max-w-2xl">
              Browse SEBI categories, compare top Direct Growth funds across real risk &amp; consistency metrics, customize weights, stress-test crashes, and model step-up SIPs with inflation &amp; LTCG tax estimates.
            </p>
          </div>

          <button
            type="button"
            onClick={handleOpenAIWizard}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-bg-card border border-accent-amber/35 text-accent-amber text-sm font-semibold hover:bg-accent-amber/10 transition-colors shrink-0 self-start lg:self-auto cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            {aiEnabled && aiConnected ? 'Open AI Portfolio Wizard' : 'Connect AI Wizard'}
          </button>
        </div>

        {/* How You Benefit Value Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-7">
          {VALUE_BENEFITS.map(b => {
            const Icon = b.icon;
            return (
              <div key={b.title} className="flex items-start gap-3 p-3.5 rounded-xl bg-bg-card/60 border border-border/80">
                <div className="w-8 h-8 rounded-lg bg-accent-amber/10 text-accent-amber flex items-center justify-center shrink-0 mt-0.5">
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-xs font-bold text-text-highlight">{b.title}</h2>
                  <p className="text-[11px] text-text-muted leading-snug mt-0.5">{b.desc}</p>
                </div>
              </div>
            );
          })}
        </div>

        {/* One-Click Strategy Blueprints */}
        <div className="mb-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-3">
            <div>
              <h2 className="text-base font-bold text-text-highlight flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-accent-amber" />
                One-Click Strategy Blueprints
              </h2>
              <p className="text-xs text-text-secondary">
                Auto-picks real, AMC-diversified Direct Growth funds for each sleeve and runs live backtest, stress test &amp; tax analysis.
              </p>
            </div>
            {blueprintError && (
              <span className="text-xs text-accent-rose">{blueprintError}</span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {STRATEGY_BLUEPRINTS.map(bp => {
              const isLoading = loadingBlueprintId === bp.id;
              const isActive = activeBlueprint?.id === bp.id;
              return (
                <div
                  key={bp.id}
                  className={`flex flex-col p-4 rounded-xl border transition-all ${
                    isActive
                      ? 'bg-bg-surface border-accent-teal/60 shadow-[0_0_0_1px_rgba(20,184,166,0.2)]'
                      : 'bg-bg-card/85 border-border hover:border-border-hover'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 mb-1">
                    <span className="inline-flex items-center gap-2 text-sm font-bold text-text-highlight">
                      <span className={`w-2 h-2 rounded-full ${bp.dot}`} />
                      {bp.name}
                    </span>
                    <span className={`text-[10px] font-semibold whitespace-nowrap ${bp.riskColor}`}>
                      {bp.riskLevel} · {bp.horizonYears}Y
                    </span>
                  </div>
                  <p className="text-xs text-text-secondary mb-3 line-clamp-1">{bp.tagline}</p>

                  {/* Mini Sleeve Bar */}
                  <div className="flex h-2 rounded-full overflow-hidden bg-bg-primary mb-2">
                    {bp.sleeves.map((s, idx) => (
                      <div
                        key={idx}
                        title={`${s.label}: ${s.weightPct}%`}
                        className={
                          s.assetClass === 'equity' ? 'bg-blue-500' :
                          s.assetClass === 'index' ? 'bg-orange-500' :
                          s.assetClass === 'hybrid' ? 'bg-emerald-500' :
                          s.assetClass === 'gold' ? 'bg-yellow-400' :
                          'bg-amber-500'
                        }
                        style={{ width: `${s.weightPct}%` }}
                      />
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-x-2 gap-y-0.5 text-[10px] text-text-muted mb-3">
                    {bp.sleeves.map((s, idx) => (
                      <span key={idx}>{s.label} <strong className="text-text-secondary">{s.weightPct}%</strong></span>
                    ))}
                  </div>

                  <p className="text-[11px] text-text-muted mb-3 line-clamp-2">
                    <span className="text-accent-teal font-medium">Protects against:</span> {bp.protectsAgainst}
                  </p>

                  <button
                    type="button"
                    disabled={loadingBlueprintId !== null}
                    onClick={() => handleLoadBlueprint(bp)}
                    className={`mt-auto w-full py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60 ${
                      isActive
                        ? 'bg-accent-teal/20 text-accent-teal border border-accent-teal/40'
                        : 'bg-bg-surface border border-border text-text-primary hover:border-accent-amber/50 hover:text-accent-amber'
                    }`}
                  >
                    {isLoading ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Building from live AMFI data…
                      </>
                    ) : isActive ? (
                      <>
                        <CheckCircle className="w-3.5 h-3.5" />
                        Loaded — Reload Fresh Top Funds
                      </>
                    ) : (
                      <>
                        Load Strategy
                        <ChevronRight className="w-3.5 h-3.5" />
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* AI-Generated Portfolio Plan */}
        {aiPlan && (
          <div className="mb-8">
            <PortfolioPlanCard plan={aiPlan} />
          </div>
        )}

        {/* Main 2-Column Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Clean Tabbed Category Explorer */}
          <div className="lg:col-span-8 min-w-0 space-y-5">
            {/* Category Tabs Strip + Search & Experience Row */}
            <div className="space-y-3">
              {/* Category Tabs */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {CATEGORIES.map(cat => {
                  const isActive = !searchText.trim() && activeCategoryId === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        setActiveCategoryId(cat.id);
                        setSearchText('');
                        setActiveExplorerSubCategory(null);
                        setRawSubCategoryFunds([]);
                      }}
                      className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap border transition-all shrink-0 cursor-pointer ${
                        isActive
                          ? 'bg-bg-surface text-text-highlight border-accent-amber/50 shadow-sm'
                          : 'bg-bg-card/60 text-text-secondary border-border hover:text-text-primary hover:bg-bg-card'
                      }`}
                    >
                      <CategoryIcon categoryId={cat.id} color={cat.color} size="xs" bare />
                      <span>{cat.name.replace(' Funds', '')}</span>
                      <span className="text-[10px] text-text-muted font-medium">
                        {cat.subCategories.length}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Filter Controls */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  {EXPERIENCE_FILTERS.map(f => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setExperienceFilter(f.id)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                        experienceFilter === f.id
                          ? 'bg-accent-amber/15 text-accent-amber border border-accent-amber/35'
                          : 'bg-transparent border border-border/70 text-text-muted hover:text-text-primary hover:border-border'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <div className="relative w-full sm:w-64">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-text-muted pointer-events-none" />
                  <input
                    type="text"
                    value={searchText}
                    onChange={(e) => setSearchText(e.target.value)}
                    placeholder="Filter categories (ELSS, Liquid…)"
                    className="w-full bg-bg-input border border-border rounded-lg pl-8 pr-8 py-1.5 text-xs text-text-primary placeholder:text-text-muted outline-none focus:border-accent-amber/50 transition-colors"
                    aria-label="Filter fund categories"
                  />
                  {searchText && (
                    <button
                      type="button"
                      onClick={() => setSearchText('')}
                      aria-label="Clear filter"
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-text-muted hover:text-text-primary"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Active Category Subtitle */}
            {!searchText.trim() && activeCategory && (
              <div className="flex items-center justify-between gap-2 px-1">
                <p className="text-xs text-text-muted">
                  <span className="text-text-primary font-semibold">{activeCategory.name}</span> — {activeCategory.description}
                </p>
              </div>
            )}

            {/* Clean 2-Column Sub-Category Cards (NO nested boxes, NO loud stacked yellow buttons!) */}
            {visibleSubCategories.length === 0 ? (
              <div className="bg-bg-card border border-border rounded-2xl p-10 text-center">
                <p className="text-sm text-text-secondary mb-3">No categories match your current filter.</p>
                <button
                  type="button"
                  onClick={() => { setExperienceFilter('all'); setSearchText(''); }}
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-accent-amber/15 text-accent-amber border border-accent-amber/30 hover:bg-accent-amber/25 transition-colors"
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {visibleSubCategories.map(subCat => {
                  const isSelectedCat = activeExplorerSubCategory?.id === subCat.id;
                  const catColor = subCat._category?.color?.text || '#f59e0b';
                  return (
                    <div
                      key={subCat.id}
                      onClick={() => handleExploreFunds(subCat)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleExploreFunds(subCat);
                        }
                      }}
                      className={`group flex flex-col p-4 rounded-xl border transition-all cursor-pointer ${
                        isSelectedCat
                          ? 'bg-bg-surface border-accent-amber/60 shadow-[0_0_0_1px_rgba(245,158,11,0.2)]'
                          : 'bg-bg-card/85 border-border hover:border-border-hover hover:bg-bg-card'
                      }`}
                    >
                      {/* Title + subtle experience dot */}
                      <div className="flex items-start justify-between gap-2 mb-1.5">
                        <div className="min-w-0">
                          {searchText.trim() && (
                            <span
                              className="inline-block text-[10px] font-semibold uppercase tracking-wider mb-0.5"
                              style={{ color: catColor }}
                            >
                              {subCat._category.name}
                            </span>
                          )}
                          <h3 className="text-[15px] font-bold text-text-highlight group-hover:text-accent-amber transition-colors leading-snug">
                            {subCat.name}
                          </h3>
                        </div>
                        {getExperienceDot(subCat.experienceLevel)}
                      </div>

                      {/* Description */}
                      <p className="text-xs text-text-secondary leading-relaxed line-clamp-2 mb-3">
                        {subCat.description}
                      </p>

                      {/* Flat Metadata Strip (hairline divider, ZERO inner boxes) */}
                      <div className="mt-auto pt-3 border-t border-border/60 grid grid-cols-3 gap-2 text-[11px]">
                        <div className="min-w-0">
                          <span className="flex items-center gap-1 text-text-muted text-[10px] uppercase tracking-wider">
                            <ShieldAlert className="w-2.5 h-2.5 shrink-0" /> Risk
                          </span>
                          <span className="font-semibold text-text-primary block truncate mt-0.5">{subCat.risk}</span>
                        </div>
                        <div className="min-w-0">
                          <span className="flex items-center gap-1 text-text-muted text-[10px] uppercase tracking-wider">
                            <Clock className="w-2.5 h-2.5 shrink-0" /> Horizon
                          </span>
                          <span className="font-semibold text-text-primary block truncate mt-0.5">{subCat.horizon}</span>
                        </div>
                        <div className="min-w-0" title={subCat.taxation}>
                          <span className="flex items-center gap-1 text-text-muted text-[10px] uppercase tracking-wider">
                            <Landmark className="w-2.5 h-2.5 shrink-0" /> Tax
                          </span>
                          <span className="font-semibold text-text-primary block truncate mt-0.5">{shortTaxLabel(subCat.taxation)}</span>
                        </div>
                      </div>

                      {/* Subtle Best-for line + Compact Action Footer */}
                      <div className="mt-3 pt-2.5 border-t border-border/40 flex items-center justify-between gap-2">
                        <span className="text-[11px] text-text-muted truncate" title={subCat.suitability}>
                          {subCat.suitability}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] font-semibold whitespace-nowrap shrink-0 px-2.5 py-1 rounded-lg transition-colors ${
                            isSelectedCat
                              ? 'bg-accent-amber text-bg-primary'
                              : 'text-accent-amber bg-accent-amber/10 group-hover:bg-accent-amber/20'
                          }`}
                        >
                          {isSelectedCat ? 'Viewing' : 'Top Funds'}
                          <ArrowRight className="w-3 h-3" />
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Full-Width Top 5 Direct Growth Funds Panel (plenty of horizontal breathing room!) */}
            <div ref={fundsPanelRef}>
              <AnimatePresence>
                {activeExplorerSubCategory && (
                  <motion.div
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 8 }}
                    className="rounded-2xl bg-bg-card border border-accent-amber/35 overflow-hidden"
                  >
                    <div className="px-5 py-4 bg-bg-surface/70 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <BarChart3 className="w-4 h-4 text-accent-amber shrink-0" />
                          <h3 className="text-sm sm:text-base font-bold text-text-highlight truncate">
                            Top 5 Direct Growth — {activeExplorerSubCategory.name}
                          </h3>
                        </div>
                        <p className="text-[11px] text-text-muted mt-0.5 truncate">
                          {activeExplorerSubCategory.suitability}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveExplorerSubCategory(null);
                            setRawSubCategoryFunds([]);
                          }}
                          className="p-1.5 rounded-lg text-text-muted hover:text-text-primary hover:bg-bg-card transition-colors cursor-pointer"
                          aria-label="Close top funds panel"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Sort Bar */}
                    <div className="px-5 py-2.5 border-b border-border/60 bg-bg-secondary/50 flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] text-text-muted font-medium mr-1">Rank by:</span>
                      {SORT_OPTIONS.map(opt => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setSortBy(opt.id)}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                            sortBy === opt.id
                              ? 'bg-accent-amber text-bg-primary'
                              : 'bg-bg-surface text-text-secondary hover:text-text-primary border border-border/70'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    <div className="p-4 sm:p-5">
                      {fundsLoading ? (
                        <div className="flex flex-col items-center justify-center py-10 gap-3">
                          <div className="animate-spin rounded-full h-7 w-7 border-2 border-accent-amber/30 border-t-accent-amber" />
                          <p className="text-xs text-text-muted">Fetching &amp; ranking Direct Growth funds…</p>
                        </div>
                      ) : fundsError ? (
                        <div className="rounded-xl bg-accent-rose/10 border border-accent-rose/25 p-4 flex items-center justify-between gap-3">
                          <p className="text-xs text-accent-rose">{fundsError}</p>
                          <button
                            type="button"
                            onClick={() => handleExploreFunds(activeExplorerSubCategory, { forceReload: true })}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-bg-surface border border-border text-text-primary hover:border-accent-amber/40 shrink-0"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            Retry
                          </button>
                        </div>
                      ) : subCategoryFunds.length > 0 ? (
                        <div className="space-y-2.5">
                          {subCategoryFunds.map((fund, idx) => {
                            const code = getSchemeCode(fund);
                            const m = fund.metrics || {};
                            const isSelected = plannedFunds.some(p => getSchemeCode(p) === code);
                            const planFull = !isSelected && plannedFunds.length >= 5;
                            const sharpe = formatNum(m.sharpe ?? m.sharpeRatio);
                            const sortino = formatNum(m.sortino);
                            const calmar = formatNum(m.calmar);
                            const maxDD = formatNum(m.maxDrawdown, 1);
                            const vol = formatNum(m.volatility, 1);
                            const posMo = formatNum(m.positiveMonthsPct, 0);
                            const age = formatNum(m.fundAgeYears, 1);

                            return (
                              <div
                                key={code}
                                className={`p-3.5 rounded-xl border transition-all ${
                                  isSelected
                                    ? 'border-accent-teal/50 bg-accent-teal/8'
                                    : 'border-border/80 bg-bg-surface/60 hover:border-border-hover hover:bg-bg-surface'
                                }`}
                              >
                                <div className="flex items-start justify-between gap-3">
                                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                                    <span className="w-6 h-6 rounded-full bg-bg-card border border-border text-[11px] font-bold text-accent-amber flex items-center justify-center shrink-0 mt-0.5">
                                      {idx + 1}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => navigate(`/fund/${code}`)}
                                      className="min-w-0 flex-1 text-left cursor-pointer"
                                    >
                                      <h5 className="font-semibold text-text-highlight text-sm leading-snug hover:text-accent-amber transition-colors">
                                        {fund.meta.scheme_name}
                                      </h5>
                                      <p className="text-[11px] text-text-muted mt-0.5 truncate">
                                        {fund.meta.fund_house}{age ? ` · ${age}Y old` : ''}
                                      </p>
                                    </button>
                                  </div>

                                  <button
                                    type="button"
                                    disabled={planFull}
                                    onClick={() => togglePlanFund(fund)}
                                    title={planFull ? 'Maximum 5 funds can be compared at once' : undefined}
                                    className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                                      isSelected
                                        ? 'bg-accent-teal/20 text-accent-teal border border-accent-teal/40 hover:bg-accent-rose/15 hover:text-accent-rose hover:border-accent-rose/40'
                                        : 'bg-bg-card border border-border text-text-primary hover:border-accent-amber/40 hover:text-accent-amber'
                                    }`}
                                  >
                                    {isSelected ? <><CheckCircle className="w-3.5 h-3.5" /> Added</> : <><Plus className="w-3.5 h-3.5" /> Add</>}
                                  </button>
                                </div>

                                <div className="mt-3 pl-8 grid grid-cols-3 sm:grid-cols-6 gap-2 text-[11px]">
                                  <div>
                                    <span className="block text-text-muted text-[10px]">5Y CAGR</span>
                                    <span className={`font-bold ${Number(m['5Y']) >= 0 ? 'text-accent-green' : 'text-metric-bad'}`}>
                                      {formatReturnPct(m['5Y'])}
                                    </span>
                                  </div>
                                  <div>
                                    <span className="block text-text-muted text-[10px]">3Y CAGR</span>
                                    <span className={`font-semibold ${Number(m['3Y']) >= 0 ? 'text-accent-teal' : 'text-metric-bad'}`}>
                                      {formatReturnPct(m['3Y'])}
                                    </span>
                                  </div>
                                  <div>
                                    <span className="block text-text-muted text-[10px]">1Y Return</span>
                                    <span className="font-medium text-text-primary">{formatReturnPct(m['1Y'])}</span>
                                  </div>
                                  <div title="Sharpe / Sortino risk-adjusted ratios">
                                    <span className="block text-text-muted text-[10px]">Sharpe / Sort</span>
                                    <span className="font-semibold text-accent-amber">
                                      {sharpe ?? '—'} <span className="text-text-muted">/</span> {sortino ?? '—'}
                                    </span>
                                  </div>
                                  <div title="Worst peak-to-trough fall / annualized volatility">
                                    <span className="block text-text-muted text-[10px]">MaxDD / Vol</span>
                                    <span className="font-semibold text-metric-bad">
                                      {maxDD ? `-${maxDD}%` : '—'}
                                    </span>
                                    {vol && <span className="text-text-muted"> / {vol}%</span>}
                                  </div>
                                  <div title="Positive months % & Calmar ratio">
                                    <span className="block text-text-muted text-[10px]">+Mo% / Calm</span>
                                    <span className="font-semibold text-accent-green">{posMo ? `${posMo}%` : '—'}</span>
                                    {calmar && <span className="text-text-muted"> / {calmar}</span>}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="text-center py-8 text-text-muted text-sm">
                          No Direct Growth funds found with sufficient return history.
                        </div>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* Right: Sticky Live Plan & SIP Estimator */}
          <aside className="lg:col-span-4 min-w-0 lg:sticky lg:top-20">
            <div className="bg-bg-card border border-border rounded-2xl p-5">
              <div className="flex items-center justify-between gap-2 mb-4">
                <h2 className="text-base font-bold text-text-highlight flex items-center gap-2">
                  <Target className="w-4 h-4 text-accent-amber" />
                  Your Plan
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-bg-surface border border-border text-text-secondary">
                    {plannedFunds.length}/5
                  </span>
                </h2>
                {plannedFunds.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearPlan}
                    className="inline-flex items-center gap-1 text-xs font-medium text-text-muted hover:text-accent-rose transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Clear
                  </button>
                )}
              </div>

              {plannedFunds.length === 0 ? (
                <div className="rounded-xl bg-bg-surface/50 border border-dashed border-border p-5 text-center mb-5">
                  <Compass className="w-7 h-7 text-text-muted/60 mx-auto mb-2" />
                  <p className="text-xs text-text-secondary font-medium">No funds shortlisted yet</p>
                  <p className="text-[11px] text-text-muted mt-1 leading-relaxed">
                    Click any category card and add up to 5 funds to unlock the <strong>Weighted Scorecard</strong>, <strong>Step-Up &amp; Tax Lab</strong>, and <strong>Crash Stress Test</strong>.
                  </p>
                </div>
              ) : (
                <div className="space-y-2 mb-5 max-h-60 overflow-y-auto pr-1">
                  {plannedFunds.map(fund => {
                    const code = getSchemeCode(fund);
                    const pct = weighted.weights[code] || 0;
                    const fundSIP = Math.round((monthlySIP * pct) / 100);
                    return (
                      <div
                        key={code}
                        className="flex items-center gap-2 p-2.5 rounded-xl bg-bg-surface border border-border"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-text-primary truncate">{fund.meta.scheme_name}</p>
                          <p className="text-[11px] text-text-muted mt-0.5">
                            {pct.toFixed(0)}% • ₹{fundSIP.toLocaleString('en-IN')}/mo • 5Y: {formatReturnPct(fund.metrics?.['5Y'])}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => togglePlanFund(fund)}
                          aria-label={`Remove ${fund.meta.scheme_name}`}
                          className="p-1 text-text-muted hover:text-accent-rose transition-colors shrink-0 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Quick SIP Estimator */}
              <div className="pt-4 border-t border-border space-y-4">
                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="text-text-secondary font-medium flex items-center gap-1">
                      <IndianRupee className="w-3.5 h-3.5 text-accent-amber" />
                      Monthly SIP
                    </span>
                    <span className="font-bold text-text-highlight">₹{monthlySIP.toLocaleString('en-IN')}</span>
                  </div>
                  <input
                    type="range"
                    min={1000}
                    max={100000}
                    step={1000}
                    value={monthlySIP}
                    onChange={(e) => setMonthlySIP(Number(e.target.value))}
                    aria-label="Monthly SIP amount"
                  />
                </div>

                <div>
                  <span className="block text-xs text-text-secondary font-medium mb-1.5">Investment Horizon</span>
                  <div className="grid grid-cols-5 gap-1.5">
                    {[3, 5, 10, 15, 20].map(y => (
                      <button
                        key={y}
                        type="button"
                        onClick={() => setHorizonYears(y)}
                        className={`py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          horizonYears === y
                            ? 'bg-accent-amber text-bg-primary'
                            : 'bg-bg-surface border border-border text-text-secondary hover:text-text-primary'
                        }`}
                      >
                        {y}Y
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl bg-bg-surface/70 border border-border p-3.5 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-text-muted">Total Invested {stepUpPct > 0 ? `(${stepUpPct}%↑)` : ''}</span>
                    <span className="font-semibold text-text-primary">{formatINR(projection.totalInvested)}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-text-muted">{rateSource}</span>
                    <span className="font-semibold text-accent-teal">{projectionRate.toFixed(1)}% p.a.</span>
                  </div>
                  <div className="pt-2 border-t border-border/60 flex items-center justify-between">
                    <span className="text-xs font-medium text-text-secondary">
                      {adjustInflation ? "Today's Value" : 'Est. Corpus'}
                    </span>
                    <span className="text-lg font-bold text-accent-green">
                      {formatINR(adjustInflation ? projection.realValue : projection.projectedValue)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-text-muted">Weighted Max DD</span>
                    <span className="font-semibold text-metric-bad">
                      {weighted.maxDrawdown.value !== null ? `-${weighted.maxDrawdown.value.toFixed(1)}%` : '—'}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={plannedFunds.length === 0}
                  onClick={handleComparePlanned}
                  className="w-full py-2.5 rounded-xl bg-accent-amber text-bg-primary text-sm font-bold hover:bg-accent-amber-dim transition-colors flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <GitCompare className="w-4 h-4" />
                  Compare Selected ({plannedFunds.length})
                </button>
              </div>
            </div>
          </aside>
        </div>

        {/* Full-Width Portfolio Analytics Lab */}
        <div ref={analyticsRef}>
          <PortfolioAnalyticsPanel
            funds={plannedFunds}
            weights={weights}
            onWeightChange={handleWeightChange}
            onEqualize={handleEqualizeWeights}
            monthlySIP={monthlySIP}
            horizonYears={horizonYears}
            stepUpPct={stepUpPct}
            onStepUpChange={setStepUpPct}
            inflationPct={inflationPct}
            onInflationChange={setInflationPct}
            adjustInflation={adjustInflation}
            onToggleAdjustInflation={() => setAdjustInflation(v => !v)}
            hydratingNav={hydratingNav}
            onHydrateNav={() => hydrateMissingNavs(plannedFunds)}
            activeBlueprint={activeBlueprint}
          />
        </div>

        <div className="mt-8">
          <Disclaimer />
        </div>
      </div>

      {/* Mobile Sticky Bottom Bar */}
      <AnimatePresence>
        {plannedFunds.length > 0 && (
          <motion.div
            initial={{ y: 100, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 100, opacity: 0 }}
            className="lg:hidden fixed bottom-0 left-0 right-0 bg-bg-surface/95 backdrop-blur-xl border-t border-border z-50 px-4 py-3"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-text-highlight">{plannedFunds.length}/5 Funds Selected</div>
                <div className="text-[11px] text-accent-green font-medium">
                  Est. {horizonYears}Y: {formatINR(adjustInflation ? projection.realValue : projection.projectedValue)}
                </div>
              </div>
              <button
                type="button"
                onClick={handleComparePlanned}
                className="px-4 py-2 rounded-xl bg-accent-amber text-bg-primary text-xs font-bold flex items-center gap-1.5"
              >
                <GitCompare className="w-3.5 h-3.5" />
                Compare
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* AI Portfolio Builder Wizard */}
      <AIChat
        context={aiContext}
        suggestions={{ ...SUGGESTIONS.buildPortfolio, analyze: PORTFOLIO_BUILDER_SUGGESTIONS }}
        pageName="Portfolio Builder"
        pageId="build-portfolio"
        autoOpen={false}
        onPlanGenerated={handlePlanGenerated}
        onAction={handleAIAction}
        initialMessage={`👋 Hi! I'm your Portfolio Building assistant.\n\nTo get started, tell me:\n- **What's your investment goal?** (e.g. retirement, child's education, wealth creation)\n- **How long can you stay invested?** (e.g. 3 years, 10+ years)\n- **How do you feel about risk?** (Low / Moderate / High)\n- **What's your monthly SIP amount?** (e.g. ₹5,000 or ₹20,000)\n\nBased on your answers, I'll build a portfolio plan with projected returns right on this page!`}
      />
    </div>
  );
}
