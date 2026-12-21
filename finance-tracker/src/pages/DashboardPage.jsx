import { useState, useEffect, useRef, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  PieChart, Pie, Cell, Tooltip, ResponsiveContainer,
  BarChart, Bar, XAxis, YAxis, CartesianGrid, LineChart, Line, Legend
} from 'recharts'
import { getCat, fmt, fmtDate, ALL_CATEGORY_NAMES, CHART_COLORS, CATEGORIES } from '../constants.js'
import { recategorize, getInsights } from '../api.js'

// ─── CategoryPicker Popover ───────────────────────────────────────────────────
function CategoryPicker({ txn, onSave, onClose }) {
  const [search, setSearch] = useState('')
  const [saving, setSaving] = useState(null)
  const ref = useRef(null)

  // Close on outside click
  useEffect(() => {
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) onClose()
    }
    // use capture so it runs before bubbling
    document.addEventListener('mousedown', handler, true)
    return () => document.removeEventListener('mousedown', handler, true)
  }, [onClose])

  // Close on Escape
  useEffect(() => {
    const handler = (e) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [onClose])

  const filtered = ALL_CATEGORY_NAMES.filter(c =>
    !search || c.toLowerCase().includes(search.toLowerCase())
  )

  const handleSelect = async (cat) => {
    if (cat === txn.category || saving) return
    setSaving(cat)
    await onSave(cat)
    setSaving(null)
  }

  return (
    <motion.div
      ref={ref}
      className="cat-picker"
      initial={{ opacity: 0, scale: 0.92, y: -6 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.92, y: -6 }}
      transition={{ duration: 0.18, ease: 'easeOut' }}
    >
      <div className="cat-picker-header">
        <span className="cat-picker-title">Change Category</span>
        <button className="cat-picker-close" onClick={onClose}>✕</button>
      </div>
      <input
        className="cat-picker-search"
        placeholder="Search categories…"
        value={search}
        onChange={e => setSearch(e.target.value)}
        autoFocus
      />
      <div className="cat-picker-grid">
        {filtered.map(cat => {
          const c = getCat(cat)
          const isActive = cat === txn.category
          const isSaving = saving === cat
          return (
            <button
              key={cat}
              className={`cat-option ${isActive ? 'active' : ''} ${isSaving ? 'saving' : ''}`}
              style={isActive ? { background: c.bg, borderColor: c.color } : {}}
              onClick={() => handleSelect(cat)}
              title={cat}
            >
              <span className="cat-option-icon">{isSaving ? '⏳' : c.icon}</span>
              <span className="cat-option-name">{cat}</span>
              {isActive && <span className="cat-option-check">✓</span>}
            </button>
          )
        })}
        {filtered.length === 0 && (
          <div className="cat-picker-empty">No categories found</div>
        )}
      </div>
    </motion.div>
  )
}

const CustomTooltip = ({ active, payload }) => {
  if (!active || !payload?.length) return null
  return (
    <div style={{ background: 'var(--card2)', border: '1px solid var(--border2)', borderRadius: 8, padding: '0.6rem 1rem', fontSize: '0.8rem' }}>
      <div style={{ fontWeight: 700, color: 'var(--text)' }}>{payload[0].name}</div>
      <div style={{ color: 'var(--text2)' }}>{fmt(payload[0].value)}</div>
    </div>
  )
}

