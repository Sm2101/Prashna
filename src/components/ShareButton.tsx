import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Copy, Share2, X } from 'lucide-react';

const SHARE_URL = 'https://prashna-0a8i.onrender.com';
const SHARE_TEXT =
  'Try Prashna — a 100% free, ad-free practice app for JEE, NEET, CBSE & CUET (Web + Android APK):';

interface ShareButtonProps {
  variant?: 'sidebar' | 'footer';
  onAfterClick?: () => void;
}

export function ShareButton({ variant = 'sidebar', onAfterClick }: ShareButtonProps) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleShare = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'Prashna — Free Exam Practice',
          text: SHARE_TEXT,
          url: SHARE_URL,
        });
        onAfterClick?.();
        return;
      } catch (err) {
        // User cancelled or share sheet unavailable; fall back to compact modal
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }
    setOpen(true);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(`${SHARE_TEXT} ${SHARE_URL}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked; leave dialog open so user can copy manually
    }
  };

  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(`${SHARE_TEXT} ${SHARE_URL}`)}`;
  const telegramHref = `https://t.me/share/url?url=${encodeURIComponent(SHARE_URL)}&text=${encodeURIComponent(SHARE_TEXT)}`;

  const buttonClass =
    variant === 'sidebar'
      ? 'w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap'
      : 'inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:text-blue-800 hover:underline whitespace-nowrap';

  return (
    <>
      <button type="button" onClick={() => void handleShare()} className={buttonClass}>
        <Share2 className="w-3.5 h-3.5 shrink-0" />
        <span>Share Prashna</span>
      </button>

      {open &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="share-prashna-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[1px] p-4"
            onClick={() => setOpen(false)}
          >
            <div
              className="w-full max-w-sm rounded-xl bg-white border border-slate-200 p-5 shadow-xl text-slate-900 space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 id="share-prashna-title" className="font-display text-base font-bold text-slate-900">
                    Share Prashna with friends
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Invite classmates for the weekly leaderboard challenge.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close share dialog"
                  className="p-1 text-slate-400 hover:text-slate-700 rounded-md"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    setOpen(false);
                    onAfterClick?.();
                  }}
                  className="flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors"
                >
                  WhatsApp
                </a>
                <a
                  href={telegramHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    setOpen(false);
                    onAfterClick?.();
                  }}
                  className="flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-semibold text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors"
                >
                  Telegram
                </a>
              </div>

              <button
                type="button"
                onClick={() => void handleCopy()}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Copied share link</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy link &amp; message</span>
                  </>
                )}
              </button>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
