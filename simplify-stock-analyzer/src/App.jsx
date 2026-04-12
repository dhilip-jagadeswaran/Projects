import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import './index.css';

const Home = lazy(() => import('./pages/Home'));
const StockDetail = lazy(() => import('./pages/StockDetail'));
const TechnicalAnalysis = lazy(() => import('./pages/TechnicalAnalysis'));
const CandlestickPatterns = lazy(() => import('./pages/CandlestickPatterns'));
const Screener = lazy(() => import('./pages/Screener'));
const IPOCenter = lazy(() => import('./pages/IPOCenter'));
const FnOInsights = lazy(() => import('./pages/FnOInsights'));
const Portfolio = lazy(() => import('./pages/Portfolio'));
const Login = lazy(() => import('./pages/Login'));
const GuideDetail = lazy(() => import('./pages/GuideDetail'));
const SRVisualizer = lazy(() => import('./pages/SRVisualizer'));
const MAVisualizer = lazy(() => import('./pages/MAVisualizer'));
const BBVisualizer = lazy(() => import('./pages/BBVisualizer'));
const STVisualizer = lazy(() => import('./pages/STVisualizer'));
const FibVisualizer = lazy(() => import('./pages/FibVisualizer'));
const ETFCompare = lazy(() => import('./pages/ETFCompare'));
const RRVisualizer = lazy(() => import('./pages/RRVisualizer'));

function PageFallback() {
  return (
    <div className="min-h-screen bg-bg-primary flex items-center justify-center">
      <div className="animate-pulse text-text-muted text-sm">Loading…</div>
    </div>
  );
}

// Protected route wrapper — redirects to /login if not authenticated
function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <PageFallback />;
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen bg-bg-primary">
        <Suspense fallback={<PageFallback />}>
          <Routes>
            {/* Public route */}
            <Route path="/login" element={<Login />} />

            {/* Protected routes */}
            <Route path="/" element={<ProtectedRoute><Home /></ProtectedRoute>} />
            <Route path="/stock/:symbol" element={<ProtectedRoute><StockDetail /></ProtectedRoute>} />
            <Route path="/stock/:symbol/technical" element={<ProtectedRoute><TechnicalAnalysis /></ProtectedRoute>} />
            <Route path="/stock/:symbol/patterns" element={<ProtectedRoute><CandlestickPatterns /></ProtectedRoute>} />
            <Route path="/screener" element={<ProtectedRoute><Screener /></ProtectedRoute>} />
            <Route path="/ipo" element={<ProtectedRoute><IPOCenter /></ProtectedRoute>} />
            <Route path="/fno" element={<ProtectedRoute><FnOInsights /></ProtectedRoute>} />
            <Route path="/portfolio" element={<ProtectedRoute><Portfolio /></ProtectedRoute>} />
            <Route path="/guide/:topic" element={<ProtectedRoute><GuideDetail /></ProtectedRoute>} />
            <Route path="/visualizer/support-resistance" element={<ProtectedRoute><SRVisualizer /></ProtectedRoute>} />
            <Route path="/visualizer/moving-averages" element={<ProtectedRoute><MAVisualizer /></ProtectedRoute>} />
            <Route path="/visualizer/bollinger-bands" element={<ProtectedRoute><BBVisualizer /></ProtectedRoute>} />
            <Route path="/visualizer/supertrend" element={<ProtectedRoute><STVisualizer /></ProtectedRoute>} />
            <Route path="/visualizer/fibonacci" element={<ProtectedRoute><FibVisualizer /></ProtectedRoute>} />
            <Route path="/visualizer/rolling-returns" element={<ProtectedRoute><RRVisualizer /></ProtectedRoute>} />
            <Route path="/compare-etf" element={<ProtectedRoute><ETFCompare /></ProtectedRoute>} />

            {/* Catch-all */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </div>
    </BrowserRouter>
  );
}

export default App;
