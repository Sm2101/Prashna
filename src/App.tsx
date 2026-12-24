import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  BarChart3,
  Bookmark,
  BookOpenCheck,
  Check,
  ClipboardCheck,
  HelpCircle,
  LayoutDashboard,
  Loader2,
  Menu,
  Palette,
  Trophy,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import { AnalyticsView } from './components/AnalyticsView';
import { AppFooter } from './components/AppFooter';
import { CbtSimulatorView } from './components/CbtSimulatorView';
import { CommunitySpaceView } from './components/CommunitySpaceView';
import { DashboardView } from './components/DashboardView';
import { HelpView } from './components/HelpView';
import { LandingView } from './components/LandingView';
import { LeaderboardView } from './components/LeaderboardView';
import { NotebookView } from './components/NotebookView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { OnboardingModal } from './components/OnboardingModal';
import { PracticeArenaView } from './components/PracticeArenaView';
import { PracticeHubView } from './components/PracticeHubView';
import { ProfileView } from './components/ProfileView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ShareButton } from './components/ShareButton';
import { TestsHubView } from './components/TestsHubView';
import type { CbtLaunchConfig } from './data/cbtCatalog';
import { EXAM_LIST, getExamSpec } from './data/examCatalog';
import { useTheme } from './hooks/useTheme';
import {
  ensureUserProfile,
  fetchStudentDashboardData,
  saveOnboardingPrefs,
  updateActiveExam,
} from './lib/db';
import { auth, googleProvider } from './lib/firebase';
import { syncLeaderboardEntry } from './lib/leaderboardDb';
import { ensureSocialIdentity } from './lib/socialDb';
import type {
  BookmarkEntry,
  CommunityDraft,
  ExamId,
  PracticeConfig,
  PracticeSession,
  StudentClass,
  TopicStat,
  UserProfile,
} from './types/exam';

type WorkspaceTab =
  | 'overview'
  | 'practice'
  | 'tests'
  | 'community'
  | 'leaderboard'
  | 'analytics'
  | 'notebook'
  | 'help'
  | 'profile';

