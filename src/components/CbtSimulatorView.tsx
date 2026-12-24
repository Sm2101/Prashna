import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Loader2,
  LogOut,
  RotateCcw,
  User as UserIcon,
  XCircle,
} from 'lucide-react';
import {
  type CbtLaunchConfig,
  type CbtQuestionStatus,
} from '../data/cbtCatalog';
import { getExamSpec } from '../data/examCatalog';
import { fetchCbtSection } from '../lib/api';
import {
  clearActiveCbt,
  loadActiveCbt,
  recordCbtHistory,
  saveActiveCbt,
  type CbtSectionData,
} from '../lib/cbtStorage';
import {
  createPracticeSession,
  finalizePracticeSession,
  recordQuestionAttempt,
} from '../lib/db';
import { printCbtPaper } from '../lib/printSheet';
import { MathText } from './MathText';
import type { AttemptResult, GeneratedQuestion, UserProfile } from '../types/exam';

interface CbtSimulatorViewProps {
  profile: UserProfile;
  config: CbtLaunchConfig;
  onExit: (refreshData: boolean) => void;
  onProfileUpdated: (next: UserProfile) => void;
}

function formatClock(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function gradeAnswer(
  q: GeneratedQuestion,
  raw: string,
  correctMarks: number,
  incorrectMarks: number,
  numericalIncorrectMarks: number
): { result: AttemptResult; delta: number } {
  const trimmed = raw.trim();
  if (!trimmed) return { result: 'skipped', delta: 0 };

  if (q.questionType === 'mcq') {
    const ok = trimmed.toLowerCase() === q.correctAnswer.trim().toLowerCase();
    return { result: ok ? 'correct' : 'incorrect', delta: ok ? correctMarks : incorrectMarks };
  }

  const parsedAns = Number(trimmed.replace(/,/g, ''));
  const parsedKey = Number(q.correctAnswer.trim().replace(/,/g, ''));
  if (Number.isFinite(parsedAns) && Number.isFinite(parsedKey)) {
    const tol = q.tolerance ?? 0.05;
    const ok = Math.abs(parsedAns - parsedKey) <= tol;
    return {
      result: ok ? 'correct' : 'incorrect',
      delta: ok ? correctMarks : numericalIncorrectMarks,
    };
  }
  const ok = trimmed.toLowerCase() === q.correctAnswer.trim().toLowerCase();
  return {
    result: ok ? 'correct' : 'incorrect',
    delta: ok ? correctMarks : numericalIncorrectMarks,
  };
}

function paletteBadgeClass(status: CbtQuestionStatus, isCurrent: boolean): string {
  const ring = isCurrent ? 'ring-2 ring-blue-600 ring-offset-1' : '';
  switch (status) {
    case 'answered':
      return `bg-[#16a34a] text-white border-[#15803d] rounded-t-md rounded-b-xl ${ring}`;
    case 'not_answered':
      return `bg-[#ea580c] text-white border-[#c2410c] rounded-t-xl rounded-b-md ${ring}`;
    case 'marked':
      return `bg-[#6d28d9] text-white border-[#5b21b6] rounded-full ${ring}`;
    case 'answered_marked':
      return `relative bg-[#6d28d9] text-white border-[#5b21b6] rounded-full ${ring}`;
    default:
      return `bg-slate-100 text-slate-700 border-slate-300 rounded-md ${ring}`;
  }
}

export function CbtSimulatorView({
  profile,
  config,
  onExit,
  onProfileUpdated,
}: CbtSimulatorViewProps) {
  const examSpec = getExamSpec(config.preset.exam);
  const [sections, setSections] = useState<CbtSectionData[]>(() =>
    config.sections.map((s) => ({
      id: s.id,
      label: s.label,
      subject: s.subject,
      questions: [],
    }))
  );
  const [loadingSectionIds, setLoadingSectionIds] = useState<Record<string, boolean>>({});
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [cachedNotice, setCachedNotice] = useState(false);

  const [activeSectionIdx, setActiveSectionIdx] = useState(0);
  const [activeQuestionIdx, setActiveQuestionIdx] = useState(0);
  const [draft, setDraft] = useState('');
  const [responses, setResponses] = useState<Record<string, string>>({});
  const [statuses, setStatuses] = useState<Record<string, CbtQuestionStatus>>({});
  const [timeSpentMs, setTimeSpentMs] = useState<Record<string, number>>({});
  const [remainingSeconds, setRemainingSeconds] = useState(config.lengthOption.durationMinutes * 60);

  const [paletteOpen, setPaletteOpen] = useState(true);
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [reviewFilter, setReviewFilter] = useState<'all' | 'incorrect' | 'correct' | 'skipped'>('all');

  const questionStartRef = useRef<number>(Date.now());
  const scrollAreaRef = useRef<HTMLDivElement | null>(null);
  const initializedRef = useRef(false);
  const profileRef = useRef(profile);
  const totalDurationSeconds = config.lengthOption.durationMinutes * 60;

  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  const loadSection = useCallback(
    async (secSpec: CbtLaunchConfig['sections'][number], fast: boolean) => {
      setLoadingSectionIds((prev) => ({ ...prev, [secSpec.id]: true }));
      try {
        const res = await fetchCbtSection({
          exam: config.preset.exam,
          year: config.preset.year,
          shiftLabel: config.preset.shiftLabel,
          presetId: config.preset.id,
          sectionId: secSpec.id,
          sectionLabel: secSpec.label,
          subject: secSpec.subject,
          count: secSpec.count,
          includeNumerical: secSpec.includeNumerical,
          fast,
        });
        if (res.cached) setCachedNotice(true);
        setSections((prev) =>
          prev.map((sec) => (sec.id === secSpec.id ? { ...sec, questions: res.questions } : sec))
        );
        return res.questions;
      } finally {
        setLoadingSectionIds((prev) => ({ ...prev, [secSpec.id]: false }));
      }
    },
    [config.preset]
  );

  // Initial load: resume saved CBT OR load Section 1 immediately + remaining sections in background
  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;

    const boot = async () => {
      if (config.resumeSaved) {
        const saved = loadActiveCbt(profileRef.current.uid);
        if (saved && saved.sections.some((s) => s.questions.length > 0)) {
          setSections(saved.sections);
          setResponses(saved.responses);
          setStatuses(saved.statuses);
          setTimeSpentMs(saved.timeSpentMs);
          setActiveSectionIdx(saved.activeSectionIdx);
          setActiveQuestionIdx(saved.activeQuestionIdx);
          setRemainingSeconds(saved.remainingSeconds);
          const curQ = saved.sections[saved.activeSectionIdx]?.questions[saved.activeQuestionIdx];
          if (curQ) setDraft(saved.responses[curQ.id] ?? '');
          questionStartRef.current = Date.now();
          setLoadingInitial(false);
          return;
        }
      }

      setLoadingInitial(true);
      setErrorMsg('');
      try {
        const firstSec = config.sections[0];
        const firstQuestions = await loadSection(firstSec, false);
        if (firstQuestions.length > 0) {
          setStatuses((prev) => ({ ...prev, [firstQuestions[0].id]: 'not_answered' }));
        }
        questionStartRef.current = Date.now();
        setLoadingInitial(false);

        // Load remaining sections quietly in the background
        for (let i = 1; i < config.sections.length; i++) {
          const sec = config.sections[i];
          void loadSection(sec, true).catch(() => {
            // User can retry by clicking the section tab
          });
        }
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : 'Unable to prepare this CBT paper right now.'
        );
        setLoadingInitial(false);
      }
    };

    void boot();
  }, [config, loadSection]);

  const activeSection = sections[activeSectionIdx];
  const currentQuestion = activeSection?.questions[activeQuestionIdx];

  // Auto-save active CBT attempt
  useEffect(() => {
    if (loadingInitial || submitted || !sections.some((s) => s.questions.length > 0)) return;
    saveActiveCbt({
      version: 1,
      uid: profileRef.current.uid,
      savedAt: Date.now(),
      config: { ...config, resumeSaved: false },
      sections,
      responses,
      statuses,
      timeSpentMs,
      activeSectionIdx,
      activeQuestionIdx,
      remainingSeconds,
    });
  }, [
    activeQuestionIdx,
    activeSectionIdx,
    config,
    loadingInitial,
    remainingSeconds,
    responses,
    sections,
    statuses,
    submitted,
    timeSpentMs,
  ]);

  // All questions flattened for counts & grading
  const allQuestions = useMemo(
    () => sections.flatMap((s) => s.questions.map((q) => ({ sectionId: s.id, sectionLabel: s.label, q }))),
    [sections]
  );

  const statsCounts = useMemo(() => {
    let notVisited = 0;
    let notAnswered = 0;
    let answered = 0;
    let marked = 0;
    let answeredMarked = 0;
    for (const { q } of allQuestions) {
      const st = statuses[q.id] ?? 'not_visited';
      if (st === 'answered') answered += 1;
      else if (st === 'not_answered') notAnswered += 1;
      else if (st === 'marked') marked += 1;
      else if (st === 'answered_marked') answeredMarked += 1;
      else notVisited += 1;
    }
    return { notVisited, notAnswered, answered, marked, answeredMarked };
  }, [allQuestions, statuses]);

  const commitTimeOnCurrent = useCallback(() => {
    if (!currentQuestion) return;
    const elapsed = Math.max(0, Date.now() - questionStartRef.current);
    questionStartRef.current = Date.now();
    setTimeSpentMs((prev) => ({
      ...prev,
      [currentQuestion.id]: (prev[currentQuestion.id] ?? 0) + elapsed,
    }));
  }, [currentQuestion]);

  const goTo = useCallback(
    (sIdx: number, qIdx: number) => {
      commitTimeOnCurrent();
      const targetSec = sections[sIdx];
      const targetQ = targetSec?.questions[qIdx];
      setActiveSectionIdx(sIdx);
      setActiveQuestionIdx(qIdx);
      if (targetQ) {
        setDraft(responses[targetQ.id] ?? '');
        setStatuses((prev) =>
          prev[targetQ.id] && prev[targetQ.id] !== 'not_visited'
            ? prev
            : { ...prev, [targetQ.id]: 'not_answered' }
        );
      } else {
        setDraft('');
      }
      if (scrollAreaRef.current) {
        scrollAreaRef.current.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [commitTimeOnCurrent, responses, sections]
  );

  const handleSelectSection = (sIdx: number) => {
    goTo(sIdx, 0);
    const targetSec = config.sections[sIdx];
    const currentLoaded = sections[sIdx]?.questions.length ?? 0;
    if (targetSec && currentLoaded === 0 && !loadingSectionIds[targetSec.id]) {
      void loadSection(targetSec, false).catch((err) => {
        setErrorMsg(err instanceof Error ? err.message : `Failed to load ${targetSec.label}.`);
      });
    }
  };

  const advanceNext = useCallback(() => {
    if (!activeSection) return;
    if (activeQuestionIdx + 1 < activeSection.questions.length) {
      goTo(activeSectionIdx, activeQuestionIdx + 1);
    } else if (activeSectionIdx + 1 < sections.length) {
      handleSelectSection(activeSectionIdx + 1);
    }
  }, [activeQuestionIdx, activeSection, activeSectionIdx, goTo, sections.length]);

  const handleSaveAndNext = () => {
    if (!currentQuestion) return;
    const val = draft.trim();
    if (val) {
      setResponses((prev) => ({ ...prev, [currentQuestion.id]: val }));
      setStatuses((prev) => ({ ...prev, [currentQuestion.id]: 'answered' }));
    } else {
      setStatuses((prev) => ({ ...prev, [currentQuestion.id]: 'not_answered' }));
    }
    advanceNext();
  };

  const handleSaveAndMark = () => {
    if (!currentQuestion) return;
    const val = draft.trim();
    if (val) {
      setResponses((prev) => ({ ...prev, [currentQuestion.id]: val }));
      setStatuses((prev) => ({ ...prev, [currentQuestion.id]: 'answered_marked' }));
    } else {
      setStatuses((prev) => ({ ...prev, [currentQuestion.id]: 'marked' }));
    }
    advanceNext();
  };

  const handleMarkAndNext = () => {
    if (!currentQuestion) return;
    setStatuses((prev) => ({
      ...prev,
      [currentQuestion.id]: responses[currentQuestion.id] ? 'answered_marked' : 'marked',
    }));
    advanceNext();
  };

  const handleClearResponse = () => {
    if (!currentQuestion) return;
    setDraft('');
    setResponses((prev) => {
      const next = { ...prev };
      delete next[currentQuestion.id];
      return next;
    });
    setStatuses((prev) => ({ ...prev, [currentQuestion.id]: 'not_answered' }));
  };

  const handlePrev = () => {
    if (activeQuestionIdx > 0) {
      goTo(activeSectionIdx, activeQuestionIdx - 1);
    } else if (activeSectionIdx > 0) {
      const prevSec = sections[activeSectionIdx - 1];
      goTo(activeSectionIdx - 1, Math.max(0, prevSec.questions.length - 1));
    }
  };

  const handleNext = () => {
    advanceNext();
  };

  // Compute full scorecard
  const results = useMemo(() => {
    let score = 0;
    let maxScore = 0;
    let correct = 0;
    let incorrect = 0;
    let skipped = 0;
    const perSection: {
      id: string;
      label: string;
      total: number;
      correct: number;
      incorrect: number;
      skipped: number;
      score: number;
      maxScore: number;
    }[] = [];

    const itemResults: {
      sectionLabel: string;
      q: GeneratedQuestion;
      studentAnswer: string;
      result: AttemptResult;
      delta: number;
      status: CbtQuestionStatus;
    }[] = [];

    for (const sec of sections) {
      let sCorrect = 0;
      let sWrong = 0;
      let sSkip = 0;
      let sScore = 0;
      for (const q of sec.questions) {
        const st = statuses[q.id] ?? 'not_visited';
        // NTA rule: Answered & Answered+Marked count for evaluation!
        const countsForEval = st === 'answered' || st === 'answered_marked';
        const resp = countsForEval ? responses[q.id] ?? '' : '';
        const { result, delta } = gradeAnswer(
          q,
          resp,
          examSpec.correctMarks,
          examSpec.incorrectMarks,
          examSpec.numericalIncorrectMarks
        );
        maxScore += examSpec.correctMarks;
        score += delta;
        sScore += delta;
        if (result === 'correct') {
          correct += 1;
          sCorrect += 1;
        } else if (result === 'incorrect') {
          incorrect += 1;
          sWrong += 1;
        } else {
          skipped += 1;
          sSkip += 1;
        }
        itemResults.push({
          sectionLabel: sec.label,
          q,
          studentAnswer: resp,
          result,
          delta,
          status: st,
        });
      }
      perSection.push({
        id: sec.id,
        label: sec.label,
        total: sec.questions.length,
        correct: sCorrect,
        incorrect: sWrong,
        skipped: sSkip,
        score: sScore,
        maxScore: sec.questions.length * examSpec.correctMarks,
      });
    }

    const attempted = correct + incorrect;
    const accuracy = attempted > 0 ? Math.round((correct / attempted) * 100) : 0;
    return { score, maxScore, correct, incorrect, skipped, attempted, accuracy, perSection, itemResults };
  }, [examSpec, responses, sections, statuses]);

  const handleFinalizeSubmit = useCallback(async () => {
    if (submitted) return;
    commitTimeOnCurrent();
    setShowSubmitModal(false);
    setSubmitted(true);
    clearActiveCbt(profileRef.current.uid);

    const timeUsedSeconds = Math.max(1, totalDurationSeconds - remainingSeconds);
    recordCbtHistory(profileRef.current.uid, {
      id: `cbt_${Date.now()}`,
      presetId: config.preset.id,
      exam: config.preset.exam,
      title: config.preset.title,
      shiftLabel: config.preset.shiftLabel,
      year: config.preset.year,
      lengthLabel: config.lengthOption.label,
      score: results.score,
      maxScore: results.maxScore,
      correct: results.correct,
      incorrect: results.incorrect,
      unattempted: results.skipped,
      totalQuestions: allQuestions.length,
      accuracy: results.accuracy,
      timeUsedSeconds,
      completedAt: Date.now(),
    });

    // Best-effort sync to Firestore so streaks, analytics & leaderboard update automatically
    if (navigator.onLine && results.itemResults.length > 0) {
      setSyncing(true);
      try {
        const sessionId = await createPracticeSession(profileRef.current.uid, {
          exam: config.preset.exam,
          mode: 'timed',
          questionType: 'mixed',
          sourceMix: 'pyq',
          difficulty: 'exam',
          subject: '',
          chapter: '',
          topic: `${config.preset.title} CBT`,
          targetCount: results.itemResults.length,
          durationMinutes: config.lengthOption.durationMinutes,
        });
        let running = {
          answeredCount: 0,
          correctCount: 0,
          incorrectCount: 0,
          skippedCount: 0,
          score: 0,
          maxScore: 0,
        };
        for (const item of results.itemResults) {
          running = {
            answeredCount: running.answeredCount + (item.result === 'skipped' ? 0 : 1),
            correctCount: running.correctCount + (item.result === 'correct' ? 1 : 0),
            incorrectCount: running.incorrectCount + (item.result === 'incorrect' ? 1 : 0),
            skippedCount: running.skippedCount + (item.result === 'skipped' ? 1 : 0),
            score: running.score + item.delta,
            maxScore: running.maxScore + examSpec.correctMarks,
          };
          const { updatedProfile } = await recordQuestionAttempt({
            uid: profileRef.current.uid,
            sessionId,
            question: item.q,
            studentAnswer: item.studentAnswer,
            result: item.result,
            marksDelta: item.delta,
            maxMarksForQuestion: examSpec.correctMarks,
            timeSpentMs: timeSpentMs[item.q.id] ?? 15000,
            profile: profileRef.current,
            sessionCounters: running,
          });
          profileRef.current = updatedProfile;
          onProfileUpdated(updatedProfile);
        }
        await finalizePracticeSession(profileRef.current.uid, sessionId, running);
      } catch {
        // Local CBT scorecard & history are already saved
      } finally {
        setSyncing(false);
      }
    }
  }, [
    allQuestions.length,
    commitTimeOnCurrent,
    config,
    examSpec.correctMarks,
    onProfileUpdated,
    remainingSeconds,
    results,
    submitted,
    timeSpentMs,
    totalDurationSeconds,
  ]);

  // Countdown timer
  useEffect(() => {
    if (loadingInitial || submitted) return;
    const id = window.setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          void handleFinalizeSubmit();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [handleFinalizeSubmit, loadingInitial, submitted]);

  // Keyboard shortcuts for MCQs (1-4 or A-D)
  useEffect(() => {
    if (loadingInitial || submitted || !currentQuestion || currentQuestion.questionType !== 'mcq') return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA' || e.metaKey || e.ctrlKey) return;
      const map: Record<string, number> = { '1': 0, '2': 1, '3': 2, '4': 3, a: 0, b: 1, c: 2, d: 3 };
      const idx = map[e.key.toLowerCase()];
      if (idx !== undefined && currentQuestion.options[idx]) {
        setDraft(currentQuestion.options[idx]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [currentQuestion, loadingInitial, submitted]);

  const handleDownloadPaper = (includeAnswers: boolean) => {
    printCbtPaper({
      studentName: profile.displayName,
      title: `${config.preset.title} — ${config.preset.shiftLabel}`,
      subtitle: `${examSpec.name} · ${config.lengthOption.label} · ${config.lengthOption.durationMinutes} min`,
      includeAnswers,
      scoreSummary: includeAnswers
        ? `Score: ${results.score}/${results.maxScore} (${results.accuracy}% accuracy)`
        : undefined,
      sections: sections
        .filter((s) => s.questions.length > 0)
        .map((s) => ({
          label: s.label,
          questions: s.questions.map((q) => ({
            prompt: q.prompt,
            options: q.options,
            correctAnswer: q.correctAnswer,
            explanation: q.explanation,
            studentAnswer: responses[q.id] ?? '',
          })),
        })),
    });
  };

  // Initial loading screen
  if (loadingInitial) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
        <div className="bg-[#f28c28] text-white px-6 py-3 font-display font-bold text-sm tracking-wide">
          {config.preset.title.toUpperCase()} · {config.preset.shiftLabel}
        </div>
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-8 text-center space-y-4">
            <Loader2 className="w-8 h-8 animate-spin text-blue-700 mx-auto" />
            <div>
              <h1 className="font-display text-lg font-bold text-slate-900">
                Preparing CBT Exam Terminal
              </h1>
              <p className="text-sm text-slate-600 mt-1">
                Loading {config.sections[0]?.label} first — remaining sections load automatically in the background.
              </p>
            </div>
            <button
              onClick={() => onExit(false)}
              className="text-xs font-medium text-slate-500 hover:text-slate-900 underline"
            >
              Cancel and go back
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Post-Submit Scorecard & Solution Review
  if (submitted) {
    const filteredReview = results.itemResults.filter((item) =>
      reviewFilter === 'all' ? true : item.result === reviewFilter
    );
    const timeUsed = Math.max(1, totalDurationSeconds - remainingSeconds);
    return (
      <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex flex-col">
        <div className="bg-[#f28c28] text-white px-4 sm:px-8 py-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-display font-bold text-base">
              {config.preset.title} — Official CBT Scorecard
            </p>
            <p className="text-xs text-white/90">{config.preset.shiftLabel}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => handleDownloadPaper(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#1d6fa5] hover:bg-[#175a86] text-white rounded"
            >
              <Download className="w-3.5 h-3.5" />
              Download Result PDF
            </button>
            <button
              onClick={() => onExit(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white text-slate-900 hover:bg-slate-100 rounded"
            >
              Back to Tests
            </button>
          </div>
        </div>

        <main className="max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6 flex-1">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">Total Score</p>
              <p className="font-mono text-2xl font-bold text-slate-900 tabular-nums mt-1">
                {results.score} / {results.maxScore}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">Accuracy</p>
              <p className="font-mono text-2xl font-bold text-emerald-700 tabular-nums mt-1">
                {results.accuracy}%
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">Correct / Wrong</p>
              <p className="font-mono text-xl font-bold text-slate-900 tabular-nums mt-1">
                <span className="text-emerald-700">{results.correct}</span>
                <span className="mx-1.5 text-slate-400">/</span>
                <span className="text-red-700">{results.incorrect}</span>
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">Time Taken</p>
              <p className="font-mono text-xl font-bold text-slate-900 tabular-nums mt-1">
                {formatClock(timeUsed)}
              </p>
            </div>
          </div>

          {syncing && (
            <p className="text-xs text-blue-700 flex items-center gap-1.5">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Syncing your CBT score, streak, and XP to Leaderboard...
            </p>
          )}

          {/* Section Breakdown */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-200 font-display text-sm font-semibold text-slate-900">
              Subject-wise Breakdown
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                  <tr>
                    <th className="py-2.5 px-4">Section</th>
                    <th className="py-2.5 px-4 text-right">Questions</th>
                    <th className="py-2.5 px-4 text-right">Correct</th>
                    <th className="py-2.5 px-4 text-right">Wrong</th>
                    <th className="py-2.5 px-4 text-right">Unattempted</th>
                    <th className="py-2.5 px-4 text-right">Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {results.perSection.map((s) => (
                    <tr key={s.id}>
                      <td className="py-2.5 px-4 font-semibold text-slate-900">{s.label}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">{s.total}</td>
                      <td className="py-2.5 px-4 text-right font-mono text-emerald-700 tabular-nums">{s.correct}</td>
                      <td className="py-2.5 px-4 text-right font-mono text-red-700 tabular-nums">{s.incorrect}</td>
                      <td className="py-2.5 px-4 text-right font-mono text-slate-500 tabular-nums">{s.skipped}</td>
                      <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums">
                        {s.score}/{s.maxScore}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Solution Review */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-base font-semibold text-slate-900">
                Answer Key &amp; Step-by-Step Solutions
              </h2>
              <div className="flex gap-1.5 bg-slate-100 p-1 rounded-lg text-xs">
                {(['all', 'incorrect', 'correct', 'skipped'] as const).map((f) => (
                  <button
                    key={f}
                    onClick={() => setReviewFilter(f)}
                    className={`px-3 py-1 rounded-md capitalize font-medium ${
                      reviewFilter === f
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {f === 'skipped' ? 'Unattempted' : f}
                  </button>
                ))}
              </div>
            </div>

            {filteredReview.map((item, idx) => (
              <div
                key={item.q.id}
                className="bg-white border border-slate-200 rounded-xl p-5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-slate-600">
                    Q{idx + 1} · {item.sectionLabel} · <MathText text={item.q.chapter} />
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 font-semibold ${
                      item.result === 'correct'
                        ? 'text-emerald-700'
                        : item.result === 'incorrect'
                        ? 'text-red-700'
                        : 'text-slate-500'
                    }`}
                  >
                    {item.result === 'correct' ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : item.result === 'incorrect' ? (
                      <XCircle className="w-3.5 h-3.5" />
                    ) : null}
                    {item.result === 'correct'
                      ? `Correct (+${item.delta})`
                      : item.result === 'incorrect'
                      ? `Wrong (${item.delta})`
                      : 'Unattempted (0)'}
                  </span>
                </div>
                <div className="text-sm text-slate-900 leading-relaxed">
                  <MathText text={item.q.prompt} />
                </div>
                <div className="text-xs space-y-1 bg-slate-50 border border-slate-200 rounded-lg p-3">
                  <p className="text-emerald-700 font-semibold">
                    Correct Answer: <MathText text={item.q.correctAnswer} />
                    {item.studentAnswer && (
                      <span className="ml-3 text-slate-600 font-normal">
                        Your Answer: <MathText text={item.studentAnswer} />
                      </span>
                    )}
                  </p>
                  <p className="text-slate-700 leading-relaxed">
                    <MathText text={item.q.explanation} />
                  </p>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <a
              href={config.preset.portalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100"
            >
              Official {config.preset.portalName} Archive
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <button
              onClick={() => {
                setSubmitted(false);
                setResponses({});
                setDraft('');
                const resetSt: Record<string, CbtQuestionStatus> = {};
                if (sections[0]?.questions[0]) {
                  resetSt[sections[0].questions[0].id] = 'not_answered';
                }
                setStatuses(resetSt);
                setActiveSectionIdx(0);
                setActiveQuestionIdx(0);
                setRemainingSeconds(totalDurationSeconds);
                questionStartRef.current = Date.now();
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Re-attempt Paper
            </button>
          </div>
        </main>
      </div>
    );
  }

  const isLowTime = remainingSeconds < 300;
  const activeSecLoading = activeSection && loadingSectionIds[activeSection.id];
  const currentStatus = currentQuestion ? statuses[currentQuestion.id] ?? 'not_visited' : 'not_visited';

  return (
    <div className="min-h-screen bg-white text-slate-900 flex flex-col">
      {/* Top NTA-style Candidate Info Bar */}
      <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-full bg-emerald-600 text-white font-display font-extrabold text-sm flex items-center justify-center shrink-0">
            P
          </div>
          <div className="min-w-0">
            <p className="font-display text-sm sm:text-base font-extrabold text-[#1e3a8a] tracking-tight leading-tight">
              PRASHNA CBT SIMULATOR
            </p>
            <p className="text-[11px] font-semibold bg-emerald-600 text-white inline-block px-2 py-0.5 rounded-sm mt-0.5">
              Official Exam Pattern · {config.preset.year}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 sm:gap-4 shrink-0">
          <div className="hidden sm:flex items-center gap-2.5 text-xs">
            <div className="w-9 h-9 rounded border border-slate-300 bg-slate-100 flex items-center justify-center text-slate-500">
              <UserIcon className="w-5 h-5" />
            </div>
            <div className="leading-snug">
              <p className="text-slate-600">
                Candidate: <strong className="text-amber-600">{profile.displayName}</strong>
              </p>
              <p className="text-slate-600">
                Paper: <strong className="text-amber-600">{config.preset.title}</strong>
              </p>
              <p className="text-slate-600 flex items-center gap-1.5">
                Remaining Time:
                <span
                  className={`font-mono font-bold px-2 py-0.5 rounded text-white tabular-nums ${
                    isLowTime ? 'bg-red-600 animate-pulse' : 'bg-[#2563eb]'
                  }`}
                >
                  {formatClock(remainingSeconds)}
                </span>
              </p>
            </div>
          </div>

          <span
            className={`sm:hidden font-mono text-xs font-bold px-2.5 py-1 rounded text-white tabular-nums ${
              isLowTime ? 'bg-red-600 animate-pulse' : 'bg-[#2563eb]'
            }`}
          >
            {formatClock(remainingSeconds)}
          </span>

          <button
            type="button"
            onClick={() => onExit(false)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 border border-slate-300 rounded-md hover:bg-slate-50"
            title="Exit (progress is auto-saved)"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Exit</span>
          </button>
        </div>
      </header>

      {/* Signature Orange Subject Section Bar */}
      <div className="bg-[#f28c28] text-white px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-display font-bold text-xs sm:text-sm tracking-wide mr-1 uppercase">
            {examSpec.shortName}
          </span>
          {sections.map((sec, idx) => {
            const isActive = idx === activeSectionIdx;
            const isSecLoading = Boolean(loadingSectionIds[sec.id]);
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => handleSelectSection(idx)}
                className={`px-3 py-1.5 text-xs font-bold uppercase rounded-sm transition-colors inline-flex items-center gap-1.5 ${
                  isActive
                    ? 'bg-[#1d4ed8] text-white ring-2 ring-white'
                    : 'bg-[#1d6fa5] hover:bg-[#175a86] text-white'
                }`}
              >
                {sec.label}
                {isSecLoading && <Loader2 className="w-3 h-3 animate-spin" />}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleDownloadPaper(false)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold uppercase bg-[#1d6fa5] hover:bg-[#175a86] text-white rounded-sm"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Download Paper</span>
          </button>
          <span className="hidden md:inline-block px-2.5 py-1 text-[11px] font-medium bg-white text-slate-800 rounded-sm">
            English
          </span>
        </div>
      </div>

      {errorMsg && (
        <div className="bg-red-50 border-b border-red-200 px-6 py-2 text-xs text-red-700 flex items-center justify-between gap-3">
          <span className="flex items-center gap-1.5">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {errorMsg}
          </span>
          <button onClick={() => setErrorMsg('')} className="font-semibold underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Main Split Body: Question Canvas + Collapsible NTA Palette */}
      <div className="flex-1 flex min-h-0 relative">
        {/* Left Question Canvas */}
        <div className="flex-1 flex flex-col min-w-0 bg-white">
          <div
            ref={scrollAreaRef}
            className="flex-1 overflow-y-auto px-4 sm:px-8 py-5 space-y-5"
          >
            {activeSecLoading && (!activeSection || activeSection.questions.length === 0) ? (
              <div className="py-16 text-center space-y-3">
                <Loader2 className="w-7 h-7 animate-spin text-blue-700 mx-auto" />
                <p className="text-sm font-medium text-slate-700">
                  Loading {activeSection?.label} questions...
                </p>
              </div>
            ) : !currentQuestion ? (
              <div className="py-16 text-center space-y-3">
                <p className="text-sm text-slate-600">
                  This section has not finished loading yet.
                </p>
                <button
                  onClick={() => handleSelectSection(activeSectionIdx)}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded"
                >
                  Load {activeSection?.label}
                </button>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between gap-3 border-b-2 border-slate-200 pb-2.5">
                  <div>
                    <h2 className="font-display text-base sm:text-lg font-bold text-slate-900">
                      Question {activeQuestionIdx + 1}:
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      {currentQuestion.questionType === 'mcq' ? 'Single Choice MCQ' : 'Numerical Value'} ·{' '}
                      +{examSpec.correctMarks} /{' '}
                      {currentQuestion.questionType === 'numerical'
                        ? examSpec.numericalIncorrectMarks
                        : examSpec.incorrectMarks}{' '}
                      marks · <MathText text={currentQuestion.chapter} />
                      {cachedNotice ? ' · Instant Preset' : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label="Scroll to options"
                    onClick={() => {
                      if (!scrollAreaRef.current) return;
                      const el = scrollAreaRef.current;
                      const nearBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 40;
                      el.scrollTo({ top: nearBottom ? 0 : el.scrollHeight, behavior: 'smooth' });
                    }}
                    className="w-8 h-8 rounded-full bg-[#1d4ed8] hover:bg-[#1e40af] text-white flex items-center justify-center shrink-0"
                  >
                    {currentStatus === 'answered' ? (
                      <ArrowUp className="w-4 h-4" />
                    ) : (
                      <ArrowDown className="w-4 h-4" />
                    )}
                  </button>
                </div>

                {/* Stem */}
                <div className="text-[15px] sm:text-base text-slate-900 leading-[1.75] whitespace-pre-wrap max-w-4xl">
                  <MathText text={currentQuestion.prompt} />
                </div>

                {/* Options or Numerical Box */}
                {currentQuestion.questionType === 'mcq' ? (
                  <div className="space-y-3 max-w-3xl pt-1">
                    {currentQuestion.options.map((opt, idx) => {
                      const selected = draft.trim() === opt.trim();
                      return (
                        <label
                          key={idx}
                          className={`flex items-start gap-3 px-4 py-3 rounded-lg border cursor-pointer transition-colors ${
                            selected
                              ? 'border-blue-600 bg-blue-50/70'
                              : 'border-slate-200 hover:border-slate-300 bg-white'
                          }`}
                        >
                          <input
                            type="radio"
                            name={`cbt_q_${currentQuestion.id}`}
                            checked={selected}
                            onChange={() => setDraft(opt)}
                            className="mt-1 accent-blue-700"
                          />
                          <span className="font-semibold text-sm text-slate-700 shrink-0">
                            ({idx + 1})
                          </span>
                          <span className="text-sm sm:text-[15px] text-slate-900 leading-relaxed flex-1">
                            <MathText text={opt} />
                          </span>
                        </label>
                      );
                    })}
                  </div>
                ) : (
                  <div className="space-y-3 max-w-xs pt-2">
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        inputMode="decimal"
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        placeholder="Enter numerical value"
                        className="w-full px-3.5 py-2.5 font-mono text-base bg-white border-2 border-slate-300 rounded focus:outline-none focus:border-blue-600"
                      />
                      {currentQuestion.unit && (
                        <span className="text-xs font-mono text-slate-600 shrink-0">
                          {currentQuestion.unit}
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-5 gap-1.5">
                      {['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '.', '-', '⌫', 'CLR'].map((k) => (
                        <button
                          key={k}
                          type="button"
                          onClick={() => {
                            if (k === 'CLR') setDraft('');
                            else if (k === '⌫') setDraft((d) => d.slice(0, -1));
                            else if (k === '-') setDraft((d) => (d.startsWith('-') ? d.slice(1) : `-${d}`));
                            else if (k === '.' && draft.includes('.')) return;
                            else setDraft((d) => `${d}${k}`.slice(0, 18));
                          }}
                          className="py-1.5 text-xs font-mono font-semibold bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded"
                        >
                          {k}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* NTA Action Buttons Row */}
          <div className="border-t border-slate-200 bg-white px-4 sm:px-8 py-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!currentQuestion}
              onClick={handleSaveAndNext}
              className="px-4 py-2 text-xs font-bold uppercase tracking-wide text-white bg-[#4CAF50] hover:bg-[#43A047] disabled:opacity-40 rounded-sm"
            >
              Save &amp; Next
            </button>
            <button
              type="button"
              disabled={!currentQuestion}
              onClick={handleSaveAndMark}
              className="px-4 py-2 text-xs font-bold uppercase tracking-wide text-white bg-[#f0ad4e] hover:bg-[#ec971f] disabled:opacity-40 rounded-sm"
            >
              Save &amp; Mark for Review
            </button>
            <button
              type="button"
              disabled={!currentQuestion}
              onClick={handleClearResponse}
              className="px-4 py-2 text-xs font-bold uppercase tracking-wide text-slate-800 bg-white hover:bg-slate-50 border border-slate-300 disabled:opacity-40 rounded-sm"
            >
              Clear Response
            </button>
            <button
              type="button"
              disabled={!currentQuestion}
              onClick={handleMarkAndNext}
              className="px-4 py-2 text-xs font-bold uppercase tracking-wide text-white bg-[#286090] hover:bg-[#204d74] disabled:opacity-40 rounded-sm"
            >
              Mark for Review &amp; Next
            </button>
          </div>

          {/* Bottom Back / Next / Submit Strip */}
          <div className="border-t border-slate-200 bg-slate-50 px-4 sm:px-8 py-2.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={activeSectionIdx === 0 && activeQuestionIdx === 0}
                onClick={handlePrev}
                className="px-3.5 py-1.5 text-xs font-bold uppercase text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 disabled:opacity-40 rounded-sm"
              >
                &laquo; Back
              </button>
              <button
                type="button"
                onClick={handleNext}
                className="px-3.5 py-1.5 text-xs font-bold uppercase text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-sm"
              >
                Next &raquo;
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowSubmitModal(true)}
              className="px-5 py-1.5 text-xs font-bold uppercase tracking-wide text-white bg-[#4CAF50] hover:bg-[#388E3C] rounded-sm"
            >
              Submit
            </button>
          </div>
        </div>

        {/* Collapse Handle */}
        <button
          type="button"
          aria-label={paletteOpen ? 'Collapse question palette' : 'Expand question palette'}
          onClick={() => setPaletteOpen((p) => !p)}
          className="hidden md:flex items-center justify-center w-5 bg-slate-900 text-white hover:bg-slate-700 self-center h-14 rounded-l shrink-0"
        >
          {paletteOpen ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
        </button>

        {/* Right NTA Question Palette Sidebar */}
        {paletteOpen && (
          <aside className="hidden md:flex w-80 shrink-0 flex-col border-l border-slate-200 bg-white">
            {/* 5-State Legend */}
            <div className="p-4 border-b border-slate-200 grid grid-cols-2 gap-y-2.5 gap-x-2 text-[11px] text-slate-700">
              <div className="flex items-center gap-2">
                <span className="w-7 h-7 bg-slate-100 border border-slate-300 rounded-md font-mono font-bold flex items-center justify-center text-slate-800 shrink-0">
                  {statsCounts.notVisited}
                </span>
                <span>Not Visited</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-7 h-7 bg-[#ea580c] text-white rounded-t-xl rounded-b-md font-mono font-bold flex items-center justify-center shrink-0">
                  {statsCounts.notAnswered}
                </span>
                <span>Not Answered</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-7 h-7 bg-[#16a34a] text-white rounded-t-md rounded-b-xl font-mono font-bold flex items-center justify-center shrink-0">
                  {statsCounts.answered}
                </span>
                <span>Answered</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-7 h-7 bg-[#6d28d9] text-white rounded-full font-mono font-bold flex items-center justify-center shrink-0">
                  {statsCounts.marked}
                </span>
                <span>Marked for Review</span>
              </div>
              <div className="col-span-2 flex items-center gap-2 pt-0.5">
                <span className="relative w-7 h-7 bg-[#6d28d9] text-white rounded-full font-mono font-bold flex items-center justify-center shrink-0">
                  {statsCounts.answeredMarked}
                  <span className="w-2.5 h-2.5 rounded-full bg-[#22c55e] border border-white absolute -bottom-0.5 -right-0.5" />
                </span>
                <span className="leading-tight">
                  Answered &amp; Marked for Review (will be considered for evaluation)
                </span>
              </div>
            </div>

            {/* Active Section Palette Grid */}
            <div className="px-4 py-2.5 bg-blue-50/70 border-b border-slate-200 flex items-center justify-between text-xs font-bold text-blue-900">
              <span>{activeSection?.label}</span>
              <span className="font-mono text-[11px] text-blue-700">
                {activeSection?.questions.length ?? 0} Questions
              </span>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              <div className="grid grid-cols-5 gap-2">
                {activeSection?.questions.map((q, idx) => {
                  const st = statuses[q.id] ?? 'not_visited';
                  const isCurrent = idx === activeQuestionIdx;
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => goTo(activeSectionIdx, idx)}
                      className={`h-9 border font-mono text-xs font-bold flex items-center justify-center transition-transform hover:scale-105 ${paletteBadgeClass(
                        st,
                        isCurrent
                      )}`}
                    >
                      {String(idx + 1).padStart(2, '0')}
                      {st === 'answered_marked' && (
                        <span className="w-2.5 h-2.5 rounded-full bg-[#22c55e] border border-white absolute -bottom-0.5 -right-0.5" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </aside>
        )}
      </div>

      {/* Mobile Compact Question Jump Bar */}
      <div className="md:hidden border-t border-slate-200 bg-slate-50 px-3 py-2 flex items-center gap-1.5 overflow-x-auto">
        {activeSection?.questions.map((q, idx) => {
          const st = statuses[q.id] ?? 'not_visited';
          const isCurrent = idx === activeQuestionIdx;
          return (
            <button
              key={q.id}
              type="button"
              onClick={() => goTo(activeSectionIdx, idx)}
              className={`w-8 h-8 shrink-0 border font-mono text-[11px] font-bold flex items-center justify-center ${paletteBadgeClass(
                st,
                isCurrent
              )}`}
            >
              {String(idx + 1).padStart(2, '0')}
            </button>
          );
        })}
      </div>

      {/* Submit Confirmation Modal */}
      {showSubmitModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 shadow-xl space-y-4">
            <div>
              <h3 className="font-display text-lg font-bold text-slate-900">
                Submit Exam Paper?
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {config.preset.title} · Time remaining: {formatClock(remainingSeconds)}
              </p>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-2 px-3">Section</th>
                    <th className="py-2 px-2 text-right">Ans</th>
                    <th className="py-2 px-2 text-right">Ans+Mark</th>
                    <th className="py-2 px-2 text-right">Mark</th>
                    <th className="py-2 px-2 text-right">Not Ans</th>
                    <th className="py-2 px-2 text-right">Unvisited</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {sections.map((s) => {
                    let a = 0, am = 0, m = 0, na = 0, nv = 0;
                    for (const q of s.questions) {
                      const st = statuses[q.id] ?? 'not_visited';
                      if (st === 'answered') a += 1;
                      else if (st === 'answered_marked') am += 1;
                      else if (st === 'marked') m += 1;
                      else if (st === 'not_answered') na += 1;
                      else nv += 1;
                    }
                    return (
                      <tr key={s.id}>
                        <td className="py-2 px-3 font-semibold text-slate-900">{s.label}</td>
                        <td className="py-2 px-2 text-right font-mono text-emerald-700">{a}</td>
                        <td className="py-2 px-2 text-right font-mono text-purple-700">{am}</td>
                        <td className="py-2 px-2 text-right font-mono text-slate-600">{m}</td>
                        <td className="py-2 px-2 text-right font-mono text-orange-700">{na}</td>
                        <td className="py-2 px-2 text-right font-mono text-slate-400">{nv}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowSubmitModal(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                Resume Exam
              </button>
              <button
                type="button"
                onClick={() => void handleFinalizeSubmit()}
                className="px-5 py-2 text-xs font-bold text-white bg-[#4CAF50] hover:bg-[#388E3C] rounded-lg"
              >
                Confirm &amp; Submit
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
