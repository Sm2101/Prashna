import { useState } from 'react';
import {
  ArrowRight,
  ExternalLink,
  Globe,
  Loader2,
  Search,
} from 'lucide-react';
import { EXAM_LIST, getExamSpec } from '../data/examCatalog';
import { searchOfficialPyqs } from '../lib/api';
import type { ExamId, PracticeConfig, PyqSearchResult } from '../types/exam';

interface PyqArchiveViewProps {
  activeExam: ExamId;
  onPracticeSimilar: (config: PracticeConfig) => void;
}

const YEARS = ['', '2025', '2024', '2023', '2022', '2021', '2020'];

export function PyqArchiveView({ activeExam, onPracticeSimilar }: PyqArchiveViewProps) {
  const [exam, setExam] = useState<ExamId>(activeExam);
  const [subject, setSubject] = useState('');
  const [year, setYear] = useState('');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<PyqSearchResult | null>(null);

  const examSpec = getExamSpec(exam);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const data = await searchOfficialPyqs({
        exam,
        subject,
        year,
        query: query.trim(),
      });
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch official archive results.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-5xl space-y-8">
      <div>
        <h1 className="font-display text-2xl lg:text-3xl font-bold text-slate-900 tracking-tight">
          Official PYQ Archive Finder
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Search live web records across NTA, IIT JEE Advanced, and CBSE portals for previous-year
          papers, sample question papers, and marking schemes.
        </p>
      </div>

      {/* Search Form */}
      <form
        onSubmit={(e) => void handleSearch(e)}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
      >
        <div className="grid sm:grid-cols-4 gap-4">
          <label className="block">
            <span className="text-xs font-medium text-slate-600">Exam</span>
            <select
              value={exam}
              onChange={(e) => {
                setExam(e.target.value as ExamId);
                setSubject('');
              }}
              className="mt-1.5 w-full px-3 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/30"
            >
              {EXAM_LIST.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="text-xs font-medium text-slate-600">Subject</span>
            <select
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="mt-1.5 w-full px-3 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/30"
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
            <span className="text-xs font-medium text-slate-600">Year</span>
            <select
              value={year}
              onChange={(e) => setYear(e.target.value)}
              className="mt-1.5 w-full px-3 py-2.5 text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/30"
            >
              <option value="">Any recent year</option>
              {YEARS.filter(Boolean).map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="text-xs font-medium text-slate-600">Topic or keyword</span>
            <input
              type="text"
              maxLength={120}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="e.g., Electrostatics shift 1"
              className="mt-1.5 w-full px-3 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/30"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-xs text-slate-500">
            Official portal: {examSpec.portalName} · {examSpec.conductingBody}
          </p>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
            {loading ? 'Searching portals...' : 'Search archives'}
          </button>
        </div>
      </form>

      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}

      {/* Search Results */}
      {loading && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
          <div className="h-4 w-1/3 bg-slate-100 rounded skeleton-pulse" />
          <div className="h-4 w-full bg-slate-100 rounded skeleton-pulse" />
          <div className="h-4 w-5/6 bg-slate-100 rounded skeleton-pulse" />
          <div className="h-4 w-2/3 bg-slate-100 rounded skeleton-pulse" />
        </div>
      )}

      {result && !loading && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
              <h2 className="font-display text-base font-semibold text-slate-900">
                Archive summary · {getExamSpec(result.exam).name}
                {result.subject ? ` · ${result.subject}` : ''}
                {result.year ? ` · ${result.year}` : ''}
              </h2>
              <button
                onClick={() =>
                  onPracticeSimilar({
                    exam: result.exam,
                    mode: 'chapter',
                    questionType: 'mixed',
                    sourceMix: 'pyq',
                    difficulty: 'exam',
                    subject: result.subject,
                    chapter: '',
                    topic: '',
                    targetCount: 5,
                    durationMinutes: 15,
                    seedQuery: query.trim(),
                  })
                }
                className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap"
              >
                Practice similar PYQs
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
              {result.summary}
            </div>
          </div>

          {/* Grounded Citations */}
          {result.sources.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200">
                <h3 className="font-display text-base font-semibold text-slate-900">
                  Cited web sources
                </h3>
              </div>
              <div className="divide-y divide-slate-200">
                {result.sources.map((src) => (
                  <a
                    key={src.url}
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-6 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">{src.title}</p>
                      <p className="text-xs text-slate-500 mt-0.5 truncate">
                        {src.domain}
                        {src.isOfficial ? ' · Official portal' : ''}
                      </p>
                    </div>
                    <ExternalLink className="w-4 h-4 text-slate-400 shrink-0" />
                  </a>
                ))}
              </div>
            </div>
          )}

          {/* Suggested chapters to practice */}
          {result.suggestedChapters.length > 0 && (
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900 mb-3">
                High-yield chapters to drill next
              </h3>
              <div className="grid sm:grid-cols-2 gap-4">
                {result.suggestedChapters.map((item, idx) => (
                  <div
                    key={idx}
                    className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <p className="text-xs text-slate-500">
                        {item.subject} · {item.chapter}
                      </p>
                      <p className="text-sm font-semibold text-slate-900 mt-1">{item.topic}</p>
                      <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{item.reason}</p>
                    </div>
                    <button
                      onClick={() =>
                        onPracticeSimilar({
                          exam: result.exam,
                          mode: 'chapter',
                          questionType: 'mixed',
                          sourceMix: 'pyq',
                          difficulty: 'exam',
                          subject: item.subject,
                          chapter: item.chapter,
                          topic: item.topic,
                          targetCount: 5,
                          durationMinutes: 15,
                        })
                      }
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:text-blue-800 self-start"
                    >
                      Start 5 PYQ-style questions
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Official Direct Portals Directory */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center gap-2">
          <Globe className="w-4 h-4 text-slate-500" />
          <h2 className="font-display text-base font-semibold text-slate-900">
            Official examination portals
          </h2>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 divide-y sm:divide-y-0 sm:gap-px bg-slate-200">
          {EXAM_LIST.map((item) => (
            <a
              key={item.id}
              href={item.pyqPortalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="bg-white p-5 hover:bg-slate-50 transition-colors flex items-start justify-between gap-3"
            >
              <div>
                <p className="text-sm font-medium text-slate-900">{item.name}</p>
                <p className="text-xs text-slate-500 mt-0.5">
                  {item.conductingBody} · {item.portalName}
                </p>
              </div>
              <ExternalLink className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
            </a>
          ))}
        </div>
      </div>
    </div>
  );
}
