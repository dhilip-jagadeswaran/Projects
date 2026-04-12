import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Navbar from './components/ui/Navbar';
import ErrorBoundary from './components/common/ErrorBoundary';
import './index.css';

const Home = lazy(() => import('./pages/Home'));
const FundDetail = lazy(() => import('./pages/FundDetail'));
const Compare = lazy(() => import('./pages/Compare'));
const Categories = lazy(() => import('./pages/Categories'));
const CategoryFunds = lazy(() => import('./pages/CategoryFunds'));
const Watchlist = lazy(() => import('./pages/Watchlist'));
const Guide = lazy(() => import('./pages/Guide'));
const SIPCalculator = lazy(() => import('./pages/SIPCalculator'));
const TERCalculator = lazy(() => import('./pages/TERCalculator'));

function PageFallback() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center">
      <div className="animate-pulse text-text-muted text-sm">Loading…</div>
    </div>
  );
}

function App() {
  return (
    <BrowserRouter>
      <ErrorBoundary>
        <div className="min-h-screen bg-bg-primary">
          <a href="#main-content" className="skip-to-content">
            Skip to main content
          </a>
          <Navbar />
          <main id="main-content">
            <Suspense fallback={<PageFallback />}>
              <Routes>
                <Route path="/" element={<Home />} />
                <Route path="/fund/:code" element={<FundDetail />} />
                <Route path="/compare" element={<Compare />} />
                <Route path="/categories" element={<Categories />} />
                <Route path="/categories/:categoryId/:subCategoryId" element={<CategoryFunds />} />
                <Route path="/watchlist" element={<Watchlist />} />
                <Route path="/guide" element={<Guide />} />
                <Route path="/tools/sip" element={<SIPCalculator />} />
                <Route path="/tools/ter" element={<TERCalculator />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </main>
        </div>
      </ErrorBoundary>
    </BrowserRouter>
  );
}

export default App;
