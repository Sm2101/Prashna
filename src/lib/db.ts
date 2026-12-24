import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase';
import { syncLeaderboardEntry } from './leaderboardDb';
import type {
  AttemptRecord,
  AttemptResult,
  BookmarkEntry,
  BookmarkReason,
  ExamId,
  GeneratedQuestion,
  MasteryStatus,
  PracticeConfig,
  PracticeSession,
  StudentClass,
  TopicStat,
  UserProfile,
} from '../types/exam';

function todayIsoDate(): string {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function yesterdayIsoDate(): string {
  const d = new Date(Date.now() - 86400000);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function sanitizeDocId(raw: string, maxLen = 120): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const trimmed = cleaned.slice(0, maxLen) || 'item';
  return trimmed.replace(/_+$/, '') || 'item';
}

function hashText(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

export function makeTopicStatId(exam: ExamId, subject: string, chapter: string, topic: string): string {
  const raw = `${exam}_${subject}_${chapter}_${topic}`;
  const slug = sanitizeDocId(raw, 96);
  const suffix = hashText(raw);
  return `${slug}_${suffix}`.slice(0, 128);
}

export function makeBookmarkId(prompt: string, exam: ExamId): string {
  return `bm_${exam}_${hashText(prompt.trim().toLowerCase())}`.slice(0, 128);
}

function clampStr(value: string, max: number): string {
  return (value ?? '').trim().slice(0, max);
}

export function computeMastery(attempts: number, correct: number, incorrect: number): {
  score: number;
  status: MasteryStatus;
} {
  const answered = correct + incorrect;
  if (answered === 0) {
    return { score: 0, status: 'weak' };
  }
  // Penalize negative guesses slightly to highlight true exam readiness
  const accuracy = (correct / answered) * 100;
  const penalty = Math.min(18, (incorrect / Math.max(1, attempts)) * 18);
  const confidenceBoost = Math.min(1, answered / 6);
  const score = Math.round(Math.max(0, Math.min(100, accuracy * (0.75 + 0.25 * confidenceBoost) - penalty * 0.4)));
  const status: MasteryStatus = score >= 75 ? 'strong' : score >= 45 ? 'improving' : 'weak';
  return { score, status };
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return snap.data() as UserProfile;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const existing = await fetchUserProfile(user.uid);
  if (existing) {
    const today = todayIsoDate();
    if (existing.lastActiveDate !== today) {
      return existing;
    }
    return existing;
  }

  const path = `users/${user.uid}`;
  const displayName = clampStr(user.displayName || user.email?.split('@')[0] || 'Student', 100);
  const email = clampStr(user.email || '', 200);
  const today = todayIsoDate();

  const newProfile = {
    uid: user.uid,
    displayName: displayName || 'Student',
    email: email || 'student@example.com',
    targetExams: ['jee_main'] as ExamId[],
    activeExam: 'jee_main' as ExamId,
    studentClass: 'class_12' as StudentClass,
    dailyGoal: 20,
    currentStreak: 0,
    longestStreak: 0,
    totalAttempted: 0,
    totalCorrect: 0,
    todayCount: 0,
    lastActiveDate: today,
    onboardingComplete: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', user.uid), newProfile);
    return {
      ...newProfile,
      createdAt: undefined,
      updatedAt: undefined,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function saveOnboardingPrefs(
  uid: string,
  payload: {
    displayName: string;
    targetExams: ExamId[];
    activeExam: ExamId;
    studentClass: StudentClass;
    dailyGoal: number;
  }
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const safeExams = payload.targetExams.slice(0, 6);
    if (safeExams.length === 0) safeExams.push(payload.activeExam);
    await updateDoc(doc(db, 'users', uid), {
      displayName: clampStr(payload.displayName, 100) || 'Student',
      targetExams: safeExams,
      activeExam: payload.activeExam,
      studentClass: payload.studentClass,
      dailyGoal: Math.max(5, Math.min(200, Math.round(payload.dailyGoal))),
      onboardingComplete: true,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateActiveExam(uid: string, exam: ExamId): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      activeExam: exam,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateUserProfileDetails(
  uid: string,
  payload: {
    displayName?: string;
    studentClass?: StudentClass;
    targetExams?: ExamId[];
    activeExam?: ExamId;
    dailyGoal?: number;
    avatarDataUrl?: string;
    targetExamDates?: Partial<Record<ExamId, string>>;
  }
): Promise<void> {
  const path = `users/${uid}`;
  const patch: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (payload.displayName !== undefined) {
    patch.displayName = clampStr(payload.displayName, 100) || 'Student';
  }
  if (payload.studentClass !== undefined) {
    patch.studentClass = payload.studentClass;
  }
  if (payload.targetExams !== undefined) {
    const safeExams = payload.targetExams.slice(0, 6);
    patch.targetExams = safeExams.length > 0 ? safeExams : [payload.activeExam ?? 'jee_main'];
  }
  if (payload.activeExam !== undefined) {
    patch.activeExam = payload.activeExam;
  }
  if (payload.dailyGoal !== undefined) {
    patch.dailyGoal = Math.max(5, Math.min(200, Math.round(payload.dailyGoal)));
  }
  if (payload.avatarDataUrl !== undefined) {
    patch.avatarDataUrl = payload.avatarDataUrl.slice(0, 140000);
  }
  if (payload.targetExamDates !== undefined) {
    const cleanDates: Partial<Record<ExamId, string>> = {};
    for (const [k, v] of Object.entries(payload.targetExamDates)) {
      if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) {
        cleanDates[k as ExamId] = v;
      }
    }
    patch.targetExamDates = cleanDates;
  }

  try {
    await updateDoc(doc(db, 'users', uid), patch);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function fetchStudentDashboardData(uid: string): Promise<{
  topicStats: TopicStat[];
  sessions: PracticeSession[];
  bookmarks: BookmarkEntry[];
}> {
  try {
    const [statsSnap, sessionsSnap, bookmarksSnap] = await Promise.all([
      getDocs(
        query(
          collection(db, 'users', uid, 'topicStats'),
          where('userId', '==', uid),
          orderBy('masteryScore', 'asc'),
          limit(100)
        )
      ),
      getDocs(
        query(
          collection(db, 'users', uid, 'sessions'),
          where('userId', '==', uid),
          orderBy('createdAt', 'desc'),
          limit(30)
        )
      ),
      getDocs(
        query(
          collection(db, 'users', uid, 'bookmarks'),
          where('userId', '==', uid),
          orderBy('createdAt', 'desc'),
          limit(80)
        )
      ),
    ]);

    return {
      topicStats: statsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TopicStat, 'id'>) })),
      sessions: sessionsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PracticeSession, 'id'>) })),
      bookmarks: bookmarksSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BookmarkEntry, 'id'>) })),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${uid}`);
  }
}

export async function createPracticeSession(uid: string, config: PracticeConfig): Promise<string> {
  const sessionId = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `users/${uid}/sessions/${sessionId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'sessions', sessionId), {
      userId: uid,
      exam: config.exam,
      mode: config.mode,
      questionType: config.questionType,
      sourceMix: config.sourceMix,
      difficulty: config.difficulty,
      subject: clampStr(config.subject, 80),
      chapter: clampStr(config.chapter, 120),
      targetCount: config.mode === 'endless' ? 0 : Math.max(1, Math.min(200, Math.round(config.targetCount))),
      durationSeconds:
        config.mode === 'timed' ? Math.max(60, Math.min(18000, Math.round(config.durationMinutes * 60))) : 0,
      answeredCount: 0,
      correctCount: 0,
      incorrectCount: 0,
      skippedCount: 0,
      score: 0,
      maxScore: 0,
      status: 'in_progress',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return sessionId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function recordQuestionAttempt(params: {
  uid: string;
  sessionId: string;
  question: GeneratedQuestion;
  studentAnswer: string;
  result: AttemptResult;
  marksDelta: number;
  maxMarksForQuestion: number;
  timeSpentMs: number;
  profile: UserProfile;
  sessionCounters: {
    answeredCount: number;
    correctCount: number;
    incorrectCount: number;
    skippedCount: number;
    score: number;
    maxScore: number;
  };
  markSessionComplete?: boolean;
}): Promise<{ updatedProfile: UserProfile }> {
  const { uid, sessionId, question, result, marksDelta, timeSpentMs, profile } = params;
  const attemptId = `att_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const safeOptions = question.options.slice(0, 6).map((o) => clampStr(o, 400));

  try {
    // 1. Immutable attempt record
    await setDoc(doc(db, 'users', uid, 'attempts', attemptId), {
      userId: uid,
      sessionId,
      exam: question.exam,
      subject: clampStr(question.subject, 80) || 'General',
      chapter: clampStr(question.chapter, 120) || 'Core Concepts',
      topic: clampStr(question.topic, 120) || 'Mixed Practice',
      questionType: question.questionType,
      sourceType: question.sourceType,
      sourceLabel: clampStr(question.sourceLabel, 160),
      difficulty: question.difficulty,
      prompt: clampStr(question.prompt, 4000) || 'Question',
      options: safeOptions,
      correctAnswer: clampStr(question.correctAnswer, 120) || '0',
      studentAnswer: clampStr(params.studentAnswer, 120),
      result,
      marksDelta: Math.max(-10, Math.min(10, marksDelta)),
      timeSpentMs: Math.max(0, Math.min(3600000, Math.round(timeSpentMs))),
      explanation: clampStr(question.explanation, 4000),
      citationUrl: clampStr(question.citationUrl, 500),
      createdAt: serverTimestamp(),
    });

    // 2. Update TopicStat mastery record
    const statId = makeTopicStatId(question.exam, question.subject, question.chapter, question.topic);
    const statRef = doc(db, 'users', uid, 'topicStats', statId);
    const existingStat = await getDoc(statRef);
    const prev = existingStat.exists() ? (existingStat.data() as TopicStat) : null;

    const attempts = (prev?.attempts ?? 0) + 1;
    const correct = (prev?.correct ?? 0) + (result === 'correct' ? 1 : 0);
    const incorrect = (prev?.incorrect ?? 0) + (result === 'incorrect' ? 1 : 0);
    const skipped = (prev?.skipped ?? 0) + (result === 'skipped' ? 1 : 0);
    const totalTimeMs = Math.min(1000000000, (prev?.totalTimeMs ?? 0) + Math.max(0, Math.round(timeSpentMs)));
    const mastery = computeMastery(attempts, correct, incorrect);

    if (prev) {
      await updateDoc(statRef, {
        attempts,
        correct,
        incorrect,
        skipped,
        totalTimeMs,
        masteryScore: mastery.score,
        status: mastery.status,
        lastPracticedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(statRef, {
        userId: uid,
        exam: question.exam,
        subject: clampStr(question.subject, 80) || 'General',
        chapter: clampStr(question.chapter, 120) || 'Core Concepts',
        topic: clampStr(question.topic, 120) || 'Mixed Practice',
        attempts,
        correct,
        incorrect,
        skipped,
        totalTimeMs,
        masteryScore: mastery.score,
        status: mastery.status,
        lastPracticedAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    // 3. Update PracticeSession counters
    const sessionRef = doc(db, 'users', uid, 'sessions', sessionId);
    const sessionPatch: Record<string, unknown> = {
      answeredCount: Math.min(500, params.sessionCounters.answeredCount),
      correctCount: Math.min(500, params.sessionCounters.correctCount),
      incorrectCount: Math.min(500, params.sessionCounters.incorrectCount),
      skippedCount: Math.min(500, params.sessionCounters.skippedCount),
      score: Math.max(-500, Math.min(2000, params.sessionCounters.score)),
      maxScore: Math.max(0, Math.min(2000, params.sessionCounters.maxScore)),
      updatedAt: serverTimestamp(),
    };
    if (params.markSessionComplete) {
      sessionPatch.status = 'completed';
    }
    await updateDoc(sessionRef, sessionPatch);

    // 4. Update UserProfile streak & daily totals
    const today = todayIsoDate();
    const yesterday = yesterdayIsoDate();
    let nextStreak = profile.currentStreak;
    let nextTodayCount = profile.todayCount;

    if (profile.lastActiveDate !== today) {
      nextTodayCount = 1;
      if (profile.lastActiveDate === yesterday && profile.currentStreak > 0) {
        nextStreak = profile.currentStreak + 1;
      } else {
        nextStreak = 1;
      }
    } else {
      nextTodayCount = profile.todayCount + 1;
      if (nextStreak === 0) nextStreak = 1;
    }

    const nextLongest = Math.max(profile.longestStreak, nextStreak);
    const nextTotalAttempted = profile.totalAttempted + (result === 'skipped' ? 0 : 1);
    const nextTotalCorrect = profile.totalCorrect + (result === 'correct' ? 1 : 0);

    await updateDoc(doc(db, 'users', uid), {
      currentStreak: nextStreak,
      longestStreak: nextLongest,
      totalAttempted: nextTotalAttempted,
      totalCorrect: nextTotalCorrect,
      todayCount: nextTodayCount,
      lastActiveDate: today,
      updatedAt: serverTimestamp(),
    });

    // 5. Auto-save wrong answers to the error notebook for targeted revision
    if (result === 'incorrect') {
      await saveBookmark(uid, question, 'wrong_answer', '');
    }

    const updatedProfile: UserProfile = {
      ...profile,
      currentStreak: nextStreak,
      longestStreak: nextLongest,
      totalAttempted: nextTotalAttempted,
      totalCorrect: nextTotalCorrect,
      todayCount: nextTodayCount,
      lastActiveDate: today,
    };

    // 6. Keep public leaderboard ranking in sync without blocking practice flow
    void syncLeaderboardEntry(updatedProfile);

    return { updatedProfile };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}/attempts/${attemptId}`);
  }
}

