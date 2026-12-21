import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import Navbar from './components/ui/Navbar';
import ErrorBoundary from './components/common/ErrorBoundary';
import './index.css';

const CHUNK_RELOAD_KEY = 'fundlens_chunk_reload';

function isChunkLoadError(err) {
  const msg = String(err?.message || err || '').toLowerCase();
  return msg.includes('failed to fetch dynamically imported module') ||
    msg.includes('importing a module script failed') ||
    msg.includes('error loading dynamically imported module');
}

function lazyWithRetry(importer) {
  return lazy(async () => {
    try {
      const mod = await importer();
      sessionStorage.removeItem(CHUNK_RELOAD_KEY);
      return mod;
    } catch (err) {
      const lastReload = Number(sessionStorage.getItem(CHUNK_RELOAD_KEY) || 0);
      if (isChunkLoadError(err) && Date.now() - lastReload > 15000) {
        sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()));
        window.location.reload();
        return new Promise(() => {});
      }
      throw err;
    }
  });
}

const Home = lazyWithRetry(() => import('./pages/Home'));
const FundDetail = lazyWithRetry(() => import('./pages/FundDetail'));
const Compare = lazyWithRetry(() => import('./pages/Compare'));
const Categories = lazyWithRetry(() => import('./pages/Categories'));
const CategoryFunds = lazyWithRetry(() => import('./pages/CategoryFunds'));
const Watchlist = lazyWithRetry(() => import('./pages/Watchlist'));
const Guide = lazyWithRetry(() => import('./pages/Guide'));
const SIPCalculator = lazyWithRetry(() => import('./pages/SIPCalculator'));
const TERCalculator = lazyWithRetry(() => import('./pages/TERCalculator'));
const Login = lazyWithRetry(() => import('./pages/Login'));
const Portfolio = lazyWithRetry(() => import('./pages/Portfolio'));
const BuildPortfolio = lazyWithRetry(() => import('./pages/BuildPortfolio'));
const AssistantSetup = lazyWithRetry(() => import('./pages/AssistantSetup'));

function PageFallback() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center">
      <div className="animate-pulse text-text-muted text-sm">Loading…</div>
    </div>
  );
}

// Protected route — redirects to /login if not authenticated
function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <PageFallback />;
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

function App() {
  return (
    <BrowserRouter>
      <ErrorBoundary>
        <div className="min-h-screen bg-bg-primary">
          <a href="#main-content" className="skip-to-content">
            Skip to main content
          </a>
          <Suspense fallback={<PageFallback />}>
            <Routes>
              {/* Public route */}
              <Route path="/login" element={<Login />} />

              {/* Protected routes — Navbar only shown inside app */}
              <Route path="/*" element={
                <ProtectedRoute>
                  <>
                    <Navbar />
                    <main id="main-content">
                      <Routes>
                        <Route path="/" element={<Home />} />
                        <Route path="/fund/:code" element={<FundDetail />} />
                        <Route path="/compare" element={<Compare />} />
                        <Route path="/categories" element={<Categories />} />
                        <Route path="/categories/:categoryId/:subCategoryId" element={<CategoryFunds />} />
                        <Route path="/portfolio" element={<Portfolio />} />
                        <Route path="/build-portfolio" element={<BuildPortfolio />} />
                        <Route path="/watchlist" element={<Watchlist />} />
                        <Route path="/guide" element={<Guide />} />
                        <Route path="/tools/sip" element={<SIPCalculator />} />
                        <Route path="/tools/ter" element={<TERCalculator />} />
                        <Route path="/assistant" element={<AssistantSetup />} />
                        <Route path="*" element={<Navigate to="/" replace />} />
                      </Routes>
                    </main>
                  </>
                </ProtectedRoute>
              } />
            </Routes>
          </Suspense>
        </div>
      </ErrorBoundary>
    </BrowserRouter>
  );
}

export default App;

