import { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { EXAM_LIST, getExamSpec } from '../data/examCatalog';
import { fetchSessionAttempts } from '../lib/db';
import { MathText } from './MathText';
import type {
  AttemptRecord,
  ExamId,
  MasteryStatus,
  PracticeConfig,
  PracticeSession,
  TopicStat,
} from '../types/exam';

interface AnalyticsViewProps {
  uid: string;
  activeExam: ExamId;
  topicStats: TopicStat[];
  sessions: PracticeSession[];
  onDrillTopic: (config: PracticeConfig) => void;
}

export function AnalyticsView({
  uid,
  activeExam,
  topicStats,
  sessions,
  onDrillTopic,
}: AnalyticsViewProps) {
  const [selectedExam, setSelectedExam] = useState<ExamId>(activeExam);
  const [statusFilter, setStatusFilter] = useState<'all' | MasteryStatus>('all');
  const [expandedSessionId, setExpandedSessionId] = useState<string | null>(null);
  const [sessionAttempts, setSessionAttempts] = useState<Record<string, AttemptRecord[]>>({});
  const [loadingAttempts, setLoadingAttempts] = useState(false);

  const examStats = useMemo(
    () => topicStats.filter((t) => t.exam === selectedExam),
    [topicStats, selectedExam]
  );

  const filteredStats = useMemo(() => {
    const base =
      statusFilter === 'all'
        ? examStats
        : examStats.filter((t) => t.status === statusFilter);
    return [...base].sort((a, b) => a.masteryScore - b.masteryScore);
  }, [examStats, statusFilter]);

  const subjectChartData = useMemo(() => {
    const buckets = new Map<string, { subject: string; correct: number; answered: number }>();
    for (const s of examStats) {
      const curr = buckets.get(s.subject) ?? { subject: s.subject, correct: 0, answered: 0 };
      curr.correct += s.correct;
      curr.answered += s.correct + s.incorrect;
      buckets.set(s.subject, curr);
    }
    return Array.from(buckets.values()).map((b) => ({
      subject: b.subject,
      accuracy: b.answered > 0 ? Math.round((b.correct / b.answered) * 100) : 0,
      answered: b.answered,
    }));
  }, [examStats]);

  const counts = useMemo(() => {
    let weak = 0;
    let improving = 0;
    let strong = 0;
    for (const s of examStats) {
      if (s.status === 'weak') weak += 1;
      else if (s.status === 'improving') improving += 1;
      else strong += 1;
    }
    return { weak, improving, strong };
  }, [examStats]);

  const handleToggleSession = async (sessionId: string) => {
    if (expandedSessionId === sessionId) {
      setExpandedSessionId(null);
      return;
    }
    setExpandedSessionId(sessionId);
    if (!sessionAttempts[sessionId]) {
      setLoadingAttempts(true);
      try {
        const list = await fetchSessionAttempts(uid, sessionId);
        setSessionAttempts((prev) => ({ ...prev, [sessionId]: list }));
      } finally {
        setLoadingAttempts(false);
      }
    }
  };

  const examSessions = useMemo(
    () => sessions.filter((s) => s.exam === selectedExam),
    [sessions, selectedExam]
  );

  return (
    <div className="max-w-6xl space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl lg:text-3xl font-bold text-slate-900 tracking-tight">
            Performance &amp; weak-area analytics
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Inspect chapter accuracy, solve time, and session history across each exam track.
          </p>
        </div>

        <select
          value={selectedExam}
          onChange={(e) => setSelectedExam(e.target.value as ExamId)}
          aria-label="Filter analytics by exam"
          className="px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/30 self-start sm:self-auto"
        >
          {EXAM_LIST.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
      </div>

      {/* Mastery Counts */}
      <div className="grid sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 mb-1">
            <AlertCircle className="w-3.5 h-3.5" />
            Weak topics
          </div>
          <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {counts.weak}
          </p>
          <p className="text-xs text-slate-500 mt-1">Mastery score below 45%</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 mb-1">
            <TrendingUp className="w-3.5 h-3.5" />
            Improving
          </div>
          <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {counts.improving}
          </p>
          <p className="text-xs text-slate-500 mt-1">Mastery score 45% to 74%</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 mb-1">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Strong
          </div>
          <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {counts.strong}
          </p>
          <p className="text-xs text-slate-500 mt-1">Mastery score 75% and above</p>
        </div>
      </div>

      {/* Subject Accuracy Chart */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="mb-4">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Accuracy by subject · {getExamSpec(selectedExam).name}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Percentage of answered questions solved correctly
          </p>
        </div>

        {subjectChartData.length === 0 ? (
          <div className="h-52 flex items-center justify-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-lg">
            Answer a few questions in {getExamSpec(selectedExam).shortName} to populate this chart.
          </div>
        ) : (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={subjectChartData} margin={{ top: 8, right: 16, left: -12, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="subject"
                  tick={{ fill: '#475569', fontSize: 12 }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  unit="%"
                  tick={{ fill: '#64748B', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(148, 163, 184, 0.14)' }}
                  formatter={(value: unknown) => [`${value}%`, 'Accuracy']}
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '12px',
                    backgroundColor: '#ffffff',
                    color: '#0f172a',
                  }}
                />
                <Bar dataKey="accuracy" radius={[6, 6, 0, 0]} maxBarSize={56}>
                  {subjectChartData.map((entry) => (
                    <Cell
                      key={entry.subject}
                      fill={
                        entry.accuracy >= 75
                          ? '#059669'
                          : entry.accuracy >= 45
                          ? '#D97706'
                          : '#DC2626'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Topic Mastery Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Topic mastery breakdown
          </h2>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'weak', label: 'Weak' },
                { id: 'improving', label: 'Improving' },
                { id: 'strong', label: 'Strong' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                onClick={() => setStatusFilter(opt.id)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  statusFilter === opt.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {filteredStats.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No topics match this filter yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Topic</th>
                  <th className="py-3 px-4">Subject / Chapter</th>
                  <th className="py-3 px-4 text-right">Attempts</th>
                  <th className="py-3 px-4 text-right">Accuracy</th>
                  <th className="py-3 px-4 text-right">Avg Time</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filteredStats.map((stat) => {
                  const answered = stat.correct + stat.incorrect;
                  const acc = answered > 0 ? Math.round((stat.correct / answered) * 100) : 0;
                  const avgSec =
                    stat.attempts > 0 ? Math.round(stat.totalTimeMs / stat.attempts / 1000) : 0;
                  return (
                    <tr key={stat.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-medium text-slate-900">
                        <MathText text={stat.topic} />
                      </td>
                      <td className="py-3 px-4 text-slate-600 text-xs">
                        {stat.subject} · <MathText text={stat.chapter} />
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                        {stat.attempts}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                        {acc}%
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                        {avgSec}s
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 text-xs font-medium ${
                            stat.status === 'strong'
                              ? 'text-emerald-700'
                              : stat.status === 'improving'
                              ? 'text-amber-700'
                              : 'text-red-700'
                          }`}
                        >
                          {stat.status === 'strong' ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          ) : stat.status === 'improving' ? (
                            <TrendingUp className="w-3.5 h-3.5" />
                          ) : (
                            <AlertCircle className="w-3.5 h-3.5" />
                          )}
                          {stat.status === 'strong'
                            ? 'Strong'
                            : stat.status === 'improving'
                            ? 'Improving'
                            : 'Weak'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          onClick={() =>
                            onDrillTopic({
                              exam: stat.exam,
                              mode: 'chapter',
                              questionType: 'mixed',
                              sourceMix: 'all',
                              difficulty: 'exam',
                              subject: stat.subject,
                              chapter: stat.chapter,
                              topic: stat.topic,
                              targetCount: 5,
                              durationMinutes: 15,
                            })
                          }
                          className="text-xs font-medium text-blue-700 hover:text-blue-800 hover:underline"
                        >
                          Drill
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Session History */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Session log · {getExamSpec(selectedExam).shortName}
          </h2>
        </div>

        {examSessions.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No completed sessions logged for this exam yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {examSessions.map((sess) => {
              const expanded = expandedSessionId === sess.id;
              const attempts = sessionAttempts[sess.id] ?? [];
              return (
                <div key={sess.id}>
                  <button
                    onClick={() => void handleToggleSession(sess.id)}
                    className="w-full px-6 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50 transition-colors text-left"
                  >
                    <div>
                      <p className="text-sm font-medium text-slate-900 capitalize">
                        {sess.mode} session
                        {sess.subject ? ` · ${sess.subject}` : ''}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {sess.questionType.toUpperCase()} · {sess.difficulty} ·{' '}
                        {sess.answeredCount} answered
                      </p>
                    </div>
                    <div className="flex items-center gap-4 shrink-0">
                      <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                        {sess.score}/{sess.maxScore}
                      </span>
                      {expanded ? (
                        <ChevronUp className="w-4 h-4 text-slate-400" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-400" />
                      )}
                    </div>
                  </button>

                  {expanded && (
                    <div className="px-6 pb-5 pt-2 bg-slate-50 border-t border-slate-100 space-y-3">
                      {loadingAttempts && attempts.length === 0 ? (
                        <p className="text-xs text-slate-500">Loading attempts...</p>
                      ) : attempts.length === 0 ? (
                        <p className="text-xs text-slate-500">No individual attempts saved.</p>
                      ) : (
                        attempts.map((a, idx) => (
                          <div key={a.id} className="text-xs space-y-1 pb-2.5 border-b border-slate-200 last:border-b-0 last:pb-0">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-slate-500">
                                Q{idx + 1} · {a.topic}
                              </span>
                              <span
                                className={`font-medium ${
                                  a.result === 'correct'
                                    ? 'text-emerald-700'
                                    : a.result === 'incorrect'
                                    ? 'text-red-700'
                                    : 'text-slate-500'
                                }`}
                              >
                                {a.result} ({a.marksDelta > 0 ? `+${a.marksDelta}` : a.marksDelta})
                              </span>
                            </div>
                            <p className="text-slate-800">{a.prompt}</p>
                            <p className="font-mono text-slate-500">
                              Key: {a.correctAnswer}
                              {a.studentAnswer ? ` · You: ${a.studentAnswer}` : ''}
                            </p>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
