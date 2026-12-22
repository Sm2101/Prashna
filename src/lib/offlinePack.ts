import type { ExamId, GeneratedQuestion } from '../types/exam';

const MAX_QUESTIONS_PER_EXAM = 60;
const STORAGE_PREFIX = 'prashna_offline_pack_';

function storageKey(exam: ExamId): string {
  return `${STORAGE_PREFIX}${exam}`;
}

export function getOfflinePack(exam: ExamId): GeneratedQuestion[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(storageKey(exam));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as GeneratedQuestion[]) : [];
  } catch {
    return [];
  }
}

export function saveQuestionsToOfflinePack(exam: ExamId, incoming: GeneratedQuestion[]): number {
  if (typeof window === 'undefined' || incoming.length === 0) return getOfflinePack(exam).length;
  try {
    const existing = getOfflinePack(exam);
    const seen = new Set<string>(
      existing.map((q) => q.prompt.trim().toLowerCase().slice(0, 140))
    );
    const merged = [...existing];
    for (const q of incoming) {
      const key = q.prompt.trim().toLowerCase().slice(0, 140);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      merged.unshift(q);
    }
    const capped = merged.slice(0, MAX_QUESTIONS_PER_EXAM);
    window.localStorage.setItem(storageKey(exam), JSON.stringify(capped));
    return capped.length;
  } catch {
    return getOfflinePack(exam).length;
  }
}

export function clearOfflinePack(exam: ExamId): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(storageKey(exam));
  } catch {
    // ignore
  }
}

export function getTotalOfflineCount(): number {
  const exams: ExamId[] = ['jee_main', 'jee_advanced', 'neet_ug', 'cbse_12', 'cbse_10', 'cuet_ug'];
  return exams.reduce((sum, ex) => sum + getOfflinePack(ex).length, 0);
}
