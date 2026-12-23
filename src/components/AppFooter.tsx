import { APP_CREDIT_TEXT, APP_VERSION, getCopyrightLabel } from '../lib/appMeta';

interface AppFooterProps {
  className?: string;
}

export function AppFooter({ className = '' }: AppFooterProps) {
  const copyright = getCopyrightLabel();

  return (
    <footer
      className={`w-full border-t border-slate-200 bg-white/70 print:hidden ${className}`}
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-8 py-3.5 grid grid-cols-1 sm:grid-cols-3 items-center gap-1.5 text-[11px] sm:text-xs text-slate-500">
        <span className="font-mono tabular-nums text-center sm:text-left">
          {APP_VERSION}
        </span>
        <span className="font-medium text-slate-700 text-center">
          {APP_CREDIT_TEXT}
        </span>
        <span className="font-mono tabular-nums text-center sm:text-right">
          {copyright}
        </span>
      </div>
    </footer>
  );
}
