import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import type { ExamId } from '../types/exam';

export interface PublicChallengeShare {
  shareId: string;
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
  createdAt?: { toDate?: () => Date; seconds?: number };
}

function makeShareId(): string {
  const part = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36).slice(-5);
  return `sc_${ts}${part}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export async function createPublicScoreShare(payload: {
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
}): Promise<string> {
  const shareId = makeShareId();
  const safeUsername =
    payload.creatorUsername && /^[a-z0-9_]{3,24}$/.test(payload.creatorUsername)
      ? payload.creatorUsername
      : '';
  const data = {
    shareId,
    createdBy: payload.createdBy,
    creatorName: (payload.creatorName || 'Student').trim().slice(0, 80) || 'Student',
    creatorUsername: safeUsername,
    exam: payload.exam,
    title: (payload.title || 'Practice Set').trim().slice(0, 120) || 'Practice Set',
    mode: payload.mode,
    score: Math.max(-500, Math.min(2000, Math.round(payload.score))),
    maxScore: Math.max(1, Math.min(2000, Math.round(payload.maxScore || 4))),
    accuracy: Math.max(0, Math.min(100, Math.round(payload.accuracy))),
    correct: Math.max(0, Math.min(500, Math.round(payload.correct))),
    incorrect: Math.max(0, Math.min(500, Math.round(payload.incorrect))),
    skipped: Math.max(0, Math.min(500, Math.round(payload.skipped))),
    durationSeconds: Math.max(0, Math.min(21600, Math.round(payload.durationSeconds))),
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'publicChallenges', shareId), data);
    return shareId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `publicChallenges/${shareId}`);
  }
}

export async function fetchPublicScoreShare(
  shareId: string
): Promise<PublicChallengeShare | null> {
  const cleaned = shareId.trim();
  if (!/^[a-zA-Z0-9_-]{4,128}$/.test(cleaned)) return null;
  try {
    const snap = await getDoc(doc(db, 'publicChallenges', cleaned));
    if (!snap.exists()) return null;
    return snap.data() as PublicChallengeShare;
  } catch {
    return null;
  }
}

export function buildChallengeShareUrl(shareId?: string, exam?: ExamId): string {
  const base =
    typeof window !== 'undefined' && window.location.origin.includes('prashna')
      ? window.location.origin
      : 'https://prashna-0a8i.onrender.com';
  if (shareId) return `${base}/?challenge=${encodeURIComponent(shareId)}`;
  if (exam) return `${base}/?demo=${encodeURIComponent(exam)}`;
  return base;
}
