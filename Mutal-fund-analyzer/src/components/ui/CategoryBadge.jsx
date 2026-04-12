import { memo } from 'react';
import { getCategoryColor, classifyScheme } from '../../data/categories';

function CategoryBadge({ category, schemeType, schemeName, size = 'sm' }) {
  const catId = category || classifyScheme(schemeType, schemeName);
  const color = getCategoryColor(catId);

  const sizeClasses = size === 'sm'
    ? 'text-[0.6rem] px-1.5 py-0.5'
    : 'text-xs px-2 py-1';

  const labels = {
    equity: 'Equity',
    debt: 'Debt',
    hybrid: 'Hybrid',
    index: 'Index/ETF',
    solution: 'Solution',
    fof: 'FoF',
  };

  return (
    <span
      className={`cat-badge ${sizeClasses}`}
      style={{
        background: color.bg,
        color: color.text,
        border: `1px solid ${color.border}`,
      }}
    >
      {labels[catId] || catId}
    </span>
  );
}

export default memo(CategoryBadge);
