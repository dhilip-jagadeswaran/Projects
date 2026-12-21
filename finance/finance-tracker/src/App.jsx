import { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import UploadPage from './pages/UploadPage.jsx'
import DashboardPage from './pages/DashboardPage.jsx'
import HistoryPage from './pages/HistoryPage.jsx'
import { checkHealth } from './api.js'

export default function App() {
  const [page, setPage] = useState('upload') // upload | dashboard | history
  const [currentStatement, setCurrentStatement] = useState(null)
  const [currentStatementId, setCurrentStatementId] = useState(null)
  const [toast, setToast] = useState(null)
  const [copilotOk, setCopilotOk] = useState(null)

  useEffect(() => {
    checkHealth()
      .then(r => setCopilotOk(r.copilot))
      .catch(() => setCopilotOk(false))
  }, [])

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type })
    setTimeout(() => setToast(null), 4000)
  }

  const handleUploadSuccess = (result) => {
    setCurrentStatement(result)
    setCurrentStatementId(result.statementId)
    setPage('dashboard')
    showToast(`✓ ${result.transactions?.length} transactions categorized!`)
  }

  const handleOpenStatement = (stmt, id) => {
    setCurrentStatement(stmt)
    setCurrentStatementId(id)
    setPage('dashboard')
  }

  return (
    <div className="app">
      {/* Navbar */}
      <nav className="navbar">
        <div className="navbar-brand">
          <span className="logo-icon">💰</span>
          <span>FinTrack</span>
        </div>
        <div className="navbar-nav">
          <button className={`nav-btn ${page === 'upload' ? 'active' : ''}`} onClick={() => setPage('upload')}>
            ＋ Upload
          </button>
          <button className={`nav-btn ${page === 'history' ? 'active' : ''}`} onClick={() => setPage('history')}>
            📚 History
          </button>
          {currentStatement && (
            <button className={`nav-btn ${page === 'dashboard' ? 'active' : ''}`} onClick={() => setPage('dashboard')}>
              📊 Dashboard
            </button>
          )}
        </div>
        {/* Copilot status indicator */}
        {copilotOk !== null && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.72rem', color: copilotOk ? 'var(--green)' : 'var(--red)' }}>
            <div style={{ width: 6, height: 6, borderRadius: '50%', background: copilotOk ? 'var(--green)' : 'var(--red)' }} />
            {copilotOk ? 'Copilot Ready' : 'Copilot Offline'}
          </div>
        )}
      </nav>

      {/* Main Content */}
      <main className="main-content">
        <AnimatePresence mode="wait">
          {page === 'upload' && (
            <motion.div key="upload" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }} transition={{ duration: 0.25 }}>
              <UploadPage onUploadSuccess={handleUploadSuccess} />
            </motion.div>
          )}
          {page === 'dashboard' && currentStatement && (
            <motion.div key="dashboard" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }} transition={{ duration: 0.25 }}>
              <DashboardPage
                statement={currentStatement}
                statementId={currentStatementId}
                onBack={() => setPage('history')}
              />
            </motion.div>
          )}
          {page === 'history' && (
            <motion.div key="history" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }} transition={{ duration: 0.25 }}>
              <HistoryPage onOpenStatement={handleOpenStatement} />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div className={`toast ${toast.type}`} initial={{ x: 100, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 100, opacity: 0 }}>
            {toast.msg}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
