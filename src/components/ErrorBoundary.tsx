import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    errorMessage: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error.message || 'Unexpected error occurred.',
    };
  }

  public componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('DOMINO 101 ErrorBoundary caught:', error, info);
  }

  public render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-black/60 backdrop-blur-xl border border-red-500/40 rounded-3xl p-8 text-center shadow-2xl">
            <h2 className="text-2xl font-black text-white mb-2">Bir xəta baş verdi</h2>
            <p className="text-white/70 text-sm mb-6 break-words">{this.state.errorMessage}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-6 py-3 rounded-xl bg-yellow-400 text-black font-black uppercase tracking-wider text-sm hover:bg-yellow-300 transition"
            >
              Yenidən Yüklə
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
