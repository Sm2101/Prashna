import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Flame,
  Loader2,
  Medal,
  RefreshCw,
  Target,
  Trophy,
  Users,
} from 'lucide-react';
import {
  DEPARTMENT_CATALOG,
  getDepartmentForExam,
  STUDENT_CLASSES,
} from '../data/examCatalog';
import {
  buildLeaderboardPayload,
  fetchLeaderboardEntries,
  syncLeaderboardEntryStrict,
} from '../lib/leaderboardDb';
import type {
  LeaderboardEntry,
  LeaderboardScope,
  LeaderboardSort,
  UserProfile,
} from '../types/exam';

interface LeaderboardViewProps {
  profile: UserProfile;
  onStartPractice: () => void;
}

const CLASS_LABEL_MAP = new Map<string, string>(STUDENT_CLASSES.map((c) => [c.id, c.label]));

const SORT_OPTIONS: { id: LeaderboardSort; label: string }[] = [
  { id: 'xp', label: 'XP Points' },
  { id: 'streak', label: 'Streak' },
  { id: 'accuracy', label: 'Accuracy' },
  { id: 'solved', label: 'Solved' },
];

function getInitials(name: string): string {
  const parts = (name || 'S').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'S';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function compareEntries(a: LeaderboardEntry, b: LeaderboardEntry, sort: LeaderboardSort): number {
  if (sort === 'streak') {
    if (b.currentStreak !== a.currentStreak) return b.currentStreak - a.currentStreak;
    if (b.longestStreak !== a.longestStreak) return b.longestStreak - a.longestStreak;
    return b.xp - a.xp;
  }
  if (sort === 'accuracy') {
    const aQualified = a.totalAttempted >= 5 ? 1 : 0;
    const bQualified = b.totalAttempted >= 5 ? 1 : 0;
    if (bQualified !== aQualified) return bQualified - aQualified;
    if (b.accuracy !== a.accuracy) return b.accuracy - a.accuracy;
    return b.totalAttempted - a.totalAttempted;
  }
  if (sort === 'solved') {
    if (b.totalAttempted !== a.totalAttempted) return b.totalAttempted - a.totalAttempted;
    return b.xp - a.xp;
  }
  // Default: XP
  if (b.xp !== a.xp) return b.xp - a.xp;
  if (b.totalCorrect !== a.totalCorrect) return b.totalCorrect - a.totalCorrect;
  return b.currentStreak - a.currentStreak;
}

function formatPrimaryMetric(entry: LeaderboardEntry, sort: LeaderboardSort): string {
  if (sort === 'streak') return `${entry.currentStreak}d`;
  if (sort === 'accuracy') return `${entry.accuracy}%`;
  if (sort === 'solved') return String(entry.totalAttempted);
  return `${entry.xp.toLocaleString()} XP`;
}

export function LeaderboardView({ profile, onStartPractice }: LeaderboardViewProps) {
  const department = getDepartmentForExam(profile.activeExam);
  const deptSpec = DEPARTMENT_CATALOG[department];

  const [scope, setScope] = useState<LeaderboardScope>('department');
  const [sortBy, setSortBy] = useState<LeaderboardSort>('xp');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const loadBoard = useCallback(
    async (isManualRefresh = false) => {
      if (isManualRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError('');

      try {
        // Ensure the logged-in student's latest stats are always published
        // (especially helpful for accounts created before Leaderboard was added).
        const localEntry = buildLeaderboardPayload(profile);
        const rows = await fetchLeaderboardEntries(scope, department, 100);
        const existingMine = rows.find((r) => r.uid === profile.uid);

        const needsSync =
          !existingMine ||
          existingMine.xp !== localEntry.xp ||
          existingMine.department !== localEntry.department ||
          existingMine.displayName !== localEntry.displayName ||
          existingMine.currentStreak !== localEntry.currentStreak;

        if (needsSync) {
          await syncLeaderboardEntryStrict(profile);
          const merged = rows.filter((r) => r.uid !== profile.uid);
          merged.push(localEntry);
          setEntries(merged);
        } else {
          setEntries(rows);
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load the leaderboard right now. Please try again.'
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [department, profile, scope]
  );

  useEffect(() => {
    void loadBoard(false);
  }, [loadBoard]);

  const rankedEntries = useMemo(() => {
    return [...entries].sort((a, b) => compareEntries(a, b, sortBy));
  }, [entries, sortBy]);

  const myRankIndex = useMemo(
    () => rankedEntries.findIndex((e) => e.uid === profile.uid),
    [rankedEntries, profile.uid]
  );

  const myEntry = myRankIndex >= 0 ? rankedEntries[myRankIndex] : buildLeaderboardPayload(profile);
  const topThree = rankedEntries.slice(0, 3);

  const podiumStyles = [
    {
      ring: 'border-amber-200 bg-amber-50/40',
      badge: 'bg-amber-100 text-amber-800',
      avatar: 'bg-amber-600 text-white',
      icon: Trophy,
      iconColor: 'text-amber-600',
      label: '#1',
    },
    {
      ring: 'border-slate-300 bg-slate-50/70',
      badge: 'bg-slate-200 text-slate-700',
      avatar: 'bg-slate-700 text-white',
      icon: Medal,
      iconColor: 'text-slate-500',
      label: '#2',
    },
    {
      ring: 'border-orange-200 bg-orange-50/40',
      badge: 'bg-orange-100 text-orange-800',
      avatar: 'bg-orange-700 text-white',
      icon: Medal,
      iconColor: 'text-orange-600',
      label: '#3',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            {scope === 'department' ? `${deptSpec.shortName} Leaderboard` : 'All-India Leaderboard'}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {scope === 'department'
              ? `Live rankings across ${deptSpec.shortName} aspirants. Switch active exam to view another department.`
              : 'Top students across JEE, NEET, CBSE Class 10 & 12, and CUET.'}
          </p>
          <p className="text-xs font-mono text-slate-500 mt-1.5 tabular-nums">
            XP formula: +10/correct · +2/attempted · +15/best streak day
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadBoard(true)}
          disabled={loading || refreshing}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-60 rounded-lg transition-colors self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Controls Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-3">
        <div className="inline-flex p-1 bg-slate-100 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setScope('department')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              scope === 'department'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {deptSpec.shortName} Department
          </button>
          <button
            type="button"
            onClick={() => setScope('global')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              scope === 'global'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All India
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {SORT_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setSortBy(opt.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                sortBy === opt.id
                  ? 'bg-blue-50 text-blue-700 border-blue-200'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="px-4 py-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700 flex items-center justify-between gap-4"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void loadBoard(true)}
            className="text-xs font-medium underline shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Your Standing Strip */}
      <div className="bg-white border border-blue-200 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-full bg-blue-700 text-white font-display font-bold text-sm flex items-center justify-center shrink-0">
            {getInitials(myEntry.displayName)}
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-blue-700">Your current standing</p>
            <p className="font-display text-base font-bold text-slate-900 truncate">
              {myEntry.displayName}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-4 gap-4 sm:gap-7 text-left sm:text-right">
          <div>
            <p className="text-[11px] text-slate-500">Rank</p>
            <p className="font-mono text-base font-semibold text-slate-900 tabular-nums">
              {loading ? '—' : myRankIndex >= 0 ? `#${myRankIndex + 1}` : 'Unranked'}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-slate-500">XP</p>
            <p className="font-mono text-base font-semibold text-blue-700 tabular-nums">
              {myEntry.xp.toLocaleString()}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-slate-500">Accuracy</p>
            <p className="font-mono text-base font-semibold text-slate-900 tabular-nums">
              {myEntry.accuracy}%
            </p>
          </div>
          <div>
            <p className="text-[11px] text-slate-500">Streak</p>
            <p className="font-mono text-base font-semibold text-slate-900 tabular-nums">
              {myEntry.currentStreak}d
            </p>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl py-16 flex items-center justify-center gap-2.5 text-sm text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin text-blue-700" />
          <span>Loading live rankings...</span>
        </div>
      ) : rankedEntries.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <Users className="w-9 h-9 text-slate-400 mx-auto mb-3" />
          <h2 className="font-display text-lg font-semibold text-slate-900">
            No rankings yet in {deptSpec.shortName}
          </h2>
          <p className="text-sm text-slate-600 mt-1 max-w-md mx-auto">
            Solve your first practice set to claim the #1 spot on the leaderboard.
          </p>
          <button
            type="button"
            onClick={onStartPractice}
            className="mt-5 px-4 py-2 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors"
          >
            Start practicing
          </button>
        </div>
      ) : (
        <>
          {/* Top 3 Podium Cards */}
          <div className="grid sm:grid-cols-3 gap-4">
            {topThree.map((entry, idx) => {
              const style = podiumStyles[idx];
              const Icon = style.icon;
              const isMe = entry.uid === profile.uid;
              return (
                <div
                  key={entry.uid}
                  className={`rounded-xl border p-5 flex flex-col justify-between gap-4 ${style.ring}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 text-xs font-mono font-semibold rounded-md ${style.badge}`}
                    >
                      <Icon className={`w-3.5 h-3.5 ${style.iconColor}`} />
                      {style.label}
                    </span>
                    <span className="text-[11px] font-medium text-slate-500">
                      {DEPARTMENT_CATALOG[entry.department]?.shortName ?? entry.department}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-full font-display font-bold text-xs flex items-center justify-center shrink-0 ${style.avatar}`}
                    >
                      {getInitials(entry.displayName)}
                    </div>
                    <div className="min-w-0">
                      <p className="font-display text-sm font-bold text-slate-900 truncate">
                        {entry.displayName}
                        {isMe ? ' (You)' : ''}
                      </p>
                      <p className="text-xs text-slate-500 truncate">
                        {CLASS_LABEL_MAP.get(entry.studentClass) ?? entry.studentClass}
                      </p>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-200/70 flex items-center justify-between text-xs">
                    <span className="font-mono text-base font-semibold text-slate-900 tabular-nums">
                      {formatPrimaryMetric(entry, sortBy)}
                    </span>
                    <span className="inline-flex items-center gap-3 text-slate-600 font-mono tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Target className="w-3 h-3 text-slate-400" />
                        {entry.accuracy}%
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Flame className="w-3 h-3 text-amber-500" />
                        {entry.currentStreak}d
                      </span>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Full Rankings Table */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-slate-900">
                Rankings ({rankedEntries.length} {rankedEntries.length === 1 ? 'student' : 'students'})
              </h2>
              {sortBy === 'accuracy' && (
                <span className="text-[11px] text-slate-500">
                  Students with 5+ solved questions rank first
                </span>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                    <th className="py-3 px-4 w-16">Rank</th>
                    <th className="py-3 px-4">Student</th>
                    {scope === 'global' && <th className="py-3 px-4">Dept</th>}
                    <th className="py-3 px-4 text-right">Solved</th>
                    <th className="py-3 px-4 text-right">Accuracy</th>
                    <th className="py-3 px-4 text-right">Streak</th>
                    <th className="py-3 px-4 text-right">XP</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {rankedEntries.map((entry, idx) => {
                    const isMe = entry.uid === profile.uid;
                    return (
                      <tr
                        key={entry.uid}
                        className={isMe ? 'bg-blue-50/50' : 'hover:bg-slate-50/70 transition-colors'}
                      >
                        <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-700 tabular-nums whitespace-nowrap">
                          #{idx + 1}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div
                              className={`w-7 h-7 rounded-full text-[11px] font-semibold flex items-center justify-center shrink-0 ${
                                isMe ? 'bg-blue-700 text-white' : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {getInitials(entry.displayName)}
                            </div>
                            <div className="min-w-0">
                              <p className="font-medium text-slate-900 truncate">
                                {entry.displayName}
                                {isMe && (
                                  <span className="ml-1.5 text-[11px] font-medium text-blue-700">
                                    You
                                  </span>
                                )}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {CLASS_LABEL_MAP.get(entry.studentClass) ?? entry.studentClass}
                              </p>
                            </div>
                          </div>
                        </td>
                        {scope === 'global' && (
                          <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                            {DEPARTMENT_CATALOG[entry.department]?.shortName ?? entry.department}
                          </td>
                        )}
                        <td className="py-3 px-4 text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                          {entry.totalAttempted}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                          {entry.accuracy}%
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                          {entry.currentStreak}d
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs font-semibold text-blue-700 tabular-nums whitespace-nowrap">
                          {entry.xp.toLocaleString()}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
