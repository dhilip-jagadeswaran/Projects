import { motion } from 'framer-motion';
import { BookOpen, TrendingUp, Shield, Coins, AlertCircle } from 'lucide-react';
import usePageTitle from '../hooks/usePageTitle';
import AIChat from '../components/ai/LazyAIChat';
import useAIActions from '../hooks/useAIActions';
import { buildGuideContext, SUGGESTIONS } from '../services/pageAI';

function SectionCard({ icon: Icon, title, children }) {
  return (
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-bg-card border border-border rounded-2xl p-6 sm:p-8 hover:border-border-hover transition-colors mb-6"
    >
      <div className="flex items-center gap-3 mb-6 pb-4 border-b border-border/50">
        <div className="p-3 rounded-xl bg-accent-amber/10 text-accent-amber">
          <Icon className="w-6 h-6" />
        </div>
        <h2 className="text-xl font-bold text-text-highlight">{title}</h2>
      </div>
      <div className="space-y-6">
        {children}
      </div>
    </motion.div>
  );
}

function MetricItem({ title, description, badge }) {
  return (
    <div className="group">
      <div className="flex items-center justify-between gap-4 mb-2">
        <h3 className="text-sm font-bold text-text-primary group-hover:text-accent-amber transition-colors flex items-center gap-2">
          {title}
          {badge && <span className="text-[0.65rem] bg-accent-teal/10 text-accent-teal px-2 py-0.5 rounded uppercase tracking-wide">{badge}</span>}
        </h3>
      </div>
      <p className="text-sm text-text-secondary leading-relaxed">{description}</p>
    </div>
  );
}

