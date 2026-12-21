import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { CATEGORIES } from '../data/categories';
import CategoryIcon from '../components/ui/CategoryIcon';
import AIChat from '../components/ai/LazyAIChat';
import useAIActions from '../hooks/useAIActions';
import { buildCategoriesContext, SUGGESTIONS } from '../services/pageAI';
import usePageTitle from '../hooks/usePageTitle';

export default function Categories() {
  usePageTitle('SEBI Fund Categories');
  const navigate = useNavigate();
  const handleAIAction = useAIActions();
  const aiContext = buildCategoriesContext(CATEGORIES);

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
        <h1 className="text-2xl font-bold text-text-highlight mb-2">SEBI Fund Categories</h1>
        <p className="text-sm text-text-secondary mb-8">
          All 36+ SEBI-defined fund categories with relevant metrics for each type.
          Click any sub-category to browse its funds.
        </p>
      </motion.div>

      <div className="space-y-6">
        {CATEGORIES.map((cat, catIndex) => (
          <motion.div
            key={cat.id}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: catIndex * 0.05 }}
            className="bg-bg-card border border-border rounded-xl overflow-hidden"
          >
            {/* Category Header */}
            <div
              className="px-5 py-4 flex items-center justify-between"
              style={{ borderBottom: `2px solid ${cat.color.text}` }}
            >
              <div className="flex items-center gap-3.5">
                <CategoryIcon categoryId={cat.id} color={cat.color} size="lg" />
                <div>
                  <h2 className="text-lg font-bold text-text-highlight">{cat.name}</h2>
                  <p className="text-xs text-text-secondary">{cat.description}</p>
                </div>
              </div>
              <span
                className="text-xs font-semibold px-2.5 py-1 rounded"
                style={{ background: cat.color.bg, color: cat.color.text }}
              >
                {cat.subCategories.length} Sub-Categories
              </span>
            </div>

            {/* Sub-Categories Grid */}
            <div className="p-5">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                {cat.subCategories.map(sub => (
                  <button
                    key={sub.id}
                    onClick={() => navigate(`/categories/${cat.id}/${sub.id}`)}
                    className="text-left bg-bg-surface border border-border rounded-lg p-3 hover:border-border-hover hover:bg-bg-card-hover transition-all group cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-1">
                      <h3 className="text-sm font-semibold text-text-primary group-hover:text-accent-amber transition-colors mb-1">
                        {sub.name}
                      </h3>
                      <ArrowRight className="w-3.5 h-3.5 text-text-muted opacity-0 group-hover:opacity-100 transition-opacity shrink-0 mt-0.5" />
                    </div>
                    <p className="text-[0.65rem] text-text-muted leading-relaxed">{sub.description}</p>
                  </button>
                ))}
              </div>
            </div>
          </motion.div>
        ))}
      </div>

      <AIChat
        context={aiContext}
        suggestions={SUGGESTIONS.categories}
        pageName="Categories"
        pageId="categories"
        onAction={handleAIAction}
      />
    </div>
  );
}
