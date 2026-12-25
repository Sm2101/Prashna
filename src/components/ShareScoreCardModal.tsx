import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Copy, Download, Loader2, Share2, X } from 'lucide-react';
import { getExamSpec } from '../data/examCatalog';
import { buildChallengeShareUrl, createPublicScoreShare } from '../lib/shareCardDb';
import type { ExamId } from '../types/exam';

export interface ScoreCardPayload {
  createdBy: string;
  creatorName: string;
  creatorUsername?: string;
  exam: ExamId;
  title: string;
  mode: 'practice' | 'cbt';
  score: number;
  maxScore: number;
  accuracy: number;
  correct: number;
  incorrect: number;
  skipped: number;
  durationSeconds: number;
}

interface ShareScoreCardModalProps {
  data: ScoreCardPayload;
  onClose: () => void;
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  return `${mins}m ${String(rem).padStart(2, '0')}s`;
}

function downloadScoreCardPng(data: ScoreCardPayload, shareUrl: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 600;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Gradient background
  const grad = ctx.createLinearGradient(0, 0, 1080, 600);
  grad.addColorStop(0, '#1D4ED8');
  grad.addColorStop(1, '#0F172A');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1080, 600);

  // Subtle grid pattern on right
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 1;
  for (let x = 60; x < 1080; x += 60) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 600);
    ctx.stroke();
  }
  for (let y = 60; y < 600; y += 60) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(1080, y);
    ctx.stroke();
  }

  // Brand
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 42px system-ui, -apple-system, sans-serif';
  ctx.fillText('Prashna', 68, 86);

  ctx.fillStyle = 'rgba(226,232,240,0.85)';
  ctx.font = '600 20px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    `${getExamSpec(data.exam).shortName} · ${data.mode === 'cbt' ? 'CBT Mock Scorecard' : 'Practice Challenge'}`,
    68,
    124
  );

  // Title
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
  ctx.fillText(data.title.slice(0, 46), 68, 198);

  // Player handle
  ctx.fillStyle = '#93C5FD';
  ctx.font = '600 22px monospace';
  const who = data.creatorUsername ? `${data.creatorName} (@${data.creatorUsername})` : data.creatorName;
  ctx.fillText(who.slice(0, 52), 68, 236);

  // Stats boxes
  const stats = [
    { label: 'SCORE', value: `${data.score} / ${data.maxScore}` },
    { label: 'ACCURACY', value: `${data.accuracy}%` },
    { label: 'CORRECT / WRONG', value: `${data.correct} / ${data.incorrect}` },
    { label: 'TIME', value: formatClock(data.durationSeconds) },
  ];

  stats.forEach((st, i) => {
    const x = 68 + i * 242;
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.beginPath();
    ctx.roundRect(x, 286, 224, 152, 16);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = 'rgba(203,213,225,0.9)';
    ctx.font = '600 15px system-ui, -apple-system, sans-serif';
    ctx.fillText(st.label, x + 22, 330);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 34px monospace';
    ctx.fillText(st.value, x + 22, 392);
  });

  // Bottom CTA
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 24px system-ui, -apple-system, sans-serif';
  ctx.fillText('Can you beat this score? Try free — zero ads.', 68, 515);

  ctx.fillStyle = '#93C5FD';
  ctx.font = '500 18px monospace';
  ctx.fillText(shareUrl.slice(0, 72), 68, 550);

  const link = document.createElement('a');
  link.download = `prashna-score-${data.exam}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

export function ShareScoreCardModal({ data, onClose }: ShareScoreCardModalProps) {
  const [shareId, setShareId] = useState('');
  const [creating, setCreating] = useState(true);
  const [copied, setCopied] = useState(false);

  const spec = getExamSpec(data.exam);

  useEffect(() => {
    let active = true;
    setCreating(true);
    void createPublicScoreShare(data)
      .then((id) => {
        if (active) setShareId(id);
      })
      .catch(() => {
        // Fallback to demo link if offline or unverified
      })
      .finally(() => {
        if (active) setCreating(false);
      });
    return () => {
      active = false;
    };
  }, [data.createdBy, data.title, data.score, data.maxScore]);

  const shareUrl = buildChallengeShareUrl(shareId || undefined, data.exam);
  const shareText = `I scored ${data.score}/${data.maxScore} (${data.accuracy}% accuracy) on ${spec.shortName} — "${data.title}" on Prashna! Think you can beat me? Try free:`;
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(`${shareText} ${shareUrl}`)}`;
  const telegramUrl = `https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(shareText)}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(`${shareText} ${shareUrl}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Share your score card"
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Share2 className="w-4 h-4 text-blue-700" />
            <h3 className="font-display text-sm font-bold text-slate-900">
              Challenge friends with your score
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share score modal"
            className="p-1 text-slate-400 hover:text-slate-800 rounded-md"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Crisp Score Card Preview */}
          <div className="rounded-xl p-5 bg-gradient-to-br from-blue-700 to-slate-900 text-white space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-display text-lg font-bold leading-tight">Prashna</p>
                <p className="text-[11px] text-blue-100 mt-0.5">
                  {spec.shortName} · {data.mode === 'cbt' ? 'CBT Mock Scorecard' : 'Practice Challenge'}
                </p>
              </div>
              {data.creatorUsername && (
                <span className="font-mono text-[11px] text-blue-200">
                  @{data.creatorUsername}
                </span>
              )}
            </div>

            <p className="font-display text-base font-bold leading-snug">{data.title}</p>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-lg bg-white/10 border border-white/15 p-2.5">
                <p className="text-[10px] text-blue-100">SCORE</p>
                <p className="font-mono text-base font-bold tabular-nums mt-0.5">
                  {data.score}/{data.maxScore}
                </p>
              </div>
              <div className="rounded-lg bg-white/10 border border-white/15 p-2.5">
                <p className="text-[10px] text-blue-100">ACCURACY</p>
                <p className="font-mono text-base font-bold tabular-nums mt-0.5">
                  {data.accuracy}%
                </p>
              </div>
              <div className="rounded-lg bg-white/10 border border-white/15 p-2.5">
                <p className="text-[10px] text-blue-100">TIME</p>
                <p className="font-mono text-base font-bold tabular-nums mt-0.5">
                  {formatClock(data.durationSeconds)}
                </p>
              </div>
            </div>
          </div>

          {creating ? (
            <p className="text-xs text-slate-500 flex items-center justify-center gap-1.5 py-1">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-700" />
              Creating your shareable challenge link...
            </p>
          ) : (
            <div className="space-y-2.5">
              <div className="grid grid-cols-2 gap-2.5">
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg"
                >
                  WhatsApp
                </a>
                <a
                  href={telegramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-semibold text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg"
                >
                  Telegram
                </a>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => downloadScoreCardPng(data, shareUrl)}
                  className="flex items-center justify-center gap-1.5 py-2.5 px-3 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg"
                >
                  <Download className="w-3.5 h-3.5" />
                  Save PNG card
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="flex items-center justify-center gap-1.5 py-2.5 px-3 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-700" />
                      Copied link
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy link
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
