import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  ClipboardCheck,
  Compass,
  Flame,
  Infinity as InfinityIcon,
  PlayCircle,
  Target,
  Timer,
  Trash2,
} from 'lucide-react';
import { getExamSpec } from '../data/examCatalog';
import { clearSavedSession, loadSavedSession } from '../lib/resumeSession';
import { getStoredTargetDate } from './ProfileView';
import type {
  PracticeConfig,
  PracticeSession,
  TopicStat,
  UserProfile,
} from '../types/exam';

type DashboardTab =
  | 'practice'
  | 'tests'
  | 'analytics'
  | 'notebook'
  | 'community'
  | 'leaderboard'
  | 'help'
  | 'profile';

interface DashboardViewProps {
  profile: UserProfile;
  topicStats: TopicStat[];
  sessions: PracticeSession[];
  onQuickLaunch: (config: PracticeConfig) => void;
  onNavigate: (tab: DashboardTab) => void;
}

function getGreeting(): string {
  const hr = new Date().getHours();
  if (hr < 12) return 'Good morning';
  if (hr < 17) return 'Good afternoon';
  return 'Good evening';
}

function daysUntilDate(isoDate: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
  const target = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(target.getTime())) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.ceil((target.getTime() - today.getTime()) / 86400000);
}

function formatDateShort(ts?: { toDate?: () => Date; seconds?: number }): string {
  try {
    const d = ts?.toDate ? ts.toDate() : ts?.seconds ? new Date(ts.seconds * 1000) : null;
    if (!d) return 'Recent';
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  } catch {
    return 'Recent';
  }
}