const NAV_ITEMS: { id: WorkspaceTab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'practice', label: 'Practice', icon: BookOpenCheck },
  { id: 'tests', label: 'Tests', icon: ClipboardCheck },
  { id: 'community', label: 'Community', icon: Users },
  { id: 'leaderboard', label: 'Leaderboard', icon: Trophy },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'notebook', label: 'Notebook', icon: Bookmark },
  { id: 'help', label: 'Help', icon: HelpCircle },
];

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [dataError, setDataError] = useState('');

  const [topicStats, setTopicStats] = useState<TopicStat[]>([]);
  const [sessions, setSessions] = useState<PracticeSession[]>([]);
  const [bookmarks, setBookmarks] = useState<BookmarkEntry[]>([]);

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');
  const [activeSessionConfig, setActiveSessionConfig] = useState<PracticeConfig | null>(null);
  const [activeCbtConfig, setActiveCbtConfig] = useState<CbtLaunchConfig | null>(null);
  const [communityDraft, setCommunityDraft] = useState<CommunityDraft | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const themeMenuRef = useRef<HTMLDivElement | null>(null);

  const { theme, currentSpec, setTheme, themes } = useTheme();

  useEffect(() => {
    if (!themeMenuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (themeMenuRef.current && !themeMenuRef.current.contains(e.target as Node)) {
        setThemeMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [themeMenuOpen]);

  const loadWorkspaceData = useCallback(async (uid: string) => {
    setDataError('');
    try {
      const data = await fetchStudentDashboardData(uid);
      setTopicStats(data.topicStats);
      setSessions(data.sessions);
      setBookmarks(data.bookmarks);
    } catch (err) {
      setDataError(
        err instanceof Error ? err.message : 'Unable to sync your progress right now.'
      );
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (!nextUser) {
        setProfile(null);
        setTopicStats([]);
        setSessions([]);
        setBookmarks([]);
        setActiveSessionConfig(null);
        setActiveCbtConfig(null);
        return;
      }

      setProfileLoading(true);
      setDataError('');
      try {
        const ensured = await ensureUserProfile(nextUser);
        setProfile(ensured);
        void ensureSocialIdentity(ensured)
          .then((res) => {
            setProfile((prev) =>
              prev && prev.uid === ensured.uid
                ? { ...prev, username: res.username, bio: res.bio }
                : prev
            );
          })
          .catch(() => {
            // Non-blocking; Community Space retries if needed
          });
        await loadWorkspaceData(nextUser.uid);
      } catch (err) {
        setDataError(
          err instanceof Error ? err.message : 'Unable to load your student profile.'
        );
      } finally {
        setProfileLoading(false);
      }
    });
    return unsub;
  }, [loadWorkspaceData]);

  const handleSignIn = async () => {
    setAuthLoading(true);
    setAuthError('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in failed.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError('Google sign-in could not be completed. Please try again.');
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    setActiveSessionConfig(null);
    setActiveCbtConfig(null);
    setActiveTab('overview');
    await signOut(auth);
  };

  const handleOnboardingComplete = async (prefs: {
    displayName: string;
    targetExams: ExamId[];
    activeExam: ExamId;
    studentClass: StudentClass;
    dailyGoal: number;
  }) => {
    if (!user || !profile) return;
    await saveOnboardingPrefs(user.uid, prefs);
    const nextProfile: UserProfile = {
      ...profile,
      ...prefs,
      onboardingComplete: true,
    };
    setProfile(nextProfile);
    void syncLeaderboardEntry(nextProfile);
  };

  const handleChangeExam = async (exam: ExamId) => {
    if (!user || !profile || profile.activeExam === exam) return;
    const nextProfile: UserProfile = { ...profile, activeExam: exam };
    setProfile(nextProfile);
    await updateActiveExam(user.uid, exam);
    void syncLeaderboardEntry(nextProfile);
  };

  const handleStartSession = (config: PracticeConfig) => {
    setActiveSessionConfig(config);
    setMobileMenuOpen(false);
  };

  const handleExitSession = async (refreshData: boolean) => {
    const wasChallenge = Boolean(activeSessionConfig?.challengeId);
    setActiveSessionConfig(null);
    if (refreshData && user) {
      await loadWorkspaceData(user.uid);
    }
    setActiveTab(wasChallenge ? 'community' : 'overview');
  };

  const handleLaunchCbt = (config: CbtLaunchConfig) => {
    setActiveSessionConfig(null);
    setActiveCbtConfig(config);
    setMobileMenuOpen(false);
  };

  const handleExitCbt = async (refreshData: boolean) => {
    setActiveCbtConfig(null);
    if (refreshData && user) {
      await loadWorkspaceData(user.uid);
    }
    setActiveTab('tests');
  };

  const handleAskInCommunity = (draft: CommunityDraft) => {
    setActiveSessionConfig(null);
    setCommunityDraft(draft);
    setActiveTab('community');
    setMobileMenuOpen(false);
  };

  if (!authReady || profileLoading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
        <div className="flex-1 flex items-center justify-center">
          <div className="flex items-center gap-2.5 text-sm text-slate-600">
            <Loader2 className="w-4 h-4 animate-spin text-blue-700" />
            <span>Loading Prashna...</span>
          </div>
        </div>
        <AppFooter />
      </div>
    );
  }

  if (!user || !profile) {
    return (
      <LandingView
        onSignIn={handleSignIn}
        authLoading={authLoading}
        authError={
          authError ||
          (dataError && user
            ? 'Signed in, but could not load profile. Ensure your Google email is verified.'
            : '')
        }
      />
    );
  }

  if (!profile.onboardingComplete) {
    return <OnboardingModal profile={profile} onComplete={handleOnboardingComplete} />;
  }

  if (activeCbtConfig) {
    return (
      <CbtSimulatorView
        profile={profile}
        config={activeCbtConfig}
        onExit={(refresh) => void handleExitCbt(refresh)}
        onProfileUpdated={(next) => setProfile(next)}
      />
    );
  }

  // Dedicated full-viewport Community Social Space (separate from study sidebar)
  if (!activeSessionConfig && activeTab === 'community') {
    return (
      <>
        <CommunitySpaceView
          profile={profile}
          initialDraft={communityDraft}
          onDraftConsumed={() => setCommunityDraft(null)}
          onExitSpace={() => setActiveTab('overview')}
          onProfileUpdated={(next) => setProfile(next)}
          onLaunchChallengePractice={handleStartSession}
          theme={theme}
          currentSpec={currentSpec}
          setTheme={setTheme}
          themes={themes}
        />
        <OfflineIndicator />
      </>
    );
  }

  const activeNavLabel =
    activeTab === 'profile'
      ? 'Profile'
      : NAV_ITEMS.find((n) => n.id === activeTab)?.label ?? 'Overview';

  const initials = (profile.displayName || 'S')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-60 shrink-0 flex-col bg-white border-r border-slate-200 sticky top-0 h-screen">
        <div className="h-16 px-6 flex items-center border-b border-slate-200">
          <button
            onClick={() => {
              setActiveSessionConfig(null);
              setActiveTab('overview');
            }}
            className="font-display text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap"
          >
            Prashna
          </button>
        </div>

        <div className="px-4 py-4 border-b border-slate-100">
          <label className="block">
            <span className="text-[11px] font-medium text-slate-500 px-1">Active exam</span>
            <select
              value={profile.activeExam}
              onChange={(e) => void handleChangeExam(e.target.value as ExamId)}
              className="mt-1 w-full px-2.5 py-2 text-sm font-medium bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/30"
            >
              {EXAM_LIST.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.shortName}
                </option>
              ))}
            </select>
          </label>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = !activeSessionConfig && activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setActiveSessionConfig(null);
                  setActiveTab(item.id);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-50 text-blue-700'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Footer: Profile above Install app (Sign out moved inside Profile) */}
        <div className="p-4 border-t border-slate-200 space-y-2.5">
          <button
            type="button"
            onClick={() => {
              setActiveSessionConfig(null);
              setActiveTab('profile');
            }}
            className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left transition-colors ${
              !activeSessionConfig && activeTab === 'profile'
                ? 'bg-blue-50 text-blue-700'
                : 'hover:bg-slate-50 text-slate-900'
            }`}
          >
            {profile.avatarDataUrl ? (
              <img
                src={profile.avatarDataUrl}
                alt={profile.displayName}
                className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0"
              />
            ) : (
              <div className="w-8 h-8 rounded-full bg-blue-50 border border-blue-200 text-blue-700 flex items-center justify-center text-xs font-bold shrink-0">
                {initials || <UserIcon className="w-3.5 h-3.5" />}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold truncate">{profile.displayName}</p>
              <p className="text-[11px] text-slate-500 truncate">Profile &amp; settings</p>
            </div>
          </button>

          <PWAInstallButton variant="sidebar" />
          <ShareButton variant="sidebar" />
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/30"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-64 max-w-[80vw] bg-white h-full border-r border-slate-200 flex flex-col">
            <div className="h-14 px-5 flex items-center justify-between border-b border-slate-200">
              <span className="font-display text-lg font-bold text-slate-900">Prashna</span>
              <button
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation"
                className="p-1.5 text-slate-500 hover:text-slate-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 border-b border-slate-100">
              <select
                value={profile.activeExam}
                onChange={(e) => void handleChangeExam(e.target.value as ExamId)}
                className="w-full px-3 py-2 text-sm font-medium bg-slate-50 border border-slate-200 rounded-lg"
              >
                {EXAM_LIST.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = !activeSessionConfig && activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      setActiveSessionConfig(null);
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg ${
                      active ? 'bg-blue-50 text-blue-700' : 'text-slate-600'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-200 space-y-2">
              <button
                type="button"
                onClick={() => {
                  setActiveSessionConfig(null);
                  setActiveTab('profile');
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium ${
                  activeTab === 'profile' ? 'bg-blue-50 text-blue-700' : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <UserIcon className="w-4 h-4" />
                <span>Profile</span>
              </button>
              <PWAInstallButton
                variant="sidebar"
                onAfterClick={() => setMobileMenuOpen(false)}
              />
              <ShareButton
                variant="sidebar"
                onAfterClick={() => setMobileMenuOpen(false)}
              />
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Title Bar with Theme Switcher + Profile Button */}
        <header className="h-14 lg:h-16 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-1.5 text-slate-600 hover:text-slate-900 rounded-md"
            >
              <Menu className="w-5 h-5" />
            </button>
            <p className="text-sm text-slate-500 truncate whitespace-nowrap">
              <span>{getExamSpec(profile.activeExam).shortName}</span>
              <span className="mx-2 text-slate-300">/</span>
              <span className="text-slate-900 font-medium">
                {activeSessionConfig ? 'Practice Arena' : activeNavLabel}
              </span>
            </p>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            <span className="hidden md:inline text-xs font-mono text-slate-500 tabular-nums whitespace-nowrap">
              Streak: {profile.currentStreak}d
            </span>

            {/* Theme Picker Popover (8 themes with swatches) */}
            <div className="relative" ref={themeMenuRef}>
              <button
                type="button"
                onClick={() => setThemeMenuOpen((o) => !o)}
                aria-label="Change color theme"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors whitespace-nowrap"
              >
                <span
                  className="w-3 h-3 rounded-full border shrink-0"
                  style={{
                    backgroundColor: currentSpec.swatchAccent,
                    borderColor: currentSpec.swatchBorder,
                  }}
                />
                <Palette className="w-3.5 h-3.5 text-slate-500 hidden sm:inline" />
                <span className="hidden sm:inline">{currentSpec.shortLabel}</span>
              </button>

              {themeMenuOpen && (
                <div className="absolute right-0 mt-2 w-60 bg-white border border-slate-200 rounded-xl shadow-lg p-2 z-50">
                  <p className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-500">
                    Choose theme
                  </p>
                  <div className="space-y-0.5 max-h-80 overflow-y-auto">
                    {themes.map((t) => {
                      const active = theme === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            setTheme(t.id);
                            setThemeMenuOpen(false);
                          }}
                          className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left transition-colors ${
                            active
                              ? 'bg-blue-50 text-blue-700'
                              : 'hover:bg-slate-50 text-slate-700'
                          }`}
                        >
                          <span
                            className="w-5 h-5 rounded-md border flex items-center justify-center shrink-0"
                            style={{
                              backgroundColor: t.swatchBg,
                              borderColor: t.swatchBorder,
                            }}
                          >
                            <span
                              className="w-2 h-2 rounded-full"
                              style={{ backgroundColor: t.swatchAccent }}
                            />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-xs font-semibold truncate">{t.label}</span>
                            <span className="block text-[10px] text-slate-500 truncate">
                              {t.description}
                            </span>
                          </span>
                          {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Profile Button (replaces New session button in title bar) */}
            <button
              type="button"
              onClick={() => {
                setActiveSessionConfig(null);
                setActiveTab('profile');
              }}
              aria-label="Open profile"
              className={`inline-flex items-center gap-2 pl-1 pr-2.5 py-1 rounded-full border text-xs font-medium transition-colors whitespace-nowrap ${
                !activeSessionConfig && activeTab === 'profile'
                  ? 'bg-blue-50 border-blue-300 text-blue-700'
                  : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100'
              }`}
            >
              {profile.avatarDataUrl ? (
                <img
                  src={profile.avatarDataUrl}
                  alt={profile.displayName}
                  className="w-6 h-6 rounded-full object-cover shrink-0"
                />
              ) : (
                <span className="w-6 h-6 rounded-full bg-blue-700 text-white flex items-center justify-center text-[10px] font-bold shrink-0">
                  {initials || 'S'}
                </span>
              )}
              <span className="hidden sm:inline max-w-[110px] truncate">
                {profile.displayName.split(/\s+/)[0]}
              </span>
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-8 py-6 sm:py-8 max-w-6xl w-full mx-auto">
          {dataError && (
            <div
              role="alert"
              className="mb-6 px-4 py-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700"
            >
              {dataError}
            </div>
          )}

          {activeSessionConfig ? (
            <PracticeArenaView
              profile={profile}
              config={activeSessionConfig}
              onExit={(refresh) => void handleExitSession(refresh)}
              onProfileUpdated={(next) => setProfile(next)}
              onAskInCommunity={handleAskInCommunity}
            />
          ) : activeTab === 'overview' ? (
            <DashboardView
              profile={profile}
              topicStats={topicStats}
              sessions={sessions}
              onQuickLaunch={handleStartSession}
              onNavigate={(tab) => setActiveTab(tab)}
            />
          ) : activeTab === 'practice' ? (
            <PracticeHubView
              activeExam={profile.activeExam}
              topicStats={topicStats}
              onStartSession={handleStartSession}
            />
          ) : activeTab === 'tests' ? (
            <TestsHubView
              uid={user.uid}
              activeExam={profile.activeExam}
              onChangeExam={(exam) => void handleChangeExam(exam)}
              onLaunchCbt={handleLaunchCbt}
            />
          ) : activeTab === 'leaderboard' ? (
            <LeaderboardView
              profile={profile}
              onStartPractice={() => setActiveTab('practice')}
            />
          ) : activeTab === 'analytics' ? (
            <AnalyticsView
              uid={user.uid}
              activeExam={profile.activeExam}
              topicStats={topicStats}
              sessions={sessions}
              onDrillTopic={handleStartSession}
            />
          ) : activeTab === 'help' ? (
            <HelpView profile={profile} />
          ) : activeTab === 'profile' ? (
            <ProfileView
              profile={profile}
              onProfileUpdated={(next) => setProfile(next)}
              onSignOut={() => void handleSignOut()}
            />
          ) : (
            <NotebookView
              uid={user.uid}
              studentName={profile.displayName}
              bookmarks={bookmarks}
              onBookmarksChanged={async () => {
                await loadWorkspaceData(user.uid);
              }}
              onPracticeSimilar={handleStartSession}
              onAskInCommunity={handleAskInCommunity}
            />
          )}
        </main>
        <AppFooter />
      </div>
      <OfflineIndicator />
    </div>
  );
}
