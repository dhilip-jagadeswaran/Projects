// Category metadata — icon, color, gradient
export const CATEGORIES = {
  'Food & Dining':  { icon: '🍔', color: '#f97316', bg: 'rgba(249,115,22,0.12)' },
  'Investment':     { icon: '📈', color: '#22c55e', bg: 'rgba(34,197,94,0.12)' },
  'Shopping':       { icon: '🛍️', color: '#a855f7', bg: 'rgba(168,85,247,0.12)' },
  'Housing':        { icon: '🏠', color: '#06b6d4', bg: 'rgba(6,182,212,0.12)' },
  'Health':         { icon: '🏋️', color: '#f43f5e', bg: 'rgba(244,63,94,0.12)' },
  'Medical':        { icon: '🏥', color: '#e11d48', bg: 'rgba(225,29,72,0.12)' },
  'Education':      { icon: '🎓', color: '#3b82f6', bg: 'rgba(59,130,246,0.12)' },
  'Family':         { icon: '👨‍👩‍👧', color: '#ec4899', bg: 'rgba(236,72,153,0.12)' },
  'Transport':      { icon: '🚗', color: '#f59e0b', bg: 'rgba(245,158,11,0.12)' },
  'Utilities':      { icon: '💡', color: '#10b981', bg: 'rgba(16,185,129,0.12)' },
  'Entertainment':  { icon: '🎬', color: '#8b5cf6', bg: 'rgba(139,92,246,0.12)' },
  'Travel':         { icon: '✈️', color: '#0ea5e9', bg: 'rgba(14,165,233,0.12)' },
  'EMI & Loans':    { icon: '💳', color: '#ef4444', bg: 'rgba(239,68,68,0.12)' },
  'Insurance':      { icon: '🛡️', color: '#64748b', bg: 'rgba(100,116,139,0.12)' },
  'Income':         { icon: '💰', color: '#22c55e', bg: 'rgba(34,197,94,0.12)' },
  'ATM & Cash':     { icon: '🏧', color: '#94a3b8', bg: 'rgba(148,163,184,0.12)' },
  'Bank Charges':   { icon: '🏦', color: '#64748b', bg: 'rgba(100,116,139,0.12)' },
  'Credit Card Payment': { icon: '💳', color: '#ef4444', bg: 'rgba(239,68,68,0.12)' },
  'Debt':           { icon: '📉', color: '#dc2626', bg: 'rgba(220,38,38,0.12)' },
  'Recharge':       { icon: '📱', color: '#14b8a6', bg: 'rgba(20,184,166,0.12)' },
  'Personal Charges': { icon: '👤', color: '#8b5cf6', bg: 'rgba(139,92,246,0.12)' },
  'Other':          { icon: '📦', color: '#6366f1', bg: 'rgba(99,102,241,0.12)' },
}

export const getCat = (name) => CATEGORIES[name] || CATEGORIES['Other']

export const ALL_CATEGORY_NAMES = Object.keys(CATEGORIES)

export const fmt = (n) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n || 0)

export const fmtDate = (d) =>
  new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })

export const CHART_COLORS = [
  '#6366f1','#22c55e','#f97316','#a855f7','#06b6d4',
  '#f43f5e','#3b82f6','#ec4899','#f59e0b','#10b981',
  '#8b5cf6','#0ea5e9','#ef4444','#64748b','#94a3b8',
]