export function DashboardView({
  profile,
  topicStats,
  sessions,
  onQuickLaunch,
  onNavigate,
}: DashboardViewProps) {
  const examSpec = getExamSpec(profile.activeExam);
  const [resumeTick, setResumeTick] = useState(0);

  const savedSession = useMemo(
    () => loadSavedSession(profile.uid),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [profile.uid, resumeTick]
  );

  const examStats = useMemo(
    () => topicStats.filter((t) => t.exam === profile.activeExam),
    [topicStats, profile.activeExam]
  );

  const weakTopics = useMemo(
    () =>
      examStats
        .filter((t) => t.status !== 'strong')
        .sort((a, b) => a.masteryScore - b.masteryScore)
        .slice(0, 5),
    [examStats]
  );

  const recentSessions = useMemo(
    () => sessions.filter((s) => s.exam === profile.activeExam).slice(0, 5),
    [sessions, profile.activeExam]
  );

  const overallAccuracy =
    profile.totalAttempted > 0
      ? Math.round((profile.totalCorrect / profile.totalAttempted) * 100)
      : 0;

  const avgMastery =
    examStats.length > 0
      ? Math.round(examStats.reduce((sum, t) => sum + t.masteryScore, 0) / examStats.length)
      : 0;

  const dailyPct = Math.min(100, Math.round((profile.todayCount / Math.max(1, profile.dailyGoal)) * 100));
  const ringRadius = 42;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc * (1 - dailyPct / 100);

  const targetDateIso = getStoredTargetDate(profile, profile.activeExam);
  const daysLeft = daysUntilDate(targetDateIso);
  const firstName = (profile.displayName || 'Student').split(/\s+/)[0];

  const handleDiscardResume = () => {
    clearSavedSession(profile.uid);
    setResumeTick((t) => t + 1);
  };

  return (
    <div className="space-y-6">
      {/* Premium Asymmetric Hero Anchor */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-4 min-w-0 flex-1">
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-blue-700">
              {examSpec.name} · {examSpec.markingSummary}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
              {getGreeting()}, {firstName}
            </h1>
            <p className="text-sm text-slate-500 max-w-xl leading-relaxed">
              {profile.todayCount >= profile.dailyGoal
                ? 'Daily goal reached — lock in retention with a timed CBT mock or weak-topic drill.'
                : `${Math.max(0, profile.dailyGoal - profile.todayCount)} questions left to hit today's target. Stay steady and protect accuracy.`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => onNavigate('practice')}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition-colors"
            >
              Start practice
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('tests')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-slate-800 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl transition-colors"
            >
              <ClipboardCheck className="w-4 h-4 text-blue-700" />
              CBT Mock Tests
            </button>
          </div>
        </div>

        {/* Right Side: Daily Goal Ring + Countdown Read-Only Anchor */}
        <div className="flex items-center gap-5 sm:gap-6 shrink-0 pt-4 lg:pt-0 border-t lg:border-t-0 lg:border-l border-slate-100 lg:pl-7">
          <div className="relative w-24 h-24 flex items-center justify-center shrink-0">
            <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
              <circle
                cx="50"
                cy="50"
                r={ringRadius}
                fill="none"
                stroke="#e2e8f0"
                strokeWidth="7"
              />
              <circle
                cx="50"
                cy="50"
                r={ringRadius}
                fill="none"
                stroke="#1d4ed8"
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={ringCirc}
                strokeDashoffset={ringOffset}
                style={{ transition: 'stroke-dashoffset 500ms ease-out' }}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="font-mono text-lg font-bold text-slate-900 tabular-nums leading-none">
                {dailyPct}%
              </span>
              <span className="text-[10px] text-slate-500 mt-1 font-mono tabular-nums">
                {profile.todayCount}/{profile.dailyGoal}
              </span>
            </div>
          </div>

          <div className="space-y-1.5 min-w-[130px]">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
              <Calendar className="w-3.5 h-3.5" />
              Exam countdown
            </p>
            {daysLeft !== null && daysLeft >= 0 ? (
              <p className="font-display text-2xl font-bold text-slate-900 tabular-nums leading-none">
                {daysLeft}{' '}
                <span className="text-xs font-normal text-slate-500">
                  {daysLeft === 1 ? 'day left' : 'days left'}
                </span>
              </p>
            ) : (
              <p className="text-sm font-semibold text-slate-700">No date set</p>
            )}
            <button
              type="button"
              onClick={() => onNavigate('profile')}
              className="text-xs font-medium text-blue-700 hover:underline"
            >
              {daysLeft !== null && daysLeft >= 0 ? 'Edit in Profile' : 'Set in Profile'}
            </button>
          </div>
        </div>
      </section>

      {/* Unfinished Session Resume Strip */}
      {savedSession && savedSession.questions.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-amber-900">Resume your paused session</p>
            <p className="text-xs text-amber-800 mt-0.5 truncate">
              {getExamSpec(savedSession.config.exam).shortName} ·{' '}
              {savedSession.questions.length} loaded · Question {savedSession.currentIdx + 1}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDiscardResume}
              className="p-2 text-amber-900 hover:bg-amber-100 border border-amber-300 rounded-lg transition-colors"
              aria-label="Discard saved session"
            >
              <Trash2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() =>
                onQuickLaunch({
                  ...savedSession.config,
                  resumeSession: true,
                })
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors"
            >
              <PlayCircle className="w-3.5 h-3.5" />
              Resume
            </button>
          </div>
        </div>
      )}

      {/* Clean Single-Elevation KPI Row */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <p className="text-xs font-medium text-slate-500">Current streak</p>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums flex items-center gap-1.5">
            <Flame className="w-5 h-5 text-amber-500 shrink-0" />
            {profile.currentStreak}d
          </p>
          <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            Best {profile.longestStreak} days
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <p className="text-xs font-medium text-slate-500">Questions solved</p>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {profile.totalAttempted}
          </p>
          <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            {profile.totalCorrect} correct overall
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <p className="text-xs font-medium text-slate-500">Accuracy rate</p>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {overallAccuracy}%
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {overallAccuracy >= 75 ? 'Exam ready pace' : overallAccuracy >= 50 ? 'Building momentum' : 'Focus on precision'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <p className="text-xs font-medium text-slate-500">{examSpec.shortName} mastery</p>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {avgMastery}%
          </p>
          <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            {examStats.length} {examStats.length === 1 ? 'topic' : 'topics'} tracked
          </p>
        </div>
      </section>

      {/* Quick Launch Grid */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Quick start</h2>
          <button
            type="button"
            onClick={() => onNavigate('practice')}
            className="text-xs font-medium text-blue-700 hover:underline"
          >
            Custom builder
          </button>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() =>
              onQuickLaunch({
                exam: profile.activeExam,
                mode: 'timed',
                questionType: 'mixed',
                sourceMix: 'all',
                difficulty: 'exam',
                subject: '',
                chapter: '',
                topic: '',
                targetCount: 15,
                durationMinutes: examSpec.defaultDurationMinutes,
              })
            }
            className="group bg-white border border-slate-200 hover:border-blue-400 rounded-2xl p-5 text-left transition-colors"
          >
            <Timer className="w-5 h-5 text-blue-700 mb-3" />
            <p className="text-sm font-semibold text-slate-900">Quick Timed Set</p>
            <p className="text-xs text-slate-500 mt-1">15 Qs · {examSpec.defaultDurationMinutes} min</p>
          </button>

          <button
            type="button"
            onClick={() =>
              onQuickLaunch({
                exam: profile.activeExam,
                mode: 'targeted',
                questionType: 'mixed',
                sourceMix: 'all',
                difficulty: 'exam',
                subject: '',
                chapter: '',
                topic: '',
                targetCount: 10,
                durationMinutes: 20,
                focusTopics: weakTopics.slice(0, 5).map((t) => ({
                  subject: t.subject,
                  chapter: t.chapter,
                  topic: t.topic,
                })),
              })
            }
            className="group bg-white border border-slate-200 hover:border-blue-400 rounded-2xl p-5 text-left transition-colors"
          >
            <Target className="w-5 h-5 text-emerald-700 mb-3" />
            <p className="text-sm font-semibold text-slate-900">Fix Weak Areas</p>
            <p className="text-xs text-slate-500 mt-1">
              {weakTopics.length > 0 ? `${weakTopics.length} priority topics` : 'Diagnostic mix'}
            </p>
          </button>

          <button
            type="button"
            onClick={() =>
              onQuickLaunch({
                exam: profile.activeExam,
                mode: 'endless',
                questionType: 'mixed',
                sourceMix: 'pyq',
                difficulty: 'exam',
                subject: '',
                chapter: '',
                topic: '',
                targetCount: 0,
                durationMinutes: 0,
              })
            }
            className="group bg-white border border-slate-200 hover:border-blue-400 rounded-2xl p-5 text-left transition-colors"
          >
            <InfinityIcon className="w-5 h-5 text-amber-600 mb-3" />
            <p className="text-sm font-semibold text-slate-900">Endless PYQ Stream</p>
            <p className="text-xs text-slate-500 mt-1">Continuous exam practice</p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('tests')}
            className="group bg-white border border-slate-200 hover:border-blue-400 rounded-2xl p-5 text-left transition-colors"
          >
            <Compass className="w-5 h-5 text-purple-700 mb-3" />
            <p className="text-sm font-semibold text-slate-900">Full 3h CBT Mock</p>
            <p className="text-xs text-slate-500 mt-1">Exact paper presets</p>
          </button>
        </div>
      </section>

      {/* Priority Weak Topics + Recent Sessions Split */}
      <section className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Priority topics to drill</h2>
            <button
              type="button"
              onClick={() => onNavigate('analytics')}
              className="text-xs font-medium text-blue-700 hover:underline"
            >
              Open Analytics
            </button>
          </div>
          {weakTopics.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm font-medium text-slate-700">No weak topics flagged yet</p>
              <p className="text-xs text-slate-500 mt-1">
                Complete a practice set so we can map your strengths and accuracy gaps.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {weakTopics.map((t) => (
                <div
                  key={t.id}
                  className="px-6 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-slate-900 truncate">{t.topic}</p>
                    <p className="text-xs text-slate-500 truncate mt-0.5">
                      {t.subject} · {t.chapter}
                    </p>
                  </div>
                  <div className="flex items-center gap-4 shrink-0">
                    <span className="text-xs font-mono font-semibold text-slate-700 tabular-nums">
                      {t.masteryScore}%
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onQuickLaunch({
                          exam: profile.activeExam,
                          mode: 'chapter',
                          questionType: 'mixed',
                          sourceMix: 'all',
                          difficulty: 'exam',
                          subject: t.subject,
                          chapter: t.chapter,
                          topic: t.topic,
                          subjects: [t.subject],
                          chapters: [t.chapter],
                          topics: [t.topic],
                          targetCount: 8,
                          durationMinutes: 15,
                        })
                      }
                      className="text-xs font-semibold text-blue-700 hover:underline whitespace-nowrap"
                    >
                      Drill
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Recent sessions</h2>
            <button
              type="button"
              onClick={() => onNavigate('notebook')}
              className="text-xs font-medium text-blue-700 hover:underline"
            >
              Notebook
            </button>
          </div>
          {recentSessions.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm font-medium text-slate-700">No sessions yet</p>
              <p className="text-xs text-slate-500 mt-1">
                Start your first {examSpec.shortName} drill above.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentSessions.map((s) => {
                const att = s.correctCount + s.incorrectCount;
                const acc = att > 0 ? Math.round((s.correctCount / att) * 100) : 0;
                return (
                  <div
                    key={s.id}
                    className="px-6 py-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-900 truncate capitalize">
                        {s.chapter || s.subject || `${s.mode} session`}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5 capitalize">
                        {s.mode} · {formatDateShort(s.createdAt)}
                      </p>
                    </div>
                    <div className="text-right shrink-0 font-mono tabular-nums">
                      <p className="text-xs font-semibold text-slate-900">{acc}%</p>
                      <p className="text-[11px] text-slate-500">
                        {s.correctCount}/{att}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
