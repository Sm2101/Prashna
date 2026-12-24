import type { CbtLaunchConfig, CbtQuestionStatus } from '../data/cbtCatalog';
import type { ExamId, GeneratedQuestion } from '../types/exam';

export interface CbtSectionData {
  id: string;
  label: string;
  subject: string;
  questions: GeneratedQuestion[];
}

export interface CbtSavedAttempt {
  version: 1;
  uid: string;
  savedAt: number;
  config: CbtLaunchConfig;
  sections: CbtSectionData[];
  responses: Record<string, string>;
  statuses: Record<string, CbtQuestionStatus>;
  timeSpentMs: Record<string, number>;
  activeSectionIdx: number;
  activeQuestionIdx: number;
  remainingSeconds: number;
}

export interface CbtHistoryEntry {
  id: string;
  presetId: string;
  exam: ExamId;
  title: string;
  shiftLabel: string;
  year: number;
  lengthLabel: string;
  score: number;
  maxScore: number;
  correct: number;
  incorrect: number;
  unattempted: number;
  totalQuestions: number;
  accuracy: number;
  timeUsedSeconds: number;
  completedAt: number;
}

const ACTIVE_KEY = (uid: string) => `prashna_cbt_active_v1_${uid}`;
const HISTORY_KEY = (uid: string) => `prashna_cbt_history_v1_${uid}`;

export function saveActiveCbt(attempt: CbtSavedAttempt): void {
  try {
    localStorage.setItem(ACTIVE_KEY(attempt.uid), JSON.stringify(attempt));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadActiveCbt(uid: string): CbtSavedAttempt | null {
  try {
    const raw = localStorage.getItem(ACTIVE_KEY(uid));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CbtSavedAttempt;
    if (parsed?.version !== 1 || parsed.uid !== uid || !Array.isArray(parsed.sections)) {
      return null;
    }
    // Expire saved CBT older than 7 days
    if (Date.now() - (parsed.savedAt || 0) > 7 * 24 * 60 * 60 * 1000) {
      localStorage.removeItem(ACTIVE_KEY(uid));
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearActiveCbt(uid: string): void {
  try {
    localStorage.removeItem(ACTIVE_KEY(uid));
  } catch {
    // ignore
  }
}

export function loadCbtHistory(uid: string): CbtHistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CbtHistoryEntry[]) : [];
  } catch {
    return [];
  }
}

export function recordCbtHistory(uid: string, entry: CbtHistoryEntry): CbtHistoryEntry[] {
  const existing = loadCbtHistory(uid);
  const next = [entry, ...existing].slice(0, 40);
  try {
    localStorage.setItem(HISTORY_KEY(uid), JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}
