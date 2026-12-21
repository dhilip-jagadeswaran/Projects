import { memo } from 'react';
import { motion } from 'framer-motion';
import { User, Calendar, Wallet, ArrowRightLeft, DollarSign, Shield, Target, Building2 } from 'lucide-react';

function fname(f) {
  return f.meta?.scheme_name?.split(' ').slice(0, 4).join(' ') || `Scheme ${f.code}`;
}

const RISK_LEVELS = ['Low', 'Moderately Low', 'Moderate', 'Moderately High', 'High', 'Very High'];
const RISK_COLORS = ['#22c55e', '#84cc16', '#eab308', '#f97316', '#ef4444', '#dc2626'];

function RiskMeter({ level }) {
  if (!level) return <span className="text-text-muted text-xs">—</span>;
  const normalized = level.toString().toLowerCase().replace(/[-_]/g, ' ');
  const idx = RISK_LEVELS.findIndex(r => r.toLowerCase() === normalized);
  const activeIdx = idx >= 0 ? idx : -1;

  return (
    <div className="flex flex-col items-center gap-1">
      <div className="flex gap-0.5">
        {RISK_LEVELS.map((_, i) => (
          <div
            key={i}
            className={`w-4 h-1.5 rounded-full transition-colors ${
              i <= activeIdx ? '' : 'bg-bg-surface'
            }`}
            style={i <= activeIdx ? { backgroundColor: RISK_COLORS[activeIdx] } : undefined}
          />
        ))}
      </div>
      <span className="text-[10px] font-medium" style={{ color: activeIdx >= 0 ? RISK_COLORS[activeIdx] : undefined }}>
        {level}
      </span>
    </div>
  );
}

const INFO_ROWS = [
  { key: 'fundManager', label: 'Fund Manager', icon: User },
  { key: 'benchmark', label: 'Benchmark', icon: Target },
  { key: 'category', label: 'Category', icon: Building2 },
  { key: 'launchDate', label: 'Launch Date', icon: Calendar, format: v => v ? new Date(v).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : null },
  { key: 'minInvestment', label: 'Min Lumpsum', icon: Wallet, format: v => v ? `₹${Number(v).toLocaleString('en-IN')}` : null },
  { key: 'minSIP', label: 'Min SIP', icon: DollarSign, format: v => v ? `₹${Number(v).toLocaleString('en-IN')}` : null },
  { key: 'exitLoad', label: 'Exit Load', icon: ArrowRightLeft },
  { key: 'riskRating', label: 'Risk Level', icon: Shield, isRisk: true },
];

function FundInfoComparison({ funds }) {
  const hasInfo = funds.some(f => f.growwInfo);
  if (!hasInfo) return null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.2 }}
      className="bg-bg-card border border-border rounded-xl overflow-x-auto mb-6"
    >
      <table className="compare-table">
        <thead>
          <tr>
            <th colSpan={funds.length + 1} className="bg-bg-surface/50 text-xs font-bold text-accent-amber uppercase tracking-wider border-b border-border/30">
              📋 FUND DETAILS
            </th>
          </tr>
          <tr>
            <th className="min-w-40">Detail</th>
            {funds.map(f => (
              <th key={f.code} className="min-w-32">
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ background: f.color }} />
                  <span className="truncate">{fname(f)}</span>
                </div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {INFO_ROWS.map(row => (
            <tr key={row.key}>
              <td className="text-text-secondary font-medium text-xs">
                <div className="flex items-center gap-1.5">
                  <row.icon className="w-3 h-3 text-text-muted" />
                  {row.label}
                </div>
              </td>
              {funds.map(f => {
                const val = f.growwInfo?.[row.key];
                return (
                  <td key={f.code} className="text-sm">
                    {row.isRisk ? (
                      <RiskMeter level={val} />
                    ) : val ? (
                      <span className="text-text-primary">{row.format ? row.format(val) : val}</span>
                    ) : (
                      <span className="text-text-muted">—</span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}

          {/* Groww Rating */}
          <tr>
            <td className="text-text-secondary font-medium text-xs">
              <div className="flex items-center gap-1.5">
                <Shield className="w-3 h-3 text-text-muted" />
                Groww Rating
              </div>
            </td>
            {funds.map(f => {
              const rating = f.growwInfo?.growwRating;
              return (
                <td key={f.code} className="text-sm">
                  {rating ? (
                    <span className="text-accent-amber font-semibold">
                      {'★'.repeat(Math.round(rating))}{'☆'.repeat(5 - Math.round(rating))}
                      <span className="ml-1 text-xs font-mono text-text-muted">{rating}/5</span>
                    </span>
                  ) : <span className="text-text-muted">—</span>}
                </td>
              );
            })}
          </tr>
        </tbody>
      </table>
    </motion.div>
  );
}

export default memo(FundInfoComparison);
