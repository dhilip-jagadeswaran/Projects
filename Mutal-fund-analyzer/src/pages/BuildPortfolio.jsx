import { useState, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { CATEGORIES } from '../data/categories';
import { getCategoryFunds, batchCompare } from '../services/mfService';
import AIChat from '../components/ai/LazyAIChat';
import useAIActions from '../hooks/useAIActions';
import PortfolioPlanCard from '../components/ai/PortfolioPlanCard';
import { buildPortfolioWizardContext, PORTFOLIO_BUILDER_SUGGESTIONS } from '../services/portfolioWizardContext';
import { buildPortfolioBuilderPageContext, SUGGESTIONS } from '../services/pageAI';
import { 
  Compass, ChevronDown, TrendingUp, ShieldAlert,
  Clock, Landmark, CheckCircle, ArrowRight, X, AlertTriangle, Plus
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

export default function BuildPortfolio() {
  const navigate = useNavigate();
  const handleAIAction = useAIActions();
  const wizardContext = useMemo(() => buildPortfolioWizardContext(CATEGORIES), []);
  const [expandedCategory, setExpandedCategory] = useState(null);
  const [expandedSubCategory, setExpandedSubCategory] = useState(null);
  const [activeExplorerSubCategory, setActiveExplorerSubCategory] = useState(null);
  
  const [fundsLoading, setFundsLoading] = useState(false);
  const [subCategoryFunds, setSubCategoryFunds] = useState([]);
  
  // Planned portfolio: array of fund objects
  const [plannedFunds, setPlannedFunds] = useState([]);

  // AI-generated portfolio plan (from chat wizard)
  const [aiPlan, setAiPlan] = useState(null);
  const handlePlanGenerated = useCallback((plan) => setAiPlan(plan), []);
  const aiContext = buildPortfolioBuilderPageContext({
    wizardContext,
    plannedFunds,
    aiPlan,
    activeSubCategory: activeExplorerSubCategory,
    subCategoryFunds,
  });

  // Fetch and rank funds when "Explore Funds" is clicked
  const handleExploreFunds = async (subCat) => {
    if (expandedSubCategory === subCat.id) {
      setExpandedSubCategory(null);
      setActiveExplorerSubCategory(null);
      setSubCategoryFunds([]);
      return;
    }
    
    setExpandedSubCategory(subCat.id);
    setActiveExplorerSubCategory(subCat);
    setFundsLoading(true);
    setSubCategoryFunds([]);
    
    try {
      // 1. Get all funds for this sub-category
      const allFundsRes = await getCategoryFunds(subCat.name);
      
      // 2. Filter for Direct Growth only (exclude bonus, dividend, IDCW)
      const directGrowthFunds = allFundsRes.filter(f => {
        const name = f.schemeName.toLowerCase();
        return name.includes('direct') && 
               name.includes('growth') &&
               !name.includes('bonus') &&
               !name.includes('dividend') &&
               !name.includes('idcw');
      });
      
      // 3. Compare ALL direct growth funds to find the true top 5
      const codes = directGrowthFunds.map(f => f.schemeCode);
      
      if (codes.length === 0) {
        setFundsLoading(false);
        return;
      }
      
      // 4. Batch compare to get metrics
      const details = await batchCompare(codes);
      
      // 5. Sort STRICTLY by 5Y returns to match the Categories page.
      // Funds without a 5Y return fall to the bottom.
      const ranked = details
        .filter(f => f.metrics && (f.metrics['5Y'] !== undefined || f.metrics['3Y'] !== undefined))
        .sort((a, b) => {
          const a5 = a.metrics['5Y'] ?? -99999;
          const b5 = b.metrics['5Y'] ?? -99999;
          if (b5 !== a5) return b5 - a5;
          
          const a3 = a.metrics['3Y'] ?? -99999;
          const b3 = b.metrics['3Y'] ?? -99999;
          return b3 - a3;
        })
        .slice(0, 5); // Show top 5
        
      setSubCategoryFunds(ranked);
    } catch (err) {
      console.error("Error fetching funds:", err);
    } finally {
      setFundsLoading(false);
    }
  };

  const togglePlanFund = (fund) => {
    setPlannedFunds(prev => {
      const exists = prev.find(p => p.meta.scheme_code === fund.meta.scheme_code);
      if (exists) {
        return prev.filter(p => p.meta.scheme_code !== fund.meta.scheme_code);
      }
      return [...prev, fund];
    });
  };

  const getExperienceBadge = (level) => {
    switch(level) {
      case 'beginner': 
        return <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400"><CheckCircle className="w-3 h-3 mr-1"/> Good for Beginners</span>;
      case 'intermediate':
        return <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400"><TrendingUp className="w-3 h-3 mr-1"/> Moderate Experience</span>;
      case 'advanced':
        return <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400"><AlertTriangle className="w-3 h-3 mr-1"/> Advanced Investors</span>;
      default:
        return null;
    }
  };

  const handleComparePlanned = () => {
    if (plannedFunds.length > 0) {
      const codes = plannedFunds.map(f => f.meta.scheme_code).join(',');
      navigate(`/compare?codes=${codes}`);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-950 pb-32">
      <div className="max-w-4xl mx-auto px-4 py-8">
        
        <div className="mb-8 text-center">
          <div className="inline-flex items-center justify-center p-3 bg-blue-100 dark:bg-blue-900/30 rounded-2xl mb-4">
            <Compass className="w-8 h-8 text-blue-600 dark:text-blue-400" />
          </div>
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white mb-3">Build Your Portfolio</h1>
          <p className="text-gray-600 dark:text-gray-400 max-w-2xl mx-auto">
            Explore mutual fund categories through an AI-guided educational mock flow, understand their risk profiles, and build an illustrative portfolio plan.
          </p>
        </div>

        {/* AI-Generated Portfolio Plan (appears in page when AI builds one) */}
        {aiPlan && (
          <div className="mb-8">
            <PortfolioPlanCard plan={aiPlan} />
          </div>
        )}

        {/* Category Accordions */}
        <div className="space-y-4">
          {CATEGORIES.map(category => (
            <div key={category.id} className="bg-white dark:bg-gray-900 rounded-xl shadow-sm border border-gray-200 dark:border-gray-800 overflow-hidden">
              <button 
                onClick={() => {
                  setExpandedCategory(expandedCategory === category.id ? null : category.id);
                  setExpandedSubCategory(null);
                }}
                className="w-full px-6 py-5 flex items-center justify-between hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors text-left"
                style={{ borderLeft: `4px solid ${category.color.text}` }}
              >
                <div className="flex items-center space-x-4">
                  <span className="text-3xl">{category.emoji}</span>
                  <div>
                    <h2 className="text-xl font-bold text-gray-900 dark:text-white">{category.name}</h2>
                    <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">{category.description}</p>
                  </div>
                </div>
                <ChevronDown className={`w-6 h-6 text-gray-400 transition-transform ${expandedCategory === category.id ? 'rotate-180' : ''}`} />
              </button>

              <AnimatePresence>
                {expandedCategory === category.id && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="border-t border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-900/50"
                  >
                    <div className="p-4 space-y-4">
                      {category.subCategories.map(subCat => (
                        <div key={subCat.id} className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 overflow-hidden shadow-sm">
                          <div className="p-5">
                            <div className="flex justify-between items-start mb-2">
                              <div>
                                <h3 className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2">
                                  {subCat.name}
                                  {getExperienceBadge(subCat.experienceLevel)}
                                </h3>
                                <p className="text-gray-600 dark:text-gray-400 text-sm mt-1">{subCat.description}</p>
                              </div>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-4 mb-4">
                              <div className="bg-gray-50 dark:bg-gray-900/50 p-2.5 rounded-lg border border-gray-100 dark:border-gray-800">
                                <span className="flex items-center text-xs text-gray-500 dark:text-gray-400 mb-1"><ShieldAlert className="w-3 h-3 mr-1"/> Risk</span>
                                <span className="text-sm font-semibold text-gray-900 dark:text-white">{subCat.risk}</span>
                              </div>
                              <div className="bg-gray-50 dark:bg-gray-900/50 p-2.5 rounded-lg border border-gray-100 dark:border-gray-800">
                                <span className="flex items-center text-xs text-gray-500 dark:text-gray-400 mb-1"><Clock className="w-3 h-3 mr-1"/> Horizon</span>
                                <span className="text-sm font-semibold text-gray-900 dark:text-white">{subCat.horizon}</span>
                              </div>
                              <div className="bg-gray-50 dark:bg-gray-900/50 p-2.5 rounded-lg border border-gray-100 dark:border-gray-800 col-span-2">
                                <span className="flex items-center text-xs text-gray-500 dark:text-gray-400 mb-1"><Landmark className="w-3 h-3 mr-1"/> Taxation</span>
                                <span className="text-sm font-semibold text-gray-900 dark:text-white">{subCat.taxation}</span>
                              </div>
                            </div>

                            <div className="bg-blue-50 dark:bg-blue-900/10 p-3 rounded-lg text-sm text-blue-800 dark:text-blue-300 mb-4 border border-blue-100 dark:border-blue-900/30">
                              <span className="font-semibold">Best for:</span> {subCat.suitability}
                            </div>

                            <button 
                              onClick={() => handleExploreFunds(subCat)}
                              className="w-full py-2.5 bg-gray-900 hover:bg-gray-800 dark:bg-blue-600 dark:hover:bg-blue-700 text-white rounded-lg font-medium transition-colors flex justify-center items-center"
                            >
                              {expandedSubCategory === subCat.id ? 'Close Funds' : 'Explore Top Funds'}
                              {!expandedSubCategory || expandedSubCategory !== subCat.id ? <ArrowRight className="w-4 h-4 ml-2" /> : <ChevronDown className="w-4 h-4 ml-2" />}
                            </button>
                          </div>

                          {/* Funds Picker Panel */}
                          <AnimatePresence>
                            {expandedSubCategory === subCat.id && (
                              <motion.div
                                initial={{ height: 0, opacity: 0 }}
                                animate={{ height: 'auto', opacity: 1 }}
                                exit={{ height: 0, opacity: 0 }}
                                className="border-t border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/30"
                              >
                                <div className="p-5">
                                  <h4 className="text-sm font-bold text-gray-900 dark:text-white uppercase tracking-wider mb-4">Top Performing Direct Growth Funds</h4>
                                  
                                  {fundsLoading ? (
                                    <div className="flex flex-col items-center justify-center py-8 gap-3">
                                      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
                                      <p className="text-sm text-gray-500 dark:text-gray-400 animate-pulse">Fetching & ranking top funds...</p>
                                    </div>
                                  ) : subCategoryFunds.length > 0 ? (
                                    <div className="space-y-3">
                                      {subCategoryFunds.map(fund => {
                                        const isSelected = plannedFunds.some(p => p.meta.scheme_code === fund.meta.scheme_code);
                                        return (
                                          <div key={fund.meta.scheme_code} className={`flex items-center justify-between p-3 rounded-xl border ${isSelected ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20' : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800'} transition-all`}>
                                            <div className="flex-1 cursor-pointer" onClick={() => navigate(`/fund/${fund.meta.scheme_code}`)}>
                                              <h5 className="font-semibold text-gray-900 dark:text-white text-sm line-clamp-1 hover:text-blue-600 transition-colors">
                                                {fund.meta.scheme_name}
                                              </h5>
                                              <div className="flex gap-4 mt-1">
                                                <div className="text-xs">
                                                  <span className="text-gray-500 dark:text-gray-400 font-semibold">5Y: </span>
                                                  <span className={fund.metrics['5Y'] >= 0 ? 'text-green-600 dark:text-green-400 font-bold' : 'text-red-600 dark:text-red-400 font-bold'}>
                                                    {fund.metrics['5Y'] ? `${fund.metrics['5Y']}%` : 'N/A'}
                                                  </span>
                                                </div>
                                                <div className="text-xs">
                                                  <span className="text-gray-500 dark:text-gray-400">3Y: </span>
                                                  <span className={fund.metrics['3Y'] >= 0 ? 'text-green-600 dark:text-green-400 font-medium' : 'text-red-600 dark:text-red-400 font-medium'}>
                                                    {fund.metrics['3Y'] ? `${fund.metrics['3Y']}%` : 'N/A'}
                                                  </span>
                                                </div>
                                                <div className="text-xs">
                                                  <span className="text-gray-500 dark:text-gray-400">1Y: </span>
                                                  <span className={fund.metrics['1Y'] >= 0 ? 'text-green-600 dark:text-green-400 font-medium' : 'text-red-600 dark:text-red-400 font-medium'}>
                                                    {fund.metrics['1Y'] ? `${fund.metrics['1Y']}%` : 'N/A'}
                                                  </span>
                                                </div>
                                              </div>
                                            </div>
                                            <button 
                                              onClick={() => togglePlanFund(fund)}
                                              className={`ml-4 shrink-0 px-3 py-1.5 rounded-lg text-sm font-medium flex items-center transition-colors ${
                                                isSelected 
                                                  ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-300 hover:bg-red-100 hover:text-red-700 dark:hover:bg-red-900/30 dark:hover:text-red-400'
                                                  : 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
                                              }`}
                                            >
                                              {isSelected ? <><CheckCircle className="w-4 h-4 mr-1"/> Added</> : <><Plus className="w-4 h-4 mr-1"/> Add</>}
                                            </button>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  ) : (
                                    <div className="text-center py-6 text-gray-500 dark:text-gray-400 text-sm">
                                      No direct growth funds found with sufficient data.
                                    </div>
                                  )}
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          ))}
        </div>
      </div>

      {/* Sticky Bottom Bar */}
      <AnimatePresence>
        {plannedFunds.length > 0 && (
          <motion.div 
            initial={{ y: 100, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 100, opacity: 0 }}
            className="fixed bottom-0 left-0 right-0 bg-white dark:bg-gray-900 border-t border-gray-200 dark:border-gray-800 shadow-[0_-4px_20px_-5px_rgba(0,0,0,0.1)] z-50 p-4"
          >
            <div className="max-w-4xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="flex-1 w-full">
                <div className="flex items-center justify-between sm:justify-start gap-4 mb-2">
                  <h3 className="font-bold text-gray-900 dark:text-white">Your Plan ({plannedFunds.length})</h3>
                  <div className="flex -space-x-2">
                    {plannedFunds.slice(0, 5).map((f, i) => (
                      <div key={i} className="w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-900 flex items-center justify-center border-2 border-white dark:border-gray-900 text-blue-700 dark:text-blue-300 font-bold text-xs" title={f.meta.scheme_name}>
                        {f.meta.scheme_name.charAt(0)}
                      </div>
                    ))}
                    {plannedFunds.length > 5 && (
                      <div className="w-8 h-8 rounded-full bg-gray-100 dark:bg-gray-800 flex items-center justify-center border-2 border-white dark:border-gray-900 text-gray-600 dark:text-gray-400 font-medium text-xs">
                        +{plannedFunds.length - 5}
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 hidden sm:flex">
                  {plannedFunds.slice(0, 3).map(f => (
                    <span key={f.meta.scheme_code} className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-300">
                      {f.meta.scheme_name.split(' ').slice(0, 3).join(' ')}...
                      <button onClick={() => togglePlanFund(f)} className="ml-1.5 text-gray-400 hover:text-red-500"><X className="w-3 h-3" /></button>
                    </span>
                  ))}
                </div>
              </div>
              <div className="flex gap-3 w-full sm:w-auto">
                <button 
                  onClick={() => setPlannedFunds([])}
                  className="flex-1 sm:flex-none px-4 py-2.5 rounded-lg border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 font-medium hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
                >
                  Clear
                </button>
                <button 
                  onClick={handleComparePlanned}
                  className="flex-1 sm:flex-none px-6 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-medium transition-colors shadow-sm flex items-center justify-center"
                >
                  Compare Selected
                </button>
              </div>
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