export async function finalizePracticeSession(
  uid: string,
  sessionId: string,
  counters: {
    answeredCount: number;
    correctCount: number;
    incorrectCount: number;
    skippedCount: number;
    score: number;
    maxScore: number;
  }
): Promise<void> {
  const path = `users/${uid}/sessions/${sessionId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'sessions', sessionId), {
      answeredCount: Math.min(500, counters.answeredCount),
      correctCount: Math.min(500, counters.correctCount),
      incorrectCount: Math.min(500, counters.incorrectCount),
      skippedCount: Math.min(500, counters.skippedCount),
      score: Math.max(-500, Math.min(2000, counters.score)),
      maxScore: Math.max(0, Math.min(2000, counters.maxScore)),
      status: 'completed',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function saveBookmark(
  uid: string,
  question: GeneratedQuestion,
  reason: BookmarkReason,
  note = ''
): Promise<string> {
  const bookmarkId = makeBookmarkId(question.prompt, question.exam);
  const ref = doc(db, 'users', uid, 'bookmarks', bookmarkId);
  const path = `users/${uid}/bookmarks/${bookmarkId}`;
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        reason: reason === 'manual' ? 'manual' : (existing.data().reason as BookmarkReason),
        note: clampStr(note || String(existing.data().note || ''), 500),
        updatedAt: serverTimestamp(),
      });
      return bookmarkId;
    }

    await setDoc(ref, {
      userId: uid,
      exam: question.exam,
      subject: clampStr(question.subject, 80) || 'General',
      chapter: clampStr(question.chapter, 120) || 'Core Concepts',
      topic: clampStr(question.topic, 120) || 'Mixed Practice',
      questionType: question.questionType,
      sourceType: question.sourceType,
      sourceLabel: clampStr(question.sourceLabel, 160),
      difficulty: question.difficulty,
      prompt: clampStr(question.prompt, 4000) || 'Question',
      options: question.options.slice(0, 6).map((o) => clampStr(o, 400)),
      correctAnswer: clampStr(question.correctAnswer, 120) || '0',
      explanation: clampStr(question.explanation, 4000),
      citationUrl: clampStr(question.citationUrl, 500),
      reason,
      note: clampStr(note, 500),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return bookmarkId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateBookmarkNote(
  uid: string,
  bookmarkId: string,
  note: string,
  reason: BookmarkReason
): Promise<void> {
  const path = `users/${uid}/bookmarks/${bookmarkId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'bookmarks', bookmarkId), {
      note: clampStr(note, 500),
      reason,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function removeBookmark(uid: string, bookmarkId: string): Promise<void> {
  const path = `users/${uid}/bookmarks/${bookmarkId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'bookmarks', bookmarkId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function fetchSessionAttempts(uid: string, sessionId: string): Promise<AttemptRecord[]> {
  const path = `users/${uid}/attempts`;
  try {
    const snap = await getDocs(
      query(
        collection(db, 'users', uid, 'attempts'),
        where('userId', '==', uid),
        where('sessionId', '==', sessionId),
        limit(100)
      )
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AttemptRecord, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}
