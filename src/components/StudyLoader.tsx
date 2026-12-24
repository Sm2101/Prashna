import { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Lightbulb, ShieldAlert } from 'lucide-react';

interface StudyLoaderProps {
  title: string;
  subtitle?: string;
  percent: number;
  mode?: 'test' | 'practice' | 'general';
  onCancel?: () => void;
  cancelLabel?: string;
}

interface TipCard {
  kind: 'tip' | 'do' | 'dont';
  title: string;
  body: string;
}

const TEST_TIPS: TipCard[] = [
  {
    kind: 'do',
    title: 'Do: Scan easy wins first',
    body: 'Spend the first 35–40 minutes sweeping direct formula and NCERT-based questions to build momentum and lock safe marks.',
  },
  {
    kind: 'dont',
    title: "Don't: Chase ego questions",
    body: 'If a single numerical crosses 3 minutes without a clear path, mark it for review and move on — every question carries the same marks.',
  },
  {
    kind: 'tip',
    title: 'Exam Tip: Protect negative marking',
    body: 'With +4 / -1 scoring, blind guessing destroys rank. Only attempt when you can eliminate at least two distractors with logic.',
  },
  {
    kind: 'do',
    title: 'Do: Check units & signs twice',
    body: 'Before saving a numerical answer, verify SI vs CGS units, negative signs, and rounding instructions in the final line.',
  },
  {
    kind: 'dont',
    title: "Don't: Exit fullscreen mid-test",
    body: 'Stay focused inside the exam window — exiting fullscreen 3 consecutive times automatically submits your attempt.',
  },
  {
    kind: 'tip',
    title: 'Time Strategy: Two-pass rule',
    body: 'Pass 1 solves known problems. Pass 2 tackles Mark-for-Review items. Reserve the last 8 minutes solely for sanity checks.',
  },
];

const PRACTICE_TIPS: TipCard[] = [
  {
    kind: 'tip',
    title: 'Active Recall Beats Reading',
    body: 'Attempt every question sincerely before opening the hint. Even a wrong guess primes your brain to remember the solution deeply.',
  },
  {
    kind: 'do',
    title: 'Do: Log silly mistakes',
    body: 'Use the Notebook note box to write why you missed a question — calculation slip, misread condition, or concept gap.',
  },
  {
    kind: 'dont',
    title: "Don't: Rush through explanations",
    body: 'The 30 seconds you spend reading the worked solution often teaches the exact twist used in the next shift paper.',
  },
  {
    kind: 'tip',
    title: 'Keyboard Speed Shortcuts',
    body: 'Press A / B / C / D to pick an option, H to peek at the hint, and Enter to submit or advance without leaving the keyboard.',
  },
];

