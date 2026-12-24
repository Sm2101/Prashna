import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Loader2,
  MessageCircle,
  Play,
  Search,
  Send,
  Swords,
  Target,
  Trophy,
  X,
} from 'lucide-react';
import { EXAM_LIST, getExamSpec } from '../data/examCatalog';
import {
  createStudyChallenge,
  getPeerFromConversation,
  markConversationRead,
  sendChatMessage,
  subscribeMessages,
  updateSharedTarget,
} from '../lib/socialDb';
import type {
  ChatMessage,
  Conversation,
  DifficultyLevel,
  ExamId,
  StudyChallenge,
  UserProfile,
} from '../types/exam';

interface InboxTabViewProps {
  profile: UserProfile;
  myUsername: string;
  conversations: Conversation[];
  challenges: StudyChallenge[];
  activeConvId: string;
  onSelectConv: (convId: string) => void;
  onStartChallenge: (challenge: StudyChallenge) => Promise<void>;
  onGoToFriends: () => void;
}

function formatChatTime(ts?: { toDate?: () => Date; seconds?: number }): string {
  let ms = 0;
  if (ts?.toDate) ms = ts.toDate().getTime();
  else if (typeof ts?.seconds === 'number') ms = ts.seconds * 1000;
  if (!ms) return '';
  const diffMin = Math.floor((Date.now() - ms) / 60000);
  if (diffMin < 1) return 'now';
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h`;
  return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function formatBubbleTime(ts?: { toDate?: () => Date; seconds?: number }): string {
  let ms = 0;
  if (ts?.toDate) ms = ts.toDate().getTime();
  else if (typeof ts?.seconds === 'number') ms = ts.seconds * 1000;
  if (!ms) return '';
  return new Date(ms).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

function daysUntil(dateIso?: string): number | null {
  if (!dateIso || !/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) return null;
  const target = new Date(`${dateIso}T00:00:00`).getTime();
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.ceil((target - today.getTime()) / 86400000);
}

function AvatarCircle({ name, src, size = 'md' }: { name: string; src?: string; size?: 'sm' | 'md' }) {
  const dim = size === 'sm' ? 'w-9 h-9 text-xs' : 'w-10 h-10 text-xs';
  const initials = (name || 'S')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
  if (src) {
    return (
      <img
        src={src}
        alt={name}
        className={`${dim} rounded-full object-cover border border-slate-200 shrink-0`}
      />
    );
  }
  return (
    <div
      className={`${dim} rounded-full bg-blue-50 border border-blue-200 text-blue-700 font-semibold flex items-center justify-center shrink-0`}
    >
      {initials || 'S'}
    </div>
  );
}

export function InboxTabView({
  profile,
  myUsername,
  conversations,
  challenges,
  activeConvId,
  onSelectConv,
  onStartChallenge,
  onGoToFriends,
}: InboxTabViewProps) {
  const [listFilter, setListFilter] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState('');
  const [mobileShowThread, setMobileShowThread] = useState(Boolean(activeConvId));

  // Shared target modal
  const [targetOpen, setTargetOpen] = useState(false);
  const [targetExam, setTargetExam] = useState<ExamId>(profile.activeExam);
  const [targetLabel, setTargetLabel] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [targetDailyGoal, setTargetDailyGoal] = useState(profile.dailyGoal || 25);
  const [savingTarget, setSavingTarget] = useState(false);

  // Quick challenge modal
  const [challengeOpen, setChallengeOpen] = useState(false);
  const [chExam, setChExam] = useState<ExamId>(profile.activeExam);
  const [chSubject, setChSubject] = useState('Physics');
  const [chCount, setChCount] = useState(10);
  const [chDifficulty, setChDifficulty] = useState<DifficultyLevel>('exam');
  const [creatingCh, setCreatingCh] = useState(false);

  const endRef = useRef<HTMLDivElement | null>(null);

  const activeConv = useMemo(
    () => conversations.find((c) => c.convId === activeConvId) ?? null,
    [conversations, activeConvId]
  );

  const challengeMap = useMemo(() => {
    const map = new Map<string, StudyChallenge>();
    for (const c of challenges) map.set(c.challengeId, c);
    return map;
  }, [challenges]);

  const filteredConvs = useMemo(() => {
    const q = listFilter.trim().toLowerCase().replace(/^@+/, '');
    if (!q) return conversations;
    return conversations.filter((c) => {
      const peer = getPeerFromConversation(c, profile.uid);
      return (
        peer.name.toLowerCase().includes(q) ||
        peer.username.toLowerCase().includes(q) ||
        c.lastMessageText.toLowerCase().includes(q)
      );
    });
  }, [conversations, listFilter, profile.uid]);

  useEffect(() => {
    if (activeConvId) setMobileShowThread(true);
  }, [activeConvId]);

  useEffect(() => {
    if (!activeConv) {
      setMessages([]);
      return;
    }
    setLoadingMsgs(true);
    setChatError('');
    const unsub = subscribeMessages(
      activeConv.convId,
      (list) => {
        setMessages(list);
        setLoadingMsgs(false);
      },
      (msg) => {
        setChatError(msg);
        setLoadingMsgs(false);
      }
    );
    if (activeConv.unreadForUid === profile.uid) {
      void markConversationRead(activeConv.convId);
    }
    return unsub;
  }, [activeConv?.convId, activeConv?.unreadForUid, profile.uid]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, activeConvId]);

  useEffect(() => {
    if (!activeConv) return;
    setTargetExam((activeConv.sharedTargetExam as ExamId) || profile.activeExam);
    setTargetLabel(activeConv.sharedTargetLabel || '');
    setTargetDate(activeConv.sharedTargetDate || '');
    setTargetDailyGoal(activeConv.sharedTargetDailyGoal || profile.dailyGoal || 25);
  }, [activeConv?.convId, activeConv?.sharedTargetLabel, activeConv?.sharedTargetDate, activeConv?.sharedTargetExam, activeConv?.sharedTargetDailyGoal, profile.activeExam, profile.dailyGoal]);

  const activeExamSpec = getExamSpec(chExam);
  useEffect(() => {
    const names = activeExamSpec.subjects.map((s) => s.name);
    if (!names.includes(chSubject)) {
      setChSubject(names[0] || 'Mixed');
    }
  }, [activeExamSpec, chSubject]);

  const peer = activeConv ? getPeerFromConversation(activeConv, profile.uid) : null;
  const targetCountdown = daysUntil(activeConv?.sharedTargetDate);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConv || !peer || !draft.trim() || sending) return;
    const text = draft.trim();
    setDraft('');
    setSending(true);
    setChatError('');
    try {
      await sendChatMessage(activeConv.convId, profile.uid, peer.uid, text);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Message failed to send.');
      setDraft(text);
    } finally {
      setSending(false);
    }
  };

  const handleSaveTarget = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConv || !peer) return;
    setSavingTarget(true);
    setChatError('');
    try {
      await updateSharedTarget(activeConv.convId, profile.uid, peer.uid, profile.displayName, {
        exam: targetExam,
        label: targetLabel.trim() || `${getExamSpec(targetExam).shortName} Together`,
        date: targetDate,
        dailyGoal: targetDailyGoal,
      });
      setTargetOpen(false);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Could not update shared target.');
    } finally {
      setSavingTarget(false);
    }
  };

  const handleCreateChallenge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConv || !peer) return;
    setCreatingCh(true);
    setChatError('');
    try {
      await createStudyChallenge({
        me: profile,
        myUsername,
        friend: peer,
        convId: activeConv.convId,
        exam: chExam,
        subject: chSubject,
        difficulty: chDifficulty,
        questionCount: chCount,
      });
      setChallengeOpen(false);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Could not send challenge.');
    } finally {
      setCreatingCh(false);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex h-[calc(100vh-148px)] min-h-[520px] max-w-6xl mx-auto">
      {/* Left Conversation List */}
      <aside
        className={`${
          mobileShowThread && activeConv ? 'hidden md:flex' : 'flex'
        } w-full md:w-80 lg:w-88 shrink-0 flex-col border-r border-slate-200 bg-white`}
      >
        <div className="p-3.5 border-b border-slate-200 space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Messages</h2>
            <span className="text-[11px] font-mono text-slate-500 tabular-nums">
              {conversations.length}
            </span>
          </div>
          <div className="flex items-center gap-2 px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg focus-within:ring-2 focus-within:ring-blue-600/25">
            <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <input
              type="text"
              value={listFilter}
              onChange={(e) => setListFilter(e.target.value)}
              placeholder="Search chats..."
              className="flex-1 text-xs bg-transparent focus:outline-none text-slate-900 placeholder:text-slate-400"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {filteredConvs.length === 0 ? (
            <div className="p-6 text-center space-y-2.5">
              <MessageCircle className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-semibold text-slate-800">
                {conversations.length === 0 ? 'No conversations yet' : 'No matching chats'}
              </p>
              <p className="text-xs text-slate-500 leading-relaxed">
                {conversations.length === 0
                  ? 'Add friends by @username to start chatting, setting shared targets, and launching challenges.'
                  : 'Try searching by name or username.'}
              </p>
              {conversations.length === 0 && (
                <button
                  type="button"
                  onClick={onGoToFriends}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg"
                >
                  Find friends
                </button>
              )}
            </div>
          ) : (
            filteredConvs.map((conv) => {
              const p = getPeerFromConversation(conv, profile.uid);
              const active = conv.convId === activeConvId;
              const unread = conv.unreadForUid === profile.uid;
              return (
                <button
                  key={conv.convId}
                  type="button"
                  onClick={() => {
                    onSelectConv(conv.convId);
                    setMobileShowThread(true);
                  }}
                  className={`w-full px-3.5 py-3 flex items-center gap-3 text-left transition-colors ${
                    active ? 'bg-blue-50' : 'hover:bg-slate-50'
                  }`}
                >
                  <AvatarCircle name={p.name} src={p.avatar} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-sm truncate ${
                          unread ? 'font-bold text-slate-900' : 'font-semibold text-slate-800'
                        }`}
                      >
                        {p.name}
                      </span>
                      <span className="text-[11px] font-mono text-slate-400 shrink-0 tabular-nums">
                        {formatChatTime(conv.lastMessageAt)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <span
                        className={`text-xs truncate ${
                          unread ? 'font-medium text-slate-800' : 'text-slate-500'
                        }`}
                      >
                        {conv.lastMessageText || `@${p.username}`}
                      </span>
                      {unread && (
                        <span className="w-2 h-2 rounded-full bg-blue-600 shrink-0" />
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Right Active Thread */}
      <section
        className={`${
          !mobileShowThread && !activeConv ? 'hidden md:flex' : activeConv ? 'flex' : 'hidden md:flex'
        } flex-1 flex-col min-w-0 bg-slate-50/60`}
      >
        {!activeConv || !peer ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
            <div className="w-12 h-12 rounded-2xl bg-blue-50 border border-blue-200 flex items-center justify-center mb-3">
              <MessageCircle className="w-6 h-6 text-blue-700" />
            </div>
            <h3 className="font-display text-lg font-bold text-slate-900">Your Study Inbox</h3>
            <p className="text-xs text-slate-500 max-w-sm mt-1 leading-relaxed">
              Select a friend from the left to chat in real time, lock in a common target, or start a 1v1 quiz challenge.
            </p>
          </div>
        ) : (
          <>
            {/* Thread Header */}
            <header className="px-4 py-3 bg-white border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileShowThread(false)}
                  aria-label="Back to messages list"
                  className="md:hidden p-1.5 -ml-1 text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <AvatarCircle name={peer.name} src={peer.avatar} size="sm" />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900 truncate">{peer.name}</p>
                  <p className="text-[11px] text-slate-500 truncate">
                    <span className="font-mono">@{peer.username}</span> ·{' '}
                    {getExamSpec(peer.exam).shortName}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setTargetOpen(true)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg whitespace-nowrap"
                >
                  <Target className="w-3.5 h-3.5 text-blue-700" />
                  <span className="hidden sm:inline">Shared target</span>
                </button>
                <button
                  type="button"
                  onClick={() => setChallengeOpen(true)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg whitespace-nowrap"
                >
                  <Swords className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Challenge</span>
                </button>
              </div>
            </header>

            {/* Pinned Common Target Strip */}
            <div className="px-4 py-2 bg-white border-b border-slate-200 flex items-center justify-between gap-3">
              {activeConv.sharedTargetLabel ? (
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs min-w-0">
                  <Target className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                  <span className="font-semibold text-slate-900 truncate">
                    {activeConv.sharedTargetLabel}
                  </span>
                  {activeConv.sharedTargetExam && (
                    <span className="text-slate-500">
                      · {getExamSpec(activeConv.sharedTargetExam as ExamId).shortName}
                    </span>
                  )}
                  {targetCountdown !== null && (
                    <span className="text-slate-500 font-mono tabular-nums">
                      · {targetCountdown >= 0 ? `${targetCountdown}d left` : 'Target passed'}
                    </span>
                  )}
                  {activeConv.sharedTargetDailyGoal ? (
                    <span className="text-slate-500 font-mono tabular-nums">
                      · {activeConv.sharedTargetDailyGoal} Qs/day
                    </span>
                  ) : null}
                </div>
              ) : (
                <p className="text-xs text-slate-500 truncate">
                  No common target pinned yet — pick an exam date &amp; daily goal together.
                </p>
              )}
              <button
                type="button"
                onClick={() => setTargetOpen(true)}
                className="text-xs font-semibold text-blue-700 hover:underline shrink-0 whitespace-nowrap"
              >
                {activeConv.sharedTargetLabel ? 'Edit' : 'Set target'}
              </button>
            </div>

            {/* Messages Timeline */}
            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
              {loadingMsgs ? (
                <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Loading messages...
                </div>
              ) : messages.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-500">
                  Say hi to <span className="font-semibold text-slate-700">{peer.name}</span> or send a quick 1v1 challenge.
                </div>
              ) : (
                messages.map((msg) => {
                  const mine = msg.senderUid === profile.uid;

                  if (msg.kind === 'target_update') {
                    return (
                      <div key={msg.messageId} className="flex justify-center my-2">
                        <div className="px-3.5 py-1.5 bg-white border border-slate-200 rounded-xl text-[11px] text-slate-600 flex items-center gap-2 max-w-md text-center">
                          <Calendar className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                          <span>
                            {msg.text}
                            {msg.metaDate ? ` (${msg.metaDate})` : ''}
                          </span>
                        </div>
                      </div>
                    );
                  }

                  if (msg.kind === 'challenge') {
                    const ch = msg.challengeId ? challengeMap.get(msg.challengeId) : undefined;
                    const myDone = ch
                      ? ch.creatorUid === profile.uid
                        ? ch.creatorDone
                        : ch.opponentDone
                      : false;
                    return (
                      <div
                        key={msg.messageId}
                        className={`flex ${mine ? 'justify-end' : 'justify-start'}`}
                      >
                        <div className="w-full max-w-xs bg-white border border-slate-200 rounded-2xl p-3.5 space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
                              <Swords className="w-3.5 h-3.5 text-blue-700" />
                              1v1 Study Challenge
                            </span>
                            {ch && (
                              <span className="text-[11px] font-medium text-slate-500 capitalize">
                                {ch.status}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-600">
                            {msg.metaExam ? getExamSpec(msg.metaExam).shortName : ''} ·{' '}
                            {msg.metaSubject || 'Mixed'} ·{' '}
                            <span className="font-mono tabular-nums">{msg.metaCount || 10} Qs</span>
                          </p>
                          {ch && (ch.creatorDone || ch.opponentDone) && (
                            <div className="flex items-center justify-between px-2.5 py-1.5 bg-slate-50 rounded-lg text-[11px] font-mono tabular-nums">
                              <span className="text-slate-700">
                                @{ch.creatorUsername}: {ch.creatorDone ? `${ch.creatorScore} pts` : '—'}
                              </span>
                              <span className="text-slate-700">
                                @{ch.opponentUsername}: {ch.opponentDone ? `${ch.opponentScore} pts` : '—'}
                              </span>
                            </div>
                          )}
                          {ch && ch.status !== 'declined' && !myDone && (
                            <button
                              type="button"
                              onClick={() => void onStartChallenge(ch)}
                              className="w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg"
                            >
                              <Play className="w-3.5 h-3.5" />
                              {ch.status === 'pending' && ch.opponentUid === profile.uid
                                ? 'Accept & Play'
                                : 'Play Challenge'}
                            </button>
                          )}
                          {ch && ch.status === 'completed' && (
                            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700">
                              <Trophy className="w-3.5 h-3.5" />
                              <span>
                                {ch.creatorScore === ch.opponentScore
                                  ? 'Match tied!'
                                  : ch.creatorScore > ch.opponentScore
                                  ? `Winner: @${ch.creatorUsername}`
                                  : `Winner: @${ch.opponentUsername}`}
                              </span>
                            </div>
                          )}
                          <p className="text-[10px] font-mono text-slate-400 text-right tabular-nums">
                            {formatBubbleTime(msg.createdAt)}
                          </p>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={msg.messageId}
                      className={`flex ${mine ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[78%] sm:max-w-md px-3.5 py-2 rounded-2xl text-sm leading-relaxed ${
                          mine
                            ? 'bg-blue-700 text-white rounded-br-sm'
                            : 'bg-white border border-slate-200 text-slate-900 rounded-bl-sm'
                        }`}
                      >
                        <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                        <p
                          className={`text-[10px] font-mono mt-1 text-right tabular-nums ${
                            mine ? 'text-blue-100' : 'text-slate-400'
                          }`}
                        >
                          {formatBubbleTime(msg.createdAt)}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={endRef} />
            </div>

            {chatError && (
              <p className="px-4 py-1.5 text-xs text-red-700 bg-red-50 border-t border-red-200">
                {chatError}
              </p>
            )}

            {/* Message Composer */}
            <form
              onSubmit={(e) => void handleSend(e)}
              className="p-3 bg-white border-t border-slate-200 flex items-center gap-2"
            >
              <input
                type="text"
                maxLength={1200}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={`Message @${peer.username}...`}
                className="flex-1 px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600/25 text-slate-900 placeholder:text-slate-400"
              />
              <button
                type="submit"
                disabled={!draft.trim() || sending}
                aria-label="Send message"
                className="inline-flex items-center justify-center w-10 h-10 bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white rounded-xl transition-colors shrink-0"
              >
                {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              </button>
            </form>
          </>
        )}
      </section>

      {/* Shared Target Modal */}
      {targetOpen && activeConv && peer && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleSaveTarget(e)}
            className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-slate-900">
                Shared target with @{peer.username}
              </h3>
              <button
                type="button"
                onClick={() => setTargetOpen(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <label className="block">
              <span className="text-xs font-medium text-slate-600">Target goal label</span>
              <input
                type="text"
                maxLength={120}
                value={targetLabel}
                onChange={(e) => setTargetLabel(e.target.value)}
                placeholder="Finish Electrostatics & Optics together"
                className="mt-1 w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/25"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-xs font-medium text-slate-600">Common exam</span>
                <select
                  value={targetExam}
                  onChange={(e) => setTargetExam(e.target.value as ExamId)}
                  className="mt-1 w-full px-2.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg"
                >
                  {EXAM_LIST.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.shortName}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-600">Daily Qs goal</span>
                <input
                  type="number"
                  min={5}
                  max={200}
                  value={targetDailyGoal}
                  onChange={(e) => setTargetDailyGoal(Number(e.target.value))}
                  className="mt-1 w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-lg"
                />
              </label>
            </div>

            <label className="block">
              <span className="text-xs font-medium text-slate-600">Target date</span>
              <input
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                className="mt-1 w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-lg"
              />
            </label>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setTargetOpen(false)}
                className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingTarget}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg"
              >
                {savingTarget && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Save &amp; share
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Quick Challenge Modal */}
      {challengeOpen && activeConv && peer && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleCreateChallenge(e)}
            className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-slate-900">
                Challenge @{peer.username}
              </h3>
              <button
                type="button"
                onClick={() => setChallengeOpen(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-xs font-medium text-slate-600">Exam</span>
                <select
                  value={chExam}
                  onChange={(e) => setChExam(e.target.value as ExamId)}
                  className="mt-1 w-full px-2.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg"
                >
                  {EXAM_LIST.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.shortName}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-600">Subject</span>
                <select
                  value={chSubject}
                  onChange={(e) => setChSubject(e.target.value)}
                  className="mt-1 w-full px-2.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg"
                >
                  {activeExamSpec.subjects.map((s) => (
                    <option key={s.id} value={s.name}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-600">Questions</span>
                <select
                  value={chCount}
                  onChange={(e) => setChCount(Number(e.target.value))}
                  className="mt-1 w-full px-2.5 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-lg"
                >
                  {[5, 10, 15, 20].map((n) => (
                    <option key={n} value={n}>
                      {n} questions
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-600">Difficulty</span>
                <select
                  value={chDifficulty}
                  onChange={(e) => setChDifficulty(e.target.value as DifficultyLevel)}
                  className="mt-1 w-full px-2.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg"
                >
                  <option value="foundation">Foundation</option>
                  <option value="exam">Exam level</option>
                  <option value="challenge">Challenge</option>
                </select>
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setChallengeOpen(false)}
                className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creatingCh}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg"
              >
                {creatingCh && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Send challenge
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
