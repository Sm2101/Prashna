import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  Sparkles,
  Target,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { getExamSpec } from '../data/examCatalog';
import { loadCbtHistory } from '../lib/cbtStorage';
import { MathText } from './MathText';
import type {
  PracticeConfig,
  PracticeSession,
  TopicStat,
} from '../types/exam';

interface AnalyticsViewProps {
  uid: string;
  activeExam: PracticeConfig['exam'];
  topicStats: TopicStat[];
  sessions: PracticeSession[];
  onDrillTopic: (config: PracticeConfig) => void;
}

type ChapterQuadrant = 'mastered' | 'speed_trap' | 'silly_mistake' | 'concept_gap';

interface ChapterSummary {
  key: string;
  subject: string;
  chapter: string;
  attempts: number;
  correct: number;
  incorrect: number;
  accuracy: number;
  avgSec: number;
  masteryScore: number;
  negMarksLost: number;
  quadrant: ChapterQuadrant;
}

const QUADRANT_META: Record<
  ChapterQuadrant,
  { label: string; colorClass: string; advice: string }
> = {
  mastered: {
    label: 'Strong & Fast',
    colorClass: 'text-emerald-700',
    advice: 'Maintain with periodic mixed mocks.',
  },
  speed_trap: {
    label: 'Slow but Accurate',
    colorClass: 'text-amber-700',
    advice: 'Concept is solid — run timed drills to cut solve time.',
  },
  silly_mistake: {
    label: 'Fast & Wrong',
    colorClass: 'text-orange-700',
    advice: 'Slow down slightly and verify signs/units before submitting.',
  },
  concept_gap: {
    label: 'Concept Gap',
    colorClass: 'text-red-700',
    advice: 'Revisit core theory & solve guided foundation problems.',
  },
};

function formatDateShort(ts?: { toDate?: () => Date; seconds?: number } | number): string {
  try {
    const d =
      typeof ts === 'number'
        ? new Date(ts)
        : ts?.toDate
        ? ts.toDate()
        : ts?.seconds
        ? new Date(ts.seconds * 1000)
        : null;
    if (!d) return '';
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  } catch {
    return '';
  }
}