export default function Guide() {
  usePageTitle('Mutual Fund Guide');
  const handleAIAction = useAIActions();
  const aiContext = buildGuideContext();

  return (
    <div className="max-w-4xl mx-auto px-4 py-12">
      <div className="text-center mb-12">
        <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="inline-flex p-4 rounded-full bg-accent-amber/10 text-accent-amber mb-4">
          <BookOpen className="w-8 h-8" />
        </motion.div>
        <h1 className="text-3xl sm:text-4xl font-bold text-text-highlight mb-4">FundLens Investment Guide</h1>
        <p className="text-text-secondary text-lg max-w-2xl mx-auto">
          Analyzing mutual funds requires evaluating several key parameters to determine if a scheme aligns with your financial goals, risk appetite, and return expectations.
        </p>
      </div>

      <SectionCard icon={TrendingUp} title="1. Performance Parameters">
        <MetricItem 
          title="Returns (1Y, 3Y, 5Y)" 
          description="Evaluates how the fund has performed over various periods. It is recommended to check long-term performance (5–10 years) to see how it handled different market cycles." 
        />
        <MetricItem 
          title="Benchmark Performance" 
          description="Compares the fund's returns against its designated benchmark (e.g., Nifty 50). A good fund should consistently outperform its benchmark." 
        />
        <MetricItem 
          title="Alpha" 
          badge="Higher is Better"
          description="Measures the excess return the fund generates over its benchmark. A positive alpha is desirable, as it indicates the manager's ability to outperform." 
        />
      </SectionCard>

      <SectionCard icon={Shield} title="2. Risk Parameters">
        <MetricItem 
          title="Beta" 
          description="Measures a fund's volatility relative to the market. A Beta of 1 indicates the fund moves with the market; > 1 indicates higher volatility (higher risk/potential return), and < 1 indicates lower volatility (more stable)." 
        />
        <MetricItem 
          title="Standard Deviation (SD)" 
          badge="Lower is Better"
          description="Indicates how much a fund's returns deviate from its average return. Higher SD signifies higher volatility and risk." 
        />
        <MetricItem 
          title="Sharpe Ratio" 
          badge="Higher is Better"
          description="Measures risk-adjusted returns—how much return is earned per unit of risk taken. A higher Sharpe ratio is better." 
        />
        <MetricItem 
          title="Sortino Ratio" 
          badge="Higher is Better"
          description="Similar to Sharpe, but only considers negative volatility (harmful risk), offering a better picture of risk-adjusted performance." 
        />
        <MetricItem 
          title="Riskometer" 
          description="A SEBI-mandated tool that indicates the risk level of a scheme (Low, Moderately Low, Moderate, Moderately High, High, or Very High)." 
        />
      </SectionCard>

      <SectionCard icon={Coins} title="3. Cost & Management Parameters">
        <MetricItem 
          title="Expense Ratio (TER)" 
          badge="Lower is Better"
          description="The annual percentage of total assets charged by the fund house for management and administration. Lower is better, as a high ratio reduces net returns." 
        />
        <MetricItem 
          title="Portfolio Turnover Ratio (PTR)" 
          description="Indicates how frequently the fund manager buys and sells securities. A high turnover might indicate higher transaction costs, which can impact returns." 
        />
        <MetricItem 
          title="Fund Manager Experience" 
          description="The track record and experience of the fund manager play a crucial role in the fund's success." 
        />
        <MetricItem 
          title="Assets Under Management (AUM)" 
          description="The total money managed by the scheme. A higher AUM often indicates investor trust, but it should not be the sole factor for selection." 
        />
        <MetricItem 
          title="Exit Load" 
          description="Fee charged for redeeming units before a specified period (e.g., 1% if redeemed within 1 year)." 
        />
      </SectionCard>

      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-gradient-to-br from-bg-card to-bg-surface border border-border rounded-2xl overflow-hidden mt-8"
      >
        <div className="p-6 sm:p-8 border-b border-border/50 flex items-center gap-3">
          <AlertCircle className="w-5 h-5 text-accent-indigo" />
          <h2 className="text-xl font-bold text-text-highlight">Summary Table: What to Look For</h2>
        </div>
        <div className="overflow-x-auto p-6 sm:p-8">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b border-border text-text-muted pb-4">
                <th className="pb-3 font-semibold w-1/3">Parameter</th>
                <th className="pb-3 font-semibold w-1/3">Ideal Value</th>
                <th className="pb-3 font-semibold">What it Means</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              <tr className="hover:bg-bg-card-hover transition-colors">
                <td className="py-4 font-medium text-text-primary">Expense Ratio</td>
                <td className="py-4 text-accent-teal font-medium">Lower</td>
                <td className="py-4 text-text-secondary">Higher net returns</td>
              </tr>
              <tr className="hover:bg-bg-card-hover transition-colors">
                <td className="py-4 font-medium text-text-primary">Alpha</td>
                <td className="py-4 text-accent-teal font-medium">Higher / Positive</td>
                <td className="py-4 text-text-secondary">Outperforms benchmark</td>
              </tr>
              <tr className="hover:bg-bg-card-hover transition-colors">
                <td className="py-4 font-medium text-text-primary">Beta</td>
                <td className="py-4 text-accent-teal font-medium">Lower (&lt;1)</td>
                <td className="py-4 text-text-secondary">Lower volatility</td>
              </tr>
              <tr className="hover:bg-bg-card-hover transition-colors">
                <td className="py-4 font-medium text-text-primary">Sharpe Ratio</td>
                <td className="py-4 text-accent-teal font-medium">Higher</td>
                <td className="py-4 text-text-secondary">Better risk-adjusted return</td>
              </tr>
              <tr className="hover:bg-bg-card-hover transition-colors">
                <td className="py-4 font-medium text-text-primary">Standard Deviation</td>
                <td className="py-4 text-accent-teal font-medium">Lower</td>
                <td className="py-4 text-text-secondary">Lower volatility</td>
              </tr>
              <tr className="hover:bg-bg-card-hover transition-colors">
                <td className="py-4 font-medium text-text-primary">PTR</td>
                <td className="py-4 text-accent-teal font-medium">Lower</td>
                <td className="py-4 text-text-secondary">Fewer buying/selling costs</td>
              </tr>
            </tbody>
          </table>
        </div>
      </motion.div>

      <AIChat
        context={aiContext}
        suggestions={SUGGESTIONS.guide}
        pageName="Guide"
        pageId="guide"
        onAction={handleAIAction}
      />
    </div>
  );
}
