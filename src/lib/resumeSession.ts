import type { AttemptResult, GeneratedQuestion, PracticeConfig } from '../types/exam';

export interface SavedAnswerState {
  draft: string;
  submitted: boolean;
  result?: AttemptResult;
  marksDelta?: number;
  timeSpentMs: number;
  flagged: boolean;
  bookmarked: boolean;
}

export interface SavedSessionCounters {
  answeredCount: number;
  correctCount: number;
  incorrectCount: number;
  skippedCount: number;
  score: number;
  maxScore: number;
}

export interface SavedPracticeSession {
  version: 1;
  uid: string;
  savedAt: number;
  sessionId: string;
  config: PracticeConfig;
  questions: GeneratedQuestion[];
  answers: Record<string, SavedAnswerState>;
  currentIdx: number;
  elapsedSeconds: number;
  remainingSeconds: number;
  counters: SavedSessionCounters;
}

function getKey(uid: string): string {
  return `prashna_resume_session_${uid}`;
}

export function loadSavedSession(uid: string): SavedPracticeSession | null {
  if (!uid) return null;
  try {
    const raw = window.localStorage.getItem(getKey(uid));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedPracticeSession;
    if (
      !parsed ||
      parsed.version !== 1 ||
      parsed.uid !== uid ||
      !Array.isArray(parsed.questions) ||
      parsed.questions.length === 0
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveActiveSession(session: SavedPracticeSession): void {
  if (!session.uid || session.questions.length === 0) return;
  try {
    window.localStorage.setItem(getKey(session.uid), JSON.stringify(session));
  } catch {
    // Storage quota full — silently ignore
  }
}

export function clearSavedSession(uid: string): void {
  if (!uid) return;
  try {
    window.localStorage.removeItem(getKey(uid));
  } catch {
    // Ignore storage errors
  }
}
