import {
  TrendingUp,
  Landmark,
  Scale,
  BarChart3,
  Target,
  Globe,
  ShieldCheck,
  Layers,
} from 'lucide-react';
import { CATEGORY_COLORS } from '../../data/categories';

const ICON_MAP = {
  equity: TrendingUp,
  debt: Landmark,
  hybrid: Scale,
  index: BarChart3,
  solution: Target,
  fof: Globe,
  bond: ShieldCheck,
};

const BOX_SIZES = {
  xs: 'w-6 h-6 rounded-lg',
  sm: 'w-8 h-8 rounded-lg',
  md: 'w-10 h-10 rounded-xl',
  lg: 'w-11 h-11 rounded-xl',
};

const ICON_SIZES = {
  xs: 'w-3.5 h-3.5',
  sm: 'w-4 h-4',
  md: 'w-5 h-5',
  lg: 'w-5 h-5',
};

/**
 * World-class vector icon badge for SEBI mutual fund categories.
 * Replaces raw OS circle emojis (🔵 🟡 🟢 etc.) across all pages.
 */
export default function CategoryIcon({
  categoryId,
  color = null,
  size = 'md',
  bare = false,
  className = '',
}) {
  const Icon = ICON_MAP[categoryId] || Layers;
  const palette = color || CATEGORY_COLORS[categoryId] || CATEGORY_COLORS.equity;
  const iconCls = ICON_SIZES[size] || ICON_SIZES.md;

  if (bare) {
    return (
      <Icon
        className={`${iconCls} shrink-0 ${className}`}
        style={{ color: palette.text }}
        aria-hidden="true"
      />
    );
  }

  const boxCls = BOX_SIZES[size] || BOX_SIZES.md;
  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 border shadow-inner ${boxCls} ${className}`}
      style={{
        background: `linear-gradient(135deg, ${palette.bg}, rgba(255,255,255,0.02))`,
        borderColor: palette.border,
        color: palette.text,
        boxShadow: `0 4px 16px -4px ${palette.bg}`,
      }}
      aria-hidden="true"
    >
      <Icon className={iconCls} strokeWidth={2.1} />
    </span>
  );
}
