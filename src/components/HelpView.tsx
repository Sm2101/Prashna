import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Flag,
  HelpCircle,
  Loader2,
  MessageSquarePlus,
  Search,
  Send,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { DEPARTMENT_CATALOG, EXAM_LIST, getExamSpec } from '../data/examCatalog';
import { isAdminUser } from '../lib/admin';
import {
  deleteCommunityPostAdmin,
  deleteCommunityReplyAdmin,
  deleteCommunityReportAdmin,
  fetchCommunityReportsAdmin,
} from '../lib/communityDb';
import {
  createFeedbackReport,
  deleteFeedbackReport,
  fetchAllFeedbackReportsAdmin,
  fetchMyFeedbackReports,
  updateFeedbackReportAdmin,
} from '../lib/feedbackDb';
import type {
  CommunityReport,
  ExamId,
  FeedbackCategory,
  FeedbackReport,
  FeedbackStatus,
  UserProfile,
} from '../types/exam';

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
    question: 'How does near-instant practice start work?',
    answer:
      'When you launch a session, Prashna generates Question 1 immediately with a fast minimal-thinking model without waiting on session setup, then quietly prefetches the rest of your set in the background while you solve.',
  },
  {
    id: 'shortcuts_resume',
    category: 'Practice & Speed',
    question: 'What keyboard shortcuts are available in the Practice Arena?',
    answer:
      'On MCQs, press A, B, C, or D to select an option. Press H to toggle the hint, and Enter to check your answer or jump to the next question. Unfinished sessions auto-save on this device so you can resume right from the Overview tab.',
  },
  {
    id: 'offline_pack',
    category: 'Practice & Speed',
    question: 'Can I practice when my internet drops?',
    answer:
      'Yes. Questions you load during practice are automatically cached per exam inside your Offline Question Pack (you can also tap "Save offline" in the Practice Arena). Launch them anytime from the Practice tab with zero internet.',
  },
  {
    id: 'wrong_question',
    category: 'Practice & Speed',
    question: 'I found a typo, ambiguous option, or wrong answer key in a question. What should I do?',
    answer:
      'Submit a report using the "Question / Answer error" category in the form on this page. Include the exam, chapter, and a short note describing what looked wrong so it can be reviewed and answered directly.',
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
      'Click "Install app" right above "Sign out" in the sidebar (or next to "Sign in" on the home page). On Chrome/Edge it installs in one tap; on iPhone Safari tap Share → Add to Home Screen.',
  },
  {
    id: 'leaderboard_xp',
    category: 'Leaderboard & Streaks',
    question: 'How do the Weekly Leaderboard and Milestone Badges work?',
    answer:
      'Weekly rankings reset automatically every Monday (ISO week) and count +10 XP per correct answer and +2 per attempted question. All-Time rankings also add +15 XP per best streak day. Milestones like Quarter Century, Century Club, 7-Day Streak, and Sharp Shooter unlock automatically.',
  },
  {
    id: 'community_dept',
    category: 'Community & Exams',
    question: 'How do upvotes, Best Solution badges, and reports work in Community?',
    answer:
      'You can upvote helpful doubts and replies, mark one reply as "Best Solution" on your own doubts, and tap the flag icon to report spam or incorrect answers. Use "Ask in Community" inside Practice or Notebook to share a question in one tap.',
  },
  {
    id: 'math_formatting',
    category: 'Community & Exams',
    question: 'Can I write math formulas in Community posts and replies?',
    answer:
      'Yes! Wrap formulas in single dollar signs like $\\frac{a}{b}$, $x^2$, or $\\sqrt{3}$ and Prashna renders them cleanly with KaTeX math typography.',
  },
  {
    id: 'sync_devices',
    category: 'Account & Privacy',
    question: 'Can I stay signed in on both my phone and laptop at the same time?',
    answer:
      'Yes. Sign in with the same Google account on both devices — your progress, notebook, Community posts, and Leaderboard standing sync automatically. Your email address is never shown publicly.',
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

const STATUS_STYLES: Record<FeedbackStatus, string> = {
  open: 'bg-amber-50 text-amber-800 border-amber-200',
  reviewed: 'bg-blue-50 text-blue-700 border-blue-200',
  resolved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

function formatReportDate(report: { createdAt?: { toDate?: () => Date; seconds?: number } }): string {
  const dt = report.createdAt?.toDate
    ? report.createdAt.toDate()
    : report.createdAt?.seconds
    ? new Date(report.createdAt.seconds * 1000)
    : null;
  if (!dt) return 'Just now';
  return dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function HelpView({ profile }: HelpViewProps) {
  const isAdmin = isAdminUser(profile.email);
  const [adminTab, setAdminTab] = useState<'feedback' | 'community'>('feedback');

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

  // Admin inbox state (only loaded when isAdmin === true)
  const [adminFeedback, setAdminFeedback] = useState<FeedbackReport[]>([]);
  const [adminCommunityReports, setAdminCommunityReports] = useState<CommunityReport[]>([]);
  const [adminLoading, setAdminLoading] = useState(false);
  const [adminError, setAdminError] = useState('');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [statusDrafts, setStatusDrafts] = useState<Record<string, FeedbackStatus>>({});
  const [adminSavingId, setAdminSavingId] = useState<string | null>(null);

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

  const loadAdminInbox = useCallback(async () => {
    if (!isAdmin) return;
    setAdminLoading(true);
    setAdminError('');
    try {
      const [allFb, allCr] = await Promise.all([
        fetchAllFeedbackReportsAdmin(),
        fetchCommunityReportsAdmin(),
      ]);
      setAdminFeedback(allFb);
      setAdminCommunityReports(allCr as CommunityReport[]);
      const nextReplies: Record<string, string> = {};
      const nextStatuses: Record<string, FeedbackStatus> = {};
      for (const r of allFb) {
        nextReplies[r.id] = r.adminReply ?? '';
        nextStatuses[r.id] = r.status;
      }
      setReplyDrafts(nextReplies);
      setStatusDrafts(nextStatuses);
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : 'Could not load Admin Inbox.');
    } finally {
      setAdminLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    void loadReports();
    if (isAdmin) {
      void loadAdminInbox();
    }
  }, [isAdmin, loadAdminInbox, loadReports]);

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
      if (isAdmin) {
        setAdminFeedback((prev) => [created, ...prev]);
        setReplyDrafts((prev) => ({ ...prev, [created.id]: '' }));
        setStatusDrafts((prev) => ({ ...prev, [created.id]: 'open' }));
      }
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
      if (isAdmin) {
        setAdminFeedback((prev) => prev.filter((r) => r.id !== reportId));
      }
    } catch (err) {
      setReportsError(err instanceof Error ? err.message : 'Could not delete report.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleAdminSaveFeedback = async (report: FeedbackReport) => {
    setAdminSavingId(report.id);
    setAdminError('');
    const nextStatus = statusDrafts[report.id] ?? report.status;
    const nextReply = replyDrafts[report.id] ?? '';
    try {
      await updateFeedbackReportAdmin(report.id, nextStatus, nextReply);
      setAdminFeedback((prev) =>
        prev.map((r) =>
          r.id === report.id ? { ...r, status: nextStatus, adminReply: nextReply.trim() } : r
        )
      );
      setReports((prev) =>
        prev.map((r) =>
          r.id === report.id ? { ...r, status: nextStatus, adminReply: nextReply.trim() } : r
        )
      );
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : 'Could not update feedback report.');
    } finally {
      setAdminSavingId(null);
    }
  };

  const handleAdminDismissCommunityReport = async (reportId: string) => {
    setAdminSavingId(reportId);
    setAdminError('');
    try {
      await deleteCommunityReportAdmin(reportId);
      setAdminCommunityReports((prev) => prev.filter((r) => r.id !== reportId));
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : 'Could not dismiss report.');
    } finally {
      setAdminSavingId(null);
    }
  };

  const handleAdminDeleteReportedContent = async (report: CommunityReport) => {
    setAdminSavingId(report.id);
    setAdminError('');
    try {
      if (report.targetType === 'reply' && report.replyId) {
        await deleteCommunityReplyAdmin(report.postId, report.replyId);
      } else {
        await deleteCommunityPostAdmin(report.postId);
      }
      await deleteCommunityReportAdmin(report.id);
      setAdminCommunityReports((prev) => prev.filter((r) => r.id !== report.id));
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : 'Could not remove reported content.');
    } finally {
      setAdminSavingId(null);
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

      {/* Admin Inbox — ONLY visible to owner admin email */}
      {isAdmin && (
        <section className="bg-white border border-blue-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-blue-700 shrink-0" />
              <div>
                <h2 className="font-display text-base font-bold text-slate-900">
                  Admin Inbox
                </h2>
                <p className="text-xs text-slate-500">
                  Visible only to your account — review feedback &amp; flagged community content
                </p>
              </div>
            </div>

            <div className="inline-flex p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setAdminTab('feedback')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  adminTab === 'feedback'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Feedback ({adminFeedback.length})
              </button>
              <button
                type="button"
                onClick={() => setAdminTab('community')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  adminTab === 'community'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Flagged Posts ({adminCommunityReports.length})
              </button>
            </div>
          </div>

          {adminError && (
            <p role="alert" className="px-5 py-3 text-xs text-red-700 bg-red-50 border-b border-red-200">
              {adminError}
            </p>
          )}

          {adminLoading ? (
            <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin text-blue-700" />
              <span>Loading inbox...</span>
            </div>
          ) : adminTab === 'feedback' ? (
            adminFeedback.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">No student feedback reports yet.</div>
            ) : (
              <div className="divide-y divide-slate-200">
                {adminFeedback.map((r) => (
                  <div key={r.id} className="p-5 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs text-slate-500">
                          <strong className="text-slate-800">{r.authorName}</strong> ·{' '}
                          {CATEGORY_LABEL_MAP.get(r.category) ?? r.category} ·{' '}
                          {getExamSpec(r.exam).shortName} · {formatReportDate(r)}
                        </p>
                        <p className="text-sm font-semibold text-slate-900 mt-0.5">{r.subject}</p>
                        <p className="text-xs text-slate-600 mt-1 whitespace-pre-wrap">{r.message}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDelete(r.id)}
                        aria-label="Delete feedback report"
                        className="p-1.5 text-slate-400 hover:text-red-700 rounded-md"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2">
                      <select
                        value={statusDrafts[r.id] ?? r.status}
                        onChange={(e) =>
                          setStatusDrafts((prev) => ({
                            ...prev,
                            [r.id]: e.target.value as FeedbackStatus,
                          }))
                        }
                        className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg sm:w-36"
                      >
                        <option value="open">Open</option>
                        <option value="reviewed">Reviewed</option>
                        <option value="resolved">Resolved</option>
                      </select>
                      <input
                        type="text"
                        maxLength={1000}
                        value={replyDrafts[r.id] ?? ''}
                        onChange={(e) =>
                          setReplyDrafts((prev) => ({ ...prev, [r.id]: e.target.value }))
                        }
                        placeholder="Write a reply visible to the student..."
                        className="flex-1 px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                      />
                      <button
                        type="button"
                        disabled={adminSavingId === r.id}
                        onClick={() => void handleAdminSaveFeedback(r)}
                        className="px-4 py-1.5 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg whitespace-nowrap"
                      >
                        {adminSavingId === r.id ? 'Saving...' : 'Save'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : adminCommunityReports.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No flagged community posts or replies. Everything looks clean!
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {adminCommunityReports.map((cr) => (
                <div key={cr.id} className="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="min-w-0 space-y-1">
                    <p className="text-xs text-slate-500 flex flex-wrap items-center gap-1.5">
                      <Flag className="w-3 h-3 text-amber-600" />
                      <span className="capitalize font-medium text-amber-800">{cr.reason}</span>
                      <span>·</span>
                      <span className="uppercase">{cr.targetType}</span>
                      <span>·</span>
                      <span>{DEPARTMENT_CATALOG[cr.department]?.shortName ?? cr.department}</span>
                      <span>·</span>
                      <span>Reported by {cr.reporterName}</span>
                      <span>·</span>
                      <span>{formatReportDate(cr)}</span>
                    </p>
                    <p className="text-sm text-slate-900">“{cr.excerpt}”</p>
                    {cr.note && <p className="text-xs text-slate-600">Note: {cr.note}</p>}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={adminSavingId === cr.id}
                      onClick={() => void handleAdminDismissCommunityReport(cr.id)}
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap"
                    >
                      Dismiss
                    </button>
                    <button
                      type="button"
                      disabled={adminSavingId === cr.id}
                      onClick={() => void handleAdminDeleteReportedContent(cr)}
                      className="px-3 py-1.5 text-xs font-medium text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 rounded-lg whitespace-nowrap"
                    >
                      Delete {cr.targetType}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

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
                placeholder="Search shortcuts, offline pack, themes, XP, streaks..."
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
              Only you and the app owner can view your submitted feedback and replies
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
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                    <span className="font-medium text-blue-700">
                      {CATEGORY_LABEL_MAP.get(report.category) ?? report.category}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="text-slate-500">
                      {getExamSpec(report.exam).shortName}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="font-mono text-slate-500">{formatReportDate(report)}</span>
                    <span
                      className={`px-2 py-0.5 text-[10px] font-medium capitalize border rounded ${STATUS_STYLES[report.status]}`}
                    >
                      {report.status}
                    </span>
                  </div>
                  <p className="text-sm font-medium text-slate-900">{report.subject}</p>
                  <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-wrap">
                    {report.message}
                  </p>
                  {report.adminReply && (
                    <div className="mt-2 p-3 bg-blue-50/70 border border-blue-200 rounded-lg text-xs text-slate-800">
                      <p className="font-semibold text-blue-800 mb-0.5">Response</p>
                      <p className="whitespace-pre-wrap leading-relaxed">{report.adminReply}</p>
                    </div>
                  )}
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
