import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Loader2,
  MessageCircle,
  Palette,
  Sparkles,
  Swords,
  Users,
} from 'lucide-react';
import type { ThemeSpec } from '../hooks/useTheme';
import {
  ensureConversationForPair,
  ensureSocialIdentity,
  respondToChallenge,
  subscribeChallenges,
  subscribeConversations,
  subscribeFriendRequests,
} from '../lib/socialDb';
import { ChallengesTabView } from './ChallengesTabView';
import { CommunityView } from './CommunityView';
import { FriendsTabView } from './FriendsTabView';
import { InboxTabView } from './InboxTabView';
import type {
  CommunityDraft,
  Conversation,
  ExamId,
  FriendRequest,
  PracticeConfig,
  StudyChallenge,
  ThemeId,
  UserProfile,
} from '../types/exam';

type SocialTab = 'feed' | 'friends' | 'inbox' | 'challenges';

interface CommunitySpaceViewProps {
  profile: UserProfile;
  initialDraft?: CommunityDraft | null;
  onDraftConsumed?: () => void;
  onExitSpace: () => void;
  onProfileUpdated: (next: UserProfile) => void;
  onLaunchChallengePractice: (config: PracticeConfig) => void;
  theme: ThemeId;
  currentSpec: ThemeSpec;
  setTheme: (id: ThemeId) => void;
  themes: ThemeSpec[];
}

