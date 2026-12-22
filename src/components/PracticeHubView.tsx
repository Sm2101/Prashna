import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Compass,
  Infinity as InfinityIcon,
  Target,
  Timer,
  Trash2,
  WifiOff,
} from 'lucide-react';
import { EXAM_LIST, getExamSpec } from '../data/examCatalog';
import { clearOfflinePack, getOfflinePack } from '../lib/offlinePack';
import type {
  DifficultyLevel,
  ExamId,
  PracticeConfig,
  PracticeMode,
  QuestionFormatPreference,
  SourceMix,
  TopicStat,
} from '../types/exam';

interface PracticeHubViewProps {
  activeExam: ExamId;
  topicStats: TopicStat[];
  onStartSession: (config: PracticeConfig) => void;
  onChangeExam: (exam: ExamId) => void;
}

export function PracticeHubView({
  activeExam,
  topicStats,
  onStartSession,
  onChangeExam,
}: PracticeHubViewProps) {
  const [exam, setExam] = useState<ExamId>(activeExam);
  const [mode, setMode] = useState<PracticeMode>('chapter');
  const [questionType, setQuestionType] = useState<QuestionFormatPreference>('mixed');
  const [sourceMix, setSourceMix] = useState<SourceMix>('all');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('exam');
  const [subject, setSubject] = useState('');
  const [chapter, setChapter] = useState('');
  const [topic, setTopic] = useState('');
  const [targetCount, setTargetCount] = useState(10);
  const [durationMinutes, setDurationMinutes] = useState(25);
  const [seedQuery, setSeedQuery] = useState('');
  const [error, setError] = useState('');
  const [offlineTick, setOfflineTick] = useState(0);

  const examSpec = getExamSpec(exam);
  const offlineQuestions = useMemo(
    () => getOfflinePack(exam),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [exam, offlineTick]
  );

  const selectedSubjectObj = useMemo(
    () => examSpec.subjects.find((s) => s.name === subject) ?? null,
    [examSpec, subject]
  );

  const selectedChapterObj = useMemo(
    () => selectedSubjectObj?.chapters.find((c) => c.name === chapter) ?? null,
    [selectedSubjectObj, chapter]
  );

  const weakTopicsForExam = useMemo(
    () =>
      topicStats
        .filter((t) => t.exam === exam && t.status !== 'strong')
        .sort((a, b) => a.masteryScore - b.masteryScore)
        .slice(0, 5),
    [topicStats, exam]
  );

  const handleExamSelect = (nextExam: ExamId) => {
    setExam(nextExam);
    setSubject('');
    setChapter('');
    setTopic('');
    setDurationMinutes(getExamSpec(nextExam).defaultDurationMinutes);
    onChangeExam(nextExam);
  };

  const handleLaunch = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (mode === 'timed' && (targetCount < 1 || targetCount > 60)) {
      setError('Choose between 1 and 60 questions for a timed test.');
      return;
    }
    if (mode === 'timed' && (durationMinutes < 2 || durationMinutes > 180)) {
      setError('Set test duration between 2 and 180 minutes.');
      return;
    }

    onStartSession({
      exam,
      mode,
      questionType,
      sourceMix,
      difficulty,
      subject,
      chapter,
      topic,
      targetCount: mode === 'endless' ? 0 : targetCount,
      durationMinutes,
      focusTopics:
        mode === 'targeted'
          ? weakTopicsForExam.map((t) => ({
              subject: t.subject,
              chapter: t.chapter,
              topic: t.topic,
            }))
          : undefined,
      seedQuery: seedQuery.trim(),
    });
  };

  const modes: { id: PracticeMode; label: string; desc: string; icon: typeof Timer }[] = [
    {
      id: 'timed',
      label: 'Timed Test',
      desc: 'Exam-hall countdown, full palette, final score report',
      icon: Timer,
    },
    {
      id: 'endless',
      label: 'Endless Stream',
      desc: 'Never-ending practice with automatic background prefetch',
      icon: InfinityIcon,
    },
    {
      id: 'targeted',
      label: 'Targeted Weak-Area',
      desc: 'Prioritizes your lowest-mastery chapters automatically',
      icon: Target,
    },
    {
      id: 'chapter',
      label: 'Chapter & Topic',
      desc: 'Focused drill on a specific subject, chapter, or topic',
      icon: Compass,
    },
  ];

  return (
    <div className="max-w-5xl space-y-8">
      <div>
        <h1 className="font-display text-2xl lg:text-3xl font-bold text-slate-900 tracking-tight">
          Build a practice session
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Configure exam, mode, question format (MCQ or numerical), source mix, and syllabus focus.
        </p>
      </div>

      {/* Offline Question Pack quick launch */}
      {offlineQuestions.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
              <WifiOff className="w-4 h-4 text-amber-700" />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900">
                Offline Question Pack · {examSpec.shortName}
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                <span className="font-mono tabular-nums">{offlineQuestions.length}</span> cached{' '}
                {offlineQuestions.length === 1 ? 'question' : 'questions'} ready on this device — practice anytime with zero wait or internet.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                clearOfflinePack(exam);
                setOfflineTick((t) => t + 1);
              }}
              aria-label="Clear offline pack"
              className="p-2 text-slate-500 hover:text-red-700 border border-slate-200 rounded-lg transition-colors"
            >
              <Trash2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() =>
                onStartSession({
                  exam,
                  mode: 'chapter',
                  questionType: 'mixed',
                  sourceMix: 'all',
                  difficulty: 'exam',
                  subject: '',
                  chapter: '',
                  topic: '',
                  targetCount: offlineQuestions.length,
                  durationMinutes: Math.max(5, offlineQuestions.length * 2),
                  presetQuestions: offlineQuestions.slice(0, 20),
                  isOfflinePack: true,
                })
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
            >
              Launch offline
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      <form onSubmit={handleLaunch} className="space-y-6">
        {/* Exam Selector */}
        <section className="bg-white border border-slate-200 rounded-xl p-6">
          <p className="text-sm font-medium text-slate-900 mb-3">1. Choose exam</p>
          <div className="flex flex-wrap gap-2">
            {EXAM_LIST.map((item) => {
              const active = exam === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleExamSelect(item.id)}
                  className={`px-3.5 py-2 text-sm font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-blue-700 text-white border-blue-700'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {item.shortName}
                </button>
              );
            })}
          </div>
          <p className="text-xs text-slate-500 mt-3">
            {examSpec.name} · {examSpec.conductingBody} · {examSpec.markingSummary}
          </p>
        </section>

        {/* Mode Selector */}
        <section className="bg-white border border-slate-200 rounded-xl p-6">
          <p className="text-sm font-medium text-slate-900 mb-3">2. Select practice mode</p>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {modes.map((m) => {
              const Icon = m.icon;
              const active = mode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMode(m.id)}
                  className={`text-left p-4 rounded-lg border transition-colors ${
                    active
                      ? 'border-blue-600 bg-blue-50/50 text-slate-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                  }`}
                >
                  <Icon className={`w-4 h-4 mb-2.5 ${active ? 'text-blue-700' : 'text-slate-500'}`} />
                  <p className="text-sm font-semibold text-slate-900">{m.label}</p>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">{m.desc}</p>
                </button>
              );
            })}
          </div>

          {mode === 'targeted' && (
            <div className="mt-4 pt-4 border-t border-slate-200">
              <p className="text-xs font-medium text-slate-700 mb-1.5">
                Auto-selected weak topics for {examSpec.shortName}:
              </p>
              {weakTopicsForExam.length > 0 ? (
                <p className="text-xs text-slate-600 leading-relaxed">
                  {weakTopicsForExam
                    .map((t) => `${t.topic} (${t.masteryScore}%)`)
                    .join(' · ')}
                </p>
              ) : (
                <p className="text-xs text-slate-500">
                  No weak topics logged yet for this exam—we’ll run a mixed diagnostic across core
                  chapters to calibrate your mastery map.
                </p>
              )}
            </div>
          )}
        </section>

        {/* Format, Source, Difficulty */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 grid md:grid-cols-3 gap-6">
          <div>
            <p className="text-sm font-medium text-slate-900 mb-2.5">3. Question type</p>
            <div className="flex p-1 bg-slate-100 rounded-lg gap-1">
              {(
                [
                  { id: 'mcq', label: 'MCQ' },
                  { id: 'numerical', label: 'Numerical' },
                  { id: 'mixed', label: 'Mixed' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setQuestionType(opt.id)}
                  className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    questionType === opt.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-sm font-medium text-slate-900 mb-2.5">4. Question source</p>
            <div className="flex p-1 bg-slate-100 rounded-lg gap-1">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'pyq', label: 'PYQ Style' },
                  { id: 'generated', label: 'New Infinite' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSourceMix(opt.id)}
                  className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    sourceMix === opt.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-sm font-medium text-slate-900 mb-2.5">5. Difficulty</p>
            <div className="flex p-1 bg-slate-100 rounded-lg gap-1">
              {(
                [
                  { id: 'foundation', label: 'Base' },
                  { id: 'exam', label: 'Exam' },
                  { id: 'challenge', label: 'Hard' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDifficulty(opt.id)}
                  className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    difficulty === opt.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Syllabus Scope & Test Parameters */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <p className="text-sm font-medium text-slate-900">6. Syllabus scope &amp; length</p>

          <div className="grid sm:grid-cols-3 gap-4">
            <label className="block">
              <span className="text-xs font-medium text-slate-600">Subject</span>
              <select
                value={subject}
                onChange={(e) => {
                  setSubject(e.target.value);
                  setChapter('');
                  setTopic('');
                }}
                className="mt-1.5 w-full px-3 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
              >
                <option value="">All subjects</option>
                {examSpec.subjects.map((s) => (
                  <option key={s.id} value={s.name}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-600">Chapter</span>
              <select
                value={chapter}
                disabled={!selectedSubjectObj}
                onChange={(e) => {
                  setChapter(e.target.value);
                  setTopic('');
                }}
                className="mt-1.5 w-full px-3 py-2.5 text-sm bg-white border border-slate-200 rounded-lg disabled:bg-slate-50 disabled:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
              >
                <option value="">All chapters</option>
                {(selectedSubjectObj?.chapters ?? []).map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-600">Topic</span>
              <select
                value={topic}
                disabled={!selectedChapterObj}
                onChange={(e) => setTopic(e.target.value)}
                className="mt-1.5 w-full px-3 py-2.5 text-sm bg-white border border-slate-200 rounded-lg disabled:bg-slate-50 disabled:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
              >
                <option value="">All topics</option>
                {(selectedChapterObj?.topics ?? []).map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid sm:grid-cols-3 gap-4 pt-2">
            {mode !== 'endless' && (
              <label className="block">
                <span className="text-xs font-medium text-slate-600">Questions</span>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={targetCount}
                  onChange={(e) => setTargetCount(Number(e.target.value))}
                  className="mt-1.5 w-full px-3 py-2.5 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
                />
              </label>
            )}

            {mode === 'timed' && (
              <label className="block">
                <span className="text-xs font-medium text-slate-600">Duration (minutes)</span>
                <input
                  type="number"
                  min={2}
                  max={180}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                  className="mt-1.5 w-full px-3 py-2.5 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
                />
              </label>
            )}

            <label className={`block ${mode === 'endless' ? 'sm:col-span-3' : mode === 'timed' ? 'sm:col-span-1' : 'sm:col-span-2'}`}>
              <span className="text-xs font-medium text-slate-600">Custom focus keyword (optional)</span>
              <input
                type="text"
                maxLength={120}
                value={seedQuery}
                onChange={(e) => setSeedQuery(e.target.value)}
                placeholder="e.g., Snell's law prism, Aldol condensation, Bayes theorem"
                className="mt-1.5 w-full px-3 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
              />
            </label>
          </div>
        </section>

        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}

        <div className="flex items-center justify-between pt-2">
          <p className="text-xs text-slate-500">
            {mode === 'endless'
              ? 'Prefetches continuously until you end the session.'
              : `Session starts with fresh ${sourceMix === 'pyq' ? 'PYQ-grounded' : 'exam-grade'} questions.`}
          </p>
          <button
            type="submit"
            className="inline-flex items-center gap-2 px-6 py-3 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            Start session
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </form>
    </div>
  );
}
