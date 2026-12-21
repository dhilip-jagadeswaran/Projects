import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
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
const Login = lazy(() => import('./pages/Login'));
const Portfolio = lazy(() => import('./pages/Portfolio'));
const BuildPortfolio = lazy(() => import('./pages/BuildPortfolio'));
const AssistantSetup = lazy(() => import('./pages/AssistantSetup'));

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

