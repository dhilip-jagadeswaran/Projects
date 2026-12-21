/**
 * React Error Boundary — catches rendering errors to prevent full-page crashes
 */
import { Component } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    this.setState({ errorInfo });
    console.error('[ErrorBoundary] Caught:', error, errorInfo);
  }

  handleReset = () => {
    const msg = String(this.state.error?.message || '').toLowerCase();
    if (msg.includes('dynamically imported module') || msg.includes('module script')) {
      sessionStorage.removeItem('fundlens_chunk_reload');
      window.location.reload();
      return;
    }
    this.setState({ hasError: false, error: null, errorInfo: null });
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return (
        <div className="min-h-[40vh] flex items-center justify-center px-4">
          <div className="max-w-md w-full bg-bg-card border border-border rounded-xl p-8 text-center">
            <AlertTriangle className="w-12 h-12 text-accent-rose mx-auto mb-4" />
            <h2 className="text-lg font-bold text-text-highlight mb-2">Something went wrong</h2>
            <p className="text-sm text-text-secondary mb-4">
              {this.state.error?.message || 'An unexpected error occurred while rendering this section.'}
            </p>
            <div className="flex gap-3 justify-center">
              <button
                onClick={this.handleReset}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-accent-amber text-bg-primary text-sm font-semibold hover:bg-accent-amber-dim transition-colors"
              >
                <RefreshCw className="w-4 h-4" /> Try Again
              </button>
              <button
                onClick={() => window.location.href = '/'}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-bg-surface border border-border text-text-secondary text-sm font-medium hover:text-text-primary transition-colors"
              >
                Go Home
              </button>
            </div>
            {import.meta.env.DEV && this.state.errorInfo && (
              <details className="mt-6 text-left">
                <summary className="text-xs text-text-muted cursor-pointer hover:text-text-secondary">Stack Trace</summary>
                <pre className="mt-2 text-[0.6rem] text-text-muted bg-bg-surface rounded-lg p-3 overflow-auto max-h-40">
                  {this.state.error?.stack}
                  {'\n\nComponent Stack:'}
                  {this.state.errorInfo.componentStack}
                </pre>
              </details>
            )}
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
