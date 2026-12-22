import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { getDepartmentForExam } from '../data/examCatalog';
import type {
  DepartmentId,
  LeaderboardEntry,
  LeaderboardScope,
  UserProfile,
} from '../types/exam';
import { db, handleFirestoreError, OperationType } from './firebase';

export function computeLeaderboardXp(
  totalCorrect: number,
  totalAttempted: number,
  longestStreak: number
): number {
  const safeCorrect = Math.max(0, Math.min(1000000, Math.round(totalCorrect)));
  const safeAttempted = Math.max(safeCorrect, Math.min(1000000, Math.round(totalAttempted)));
  const safeLongest = Math.max(0, Math.min(10000, Math.round(longestStreak)));
  return safeCorrect * 10 + safeAttempted * 2 + safeLongest * 15;
}

export function computeLeaderboardAccuracy(totalCorrect: number, totalAttempted: number): number {
  if (totalAttempted <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((totalCorrect / totalAttempted) * 100)));
}

export function buildLeaderboardPayload(profile: UserProfile) {
  const totalAttempted = Math.max(0, Math.min(1000000, Math.round(profile.totalAttempted || 0)));
  const totalCorrect = Math.max(0, Math.min(totalAttempted, Math.round(profile.totalCorrect || 0)));
  const longestStreak = Math.max(0, Math.min(10000, Math.round(profile.longestStreak || 0)));
  const currentStreak = Math.max(0, Math.min(longestStreak, Math.round(profile.currentStreak || 0)));
  const accuracy = computeLeaderboardAccuracy(totalCorrect, totalAttempted);
  const xp = computeLeaderboardXp(totalCorrect, totalAttempted, longestStreak);
  const department = getDepartmentForExam(profile.activeExam);
  const displayName = (profile.displayName || 'Student').trim().slice(0, 100) || 'Student';
  const lastActiveDate = /^\d{4}-\d{2}-\d{2}$/.test(profile.lastActiveDate || '')
    ? profile.lastActiveDate
    : new Date().toISOString().slice(0, 10);

  return {
    uid: profile.uid,
    displayName,
    department,
    studentClass: profile.studentClass,
    totalAttempted,
    totalCorrect,
    accuracy,
    currentStreak,
    longestStreak,
    xp,
    lastActiveDate,
  };
}

export async function syncLeaderboardEntry(profile: UserProfile): Promise<void> {
  if (!profile.uid || !profile.onboardingComplete) return;
  const path = `leaderboard/${profile.uid}`;
  try {
    const payload = buildLeaderboardPayload(profile);
    await setDoc(doc(db, 'leaderboard', profile.uid), {
      ...payload,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    // Non-fatal during background profile updates; log clearly via structured error handler when viewing
    console.warn('Leaderboard sync skipped:', path, err);
  }
}

export async function syncLeaderboardEntryStrict(profile: UserProfile): Promise<void> {
  if (!profile.uid) return;
  const path = `leaderboard/${profile.uid}`;
  try {
    const payload = buildLeaderboardPayload(profile);
    await setDoc(doc(db, 'leaderboard', profile.uid), {
      ...payload,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fetchLeaderboardEntries(
  scope: LeaderboardScope,
  department: DepartmentId,
  maxRows = 100
): Promise<LeaderboardEntry[]> {
  const path = 'leaderboard';
  try {
    const q =
      scope === 'department'
        ? query(
            collection(db, 'leaderboard'),
            where('department', '==', department),
            limit(maxRows)
          )
        : query(
            collection(db, 'leaderboard'),
            orderBy('xp', 'desc'),
            limit(maxRows)
          );

    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as LeaderboardEntry);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}
