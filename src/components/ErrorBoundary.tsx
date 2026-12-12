import { Component, type ErrorInfo, type ReactNode } from 'react';
import { del } from 'idb-keyval';
import { AlertTriangle, RotateCcw, RefreshCw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  errorStack: string;
  resetting: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
      errorStack: '',
      resetting: false,
    };
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return {
      hasError: true,
      errorMessage: error?.message || 'Terjadi kesalahan runtime tak terduga.',
      errorStack: error?.stack || '',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[DaelyCampus ErrorBoundary]', error, info.componentStack);
  }

  handleReload = (): void => {
    window.location.reload();
  };

  handleResetAndReload = async (): Promise<void> => {
    this.setState({ resetting: true });
    const keys = ['daelycampus-store-v2', 'daelycampus-store-v1', 'dailycampus-store-v1'];
    for (const key of keys) {
      try {
        await del(key);
      } catch {
        // Abaikan jika IndexedDB tidak tersedia
      }
      try {
        localStorage.removeItem(key);
      } catch {
        // Abaikan jika localStorage diblokir
      }
    }
    window.location.reload();
  };

  render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen w-full bg-[#09090B] text-[#FAFAFA] flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-xl bg-[#141416] border border-[#232326] p-5 space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-rose-500/15 border border-rose-500/30 flex items-center justify-center shrink-0 text-rose-400">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base font-semibold tracking-tight text-[#FAFAFA]">
                Terjadi Kesalahan Aplikasi
              </h1>
              <p className="text-xs text-[#A1A1AA] mt-1">
                DaelyCampus mendeteksi error saat merender tampilan. Anda dapat memuat ulang atau
                mereset data lokal untuk memulihkan aplikasi.
              </p>
            </div>
          </div>

          <div className="rounded-lg bg-[#09090B] border border-[#232326] p-3 text-xs font-num text-rose-300 break-words max-h-40 overflow-y-auto">
            {this.state.errorMessage}
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              onClick={this.handleReload}
              disabled={this.state.resetting}
              className="flex-1 min-h-[44px] px-3.5 rounded-lg bg-[#1C1C20] border border-[#232326] hover:border-[#10B981]/50 text-xs font-medium text-[#FAFAFA] inline-flex items-center justify-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Muat Ulang</span>
            </button>
            <button
              type="button"
              onClick={() => void this.handleResetAndReload()}
              disabled={this.state.resetting}
              className="flex-1 min-h-[44px] px-3.5 rounded-lg bg-[#10B981] hover:bg-[#0ea572] text-[#041B11] text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{this.state.resetting ? 'Mereset...' : 'Reset Data Lokal & Reload'}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}
