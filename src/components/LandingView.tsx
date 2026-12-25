import { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Compass,
  ExternalLink,
  Infinity as InfinityIcon,
  Play,
  Swords,
  Target,
  Timer,
} from 'lucide-react';
import { EXAM_LIST, getExamSpec } from '../data/examCatalog';
import { fetchPublicScoreShare, type PublicChallengeShare } from '../lib/shareCardDb';
import { AppFooter } from './AppFooter';
import { GuestDemoModal } from './GuestDemoModal';
import { OfflineIndicator } from './OfflineIndicator';
import { PWAInstallButton } from './PWAInstallButton';
import { ShareButton } from './ShareButton';
import type { ExamId } from '../types/exam';

interface LandingViewProps {
  onSignIn: () => Promise<void>;
  authLoading: boolean;
  authError: string;
}

const HERO_IMG = '/src/assets/images/hero_study_desk_1797941921741.jpg';
const ARCHIVE_IMG = '/src/assets/images/archive_papers_desk_1797941924086.jpg';

export function LandingView({ onSignIn, authLoading, authError }: LandingViewProps) {
  const [heroBroken, setHeroBroken] = useState(false);
  const [archiveBroken, setArchiveBroken] = useState(false);
  const [demoOpen, setDemoOpen] = useState(false);
  const [demoExam, setDemoExam] = useState<ExamId>('jee_main');
  const [sharedChallenge, setSharedChallenge] = useState<PublicChallengeShare | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const demoParam = params.get('demo') as ExamId | null;
    if (demoParam && ['jee_main', 'neet_ug', 'cbse_12', 'cuet_ug'].includes(demoParam)) {
      setDemoExam(demoParam);
      setDemoOpen(true);
    }
    const challengeId = params.get('challenge');
    if (challengeId) {
      void fetchPublicScoreShare(challengeId).then((found) => {
        if (found) {
          setSharedChallenge(found);
          setDemoExam(found.exam);
        }
      });
    }
  }, []);

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-[#F8FAFC]/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-6xl mx-auto h-16 px-6 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-display text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            Prashna
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a href="#exams" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Exams
            </a>
            <a href="#modes" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Modes
            </a>
            <a href="#archives" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              PYQ Archives
            </a>
            <a href="#analytics" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Analytics
            </a>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <PWAInstallButton variant="header" />
            <button
              onClick={() => void onSignIn()}
              disabled={authLoading}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
            >
              {authLoading ? 'Signing in...' : 'Sign in'}
            </button>
          </div>
        </div>
      </header>

      <main id="top">
        {/* Hero Split */}
        <section className="max-w-6xl mx-auto px-6 pt-14 pb-12 lg:pt-20 lg:pb-16">
          <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-xs font-medium text-slate-500 mb-4 tracking-normal">
                JEE Main &amp; Advanced · NEET UG · CBSE 10 &amp; 12 · CUET UG
              </p>
              <h1 className="font-display text-4xl lg:text-5xl font-bold text-slate-900 tracking-tight leading-[1.12] [text-wrap:balance] mb-5">
                Daily exam practice built around your weak chapters
              </h1>
              <p className="text-base text-slate-600 leading-relaxed max-w-[60ch] mb-8">
                Combine grounded previous-year paper references from NTA, IIT, and CBSE portals with
                an endless supply of fresh MCQ and numerical problems. Every answer updates your
                topic mastery so tomorrow’s drill targets exactly where you lose marks.
              </p>

              {sharedChallenge && (
                <div className="mb-5 p-4 rounded-xl bg-blue-50 border border-blue-200 flex items-start gap-3">
                  <Swords className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-slate-900">
                      {sharedChallenge.creatorName}
                      {sharedChallenge.creatorUsername ? ` (@${sharedChallenge.creatorUsername})` : ''}{' '}
                      challenged you!
                    </p>
                    <p className="text-xs text-slate-700 mt-0.5">
                      Scored <span className="font-mono font-bold tabular-nums">{sharedChallenge.score}/{sharedChallenge.maxScore}</span> ({sharedChallenge.accuracy}% accuracy) on{' '}
                      {getExamSpec(sharedChallenge.exam).shortName} — {sharedChallenge.title}.
                    </p>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3">
                <button
                  onClick={() => {
                    setDemoOpen(true);
                  }}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
                >
                  <Play className="w-4 h-4" />
                  {sharedChallenge ? 'Try beating this score' : 'Try 5 questions free'}
                </button>
                <button
                  onClick={() => void onSignIn()}
                  disabled={authLoading}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium text-slate-800 bg-white hover:bg-slate-50 border border-slate-300 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
                >
                  {authLoading ? 'Connecting account...' : 'Continue with Google'}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-slate-500 mt-3">
                No login needed for the quick demo · 100% free, zero ads
              </p>

              {authError && (
                <p role="alert" className="mt-4 text-sm text-red-700">
                  {authError}
                </p>
              )}
            </div>

            <div className="lg:col-span-6">
              <div className="h-72 sm:h-96 lg:h-full min-h-[340px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                {heroBroken ? (
                  <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-slate-100 to-blue-50 text-slate-500 p-8 text-center">
                    <BookOpen className="w-10 h-10 mb-3 text-blue-700/70" />
                    <p className="font-display text-base font-semibold text-slate-800">
                      Structured Daily Study Desk
                    </p>
                    <p className="text-sm text-slate-500 mt-1">
                      Physics, Chemistry, Mathematics &amp; Biology practice
                    </p>
                  </div>
                ) : (
                  <img
                    src={HERO_IMG}
                    alt="Sunlit student study desk with open graph notebook showing physics projectile sketches and calculus curves"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroBroken(true)}
                    className="w-full h-full object-cover"
                  />
                )}
              </div>
            </div>
          </div>

          {/* 4-column summary strip below hero split */}
          <div className="mt-12 pt-8 border-t border-slate-200 grid sm:grid-cols-2 lg:grid-cols-4 gap-8">
            <div>
              <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">6</p>
              <p className="text-sm font-medium text-slate-900 mt-1">Exam Tracks</p>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                Official syllabus mapping and marking rules across engineering, medical, boards, and CUET.
              </p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">4</p>
              <p className="text-sm font-medium text-slate-900 mt-1">Practice Modes</p>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                Timed mocks, endless stream, weak-area drills, and chapter-by-chapter sessions.
              </p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">MCQ + Num</p>
              <p className="text-sm font-medium text-slate-900 mt-1">Dual Formats</p>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                Choose single-choice MCQs, exact numerical value problems, or a realistic mixed paper.
              </p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">Cloud Sync</p>
              <p className="text-sm font-medium text-slate-900 mt-1">Personal Analytics</p>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                Streaks, timing, wrong-answer notebook, and topic mastery saved across devices.
              </p>
            </div>
          </div>
        </section>

        {/* Supported Exams Table */}
        <section id="exams" className="bg-white border-y border-slate-200 py-16">
          <div className="max-w-6xl mx-auto px-6">
            <div className="max-w-2xl mb-10">
              <h2 className="font-display text-2xl lg:text-3xl font-bold text-slate-900 tracking-tight [text-wrap:balance]">
                Official exam patterns and marking schemes
              </h2>
              <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                Switch exams anytime from your workspace while keeping separate accuracy and timing
                history for every track.
              </p>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                    <th className="py-3 px-4">Exam</th>
                    <th className="py-3 px-4">Conducting Body</th>
                    <th className="py-3 px-4">Marking Scheme</th>
                    <th className="py-3 px-4">Core Subjects</th>
                    <th className="py-3 px-4 text-right">Official Portal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {EXAM_LIST.map((exam) => (
                    <tr key={exam.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-4 font-medium text-slate-900 whitespace-nowrap">
                        {exam.name}
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap">
                        {exam.conductingBody}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                        {exam.markingSummary}
                      </td>
                      <td className="py-3.5 px-4 text-slate-600">
                        {exam.subjects.map((s) => s.name).join(' · ')}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <a
                          href={exam.portalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 hover:underline"
                        >
                          {exam.portalName}
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* Practice Modes */}
        <section id="modes" className="max-w-6xl mx-auto px-6 py-16">
          <div className="max-w-2xl mb-10">
            <h2 className="font-display text-2xl lg:text-3xl font-bold text-slate-900 tracking-tight [text-wrap:balance]">
              Four ways to practice, every single day
            </h2>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">
              Before each session, choose your question format (MCQ, numerical, or mixed), source
              balance (grounded PYQs or fresh adaptive variations), and difficulty.
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center mb-4">
                <Timer className="w-5 h-5" />
              </div>
              <h3 className="font-display text-lg font-semibold text-slate-900">
                Timed Mock &amp; Sectional Tests
              </h3>
              <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                Pick a question count and countdown duration, navigate freely through a live
                question palette, mark doubts for review, and get full score and timing breakdowns
                graded under the exact exam rules.
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center mb-4">
                <InfinityIcon className="w-5 h-5" />
              </div>
              <h3 className="font-display text-lg font-semibold text-slate-900">
                Endless Practice Stream
              </h3>
              <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                Stay in flow with automatic background prefetching. As you solve, fresh questions
                queue seamlessly without repeating earlier stems, paired with instant hints and
                step-by-step solutions.
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center mb-4">
                <Target className="w-5 h-5" />
              </div>
              <h3 className="font-display text-lg font-semibold text-slate-900">
                Targeted Weak-Area Drills
              </h3>
              <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                Automatically pulls your lowest-accuracy and negative-marking chapters from your
                synced record and builds focused problem sets designed to turn red topics into
                reliable score builders.
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center mb-4">
                <Compass className="w-5 h-5" />
              </div>
              <h3 className="font-display text-lg font-semibold text-slate-900">
                Chapter-wise &amp; Topic-wise Practice
              </h3>
              <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                Drill specific syllabus units right after class—from Projectile Motion and Aldol
                Condensation to Definite Integration, Mendelian Genetics, or Arithmetic Progressions.
              </p>
            </div>
          </div>
        </section>

        {/* Grounded PYQ Archives Section */}
        <section id="archives" className="bg-white border-y border-slate-200 py-16">
          <div className="max-w-6xl mx-auto px-6 grid lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-5">
              <div className="h-64 lg:h-full min-h-[260px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                {archiveBroken ? (
                  <div className="w-full h-full flex flex-col items-center justify-center bg-slate-100 text-slate-500 p-6 text-center">
                    <BookOpen className="w-9 h-9 mb-2 text-slate-600" />
                    <p className="text-sm font-medium text-slate-700">Official Exam Paper Archives</p>
                  </div>
                ) : (
                  <img
                    src={ARCHIVE_IMG}
                    alt="Overhead view of neatly aligned printed examination booklets and millimeter grid paper"
                    referrerPolicy="no-referrer"
                    onError={() => setArchiveBroken(true)}
                    className="w-full h-full object-cover"
                  />
                )}
              </div>
            </div>

            <div className="lg:col-span-7 flex flex-col justify-center">
              <h2 className="font-display text-2xl lg:text-3xl font-bold text-slate-900 tracking-tight [text-wrap:balance]">
                Live web-grounded links to NTA, IIT, and CBSE archives
              </h2>
              <p className="text-sm text-slate-600 mt-3 leading-relaxed max-w-[62ch]">
                Whenever you search past papers or practice in PYQ mode, Prashna checks live web
                sources and cites official portals directly—so you can jump straight to official
                question booklets, marking schemes, and sample papers while drilling similar
                questions interactively.
              </p>

              <div className="mt-6 grid sm:grid-cols-2 gap-4 pt-6 border-t border-slate-200 text-sm">
                <div>
                  <p className="font-medium text-slate-900">NTA Exam Archives</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    jeemain.nta.nic.in · neet.nta.nic.in · cuetug.nta.nic.in
                  </p>
                </div>
                <div>
                  <p className="font-medium text-slate-900">IIT &amp; CBSE Portals</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    jeeadv.ac.in · cbse.gov.in · cbseacademic.nic.in
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Analytics summary section */}
        <section id="analytics" className="max-w-6xl mx-auto px-6 py-16">
          <div className="bg-white border border-slate-200 rounded-xl p-8 lg:p-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
            <div className="max-w-2xl">
              <h2 className="font-display text-2xl font-bold text-slate-900 tracking-tight [text-wrap:balance]">
                Know exactly where every mark goes
              </h2>
              <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                Track subject accuracy, average solve speed, daily streaks, and an automatic
                wrong-answer notebook synced to your personal account.
              </p>
            </div>
            <button
              onClick={() => void onSignIn()}
              disabled={authLoading}
              className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Start practicing free
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </section>
      </main>

      <div className="border-t border-slate-200 py-5">
        <div className="max-w-6xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>Prashna · Daily exam preparation workspace</span>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <span>Official references linked to NTA, IIT JEE Advanced, and CBSE portals</span>
            <ShareButton variant="footer" />
          </div>
        </div>
      </div>
      <AppFooter />
      <OfflineIndicator />

      {demoOpen && (
        <GuestDemoModal
          initialExam={demoExam}
          challengerName={sharedChallenge?.creatorName}
          challengerScoreText={
            sharedChallenge ? `${sharedChallenge.score}/${sharedChallenge.maxScore}` : undefined
          }
          onClose={() => setDemoOpen(false)}
          onSignIn={onSignIn}
          authLoading={authLoading}
        />
      )}
    </div>
  );
}
