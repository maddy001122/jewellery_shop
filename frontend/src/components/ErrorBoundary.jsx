import { Component } from 'react';
import { AlertTriangle, RotateCcw, Home } from 'lucide-react';
import { Button } from './Button.jsx';

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    // eslint-disable-next-line no-console
    console.error('UI ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="flex min-h-[55vh] items-center justify-center p-6">
          <div className="w-full max-w-md rounded-2xl border border-danger/30 bg-surface p-6 text-center shadow-elevated">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-danger/10 text-danger">
              <AlertTriangle size={24} />
            </div>
            <h2 className="font-display text-xl font-semibold text-ink">Something went wrong</h2>
            <p className="mt-1.5 text-sm text-ink-soft">
              {this.state.error?.message || 'An unexpected rendering error occurred on this page.'}
            </p>
            <div className="mt-5 flex justify-center gap-2">
              <Button
                variant="secondary"
                icon={<RotateCcw size={15} />}
                onClick={() => this.setState({ error: null })}
              >
                Try Again
              </Button>
              <Button
                icon={<Home size={15} />}
                onClick={() => {
                  this.setState({ error: null });
                  window.location.href = '/';
                }}
              >
                Dashboard
              </Button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
