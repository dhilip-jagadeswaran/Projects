import { memo } from 'react';
import { motion } from 'framer-motion';
import { Compass, ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';

const POPULAR_COMPARISONS = [
  {
    title: 'Large Cap Showdown',
    funds: [
      { name: 'SBI Bluechip Fund', code: '119598' },
      { name: 'ICICI Pru Bluechip Fund', code: '120586' },
    ],
  },
  {
    title: 'Mid Cap Battle',
    funds: [
      { name: 'HDFC Mid-Cap Opportunities', code: '118989' },
      { name: 'Kotak Emerging Equity', code: '118834' },
    ],
  },
  {
    title: 'Small Cap Clash',
    funds: [
      { name: 'SBI Small Cap Fund', code: '125497' },
      { name: 'Nippon India Small Cap', code: '118778' },
    ],
  },
  {
    title: 'Flexi Cap Face-off',
    funds: [
      { name: 'Parag Parikh Flexi Cap', code: '122639' },
      { name: 'HDFC Flexi Cap Fund', code: '118825' },
    ],
  },
  {
    title: 'ELSS Tax Saver',
    funds: [
      { name: 'Mirae Asset ELSS Tax Saver', code: '138440' },
      { name: 'Quant ELSS Tax Saver', code: '120847' },
    ],
  },
  {
    title: 'Index Fund Battle',
    funds: [
      { name: 'UTI Nifty 50 Index', code: '120716' },
      { name: 'HDFC Index Nifty 50', code: '120594' },
    ],
  },
];

function PopularComparisons() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.1 }}
      className="mb-8"
    >
      <div className="flex items-center gap-2 mb-3">
        <Compass className="w-4 h-4 text-accent-amber" />
        <h3 className="text-sm font-bold text-text-primary">Popular Comparisons</h3>
        <span className="text-xs text-text-muted">— Quick-start with trending matchups</span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {POPULAR_COMPARISONS.map((comp, i) => {
          const codes = comp.funds.map(f => f.code).join(',');
          return (
            <Link
              key={i}
              to={`/compare?codes=${codes}`}
              className="glass-card p-3.5 text-left hover:border-accent-amber/40 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-accent-amber/5 transition-all group"
            >
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-[10px] font-bold text-accent-amber uppercase tracking-wider">
                  {comp.title}
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-text-muted opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 group-hover:text-accent-amber transition-all shrink-0" />
              </div>
              <div className="space-y-1">
                {comp.funds.map((f, fi) => (
                  <div key={fi} className="flex items-center gap-2">
                    <span className="text-xs text-text-secondary group-hover:text-text-primary transition-colors truncate">
                      {f.name}
                    </span>
                    {fi < comp.funds.length - 1 && (
                      <span className="text-[10px] text-text-muted font-bold shrink-0">vs</span>
                    )}
                  </div>
                ))}
              </div>
            </Link>
          );
        })}
      </div>
    </motion.div>
  );
}

export default memo(PopularComparisons);
