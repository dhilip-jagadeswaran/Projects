import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, LineChart, Line, Legend
} from 'recharts'
import { getStatements, getStatement, deleteStatement } from '../api.js'
import { fmt, getCat, CHART_COLORS } from '../constants.js'

export default function HistoryPage({ onOpenStatement }) {
  const [statements, setStatements] = useState([])
  const [loading, setLoading] = useState(true)
  const [view, setView] = useState('months') // months | yearly

  useEffect(() => {
    getStatements()
      .then(r => setStatements(r.statements || []))
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [])

  const handleOpen = async (stmt) => {
    try {
      const res = await getStatement(stmt.id)
      onOpenStatement(res.statement, stmt.id)
    } catch (e) { console.error(e) }
  }

  const handleDelete = async (e, id) => {
    e.stopPropagation()
    if (!confirm('Delete this statement?')) return
    await deleteStatement(id)
    setStatements(prev => prev.filter(s => s.id !== id))
  }

  // Group by year for yearly view
  const byYear = {}
  statements.forEach(s => {
    const year = s.month?.slice(0, 4) || 'Unknown'
    if (!byYear[year]) byYear[year] = { year, spent: 0, income: 0, savings: 0, months: [] }
    byYear[year].spent += s.totalSpent || 0
    byYear[year].income += s.totalIncome || 0
    byYear[year].savings += s.savings || 0
    byYear[year].months.push(s)
  })
  const yearSummaries = Object.values(byYear).sort((a, b) => b.year - a.year)

  // Month-over-month data for chart
  const monthChartData = [...statements]
    .sort((a, b) => a.month?.localeCompare(b.month))
    .map(s => ({
      month: s.month?.slice(0, 7),
      Spent: Math.round(s.totalSpent || 0),
      Income: Math.round(s.totalIncome || 0),
      Savings: Math.round(s.savings || 0),
    }))

  // Category trends across all months
  const allCats = new Set()
  statements.forEach(s => Object.keys(s.categoryBreakdown || {}).forEach(c => allCats.add(c)))
  const catTrendData = [...statements]
    .sort((a, b) => a.month?.localeCompare(b.month))
    .map(s => {
      const row = { month: s.month?.slice(0, 7) }
      allCats.forEach(c => { row[c] = Math.round(s.categoryBreakdown?.[c] || 0) })
      return row
    })
  const topCats = [...allCats]
    .map(c => ({ c, total: statements.reduce((s, st) => s + (st.categoryBreakdown?.[c] || 0), 0) }))
    .sort((a, b) => b.total - a.total).slice(0, 5).map(x => x.c)

  if (loading) return <div className="loading-overlay"><div className="spinner" /><span>Loading history...</span></div>

  if (statements.length === 0) return (
    <div className="empty-state" style={{ marginTop: '4rem' }}>
      <div className="icon">📂</div>
      <h2 style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--text)', marginBottom: '0.5rem' }}>No statements yet</h2>
      <p>Upload your first bank statement to start tracking</p>
    </div>
  )

  return (
    <div>
      <div className="section-header" style={{ marginBottom: '1.5rem' }}>
        <h1 style={{ fontSize: '1.4rem', fontWeight: 800 }}>📚 Statement History</h1>
        <div className="tabs" style={{ marginBottom: 0 }}>
          <button className={`tab-btn ${view === 'months' ? 'active' : ''}`} onClick={() => setView('months')}>Months</button>
          <button className={`tab-btn ${view === 'yearly' ? 'active' : ''}`} onClick={() => setView('yearly')}>Yearly</button>
          <button className={`tab-btn ${view === 'trends' ? 'active' : ''}`} onClick={() => setView('trends')}>Trends</button>
        </div>
      </div>

      {/* ── MONTHS VIEW ── */}
      {view === 'months' && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
          {/* Month-over-month chart */}
          {monthChartData.length > 1 && (
            <div className="chart-card" style={{ marginBottom: '1.5rem' }}>
              <h3>Month-over-Month</h3>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={monthChartData} margin={{ left: 0, right: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="month" tick={{ fill: 'var(--text3)', fontSize: 11 }} />
                  <YAxis tick={{ fill: 'var(--text3)', fontSize: 11 }} tickFormatter={v => `₹${(v/1000).toFixed(0)}k`} />
                  <Tooltip formatter={(v) => fmt(v)} contentStyle={{ background: 'var(--card2)', border: '1px solid var(--border2)', borderRadius: 8, fontSize: '0.8rem' }} />
                  <Legend wrapperStyle={{ fontSize: '0.75rem', color: 'var(--text3)' }} />
                  <Bar dataKey="Income" fill="#22c55e" radius={[4,4,0,0]} />
                  <Bar dataKey="Spent" fill="#f43f5e" radius={[4,4,0,0]} />
                  <Bar dataKey="Savings" fill="#6366f1" radius={[4,4,0,0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          <div className="history-grid">
            {[...statements].sort((a, b) => b.month?.localeCompare(a.month)).map(stmt => {
              const savingsRate = stmt.totalIncome > 0 ? Math.round(((stmt.totalIncome - stmt.totalSpent) / stmt.totalIncome) * 100) : 0
              return (
                <motion.div key={stmt.id} className="history-card" whileHover={{ y: -3 }} onClick={() => handleOpen(stmt)}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div>
                      <div className="month-label">
                        {new Date(stmt.month + '-01').toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}
                      </div>
                      <div className="bank-label">{stmt.bankName} • {stmt.transactionCount} txns</div>
                    </div>
                    <button className="btn btn-danger" style={{ padding: '0.25rem 0.6rem', fontSize: '0.72rem' }}
                      onClick={e => handleDelete(e, stmt.id)}>✕</button>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginTop: '0.75rem' }}>
                    <div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text3)', marginBottom: '0.2rem' }}>SPENT</div>
                      <div style={{ fontWeight: 700, color: 'var(--red)' }}>{fmt(stmt.totalSpent)}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text3)', marginBottom: '0.2rem' }}>INCOME</div>
                      <div style={{ fontWeight: 700, color: 'var(--green)' }}>{fmt(stmt.totalIncome)}</div>
                    </div>
                  </div>
                  <div style={{ marginTop: '0.75rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: 'var(--text3)', marginBottom: '0.3rem' }}>
                      <span>Savings Rate</span><span style={{ color: savingsRate >= 30 ? 'var(--green)' : 'var(--yellow)' }}>{savingsRate}%</span>
                    </div>
                    <div className="progress-bar">
                      <div className="progress-fill" style={{ width: `${Math.max(0, Math.min(100, savingsRate))}%`, background: savingsRate >= 30 ? 'var(--green)' : 'var(--yellow)' }} />
                    </div>
                  </div>
                  {/* Top 3 categories */}
                  <div style={{ display: 'flex', gap: '0.35rem', marginTop: '0.75rem', flexWrap: 'wrap' }}>
                    {Object.entries(stmt.categoryBreakdown || {}).sort((a,b)=>b[1]-a[1]).slice(0,3).map(([cat]) => {
                      const c = getCat(cat)
                      return <span key={cat} className="badge" style={{ background: c.bg, color: c.color }}>{c.icon} {cat}</span>
                    })}
                  </div>
                </motion.div>
              )
            })}
          </div>
        </motion.div>
      )}

      {/* ── YEARLY VIEW ── */}
      {view === 'yearly' && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            {yearSummaries.map(yr => (
              <div key={yr.year} className="card">
                <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem', marginBottom: '1.25rem', flexWrap: 'wrap' }}>
                  <div style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--accent2)' }}>{yr.year}</div>
                  <div style={{ display: 'flex', gap: '2rem', flex: 1, flexWrap: 'wrap' }}>
                    <div><div style={{ fontSize: '0.7rem', color: 'var(--text3)', marginBottom: '0.2rem' }}>TOTAL INCOME</div><div style={{ fontWeight: 700, color: 'var(--green)', fontSize: '1.1rem' }}>{fmt(yr.income)}</div></div>
                    <div><div style={{ fontSize: '0.7rem', color: 'var(--text3)', marginBottom: '0.2rem' }}>TOTAL SPENT</div><div style={{ fontWeight: 700, color: 'var(--red)', fontSize: '1.1rem' }}>{fmt(yr.spent)}</div></div>
                    <div><div style={{ fontSize: '0.7rem', color: 'var(--text3)', marginBottom: '0.2rem' }}>TOTAL SAVED</div><div style={{ fontWeight: 700, color: 'var(--cyan)', fontSize: '1.1rem' }}>{fmt(yr.savings)}</div></div>
                    <div><div style={{ fontSize: '0.7rem', color: 'var(--text3)', marginBottom: '0.2rem' }}>MONTHS</div><div style={{ fontWeight: 700, fontSize: '1.1rem' }}>{yr.months.length}</div></div>
                  </div>
                </div>
                {/* Mini monthly bar for this year */}
                <ResponsiveContainer width="100%" height={120}>
                  <BarChart data={yr.months.sort((a,b)=>a.month?.localeCompare(b.month)).map(m=>({ month: m.month?.slice(5), spent: Math.round(m.totalSpent||0) }))} margin={{ left: 0, right: 0 }}>
                    <XAxis dataKey="month" tick={{ fill: 'var(--text3)', fontSize: 10 }} />
                    <YAxis hide />
                    <Tooltip formatter={(v) => fmt(v)} contentStyle={{ background: 'var(--card2)', border: '1px solid var(--border2)', borderRadius: 8, fontSize: '0.8rem' }} />
                    <Bar dataKey="spent" fill="#6366f1" radius={[4,4,0,0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ))}
          </div>
        </motion.div>
      )}

      {/* ── TRENDS VIEW ── */}
      {view === 'trends' && catTrendData.length > 1 && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
          <div className="chart-card">
            <h3>Top Category Trends Across Months</h3>
            <ResponsiveContainer width="100%" height={320}>
              <LineChart data={catTrendData} margin={{ left: 0, right: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="month" tick={{ fill: 'var(--text3)', fontSize: 11 }} />
                <YAxis tick={{ fill: 'var(--text3)', fontSize: 11 }} tickFormatter={v => `₹${(v/1000).toFixed(0)}k`} />
                <Tooltip formatter={(v) => fmt(v)} contentStyle={{ background: 'var(--card2)', border: '1px solid var(--border2)', borderRadius: 8, fontSize: '0.8rem' }} />
                <Legend wrapperStyle={{ fontSize: '0.75rem', color: 'var(--text3)' }} />
                {topCats.map((cat, i) => (
                  <Line key={cat} type="monotone" dataKey={cat} stroke={CHART_COLORS[i]} strokeWidth={2} dot={{ r: 4 }} />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </motion.div>
      )}
    </div>
  )
}
