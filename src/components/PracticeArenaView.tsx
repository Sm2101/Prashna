import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Bookmark,
  CheckCircle2,
  Download,
  ExternalLink,
  Flag,
  HelpCircle,
  Loader2,
  MessageSquarePlus,
  RotateCcw,
  Send,
  Share2,
  Timer,
  WifiOff,
  XCircle,
} from 'lucide-react';
import { getDepartmentForExam, getExamSpec } from '../data/examCatalog';
import { generateQuestionBatch, requestConceptExplanation } from '../lib/api';
import {
  createPracticeSession,
  finalizePracticeSession,
  recordQuestionAttempt,
  saveBookmark,
} from '../lib/db';
import { saveQuestionsToOfflinePack } from '../lib/offlinePack';
import { submitChallengeResult } from '../lib/socialDb';
import {
  clearSavedSession,
  loadSavedSession,
  saveActiveSession,
  type SavedAnswerState,
} from '../lib/resumeSession';
import { MathText } from './MathText';
import { QuestionDiagram } from './QuestionDiagram';
import { ShareScoreCardModal } from './ShareScoreCardModal';
import { StudyLoader } from './StudyLoader';
import type {
  AttemptResult,
  CommunityDraft,
  GeneratedQuestion,
  PracticeConfig,
  UserProfile,
} from '../types/exam';

interface PracticeArenaViewProps {
  profile: UserProfile;
  config: PracticeConfig;
  onExit: (refreshData: boolean) => void;
  onProfileUpdated: (next: UserProfile) => void;
  onAskInCommunity?: (draft: CommunityDraft) => void;
}

type QuestionAnswerState = SavedAnswerState;

