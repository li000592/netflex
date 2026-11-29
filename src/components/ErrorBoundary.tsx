import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
}

/** Last-resort UI so a render exception does not blank the whole app. */
export class ErrorBoundary extends React.Component<React.PropsWithChildren, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: unknown): void {
    console.error('[NETFLEX] Uncaught render error', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-black text-white flex items-center justify-center p-6">
          <div className="max-w-md text-center space-y-4">
            <p className="text-[#E50914] font-black tracking-wider text-2xl">NETFLEX</p>
            <h1 className="text-xl font-semibold">Something went wrong</h1>
            <p className="text-sm text-gray-400">页面出现错误。刷新后可以继续观看。</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="bg-[#E50914] hover:bg-[#f6121d] text-white font-semibold px-5 py-2 rounded"
            >
              Reload
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
