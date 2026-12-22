import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Loader2,
  MessageSquarePlus,
  Search,
  Send,
  Trash2,
} from 'lucide-react';
import { EXAM_LIST, getExamSpec } from '../data/examCatalog';
import {
  createFeedbackReport,
  deleteFeedbackReport,
  fetchMyFeedbackReports,
} from '../lib/feedbackDb';
import type { ExamId, FeedbackCategory, FeedbackReport, UserProfile } from '../types/exam';

interface HelpViewProps {
  profile: UserProfile;
}

interface FaqItem {
  id: string;
  category: string;
  question: string;
  answer: string;
}

const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'slow_start',
    category: 'Practice & Speed',
    question: 'Why does starting a practice session take a few seconds after choosing settings?',
    answer:
      'When you choose "All" or "PYQ" sources, the server runs two steps in sequence before showing your first question: (1) a live web search across official NTA, IIT, and CBSE portals for grounded paper patterns, and (2) generating the full batch of questions with options, hints, and step-by-step solutions. On free hosting, the very first request after 15 minutes of inactivity can also take an extra 20–40 seconds while the server wakes up. Tip: Choosing "Generated only" skips the web-search pass and loads noticeably faster.',
  },
  {
    id: 'wrong_question',
    category: 'Practice & Speed',
    question: 'I found a typo, ambiguous option, or wrong answer key in a question. What should I do?',
    answer:
      'Submit a report using the "Question error" category in the Feedback & Report form on this page. Include the exam, chapter, and a short line describing what looked wrong so it can be reviewed and fixed.',
  },
  {
    id: 'theme_switch',
    category: 'Themes & App',
    question: 'How do I switch between Light, Dark, Sepia Paper, and Midnight modes?',
    answer:
      'Go to the Overview tab and click the theme button (sun/moon icon) near the top right. Every click cycles sequentially through Light → Dark → Sepia Paper → Midnight. Your choice is saved automatically on this device.',
  },
  {
    id: 'pwa_install',
    category: 'Themes & App',
    question: 'How do I install Prashna as an app on Android, iPhone, or Desktop?',
    answer:
      'Click "Install app" right above "Sign out" in the sidebar (or next to "Sign in" on the home page). On Chrome/Edge it installs in one tap; on iPhone Safari tap Share → Add to Home Screen. It opens full-screen without a browser bar.',
  },
  {
    id: 'pwa_updates',
    category: 'Themes & App',
    question: 'Do I need to reinstall the app when new features or fixes are added?',
    answer:
      'No. Prashna updates automatically in the background whenever a new version goes live. Both the website and your installed phone app stay on the same version and share your same Google account.',
  },
  {
    id: 'leaderboard_xp',
    category: 'Leaderboard & Streaks',
    question: 'How is Leaderboard XP calculated?',
    answer:
      'Your XP is calculated transparently as: (Correct answers × 10) + (Total attempted × 2) + (Longest streak × 15). You can toggle between your active exam department and All-India rankings, or sort by Streak, Accuracy, and Solved count.',
  },
  {
    id: 'streak_reset',
    category: 'Leaderboard & Streaks',
    question: 'How do study streaks and daily goals work?',
    answer:
      'Your daily goal resets at midnight local time. Answering at least one question each day keeps your streak alive; missing a full calendar day resets your current streak while your best streak stays saved.',
  },
  {
    id: 'community_dept',
    category: 'Community & Exams',
    question: 'Why do I only see posts from my own exam department in Community?',
    answer:
      'Community feeds are separated by department (JEE Main & Advanced share JEE; NEET, CBSE 12, CBSE 10, and CUET each have their own room) so discussions stay relevant. Switch your "Active exam" in the sidebar anytime to enter that department.',
  },
  {
    id: 'community_media',
    category: 'Community & Exams',
    question: 'What images or audio can I attach in Community posts and replies?',
    answer:
      'You can attach compressed photos (JPG, PNG, WebP) and short audio clips or live voice notes (up to ~45 seconds). Large images are automatically resized before upload so the feed stays fast on mobile data.',
  },
  {
    id: 'switch_exam',
    category: 'Community & Exams',
    question: 'Will switching my Active Exam erase my previous exam history?',
    answer:
      'No. Your sessions, topic mastery, wrong-answer notebook, and streaks remain safely synced to your Google account across all exams.',
  },
  {
    id: 'sync_devices',
    category: 'Account & Privacy',
    question: 'Can I stay signed in on both my phone and laptop at the same time?',
    answer:
      'Yes. Sign in with the same Google account on both devices — your progress, notebook, Community posts, and Leaderboard standing sync automatically. Your email address is never shown publicly in Community or Leaderboard.',
  },
  {
    id: 'pyq_official',
    category: 'Practice & Speed',
    question: 'Are PYQ links checked against official NTA, IIT, and CBSE websites?',
    answer:
      'Yes. The PYQ Archive and PYQ practice mode search live web sources and cite official portals like jeemain.nta.nic.in, jeeadv.ac.in, neet.nta.nic.in, cbseacademic.nic.in, and cuetug.nta.nic.in whenever available.',
  },
];

