import { useState, useEffect, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { getHoldings, saveHolding, deleteHolding, exportPortfolioJSON, importPortfolioJSON } from '../services/portfolioService';
import { searchSchemes, batchCompare } from '../services/mfService';
import { calculateHoldingXIRR } from '../utils/xirrUtils';
import PortfolioAllocation from '../components/portfolio/PortfolioAllocation';
import AIChat from '../components/ai/LazyAIChat';
import useAIActions from '../hooks/useAIActions';
import { buildPortfolioContext, SUGGESTIONS } from '../services/pageAI';
import { Search, Plus, Download, Upload, Trash2, Edit2, TrendingUp, X, HelpCircle } from 'lucide-react';
import usePageTitle from '../hooks/usePageTitle';

export default function Portfolio() {
  usePageTitle('My Portfolio');
  const { user } = useAuth();
  
  const [holdings, setHoldings] = useState([]);
  const [liveNavs, setLiveNavs] = useState({});
  const [loading, setLoading] = useState(true);
  const fileInputRef = useRef(null);
  const handleAIAction = useAIActions();

  // Add Holding Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [selectedFund, setSelectedFund] = useState(null);
  const [editId, setEditId] = useState(null);
  
  // Form State
  const [units, setUnits] = useState('');
  const [investedAmount, setInvestedAmount] = useState('');
  const [purchaseDate, setPurchaseDate] = useState('');

  const userId = user?.sub || user?.email || 'local_user';

  // Load holdings from IndexedDB
  const fetchLocalData = async () => {
    try {
      setLoading(true);
      const data = await getHoldings(userId);
      setHoldings(data);
      
      // Fetch live NAV for these funds
      if (data.length > 0) {
        const codes = [...new Set(data.map(h => h.schemeCode))];
        const navDataTasks = [];
        // batchCompare chunks by 25
        for (let i = 0; i < codes.length; i += 25) {
          navDataTasks.push(batchCompare(codes.slice(i, i + 25)));
        }
        
        const responses = await Promise.all(navDataTasks);
        const navMap = {};
        responses.flat().forEach(item => {
          if (item?.meta?.scheme_code && item?.metrics?.latestNAV) {
             navMap[item.meta.scheme_code] = item.metrics.latestNAV;
          }
        });
        setLiveNavs(navMap);
      }
    } catch (err) {
      console.error('Failed to load portfolio', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (userId) fetchLocalData();
  }, [userId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Search funds effect
  useEffect(() => {
    const timer = setTimeout(async () => {
      if (searchQuery.length >= 2 && !selectedFund) {
        setSearching(true);
        try {
          const res = await searchSchemes(searchQuery);
          setSearchResults(res.slice(0, 8)); // top 8
        } catch {
          setSearchResults([]);
        } finally {
          setSearching(false);
        }
      } else {
        setSearchResults([]);
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [searchQuery, selectedFund]);

  // Derived Metrics
  const summary = useMemo(() => {
    let totalInvested = 0;
    let totalCurrent = 0;
    
    holdings.forEach(h => {
      const inv = parseFloat(h.investedAmount) || 0;
      const u = parseFloat(h.units) || 0;
      const liveNav = liveNavs[h.schemeCode] || (inv / u) || 0; // fallback to purchase price if live fails
      
      totalInvested += inv;
      totalCurrent += (u * liveNav);
    });

    const pnl = totalCurrent - totalInvested;
    const pnlPercent = totalInvested > 0 ? (pnl / totalInvested) * 100 : 0;

    return { totalInvested, totalCurrent, pnl, pnlPercent };
  }, [holdings, liveNavs]);
  const aiContext = buildPortfolioContext(holdings, liveNavs, summary);

  // Actions
  const handleSaveHolding = async (e) => {
    e.preventDefault();
    if (!selectedFund || !units || !investedAmount) return;

    try {
      await saveHolding({
        id: editId || undefined,
        userId,
        schemeCode: selectedFund.schemeCode,
        schemeName: selectedFund.schemeName,
        units: parseFloat(units),
        investedAmount: parseFloat(investedAmount),
        purchaseDate: purchaseDate || new Date().toISOString().split('T')[0],
      });
      setIsModalOpen(false);
      resetForm();
      fetchLocalData();
    } catch {
      alert('Failed to save holding');
    }
  };

  const handleEdit = (holding) => {
    setEditId(holding.id);
    setSelectedFund({ schemeCode: holding.schemeCode, schemeName: holding.schemeName });
    setSearchQuery(''); 
    setUnits(holding.units.toString());
    setInvestedAmount(holding.investedAmount.toString());
    setPurchaseDate(holding.purchaseDate || '');
    setIsModalOpen(true);
  };

  const handleDelete = async (id) => {
    if (!confirm('Delete this holding?')) return;
    try {
      await deleteHolding(id);
      fetchLocalData();
    } catch {
      alert('Failed to delete holding');
    }
  };

  const resetForm = () => {
    setSelectedFund(null);
    setSearchQuery('');
    setUnits('');
    setInvestedAmount('');
    setPurchaseDate('');
    setEditId(null);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    resetForm();
  };

  const handleImport = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await importPortfolioJSON(userId, file);
      alert('Portfolio successfully imported!');
      fetchLocalData();
    } catch {
      alert('Invalid JSON file or format.');
    }
    e.target.value = '';
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      {/* Header & Actions */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-bold text-text-highlight mb-2">My Portfolio</h1>
          <p className="text-sm text-text-secondary flex items-center gap-2">
            <ShieldIcon className="w-4 h-4 text-accent-green" />
            Local-first storage. Your data never leaves your device.
          </p>
        </div>
        
        <div className="flex items-center gap-3">
          <button
            onClick={() => exportPortfolioJSON(userId)}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-bg-surface border border-border text-sm font-medium hover:bg-bg-card transition-colors"
            title="Download JSON Backup"
          >
            <Download className="w-4 h-4 text-accent-indigo" />
            <span className="hidden sm:inline">Export</span>
          </button>
          
          <input 
            type="file" 
            accept=".json" 
            ref={fileInputRef} 
            onChange={handleImport} 
            className="hidden" 
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-bg-surface border border-border text-sm font-medium hover:bg-bg-card transition-colors"
            title="Restore from JSON Backup"
          >
            <Upload className="w-4 h-4 text-accent-amber" />
            <span className="hidden sm:inline">Import</span>
          </button>

          <button
            onClick={() => setIsModalOpen(true)}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-accent-amber text-bg-primary text-sm font-bold hover:bg-accent-amber-dim transition-colors shadow-lg shadow-accent-amber/20"
          >
            <Plus className="w-4 h-4" />
            Add Holding
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        <div className="bg-bg-surface border border-border rounded-xl p-6">
          <p className="text-xs text-text-muted font-semibold mb-1.5 uppercase tracking-wider">Total Invested</p>
          <p className="text-2xl font-bold text-text-highlight">₹{summary.totalInvested.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</p>
        </div>
        
        <div className="bg-bg-surface border border-border rounded-xl p-6 relative overflow-hidden">
          <div className="absolute inset-0 opacity-5 bg-gradient-to-br from-transparent to-accent-amber pointer-events-none" />
          <p className="text-xs text-text-muted font-semibold mb-1.5 uppercase tracking-wider relative z-10">Current Value</p>
          <p className="text-2xl font-bold text-text-highlight relative z-10">₹{summary.totalCurrent.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</p>
        </div>

        <div className="bg-bg-surface border border-border rounded-xl p-6">
          <p className="text-xs text-text-muted font-semibold mb-1.5 uppercase tracking-wider">Total Returns</p>
          <div className="flex items-end gap-3">
             <p className={`text-2xl font-bold ${summary.pnl >= 0 ? 'text-metric-good' : 'text-metric-bad'}`}>
               {summary.pnl >= 0 ? '+' : ''}₹{summary.pnl.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
             </p>
             <p className={`text-sm font-medium pb-1 ${summary.pnlPercent >= 0 ? 'text-metric-good/80' : 'text-metric-bad/80'}`}>
               ({summary.pnlPercent >= 0 ? '+' : ''}{summary.pnlPercent.toFixed(2)}%)
             </p>
          </div>
        </div>
      </div>

      {/* Portfolio Allocation Chart */}
      {holdings.length > 0 && !loading && (
        <div className="mb-8">
          <PortfolioAllocation holdings={holdings} liveNavs={liveNavs} />
        </div>
      )}

      {/* Holdings Table */}
      <div className="bg-bg-surface border border-border rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-text-muted">Loading portfolio...</div>
        ) : holdings.length === 0 ? (
          <div className="p-16 text-center">
             <div className="w-16 h-16 rounded-full bg-bg-card border border-border flex items-center justify-center mx-auto mb-4">
               <TrendingUp className="w-8 h-8 text-text-muted opacity-50" />
             </div>
             <p className="text-text-primary font-medium mb-2">Your portfolio is empty</p>
             <p className="text-sm text-text-muted mb-6">Add your mutual fund holdings to track live performance.</p>
             <button
               onClick={() => setIsModalOpen(true)}
               className="text-accent-amber text-sm font-medium hover:underline"
             >
               + Add First Holding
             </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-border/50 text-xs font-semibold text-text-muted uppercase tracking-wider bg-bg-card/50">
                  <th className="py-4 px-6 font-medium">Fund Name</th>
                  <th className="py-4 px-6 font-medium text-right">Units</th>
                  <th className="py-4 px-6 font-medium text-right">Avg NAV</th>
                  <th className="py-4 px-6 font-medium text-right">Live NAV</th>
                  <th className="py-4 px-6 font-medium text-right">Invested</th>
                  <th className="py-4 px-6 font-medium text-right">Current</th>
                  <th className="py-4 px-6 font-medium text-right">P&L</th>
                  <th className="py-4 px-6 font-medium text-right" title="Extended Internal Rate of Return — true annualized return accounting for holding period">XIRR</th>
                  <th className="py-4 px-6 w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/30">
                {holdings.map((h) => {
                  const u = parseFloat(h.units);
                  const inv = parseFloat(h.investedAmount);
                  const avgNav = inv / u;
                  const liveNav = liveNavs[h.schemeCode];
                  const currentVal = liveNav ? u * liveNav : inv;
                  const pnl = currentVal - inv;
                  const pct = (pnl / inv) * 100;
                  const xirr = liveNav ? calculateHoldingXIRR(inv, h.purchaseDate, currentVal) : null;
                  
                  return (
                    <tr key={h.id} className="hover:bg-bg-card-hover transition-colors group">
                      <td className="py-4 px-6 max-w-[250px]">
                        <Link 
                          to={`/fund/${h.schemeCode}`}
                          className="text-sm font-medium text-text-primary truncate hover:text-accent-amber hover:underline transition-colors block"
                        >
                          {h.schemeName}
                        </Link>
                        <div className="text-xs text-text-muted mt-1">{h.purchaseDate}</div>
                      </td>
                      <td className="py-4 px-6 text-right text-sm text-text-secondary font-mono">{u.toFixed(2)}</td>
                      <td className="py-4 px-6 text-right text-sm text-text-secondary font-mono">₹{avgNav.toFixed(2)}</td>
                      <td className="py-4 px-6 text-right text-sm font-mono text-text-primary">
                        {liveNav ? `₹${liveNav.toFixed(2)}` : <span className="text-text-muted text-xs">Fetching..</span>}
                      </td>
                      <td className="py-4 px-6 text-right text-sm font-medium text-text-primary font-mono">
                        ₹{inv.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                      </td>
                      <td className="py-4 px-6 text-right text-sm font-bold text-text-highlight font-mono">
                        ₹{currentVal.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                      </td>
                      <td className={`py-4 px-6 text-right text-sm font-medium font-mono whitespace-nowrap ${pnl >= 0 ? 'text-metric-good' : 'text-metric-bad'}`}>
                        {pnl >= 0 ? '+' : ''}₹{pnl.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                        <span className="text-xs opacity-80 block">{pnl >= 0 ? '+' : ''}{pct.toFixed(2)}%</span>
                      </td>
                      <td className={`py-4 px-6 text-right text-sm font-bold font-mono whitespace-nowrap ${xirr !== null ? (xirr >= 0 ? 'text-metric-good' : 'text-metric-bad') : 'text-text-muted'}`} title="Annualized return (XIRR)">
                        {xirr !== null ? (
                          <>
                            {xirr >= 0 ? '+' : ''}{xirr.toFixed(1)}%
                            <span className="text-[10px] opacity-60 block font-normal">p.a.</span>
                          </>
                        ) : (
                          <span className="text-xs">—</span>
                        )}
                      </td>
                      <td className="py-4 px-6 text-right">
                        <div className="flex items-center justify-end gap-1 opacity-100 sm:opacity-60 sm:group-hover:opacity-100 sm:focus-within:opacity-100 transition-opacity">
                          <button 
                            onClick={() => handleEdit(h)}
                            className="p-1.5 text-text-muted hover:text-accent-amber hover:bg-accent-amber/10 rounded transition-colors"
                            title="Edit holding"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button 
                            onClick={() => handleDelete(h.id)}
                            className="p-1.5 text-text-muted hover:text-metric-bad hover:bg-metric-bad/10 rounded transition-colors"
                            title="Delete holding"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Holding Modal */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-bg-primary/80 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-bg-surface border border-border text-left rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl"
            >
              <div className="flex items-center justify-between px-6 py-4 border-b border-border">
                <h3 className="text-lg font-bold text-text-highlight">{editId ? 'Edit Holding' : 'Add Fund Holding'}</h3>
                <button onClick={closeModal} className="text-text-muted hover:text-text-primary p-1">
                  <X className="w-5 h-5" />
                </button>
              </div>
              
              <form onSubmit={handleSaveHolding} className="p-6">
                
                {/* Search Fund */}
                <div className="mb-5 relative">
                  <label className="block text-xs font-semibold text-text-muted uppercase tracking-wider mb-2">Select Mutual Fund</label>
                  {!selectedFund ? (
                    <>
                      <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
                        <input
                          type="text"
                          autoFocus
                          placeholder="Search AMC or scheme name..."
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          className="w-full bg-bg-card border border-border rounded-xl py-3 pl-9 pr-4 text-sm text-text-primary focus:outline-none focus:border-accent-amber/50 transition-colors"
                        />
                      </div>
                      
                      {/* Search dropdown */}
                      {searchQuery.length >= 2 && (
                        <div className="absolute left-0 right-0 top-full mt-1 bg-bg-card border border-border rounded-xl shadow-lg overflow-hidden z-10 max-h-48 overflow-y-auto">
                          {searching ? (
                            <div className="p-3 text-sm text-text-muted text-center">Searching...</div>
                          ) : searchResults.length === 0 ? (
                            <div className="p-3 text-sm text-text-muted text-center">No funds found.</div>
                          ) : (
                            searchResults.map(fund => (
                              <button
                                key={fund.schemeCode}
                                type="button"
                                onClick={() => { setSelectedFund(fund); setSearchQuery(''); }}
                                className="w-full text-left px-4 py-2 text-sm hover:bg-bg-surface border-b border-border/30 last:border-0"
                              >
                                <div className="text-text-primary truncate">{fund.schemeName}</div>
                                <div className="text-xs text-text-muted mt-0.5 opacity-60">{fund.schemeCode}</div>
                              </button>
                            ))
                          )}
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="flex items-center justify-between p-3 rounded-xl bg-accent-amber/10 border border-accent-amber/20">
                      <div className="truncate pr-4 text-sm text-text-highlight font-medium">
                        {selectedFund.schemeName}
                      </div>
                      {!editId && (
                        <button 
                          type="button" 
                          onClick={() => setSelectedFund(null)} 
                          className="text-accent-amber text-xs hover:underline flex-shrink-0"
                        >
                          Change
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-4 mb-5">
                  <div>
                    <label className="block text-xs font-semibold text-text-muted uppercase tracking-wider mb-2">Total Units</label>
                    <input
                      type="number"
                      step="0.0001"
                      required
                      min="0.0001"
                      placeholder="e.g. 150.45"
                      value={units}
                      onChange={e => setUnits(e.target.value)}
                      className="w-full bg-bg-card border border-border rounded-xl px-4 py-3 text-sm text-text-primary focus:outline-none focus:border-accent-amber/50"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-text-muted uppercase tracking-wider mb-2">Total Invested (₹)</label>
                    <input
                      type="number"
                      step="1"
                      required
                      min="1"
                      placeholder="e.g. 50000"
                      value={investedAmount}
                      onChange={e => setInvestedAmount(e.target.value)}
                      className="w-full bg-bg-card border border-border rounded-xl px-4 py-3 text-sm text-text-primary focus:outline-none focus:border-accent-amber/50"
                    />
                  </div>
                </div>

                <div className="mb-8">
                  <label className="block text-xs font-semibold text-text-muted uppercase tracking-wider mb-2">Purchase Date (Optional)</label>
                  <input
                    type="date"
                    value={purchaseDate}
                    onChange={e => setPurchaseDate(e.target.value)}
                    className="w-full bg-bg-card border border-border rounded-xl px-4 py-3 text-sm text-text-primary focus:outline-none focus:border-accent-amber/50 custom-calendar-icon"
                  />
                  <p className="text-xs text-text-muted mt-2 flex items-start gap-1.5 opacity-80">
                    <HelpCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                    If SIP, use average NAV date or leave empty. Used for reference only.
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={!selectedFund || !units || !investedAmount}
                  className="w-full py-3 rounded-xl bg-accent-amber text-bg-primary font-bold text-sm hover:bg-accent-amber-dim transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Save to Portfolio
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* AI Chat */}
      {holdings.length > 0 && (
        <AIChat
          context={aiContext}
          suggestions={SUGGESTIONS.portfolio}
          pageName="Portfolio"
          pageId="portfolio"
          onAction={handleAIAction}
        />
      )}
    </div>
  );
}

// Just a quick inline SVG component for the shield
function ShieldIcon(props) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
    </svg>
  );
}
