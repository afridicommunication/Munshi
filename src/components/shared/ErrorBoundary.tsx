import React from 'react';
import { AlertTriangle, RotateCcw, Home, ChevronDown, ChevronUp } from '../icons';
import { Button } from '../ui/Button';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  scope?: 'app' | 'page';
  resetKey?: string;
  onGoHome?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
  showDetails: boolean;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  declare props: Readonly<ErrorBoundaryProps>;
  declare state: Readonly<ErrorBoundaryState>;
  declare setState: (
    state:
      | Partial<ErrorBoundaryState>
      | ((prevState: Readonly<ErrorBoundaryState>) => Partial<ErrorBoundaryState> | null)
      | null
  ) => void;

  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      showDetails: false,
    };
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error(`[ErrorBoundary:${this.props.scope || 'page'}]`, error, info.componentStack);
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps): void {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, error: null, showDetails: false });
    }
  }

  private handleRetry = () => {
    this.setState({ hasError: false, error: null, showDetails: false });
  };

  private handleGoHome = () => {
    this.setState({ hasError: false, error: null, showDetails: false });
    if (this.props.onGoHome) {
      this.props.onGoHome();
    } else {
      window.location.reload();
    }
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const isAppLevel = this.props.scope === 'app';

    return (
      <div
        role="alert"
        className={`w-full flex items-center justify-center p-6 ${
          isAppLevel ? 'min-h-screen bg-[#f5f6f0]' : 'min-h-[380px]'
        }`}
      >
        <div className="w-full max-w-md bg-white border border-[#dde5dc] rounded-2xl p-6 space-y-4 shadow-xs">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#fef2f2] border border-[#fecaca] text-[#dc2626] flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-bold font-heading text-[#1b1f1c]">
                {isAppLevel ? 'Something went wrong' : 'This page ran into a problem'}
              </h2>
              <p className="text-xs text-[#6b7280] mt-1 leading-relaxed">
                Your saved bills, stock, and dealer balances are safe. Retry loading this view or return to the dashboard.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 pt-1 flex-wrap">
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={this.handleRetry}
              leftIcon={<RotateCcw className="w-4 h-4" />}
            >
              Retry View
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={this.handleGoHome}
              leftIcon={<Home className="w-4 h-4" />}
            >
              {isAppLevel ? 'Reload App' : 'Back to Dashboard'}
            </Button>
          </div>

          {this.state.error && (
            <div className="pt-2 border-t border-[#dde5dc]">
              <button
                type="button"
                onClick={() => this.setState((s) => ({ showDetails: !s.showDetails }))}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#6b7280] hover:text-[#1b1f1c] cursor-pointer"
              >
                {this.state.showDetails ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
                <span>Technical details</span>
              </button>
              {this.state.showDetails && (
                <pre className="mt-2 p-2.5 rounded-lg bg-[#f7f8f4] border border-[#dde5dc] text-[11px] font-mono text-[#991b1b] whitespace-pre-wrap break-words max-h-36 overflow-y-auto">
                  {this.state.error.message || String(this.state.error)}
                </pre>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }
}
