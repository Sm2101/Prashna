import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Bookmark,
  CheckCircle2,
  ExternalLink,
  Flag,
  HelpCircle,
  Loader2,
  RotateCcw,
  Send,
  Timer,
  XCircle,
} from 'lucide-react';
import { getExamSpec } from '../data/examCatalog';
import { generateQuestionBatch, requestConceptExplanation } from '../lib/api';
import {
  createPracticeSession,
  finalizePracticeSession,
  recordQuestionAttempt,
  saveBookmark,
} from '../lib/db';
import type {
  AttemptResult,
  GeneratedQuestion,
  PracticeConfig,
  UserProfile,
} from '../types/exam';

interface PracticeArenaViewProps {
  profile: UserProfile;
  config: PracticeConfig;
  onExit: (refreshData: boolean) => void;
  onProfileUpdated: (next: UserProfile) => void;
}

interface QuestionAnswerState {
  draft: string;
  submitted: boolean;
  result?: AttemptResult;
  marksDelta?: number;
  timeSpentMs: number;
  flagged: boolean;
  bookmarked: boolean;
}

function gradeQuestion(
  question: GeneratedQuestion,
  answerRaw: string,
  correctMarks: number,
  incorrectMarks: number,
  numericalIncorrectMarks: number
): { result: AttemptResult; marksDelta: number } {
  const answer = answerRaw.trim();
  if (!answer) {
    return { result: 'skipped', marksDelta: 0 };
  }

  if (question.questionType === 'mcq') {
    const isCorrect =
      answer.toLowerCase() === question.correctAnswer.trim().toLowerCase();
    return {
      result: isCorrect ? 'correct' : 'incorrect',
      marksDelta: isCorrect ? correctMarks : incorrectMarks,
    };
  }

  const parsedStudent = Number(answer.replace(/,/g, ''));
  const parsedKey = Number(question.correctAnswer.replace(/,/g, ''));
  const tolerance = question.tolerance ?? 0.05;
  if (Number.isFinite(parsedStudent) && Number.isFinite(parsedKey)) {
    const isCorrect = Math.abs(parsedStudent - parsedKey) <= Math.max(tolerance, 1e-6);
    return {
      result: isCorrect ? 'correct' : 'incorrect',
      marksDelta: isCorrect ? correctMarks : numericalIncorrectMarks,
    };
  }

  const fallbackMatch =
    answer.toLowerCase() === question.correctAnswer.trim().toLowerCase();
  return {
    result: fallbackMatch ? 'correct' : 'incorrect',
    marksDelta: fallbackMatch ? correctMarks : numericalIncorrectMarks,
  };
}

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function PracticeArenaView({
  profile,
  config,
  onExit,
  onProfileUpdated,
}: PracticeArenaViewProps) {
  const examSpec = getExamSpec(config.exam);
  const isTimed = config.mode === 'timed';
  const isEndless = config.mode === 'endless';

  const [sessionId, setSessionId] = useState<string>('');
  const [questions, setQuestions] = useState<GeneratedQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, QuestionAnswerState>>({});
  const [currentIdx, setCurrentIdx] = useState(0);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [showHint, setShowHint] = useState(false);
  const [sessionCompleted, setSessionCompleted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState(
    isTimed ? Math.max(60, config.durationMinutes * 60) : 0
  );
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  // Concept mentor state
  const [mentorQuestion, setMentorQuestion] = useState('');
  const [mentorReply, setMentorReply] = useState('');
  const [mentorLoading, setMentorLoading] = useState(false);
  const [mentorError, setMentorError] = useState('');

  const questionStartRef = useRef<number>(Date.now());
  const profileRef = useRef<UserProfile>(profile);
  const countersRef = useRef({
    answeredCount: 0,
    correctCount: 0,
    incorrectCount: 0,
    skippedCount: 0,
    score: 0,
    maxScore: 0,
  });
  const prefetchingRef = useRef(false);
  const initializedRef = useRef(false);

  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  const loadInitialSession = useCallback(async () => {
    setLoadingInitial(true);
    setErrorMsg('');
    try {
      const initialCount = isEndless
        ? 5
        : Math.min(10, Math.max(1, config.targetCount));
      const [{ questions: batch }, createdId] = await Promise.all([
        generateQuestionBatch(config, initialCount, []),
        createPracticeSession(profileRef.current.uid, config),
      ]);
      setSessionId(createdId);
      setQuestions(batch);
      const initAnswers: Record<string, QuestionAnswerState> = {};
      for (const q of batch) {
        initAnswers[q.id] = {
          draft: '',
          submitted: false,
          timeSpentMs: 0,
          flagged: false,
          bookmarked: false,
        };
      }
      setAnswers(initAnswers);
      setCurrentIdx(0);
      questionStartRef.current = Date.now();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to start practice session.'
      );
    } finally {
      setLoadingInitial(false);
    }
  }, [config, isEndless]);

  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;
    void loadInitialSession();
  }, [loadInitialSession]);

  const fetchMoreQuestions = useCallback(async () => {
    if (prefetchingRef.current || loadingInitial) return;
    const remainingTarget = isEndless
      ? 5
      : Math.min(10, Math.max(0, config.targetCount - questions.length));
    if (remainingTarget <= 0) return;

    prefetchingRef.current = true;
    setLoadingMore(true);
    try {
      const excludePrompts = questions.map((q) => q.prompt);
      const { questions: nextBatch } = await generateQuestionBatch(
        config,
        remainingTarget,
        excludePrompts
      );
      setQuestions((prev) => [...prev, ...nextBatch]);
      setAnswers((prev) => {
        const copy = { ...prev };
        for (const q of nextBatch) {
          copy[q.id] = {
            draft: '',
            submitted: false,
            timeSpentMs: 0,
            flagged: false,
            bookmarked: false,
          };
        }
        return copy;
      });
    } catch (err) {
      if (questions.length - currentIdx <= 1) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Could not load the next batch of questions.'
        );
      }
    } finally {
      prefetchingRef.current = false;
      setLoadingMore(false);
    }
  }, [config, currentIdx, isEndless, loadingInitial, questions]);

  // Prefetch seamlessly for endless streams or multi-batch sessions
  useEffect(() => {
    if (loadingInitial || sessionCompleted || questions.length === 0) return;
    const needMore = isEndless
      ? questions.length - currentIdx <= 2
      : questions.length < config.targetCount && questions.length - currentIdx <= 2;
    if (needMore && !prefetchingRef.current) {
      void fetchMoreQuestions();
    }
  }, [currentIdx, fetchMoreQuestions, isEndless, loadingInitial, questions.length, sessionCompleted, config.targetCount]);

  // Timer tick
  const finishTimedTest = useCallback(async () => {
    if (!sessionId || submitting || sessionCompleted) return;
    setSubmitting(true);
    try {
      for (const q of questions) {
        const st = answers[q.id];
        if (st?.submitted) continue;
        const { result, marksDelta } = gradeQuestion(
          q,
          st?.draft ?? '',
          examSpec.correctMarks,
          examSpec.incorrectMarks,
          examSpec.numericalIncorrectMarks
        );
        const spent = st?.timeSpentMs || 15000;
        const nextCounters = {
          answeredCount: countersRef.current.answeredCount + (result === 'skipped' ? 0 : 1),
          correctCount: countersRef.current.correctCount + (result === 'correct' ? 1 : 0),
          incorrectCount: countersRef.current.incorrectCount + (result === 'incorrect' ? 1 : 0),
          skippedCount: countersRef.current.skippedCount + (result === 'skipped' ? 1 : 0),
          score: countersRef.current.score + marksDelta,
          maxScore: countersRef.current.maxScore + examSpec.correctMarks,
        };
        countersRef.current = nextCounters;

        const { updatedProfile } = await recordQuestionAttempt({
          uid: profileRef.current.uid,
          sessionId,
          question: q,
          studentAnswer: st?.draft ?? '',
          result,
          marksDelta,
          maxMarksForQuestion: examSpec.correctMarks,
          timeSpentMs: spent,
          profile: profileRef.current,
          sessionCounters: nextCounters,
        });
        profileRef.current = updatedProfile;
        onProfileUpdated(updatedProfile);

        setAnswers((prev) => ({
          ...prev,
          [q.id]: {
            ...(prev[q.id] ?? { draft: '', flagged: false, bookmarked: false, timeSpentMs: spent }),
            submitted: true,
            result,
            marksDelta,
          },
        }));
      }

      await finalizePracticeSession(profileRef.current.uid, sessionId, countersRef.current);
      setSessionCompleted(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to submit test.');
    } finally {
      setSubmitting(false);
    }
  }, [answers, examSpec, onProfileUpdated, questions, sessionCompleted, sessionId, submitting]);

  useEffect(() => {
    if (loadingInitial || sessionCompleted || questions.length === 0) return;
    const id = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1);
      if (isTimed) {
        setRemainingSeconds((r) => {
          if (r <= 1) {
            window.clearInterval(id);
            void finishTimedTest();
            return 0;
          }
          return r - 1;
        });
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [finishTimedTest, isTimed, loadingInitial, questions.length, sessionCompleted]);

  const currentQuestion = questions[currentIdx];
  const currentState = currentQuestion ? answers[currentQuestion.id] : undefined;

  const commitQuestionTime = (questionId: string) => {
    const delta = Math.max(0, Date.now() - questionStartRef.current);
    questionStartRef.current = Date.now();
    setAnswers((prev) => {
      const existing = prev[questionId];
      if (!existing) return prev;
      return {
        ...prev,
        [questionId]: { ...existing, timeSpentMs: existing.timeSpentMs + delta },
      };
    });
    return delta;
  };

  const navigateTo = (nextIdx: number) => {
    if (nextIdx < 0 || nextIdx >= questions.length) return;
    if (currentQuestion) {
      commitQuestionTime(currentQuestion.id);
    }
    setShowHint(false);
    setMentorQuestion('');
    setMentorReply('');
    setMentorError('');
    setCurrentIdx(nextIdx);
  };

  const handleSetDraft = (value: string) => {
    if (!currentQuestion || (!isTimed && currentState?.submitted)) return;
    setAnswers((prev) => ({
      ...prev,
      [currentQuestion.id]: {
        ...(prev[currentQuestion.id] ?? {
          draft: '',
          submitted: false,
          timeSpentMs: 0,
          flagged: false,
          bookmarked: false,
        }),
        draft: value,
      },
    }));
  };

  const handleToggleFlag = () => {
    if (!currentQuestion) return;
    setAnswers((prev) => ({
      ...prev,
      [currentQuestion.id]: {
        ...prev[currentQuestion.id],
        flagged: !prev[currentQuestion.id]?.flagged,
      },
    }));
  };

  const handleToggleBookmark = async () => {
    if (!currentQuestion) return;
    try {
      await saveBookmark(profile.uid, currentQuestion, 'manual', '');
      setAnswers((prev) => ({
        ...prev,
        [currentQuestion.id]: {
          ...prev[currentQuestion.id],
          bookmarked: true,
        },
      }));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save bookmark.');
    }
  };

  const handleCheckSingle = async (skip = false) => {
    if (!currentQuestion || !sessionId || submitting || currentState?.submitted) return;
    const delta = commitQuestionTime(currentQuestion.id);
    const totalSpent = (currentState?.timeSpentMs ?? 0) + delta;
    const studentAnswer = skip ? '' : currentState?.draft ?? '';
    const { result, marksDelta } = gradeQuestion(
      currentQuestion,
      studentAnswer,
      examSpec.correctMarks,
      examSpec.incorrectMarks,
      examSpec.numericalIncorrectMarks
    );

    const nextCounters = {
      answeredCount: countersRef.current.answeredCount + (result === 'skipped' ? 0 : 1),
      correctCount: countersRef.current.correctCount + (result === 'correct' ? 1 : 0),
      incorrectCount: countersRef.current.incorrectCount + (result === 'incorrect' ? 1 : 0),
      skippedCount: countersRef.current.skippedCount + (result === 'skipped' ? 1 : 0),
      score: countersRef.current.score + marksDelta,
      maxScore: countersRef.current.maxScore + examSpec.correctMarks,
    };

    setSubmitting(true);
    setErrorMsg('');
    try {
      const { updatedProfile } = await recordQuestionAttempt({
        uid: profileRef.current.uid,
        sessionId,
        question: currentQuestion,
        studentAnswer,
        result,
        marksDelta,
        maxMarksForQuestion: examSpec.correctMarks,
        timeSpentMs: totalSpent,
        profile: profileRef.current,
        sessionCounters: nextCounters,
      });

      countersRef.current = nextCounters;
      profileRef.current = updatedProfile;
      onProfileUpdated(updatedProfile);

      setAnswers((prev) => ({
        ...prev,
        [currentQuestion.id]: {
          ...prev[currentQuestion.id],
          draft: studentAnswer,
          submitted: true,
          result,
          marksDelta,
          timeSpentMs: totalSpent,
          bookmarked: result === 'incorrect' ? true : prev[currentQuestion.id].bookmarked,
        },
      }));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save your answer.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleEndSession = async () => {
    if (isTimed && !sessionCompleted) {
      await finishTimedTest();
      return;
    }
    if (sessionId && !sessionCompleted) {
      try {
        await finalizePracticeSession(profileRef.current.uid, sessionId, countersRef.current);
      } catch {
        // Proceed to summary even if already finalized
      }
    }
    setSessionCompleted(true);
  };

  const handleAskMentor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentQuestion || mentorLoading) return;
    setMentorLoading(true);
    setMentorError('');
    try {
      const reply = await requestConceptExplanation({
        exam: currentQuestion.exam,
        subject: currentQuestion.subject,
        chapter: currentQuestion.chapter,
        topic: currentQuestion.topic,
        prompt: currentQuestion.prompt,
        options: currentQuestion.options,
        correctAnswer: currentQuestion.correctAnswer,
        studentAnswer: currentState?.draft ?? '',
        followUp: mentorQuestion.trim(),
      });
      setMentorReply(reply);
    } catch (err) {
      setMentorError(err instanceof Error ? err.message : 'Could not fetch mentor response.');
    } finally {
      setMentorLoading(false);
    }
  };

  const handleAppendKeypad = (token: string) => {
    if (!currentQuestion || (!isTimed && currentState?.submitted)) return;
    const prev = currentState?.draft ?? '';
    if (token === 'clear') {
      handleSetDraft('');
    } else if (token === 'back') {
      handleSetDraft(prev.slice(0, -1));
    } else if (token === '-') {
      handleSetDraft(prev.startsWith('-') ? prev.slice(1) : `-${prev}`);
    } else if (token === '.' && prev.includes('.')) {
      return;
    } else {
      handleSetDraft(`${prev}${token}`.slice(0, 20));
    }
  };

  // Loading initial batch
  if (loadingInitial) {
    return (
      <div className="max-w-5xl mx-auto py-8">
        <button
          onClick={() => onExit(false)}
          className="inline-flex items-center gap-1.5 text-sm text-slate-600 hover:text-slate-900 mb-6"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </button>
        <div className="bg-white border border-slate-200 rounded-xl p-8 space-y-5">
          <div className="flex items-center gap-2.5 text-sm font-medium text-slate-700">
            <Loader2 className="w-4 h-4 animate-spin text-blue-700" />
            <span>
              {config.sourceMix === 'pyq'
                ? `Searching ${examSpec.name} archives & assembling questions...`
                : `Preparing ${examSpec.name} practice set...`}
            </span>
          </div>
          <div className="h-4 w-1/3 bg-slate-100 rounded skeleton-pulse" />
          <div className="h-20 w-full bg-slate-100 rounded skeleton-pulse" />
          <div className="grid sm:grid-cols-2 gap-3 pt-2">
            <div className="h-12 bg-slate-100 rounded-lg skeleton-pulse" />
            <div className="h-12 bg-slate-100 rounded-lg skeleton-pulse" />
            <div className="h-12 bg-slate-100 rounded-lg skeleton-pulse" />
            <div className="h-12 bg-slate-100 rounded-lg skeleton-pulse" />
          </div>
        </div>
      </div>
    );
  }

  // Initial error state
  if (questions.length === 0 && errorMsg) {
    return (
      <div className="max-w-xl mx-auto py-16">
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
          <AlertCircle className="w-8 h-8 text-red-600 mx-auto mb-3" />
          <h2 className="font-display text-lg font-semibold text-slate-900">
            Couldn’t load questions
          </h2>
          <p className="text-sm text-slate-600 mt-2">{errorMsg}</p>
          <div className="mt-6 flex items-center justify-center gap-3">
            <button
              onClick={() => onExit(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg"
            >
              Go back
            </button>
            <button
              onClick={() => void loadInitialSession()}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg"
            >
              <RotateCcw className="w-4 h-4" />
              Retry
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Session summary view
  if (sessionCompleted) {
    const c = countersRef.current;
    const attempted = c.correctCount + c.incorrectCount;
    const acc = attempted > 0 ? Math.round((c.correctCount / attempted) * 100) : 0;

    return (
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="bg-white border border-slate-200 rounded-xl p-8">
          <p className="text-xs text-slate-500 mb-1">
            {examSpec.name} · Session summary · {formatClock(elapsedSeconds)} elapsed
          </p>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Practice complete
          </h1>

          <div className="grid sm:grid-cols-4 gap-4 mt-6 pt-6 border-t border-slate-200">
            <div>
              <p className="text-xs text-slate-500">Score</p>
              <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1">
                {c.score} / {c.maxScore}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Accuracy</p>
              <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1">
                {acc}%
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Correct / Wrong</p>
              <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1">
                {c.correctCount} / {c.incorrectCount}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Skipped</p>
              <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1">
                {c.skippedCount}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-3 mt-8">
            <button
              onClick={() => onExit(true)}
              className="px-5 py-2.5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors"
            >
              Return to overview
            </button>
          </div>
        </div>

        {/* Review answers */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Question review
            </h2>
          </div>
          <div className="divide-y divide-slate-200">
            {questions.map((q, idx) => {
              const st = answers[q.id];
              const isCorrect = st?.result === 'correct';
              const isIncorrect = st?.result === 'incorrect';
              return (
                <div key={q.id} className="p-6 space-y-2">
                  <div className="flex items-center justify-between gap-4 text-xs">
                    <span className="text-slate-500">
                      Q{idx + 1} · {q.subject} · {q.chapter} · {q.questionType.toUpperCase()}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 font-medium ${
                        isCorrect
                          ? 'text-emerald-700'
                          : isIncorrect
                          ? 'text-red-700'
                          : 'text-slate-500'
                      }`}
                    >
                      {isCorrect ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : isIncorrect ? (
                        <XCircle className="w-3.5 h-3.5" />
                      ) : null}
                      {isCorrect ? 'Correct' : isIncorrect ? 'Incorrect' : 'Skipped'}
                      {typeof st?.marksDelta === 'number' && (
                        <span className="font-mono tabular-nums ml-1">
                          ({st.marksDelta > 0 ? `+${st.marksDelta}` : st.marksDelta})
                        </span>
                      )}
                    </span>
                  </div>
                  <p className="text-sm text-slate-900 leading-relaxed">{q.prompt}</p>
                  <p className="text-xs text-slate-600 font-mono">
                    Correct: {q.correctAnswer}
                    {q.unit ? ` ${q.unit}` : ''}
                    {st?.draft ? `  ·  Yours: ${st.draft}` : ''}
                  </p>
                  <p className="text-xs text-slate-600 leading-relaxed pt-1">{q.explanation}</p>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  const modeLabel =
    config.mode === 'timed'
      ? 'Timed Test'
      : config.mode === 'endless'
      ? 'Endless Stream'
      : config.mode === 'targeted'
      ? 'Weak-Area Drill'
      : 'Chapter Practice';

  return (
    <div className="max-w-6xl mx-auto space-y-5">
      {/* Compact Session Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div className="flex items-center gap-4 min-w-0">
          <button
            onClick={() => onExit(true)}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            Exit
          </button>
          <span className="text-slate-300">|</span>
          <p className="text-sm font-medium text-slate-900 truncate">
            {examSpec.shortName} · {modeLabel}
          </p>
        </div>

        <div className="flex items-center gap-4 shrink-0">
          <div className="flex items-center gap-1.5 font-mono text-sm font-semibold tabular-nums text-slate-800">
            <Timer className="w-4 h-4 text-slate-500" />
            {isTimed ? formatClock(remainingSeconds) : formatClock(elapsedSeconds)}
          </div>
          <button
            onClick={() => void handleEndSession()}
            disabled={submitting}
            className="px-4 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
          >
            {isTimed ? 'Submit test' : 'Finish session'}
          </button>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="px-4 py-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700 flex items-center justify-between gap-3"
        >
          <span>{errorMsg}</span>
          <button
            onClick={() => setErrorMsg('')}
            className="text-xs font-medium underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Two-zone Practice Stage */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left: Question Canvas */}
        <div className="lg:col-span-8 space-y-4">
          {currentQuestion && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
              {/* Quiet unboxed metadata line */}
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 pb-4 border-b border-slate-200">
                <span>
                  Question <strong className="font-mono text-slate-900">{currentIdx + 1}</strong>
                  {!isEndless && (
                    <span className="font-mono"> / {config.targetCount}</span>
                  )}
                  {' · '}
                  {currentQuestion.subject} · {currentQuestion.chapter} · {currentQuestion.topic}
                </span>
                <div className="flex items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={handleToggleFlag}
                    className={`inline-flex items-center gap-1 text-xs font-medium transition-colors ${
                      currentState?.flagged
                        ? 'text-amber-700'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <Flag className="w-3.5 h-3.5" />
                    {currentState?.flagged ? 'Flagged' : 'Review'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleToggleBookmark()}
                    className={`inline-flex items-center gap-1 text-xs font-medium transition-colors ${
                      currentState?.bookmarked
                        ? 'text-blue-700'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <Bookmark className="w-3.5 h-3.5" />
                    {currentState?.bookmarked ? 'Saved' : 'Save'}
                  </button>
                </div>
              </div>

              {/* Source & format line */}
              <p className="text-xs text-slate-500">
                {currentQuestion.questionType === 'mcq' ? 'Multiple Choice' : 'Numerical Value'}
                {' · '}
                {currentQuestion.sourceLabel}
                {' · '}
                <span className="capitalize">{currentQuestion.difficulty}</span>
              </p>

              {/* Question Prompt */}
              <p className="text-base sm:text-[17px] text-slate-900 leading-[1.68] whitespace-pre-wrap">
                {currentQuestion.prompt}
              </p>

              {/* Answer Input */}
              {currentQuestion.questionType === 'mcq' ? (
                <div className="space-y-2.5 pt-1">
                  {currentQuestion.options.map((opt, idx) => {
                    const letter = String.fromCharCode(65 + idx);
                    const isSelected = currentState?.draft === opt;
                    const isSubmitted = Boolean(currentState?.submitted);
                    const isKeyOption =
                      opt.trim().toLowerCase() ===
                      currentQuestion.correctAnswer.trim().toLowerCase();

                    let classes =
                      'border-slate-200 bg-white hover:border-slate-300 text-slate-800';
                    if (isSubmitted && !isTimed) {
                      if (isKeyOption) {
                        classes = 'border-emerald-600 bg-emerald-50 text-emerald-950';
                      } else if (isSelected && !isKeyOption) {
                        classes = 'border-red-500 bg-red-50 text-red-950';
                      }
                    } else if (isSelected) {
                      classes = 'border-blue-600 bg-blue-50/70 text-slate-900';
                    }

                    return (
                      <button
                        key={idx}
                        type="button"
                        disabled={!isTimed && isSubmitted}
                        onClick={() => handleSetDraft(opt)}
                        className={`w-full text-left px-4 py-3.5 rounded-lg border transition-colors flex items-start gap-3 ${classes}`}
                      >
                        <span className="font-mono text-xs font-semibold w-6 h-6 rounded border border-current/25 flex items-center justify-center shrink-0 mt-0.5">
                          {letter}
                        </span>
                        <span className="text-sm sm:text-[15px] leading-relaxed flex-1">{opt}</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-3 pt-1">
                  <div className="flex items-center gap-3">
                    <input
                      type="text"
                      inputMode="decimal"
                      disabled={!isTimed && Boolean(currentState?.submitted)}
                      value={currentState?.draft ?? ''}
                      onChange={(e) => handleSetDraft(e.target.value)}
                      placeholder="Enter numerical value"
                      className="flex-1 max-w-xs px-4 py-3 font-mono text-lg tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600 disabled:bg-slate-50"
                    />
                    {currentQuestion.unit && (
                      <span className="font-mono text-sm text-slate-600">
                        {currentQuestion.unit}
                      </span>
                    )}
                  </div>
                  {(!currentState?.submitted || isTimed) && (
                    <div className="flex flex-wrap gap-1.5 max-w-xs">
                      {['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '.', '-', 'back', 'clear'].map(
                        (key) => (
                          <button
                            key={key}
                            type="button"
                            onClick={() => handleAppendKeypad(key)}
                            className="px-3 py-1.5 text-xs font-mono bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-md transition-colors"
                          >
                            {key === 'back' ? '⌫' : key === 'clear' ? 'C' : key}
                          </button>
                        )
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Hint toggle */}
              {!currentState?.submitted && (
                <div>
                  <button
                    type="button"
                    onClick={() => setShowHint((h) => !h)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
                  >
                    <HelpCircle className="w-3.5 h-3.5" />
                    {showHint ? 'Hide hint' : 'Show hint'}
                  </button>
                  {showHint && (
                    <p className="mt-2 p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 leading-relaxed">
                      {currentQuestion.hint}
                    </p>
                  )}
                </div>
              )}

              {/* Action Bar */}
              <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={currentIdx === 0}
                    onClick={() => navigateTo(currentIdx - 1)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 disabled:opacity-40 rounded-lg transition-colors"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    Previous
                  </button>

                  {!isTimed && !currentState?.submitted && (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void handleCheckSingle(true)}
                      className="px-3.5 py-2 text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors"
                    >
                      Skip
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2.5">
                  {!isTimed && !currentState?.submitted ? (
                    <button
                      type="button"
                      disabled={submitting || !(currentState?.draft ?? '').trim()}
                      onClick={() => void handleCheckSingle(false)}
                      className="px-5 py-2 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
                    >
                      {submitting ? 'Checking...' : 'Check answer'}
                    </button>
                  ) : currentIdx < questions.length - 1 ? (
                    <button
                      type="button"
                      onClick={() => navigateTo(currentIdx + 1)}
                      className="inline-flex items-center gap-1.5 px-5 py-2 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap"
                    >
                      Next question
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  ) : loadingMore ? (
                    <span className="inline-flex items-center gap-2 text-xs text-slate-500">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Loading next batch...
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleEndSession()}
                      className="px-5 py-2 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap"
                    >
                      {isTimed ? 'Submit test' : 'View summary'}
                    </button>
                  )}
                </div>
              </div>

              {/* Instant Solution Panel */}
              {!isTimed && currentState?.submitted && (
                <div className="pt-5 border-t border-slate-200 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div
                      className={`inline-flex items-center gap-1.5 text-sm font-semibold ${
                        currentState.result === 'correct'
                          ? 'text-emerald-700'
                          : currentState.result === 'incorrect'
                          ? 'text-red-700'
                          : 'text-slate-600'
                      }`}
                    >
                      {currentState.result === 'correct' ? (
                        <CheckCircle2 className="w-4 h-4" />
                      ) : currentState.result === 'incorrect' ? (
                        <XCircle className="w-4 h-4" />
                      ) : null}
                      {currentState.result === 'correct'
                        ? 'Correct'
                        : currentState.result === 'incorrect'
                        ? 'Incorrect — saved to notebook'
                        : 'Skipped'}
                      <span className="font-mono text-xs tabular-nums ml-1">
                        ({(currentState.marksDelta ?? 0) > 0 ? `+${currentState.marksDelta}` : currentState.marksDelta} marks)
                      </span>
                    </div>

                    <span className="font-mono text-xs text-slate-600">
                      Answer: {currentQuestion.correctAnswer}
                      {currentQuestion.unit ? ` ${currentQuestion.unit}` : ''}
                    </span>
                  </div>

                  <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
                    {currentQuestion.explanation}
                  </p>

                  {currentQuestion.citationUrl && (
                    <a
                      href={currentQuestion.citationUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:underline"
                    >
                      Reference: {currentQuestion.citationTitle || currentQuestion.citationUrl}
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}

                  {/* On-demand deeper walkthrough */}
                  <div className="pt-3 border-t border-slate-100 space-y-3">
                    <form onSubmit={(e) => void handleAskMentor(e)} className="flex gap-2">
                      <input
                        type="text"
                        value={mentorQuestion}
                        onChange={(e) => setMentorQuestion(e.target.value)}
                        maxLength={300}
                        placeholder="Ask for a shortcut or clarify a step..."
                        className="flex-1 px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                      />
                      <button
                        type="submit"
                        disabled={mentorLoading}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-lg whitespace-nowrap"
                      >
                        {mentorLoading ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Send className="w-3.5 h-3.5" />
                        )}
                        Explain
                      </button>
                    </form>
                    {mentorError && <p className="text-xs text-red-700">{mentorError}</p>}
                    {mentorReply && (
                      <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 leading-relaxed whitespace-pre-wrap">
                        {mentorReply}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Rail: Score, Marking & Palette */}
        <aside className="lg:col-span-4 space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Marking scheme</span>
              <span className="font-mono text-slate-800">{examSpec.markingSummary}</span>
            </div>

            {!isTimed && (
              <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-200 text-center">
                <div>
                  <p className="font-mono text-lg font-semibold text-slate-900 tabular-nums">
                    {countersRef.current.score}
                  </p>
                  <p className="text-[11px] text-slate-500">Score</p>
                </div>
                <div>
                  <p className="font-mono text-lg font-semibold text-emerald-700 tabular-nums">
                    {countersRef.current.correctCount}
                  </p>
                  <p className="text-[11px] text-slate-500">Correct</p>
                </div>
                <div>
                  <p className="font-mono text-lg font-semibold text-red-700 tabular-nums">
                    {countersRef.current.incorrectCount}
                  </p>
                  <p className="text-[11px] text-slate-500">Wrong</p>
                </div>
              </div>
            )}

            <div className="pt-3 border-t border-slate-200">
              <div className="flex items-center justify-between mb-3">
                <p className="text-xs font-medium text-slate-700">Question palette</p>
                {loadingMore && (
                  <span className="text-[11px] text-slate-500 inline-flex items-center gap-1">
                    <Loader2 className="w-3 h-3 animate-spin" />
                    Adding more
                  </span>
                )}
              </div>

              <div className="grid grid-cols-5 gap-2">
                {questions.map((q, idx) => {
                  const st = answers[q.id];
                  const isCurrent = idx === currentIdx;
                  let paletteStyle = 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50';
                  if (st?.submitted && !isTimed) {
                    if (st.result === 'correct') {
                      paletteStyle = 'bg-emerald-50 border-emerald-500 text-emerald-800';
                    } else if (st.result === 'incorrect') {
                      paletteStyle = 'bg-red-50 border-red-400 text-red-800';
                    } else {
                      paletteStyle = 'bg-slate-100 border-slate-300 text-slate-600';
                    }
                  } else if (st?.flagged) {
                    paletteStyle = 'bg-amber-50 border-amber-400 text-amber-900';
                  } else if ((st?.draft ?? '').trim().length > 0) {
                    paletteStyle = 'bg-blue-50 border-blue-500 text-blue-800';
                  }

                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => navigateTo(idx)}
                      className={`h-9 rounded-md border font-mono text-xs font-medium tabular-nums transition-colors ${paletteStyle} ${
                        isCurrent ? 'ring-2 ring-blue-700 ring-offset-1' : ''
                      }`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500">
                <span>Blue: Answered</span>
                <span>Amber: Flagged</span>
                {!isTimed && (
                  <>
                    <span>Green: Correct</span>
                    <span>Red: Wrong</span>
                  </>
                )}
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