export default function DashboardPage({ statement, statementId, onBack }) {
  const [transactions, setTransactions] = useState(statement?.transactions || [])
  const [search, setSearch] = useState('')
  const [catFilter, setCatFilter] = useState('All')
  const [typeFilter, setTypeFilter] = useState('All')
  const [tab, setTab] = useState('overview')
  const [insights, setInsights] = useState(null)
  const [loadingInsights, setLoadingInsights] = useState(false)
  const [editingTxn, setEditingTxn] = useState(null)
  const [toast, setToast] = useState(null)

  const showToast = useCallback((msg, type = 'success') => {
    setToast({ msg, type })
    setTimeout(() => setToast(null), 2500)
  }, [])
  const summary = statement?.summary || statement

  // Build category breakdown from transactions
  const catBreakdown = {}
  transactions.filter(t => t.type === 'debit').forEach(t => {
    const cat = t.category || 'Other'
    catBreakdown[cat] = (catBreakdown[cat] || 0) + t.amount
  })
  const totalSpent = Object.values(catBreakdown).reduce((a, b) => a + b, 0)
  const totalIncome = transactions.filter(t => t.type === 'credit').reduce((s, t) => s + t.amount, 0)

  const pieData = Object.entries(catBreakdown)
    .sort((a, b) => b[1] - a[1])
    .map(([name, value]) => ({ name, value }))

  // Daily spending for bar chart
  const dailyMap = {}
  transactions.filter(t => t.type === 'debit').forEach(t => {
    const d = t.date?.slice(5) || '' // MM-DD
    dailyMap[d] = (dailyMap[d] || 0) + t.amount
  })
  const dailyData = Object.entries(dailyMap).sort().map(([date, amount]) => ({ date, amount: Math.round(amount) }))

  const filtered = transactions.filter(t => {
    const matchSearch = !search || t.description?.toLowerCase().includes(search.toLowerCase())
    const matchCat = catFilter === 'All' || t.category === catFilter
    const matchType = typeFilter === 'All' || t.type === typeFilter
    return matchSearch && matchCat && matchType
  })

  const handleRecategorize = useCallback(async (txn, newCat) => {
    try {
      await recategorize(statementId, txn.id, newCat)
      setTransactions(prev => prev.map(t => t.id === txn.id ? { ...t, category: newCat } : t))
      showToast(`Moved to ${newCat} ${getCat(newCat).icon}`)
    } catch (e) {
      console.error(e)
      showToast('Failed to save category', 'error')
    }
    setEditingTxn(null)
  }, [statementId, showToast])

  const loadInsights = async () => {
    setLoadingInsights(true)
    try {
      const res = await getInsights({
        transactions: transactions.map(t => ({ category: t.category, amount: t.amount, type: t.type })),
        month: summary?.month,
        totalSpent,
        totalIncome,
      })
      setInsights(res)
    } catch (e) {
      console.error(e)
    }
    setLoadingInsights(false)
  }

  return (
    <div>
      {/* Top bar */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1.5rem', flexWrap: 'wrap' }}>
        <button className="btn btn-ghost" onClick={onBack}>← Back</button>
        <div style={{ flex: 1 }}>
          <h1 style={{ fontSize: '1.4rem', fontWeight: 800 }}>{summary?.month} — {summary?.bankName}</h1>
          <p style={{ fontSize: '0.8rem', color: 'var(--text3)' }}>{transactions.length} transactions • {summary?.filename}</p>
        </div>
        <div className="tabs" style={{ marginBottom: 0 }}>
          {['overview', 'transactions', 'insights'].map(t => (
            <button key={t} className={`tab-btn ${tab === t ? 'active' : ''}`} onClick={() => { setTab(t); if (t === 'insights' && !insights) loadInsights() }}>
              {t.charAt(0).toUpperCase() + t.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {/* Stats */}
      <div className="stats-grid">
        <div className="stat-card red">
          <div className="label">Total Spent</div>
          <div className="value">{fmt(totalSpent)}</div>
          <div className="sub">{transactions.filter(t => t.type === 'debit').length} transactions</div>
        </div>
        <div className="stat-card green">
          <div className="label">Total Income</div>
          <div className="value">{fmt(totalIncome)}</div>
          <div className="sub">{transactions.filter(t => t.type === 'credit').length} credits</div>
        </div>
        <div className="stat-card cyan">
          <div className="label">Net Savings</div>
          <div className="value">{fmt(totalIncome - totalSpent)}</div>
          <div className="sub">{totalIncome > 0 ? Math.round(((totalIncome - totalSpent) / totalIncome) * 100) : 0}% savings rate</div>
        </div>
        <div className="stat-card purple">
          <div className="label">Avg Daily Spend</div>
          <div className="value">{fmt(totalSpent / (dailyData.length || 30))}</div>
          <div className="sub">{dailyData.length} active days</div>
        </div>
      </div>

      {/* OVERVIEW TAB */}
      {tab === 'overview' && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
          <div className="charts-grid">
            {/* Donut */}
            <div className="chart-card">
              <h3>Spending by Category</h3>
              <ResponsiveContainer width="100%" height={220}>
                <PieChart>
                  <Pie data={pieData} cx="50%" cy="50%" innerRadius={55} outerRadius={90} paddingAngle={2} dataKey="value">
                    {pieData.map((entry, i) => (
                      <Cell key={i} fill={getCat(entry.name).color} />
                    ))}
                  </Pie>
                  <Tooltip content={<CustomTooltip />} />
                </PieChart>
              </ResponsiveContainer>
            </div>

            {/* Category list */}
            <div className="chart-card">
              <h3>Category Breakdown</h3>
              <div className="cat-list" style={{ maxHeight: 260, overflowY: 'auto' }}>
                {pieData.slice(0, 10).map(({ name, value }) => {
                  const cat = getCat(name)
                  return (
                    <div key={name} className="cat-row">
                      <div className="cat-icon">{cat.icon}</div>
                      <div className="cat-name">{name}</div>
                      <div style={{ flex: 1 }}>
                        <div className="progress-bar">
                          <div className="progress-fill" style={{ width: `${Math.round((value / totalSpent) * 100)}%`, background: cat.color }} />
                        </div>
                      </div>
                      <div className="cat-pct">{Math.round((value / totalSpent) * 100)}%</div>
                      <div className="cat-amount">{fmt(value)}</div>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>

          {/* Daily Spending Bar Chart */}
          <div className="chart-card" style={{ marginBottom: '1.5rem' }}>
            <h3>Daily Spending Trend</h3>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={dailyData} margin={{ left: 0, right: 8, top: 4, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="date" tick={{ fill: 'var(--text3)', fontSize: 11 }} />
                <YAxis tick={{ fill: 'var(--text3)', fontSize: 11 }} tickFormatter={v => `₹${(v/1000).toFixed(0)}k`} />
                <Tooltip content={({ active, payload }) => active && payload?.length ? (
                  <div style={{ background: 'var(--card2)', border: '1px solid var(--border2)', borderRadius: 8, padding: '0.5rem 0.75rem', fontSize: '0.8rem' }}>
                    <div style={{ color: 'var(--text)' }}>{payload[0].payload.date}</div>
                    <div style={{ color: '#f97316', fontWeight: 700 }}>{fmt(payload[0].value)}</div>
                  </div>
                ) : null} />
                <Bar dataKey="amount" fill="#6366f1" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </motion.div>
      )}

      {/* TRANSACTIONS TAB */}
      {tab === 'transactions' && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
          <div className="filter-bar">
            <input className="search-input" placeholder="🔍 Search transactions..." value={search} onChange={e => setSearch(e.target.value)} />
            <select className="filter-select" value={catFilter} onChange={e => setCatFilter(e.target.value)}>
              <option>All</option>
              {ALL_CATEGORY_NAMES.map(c => <option key={c}>{c}</option>)}
            </select>
            <select className="filter-select" value={typeFilter} onChange={e => setTypeFilter(e.target.value)}>
              <option>All</option>
              <option value="debit">Debit</option>
              <option value="credit">Credit</option>
            </select>
            <span style={{ fontSize: '0.8rem', color: 'var(--text3)', marginLeft: 'auto' }}>{filtered.length} results</span>
          </div>

          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Description</th>
                    <th>Category</th>
                    <th style={{ textAlign: 'right' }}>Amount</th>
                    <th>AI Confidence</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.slice(0, 200).map(txn => {
                    const cat = getCat(txn.category)
                    return (
                      <tr key={txn.id}>
                        <td style={{ whiteSpace: 'nowrap', color: 'var(--text3)' }}>{fmtDate(txn.date)}</td>
                        <td style={{ maxWidth: 300 }}>
                          <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--text)' }}>{txn.description}</div>
                          {txn.aiReason && <div style={{ fontSize: '0.7rem', color: 'var(--text3)' }}>{txn.aiReason}</div>}
                        </td>
                        <td style={{ position: 'relative' }}>
                          <span
                            className={`badge cat-badge-editable ${editingTxn === txn.id ? 'editing' : ''}`}
                            style={{ background: cat.bg, color: cat.color }}
                            onClick={() => setEditingTxn(editingTxn === txn.id ? null : txn.id)}
                            title="Click to change category"
                          >
                            {cat.icon} {txn.category || 'Other'}
                            <span className="cat-badge-arrow">▾</span>
                          </span>
                          <AnimatePresence>
                            {editingTxn === txn.id && (
                              <CategoryPicker
                                txn={txn}
                                onSave={(newCat) => handleRecategorize(txn, newCat)}
                                onClose={() => setEditingTxn(null)}
                              />
                            )}
                          </AnimatePresence>
                        </td>
                        <td className={txn.type === 'debit' ? 'amount-debit' : 'amount-credit'} style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                          {txn.type === 'debit' ? '−' : '+'}{fmt(txn.amount)}
                        </td>
                        <td>
                          {txn.confidence != null && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                              <div className="progress-bar" style={{ width: 60 }}>
                                <div className="progress-fill" style={{ width: `${Math.round(txn.confidence * 100)}%`, background: txn.confidence > 0.7 ? 'var(--green)' : txn.confidence > 0.4 ? 'var(--yellow)' : 'var(--red)' }} />
                              </div>
                              <span style={{ fontSize: '0.72rem', color: 'var(--text3)' }}>{Math.round(txn.confidence * 100)}%</span>
                            </div>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
              {filtered.length === 0 && <div className="empty-state"><div className="icon">🔍</div><p>No transactions match your filters</p></div>}
            </div>
          </div>
        </motion.div>
      )}

      {/* INSIGHTS TAB */}
      {tab === 'insights' && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
          {loadingInsights ? (
            <div className="loading-overlay"><div className="spinner" /><span>Generating AI insights with Copilot...</span></div>
          ) : insights ? (
            <div style={{ display: 'grid', gap: '1.5rem' }}>
              <div className="insights-box">
                <h3>✨ AI Financial Insights</h3>
                {insights.insights?.map((item, i) => (
                  <div key={i} className="insight-item">{item}</div>
                ))}
              </div>
              {insights.savingsTip && (
                <div className="card" style={{ borderColor: 'rgba(34,197,94,0.2)', background: 'rgba(34,197,94,0.05)' }}>
                  <div style={{ fontSize: '0.75rem', color: 'var(--green)', fontWeight: 700, marginBottom: '0.5rem', textTransform: 'uppercase', letterSpacing: '0.06em' }}>💡 Savings Tip</div>
                  <div style={{ color: 'var(--text2)', fontSize: '0.9rem' }}>{insights.savingsTip}</div>
                </div>
              )}
              {insights.rating && (
                <div className="stat-card" style={{ textAlign: 'center' }}>
                  <div className="label">Financial Health Rating</div>
                  <div className="value" style={{ color: insights.rating === 'Good' ? 'var(--green)' : insights.rating === 'Average' ? 'var(--yellow)' : 'var(--red)' }}>
                    {insights.rating}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="empty-state">
              <div className="icon">✨</div>
              <p>Click "Insights" tab to generate AI analysis</p>
              <button className="btn btn-primary" style={{ marginTop: '1rem' }} onClick={loadInsights}>Generate Insights</button>
            </div>
          )}
        </motion.div>
      )}

      {/* Toast notification */}
      <AnimatePresence>
        {toast && (
          <motion.div
            className={`toast ${toast.type}`}
            initial={{ x: 120, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 120, opacity: 0 }}
            transition={{ duration: 0.25 }}
          >
            {toast.type === 'success' ? '✅' : '❌'} {toast.msg}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
