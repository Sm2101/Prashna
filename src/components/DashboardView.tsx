import { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  BookOpenText,
  Calendar,
  CheckCircle2,
  Compass,
  Flame,
  Infinity as InfinityIcon,
  Moon,
  MoonStar,
  Play,
  Sun,
  Target,
  Timer,
  TrendingUp,
  X,
} from 'lucide-react';
import { getExamSpec } from '../data/examCatalog';
import { clearSavedSession, loadSavedSession } from '../lib/resumeSession';
import type {
  ExamId,
  PracticeConfig,
  PracticeSession,
  ThemeId,
  TopicStat,
  UserProfile,
} from '../types/exam';

interface DashboardViewProps {
  profile: UserProfile;
  topicStats: TopicStat[];
  sessions: PracticeSession[];
  onQuickLaunch: (config: PracticeConfig) => void;
  onNavigate: (tab: 'practice' | 'pyq' | 'analytics' | 'notebook') => void;
  theme: ThemeId;
  themeLabel: string;
  nextThemeLabel: string;
  onCycleTheme: () => void;
}

function getTodayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getExamDateKey(exam: ExamId): string {
  return `prashna_exam_date_${exam}`;
}

function readStoredExamDate(exam: ExamId): string {
  try {
    return window.localStorage.getItem(getExamDateKey(exam)) ?? '';
  } catch {
    return '';
  }
}

function daysUntil(isoDate: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const [y, m, d] = isoDate.split('-').map(Number);
  const target = new Date(y, m - 1, d).getTime();
  return Math.round((target - today) / 86400000);
}