function cleanSourceLabel(raw?: string): string {
  if (!raw) return 'Exam Practice';
  const cleaned = raw
    .replace(/\bquestion\s*type\s*=\s*["']?[^"'\s)]+["']?/gi, '')
    .replace(/\bsourceType\s*=\s*["']?[^"'\s)]+["']?/gi, '')
    .replace(/\(\s*\)/g, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([,.)])/g, '$1')
    .trim();
  return cleaned || 'Exam Practice';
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
  onAskInCommunity,
}: PracticeArenaViewProps) {
  const examSpec = getExamSpec(config.exam);
  const isTimed = config.mode === 'timed';
  const isEndless = config.mode === 'endless';
  const isPreset = Boolean(config.presetQuestions && config.presetQuestions.length > 0);
  const shouldAutoSave = !config.isOfflinePack && !config.isMistakeRetry;

  const [sessionId, setSessionId] = useState<string>('');
  const [questions, setQuestions] = useState<GeneratedQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, QuestionAnswerState>>({});
  const [currentIdx, setCurrentIdx] = useState(0);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [loadPercent, setLoadPercent] = useState(14);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [showHint, setShowHint] = useState(false);
  const [sessionCompleted, setSessionCompleted] = useState(false);
  const [shareScoreOpen, setShareScoreOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [offlineSavedLabel, setOfflineSavedLabel] = useState('');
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
  const initialPrefetchDoneRef = useRef(false);
  const sessionPromiseRef = useRef<Promise<string> | null>(null);

  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  const loadInitialSession = useCallback(async () => {
    setLoadingInitial(true);
    setLoadPercent(16);
    setErrorMsg('');
    const ticker = window.setInterval(() => {
      setLoadPercent((p) => (p < 88 ? p + 6 : p));
    }, 650);
    try {
      // 1. Resume saved session instantly
      if (config.resumeSession) {
        const saved = loadSavedSession(profileRef.current.uid);
        if (saved && saved.questions.length > 0) {
          setSessionId(saved.sessionId);
          setQuestions(saved.questions);
          setAnswers(saved.answers);
          setCurrentIdx(Math.min(saved.currentIdx, saved.questions.length - 1));
          setElapsedSeconds(saved.elapsedSeconds);
          setRemainingSeconds(saved.remainingSeconds);
          countersRef.current = saved.counters;
          questionStartRef.current = Date.now();
          initialPrefetchDoneRef.current = false;
          setLoadingInitial(false);
          return;
        }
      }

      // 2. Instant preset questions (Mistake Retry or Offline Question Pack)
      if (config.presetQuestions && config.presetQuestions.length > 0) {
        const batch = config.presetQuestions;
        let createdId = '';
        if (!config.isOfflinePack && navigator.onLine) {
          try {
            createdId = await createPracticeSession(profileRef.current.uid, config);
          } catch {
            createdId = '';
          }
        }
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
        initialPrefetchDoneRef.current = true;
        setLoadingInitial(false);
        return;
      }

      // 3. Near-instant start: fetch Question 1 first (minimal-thinking fast model) without blocking on Firestore
      const sessPromise = navigator.onLine
        ? createPracticeSession(profileRef.current.uid, config).catch(() => '')
        : Promise.resolve('');
      sessionPromiseRef.current = sessPromise;
      void sessPromise.then((id) => {
        if (id) setSessionId(id);
      });

      const { questions: batch } = await generateQuestionBatch(config, 1, [], true);

      saveQuestionsToOfflinePack(config.exam, batch);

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
      initialPrefetchDoneRef.current = false;
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to start practice session.'
      );
    } finally {
      window.clearInterval(ticker);
      setLoadPercent(100);
      setLoadingInitial(false);
    }
  }, [config]);

  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;
    void loadInitialSession();
  }, [loadInitialSession]);

  const fetchMoreQuestions = useCallback(async () => {
    if (isPreset || prefetchingRef.current || loadingInitial) return;
    const remainingTarget = isEndless
      ? 5
      : Math.min(8, Math.max(0, config.targetCount - questions.length));
    if (remainingTarget <= 0) return;

    prefetchingRef.current = true;
    setLoadingMore(true);
    try {
      const excludePrompts = questions.map((q) => q.prompt);
      const { questions: nextBatch } = await generateQuestionBatch(
        config,
        remainingTarget,
        excludePrompts,
        false
      );
      saveQuestionsToOfflinePack(config.exam, nextBatch);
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
  }, [config, currentIdx, isEndless, isPreset, loadingInitial, questions]);

  // Immediate background prefetch after fastStart + ongoing stream prefetch
  useEffect(() => {
    if (isPreset || loadingInitial || sessionCompleted || questions.length === 0) return;
    const shouldKickOffRemaining =
      !initialPrefetchDoneRef.current &&
      (isEndless || questions.length < config.targetCount);
    const needMore = isEndless
      ? questions.length - currentIdx <= 2
      : questions.length < config.targetCount && questions.length - currentIdx <= 3;

    if ((shouldKickOffRemaining || needMore) && !prefetchingRef.current) {
      initialPrefetchDoneRef.current = true;
      void fetchMoreQuestions();
    }
  }, [
    config.targetCount,
    currentIdx,
    fetchMoreQuestions,
    isEndless,
    isPreset,
    loadingInitial,
    questions.length,
    sessionCompleted,
  ]);

  // Auto-save unfinished session to localStorage for instant Resume
  useEffect(() => {
    if (!shouldAutoSave || loadingInitial || sessionCompleted || questions.length === 0) return;
    saveActiveSession({
      version: 1,
      uid: profileRef.current.uid,
      savedAt: Date.now(),
      sessionId,
      config: { ...config, resumeSession: false },
      questions,
      answers,
      currentIdx,
      elapsedSeconds,
      remainingSeconds,
      counters: countersRef.current,
    });
  }, [
    answers,
    config,
    currentIdx,
    elapsedSeconds,
    loadingInitial,
    questions,
    remainingSeconds,
    sessionCompleted,
    sessionId,
    shouldAutoSave,
  ]);

  // Timer tick
  const finishTimedTest = useCallback(async () => {
    if (submitting || sessionCompleted) return;
    setSubmitting(true);
    try {
      const effectiveSessionId =
        sessionId || (sessionPromiseRef.current ? await sessionPromiseRef.current : '');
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

        if (effectiveSessionId && navigator.onLine && !config.isOfflinePack) {
          const { updatedProfile } = await recordQuestionAttempt({
            uid: profileRef.current.uid,
            sessionId: effectiveSessionId,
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
        }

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

      if (effectiveSessionId && navigator.onLine && !config.isOfflinePack) {
        await finalizePracticeSession(profileRef.current.uid, effectiveSessionId, countersRef.current);
      }
      if (config.challengeId && navigator.onLine) {
        await submitChallengeResult(
          config.challengeId,
          profileRef.current.uid,
          countersRef.current.score,
          countersRef.current.correctCount
        ).catch(() => {});
      }
      if (shouldAutoSave) clearSavedSession(profileRef.current.uid);
      setSessionCompleted(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to submit test.');
    } finally {
      setSubmitting(false);
    }
  }, [
    answers,
    config.challengeId,
    config.isOfflinePack,
    examSpec,
    onProfileUpdated,
    questions,
    sessionCompleted,
    sessionId,
    shouldAutoSave,
    submitting,
  ]);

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

  const navigateTo = useCallback(
    (nextIdx: number) => {
      if (nextIdx < 0 || nextIdx >= questions.length) return;
      if (currentQuestion) {
        const delta = Math.max(0, Date.now() - questionStartRef.current);
        questionStartRef.current = Date.now();
        setAnswers((prev) => {
          const existing = prev[currentQuestion.id];
          if (!existing) return prev;
          return {
            ...prev,
            [currentQuestion.id]: { ...existing, timeSpentMs: existing.timeSpentMs + delta },
          };
        });
      }
      setShowHint(false);
      setMentorQuestion('');
      setMentorReply('');
      setMentorError('');
      setCurrentIdx(nextIdx);
    },
    [currentQuestion, questions.length]
  );

  const handleSetDraft = useCallback(
    (value: string) => {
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
    },
    [currentQuestion, currentState?.submitted, isTimed]
  );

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
    if (!navigator.onLine) {
      setErrorMsg('You are offline — reconnect to sync bookmarks to your notebook.');
      return;
    }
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

  const handleSaveOfflinePack = () => {
    if (questions.length === 0) return;
    const total = saveQuestionsToOfflinePack(config.exam, questions);
    setOfflineSavedLabel(`Saved (${total} cached)`);
    window.setTimeout(() => setOfflineSavedLabel(''), 2500);
  };

  const handleAskCommunityForQuestion = (q: GeneratedQuestion, studentAns = '') => {
    if (!onAskInCommunity) return;
    const optText =
      q.options.length > 0
        ? `\n${q.options.map((o, i) => `${String.fromCharCode(65 + i)}) ${o}`).join('\n')}`
        : '';
    const extra = studentAns ? `\n\nMy attempt: ${studentAns}` : '';
    onAskInCommunity({
      department: getDepartmentForExam(q.exam),
      category: 'doubt',
      subject: q.subject,
      body: `Need help with this ${examSpec.shortName} question (${q.chapter} — ${q.topic}):\n\n${q.prompt}${optText}${extra}`,
    });
  };

  const handleCheckSingle = useCallback(
    async (skip = false) => {
      if (!currentQuestion || submitting || currentState?.submitted) return;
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
        const effectiveSessionId =
          sessionId || (sessionPromiseRef.current ? await sessionPromiseRef.current : '');
        if (effectiveSessionId && navigator.onLine && !config.isOfflinePack) {
          const { updatedProfile } = await recordQuestionAttempt({
            uid: profileRef.current.uid,
            sessionId: effectiveSessionId,
            question: currentQuestion,
            studentAnswer,
            result,
            marksDelta,
            maxMarksForQuestion: examSpec.correctMarks,
            timeSpentMs: totalSpent,
            profile: profileRef.current,
            sessionCounters: nextCounters,
          });
          profileRef.current = updatedProfile;
          onProfileUpdated(updatedProfile);
        }

        countersRef.current = nextCounters;

        setAnswers((prev) => ({
          ...prev,
          [currentQuestion.id]: {
            ...prev[currentQuestion.id],
            draft: studentAnswer,
            submitted: true,
            result,
            marksDelta,
            timeSpentMs: totalSpent,
            bookmarked:
              result === 'incorrect' && !config.isOfflinePack
                ? true
                : prev[currentQuestion.id]?.bookmarked ?? false,
          },
        }));
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to save your answer.');
      } finally {
        setSubmitting(false);
      }
    },
    [
      config.isOfflinePack,
      currentQuestion,
      currentState?.draft,
      currentState?.submitted,
      currentState?.timeSpentMs,
      examSpec.correctMarks,
      examSpec.incorrectMarks,
      examSpec.numericalIncorrectMarks,
      onProfileUpdated,
      sessionId,
      submitting,
    ]
  );

  const handleEndSession = useCallback(async () => {
    if (isTimed && !sessionCompleted) {
      await finishTimedTest();
      return;
    }
    const effectiveSessionId =
      sessionId || (sessionPromiseRef.current ? await sessionPromiseRef.current : '');
    if (effectiveSessionId && !sessionCompleted && navigator.onLine && !config.isOfflinePack) {
      try {
        await finalizePracticeSession(profileRef.current.uid, effectiveSessionId, countersRef.current);
      } catch {
        // Proceed to summary even if already finalized
      }
    }
    if (config.challengeId && !sessionCompleted && navigator.onLine) {
      await submitChallengeResult(
        config.challengeId,
        profileRef.current.uid,
        countersRef.current.score,
        countersRef.current.correctCount
      ).catch(() => {});
    }
    if (shouldAutoSave) clearSavedSession(profileRef.current.uid);
    setSessionCompleted(true);
  }, [config.challengeId, config.isOfflinePack, finishTimedTest, isTimed, sessionCompleted, sessionId, shouldAutoSave]);

  // Keyboard shortcuts: A/B/C/D select option, H toggles hint, Enter checks/moves next
  useEffect(() => {
    if (loadingInitial || sessionCompleted || !currentQuestion) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName ?? '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
        return;
      }

      const key = e.key.toLowerCase();
      if (
        currentQuestion.questionType === 'mcq' &&
        (key === 'a' || key === 'b' || key === 'c' || key === 'd') &&
        (isTimed || !currentState?.submitted)
      ) {
        const optionIdx = key.charCodeAt(0) - 97;
        const opt = currentQuestion.options[optionIdx];
        if (opt !== undefined) {
          e.preventDefault();
          handleSetDraft(opt);
        }
        return;
      }

      if (key === 'h' && !currentState?.submitted) {
        e.preventDefault();
        setShowHint((h) => !h);
        return;
      }

      if (key === 'enter') {
        e.preventDefault();
        if (!isTimed && !currentState?.submitted) {
          if ((currentState?.draft ?? '').trim() && !submitting) {
            void handleCheckSingle(false);
          }
        } else if (currentIdx < questions.length - 1) {
          navigateTo(currentIdx + 1);
        } else if (!loadingMore) {
          void handleEndSession();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    currentIdx,
    currentQuestion,
    currentState?.draft,
    currentState?.submitted,
    handleCheckSingle,
    handleEndSession,
    handleSetDraft,
    isTimed,
    loadingInitial,
    loadingMore,
    navigateTo,
    questions.length,
    sessionCompleted,
    submitting,
  ]);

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

  // Loading initial batch with animated StudyLoader
  if (loadingInitial) {
    return (
      <StudyLoader
        mode="practice"
        percent={loadPercent}
        title={`Setting up ${examSpec.shortName} practice`}
        subtitle="Calibrating questions to your selected chapters, format & difficulty..."
        cancelLabel="Back"
        onCancel={() => onExit(false)}
      />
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
            {examSpec.name} ·{' '}
            {config.isMistakeRetry
              ? 'Mistake Retry'
              : config.isOfflinePack
              ? 'Offline Pack'
              : 'Session summary'}{' '}
            · {formatClock(elapsedSeconds)} elapsed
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
            <button
              type="button"
              onClick={() => setShareScoreOpen(true)}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors"
            >
              <Share2 className="w-4 h-4" />
              Share score card
            </button>
          </div>
          {shareScoreOpen && (
            <ShareScoreCardModal
              data={{
                createdBy: profile.uid,
                creatorName: profile.displayName,
                creatorUsername: profile.username,
                exam: config.exam,
                title:
                  config.chapter && config.chapter !== 'All Chapters'
                    ? `${config.subject} · ${config.chapter}`
                    : `${config.subject || examSpec.shortName} Practice`,
                mode: 'practice',
                score: c.score,
                maxScore: Math.max(1, c.maxScore),
                accuracy: acc,
                correct: c.correctCount,
                incorrect: c.incorrectCount,
                skipped: c.skippedCount,
                durationSeconds: elapsedSeconds,
              }}
              onClose={() => setShareScoreOpen(false)}
            />
          )}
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
                  <p className="text-sm text-slate-900 leading-relaxed">
                    <MathText text={q.prompt} />
                  </p>
                  <p className="text-xs text-slate-600 font-mono">
                    Correct: <MathText text={q.correctAnswer} />
                    {q.unit ? ` ${q.unit}` : ''}
                    {st?.draft ? `  ·  Yours: ${st.draft}` : ''}
                  </p>
                  <p className="text-xs text-slate-600 leading-relaxed pt-1">
                    <MathText text={q.explanation} />
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  const modeLabel = config.isMistakeRetry
    ? 'Mistake Retry'
    : config.isOfflinePack
    ? 'Offline Pack'
    : config.mode === 'timed'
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
          <p className="text-sm font-medium text-slate-900 truncate flex items-center gap-2">
            {config.isOfflinePack && <WifiOff className="w-3.5 h-3.5 text-amber-600 shrink-0" />}
            <span>
              {examSpec.shortName} · {modeLabel}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {!config.isOfflinePack && (
            <button
              type="button"
              onClick={handleSaveOfflinePack}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              {offlineSavedLabel || 'Save offline'}
            </button>
          )}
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
                    <span className="font-mono">
                      {' '}
                      / {isPreset ? questions.length : config.targetCount}
                    </span>
                  )}
                  {' · '}
                  {currentQuestion.subject} · {currentQuestion.chapter} · {currentQuestion.topic}
                </span>
                <div className="flex items-center gap-3 shrink-0">
                  {onAskInCommunity && (
                    <button
                      type="button"
                      onClick={() =>
                        handleAskCommunityForQuestion(currentQuestion, currentState?.draft ?? '')
                      }
                      className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-blue-700 transition-colors"
                    >
                      <MessageSquarePlus className="w-3.5 h-3.5" />
                      Ask
                    </button>
                  )}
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
                {cleanSourceLabel(currentQuestion.sourceLabel)}
                {' · '}
                <span className="capitalize">{currentQuestion.difficulty}</span>
              </p>

              {/* Question Prompt */}
              <div className="text-base sm:text-[17px] text-slate-900 leading-[1.68] whitespace-pre-wrap">
                <MathText text={currentQuestion.prompt} />
              </div>

              {/* Optional Diagram / Graph / Chemical Structure */}
              {currentQuestion.diagram?.svg && (
                <div className="pt-1">
                  <QuestionDiagram diagram={currentQuestion.diagram} />
                </div>
              )}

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
                        <span className="text-sm sm:text-[15px] leading-relaxed flex-1">
                          <MathText text={opt} />
                        </span>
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
                    <span className="text-[11px] font-mono text-slate-400">(H)</span>
                  </button>
                  {showHint && (
                    <div className="mt-2 p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 leading-relaxed">
                      <MathText text={currentQuestion.hint} />
                    </div>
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

              {/* Subtle keyboard shortcut line */}
              <p className="hidden sm:block text-[11px] text-slate-400">
                Shortcuts: <span className="font-mono">A–D</span> pick option ·{' '}
                <span className="font-mono">H</span> hint ·{' '}
                <span className="font-mono">Enter</span> check / next
                {shouldAutoSave ? ' · Progress auto-saves' : ''}
              </p>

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
                        ? config.isOfflinePack
                          ? 'Incorrect'
                          : 'Incorrect — saved to notebook'
                        : 'Skipped'}
                      <span className="font-mono text-xs tabular-nums ml-1">
                        ({(currentState.marksDelta ?? 0) > 0 ? `+${currentState.marksDelta}` : currentState.marksDelta} marks)
                      </span>
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="font-mono text-xs text-slate-600">
                        Answer: <MathText text={currentQuestion.correctAnswer} />
                        {currentQuestion.unit ? ` ${currentQuestion.unit}` : ''}
                      </span>
                      {onAskInCommunity && (
                        <button
                          type="button"
                          onClick={() =>
                            handleAskCommunityForQuestion(
                              currentQuestion,
                              currentState?.draft ?? ''
                            )
                          }
                          className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline"
                        >
                          <MessageSquarePlus className="w-3.5 h-3.5" />
                          Ask in Community
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
                    <MathText text={currentQuestion.explanation} />
                  </div>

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
                        <MathText text={mentorReply} />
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
