import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  MessageSquarePlus,
  Printer,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import { EXAM_LIST, getDepartmentForExam, getExamSpec } from '../data/examCatalog';
import { removeBookmark, updateBookmarkNote } from '../lib/db';
import { printRevisionSheet } from '../lib/printSheet';
import { MathText } from './MathText';
import type {
  BookmarkEntry,
  CommunityDraft,
  ExamId,
  GeneratedQuestion,
  PracticeConfig,
} from '../types/exam';

interface NotebookViewProps {
  uid: string;
  studentName?: string;
  bookmarks: BookmarkEntry[];
  onBookmarksChanged: () => Promise<void>;
  onPracticeSimilar: (config: PracticeConfig) => void;
  onAskInCommunity?: (draft: CommunityDraft) => void;
}

function bookmarkToQuestion(entry: BookmarkEntry): GeneratedQuestion {
  return {
    id: `retry_${entry.id}`,
    exam: entry.exam,
    subject: entry.subject,
    chapter: entry.chapter,
    topic: entry.topic,
    questionType: entry.questionType,
    sourceType: entry.sourceType,
    sourceLabel: entry.sourceLabel || 'Wrong-Answer Retry',
    difficulty: entry.difficulty,
    prompt: entry.prompt,
    options: entry.options,
    correctAnswer: entry.correctAnswer,
    tolerance: entry.questionType === 'numerical' ? 0.05 : undefined,
    unit: '',
    hint: 'Recall the formula or trap you noted earlier before checking the solution.',
    explanation: entry.explanation,
    citationUrl: entry.citationUrl,
  };
}