export function AnalyticsView({
  uid,
  activeExam,
  topicStats,
  sessions,
  onDrillTopic,
}: AnalyticsViewProps) {
  const examSpec = getExamSpec(activeExam);
  const [quadrantFilter, setQuadrantFilter] = useState<'all' | ChapterQuadrant>('all');

  const cbtHistory = useMemo(
    () => loadCbtHistory(uid).filter((h) => h.exam === activeExam),
    [uid, activeExam]
  );

  const examStats = useMemo(
    () => topicStats.filter((t) => t.exam === activeExam),
    [topicStats, activeExam]
  );

  const examSessions = useMemo(
    () => sessions.filter((s) => s.exam === activeExam),
    [sessions, activeExam]
  );

  // Aggregate topic stats into chapter-level diagnostics (speed vs accuracy quadrant)
  const chapterSummaries = useMemo<ChapterSummary[]>(() => {
    const map = new Map<
      string,
      {
        subject: string;
        chapter: string;
        attempts: number;
        correct: number;
        incorrect: number;
        totalTimeMs: number;
        masterySum: number;
        count: number;
      }
    >();

    for (const stat of examStats) {
      const key = `${stat.subject}__${stat.chapter}`;
      const existing = map.get(key) ?? {
        subject: stat.subject,
        chapter: stat.chapter,
        attempts: 0,
        correct: 0,
        incorrect: 0,
        totalTimeMs: 0,
        masterySum: 0,
        count: 0,
      };
      existing.attempts += stat.attempts;
      existing.correct += stat.correct;
      existing.incorrect += stat.incorrect;
      existing.totalTimeMs += stat.totalTimeMs;
      existing.masterySum += stat.masteryScore;
      existing.count += 1;
      map.set(key, existing);
    }

    const negPenalty = Math.abs(examSpec.incorrectMarks);
    const list: ChapterSummary[] = [];
    for (const [key, v] of map.entries()) {
      const answered = v.correct + v.incorrect;
      const accuracy = answered > 0 ? Math.round((v.correct / answered) * 100) : 0;
      const avgSec = v.attempts > 0 ? Math.round(v.totalTimeMs / v.attempts / 1000) : 0;
      const masteryScore = v.count > 0 ? Math.round(v.masterySum / v.count) : 0;

      let quadrant: ChapterQuadrant = 'concept_gap';
      if (accuracy >= 70 && avgSec <= 95) quadrant = 'mastered';
      else if (accuracy >= 70 && avgSec > 95) quadrant = 'speed_trap';
      else if (accuracy < 70 && avgSec > 0 && avgSec < 35) quadrant = 'silly_mistake';
      else quadrant = 'concept_gap';

      list.push({
        key,
        subject: v.subject,
        chapter: v.chapter,
        attempts: v.attempts,
        correct: v.correct,
        incorrect: v.incorrect,
        accuracy,
        avgSec,
        masteryScore,
        negMarksLost: v.incorrect * negPenalty,
        quadrant,
      });
    }

    return list.sort((a, b) => a.accuracy - b.accuracy || b.incorrect - a.incorrect);
  }, [examStats, examSpec.incorrectMarks]);

  // Subject accuracy bar data
  const subjectData = useMemo(() => {
    const map = new Map<string, { subject: string; correct: number; incorrect: number; masterySum: number; count: number }>();
    for (const stat of examStats) {
      const cur = map.get(stat.subject) ?? {
        subject: stat.subject,
        correct: 0,
        incorrect: 0,
        masterySum: 0,
        count: 0,
      };
      cur.correct += stat.correct;
      cur.incorrect += stat.incorrect;
      cur.masterySum += stat.masteryScore;
      cur.count += 1;
      map.set(stat.subject, cur);
    }
    return Array.from(map.values()).map((s) => {
      const answered = s.correct + s.incorrect;
      return {
        subject: s.subject,
        accuracy: answered > 0 ? Math.round((s.correct / answered) * 100) : 0,
        mastery: s.count > 0 ? Math.round(s.masterySum / s.count) : 0,
        answered,
      };
    });
  }, [examStats]);

  // Accuracy trend combining sessions and CBT history chronologically
  const trendData = useMemo(() => {
    const points: { ts: number; label: string; accuracy: number; kind: string }[] = [];

    for (const s of examSessions) {
      const answered = s.correctCount + s.incorrectCount;
      if (answered === 0) continue;
      const ms = s.createdAt?.toDate
        ? s.createdAt.toDate().getTime()
        : s.createdAt?.seconds
        ? s.createdAt.seconds * 1000
        : Date.now();
      points.push({
        ts: ms,
        label: formatDateShort(ms),
        accuracy: Math.round((s.correctCount / answered) * 100),
        kind: 'Practice',
      });
    }

    for (const c of cbtHistory) {
      points.push({
        ts: c.completedAt,
        label: `${formatDateShort(c.completedAt)} CBT`,
        accuracy: c.accuracy,
        kind: 'CBT Mock',
      });
    }

    return points.sort((a, b) => a.ts - b.ts).slice(-14);
  }, [examSessions, cbtHistory]);

  // Smart totals & deterministic actionable diagnosis
  const totals = useMemo(() => {
    const attempts = examStats.reduce((sum, s) => sum + s.attempts, 0);
    const correct = examStats.reduce((sum, s) => sum + s.correct, 0);
    const incorrect = examStats.reduce((sum, s) => sum + s.incorrect, 0);
    const timeMs = examStats.reduce((sum, s) => sum + s.totalTimeMs, 0);
    const answered = correct + incorrect;
    const accuracy = answered > 0 ? Math.round((correct / answered) * 100) : 0;
    const avgSec = attempts > 0 ? Math.round(timeMs / attempts / 1000) : 0;
    const negMarksLost = incorrect * Math.abs(examSpec.incorrectMarks);
    const sillyCount = chapterSummaries.filter((c) => c.quadrant === 'silly_mistake').length;
    const slowCount = chapterSummaries.filter((c) => c.quadrant === 'speed_trap').length;
    const gapCount = chapterSummaries.filter((c) => c.quadrant === 'concept_gap').length;
    return {
      attempts,
      correct,
      incorrect,
      accuracy,
      avgSec,
      negMarksLost,
      sillyCount,
      slowCount,
      gapCount,
    };
  }, [examStats, chapterSummaries, examSpec.incorrectMarks]);

  const topActionChapter = chapterSummaries[0] ?? null;

  const filteredChapters = useMemo(() => {
    if (quadrantFilter === 'all') return chapterSummaries;
    return chapterSummaries.filter((c) => c.quadrant === quadrantFilter);
  }, [chapterSummaries, quadrantFilter]);

  const hasData = examStats.length > 0 || cbtHistory.length > 0;

  if (!hasData) {
    return (
      <div className="max-w-3xl mx-auto py-12">
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-3">
          <Sparkles className="w-8 h-8 text-blue-700 mx-auto" />
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Smart Analytics unlocks after your first set
          </h1>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            Complete a {examSpec.shortName} practice session or CBT mock so we can calculate your
            speed-vs-accuracy matrix, silly-mistake alerts, and score trend.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <p className="text-xs font-medium text-blue-700 mb-1">
          {examSpec.name} · Smart Performance Diagnosis
        </p>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
          Analytics &amp; Study Insights
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Live breakdown calculated from your actual practice attempts, solve times, and CBT mocks.
        </p>
      </div>

      {/* Next Best Action Banner (deterministic, real data) */}
      {topActionChapter && (
        <section className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="space-y-1.5 min-w-0">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700">
              <Sparkles className="w-3.5 h-3.5" />
              Recommended next step
            </p>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Focus on <MathText text={topActionChapter.chapter} /> ({topActionChapter.subject})
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed max-w-2xl">
              {QUADRANT_META[topActionChapter.quadrant].label} — {topActionChapter.accuracy}% accuracy
              across {topActionChapter.attempts} attempts ({topActionChapter.avgSec}s avg).{' '}
              {QUADRANT_META[topActionChapter.quadrant].advice}
              {totals.negMarksLost > 0 && (
                <>
                  {' '}
                  Total negative marks lost so far:{' '}
                  <span className="font-mono font-semibold text-red-700">-{totals.negMarksLost}</span>.
                </>
              )}
            </p>
          </div>

          <button
            type="button"
            onClick={() =>
              onDrillTopic({
                exam: activeExam,
                mode: 'chapter',
                questionType: 'mixed',
                sourceMix: 'all',
                difficulty: topActionChapter.quadrant === 'concept_gap' ? 'foundation' : 'exam',
                subject: topActionChapter.subject,
                chapter: topActionChapter.chapter,
                topic: '',
                subjects: [topActionChapter.subject],
                chapters: [topActionChapter.chapter],
                targetCount: 10,
                durationMinutes: 18,
              })
            }
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            Drill this chapter
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </section>
      )}

      {/* KPI Summary Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <p className="text-xs text-slate-500 font-medium inline-flex items-center gap-1.5">
            <Target className="w-3.5 h-3.5 text-blue-700" />
            Accuracy
          </p>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {totals.accuracy}%
          </p>
          <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            {totals.correct} correct · {totals.incorrect} wrong
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <p className="text-xs text-slate-500 font-medium inline-flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-emerald-700" />
            Avg pace
          </p>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {totals.avgSec}s
          </p>
          <p className="mt-1 text-xs text-slate-500">per question attempted</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <p className="text-xs text-slate-500 font-medium inline-flex items-center gap-1.5">
            <Zap className="w-3.5 h-3.5 text-orange-600" />
            Silly-mistake zones
          </p>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {totals.sillyCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">fast (&lt;35s) &amp; under 70%</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <p className="text-xs text-slate-500 font-medium inline-flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-red-600" />
            Negative impact
          </p>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            -{totals.negMarksLost}
          </p>
          <p className="mt-1 text-xs text-slate-500">marks lost to wrong picks</p>
        </div>
      </section>

      {/* Charts Split: Accuracy Trend + Subject Breakdown */}
      <section className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 inline-flex items-center gap-1.5">
                <TrendingUp className="w-4 h-4 text-blue-700" />
                Accuracy trend
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">Practice sessions &amp; CBT mocks over time</p>
            </div>
          </div>
          {trendData.length === 0 ? (
            <p className="text-xs text-slate-500 py-14 text-center">
              Complete a second session to see your trend curve.
            </p>
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trendData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="accGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#1d4ed8" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#1d4ed8" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} unit="%" />
                  <Tooltip />
                  <Area
                    type="monotone"
                    dataKey="accuracy"
                    name="Accuracy %"
                    stroke="#1d4ed8"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#accGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-slate-900">Subject accuracy</h2>
            <p className="text-xs text-slate-500 mt-0.5">Compare readiness across sections</p>
          </div>
          {subjectData.length === 0 ? (
            <p className="text-xs text-slate-500 py-14 text-center">No subject data yet.</p>
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={subjectData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="subject" tick={{ fontSize: 11 }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} unit="%" />
                  <Tooltip />
                  <Bar dataKey="accuracy" name="Accuracy %" fill="#1d4ed8" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </section>

      {/* Speed vs Accuracy Chapter Diagnostic Matrix */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Chapter diagnostic matrix</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Grouped by speed vs accuracy to spot guessing, slow solves &amp; concept gaps.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5 text-[11px]">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'concept_gap', label: `Gaps (${totals.gapCount})` },
                { id: 'silly_mistake', label: `Silly (${totals.sillyCount})` },
                { id: 'speed_trap', label: `Slow (${totals.slowCount})` },
                { id: 'mastered', label: 'Strong' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setQuadrantFilter(f.id)}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                  quadrantFilter === f.id
                    ? 'bg-blue-700 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-6 font-semibold">Chapter</th>
                <th className="py-2.5 px-4 font-semibold">Diagnosis</th>
                <th className="py-2.5 px-4 font-semibold">Accuracy</th>
                <th className="py-2.5 px-4 font-semibold">Avg Time</th>
                <th className="py-2.5 px-4 font-semibold">Neg Loss</th>
                <th className="py-2.5 px-6 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredChapters.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    No chapters match this filter.
                  </td>
                </tr>
              ) : (
                filteredChapters.map((c) => {
                  const meta = QUADRANT_META[c.quadrant];
                  return (
                    <tr key={c.key} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-6">
                        <p className="font-semibold text-slate-900">
                          <MathText text={c.chapter} />
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {c.subject} · {c.attempts} Qs
                        </p>
                      </td>
                      <td className={`py-3 px-4 font-semibold whitespace-nowrap ${meta.colorClass}`}>
                        {meta.label}
                      </td>
                      <td className="py-3 px-4 font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                        {c.accuracy}%
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                        {c.avgSec}s
                      </td>
                      <td className="py-3 px-4 font-mono text-red-700 tabular-nums whitespace-nowrap">
                        {c.negMarksLost > 0 ? `-${c.negMarksLost}` : '0'}
                      </td>
                      <td className="py-3 px-6 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() =>
                            onDrillTopic({
                              exam: activeExam,
                              mode: 'chapter',
                              questionType: 'mixed',
                              sourceMix: 'all',
                              difficulty: c.quadrant === 'concept_gap' ? 'foundation' : 'exam',
                              subject: c.subject,
                              chapter: c.chapter,
                              topic: '',
                              subjects: [c.subject],
                              chapters: [c.chapter],
                              targetCount: 10,
                              durationMinutes: 18,
                            })
                          }
                          className="font-semibold text-blue-700 hover:underline"
                        >
                          Drill
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Integrated CBT Mock Attempts History */}
      {cbtHistory.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">CBT Mock Test History</h2>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              {cbtHistory.length} recorded
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-6 font-semibold">Paper</th>
                  <th className="py-2.5 px-4 font-semibold">Length</th>
                  <th className="py-2.5 px-4 font-semibold">Score</th>
                  <th className="py-2.5 px-4 font-semibold">Accuracy</th>
                  <th className="py-2.5 px-6 font-semibold text-right">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {cbtHistory.slice(0, 8).map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-6">
                      <p className="font-semibold text-slate-900">{item.title}</p>
                      <p className="text-[11px] text-slate-500">{item.shiftLabel}</p>
                    </td>
                    <td className="py-3 px-4 text-slate-600 whitespace-nowrap">{item.lengthLabel}</td>
                    <td className="py-3 px-4 font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      {item.score} / {item.maxScore}
                    </td>
                    <td className="py-3 px-4 font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      {item.accuracy}%
                    </td>
                    <td className="py-3 px-6 text-right text-slate-500 whitespace-nowrap">
                      {formatDateShort(item.completedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
