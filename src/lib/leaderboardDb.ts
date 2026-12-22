import {
  collection,
  doc,
  getDoc,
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

export interface MilestoneBadge {
  id: string;
  label: string;
  shortLabel: string;
  tone: 'blue' | 'emerald' | 'amber' | 'slate';
}

/**
 * ISO Monday-start week key (YYYY-Www), e.g., "2026-W52".
 * Matches Firestore rule regex: ^[0-9]{4}-W[0-9]{2}$
 */
export function getCurrentWeekKey(date = new Date()): string {
  const utc = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = utc.getUTCDay() || 7; // Monday = 1 ... Sunday = 7
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((utc.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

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

export function computeWeeklyXp(weeklyCorrect: number, weeklyAttempted: number): number {
  const safeCorrect = Math.max(0, Math.min(100000, Math.round(weeklyCorrect)));
  const safeAttempted = Math.max(safeCorrect, Math.min(100000, Math.round(weeklyAttempted)));
  return safeCorrect * 10 + safeAttempted * 2;
}

export function computeLeaderboardAccuracy(totalCorrect: number, totalAttempted: number): number {
  if (totalAttempted <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((totalCorrect / totalAttempted) * 100)));
}

export function getMilestoneBadges(entry: LeaderboardEntry): MilestoneBadge[] {
  const badges: MilestoneBadge[] = [];
  if (entry.totalAttempted >= 1) {
    badges.push({ id: 'first_step', label: 'First Step', shortLabel: '1+ Q', tone: 'slate' });
  }
  if (entry.totalAttempted >= 25) {
    badges.push({ id: 'quarter_century', label: 'Quarter Century', shortLabel: '25+ Q', tone: 'blue' });
  }
  if (entry.totalAttempted >= 100) {
    badges.push({ id: 'century_club', label: 'Century Club', shortLabel: '100+ Q', tone: 'amber' });
  }
  if (entry.longestStreak >= 7) {
    badges.push({ id: 'streak_7', label: '7-Day Streak', shortLabel: '7d', tone: 'amber' });
  }
  if (entry.longestStreak >= 30) {
    badges.push({ id: 'streak_30', label: '30-Day Streak', shortLabel: '30d', tone: 'emerald' });
  }
  if (entry.totalAttempted >= 20 && entry.accuracy >= 80) {
    badges.push({ id: 'sharp_shooter', label: 'Sharp Shooter', shortLabel: '80%+', tone: 'emerald' });
  }
  if (entry.xp >= 1000) {
    badges.push({ id: 'xp_climber', label: 'XP Climber', shortLabel: '1k XP', tone: 'blue' });
  }
  return badges;
}

export function buildLeaderboardPayload(
  profile: UserProfile,
  existing?: LeaderboardEntry | null
): LeaderboardEntry {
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

  const weekKey = getCurrentWeekKey();
  let weeklyAttempted = 0;
  let weeklyCorrect = 0;

  if (existing && existing.weekKey === weekKey) {
    const prevAttempted = Math.max(0, Math.round(existing.weeklyAttempted ?? 0));
    const prevCorrect = Math.max(0, Math.min(prevAttempted, Math.round(existing.weeklyCorrect ?? 0)));
    const attemptedDelta = Math.max(0, totalAttempted - Math.round(existing.totalAttempted || 0));
    const correctDelta = Math.max(0, totalCorrect - Math.round(existing.totalCorrect || 0));
    weeklyAttempted = Math.min(100000, prevAttempted + attemptedDelta);
    weeklyCorrect = Math.min(weeklyAttempted, prevCorrect + Math.min(attemptedDelta, correctDelta));
  } else if (existing && existing.weekKey !== weekKey) {
    // New Monday week started: only count deltas earned after previous snapshot
    const attemptedDelta = Math.max(0, totalAttempted - Math.round(existing.totalAttempted || 0));
    const correctDelta = Math.max(0, totalCorrect - Math.round(existing.totalCorrect || 0));
    weeklyAttempted = Math.min(100000, attemptedDelta);
    weeklyCorrect = Math.min(weeklyAttempted, correctDelta);
  } else {
    // First-time weekly tracking seed from current todayCount so active students aren't 0 today
    const seedAttempted = Math.min(totalAttempted, Math.max(0, Math.round(profile.todayCount || 0)));
    const seedCorrect = Math.min(seedAttempted, Math.min(totalCorrect, Math.round(seedAttempted * (accuracy / 100))));
    weeklyAttempted = seedAttempted;
    weeklyCorrect = seedCorrect;
  }

  const weeklyXp = computeWeeklyXp(weeklyCorrect, weeklyAttempted);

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
    weekKey,
    weeklyAttempted,
    weeklyCorrect,
    weeklyXp,
    lastActiveDate,
  };
}

export async function syncLeaderboardEntry(profile: UserProfile): Promise<void> {
  if (!profile.uid || !profile.onboardingComplete) return;
  const path = `leaderboard/${profile.uid}`;
  try {
    const ref = doc(db, 'leaderboard', profile.uid);
    const snap = await getDoc(ref).catch(() => null);
    const existing = snap?.exists() ? (snap.data() as LeaderboardEntry) : null;
    const payload = buildLeaderboardPayload(profile, existing);
    await setDoc(ref, {
      ...payload,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Leaderboard sync skipped:', path, err);
  }
}

export async function syncLeaderboardEntryStrict(
  profile: UserProfile,
  existing?: LeaderboardEntry | null
): Promise<LeaderboardEntry> {
  const path = `leaderboard/${profile.uid}`;
  try {
    const ref = doc(db, 'leaderboard', profile.uid);
    let base = existing;
    if (base === undefined) {
      const snap = await getDoc(ref).catch(() => null);
      base = snap?.exists() ? (snap.data() as LeaderboardEntry) : null;
    }
    const payload = buildLeaderboardPayload(profile, base);
    await setDoc(ref, {
      ...payload,
      updatedAt: serverTimestamp(),
    });
    return payload;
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
