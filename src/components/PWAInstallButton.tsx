import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Monitor, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { ANDROID_APK_URL } from '../lib/appMeta';

interface PWAInstallButtonProps {
  variant: 'header' | 'sidebar';
  onAfterClick?: () => void;
}

export function PWAInstallButton({ variant, onAfterClick }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // Hide install button when already launched as an installed standalone app.
  if (isInstalled) {
    return null;
  }

  const hasApk = ANDROID_APK_URL.trim().length > 0;

  const handleClick = async () => {
    if (isInstallable && !(isAndroid && hasApk)) {
      await install();
      onAfterClick?.();
      return;
    }
    setShowGuide(true);
  };

  const buttonClass =
    variant === 'header'
      ? 'inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-blue-700 bg-white hover:bg-blue-50 border border-blue-200 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2'
      : 'w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-blue-700 bg-blue-50/70 hover:bg-blue-50 border border-blue-100 rounded-lg transition-colors whitespace-nowrap';

  return (
    <>
      <button type="button" onClick={() => void handleClick()} className={buttonClass}>
        <Download className={variant === 'header' ? 'w-4 h-4 shrink-0' : 'w-3.5 h-3.5 shrink-0'} />
        <span>Install app</span>
      </button>

      {showGuide &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="install-guide-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[1px] p-4"
            onClick={() => setShowGuide(false)}
          >
            <div
              className="w-full max-w-md rounded-xl bg-white border border-slate-200 p-6 shadow-xl text-slate-900"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-4 mb-4">
                <div className="flex items-center gap-3">
                  <img
                    src="/pwa-192x192.png"
                    alt="Prashna app icon"
                    className="w-11 h-11 rounded-xl border border-slate-200 shrink-0"
                  />
                  <div>
                    <h3
                      id="install-guide-title"
                      className="font-display text-base font-bold text-slate-900"
                    >
                      Install Prashna App
                    </h3>
                    <p className="text-xs text-slate-500">
                      Same account &amp; automatic updates on phone and web
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  aria-label="Close install instructions"
                  className="p-1 text-slate-400 hover:text-slate-700 rounded-md"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3 text-sm text-slate-600">
                <div
                  className={`rounded-lg border p-3.5 ${
                    isAndroid ? 'border-blue-200 bg-blue-50/50' : 'border-slate-200 bg-slate-50/60'
                  }`}
                >
                  <p className="font-medium text-slate-900 flex items-center gap-2 mb-1">
                    <Smartphone className="w-4 h-4 text-blue-700" />
                    Android (Chrome / Edge)
                  </p>
                  {hasApk && (
                    <a
                      href={ANDROID_APK_URL}
                      download="Prashna.apk"
                      onClick={() => {
                        setShowGuide(false);
                        onAfterClick?.();
                      }}
                      className="mt-2 mb-2.5 w-full inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download Android APK
                    </a>
                  )}
                  <p className="text-xs leading-relaxed">
                    {hasApk ? 'Or tap the browser menu (' : 'Tap the browser menu ('}
                    <span className="font-semibold text-slate-800">⋮</span>)
                    in the top corner, then choose{' '}
                    <span className="font-semibold text-slate-800">Install app</span> or{' '}
                    <span className="font-semibold text-slate-800">Add to Home screen</span>.
                  </p>
                  {!hasApk && (
                    <p className="text-[11px] text-slate-500 mt-1.5 leading-relaxed">
                      If the installed icon closes on launch, uninstall it, clear site data in
                      Chrome, then pick{' '}
                      <span className="font-medium text-slate-700">Add to Home screen → Create shortcut</span>{' '}
                      for a crash-free launcher icon.
                    </p>
                  )}
                </div>

                <div
                  className={`rounded-lg border p-3.5 ${
                    isIOS ? 'border-blue-200 bg-blue-50/50' : 'border-slate-200 bg-slate-50/60'
                  }`}
                >
                  <p className="font-medium text-slate-900 flex items-center gap-2 mb-1">
                    <Share className="w-4 h-4 text-blue-700" />
                    iPhone / iPad (Safari)
                  </p>
                  <p className="text-xs leading-relaxed">
                    Tap the <span className="font-semibold text-slate-800">Share</span> button in
                    Safari, scroll down, and tap{' '}
                    <span className="font-semibold text-slate-800">Add to Home Screen</span>.
                  </p>
                </div>

                <div
                  className={`rounded-lg border p-3.5 ${
                    !isAndroid && !isIOS
                      ? 'border-blue-200 bg-blue-50/50'
                      : 'border-slate-200 bg-slate-50/60'
                  }`}
                >
                  <p className="font-medium text-slate-900 flex items-center gap-2 mb-1">
                    <Monitor className="w-4 h-4 text-blue-700" />
                    Desktop (Chrome / Edge)
                  </p>
                  <p className="text-xs leading-relaxed">
                    Click the <span className="font-semibold text-slate-800">Install</span> icon in
                    the address bar, or open menu (<span className="font-semibold text-slate-800">⋮</span>)
                    → <span className="font-semibold text-slate-800">Apps → Install Prashna</span>.
                  </p>
                </div>
              </div>

              <p className="mt-3 text-[11px] text-slate-500">
                Tip: If you are using Incognito or InPrivate mode, open this site in a normal tab
                for one-tap installation.
              </p>

              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="mt-4 w-full py-2.5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors"
              >
                Got it
              </button>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
