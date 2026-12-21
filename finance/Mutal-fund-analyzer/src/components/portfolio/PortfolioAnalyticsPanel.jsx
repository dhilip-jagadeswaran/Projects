import { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import {
  Activity,
  AlertTriangle,
  ShieldAlert,
  TrendingUp,
  IndianRupee,
  Scale,
  Receipt,
  CheckCircle2,
  Flame,
  Info,
  History,
  RefreshCw,
  ArrowDownRight,
  Loader2,
} from 'lucide-react';
import {
  getSchemeCode,
  computeWeightedMetrics,
  analyzeDiversification,
  projectStepUpSIP,
  estimateLTCGTax,
  runStressTests,
  computePortfolioBacktest,
  computeGlidePath,
  computeFreshSIPRebalance,
} from '../../utils/portfolioBuilderEngine';

const ASSET_COLORS = {
  equity: { label: 'Equity', bar: 'bg-blue-500', text: 'text-blue-400' },
  index: { label: 'Index / ETF', bar: 'bg-orange-500', text: 'text-orange-400' },
  hybrid: { label: 'Hybrid', bar: 'bg-emerald-500', text: 'text-emerald-400' },
  debt: { label: 'Debt', bar: 'bg-amber-500', text: 'text-amber-400' },
  gold: { label: 'Gold / Silver', bar: 'bg-yellow-400', text: 'text-yellow-300' },
  international: { label: 'International', bar: 'bg-cyan-500', text: 'text-cyan-400' },
  fof: { label: 'FoF', bar: 'bg-purple-500', text: 'text-purple-400' },
};

function fmtINR(v) {
  if (!Number.isFinite(v)) return '₹0';
  if (v >= 10_000_000) return `₹${(v / 10_000_000).toFixed(2)} Cr`;
  if (v >= 100_000) return `₹${(v / 100_000).toFixed(2)} L`;
  return `₹${Math.round(v).toLocaleString('en-IN')}`;
}

function fmtMetric(metricObj, { suffix = '', decimals = 1, signed = false } = {}) {
  if (!metricObj || metricObj.value === null) return 'N/A';
  const num = metricObj.value;
  const prefix = signed && num >= 0 ? '+' : '';
  return `${prefix}${num.toFixed(decimals)}${suffix}`;
}

function MetricCard({ label, metricObj, suffix = '', decimals = 1, signed = false, accent = 'text-text-highlight', hint = '' }) {
  const partial = metricObj && metricObj.coveredCount > 0 && metricObj.coveredCount < metricObj.totalCount;
  return (
    <div className="bg-bg-surface border border-border rounded-xl p-3.5" title={hint}>
      <div className="flex items-center justify-between gap-1 mb-1">
        <span className="text-[11px] font-medium text-text-muted uppercase tracking-wider truncate">{label}</span>
        {partial && (
          <span className="text-[10px] text-accent-amber" title={`Based on ${metricObj.coveredCount}/${metricObj.totalCount} funds with data`}>
            {metricObj.coveredCount}/{metricObj.totalCount}
          </span>
        )}
      </div>
      <div className={`text-lg font-bold ${accent}`}>
        {fmtMetric(metricObj, { suffix, decimals, signed })}
      </div>
    </div>
  );
}

const TABS = [
  { id: 'scorecard', label: 'Scorecard & Weights', icon: Activity },
  { id: 'backtest', label: 'Real Backtest', icon: History },
  { id: 'projection', label: 'Step-Up & Tax', icon: TrendingUp },
  { id: 'stress', label: 'Crash Stress Test', icon: ShieldAlert },
  { id: 'glide', label: 'Glide Path & Rebalance', icon: ArrowDownRight },
];

const LOOKBACK_OPTIONS = [
  { label: '1Y', value: 1 },
  { label: '3Y', value: 3 },
  { label: '5Y', value: 5 },
  { label: 'Max', value: Infinity },
];

export default function PortfolioAnalyticsPanel({
  funds,
  weights,
  onWeightChange,
  onEqualize,
  monthlySIP,
  horizonYears,
  stepUpPct,
  onStepUpChange,
  inflationPct,
  onInflationChange,
  adjustInflation,
  onToggleAdjustInflation,
  hydratingNav = false,
  onHydrateNav,
  activeBlueprint = null,
}) {
  const [activeTab, setActiveTab] = useState('scorecard');
  const [backtestYears, setBacktestYears] = useState(5);
  const [deRiskYears, setDeRiskYears] = useState(3);
  const [rebalanceValue, setRebalanceValue] = useState(500_000);
  const [driftedWeights, setDriftedWeights] = useState(null);

  const weighted = useMemo(() => computeWeightedMetrics(funds, weights), [funds, weights]);
  const div = useMemo(() => analyzeDiversification(funds, weights), [funds, weights]);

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

  const tax = useMemo(
    () => estimateLTCGTax({ totalGains: projection.totalGains, horizonYears }),
    [projection.totalGains, horizonYears]
  );

  const stressScenarios = useMemo(
    () => runStressTests({ corpus: projection.projectedValue, historicalMaxDrawdown: weighted.maxDrawdown.value }),
    [projection.projectedValue, weighted.maxDrawdown.value]
  );

  const backtest = useMemo(
    () => computePortfolioBacktest({ funds, rawWeights: weights, monthlySIP, lookbackYears: backtestYears }),
    [funds, weights, monthlySIP, backtestYears]
  );

  const currentEquityPct = useMemo(() => {
    const eq = div.assetClasses
      .filter(a => a.id === 'equity' || a.id === 'index' || a.id === 'international')
      .reduce((s, a) => s + a.pct, 0);
    const hybrid = div.assetClasses
      .filter(a => a.id === 'hybrid')
      .reduce((s, a) => s + a.pct, 0);
    return Math.min(100, Math.round(eq + hybrid * 0.6));
  }, [div.assetClasses]);

  const glidePath = useMemo(
    () => computeGlidePath({
      currentEquityPct,
      horizonYears,
      monthlySIP,
      equityRatePct: 13,
      defensiveRatePct: 7,
      deRiskYears,
      targetFinalEquityPct: Math.min(currentEquityPct, 20),
    }),
    [currentEquityPct, horizonYears, monthlySIP, deRiskYears]
  );

  const rebalance = useMemo(
    () => computeFreshSIPRebalance({
      funds,
      currentWeights: driftedWeights || weights,
      targetWeights: weights,
      totalPortfolioValue: rebalanceValue,
      monthlySIP,
    }),
    [funds, driftedWeights, weights, rebalanceValue, monthlySIP]
  );

  const handleSimulateBullDrift = () => {
    const next = {};
    funds.forEach(f => {
      const code = getSchemeCode(f);
      const base = weighted.weights[code] || 0;
      const cat = String(f?.meta?.scheme_category || '').toLowerCase();
      const isEq = cat.includes('equity') || cat.includes('index') || cat.includes('mid') || cat.includes('small');
      next[code] = isEq ? base * 1.35 : base * 0.9;
    });
    setDriftedWeights(next);
  };

  if (!funds || funds.length === 0) return null;

  return (
    <section className="mt-8 bg-bg-card border border-border rounded-2xl overflow-hidden">
      {/* Header + Tabs */}
      <div className="px-5 py-4 border-b border-border bg-bg-surface/60 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-text-highlight flex items-center gap-2">
              <Activity className="w-5 h-5 text-accent-amber" />
              Portfolio Analytics Lab
              {activeBlueprint && (
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-accent-teal/15 text-accent-teal border border-accent-teal/30">
                  {activeBlueprint.name}
                </span>
              )}
            </h2>
            <p className="text-xs text-text-secondary mt-0.5">
              {activeBlueprint
                ? activeBlueprint.whyItWorks
                : 'Real AMFI/mfapi NAV backtesting, custom weights, glide path de-risking, tax-free rebalancing, and crash stress tests.'}
            </p>
          </div>
          {activeBlueprint?.rebalanceRule && (
            <div className="text-[11px] text-text-muted bg-bg-card border border-border rounded-lg px-3 py-1.5 shrink-0 max-w-xs">
              <span className="text-accent-amber font-semibold">Rule: </span>
              {activeBlueprint.rebalanceRule}
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {TABS.map(tab => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  active
                    ? 'bg-accent-amber text-bg-primary'
                    : 'bg-bg-card border border-border text-text-secondary hover:text-text-primary'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="p-5">
        {/* TAB 1: Scorecard, Custom Weights & Diversification Diagnostics */}
        {activeTab === 'scorecard' && (
          <div className="space-y-6">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-text-muted mb-3">
                Weighted Portfolio Scorecard (Real Data)
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3">
                <MetricCard label="5Y CAGR" metricObj={weighted.return5Y} suffix="%" signed accent={(weighted.return5Y.value ?? 0) >= 0 ? 'text-accent-green' : 'text-metric-bad'} />
                <MetricCard label="3Y CAGR" metricObj={weighted.return3Y} suffix="%" signed accent={(weighted.return3Y.value ?? 0) >= 0 ? 'text-accent-teal' : 'text-metric-bad'} />
                <MetricCard label="1Y Return" metricObj={weighted.return1Y} suffix="%" signed />
                <MetricCard label="Since Inception" metricObj={weighted.sinceInception} suffix="%" signed />
                <MetricCard label="Sharpe Ratio" metricObj={weighted.sharpe} decimals={2} accent="text-accent-amber" hint="Risk-adjusted return vs volatility" />
                <MetricCard label="Sortino Ratio" metricObj={weighted.sortino} decimals={2} accent="text-accent-teal" hint="Downside-risk adjusted return" />
                <MetricCard label="Calmar Ratio" metricObj={weighted.calmar} decimals={2} hint="Annual return divided by max drawdown" />
                <MetricCard label="Volatility" metricObj={weighted.volatility} suffix="%" accent="text-text-primary" hint="Annualized standard deviation" />
                <MetricCard label="Max Drawdown" metricObj={weighted.maxDrawdown} suffix="%" accent="text-metric-bad" hint="Weighted worst historical peak-to-trough drop" />
                <MetricCard label="+Months Consistency" metricObj={weighted.positiveMonthsPct} suffix="%" accent="text-accent-green" hint="% of months ending positive" />
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-7 bg-bg-surface/60 border border-border rounded-xl p-4">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-text-muted flex items-center gap-1.5">
                    <Scale className="w-3.5 h-3.5 text-accent-amber" />
                    Custom Allocation Weights (Normalized to 100%)
                  </h3>
                  <button
                    type="button"
                    onClick={onEqualize}
                    className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-bg-card border border-border text-text-secondary hover:text-accent-amber transition-colors cursor-pointer"
                  >
                    Auto-Equalize
                  </button>
                </div>

                <div className="space-y-3">
                  {funds.map(f => {
                    const code = getSchemeCode(f);
                    const pct = weighted.weights[code] || 0;
                    const rawVal = Number(weights[code]);
                    const sliderVal = Number.isFinite(rawVal) ? rawVal : Math.round(pct);
                    const fundSIP = Math.round((monthlySIP * pct) / 100);
                    return (
                      <div key={code} className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="text-text-primary font-medium truncate">{f.meta.scheme_name}</span>
                          <span className="shrink-0 font-bold text-accent-amber">
                            {pct.toFixed(0)}% <span className="text-text-muted font-normal">(₹{fundSIP.toLocaleString('en-IN')}/mo)</span>
                          </span>
                        </div>
                        <input
                          type="range"
                          min={5}
                          max={100}
                          step={5}
                          value={Math.max(5, Math.min(100, sliderVal || 20))}
                          onChange={(e) => onWeightChange(code, Number(e.target.value))}
                          aria-label={`Weight for ${f.meta.scheme_name}`}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="lg:col-span-5 space-y-4">
                <div className="bg-bg-surface/60 border border-border rounded-xl p-4">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-text-muted mb-3">
                    Asset-Class Mix
                  </h3>
                  <div className="flex h-3 rounded-full overflow-hidden bg-bg-primary mb-3">
                    {div.assetClasses.map(a => (
                      <div
                        key={a.id}
                        className={ASSET_COLORS[a.id]?.bar || 'bg-blue-500'}
                        style={{ width: `${a.pct}%` }}
                        title={`${ASSET_COLORS[a.id]?.label || a.id}: ${a.pct.toFixed(1)}%`}
                      />
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-3 text-xs">
                    {div.assetClasses.map(a => (
                      <span key={a.id} className="inline-flex items-center gap-1.5 text-text-secondary">
                        <span className={`w-2.5 h-2.5 rounded-sm ${ASSET_COLORS[a.id]?.bar || 'bg-blue-500'}`} />
                        <span>{ASSET_COLORS[a.id]?.label || a.id}:</span>
                        <strong className="text-text-highlight">{a.pct.toFixed(0)}%</strong>
                      </span>
                    ))}
                  </div>
                  <div className="mt-3 pt-3 border-t border-border/60 flex items-center gap-4 text-[11px] text-text-muted">
                    <span>AMCs: <strong className="text-text-primary">{div.amcCount}</strong></span>
                    <span>Categories: <strong className="text-text-primary">{div.categoryCount}</strong></span>
                    <span>Avg Age: <strong className="text-text-primary">{fmtMetric(weighted.fundAgeYears, { suffix: 'Y', decimals: 1 })}</strong></span>
                  </div>
                </div>

                <div className="bg-bg-surface/60 border border-border rounded-xl p-4">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-text-muted mb-2.5">
                    Diversification Diagnostics
                  </h3>
                  {div.warnings.length === 0 ? (
                    <div className="flex items-start gap-2 text-xs text-accent-green">
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>Healthy spread across AMCs, categories, and weights. Click <strong>Compare Selected</strong> to inspect stock-level overlap.</span>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {div.warnings.map((w, idx) => (
                        <div
                          key={idx}
                          className={`flex items-start gap-2 p-2.5 rounded-lg border text-xs ${
                            w.severity === 'rose'
                              ? 'bg-accent-rose/10 border-accent-rose/25 text-accent-rose'
                              : w.severity === 'amber'
                              ? 'bg-accent-amber/10 border-accent-amber/25 text-accent-amber'
                              : 'bg-accent-blue/10 border-accent-blue/25 text-accent-blue'
                          }`}
                        >
                          {w.severity === 'info' ? <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" /> : <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />}
                          <span>{w.message}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: Real Historical Monthly SIP Backtest */}
        {activeTab === 'backtest' && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-text-highlight">
                  Actual Historical Monthly SIP Replay (₹{monthlySIP.toLocaleString('en-IN')}/mo)
                </h3>
                <p className="text-xs text-text-secondary mt-0.5">
                  Buys real units on the first trading day of each month using actual AMFI/mfapi NAVs — computes exact Newton-Raphson XIRR.
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {LOOKBACK_OPTIONS.map(opt => (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => setBacktestYears(opt.value)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                      backtestYears === opt.value
                        ? 'bg-accent-amber text-bg-primary'
                        : 'bg-bg-surface border border-border text-text-secondary hover:text-text-primary'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {hydratingNav ? (
              <div className="rounded-xl bg-bg-surface/40 border border-border p-10 flex flex-col items-center gap-3">
                <Loader2 className="w-6 h-6 text-accent-amber animate-spin" />
                <p className="text-xs text-text-muted">Loading historical NAV series for real backtesting…</p>
              </div>
            ) : !backtest.available ? (
              <div className="rounded-xl bg-bg-surface/60 border border-border p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs text-text-secondary">{backtest.reason}</p>
                {onHydrateNav && (
                  <button
                    type="button"
                    onClick={onHydrateNav}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-accent-amber text-bg-primary shrink-0 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Load Historical NAVs
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="bg-bg-surface border border-border rounded-xl p-3.5">
                    <span className="text-[11px] text-text-muted uppercase tracking-wider">Actual Invested</span>
                    <div className="text-lg font-bold text-text-highlight mt-1">{fmtINR(backtest.totalInvested)}</div>
                    <div className="text-[11px] text-text-muted mt-0.5">{backtest.monthsCount} months ({backtest.startMonth} → {backtest.endMonth})</div>
                  </div>
                  <div className="bg-bg-surface border border-border rounded-xl p-3.5">
                    <span className="text-[11px] text-text-muted uppercase tracking-wider">Actual Value</span>
                    <div className="text-lg font-bold text-accent-green mt-1">{fmtINR(backtest.finalValue)}</div>
                    <div className="text-[11px] text-accent-green mt-0.5">
                      {backtest.absReturnPct >= 0 ? '+' : ''}{backtest.absReturnPct.toFixed(1)}% absolute
                    </div>
                  </div>
                  <div className="bg-bg-surface border border-border rounded-xl p-3.5">
                    <span className="text-[11px] text-text-muted uppercase tracking-wider">Real Portfolio XIRR</span>
                    <div className={`text-lg font-bold mt-1 ${(backtest.xirrPct ?? 0) >= 0 ? 'text-accent-teal' : 'text-metric-bad'}`}>
                      {backtest.xirrPct !== null ? `${backtest.xirrPct >= 0 ? '+' : ''}${backtest.xirrPct}% p.a.` : 'N/A'}
                    </div>
                    <div className="text-[11px] text-text-muted mt-0.5">True cashflow-timed return</div>
                  </div>
                  <div className="bg-bg-surface border border-border rounded-xl p-3.5">
                    <span className="text-[11px] text-text-muted uppercase tracking-wider">Worst Portfolio Drop</span>
                    <div className="text-lg font-bold text-metric-bad mt-1">-{backtest.maxDropPct}%</div>
                    <div className="text-[11px] text-text-muted mt-0.5">Peak-to-trough during SIP</div>
                  </div>
                </div>

                <div className="bg-bg-surface/40 border border-border rounded-xl p-4 h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={backtest.series} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                      <defs>
                        <linearGradient id="btValueGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#22c55e" stopOpacity={0.35} />
                          <stop offset="95%" stopColor="#22c55e" stopOpacity={0.02} />
                        </linearGradient>
                        <linearGradient id="btInvGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#6366f1" stopOpacity={0.28} />
                          <stop offset="95%" stopColor="#6366f1" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#2a2a3e" />
                      <XAxis dataKey="label" stroke="#6b7280" fontSize={11} minTickGap={24} />
                      <YAxis stroke="#6b7280" fontSize={11} tickFormatter={(v) => fmtINR(v).replace('₹', '')} width={60} />
                      <Tooltip
                        contentStyle={{ background: '#16162a', border: '1px solid #2a2a3e', borderRadius: 12, fontSize: 12 }}
                        formatter={(val, name) => [fmtINR(val), name]}
                      />
                      <Area type="monotone" dataKey="invested" name="Invested" stroke="#6366f1" fill="url(#btInvGrad)" strokeWidth={2} />
                      <Area type="monotone" dataKey="value" name="Real Portfolio Value" stroke="#22c55e" fill="url(#btValueGrad)" strokeWidth={2.5} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>

                <p className="text-[11px] text-text-muted">
                  Pre-tax historical simulation on the common overlapping history of all shortlisted funds. Past performance does not guarantee future returns.
                </p>
              </>
            )}
          </div>
        )}

        {/* TAB 3: Step-Up SIP, Inflation & LTCG Tax Harvesting */}
        {activeTab === 'projection' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-xl bg-bg-surface/60 border border-border">
              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="text-text-secondary font-medium">Annual SIP Step-Up</span>
                  <span className="font-bold text-accent-amber">{stepUpPct}% / yr</span>
                </div>
                <div className="grid grid-cols-5 gap-1">
                  {[0, 5, 10, 15, 20].map(pct => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => onStepUpChange(pct)}
                      className={`py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                        stepUpPct === pct ? 'bg-accent-amber text-bg-primary' : 'bg-bg-card border border-border text-text-secondary'
                      }`}
                    >
                      {pct}%
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="text-text-secondary font-medium">Inflation (CPI)</span>
                  <span className="font-bold text-text-highlight">{inflationPct}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={10}
                  step={0.5}
                  value={inflationPct}
                  onChange={(e) => onInflationChange(Number(e.target.value))}
                  aria-label="Annual inflation percentage"
                />
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-3">
                <span className="text-xs text-text-secondary font-medium">Show in Today&apos;s Money</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={adjustInflation}
                  onClick={onToggleAdjustInflation}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full border transition-colors cursor-pointer ${
                    adjustInflation ? 'bg-accent-teal border-accent-teal' : 'bg-bg-input border-border'
                  }`}
                >
                  <span className={`inline-block h-4 w-4 rounded-full bg-white transform transition-transform ${adjustInflation ? 'translate-x-6' : 'translate-x-1'}`} />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="bg-bg-surface border border-border rounded-xl p-3.5">
                <span className="text-[11px] text-text-muted uppercase tracking-wider flex items-center gap-1">
                  <IndianRupee className="w-3 h-3" /> Total Invested
                </span>
                <div className="text-lg font-bold text-text-highlight mt-1">{fmtINR(projection.totalInvested)}</div>
                <div className="text-[11px] text-text-muted mt-0.5">{rateSource}: {projectionRate.toFixed(1)}%</div>
              </div>
              <div className="bg-bg-surface border border-border rounded-xl p-3.5">
                <span className="text-[11px] text-text-muted uppercase tracking-wider">
                  {adjustInflation ? "Real Corpus (Today's ₹)" : 'Nominal Corpus'}
                </span>
                <div className="text-lg font-bold text-accent-green mt-1">
                  {fmtINR(adjustInflation ? projection.realValue : projection.projectedValue)}
                </div>
                <div className="text-[11px] text-text-muted mt-0.5">
                  {adjustInflation ? `Nominal: ${fmtINR(projection.projectedValue)}` : `Real @ ${inflationPct}%: ${fmtINR(projection.realValue)}`}
                </div>
              </div>
              <div className="bg-bg-surface border border-border rounded-xl p-3.5">
                <span className="text-[11px] text-text-muted uppercase tracking-wider">Extra from Step-Up</span>
                <div className="text-lg font-bold text-accent-amber mt-1">+{fmtINR(projection.extraFromStepUp)}</div>
                <div className="text-[11px] text-text-muted mt-0.5">vs flat SIP ({fmtINR(projection.flatProjectedValue)})</div>
              </div>
              <div className="bg-bg-surface border border-border rounded-xl p-3.5">
                <span className="text-[11px] text-text-muted uppercase tracking-wider flex items-center gap-1">
                  <Receipt className="w-3 h-3 text-accent-teal" /> LTCG Harvest Savings
                </span>
                <div className="text-lg font-bold text-accent-teal mt-1">~{fmtINR(tax.potentialSavings)}</div>
                <div className="text-[11px] text-text-muted mt-0.5">Est. tax w/o harvest: {fmtINR(tax.lumpSumTax)}</div>
              </div>
            </div>

            <div className="bg-bg-surface/40 border border-border rounded-xl p-4 h-72">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={projection.schedule} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="pbTotalGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#14b8a6" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#14b8a6" stopOpacity={0.02} />
                    </linearGradient>
                    <linearGradient id="pbInvestedGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#2a2a3e" />
                  <XAxis dataKey="label" stroke="#6b7280" fontSize={11} />
                  <YAxis stroke="#6b7280" fontSize={11} tickFormatter={(v) => fmtINR(v).replace('₹', '')} width={60} />
                  <Tooltip
                    contentStyle={{ background: '#16162a', border: '1px solid #2a2a3e', borderRadius: 12, fontSize: 12 }}
                    formatter={(val, name) => [fmtINR(val), name]}
                  />
                  <Area type="monotone" dataKey="invested" name="Total Invested" stroke="#f59e0b" fill="url(#pbInvestedGrad)" strokeWidth={2} />
                  <Area
                    type="monotone"
                    dataKey={adjustInflation ? 'realValue' : 'totalValue'}
                    name={adjustInflation ? "Real Value (Today's ₹)" : 'Projected Value'}
                    stroke="#14b8a6"
                    fill="url(#pbTotalGrad)"
                    strokeWidth={2.5}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>

            <p className="text-[11px] text-text-muted">
              Illustrative estimate only: India equity LTCG uses FY24-25+ rule ({tax.ratePct}% above ₹1.25L gain per financial year). Debt/non-equity taxation differs. Past performance does not guarantee future returns.
            </p>
          </div>
        )}

        {/* TAB 4: Crash Stress-Test Simulator */}
        {activeTab === 'stress' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3.5 rounded-xl bg-accent-rose/10 border border-accent-rose/25 text-xs">
              <span className="flex items-center gap-2 text-accent-rose font-medium">
                <Flame className="w-4 h-4 shrink-0" />
                Stress-testing your illustrative <strong>{horizonYears}Y corpus ({fmtINR(projection.projectedValue)})</strong> against real downturns.
              </span>
              <span className="text-text-secondary">
                Worst weighted historical DD: <strong className="text-text-highlight">{fmtMetric(weighted.maxDrawdown, { suffix: '%' })}</strong>
              </span>
            </div>

            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="compare-table">
                <thead>
                  <tr>
                    <th>Scenario</th>
                    <th>Market Drop</th>
                    <th>Est. Rupee Loss</th>
                    <th>Remaining Value</th>
                    <th>Gain Needed to Recover</th>
                  </tr>
                </thead>
                <tbody>
                  {stressScenarios.map(s => (
                    <tr key={s.id} className={s.isHistorical ? 'bg-accent-amber/5' : ''}>
                      <td className="font-semibold text-text-highlight">
                        {s.label}
                        {s.isHistorical && (
                          <span className="ml-2 px-1.5 py-0.5 rounded text-[10px] font-bold bg-accent-amber/20 text-accent-amber">
                            REAL DATA
                          </span>
                        )}
                      </td>
                      <td className="text-metric-bad font-bold">-{s.dropPct}%</td>
                      <td className="text-metric-bad">-{fmtINR(s.lossAmount)}</td>
                      <td className="font-semibold text-text-primary">{fmtINR(s.remainingValue)}</td>
                      <td className="text-accent-amber font-bold">+{s.recoveryGainPct.toFixed(1)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <p className="text-[11px] text-text-muted">
              A 50% fall requires a +100% recovery just to break even. Checking drawdown comfort before investing helps prevent panic-selling during corrections.
            </p>
          </div>
        )}

        {/* TAB 5: Goal Glide Path & Tax-Free Fresh-SIP Rebalancing */}
        {activeTab === 'glide' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Glide Path */}
            <div className="lg:col-span-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-text-highlight">Goal-Based Glide Path</h3>
                  <p className="text-xs text-text-secondary">
                    Steps equity ({currentEquityPct}%) down to 20% over the final {deRiskYears}Y before your goal.
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {[2, 3, 5].map(y => (
                    <button
                      key={y}
                      type="button"
                      onClick={() => setDeRiskYears(y)}
                      className={`px-2 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                        deRiskYears === y ? 'bg-accent-amber text-bg-primary' : 'bg-bg-surface border border-border text-text-secondary'
                      }`}
                    >
                      {y}Y
                    </button>
                  ))}
                </div>
              </div>

              <div className="bg-bg-surface/40 border border-border rounded-xl p-3 h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={glidePath.schedule} margin={{ top: 6, right: 8, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#2a2a3e" />
                    <XAxis dataKey="label" stroke="#6b7280" fontSize={10} />
                    <YAxis stroke="#6b7280" fontSize={10} unit="%" domain={[0, 100]} />
                    <Tooltip
                      contentStyle={{ background: '#16162a', border: '1px solid #2a2a3e', borderRadius: 12, fontSize: 12 }}
                      formatter={(val, name) => [`${val}%`, name]}
                    />
                    <Bar dataKey="equityPct" name="Equity" stackId="a" fill="#3b82f6" />
                    <Bar dataKey="defensivePct" name="Debt / Hybrid / Gold" stackId="a" fill="#14b8a6" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="bg-bg-surface border border-border rounded-xl p-3">
                  <span className="text-[10px] uppercase tracking-wider text-text-muted">Static -35% Crash Risk</span>
                  <div className="text-base font-bold text-metric-bad mt-1">-{fmtINR(glidePath.staticCrashLoss)}</div>
                  <div className="text-[10px] text-text-muted">If crash hits 1Y before goal</div>
                </div>
                <div className="bg-bg-surface border border-accent-teal/30 rounded-xl p-3">
                  <span className="text-[10px] uppercase tracking-wider text-accent-teal">Downside Protected</span>
                  <div className="text-base font-bold text-accent-green mt-1">~{fmtINR(glidePath.crashLossSaved)}</div>
                  <div className="text-[10px] text-text-muted">Saved vs holding static equity</div>
                </div>
              </div>
            </div>

            {/* Tax-Free Fresh-SIP Rebalance */}
            <div className="lg:col-span-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-text-highlight">Tax-Free Fresh-SIP Rebalancing</h3>
                  <p className="text-xs text-text-secondary">
                    Fix drift using new SIPs only — zero selling, zero STCG/LTCG tax.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleSimulateBullDrift}
                  className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-accent-amber/15 border border-accent-amber/30 text-accent-amber hover:bg-accent-amber/25 cursor-pointer"
                >
                  Simulate Rally Drift
                </button>
              </div>

              <div className="flex items-center justify-between gap-3 bg-bg-surface/60 border border-border rounded-xl px-3 py-2 text-xs">
                <span className="text-text-muted">Portfolio Value</span>
                <div className="flex items-center gap-1.5">
                  {[250_000, 500_000, 1_000_000].map(val => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setRebalanceValue(val)}
                      className={`px-2 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                        rebalanceValue === val ? 'bg-accent-amber text-bg-primary' : 'bg-bg-card border border-border text-text-secondary'
                      }`}
                    >
                      {fmtINR(val)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-border overflow-x-auto">
                <table className="compare-table">
                  <thead>
                    <tr>
                      <th>Fund</th>
                      <th>Cur → Tgt</th>
                      <th>Fresh SIP</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rebalance.rows.map(r => (
                      <tr key={r.code}>
                        <td className="text-xs text-text-primary max-w-[180px] truncate">{r.name}</td>
                        <td className="text-xs whitespace-nowrap">
                          <span className={r.status === 'overweight' ? 'text-accent-rose font-semibold' : r.status === 'underweight' ? 'text-accent-teal font-semibold' : 'text-text-secondary'}>
                            {r.curPct.toFixed(0)}%
                          </span>
                          <span className="text-text-muted"> → {r.tgtPct.toFixed(0)}%</span>
                        </td>
                        <td className="text-xs font-bold whitespace-nowrap">
                          {r.suggestedMonthlySIP > 0 ? (
                            <span className="text-accent-green">₹{r.suggestedMonthlySIP.toLocaleString('en-IN')}/mo</span>
                          ) : (
                            <span className="text-text-muted">Pause new SIP</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="text-xs text-text-secondary flex items-center justify-between bg-bg-surface/60 border border-border rounded-xl px-3.5 py-2.5">
                <span>
                  {rebalance.totalShortfall > 0
                    ? <>Shortfall to target: <strong className="text-text-highlight">{fmtINR(rebalance.totalShortfall)}</strong></>
                    : 'Portfolio is balanced at target weights.'}
                </span>
                <span className="font-bold text-accent-teal">
                  {rebalance.monthsToRebalance > 0 ? `~${rebalance.monthsToRebalance} mo @ ₹${monthlySIP.toLocaleString('en-IN')}/mo` : '0 mo'}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
