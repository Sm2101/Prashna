import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Cloud,
  ExternalLink,
  History,
  Maximize2,
  Play,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {
  buildCbtLaunchConfig,
  CBT_LENGTH_OPTIONS,
  CBT_PRESETS_BY_EXAM,
  CBT_SECTIONS_BY_EXAM,
  type CbtLaunchConfig,
  type CbtLengthOption,
  type CbtPaperPreset,
} from '../data/cbtCatalog';
import { EXAM_LIST, getExamSpec } from '../data/examCatalog';
import {
  clearActiveCbt,
  loadActiveCbt,
  loadCbtHistory,
  type CbtHistoryEntry,
  type CbtSavedAttempt,
} from '../lib/cbtStorage';
import { listCloudPaperIds } from '../lib/paperBankDb';
import type { ExamId } from '../types/exam';

interface TestsHubViewProps {
  uid: string;
  activeExam: ExamId;
  onChangeExam: (exam: ExamId) => void;
  onLaunchCbt: (config: CbtLaunchConfig) => void;
}

function formatDurationShort(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60);
    const remMins = mins % 60;
    return `${hrs}h ${remMins}m`;
  }
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

function formatDateShort(ts: number): string {
  try {
    return new Date(ts).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '';
  }
}

export function TestsHubView({
  uid,
  activeExam,
  onChangeExam,
  onLaunchCbt,
}: TestsHubViewProps) {
  const [selectedLengthId, setSelectedLengthId] = useState<CbtLengthOption['id']>('full');
  const [yearFilter, setYearFilter] = useState<string>('all');
  const [savedAttempt, setSavedAttempt] = useState<CbtSavedAttempt | null>(() =>
    loadActiveCbt(uid)
  );
  const [history] = useState<CbtHistoryEntry[]>(() => loadCbtHistory(uid));
  const [cloudPaperIds, setCloudPaperIds] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    let active = true;
    void listCloudPaperIds().then((ids) => {
      if (active) setCloudPaperIds(ids);
    });
    return () => {
      active = false;
    };
  }, []);

  const examSpec = getExamSpec(activeExam);
  const lengthOptions = CBT_LENGTH_OPTIONS[activeExam];
  const selectedLength =
    lengthOptions.find((opt) => opt.id === selectedLengthId) ?? lengthOptions[0];
  const sections = CBT_SECTIONS_BY_EXAM[activeExam];
  const presets = CBT_PRESETS_BY_EXAM[activeExam];

  const availableYears = useMemo(
    () => Array.from(new Set(presets.map((p) => p.year))).sort((a, b) => b - a),
    [presets]
  );

  const filteredPresets = useMemo(() => {
    if (yearFilter === 'all') return presets;
    const targetYear = Number(yearFilter);
    return presets.filter((p) => p.year === targetYear);
  }, [presets, yearFilter]);

  const bestScoreByPreset = useMemo(() => {
    const map = new Map<string, CbtHistoryEntry>();
    for (const entry of history) {
      const prev = map.get(entry.presetId);
      if (!prev || entry.score > prev.score) {
        map.set(entry.presetId, entry);
      }
    }
    return map;
  }, [history]);

  const handleExamSelect = (exam: ExamId) => {
    setYearFilter('all');
    onChangeExam(exam);
  };

  const handleDiscardSaved = () => {
    clearActiveCbt(uid);
    setSavedAttempt(null);
  };

  const triggerFullscreen = () => {
    const el = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };
    try {
      if (el.requestFullscreen) {
        void el.requestFullscreen().catch(() => {});
      } else if (el.webkitRequestFullscreen) {
        void el.webkitRequestFullscreen();
      }
    } catch {
      // Simulator overlay handles fallback cleanly
    }
  };

  const handleResumeSaved = () => {
    if (!savedAttempt) return;
    triggerFullscreen();
    onLaunchCbt({
      ...savedAttempt.config,
      resumeSaved: true,
    });
  };

  const handleStartPreset = (preset: CbtPaperPreset) => {
    triggerFullscreen();
    onLaunchCbt(buildCbtLaunchConfig(preset, selectedLength));
  };

  const tagStyle = (tag: CbtPaperPreset['tag']) => {
    if (tag === 'Latest') {
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    }
    if (tag === 'Popular') {
      return 'bg-blue-50 text-blue-700 border-blue-200';
    }
    return 'bg-slate-100 text-slate-600 border-slate-200';
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-blue-700 mb-1">
            {examSpec.shortName} · Official CBT Exam Simulator
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Mock Tests &amp; 10-Year Paper Presets
          </h1>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">
            Attempt timed CBT papers with the NTA-style subject bar, 5-state question palette,
            review marking, printable PDF paper, and instant scorecard.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-500 bg-white border border-slate-200 rounded-lg px-3 py-2 self-start sm:self-auto shrink-0">
          <ClipboardCheck className="w-4 h-4 text-orange-600" />
          <span>
            +{examSpec.correctMarks} correct · {examSpec.incorrectMarks} wrong
          </span>
        </div>
      </div>

      {/* Resume Saved Attempt Banner */}
      {savedAttempt && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
              <RotateCcw className="w-4 h-4" />
            </div>
            <div>
              <p className="text-sm font-semibold text-amber-900">
                Unfinished CBT test saved
              </p>
              <p className="text-xs text-amber-800 mt-0.5">
                {savedAttempt.config.preset.title} ({savedAttempt.config.preset.shiftLabel}) ·{' '}
                {savedAttempt.config.lengthOption.label} ·{' '}
                {formatDurationShort(savedAttempt.remainingSeconds)} left
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handleDiscardSaved}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-amber-900 hover:bg-amber-100 border border-amber-300 rounded-lg transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Discard
            </button>
            <button
              onClick={handleResumeSaved}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#16a34a] hover:bg-[#15803d] rounded-lg transition-colors"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Resume CBT
            </button>
          </div>
        </div>
      )}

      {/* Exam + Length + Year Controls */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-5">
        {/* Exam Switcher */}
        <div>
          <p className="text-xs font-semibold text-slate-700 mb-2">1. Select exam</p>
          <div className="flex flex-wrap gap-2">
            {EXAM_LIST.map((exam) => {
              const selected = exam.id === activeExam;
              return (
                <button
                  key={exam.id}
                  onClick={() => handleExamSelect(exam.id)}
                  className={`px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors ${
                    selected
                      ? 'bg-blue-700 text-white border-blue-700'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-blue-400 hover:text-blue-700'
                  }`}
                >
                  {exam.shortName}
                </button>
              );
            })}
          </div>
        </div>

        {/* Paper Length & Year Filter */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-4 border-t border-slate-100">
          <div className="lg:col-span-9">
            <p className="text-xs font-semibold text-slate-700 mb-2">2. Paper length &amp; timer</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {lengthOptions.map((opt) => {
                const active = opt.id === selectedLength.id;
                return (
                  <button
                    key={opt.id}
                    onClick={() => setSelectedLengthId(opt.id)}
                    className={`text-left px-3.5 py-2.5 rounded-lg border transition-colors ${
                      active
                        ? 'bg-blue-50 border-blue-600 text-blue-900'
                        : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <div className="text-sm font-semibold">{opt.label}</div>
                    <div className="text-xs text-slate-500 mt-0.5">{opt.subtitle}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-3">
            <label className="block">
              <span className="text-xs font-semibold text-slate-700">3. Filter by year</span>
              <select
                value={yearFilter}
                onChange={(e) => setYearFilter(e.target.value)}
                className="mt-2 w-full px-3 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/30"
              >
                <option value="all">All years ({presets.length} presets)</option>
                {availableYears.map((yr) => (
                  <option key={yr} value={String(yr)}>
                    {yr}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        {/* Sections summary bar */}
        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-slate-700">Sections:</span>
            {sections.map((s) => {
              const dist = selectedLength.perSection[s.id] ?? {
                mcq: s.fullMcq,
                numerical: s.fullNumerical,
              };
              const total = dist.mcq + dist.numerical;
              return (
                <span
                  key={s.id}
                  className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 font-medium text-slate-700"
                >
                  {s.label} ({total}Q{dist.numerical > 0 ? `: ${dist.mcq}+${dist.numerical}` : ''})
                </span>
              );
            })}
          </div>
          <span className="inline-flex items-center gap-1 text-slate-500">
            <Clock className="w-3.5 h-3.5" />
            {selectedLength.durationMinutes} min · {selectedLength.totalQuestions}Q ·{' '}
            {selectedLength.totalMarks} marks
          </span>
        </div>
      </div>

      {/* Exam Hall Proctoring & Transparency note */}
      <div className="px-4 py-3 bg-blue-50/70 border border-blue-200 rounded-lg text-xs text-blue-900 space-y-1.5">
        <p className="flex items-center gap-1.5 font-semibold">
          <Maximize2 className="w-3.5 h-3.5 shrink-0" />
          Strict Fullscreen Exam Lock Enabled
        </p>
        <p>
          Full CBT mode runs in forced fullscreen matching the exact question count &amp; 3-hour
          timer. Exiting fullscreen <strong>3 consecutive times</strong> automatically submits the
          paper. Presets use web-grounded official blueprints (cached 24h on server) — use{' '}
          <strong>Official PDF</strong> on any card to open the official NTA/IIT/CBSE booklet.
        </p>
      </div>

      {/* Preset Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filteredPresets.map((preset) => {
          const best = bestScoreByPreset.get(preset.id);
          const isCloudReady = cloudPaperIds.has(preset.id.toLowerCase().replace(/[^a-z0-9_-]+/g, '_'));
          return (
            <div
              key={preset.id}
              className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-blue-300 transition-colors"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 text-[11px] font-semibold rounded border ${tagStyle(
                        preset.tag
                      )}`}
                    >
                      {preset.tag}
                    </span>
                    {isCloudReady && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                        <Cloud className="w-3 h-3" />
                        Instant
                      </span>
                    )}
                  </div>
                  <span className="text-xs font-mono font-semibold text-slate-500 tabular-nums">
                    {preset.year}
                  </span>
                </div>

                <h2 className="mt-3 font-display text-lg font-bold text-slate-900 leading-snug">
                  {preset.title}
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">{preset.shiftLabel}</p>
                <p className="text-xs text-slate-500 mt-2">{preset.officialNote}</p>

                {best && (
                  <div className="mt-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-700">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      Best: {best.score}/{best.maxScore} ({best.accuracy}%)
                    </span>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 pt-3 border-t border-slate-100">
                <button
                  onClick={() => handleStartPreset(preset)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#16a34a] hover:bg-[#15803d] rounded-lg transition-colors"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  Start CBT
                </button>
                <a
                  href={preset.portalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors whitespace-nowrap"
                >
                  Official PDF
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
          );
        })}
      </div>

      {/* Recent CBT Attempts */}
      {history.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-slate-500" />
              <h2 className="text-sm font-semibold text-slate-900">Recent CBT Attempts</h2>
            </div>
            <span className="text-xs text-slate-500">{history.length} recorded</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Paper</th>
                  <th className="py-2.5 px-4 font-semibold">Length</th>
                  <th className="py-2.5 px-4 font-semibold">Score</th>
                  <th className="py-2.5 px-4 font-semibold">Accuracy</th>
                  <th className="py-2.5 px-4 font-semibold">Time</th>
                  <th className="py-2.5 px-4 font-semibold">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {history.slice(0, 10).map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4">
                      <p className="font-semibold text-slate-900">{item.title}</p>
                      <p className="text-[11px] text-slate-500">{item.shiftLabel}</p>
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 whitespace-nowrap">
                      {item.lengthLabel}
                    </td>
                    <td className="py-2.5 px-4 font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      {item.score} / {item.maxScore}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums whitespace-nowrap">
                      <span
                        className={
                          item.accuracy >= 70
                            ? 'text-emerald-700 font-semibold'
                            : item.accuracy >= 45
                            ? 'text-amber-700 font-semibold'
                            : 'text-red-700 font-semibold'
                        }
                      >
                        {item.accuracy}%
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 font-mono tabular-nums whitespace-nowrap">
                      {formatDurationShort(item.timeUsedSeconds)}
                    </td>
                    <td className="py-2.5 px-4 text-slate-500 whitespace-nowrap">
                      {formatDateShort(item.completedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