export function NotebookView({
  uid,
  studentName = 'Student',
  bookmarks,
  onBookmarksChanged,
  onPracticeSimilar,
  onAskInCommunity,
}: NotebookViewProps) {
  const [filterReason, setFilterReason] = useState<'all' | 'wrong_answer' | 'manual'>('all');
  const [examFilter, setExamFilter] = useState<'all' | ExamId>('all');
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bookmarks.filter((b) => {
      if (filterReason !== 'all' && b.reason !== filterReason) return false;
      if (examFilter !== 'all' && b.exam !== examFilter) return false;
      if (q) {
        const hay = `${b.prompt} ${b.subject} ${b.chapter} ${b.topic} ${b.note}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [bookmarks, examFilter, filterReason, search]);

  const mistakeEntries = useMemo(
    () =>
      bookmarks.filter(
        (b) => b.reason === 'wrong_answer' && (examFilter === 'all' || b.exam === examFilter)
      ),
    [bookmarks, examFilter]
  );

  const handleReattemptMistakes = () => {
    if (mistakeEntries.length === 0) return;
    const firstExam = mistakeEntries[0].exam;
    const presetQuestions = mistakeEntries.slice(0, 20).map(bookmarkToQuestion);
    onPracticeSimilar({
      exam: firstExam,
      mode: 'targeted',
      questionType: 'mixed',
      sourceMix: 'all',
      difficulty: 'exam',
      subject: '',
      chapter: '',
      topic: '',
      targetCount: presetQuestions.length,
      durationMinutes: Math.max(5, presetQuestions.length * 2),
      presetQuestions,
      isMistakeRetry: true,
    });
  };

  const handlePrintPdf = () => {
    if (filtered.length === 0) return;
    const examTitle =
      examFilter === 'all' ? 'All Exams' : getExamSpec(examFilter).shortName;
    const reasonTitle =
      filterReason === 'wrong_answer'
        ? 'Wrong Answers'
        : filterReason === 'manual'
        ? 'Saved Bookmarks'
        : 'Revision Sheet';
    printRevisionSheet({
      studentName,
      title: `${examTitle} — ${reasonTitle}`,
      entries: filtered,
    });
  };

  const handleAskCommunity = (entry: BookmarkEntry) => {
    if (!onAskInCommunity) return;
    const optText =
      entry.options.length > 0
        ? `\n${entry.options.map((o, i) => `${String.fromCharCode(65 + i)}) ${o}`).join('\n')}`
        : '';
    const examShort = getExamSpec(entry.exam).shortName;
    onAskInCommunity({
      department: getDepartmentForExam(entry.exam),
      category: 'doubt',
      subject: entry.subject,
      body: `Need help understanding this ${examShort} question (${entry.chapter} — ${entry.topic}):\n\n${entry.prompt}${optText}`,
    });
  };

  const handleSaveNote = async (entry: BookmarkEntry) => {
    setSavingId(entry.id);
    try {
      const nextNote = noteDrafts[entry.id] ?? entry.note;
      await updateBookmarkNote(uid, entry.id, nextNote, entry.reason);
      await onBookmarksChanged();
    } finally {
      setSavingId(null);
    }
  };

  const handleDelete = async (id: string) => {
    await removeBookmark(uid, id);
    await onBookmarksChanged();
  };

  return (
    <div className="max-w-5xl space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl lg:text-3xl font-bold text-slate-900 tracking-tight">
            Notebook &amp; wrong answers
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Every incorrect answer is captured automatically alongside your saved bookmarks for quick
            revision.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={mistakeEntries.length === 0}
            onClick={handleReattemptMistakes}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Re-attempt mistakes ({mistakeEntries.length})
          </button>
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={handlePrintPdf}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            Print / Save PDF
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(
            [
              { id: 'all', label: 'All saved' },
              { id: 'wrong_answer', label: 'Wrong answers' },
              { id: 'manual', label: 'Bookmarks' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              onClick={() => setFilterReason(opt.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                filterReason === opt.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 flex-1 sm:flex-initial justify-end">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search topic or prompt"
              className="pl-8 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-lg w-48 sm:w-56 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
            />
          </div>
          <select
            value={examFilter}
            onChange={(e) => setExamFilter(e.target.value as 'all' | ExamId)}
            className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/30"
          >
            <option value="all">All exams</option>
            {EXAM_LIST.map((item) => (
              <option key={item.id} value={item.id}>
                {item.shortName}
              </option>
            ))}
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <Bookmark className="w-8 h-8 text-slate-400 mx-auto mb-3" />
          <p className="text-sm font-medium text-slate-900">Your notebook is empty</p>
          <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
            Questions you bookmark or miss during practice will show up here with full solutions
            and space for your own takeaway notes.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((entry) => {
            const isOpen = expandedId === entry.id;
            const draft = noteDrafts[entry.id] ?? entry.note;
            return (
              <div
                key={entry.id}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden"
              >
                <button
                  onClick={() => setExpandedId(isOpen ? null : entry.id)}
                  className="w-full p-5 text-left flex items-start justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="space-y-1.5 min-w-0">
                    <p className="text-xs text-slate-500">
                      {getExamSpec(entry.exam).shortName} · {entry.subject} ·{' '}
                      <MathText text={entry.chapter} /> · <MathText text={entry.topic} /> ·{' '}
                      <span
                        className={
                          entry.reason === 'wrong_answer' ? 'text-red-700 font-medium' : 'text-blue-700 font-medium'
                        }
                      >
                        {entry.reason === 'wrong_answer' ? 'Missed' : 'Bookmarked'}
                      </span>
                    </p>
                    <p className="text-sm text-slate-900 leading-relaxed line-clamp-2">
                      <MathText text={entry.prompt} />
                    </p>
                  </div>
                  {isOpen ? (
                    <ChevronUp className="w-4 h-4 text-slate-400 mt-1 shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-400 mt-1 shrink-0" />
                  )}
                </button>

                {isOpen && (
                  <div className="px-5 pb-5 pt-3 border-t border-slate-100 space-y-4">
                    {entry.options.length > 0 && (
                      <div className="grid sm:grid-cols-2 gap-2 text-xs text-slate-700">
                        {entry.options.map((opt, idx) => (
                          <div
                            key={idx}
                            className={`px-3 py-2 rounded-lg border ${
                              opt.trim().toLowerCase() === entry.correctAnswer.trim().toLowerCase()
                                ? 'border-emerald-500 bg-emerald-50 text-emerald-900 font-medium'
                                : 'border-slate-200 bg-slate-50'
                            }`}
                          >
                            {String.fromCharCode(65 + idx)}. <MathText text={opt} />
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="space-y-1">
                      <p className="text-xs font-mono text-slate-700">
                        Correct answer: <MathText text={entry.correctAnswer} />
                      </p>
                      <div className="text-xs text-slate-600 leading-relaxed whitespace-pre-wrap">
                        <MathText text={entry.explanation} />
                      </div>
                      {entry.citationUrl && (
                        <a
                          href={entry.citationUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline pt-1"
                        >
                          Official source
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>

                    <div className="space-y-2 pt-2 border-t border-slate-100">
                      <label className="block">
                        <span className="text-xs font-medium text-slate-700">Personal takeaway note</span>
                        <textarea
                          rows={2}
                          maxLength={500}
                          value={draft}
                          onChange={(e) =>
                            setNoteDrafts((prev) => ({ ...prev, [entry.id]: e.target.value }))
                          }
                          placeholder="Write the formula, mistake, or trick to remember..."
                          className="mt-1 w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                        />
                      </label>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-3">
                          <button
                            onClick={() => void handleSaveNote(entry)}
                            disabled={savingId === entry.id}
                            className="px-3 py-1.5 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-md"
                          >
                            {savingId === entry.id ? 'Saving...' : 'Save note'}
                          </button>
                          <button
                            onClick={() =>
                              onPracticeSimilar({
                                exam: entry.exam,
                                mode: 'chapter',
                                questionType: entry.questionType,
                                sourceMix: entry.sourceType === 'pyq' ? 'pyq' : 'all',
                                difficulty: entry.difficulty,
                                subject: entry.subject,
                                chapter: entry.chapter,
                                topic: entry.topic,
                                targetCount: 5,
                                durationMinutes: 15,
                              })
                            }
                            className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800"
                          >
                            Practice similar
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                          {onAskInCommunity && (
                            <button
                              type="button"
                              onClick={() => handleAskCommunity(entry)}
                              className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-blue-700"
                            >
                              <MessageSquarePlus className="w-3.5 h-3.5" />
                              Ask in Community
                            </button>
                          )}
                        </div>

                        <button
                          onClick={() => void handleDelete(entry.id)}
                          className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-red-700 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Remove
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