const CATEGORY_OPTIONS: { id: FeedbackCategory; label: string }[] = [
  { id: 'bug', label: 'Bug / Technical issue' },
  { id: 'question_error', label: 'Question / Answer error' },
  { id: 'feature', label: 'Feature request' },
  { id: 'feedback', label: 'General feedback' },
  { id: 'other', label: 'Other' },
];

const CATEGORY_LABEL_MAP = new Map<FeedbackCategory, string>(
  CATEGORY_OPTIONS.map((c) => [c.id, c.label])
);

function formatReportDate(report: FeedbackReport): string {
  const dt = report.createdAt?.toDate
    ? report.createdAt.toDate()
    : report.createdAt?.seconds
    ? new Date(report.createdAt.seconds * 1000)
    : null;
  if (!dt) return 'Just now';
  return dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function HelpView({ profile }: HelpViewProps) {
  const [faqQuery, setFaqQuery] = useState('');
  const [openFaqId, setOpenFaqId] = useState<string>('slow_start');

  const [category, setCategory] = useState<FeedbackCategory>('bug');
  const [exam, setExam] = useState<ExamId>(profile.activeExam);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submitSuccess, setSubmitSuccess] = useState('');

  const [reports, setReports] = useState<FeedbackReport[]>([]);
  const [reportsLoading, setReportsLoading] = useState(true);
  const [reportsError, setReportsError] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadReports = useCallback(async () => {
    setReportsLoading(true);
    setReportsError('');
    try {
      const items = await fetchMyFeedbackReports(profile.uid);
      setReports(items);
    } catch (err) {
      setReportsError(
        err instanceof Error ? err.message : 'Could not load your submitted reports.'
      );
    } finally {
      setReportsLoading(false);
    }
  }, [profile.uid]);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  const filteredFaqs = useMemo(() => {
    const q = faqQuery.trim().toLowerCase();
    if (!q) return FAQ_ITEMS;
    return FAQ_ITEMS.filter(
      (item) =>
        item.question.toLowerCase().includes(q) ||
        item.answer.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
    );
  }, [faqQuery]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');
    setSubmitSuccess('');
    setSubmitting(true);
    try {
      const created = await createFeedbackReport({
        profile,
        category,
        exam,
        subject,
        message,
      });
      setReports((prev) => [created, ...prev]);
      setSubject('');
      setMessage('');
      setSubmitSuccess('Thanks! Your report has been saved and will appear below.');
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Could not submit your report. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (reportId: string) => {
    setDeletingId(reportId);
    try {
      await deleteFeedbackReport(reportId);
      setReports((prev) => prev.filter((r) => r.id !== reportId));
    } catch (err) {
      setReportsError(
        err instanceof Error ? err.message : 'Could not delete report.'
      );
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
          Help &amp; Feedback
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Find instant answers to common questions or send bug reports, question corrections, and
          feature ideas.
        </p>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* FAQs Column */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-5 border-b border-slate-200 space-y-3">
            <div className="flex items-center gap-2">
              <HelpCircle className="w-4 h-4 text-blue-700 shrink-0" />
              <h2 className="font-display text-base font-semibold text-slate-900">
                Frequently Asked Questions
              </h2>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={faqQuery}
                onChange={(e) => setFaqQuery(e.target.value)}
                placeholder="Search slow loading, themes, install, XP, streaks..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/30"
              />
            </div>
          </div>

          <div className="divide-y divide-slate-200">
            {filteredFaqs.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No matching FAQ found. Send your question using the feedback form on the right.
              </div>
            ) : (
              filteredFaqs.map((item) => {
                const isOpen = openFaqId === item.id;
                return (
                  <div key={item.id} className="px-5 py-3.5">
                    <button
                      type="button"
                      onClick={() => setOpenFaqId(isOpen ? '' : item.id)}
                      className="w-full flex items-start justify-between gap-4 text-left"
                    >
                      <div className="min-w-0">
                        <span className="text-[11px] font-medium text-blue-700 block mb-0.5">
                          {item.category}
                        </span>
                        <span className="text-sm font-medium text-slate-900">
                          {item.question}
                        </span>
                      </div>
                      {isOpen ? (
                        <ChevronUp className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
                      )}
                    </button>
                    {isOpen && (
                      <p className="mt-2.5 text-sm text-slate-600 leading-relaxed">
                        {item.answer}
                      </p>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Feedback / Report Form Column */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center gap-2 mb-1">
            <MessageSquarePlus className="w-4 h-4 text-blue-700 shrink-0" />
            <h2 className="font-display text-base font-semibold text-slate-900">
              Send Feedback or Report
            </h2>
          </div>
          <p className="text-xs text-slate-500 mb-4">
            Reports are saved privately under your account (no email is exposed).
          </p>

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as FeedbackCategory)}
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/30"
              >
                {CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Related exam</label>
              <select
                value={exam}
                onChange={(e) => setExam(e.target.value as ExamId)}
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/30"
              >
                {EXAM_LIST.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Subject</label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                maxLength={120}
                required
                placeholder="e.g. Electrostatics numerical answer mismatch"
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/30"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium text-slate-700">Details</label>
                <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                  {message.length}/2000
                </span>
              </div>
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                maxLength={2000}
                rows={4}
                required
                placeholder="Describe what happened, steps to reproduce, or what you'd like improved..."
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/30 resize-y"
              />
            </div>

            {submitError && (
              <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {submitError}
              </p>
            )}

            {submitSuccess && (
              <p
                role="status"
                className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                {submitSuccess}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Submitting...
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  Submit report
                </>
              )}
            </button>
          </form>
        </section>
      </div>

      {/* My Submitted Reports */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-900">
              My submitted reports ({reports.length})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Only you can view or remove your submitted feedback
            </p>
          </div>
        </div>

        {reportsError && (
          <p role="alert" className="px-5 py-3 text-xs text-red-700 bg-red-50 border-b border-red-200">
            {reportsError}
          </p>
        )}

        {reportsLoading ? (
          <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin text-blue-700" />
            <span>Loading your reports...</span>
          </div>
        ) : reports.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            You haven&apos;t submitted any reports yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {reports.map((report) => (
              <div key={report.id} className="px-5 py-4 flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs mb-1">
                    <span className="font-medium text-blue-700">
                      {CATEGORY_LABEL_MAP.get(report.category) ?? report.category}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="text-slate-500">
                      {getExamSpec(report.exam).shortName}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="font-mono text-slate-500">{formatReportDate(report)}</span>
                    <span className="text-slate-400">·</span>
                    <span className="capitalize font-medium text-slate-700">{report.status}</span>
                  </div>
                  <p className="text-sm font-medium text-slate-900">{report.subject}</p>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed whitespace-pre-wrap">
                    {report.message}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => void handleDelete(report.id)}
                  disabled={deletingId === report.id}
                  aria-label="Delete report"
                  className="p-1.5 text-slate-400 hover:text-red-700 rounded-md transition-colors shrink-0 disabled:opacity-50"
                >
                  {deletingId === report.id ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Trash2 className="w-4 h-4" />
                  )}
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
