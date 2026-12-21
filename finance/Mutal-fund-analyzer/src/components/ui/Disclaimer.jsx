import { memo } from 'react';
import { AlertTriangle } from 'lucide-react';

function Disclaimer({ compact = false }) {
  if (compact) {
    return (
      <div className="disclaimer-bar flex items-start gap-2">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-accent-rose" />
        <span>
          Mutual Fund investments are subject to market risks. Data shown is for informational purposes only, not investment advice.
        </span>
      </div>
    );
  }

  return (
    <div className="disclaimer-bar">
      <div className="flex items-center gap-2 mb-2">
        <AlertTriangle className="w-4 h-4 text-accent-rose" />
        <span className="text-xs font-semibold uppercase tracking-wider text-accent-rose">Legal Disclaimer</span>
      </div>
      <p>
        Mutual Fund investments are subject to market risks. FundLens displays publicly available data from
        AMFI and mfapi.in for informational and comparison purposes only. Nothing on this platform constitutes
        investment advice, a recommendation to buy or sell any security, or a solicitation of any offer.
        Past performance is not indicative of future returns. Please read all scheme-related documents
        carefully before investing. FundLens is not registered as a Research Analyst or Investment Adviser
        under SEBI regulations.
      </p>
    </div>
  );
}

export default memo(Disclaimer);
