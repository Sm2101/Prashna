import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { AppFooter } from './AppFooter';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Prashna UI ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      let friendly = 'Something interrupted your workspace. Please reload to continue.';
      if (this.state.message.includes('Missing or insufficient permissions')) {
        friendly = 'Database access was denied for this account. Please sign out and sign in again with a verified Google account.';
      } else if (this.state.message.includes('Quota exceeded')) {
        friendly = 'Daily database free-tier quota was reached. It resets tomorrow at midnight Pacific time.';
      }

      return (
        <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
          <div className="flex-1 flex items-center justify-center px-6">
            <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-8 text-center">
              <div className="w-10 h-10 rounded-lg bg-red-50 text-red-600 flex items-center justify-center mx-auto mb-4">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <h1 className="font-display text-lg font-semibold text-slate-900 mb-2">
                Unable to load workspace
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed mb-6">{friendly}</p>
              <button
                onClick={() => window.location.reload()}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-4 h-4" />
                Reload Prashna
              </button>
            </div>
          </div>
          <AppFooter />
        </div>
      );
    }
    return this.props.children;
  }
}