export function StudyLoader({
  title,
  subtitle,
  percent,
  mode = 'practice',
  onCancel,
  cancelLabel = 'Back',
}: StudyLoaderProps) {
  const tips = mode === 'test' ? TEST_TIPS : PRACTICE_TIPS;
  const [tipIndex, setTipIndex] = useState(0);

  const clamped = Math.max(4, Math.min(100, Math.round(percent)));
  const ringRadius = 56;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const dashOffset = ringCircumference * (1 - clamped / 100);

  useEffect(() => {
    const id = window.setInterval(() => {
      setTipIndex((prev) => (prev + 1) % tips.length);
    }, 3600);
    return () => window.clearInterval(id);
  }, [tips.length]);

  const activeTip = tips[tipIndex % tips.length];

  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-xl bg-white border border-slate-200 rounded-2xl p-8 sm:p-10 text-center relative overflow-hidden">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="absolute top-5 left-5 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            {cancelLabel}
          </button>
        )}

        {/* Animated Vector Graphic + Percentage Ring */}
        <div className="relative w-40 h-40 mx-auto my-2 flex items-center justify-center">
          <svg
            viewBox="0 0 140 140"
            className="w-full h-full"
            role="img"
            aria-label={`Loading progress ${clamped} percent`}
          >
            {/* Outer subtle rotating orbit */}
            <g className="animate-orbit-spin">
              <circle
                cx="70"
                cy="70"
                r="66"
                fill="none"
                stroke="#cbd5e1"
                strokeWidth="1"
                strokeDasharray="4 8"
                opacity="0.65"
              />
              <circle cx="70" cy="4" r="3" fill="#2563eb" />
            </g>

            {/* Track circle */}
            <circle
              cx="70"
              cy="70"
              r={ringRadius}
              fill="none"
              stroke="#e2e8f0"
              strokeWidth="8"
            />

            {/* Progress arc */}
            <circle
              cx="70"
              cy="70"
              r={ringRadius}
              fill="none"
              stroke="#1d4ed8"
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={ringCircumference}
              strokeDashoffset={dashOffset}
              transform="rotate(-90 70 70)"
              style={{ transition: 'stroke-dashoffset 450ms ease-out' }}
            />

            {/* Floating minimal study book/sheet illustration inside ring */}
            <g className="animate-float-slow">
              <rect
                x="49"
                y="43"
                width="42"
                height="26"
                rx="4"
                fill="#eff6ff"
                stroke="#1d4ed8"
                strokeWidth="1.5"
                opacity="0.92"
              />
              <line x1="56" y1="51" x2="77" y2="51" stroke="#1d4ed8" strokeWidth="2" strokeLinecap="round" />
              <line x1="56" y1="57" x2="84" y2="57" stroke="#60a5fa" strokeWidth="1.75" strokeLinecap="round" />
              <line x1="56" y1="62" x2="71" y2="62" stroke="#93c5fd" strokeWidth="1.75" strokeLinecap="round" />
            </g>
          </svg>

          <div className="absolute inset-0 flex flex-col items-center justify-end pb-9 pointer-events-none">
            <span className="font-mono text-2xl font-bold text-slate-900 tabular-nums leading-none">
              {clamped}%
            </span>
          </div>
        </div>

        {/* Heading & calm status subtitle */}
        <h2 className="font-display text-xl font-bold text-slate-900 tracking-tight mt-3">
          {title}
        </h2>
        {subtitle && (
          <p className="text-sm text-slate-500 mt-1.5 max-w-md mx-auto leading-relaxed">
            {subtitle}
          </p>
        )}

        {/* Horizontal Progress Track */}
        <div className="mt-6 h-2 w-full bg-slate-100 rounded-full overflow-hidden">
          <div
            className="h-full bg-blue-700 rounded-full transition-all duration-500 ease-out"
            style={{ width: `${clamped}%` }}
          />
        </div>

        {/* Rotating Tips / Do's & Don'ts Card */}
        <div
          className={`mt-6 p-4 rounded-xl border text-left flex items-start gap-3 transition-colors ${
            activeTip.kind === 'do'
              ? 'bg-emerald-50/60 border-emerald-200'
              : activeTip.kind === 'dont'
              ? 'bg-amber-50/60 border-amber-200'
              : 'bg-blue-50/60 border-blue-200'
          }`}
        >
          <div className="shrink-0 mt-0.5">
            {activeTip.kind === 'do' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-700" />
            ) : activeTip.kind === 'dont' ? (
              <ShieldAlert className="w-4 h-4 text-amber-700" />
            ) : (
              <Lightbulb className="w-4 h-4 text-blue-700" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-slate-900">{activeTip.title}</p>
            <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">{activeTip.body}</p>
          </div>
        </div>

        {/* Tip step dots */}
        <div className="mt-4 flex items-center justify-center gap-1.5">
          {tips.map((t, idx) => (
            <button
              key={t.title}
              type="button"
              onClick={() => setTipIndex(idx)}
              aria-label={`Show tip ${idx + 1}`}
              className={`h-1.5 rounded-full transition-all ${
                idx === tipIndex ? 'w-5 bg-blue-700' : 'w-1.5 bg-slate-200 hover:bg-slate-300'
              }`}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