export function CommunitySpaceView({
  profile,
  initialDraft,
  onDraftConsumed,
  onExitSpace,
  onProfileUpdated,
  onLaunchChallengePractice,
  theme,
  currentSpec,
  setTheme,
  themes,
}: CommunitySpaceViewProps) {
  const [socialTab, setSocialTab] = useState<SocialTab>(initialDraft ? 'feed' : 'friends');
  const [myUsername, setMyUsername] = useState(profile.username ?? '');
  const [myBio, setMyBio] = useState(profile.bio ?? '');
  const [identityLoading, setIdentityLoading] = useState(!profile.username);
  const [spaceError, setSpaceError] = useState('');

  const [requests, setRequests] = useState<FriendRequest[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [challenges, setChallenges] = useState<StudyChallenge[]>([]);
  const [activeConvId, setActiveConvId] = useState('');
  const [preselectedFriendUid, setPreselectedFriendUid] = useState('');

  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const themeMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (initialDraft) setSocialTab('feed');
  }, [initialDraft]);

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

  // Ensure unique @username + public discovery doc when entering Community Space
  useEffect(() => {
    let active = true;
    setIdentityLoading(true);
    setSpaceError('');
    void ensureSocialIdentity(profile)
      .then((res) => {
        if (!active) return;
        setMyUsername(res.username);
        setMyBio(res.bio);
        if (profile.username !== res.username || (profile.bio ?? '') !== res.bio) {
          onProfileUpdated({ ...profile, username: res.username, bio: res.bio });
        }
      })
      .catch((err) => {
        if (active) {
          setSpaceError(err instanceof Error ? err.message : 'Unable to initialize Community profile.');
        }
      })
      .finally(() => {
        if (active) setIdentityLoading(false);
      });
    return () => {
      active = false;
    };
  }, [profile.uid]);

  // Real-time Firestore listeners
  useEffect(() => {
    const unsubReqs = subscribeFriendRequests(
      profile.uid,
      setRequests,
      (msg) => setSpaceError(msg)
    );
    const unsubConvs = subscribeConversations(
      profile.uid,
      setConversations,
      (msg) => setSpaceError(msg)
    );
    const unsubCh = subscribeChallenges(
      profile.uid,
      setChallenges,
      (msg) => setSpaceError(msg)
    );
    return () => {
      unsubReqs();
      unsubConvs();
      unsubCh();
    };
  }, [profile.uid]);

  const incomingCount = useMemo(
    () => requests.filter((r) => r.status === 'pending' && r.toUid === profile.uid).length,
    [requests, profile.uid]
  );

  const unreadCount = useMemo(
    () => conversations.filter((c) => c.unreadForUid === profile.uid).length,
    [conversations, profile.uid]
  );

  const pendingChallengeCount = useMemo(
    () =>
      challenges.filter(
        (c) =>
          (c.status === 'pending' || c.status === 'active') &&
          (c.creatorUid === profile.uid ? !c.creatorDone : !c.opponentDone)
      ).length,
    [challenges, profile.uid]
  );

  const acceptedFriends = useMemo(
    () => requests.filter((r) => r.status === 'accepted'),
    [requests]
  );

  const handleOpenChatWithFriend = async (friend: {
    uid: string;
    name: string;
    username: string;
    avatar?: string;
    exam: ExamId;
  }) => {
    try {
      const convId = await ensureConversationForPair(
        {
          uid: profile.uid,
          name: profile.displayName,
          username: myUsername || profile.username || 'student',
          avatar: profile.avatarDataUrl,
          exam: profile.activeExam,
        },
        friend
      );
      setActiveConvId(convId);
      setSocialTab('inbox');
    } catch (err) {
      setSpaceError(err instanceof Error ? err.message : 'Unable to open chat.');
    }
  };

  const handleChallengeFriend = (friend: { uid: string }) => {
    setPreselectedFriendUid(friend.uid);
    setSocialTab('challenges');
  };

  const handleStartChallenge = async (ch: StudyChallenge) => {
    setSpaceError('');
    try {
      if (ch.status === 'pending' && ch.opponentUid === profile.uid) {
        await respondToChallenge(ch.challengeId, true);
      }
      onLaunchChallengePractice({
        exam: ch.exam,
        mode: 'timed',
        questionType: 'mixed',
        sourceMix: 'all',
        difficulty: ch.difficulty,
        subject: ch.subject,
        chapter: 'All Chapters',
        topic: 'All Topics',
        targetCount: ch.questionCount,
        durationMinutes: Math.max(8, Math.round(ch.questionCount * 1.5)),
        challengeId: ch.challengeId,
      });
    } catch (err) {
      setSpaceError(err instanceof Error ? err.message : 'Could not launch challenge.');
    }
  };

  const tabs: { id: SocialTab; label: string; icon: typeof Users; count?: number }[] = [
    { id: 'friends', label: 'Friends', icon: Users, count: incomingCount },
    { id: 'inbox', label: 'Inbox', icon: MessageCircle, count: unreadCount },
    { id: 'challenges', label: 'Challenges', icon: Swords, count: pendingChallengeCount },
    { id: 'feed', label: 'Feed', icon: Sparkles },
  ];

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex flex-col">
      {/* Dedicated Community Space Header */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onExitSpace}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Back to Prashna</span>
              <span className="sm:hidden">Back</span>
            </button>
            <div className="h-5 w-px bg-slate-200 hidden sm:block" />
            <div className="min-w-0">
              <p className="font-display text-base font-bold text-slate-900 leading-tight truncate">
                Prashna Social
              </p>
              {myUsername && (
                <p className="text-[11px] font-mono text-blue-700 leading-tight truncate">
                  @{myUsername}
                </p>
              )}
            </div>
          </div>

          {/* Desktop Center Navigation Tabs */}
          <nav className="hidden md:flex items-center gap-1">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = socialTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSocialTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-blue-50 text-blue-700'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                  {tab.count ? (
                    <span className="ml-0.5 px-1.5 py-0.5 text-[10px] font-mono tabular-nums rounded-full bg-blue-700 text-white leading-none">
                      {tab.count}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>

          {/* Right Utilities */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="relative" ref={themeMenuRef}>
              <button
                type="button"
                onClick={() => setThemeMenuOpen((o) => !o)}
                aria-label="Change theme"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 transition-colors whitespace-nowrap"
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
                <div className="absolute right-0 mt-2 w-56 bg-white border border-slate-200 rounded-xl shadow-lg p-2 z-50">
                  <p className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-500">
                    Choose theme
                  </p>
                  <div className="space-y-0.5 max-h-72 overflow-y-auto">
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
                            className="w-4 h-4 rounded-md border flex items-center justify-center shrink-0"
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
                          <span className="text-xs font-semibold truncate flex-1">{t.label}</span>
                          {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Mobile Tab Strip */}
        <div className="md:hidden border-t border-slate-100 px-3 py-1.5 flex items-center gap-1 overflow-x-auto">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = socialTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSocialTab(tab.id)}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  active ? 'bg-blue-50 text-blue-700' : 'text-slate-600'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
                {tab.count ? (
                  <span className="px-1.5 py-0.5 text-[10px] font-mono tabular-nums rounded-full bg-blue-700 text-white leading-none">
                    {tab.count}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Dedicated Social Workspace */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-6">
        {spaceError && (
          <div
            role="alert"
            className="mb-4 px-4 py-2.5 bg-red-50 border border-red-200 rounded-xl text-xs font-medium text-red-700"
          >
            {spaceError}
          </div>
        )}

        {identityLoading ? (
          <div className="py-20 flex flex-col items-center justify-center gap-2.5 text-sm text-slate-600">
            <Loader2 className="w-5 h-5 animate-spin text-blue-700" />
            <span>Setting up your unique handle &amp; social space...</span>
          </div>
        ) : socialTab === 'friends' ? (
          <FriendsTabView
            profile={profile}
            myUsername={myUsername}
            myBio={myBio}
            requests={requests}
            onIdentityUpdated={(u, b) => {
              setMyUsername(u);
              setMyBio(b);
              onProfileUpdated({ ...profile, username: u, bio: b });
            }}
            onOpenChatWithFriend={handleOpenChatWithFriend}
            onChallengeFriend={handleChallengeFriend}
          />
        ) : socialTab === 'inbox' ? (
          <InboxTabView
            profile={profile}
            myUsername={myUsername}
            conversations={conversations}
            challenges={challenges}
            activeConvId={activeConvId}
            onSelectConv={setActiveConvId}
            onStartChallenge={handleStartChallenge}
            onGoToFriends={() => setSocialTab('friends')}
          />
        ) : socialTab === 'challenges' ? (
          <ChallengesTabView
            profile={profile}
            myUsername={myUsername}
            friends={acceptedFriends}
            challenges={challenges}
            preselectedFriendUid={preselectedFriendUid}
            onStartChallenge={handleStartChallenge}
            onGoToFriends={() => setSocialTab('friends')}
          />
        ) : (
          <CommunityView
            profile={profile}
            initialDraft={initialDraft}
            onDraftConsumed={onDraftConsumed}
          />
        )}
      </main>
    </div>
  );
}