export function DashboardView({
  profile,
  topicStats,
  sessions,
  onQuickLaunch,
  onNavigate,
  theme,
  themeLabel,
  nextThemeLabel,
  onCycleTheme,
}: DashboardViewProps) {
  const ThemeIcon =
    theme === 'dark'
      ? Moon
      : theme === 'sepia'
      ? BookOpenText
      : theme === 'midnight'
      ? MoonStar
      : Sun;
  const examSpec = getExamSpec(profile.activeExam);
  const examStats = topicStats.filter((t) => t.exam === profile.activeExam);
  const weakTopics = examStats.filter((t) => t.status === 'weak').slice(0, 5);
  const recentSessions = sessions.slice(0, 5);

  const [examDates, setExamDates] = useState<Partial<Record<ExamId, string>>>(() => ({
    [profile.activeExam]: readStoredExamDate(profile.activeExam),
  }));
  const [resumeDismissed, setResumeDismissed] = useState(false);

  const storedExamDate = examDates[profile.activeExam] ?? readStoredExamDate(profile.activeExam);
  const examDaysLeft = daysUntil(storedExamDate);
  const savedSession = !resumeDismissed ? loadSavedSession(profile.uid) : null;

  const handleExamDateChange = (nextDate: string) => {
    setExamDates((prev) => ({ ...prev, [profile.activeExam]: nextDate }));
    try {
      if (nextDate) {
        window.localStorage.setItem(getExamDateKey(profile.activeExam), nextDate);
      } else {
        window.localStorage.removeItem(getExamDateKey(profile.activeExam));
      }
    } catch {
      // Ignore storage errors
    }
  };

  const todayCount = profile.lastActiveDate === getTodayIso() ? profile.todayCount : 0;
  const goalPct = Math.min(100, Math.round((todayCount / Math.max(1, profile.dailyGoal)) * 100));
  const overallAccuracy =
    profile.totalAttempted > 0
      ? Math.round((profile.totalCorrect / profile.totalAttempted) * 100)
      : 0;

  const avgTimeSec = (() => {
    const totalAttempts = examStats.reduce((sum, s) => sum + s.attempts, 0);
    const totalMs = examStats.reduce((sum, s) => sum + s.totalTimeMs, 0);
    return totalAttempts > 0 ? Math.round(totalMs / totalAttempts / 1000) : 0;
  })();

  const buildBaseConfig = (exam: ExamId): Omit<PracticeConfig, 'mode'> => ({
    exam,
    questionType: 'mixed',
    sourceMix: 'all',
    difficulty: 'exam',
    subject: '',
    chapter: '',
    topic: '',
    targetCount: 10,
    durationMinutes: examSpec.defaultDurationMinutes,
  });

  return (
    <div className="space-y-8">
      {/* Greeting Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500 mb-1">
            {examSpec.name} · {examSpec.conductingBody} · {examSpec.markingSummary}
          </p>
          <h1 className="font-display text-2xl lg:text-3xl font-bold text-slate-900 tracking-tight">
            Ready to practice, {profile.displayName.split(' ')[0]}
          </h1>
        </div>
        <div className="flex items-center gap-2.5 self-start sm:self-auto shrink-0">
          <button
            type="button"
            onClick={onCycleTheme}
            title={`Theme: ${themeLabel} (click for ${nextThemeLabel})`}
            aria-label={`Current theme ${themeLabel}. Switch to ${nextThemeLabel}`}
            className="inline-flex items-center gap-2 px-3 py-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:border-blue-600 hover:text-slate-900 rounded-lg transition-colors whitespace-nowrap"
          >
            <ThemeIcon
              className={`w-4 h-4 shrink-0 ${
                theme === 'light'
                  ? 'text-amber-500'
                  : theme === 'sepia'
                  ? 'text-amber-700'
                  : 'text-blue-700'
              }`}
            />
            <span>{themeLabel}</span>
          </button>
          <button
            onClick={() => onNavigate('practice')}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            Custom session
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Resume Unfinished Session Banner */}
      {savedSession && (
        <div className="bg-white border border-blue-200 rounded-xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-medium text-blue-700">Unfinished session saved</p>
            <p className="text-sm font-semibold text-slate-900 mt-0.5 truncate">
              {getExamSpec(savedSession.config.exam).shortName} · Question{' '}
              {savedSession.currentIdx + 1} of {savedSession.questions.length}
            </p>
            <p className="text-xs text-slate-500 mt-0.5">
              Your answers and timer were auto-saved on this device.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                clearSavedSession(profile.uid);
                setResumeDismissed(true);
              }}
              aria-label="Discard saved session"
              className="p-2 text-slate-500 hover:text-red-700 border border-slate-200 rounded-lg transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() =>
                onQuickLaunch({
                  ...savedSession.config,
                  resumeSession: true,
                })
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5" />
              Resume session
            </button>
          </div>
        </div>
      )}

      {/* Exam Countdown Bar */}
      <div className="bg-white border border-slate-200 rounded-xl px-5 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center shrink-0">
            <Calendar className="w-4 h-4 text-blue-700" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">
              {examSpec.shortName} Exam Countdown
            </p>
            <p className="font-display text-base font-bold text-slate-900">
              {examDaysLeft === null
                ? 'Set your target exam date'
                : examDaysLeft > 0
                ? `${examDaysLeft} ${examDaysLeft === 1 ? 'day' : 'days'} remaining`
                : examDaysLeft === 0
                ? 'Exam day is today — stay calm!'
                : `${Math.abs(examDaysLeft)} ${Math.abs(examDaysLeft) === 1 ? 'day' : 'days'} since target date`}
            </p>
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs text-slate-500 shrink-0">
          <span>Target date</span>
          <input
            type="date"
            value={storedExamDate}
            onChange={(e) => handleExamDateChange(e.target.value)}
            aria-label={`Target exam date for ${examSpec.shortName}`}
            className="px-3 py-1.5 text-xs font-mono text-slate-800 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/30"
          />
        </label>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
            <span>Daily goal</span>
            <span className="font-mono tabular-nums text-slate-700">{goalPct}%</span>
          </div>
          <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {todayCount} / {profile.dailyGoal}
          </p>
          <div className="mt-3 h-1.5 bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-blue-700 transition-all duration-300"
              style={{ width: `${goalPct}%` }}
            />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
            <span>Study streak</span>
            <Flame className="w-4 h-4 text-amber-600" />
          </div>
          <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {profile.currentStreak} {profile.currentStreak === 1 ? 'day' : 'days'}
          </p>
          <p className="text-xs text-slate-500 mt-2 font-mono tabular-nums">
            Best: {profile.longestStreak} {profile.longestStreak === 1 ? 'day' : 'days'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
            <span>Overall accuracy</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {profile.totalAttempted > 0 ? `${overallAccuracy}%` : '—'}
          </p>
          <p className="text-xs text-slate-500 mt-2 font-mono tabular-nums">
            {profile.totalCorrect} correct of {profile.totalAttempted}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
            <span>Avg solve time</span>
            <TrendingUp className="w-4 h-4 text-slate-500" />
          </div>
          <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {avgTimeSec > 0 ? `${avgTimeSec}s` : '—'}
          </p>
          <p className="text-xs text-slate-500 mt-2">
            {weakTopics.length > 0
              ? `${weakTopics.length} weak ${weakTopics.length === 1 ? 'topic' : 'topics'} flagged`
              : 'No weak topics flagged yet'}
          </p>
        </div>
      </div>

      {/* Quick Launch Practice Modes */}
      <div>
        <h2 className="font-display text-lg font-semibold text-slate-900 mb-4">
          Start practicing
        </h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <button
            onClick={() =>
              onQuickLaunch({
                ...buildBaseConfig(profile.activeExam),
                mode: 'timed',
                targetCount: 10,
                durationMinutes: 20,
              })
            }
            className="text-left bg-white border border-slate-200 hover:border-blue-600 rounded-xl p-5 transition-colors group"
          >
            <Timer className="w-5 h-5 text-blue-700 mb-3" />
            <p className="font-display text-base font-semibold text-slate-900 group-hover:text-blue-700 transition-colors">
              Timed Test
            </p>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              10 mixed questions · 20 min countdown
            </p>
          </button>

          <button
            onClick={() =>
              onQuickLaunch({
                ...buildBaseConfig(profile.activeExam),
                mode: 'endless',
                targetCount: 0,
              })
            }
            className="text-left bg-white border border-slate-200 hover:border-blue-600 rounded-xl p-5 transition-colors group"
          >
            <InfinityIcon className="w-5 h-5 text-blue-700 mb-3" />
            <p className="font-display text-base font-semibold text-slate-900 group-hover:text-blue-700 transition-colors">
              Endless Stream
            </p>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              Continuous MCQ &amp; numerical flow
            </p>
          </button>

          <button
            onClick={() =>
              onQuickLaunch({
                ...buildBaseConfig(profile.activeExam),
                mode: 'targeted',
                targetCount: 8,
                focusTopics: weakTopics.map((w) => ({
                  subject: w.subject,
                  chapter: w.chapter,
                  topic: w.topic,
                })),
              })
            }
            className="text-left bg-white border border-slate-200 hover:border-blue-600 rounded-xl p-5 transition-colors group"
          >
            <Target className="w-5 h-5 text-blue-700 mb-3" />
            <p className="font-display text-base font-semibold text-slate-900 group-hover:text-blue-700 transition-colors">
              Weak-Area Drill
            </p>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              {weakTopics.length > 0
                ? `Targets your ${weakTopics.length} lowest topics`
                : '8-question diagnostic drill'}
            </p>
          </button>

          <button
            onClick={() => onNavigate('practice')}
            className="text-left bg-white border border-slate-200 hover:border-blue-600 rounded-xl p-5 transition-colors group"
          >
            <Compass className="w-5 h-5 text-blue-700 mb-3" />
            <p className="font-display text-base font-semibold text-slate-900 group-hover:text-blue-700 transition-colors">
              Chapter Practice
            </p>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              Choose subject, chapter, and type
            </p>
          </button>
        </div>
      </div>

      {/* Weakest Topics + Recent Sessions Split */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Weakest Topics */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Priority weak topics
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Chapters where accuracy drops below exam readiness
              </p>
            </div>
            <button
              onClick={() => onNavigate('analytics')}
              className="text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap"
            >
              View analytics
            </button>
          </div>

          {weakTopics.length === 0 ? (
            <div className="p-8 text-center">
              <BookOpen className="w-8 h-8 text-slate-400 mx-auto mb-3" />
              <p className="text-sm font-medium text-slate-900">
                Complete a quick drill to surface weak areas
              </p>
              <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto leading-relaxed">
                As you answer MCQ and numerical questions, Prashna automatically tracks accuracy and
                timing per topic for {examSpec.name}.
              </p>
              <button
                onClick={() =>
                  onQuickLaunch({
                    ...buildBaseConfig(profile.activeExam),
                    mode: 'targeted',
                    targetCount: 5,
                  })
                }
                className="mt-4 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap"
              >
                Start 5-question diagnostic
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {weakTopics.map((stat) => {
                const answered = stat.correct + stat.incorrect;
                const acc = answered > 0 ? Math.round((stat.correct / answered) * 100) : 0;
                return (
                  <div
                    key={stat.id}
                    className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">{stat.topic}</p>
                      <p className="text-xs text-slate-500 truncate mt-0.5">
                        {stat.subject} · {stat.chapter}
                      </p>
                    </div>
                    <div className="flex items-center gap-4 shrink-0">
                      <div className="text-right">
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-red-700">
                          <AlertCircle className="w-3.5 h-3.5" />
                          Weak
                        </span>
                        <p className="font-mono text-xs text-slate-500 tabular-nums">
                          {acc}% ({stat.attempts} q)
                        </p>
                      </div>
                      <button
                        onClick={() =>
                          onQuickLaunch({
                            ...buildBaseConfig(stat.exam),
                            mode: 'chapter',
                            subject: stat.subject,
                            chapter: stat.chapter,
                            topic: stat.topic,
                            targetCount: 5,
                          })
                        }
                        className="px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md transition-colors whitespace-nowrap"
                      >
                        Drill
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Recent Sessions */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Recent sessions
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">Latest cloud-synced practice history</p>
            </div>
            <button
              onClick={() => onNavigate('pyq')}
              className="text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap"
            >
              Find PYQs
            </button>
          </div>

          {recentSessions.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm text-slate-600">No sessions recorded yet.</p>
              <p className="text-xs text-slate-500 mt-1">
                Your timed tests and endless streams will appear here.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {recentSessions.map((sess) => {
                const modeLabel =
                  sess.mode === 'timed'
                    ? 'Timed Test'
                    : sess.mode === 'endless'
                    ? 'Endless Stream'
                    : sess.mode === 'targeted'
                    ? 'Weak-Area Drill'
                    : 'Chapter Practice';
                return (
                  <div key={sess.id} className="px-5 py-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">{modeLabel}</p>
                      <p className="text-xs text-slate-500 truncate mt-0.5">
                        {getExamSpec(sess.exam).shortName}
                        {sess.subject ? ` · ${sess.subject}` : ''}
                        {' · '}
                        {sess.questionType.toUpperCase()}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                        {sess.score}/{sess.maxScore || 0}
                      </p>
                      <p className="font-mono text-xs text-slate-500 tabular-nums">
                        {sess.correctCount}✓ · {sess.incorrectCount}✗
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
