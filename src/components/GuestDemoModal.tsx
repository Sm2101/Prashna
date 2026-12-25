import { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  RotateCcw,
  Share2,
  Trophy,
  X,
  XCircle,
} from 'lucide-react';
import { getDemoQuestionsForExam, GUEST_DEMO_EXAMS } from '../data/guestDemoQuestions';
import { getExamSpec } from '../data/examCatalog';
import { MathText } from './MathText';
import { QuestionDiagram } from './QuestionDiagram';
import type { ExamId } from '../types/exam';

interface GuestDemoModalProps {
  initialExam?: ExamId;
  challengerName?: string;
  challengerScoreText?: string;
  onClose: () => void;
  onSignIn: () => Promise<void>;
  authLoading: boolean;
}

export function GuestDemoModal({
  initialExam = 'jee_main',
  challengerName,
  challengerScoreText,
  onClose,
  onSignIn,
  authLoading,
}: GuestDemoModalProps) {
  const normalizedInitial: ExamId = GUEST_DEMO_EXAMS.some((e) => e.id === initialExam)
    ? initialExam
    : 'jee_main';

  const [exam, setExam] = useState<ExamId>(normalizedInitial);
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [finished, setFinished] = useState(false);

  const questions = getDemoQuestionsForExam(exam);
  const current = questions[idx];
  const spec = getExamSpec(exam);
  const selected = current ? picked[current.id] : undefined;
  const answeredCount = questions.filter((q) => Boolean(picked[q.id])).length;
  const correctCount = questions.filter((q) => picked[q.id] === q.correctAnswer).length;
  const wrongCount = answeredCount - correctCount;
  const score = correctCount * spec.correctMarks + wrongCount * spec.incorrectMarks;
  const maxScore = questions.length * spec.correctMarks;

  const handleSwitchExam = (next: ExamId) => {
    setExam(next);
    setIdx(0);
    setPicked({});
    setFinished(false);
  };

  const handleSelectOption = (option: string) => {
    if (!current || picked[current.id]) return;
    setPicked((prev) => ({ ...prev, [current.id]: option }));
  };

  const handleNext = () => {
    if (idx < questions.length - 1) setIdx((i) => i + 1);
    else setFinished(true);
  };

  const handleRestart = () => {
    setIdx(0);
    setPicked({});
    setFinished(false);
  };

  const shareText = `I just scored ${score}/${maxScore} (${correctCount}/${questions.length} correct) on Prashna's free ${spec.shortName} quick test! Beat my score: https://prashna-0a8i.onrender.com/?demo=${exam}`;
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Try 5 questions free"
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
    >
      <div className="w-full max-w-3xl bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* Top Bar */}
        <header className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="font-display text-sm font-bold text-slate-900 truncate">
              Quick Demo — No Login Required
            </p>
            <p className="text-[11px] text-slate-500 truncate">
              {challengerName
                ? `${challengerName} scored ${challengerScoreText} · Try beating it!`
                : `5 verified ${spec.shortName} questions with diagrams & solutions`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close demo"
            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 rounded-lg shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        {/* Exam Switcher */}
        <div className="px-5 py-2.5 border-b border-slate-100 flex items-center gap-1.5 overflow-x-auto">
          {GUEST_DEMO_EXAMS.map((item) => {
            const active = exam === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSwitchExam(item.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-blue-700 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {item.label}
              </button>
            );
          })}
          <span className="ml-auto text-[11px] font-mono text-slate-500 tabular-nums whitespace-nowrap shrink-0 pl-2">
            {finished ? 'Done' : `${idx + 1} / ${questions.length}`}
          </span>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6">
          {finished ? (
            <div className="text-center space-y-5 py-4">
              <div className="w-12 h-12 rounded-2xl bg-blue-50 border border-blue-200 text-blue-700 flex items-center justify-center mx-auto">
                <Trophy className="w-6 h-6" />
              </div>
              <div>
                <h2 className="font-display text-2xl font-bold text-slate-900">
                  You scored {score} / {maxScore}
                </h2>
                <p className="text-sm text-slate-600 mt-1 font-mono tabular-nums">
                  {correctCount} correct · {wrongCount} wrong ·{' '}
                  {questions.length > 0 ? Math.round((correctCount / questions.length) * 100) : 0}% accuracy
                </p>
              </div>

              <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                Sign in free with Google to unlock full-length exact-pattern CBT papers (75Q JEE Main, 180Q NEET), weak-area analytics, and 1v1 friend challenges.
              </p>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => void onSignIn()}
                  disabled={authLoading}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg"
                >
                  {authLoading ? 'Connecting...' : 'Sign in free to save & unlock CBT'}
                  <ArrowRight className="w-4 h-4" />
                </button>
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg"
                >
                  <Share2 className="w-4 h-4" />
                  Challenge on WhatsApp
                </a>
                <button
                  type="button"
                  onClick={handleRestart}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Retry
                </button>
              </div>
            </div>
          ) : current ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                <span>
                  {current.subject} · {current.chapter}
                </span>
                <span className="font-mono tabular-nums">
                  +{spec.correctMarks} / {spec.incorrectMarks}
                </span>
              </div>

              <div className="text-sm sm:text-base text-slate-900 font-medium leading-relaxed">
                <MathText text={current.prompt} />
              </div>

              {current.diagram && <QuestionDiagram diagram={current.diagram} />}

              <div className="grid sm:grid-cols-2 gap-2.5 pt-1">
                {current.options.map((opt, optIdx) => {
                  const isPicked = selected === opt;
                  const isCorrect = opt === current.correctAnswer;
                  let cls =
                    'bg-slate-50 border-slate-200 text-slate-800 hover:border-blue-400 hover:bg-blue-50/40';
                  if (selected) {
                    if (isCorrect) cls = 'bg-emerald-50 border-emerald-400 text-emerald-900';
                    else if (isPicked) cls = 'bg-red-50 border-red-400 text-red-900';
                    else cls = 'bg-slate-50 border-slate-200 text-slate-400';
                  }

                  return (
                    <button
                      key={opt}
                      type="button"
                      disabled={Boolean(selected)}
                      onClick={() => handleSelectOption(opt)}
                      className={`p-3 rounded-xl border text-left text-sm flex items-start gap-2.5 transition-colors ${cls}`}
                    >
                      <span className="font-mono text-xs font-bold mt-0.5 shrink-0">
                        ({String.fromCharCode(65 + optIdx)})
                      </span>
                      <span className="flex-1 min-w-0">
                        <MathText text={opt} />
                      </span>
                      {selected && isCorrect && (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      )}
                      {selected && isPicked && !isCorrect && (
                        <XCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                      )}
                    </button>
                  );
                })}
              </div>

              {selected && (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                  <p className="text-xs font-bold text-slate-900">
                    {selected === current.correctAnswer ? 'Correct!' : 'Not quite — check the solution:'}
                  </p>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    <MathText text={current.explanation} />
                  </p>
                </div>
              )}
            </div>
          ) : null}
        </div>

        {/* Footer Actions */}
        {!finished && (
          <footer className="px-5 py-3.5 border-t border-slate-200 bg-white flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => void onSignIn()}
              disabled={authLoading}
              className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap"
            >
              Sign in for full CBT &amp; saved progress
            </button>
            <button
              type="button"
              onClick={handleNext}
              disabled={!selected}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-45 rounded-lg whitespace-nowrap"
            >
              {idx < questions.length - 1 ? 'Next question' : 'See my score'}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </footer>
        )}
      </div>
    </div>
  );
}
