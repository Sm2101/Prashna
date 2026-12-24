import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Compass,
  Infinity as InfinityIcon,
  Search,
  Sparkles,
  Target,
  Timer,
  Trash2,
  WifiOff,
} from 'lucide-react';
import { getExamSpec } from '../data/examCatalog';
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
}

const STEPS = [
  { num: 1, title: 'Mode', subtitle: 'How do you want to practice?' },
  { num: 2, title: 'Format', subtitle: 'Choose question type' },
  { num: 3, title: 'Source', subtitle: 'Pick question style' },
  { num: 4, title: 'Difficulty', subtitle: 'Match your target level' },
  { num: 5, title: 'Syllabus', subtitle: 'Multi-select subjects, chapters & topics' },
  { num: 6, title: 'Launch', subtitle: 'Review & start session' },
] as const;

export function PracticeHubView({
  activeExam,
  topicStats,
  onStartSession,
}: PracticeHubViewProps) {
  const examSpec = getExamSpec(activeExam);

  const [step, setStep] = useState(1);
  const [mode, setMode] = useState<PracticeMode>('chapter');
  const [questionType, setQuestionType] = useState<QuestionFormatPreference>('mixed');
  const [sourceMix, setSourceMix] = useState<SourceMix>('all');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('exam');

  const [selectedSubjects, setSelectedSubjects] = useState<string[]>([]);
  const [selectedChapters, setSelectedChapters] = useState<string[]>([]);
  const [selectedTopics, setSelectedTopics] = useState<string[]>([]);
  const [chapterSearch, setChapterSearch] = useState('');

  const [targetCount, setTargetCount] = useState(15);
  const [durationMinutes, setDurationMinutes] = useState(examSpec.defaultDurationMinutes);
  const [seedQuery, setSeedQuery] = useState('');
  const [error, setError] = useState('');
  const [offlineTick, setOfflineTick] = useState(0);

  // Reset syllabus picks when the sidebar activeExam changes
  useEffect(() => {
    setSelectedSubjects([]);
    setSelectedChapters([]);
    setSelectedTopics([]);
    setChapterSearch('');
    setDurationMinutes(getExamSpec(activeExam).defaultDurationMinutes);
  }, [activeExam]);

  const offlineQuestions = useMemo(
    () => getOfflinePack(activeExam),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeExam, offlineTick]
  );

  // Available chapters based on selected subjects (or all subjects if none explicitly checked)
  const availableChapters = useMemo(() => {
    const activeSubjectObjs =
      selectedSubjects.length > 0
        ? examSpec.subjects.filter((s) => selectedSubjects.includes(s.name))
        : examSpec.subjects;
    const rows: { subject: string; name: string; topics: string[] }[] = [];
    for (const s of activeSubjectObjs) {
      for (const ch of s.chapters) {
        rows.push({ subject: s.name, name: ch.name, topics: ch.topics });
      }
    }
    return rows;
  }, [examSpec.subjects, selectedSubjects]);

  const filteredChapters = useMemo(() => {
    const q = chapterSearch.trim().toLowerCase();
    if (!q) return availableChapters;
    return availableChapters.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.subject.toLowerCase().includes(q) ||
        c.topics.some((t) => t.toLowerCase().includes(q))
    );
  }, [availableChapters, chapterSearch]);

  // Available topics based on selected chapters (or none shown until chapters selected so screen stays clean)
  const availableTopics = useMemo(() => {
    if (selectedChapters.length === 0) return [];
    const rows: { subject: string; chapter: string; topic: string }[] = [];
    for (const ch of availableChapters) {
      if (selectedChapters.includes(ch.name)) {
        for (const t of ch.topics) {
          rows.push({ subject: ch.subject, chapter: ch.name, topic: t });
        }
      }
    }
    return rows;
  }, [availableChapters, selectedChapters]);

  const weakTopicsForExam = useMemo(
    () =>
      topicStats
        .filter((t) => t.exam === activeExam && t.status !== 'strong')
        .sort((a, b) => a.masteryScore - b.masteryScore)
        .slice(0, 6),
    [topicStats, activeExam]
  );

  const toggleItem = (list: string[], setList: (next: string[]) => void, value: string) => {
    if (list.includes(value)) {
      setList(list.filter((v) => v !== value));
    } else {
      setList([...list, value]);
    }
  };

  const handleToggleSubject = (subjName: string) => {
    const nextSubjects = selectedSubjects.includes(subjName)
      ? selectedSubjects.filter((s) => s !== subjName)
      : [...selectedSubjects, subjName];
    setSelectedSubjects(nextSubjects);

    // Prune chapters/topics that no longer belong to selected subjects
    if (nextSubjects.length > 0) {
      const validCh = new Set(
        examSpec.subjects
          .filter((s) => nextSubjects.includes(s.name))
          .flatMap((s) => s.chapters.map((c) => c.name))
      );
      const prunedCh = selectedChapters.filter((c) => validCh.has(c));
      setSelectedChapters(prunedCh);

      const validTopics = new Set(
        examSpec.subjects
          .filter((s) => nextSubjects.includes(s.name))
          .flatMap((s) => s.chapters.filter((c) => prunedCh.includes(c.name)).flatMap((c) => c.topics))
      );
      setSelectedTopics(selectedTopics.filter((t) => validTopics.has(t)));
    }
  };

  const handleToggleChapter = (chName: string) => {
    const nextChapters = selectedChapters.includes(chName)
      ? selectedChapters.filter((c) => c !== chName)
      : [...selectedChapters, chName];
    setSelectedChapters(nextChapters);

    const validTopics = new Set(
      availableChapters
        .filter((c) => nextChapters.includes(c.name))
        .flatMap((c) => c.topics)
    );
    setSelectedTopics(selectedTopics.filter((t) => validTopics.has(t)));
  };

  const handleLaunch = () => {
    setError('');
    if (mode !== 'endless' && (targetCount < 1 || targetCount > 60)) {
      setError('Choose between 1 and 60 questions.');
      return;
    }
    if (mode === 'timed' && (durationMinutes < 2 || durationMinutes > 180)) {
      setError('Set duration between 2 and 180 minutes.');
      return;
    }

    onStartSession({
      exam: activeExam,
      mode,
      questionType,
      sourceMix,
      difficulty,
      subject: selectedSubjects.length === 1 ? selectedSubjects[0] : selectedSubjects.join(', ').slice(0, 80),
      chapter: selectedChapters.length === 1 ? selectedChapters[0] : selectedChapters.join(', ').slice(0, 120),
      topic: selectedTopics.length === 1 ? selectedTopics[0] : selectedTopics.join(', ').slice(0, 120),
      subjects: selectedSubjects,
      chapters: selectedChapters,
      topics: selectedTopics,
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
      id: 'chapter',
      label: 'Custom Syllabus',
      desc: 'Multi-select subjects, split chapters & specific topics.',
      icon: Compass,
    },
    {
      id: 'timed',
      label: 'Timed Drill',
      desc: 'Countdown timer, palette, and negative-marking scorecard.',
      icon: Timer,
    },
    {
      id: 'targeted',
      label: 'Weak-Area Booster',
      desc: 'Automatically prioritizes your lowest-mastery concepts.',
      icon: Target,
    },
    {
      id: 'endless',
      label: 'Endless Stream',
      desc: 'Continuous adaptive questions until you finish.',
      icon: InfinityIcon,
    },
  ];

  const currentStepMeta = STEPS[step - 1];

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-blue-700 mb-1">
            {examSpec.shortName} · {examSpec.markingSummary}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Guided Practice Builder
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Step through the options below — exam switches anytime from the sidebar.
          </p>
        </div>

        <span className="text-xs font-mono font-semibold text-slate-500 tabular-nums self-start sm:self-auto">
          Step {step} of {STEPS.length}
        </span>
      </div>

      {/* Offline Question Pack strip */}
      {offlineQuestions.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
              <WifiOff className="w-4 h-4 text-amber-700" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 truncate">
                Offline Pack ready · {offlineQuestions.length} {examSpec.shortName} Qs
              </p>
              <p className="text-xs text-slate-500">
                Practice cached questions immediately with zero wait.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                clearOfflinePack(activeExam);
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
                  exam: activeExam,
                  mode: 'chapter',
                  questionType: 'mixed',
                  sourceMix: 'all',
                  difficulty: 'exam',
                  subject: '',
                  chapter: '',
                  topic: '',
                  targetCount: Math.min(20, offlineQuestions.length),
                  durationMinutes: Math.max(5, Math.min(20, offlineQuestions.length) * 2),
                  presetQuestions: offlineQuestions.slice(0, 20),
                  isOfflinePack: true,
                })
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors"
            >
              Launch offline
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Horizontal Stepper Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 sm:p-4">
        <div className="grid grid-cols-6 gap-1.5 sm:gap-2">
          {STEPS.map((s) => {
            const done = step > s.num;
            const current = step === s.num;
            return (
              <button
                key={s.num}
                type="button"
                onClick={() => setStep(s.num)}
                className={`flex flex-col items-center gap-1.5 py-2 px-1 rounded-lg transition-colors text-center ${
                  current
                    ? 'bg-blue-50 text-blue-700'
                    : done
                    ? 'text-emerald-700 hover:bg-slate-50'
                    : 'text-slate-400 hover:text-slate-600'
                }`}
              >
                <span
                  className={`w-6 h-6 rounded-full text-[11px] font-mono font-semibold flex items-center justify-center border ${
                    current
                      ? 'bg-blue-700 text-white border-blue-700'
                      : done
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'border-slate-200 text-slate-500'
                  }`}
                >
                  {done ? <Check className="w-3.5 h-3.5" /> : s.num}
                </span>
                <span className="text-[11px] font-medium hidden sm:block truncate w-full">
                  {s.title}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Step Dialog Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6 min-h-[340px] flex flex-col justify-between">
        <div className="space-y-5">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900">
              {currentStepMeta.num}. {currentStepMeta.subtitle}
            </h2>
          </div>

          {/* STEP 1: Practice Mode */}
          {step === 1 && (
            <div className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-3">
                {modes.map((m) => {
                  const Icon = m.icon;
                  const active = mode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setMode(m.id)}
                      className={`text-left p-5 rounded-xl border transition-all ${
                        active
                          ? 'border-blue-600 bg-blue-50/60'
                          : 'border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-start justify-between">
                        <Icon className={`w-5 h-5 ${active ? 'text-blue-700' : 'text-slate-500'}`} />
                        {active && (
                          <span className="w-5 h-5 rounded-full bg-blue-700 text-white flex items-center justify-center">
                            <Check className="w-3 h-3" />
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-semibold text-slate-900 mt-3">{m.label}</p>
                      <p className="text-xs text-slate-500 mt-1 leading-relaxed">{m.desc}</p>
                    </button>
                  );
                })}
              </div>

              {mode === 'targeted' && (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
                  <span className="font-semibold text-slate-900">Focus queue: </span>
                  {weakTopicsForExam.length > 0
                    ? weakTopicsForExam.map((t) => `${t.topic} (${t.masteryScore}%)`).join(' · ')
                    : 'No weak topics recorded yet — we will run a mixed diagnostic to calibrate.'}
                </div>
              )}
            </div>
          )}

          {/* STEP 2: Question Type */}
          {step === 2 && (
            <div className="grid sm:grid-cols-3 gap-3">
              {(
                [
                  {
                    id: 'mixed',
                    label: 'Mixed Format',
                    desc: 'Balanced blend of single-correct MCQs and integer/numerical problems.',
                  },
                  {
                    id: 'mcq',
                    label: 'MCQ Only',
                    desc: '4-option objective questions with realistic exam distractors.',
                  },
                  {
                    id: 'numerical',
                    label: 'Numerical / Integer',
                    desc: 'Open-ended numeric entry questions matching Section B.',
                  },
                ] as const
              ).map((opt) => {
                const active = questionType === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setQuestionType(opt.id)}
                    className={`text-left p-5 rounded-xl border transition-all ${
                      active
                        ? 'border-blue-600 bg-blue-50/60'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <p className="text-sm font-semibold text-slate-900">{opt.label}</p>
                    <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">{opt.desc}</p>
                  </button>
                );
              })}
            </div>
          )}

          {/* STEP 3: Question Source */}
          {step === 3 && (
            <div className="grid sm:grid-cols-3 gap-3">
              {(
                [
                  {
                    id: 'all',
                    label: 'Balanced Mix',
                    desc: 'Combines previous-year style concepts with fresh problem twists.',
                  },
                  {
                    id: 'pyq',
                    label: 'PYQ Style',
                    desc: 'Prioritizes authentic past-paper patterns and recurring concepts.',
                  },
                  {
                    id: 'generated',
                    label: 'Fresh Infinite',
                    desc: 'Brand-new exam-grade questions with crisp numbers & diagrams.',
                  },
                ] as const
              ).map((opt) => {
                const active = sourceMix === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSourceMix(opt.id)}
                    className={`text-left p-5 rounded-xl border transition-all ${
                      active
                        ? 'border-blue-600 bg-blue-50/60'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <p className="text-sm font-semibold text-slate-900">{opt.label}</p>
                    <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">{opt.desc}</p>
                  </button>
                );
              })}
            </div>
          )}

          {/* STEP 4: Difficulty */}
          {step === 4 && (
            <div className="grid sm:grid-cols-3 gap-3">
              {(
                [
                  {
                    id: 'foundation',
                    label: 'Foundation',
                    desc: 'NCERT core formulas and direct concept checks for building confidence.',
                  },
                  {
                    id: 'exam',
                    label: 'Actual Exam Level',
                    desc: 'True NTA / IIT / Board standard with multi-step logic and graphs.',
                  },
                  {
                    id: 'challenge',
                    label: 'Challenge / Ranker',
                    desc: 'Tougher edge cases, tricky traps, and mixed-concept problems.',
                  },
                ] as const
              ).map((opt) => {
                const active = difficulty === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setDifficulty(opt.id)}
                    className={`text-left p-5 rounded-xl border transition-all ${
                      active
                        ? 'border-blue-600 bg-blue-50/60'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <p className="text-sm font-semibold text-slate-900">{opt.label}</p>
                    <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">{opt.desc}</p>
                  </button>
                );
              })}
            </div>
          )}

          {/* STEP 5: Multi-select Syllabus Scope */}
          {step === 5 && (
            <div className="space-y-5">
              {/* Subjects multi-select */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-700">
                    Subjects ({selectedSubjects.length === 0 ? 'All' : `${selectedSubjects.length} selected`})
                  </span>
                  {selectedSubjects.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSubjects([]);
                      }}
                      className="text-xs text-blue-700 hover:underline"
                    >
                      Clear subjects
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {examSpec.subjects.map((subj) => {
                    const checked = selectedSubjects.includes(subj.name);
                    return (
                      <button
                        key={subj.id}
                        type="button"
                        onClick={() => handleToggleSubject(subj.name)}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors ${
                          checked
                            ? 'bg-blue-700 text-white border-blue-700'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-blue-400'
                        }`}
                      >
                        {checked && <Check className="w-3.5 h-3.5" />}
                        {subj.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Chapters multi-select with search */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <span className="text-xs font-semibold text-slate-700">
                    Chapters ({selectedChapters.length === 0 ? 'All available' : `${selectedChapters.length} selected`})
                  </span>
                  <div className="flex items-center gap-3 text-xs">
                    <button
                      type="button"
                      onClick={() => setSelectedChapters(filteredChapters.map((c) => c.name))}
                      className="text-blue-700 hover:underline"
                    >
                      Select visible
                    </button>
                    {selectedChapters.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedChapters([]);
                          setSelectedTopics([]);
                        }}
                        className="text-slate-500 hover:text-slate-900"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                <div className="relative mb-2.5">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={chapterSearch}
                    onChange={(e) => setChapterSearch(e.target.value)}
                    placeholder="Filter chapters or topics..."
                    className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/25"
                  />
                </div>

                <div className="max-h-56 overflow-y-auto grid sm:grid-cols-2 gap-2 pr-1">
                  {filteredChapters.map((ch) => {
                    const checked = selectedChapters.includes(ch.name);
                    return (
                      <button
                        key={`${ch.subject}-${ch.name}`}
                        type="button"
                        onClick={() => handleToggleChapter(ch.name)}
                        className={`text-left px-3 py-2.5 rounded-lg border flex items-start gap-2.5 transition-colors ${
                          checked
                            ? 'bg-blue-50 border-blue-500 text-slate-900'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <span
                          className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                            checked
                              ? 'bg-blue-700 border-blue-700 text-white'
                              : 'border-slate-300 bg-white'
                          }`}
                        >
                          {checked && <Check className="w-3 h-3" />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-xs font-semibold truncate">{ch.name}</span>
                          <span className="block text-[11px] text-slate-500 truncate">{ch.subject}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Topics multi-select (appears once at least one chapter is checked) */}
              {availableTopics.length > 0 && (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-slate-700">
                      Specific Topics (optional · {selectedTopics.length} selected)
                    </span>
                    {selectedTopics.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedTopics([])}
                        className="text-xs text-slate-500 hover:text-slate-900"
                      >
                        Clear topics
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
                    {availableTopics.map((item) => {
                      const checked = selectedTopics.includes(item.topic);
                      return (
                        <button
                          key={`${item.chapter}-${item.topic}`}
                          type="button"
                          onClick={() => toggleItem(selectedTopics, setSelectedTopics, item.topic)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors ${
                            checked
                              ? 'bg-emerald-50 border-emerald-500 text-emerald-800'
                              : 'bg-slate-50 border-slate-200 text-slate-600 hover:border-slate-300'
                          }`}
                        >
                          {checked && <Check className="w-3 h-3" />}
                          {item.topic}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Session size, timer, optional keyword */}
              <div className="grid sm:grid-cols-3 gap-4 pt-3 border-t border-slate-100">
                {mode !== 'endless' && (
                  <label className="block">
                    <span className="text-xs font-medium text-slate-600">Questions</span>
                    <input
                      type="number"
                      min={1}
                      max={60}
                      value={targetCount}
                      onChange={(e) => setTargetCount(Number(e.target.value))}
                      className="mt-1 w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-lg"
                    />
                  </label>
                )}

                {mode === 'timed' && (
                  <label className="block">
                    <span className="text-xs font-medium text-slate-600">Duration (min)</span>
                    <input
                      type="number"
                      min={2}
                      max={180}
                      value={durationMinutes}
                      onChange={(e) => setDurationMinutes(Number(e.target.value))}
                      className="mt-1 w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-lg"
                    />
                  </label>
                )}

                <label
                  className={`block ${
                    mode === 'endless'
                      ? 'sm:col-span-3'
                      : mode === 'timed'
                      ? 'sm:col-span-1'
                      : 'sm:col-span-2'
                  }`}
                >
                  <span className="text-xs font-medium text-slate-600">
                    Focus keyword (optional)
                  </span>
                  <input
                    type="text"
                    maxLength={120}
                    value={seedQuery}
                    onChange={(e) => setSeedQuery(e.target.value)}
                    placeholder="e.g., Snell's law, Cis-Trans isomers, Bayes theorem"
                    className="mt-1 w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </label>
              </div>
            </div>
          )}

          {/* STEP 6: Review & Launch */}
          {step === 6 && (
            <div className="space-y-4">
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-slate-500">Exam</p>
                  <p className="text-sm font-semibold text-slate-900 mt-1">{examSpec.name}</p>
                </div>
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-slate-500">Mode</p>
                  <p className="text-sm font-semibold text-slate-900 mt-1 capitalize">{mode}</p>
                </div>
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-slate-500">Format &amp; Source</p>
                  <p className="text-sm font-semibold text-slate-900 mt-1 capitalize">
                    {questionType} · {sourceMix === 'pyq' ? 'PYQ Style' : sourceMix === 'generated' ? 'Fresh Infinite' : 'Mixed'}
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-slate-500">Difficulty</p>
                  <p className="text-sm font-semibold text-slate-900 mt-1 capitalize">
                    {difficulty === 'exam' ? 'Actual Exam Level' : difficulty}
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-slate-500">Length</p>
                  <p className="text-sm font-semibold text-slate-900 mt-1 font-mono tabular-nums">
                    {mode === 'endless'
                      ? 'Endless'
                      : `${targetCount} Qs${mode === 'timed' ? ` · ${durationMinutes} min` : ''}`}
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-slate-500">Subjects</p>
                  <p className="text-sm font-semibold text-slate-900 mt-1 truncate">
                    {selectedSubjects.length > 0 ? selectedSubjects.join(', ') : 'All subjects'}
                  </p>
                </div>
              </div>

              {(selectedChapters.length > 0 || selectedTopics.length > 0 || seedQuery.trim()) && (
                <div className="p-4 rounded-xl bg-blue-50/60 border border-blue-200 text-xs text-slate-700 space-y-1.5">
                  {selectedChapters.length > 0 && (
                    <p>
                      <span className="font-semibold text-slate-900">Chapters ({selectedChapters.length}):</span>{' '}
                      {selectedChapters.join(' · ')}
                    </p>
                  )}
                  {selectedTopics.length > 0 && (
                    <p>
                      <span className="font-semibold text-slate-900">Topics ({selectedTopics.length}):</span>{' '}
                      {selectedTopics.join(' · ')}
                    </p>
                  )}
                  {seedQuery.trim() && (
                    <p>
                      <span className="font-semibold text-slate-900">Keyword:</span> {seedQuery.trim()}
                    </p>
                  )}
                </div>
              )}

              <div className="flex items-start gap-2.5 text-xs text-slate-500 pt-1">
                <Sparkles className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
                <span>
                  Questions include worked derivations and inline SVG diagrams wherever graphs, circuits, optics, or organic structures are required.
                </span>
              </div>
            </div>
          )}
        </div>

        {error && (
          <p role="alert" className="text-xs font-medium text-red-700">
            {error}
          </p>
        )}

        {/* Wizard Footer Navigation */}
        <div className="pt-5 border-t border-slate-100 flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={step === 1}
            onClick={() => setStep((s) => Math.max(1, s - 1))}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg disabled:opacity-40 disabled:pointer-events-none transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back
          </button>

          {step < STEPS.length ? (
            <button
              type="button"
              onClick={() => setStep((s) => Math.min(STEPS.length, s + 1))}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors"
            >
              Next: {STEPS[step].title}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleLaunch}
              className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors"
            >
              Start Practice
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
