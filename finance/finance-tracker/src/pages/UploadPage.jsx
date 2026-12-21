import { useState, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { parseStatement } from '../api.js'
import { fmt } from '../constants.js'

const BANKS = ['HDFC Bank', 'SBI', 'ICICI Bank', 'Axis Bank', 'Kotak Bank', 'IndusInd Bank', 'Yes Bank', 'Other']

export default function UploadPage({ onUploadSuccess }) {
  const [dragging, setDragging] = useState(false)
  const [file, setFile] = useState(null)
  const [bank, setBank] = useState('HDFC Bank')
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7))
  const [loading, setLoading] = useState(false)
  const [progress, setProgress] = useState(0)
  const [step, setStep] = useState('idle') // idle | uploading | parsing | categorizing | done
  const [error, setError] = useState(null)
  const fileInputRef = useRef()

  const handleFile = (f) => {
    if (!f) return
    if (!f.name.endsWith('.pdf') && !f.name.endsWith('.csv')) {
      setError('Only PDF and CSV files are supported.')
      return
    }
    setFile(f)
    setError(null)
  }

  const handleDrop = (e) => {
    e.preventDefault()
    setDragging(false)
    handleFile(e.dataTransfer.files[0])
  }

  const handleSubmit = async () => {
    if (!file) return
    setLoading(true)
    setError(null)
    setProgress(0)
    setStep('uploading')

    const form = new FormData()
    form.append('statement', file)
    form.append('bank', bank)
    form.append('month', month)

    try {
      setStep('parsing')
      const result = await parseStatement(form, (pct) => setProgress(pct))
      setStep('done')
      if (result.success) {
        setTimeout(() => onUploadSuccess(result), 600)
      } else {
        setError(result.error || 'Parse failed')
      }
    } catch (err) {
      setError(err?.response?.data?.error || err.message || 'Upload failed')
      setStep('idle')
    } finally {
      setLoading(false)
    }
  }

  const steps = [
    { key: 'uploading', label: 'Uploading file...' },
    { key: 'parsing', label: 'Parsing transactions...' },
    { key: 'categorizing', label: 'AI categorizing with Copilot...' },
    { key: 'done', label: 'Complete!' },
  ]

  return (
    <div style={{ maxWidth: 680, margin: '2rem auto' }}>
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
        {/* Header */}
        <div style={{ marginBottom: '2rem', textAlign: 'center' }}>
          <div style={{ fontSize: '3rem', marginBottom: '0.75rem' }}>💰</div>
          <h1 style={{ fontSize: '2rem', fontWeight: 800, background: 'linear-gradient(135deg, #818cf8, #06b6d4)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
            Upload Bank Statement
          </h1>
          <p style={{ color: 'var(--text2)', marginTop: '0.5rem' }}>
            PDF or CSV • AI-powered categorization with GitHub Copilot
          </p>
        </div>

        {/* Form Options */}
        <div className="card" style={{ marginBottom: '1rem' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1.25rem' }}>
            <div>
              <label style={{ fontSize: '0.75rem', color: 'var(--text3)', fontWeight: 600, display: 'block', marginBottom: '0.4rem', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Bank</label>
              <select className="filter-select" style={{ width: '100%' }} value={bank} onChange={e => setBank(e.target.value)}>
                {BANKS.map(b => <option key={b}>{b}</option>)}
              </select>
            </div>
            <div>
              <label style={{ fontSize: '0.75rem', color: 'var(--text3)', fontWeight: 600, display: 'block', marginBottom: '0.4rem', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Statement Month</label>
              <input type="month" value={month} onChange={e => setMonth(e.target.value)}
                style={{ width: '100%', padding: '0.55rem 0.75rem', background: 'var(--card2)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', color: 'var(--text)', fontFamily: 'inherit', fontSize: '0.875rem', outline: 'none' }} />
            </div>
          </div>

          {/* Drop Zone */}
          <div
            className={`upload-zone ${dragging ? 'dragover' : ''}`}
            onClick={() => fileInputRef.current?.click()}
            onDragOver={e => { e.preventDefault(); setDragging(true) }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
          >
            <input ref={fileInputRef} type="file" accept=".pdf,.csv" style={{ display: 'none' }}
              onChange={e => handleFile(e.target.files[0])} />
            <div className="upload-icon">{file ? '📄' : '📂'}</div>
            {file ? (
              <>
                <h2>{file.name}</h2>
                <p style={{ color: 'var(--green)' }}>✓ {(file.size / 1024).toFixed(1)} KB • Click to change</p>
              </>
            ) : (
              <>
                <h2>Drop your bank statement here</h2>
                <p>Supports PDF and CSV • Click to browse</p>
                <p style={{ marginTop: '0.5rem', fontSize: '0.75rem', color: 'var(--text3)' }}>HDFC • SBI • ICICI • Axis • Kotak and more</p>
              </>
            )}
          </div>
        </div>

        {/* Error */}
        <AnimatePresence>
          {error && (
            <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
              style={{ background: 'rgba(244,63,94,0.08)', border: '1px solid rgba(244,63,94,0.3)', borderRadius: 'var(--radius-sm)', padding: '0.75rem 1rem', color: 'var(--red)', fontSize: '0.875rem', marginBottom: '1rem' }}>
              ⚠️ {error}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Progress Steps */}
        <AnimatePresence>
          {loading && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="card" style={{ marginBottom: '1rem' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                {steps.map((s, i) => {
                  const stepIdx = steps.findIndex(x => x.key === step)
                  const done = i < stepIdx || step === 'done'
                  const active = s.key === step
                  return (
                    <div key={s.key} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', opacity: i > stepIdx ? 0.3 : 1 }}>
                      <div style={{ width: 20, height: 20, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.75rem', flexShrink: 0,
                        background: done ? 'var(--green)' : active ? 'var(--accent)' : 'var(--border)', color: '#fff' }}>
                        {done ? '✓' : active ? '…' : i + 1}
                      </div>
                      <span style={{ fontSize: '0.875rem', color: active ? 'var(--text)' : 'var(--text2)', fontWeight: active ? 600 : 400 }}>{s.label}</span>
                      {active && <div className="spinner" style={{ width: 14, height: 14, borderWidth: 2 }} />}
                    </div>
                  )
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Submit */}
        <button className="btn btn-primary" style={{ width: '100%', justifyContent: 'center', padding: '0.85rem', fontSize: '1rem' }}
          disabled={!file || loading} onClick={handleSubmit}>
          {loading ? 'Processing...' : '🚀 Upload & Analyze with AI'}
        </button>

        <p style={{ textAlign: 'center', marginTop: '1rem', fontSize: '0.75rem', color: 'var(--text3)' }}>
          🔒 Your data stays local — no data is sent to any cloud server
        </p>
      </motion.div>
    </div>
  )
}
