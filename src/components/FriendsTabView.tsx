import { useEffect, useMemo, useState } from 'react';
import {
  AtSign,
  Check,
  Copy,
  Edit3,
  Loader2,
  MessageCircle,
  Search,
  Swords,
  UserCheck,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react';
import { getExamSpec, STUDENT_CLASSES } from '../data/examCatalog';
import {
  getPeerFromFriendRequest,
  isUsernameAvailable,
  isValidUsername,
  normalizeUsername,
  removeFriendRequest,
  respondToFriendRequest,
  searchUsersByQuery,
  sendFriendRequest,
  updateUsernameAndBio,
} from '../lib/socialDb';
import type { ExamId, FriendRequest, PublicProfile, UserProfile } from '../types/exam';

interface FriendsTabViewProps {
  profile: UserProfile;
  myUsername: string;
  myBio: string;
  requests: FriendRequest[];
  onIdentityUpdated: (username: string, bio: string) => void;
  onOpenChatWithFriend: (friend: {
    uid: string;
    name: string;
    username: string;
    avatar?: string;
    exam: ExamId;
  }) => Promise<void>;
  onChallengeFriend: (friend: {
    uid: string;
    name: string;
    username: string;
    avatar?: string;
    exam: ExamId;
  }) => void;
}

function getClassLabel(cls: string): string {
  return STUDENT_CLASSES.find((c) => c.id === cls)?.label ?? cls;
}

function AvatarBadge({
  name,
  src,
  size = 'md',
}: {
  name: string;
  src?: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const dim =
    size === 'sm' ? 'w-9 h-9 text-xs' : size === 'lg' ? 'w-12 h-12 text-sm' : 'w-10 h-10 text-xs';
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

export function FriendsTabView({
  profile,
  myUsername,
  myBio,
  requests,
  onIdentityUpdated,
  onOpenChatWithFriend,
  onChallengeFriend,
}: FriendsTabViewProps) {
  // Handle editor
  const [editingHandle, setEditingHandle] = useState(false);
  const [handleInput, setHandleInput] = useState(myUsername);
  const [bioInput, setBioInput] = useState(myBio);
  const [checkingAvail, setCheckingAvail] = useState(false);
  const [handleAvail, setHandleAvail] = useState<boolean | null>(null);
  const [savingHandle, setSavingHandle] = useState(false);
  const [handleError, setHandleError] = useState('');
  const [copied, setCopied] = useState(false);

  // Add friend search
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<PublicProfile[]>([]);
  const [searchError, setSearchError] = useState('');
  const [busyUid, setBusyUid] = useState('');
  const [actionMsg, setActionMsg] = useState('');

  useEffect(() => {
    setHandleInput(myUsername);
    setBioInput(myBio);
  }, [myUsername, myBio]);

  useEffect(() => {
    if (!editingHandle) return;
    const normalized = normalizeUsername(handleInput);
    if (normalized === myUsername) {
      setHandleAvail(true);
      setHandleError('');
      return;
    }
    if (!isValidUsername(normalized)) {
      setHandleAvail(false);
      setHandleError('Use 3–24 lowercase letters, numbers, or underscores.');
      return;
    }
    setHandleError('');
    setCheckingAvail(true);
    const timer = window.setTimeout(() => {
      void isUsernameAvailable(normalized, profile.uid)
        .then((ok) => {
          setHandleAvail(ok);
          if (!ok) setHandleError(`@${normalized} is already taken.`);
        })
        .catch(() => {
          setHandleAvail(null);
        })
        .finally(() => setCheckingAvail(false));
    }, 320);
    return () => window.clearTimeout(timer);
  }, [editingHandle, handleInput, myUsername, profile.uid]);

  useEffect(() => {
    let active = true;
    setSearching(true);
    setSearchError('');
    const timer = window.setTimeout(() => {
      void searchUsersByQuery(searchQuery, profile.uid)
        .then((list) => {
          if (active) setSearchResults(list);
        })
        .catch((err) => {
          if (active) {
            setSearchError(err instanceof Error ? err.message : 'Unable to search students.');
          }
        })
        .finally(() => {
          if (active) setSearching(false);
        });
    }, 260);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [searchQuery, profile.uid]);

  const { incoming, outgoing, friends, relationByUid } = useMemo(() => {
    const inc: FriendRequest[] = [];
    const out: FriendRequest[] = [];
    const acc: FriendRequest[] = [];
    const rel = new Map<string, FriendRequest>();

    for (const r of requests) {
      const peerUid = r.fromUid === profile.uid ? r.toUid : r.fromUid;
      rel.set(peerUid, r);
      if (r.status === 'accepted') acc.push(r);
      else if (r.status === 'pending' && r.toUid === profile.uid) inc.push(r);
      else if (r.status === 'pending' && r.fromUid === profile.uid) out.push(r);
    }
    return { incoming: inc, outgoing: out, friends: acc, relationByUid: rel };
  }, [requests, profile.uid]);

  const handleSaveIdentity = async (e: React.FormEvent) => {
    e.preventDefault();
    setHandleError('');
    const normalized = normalizeUsername(handleInput);
    if (!isValidUsername(normalized)) {
      setHandleError('Use 3–24 lowercase letters, numbers, or underscores.');
      return;
    }
    setSavingHandle(true);
    try {
      const updated = await updateUsernameAndBio(profile, normalized, bioInput);
      onIdentityUpdated(updated.username, updated.bio);
      setEditingHandle(false);
      setActionMsg(`Your handle is now @${updated.username}`);
    } catch (err) {
      setHandleError(err instanceof Error ? err.message : 'Could not update username.');
    } finally {
      setSavingHandle(false);
    }
  };

  const handleCopyUsername = async () => {
    try {
      await navigator.clipboard.writeText(`@${myUsername}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSendInvite = async (target: PublicProfile) => {
    setBusyUid(target.uid);
    setActionMsg('');
    setSearchError('');
    try {
      await sendFriendRequest(profile, myUsername, target);
      setActionMsg(`Friend request sent to @${target.username}.`);
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Could not send request.');
    } finally {
      setBusyUid('');
    }
  };

  const handleRespond = async (req: FriendRequest, accept: boolean) => {
    setBusyUid(req.requestId);
    setActionMsg('');
    try {
      await respondToFriendRequest(req, accept);
      setActionMsg(
        accept ? `You are now connected with @${req.fromUsername}!` : 'Request declined.'
      );
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusyUid('');
    }
  };

  const handleRemove = async (req: FriendRequest, label: string) => {
    setBusyUid(req.requestId);
    setActionMsg('');
    try {
      await removeFriendRequest(req.requestId);
      setActionMsg(label);
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Could not update connection.');
    } finally {
      setBusyUid('');
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Identity Card: Unique @username + Bio */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <AvatarBadge name={profile.displayName} src={profile.avatarDataUrl} size="lg" />
            <div className="min-w-0">
              <h2 className="font-display text-lg font-bold text-slate-900 truncate">
                {profile.displayName}
              </h2>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 mt-0.5">
                <span className="font-mono font-semibold text-blue-700">@{myUsername}</span>
                <span>·</span>
                <span>{getExamSpec(profile.activeExam).shortName}</span>
                <span>·</span>
                <span>{getClassLabel(profile.studentClass)}</span>
              </div>
              {myBio && !editingHandle && (
                <p className="text-xs text-slate-600 mt-1.5 max-w-xl">{myBio}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleCopyUsername()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors whitespace-nowrap"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy handle'}
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingHandle((v) => !v);
                setHandleError('');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors whitespace-nowrap"
            >
              <Edit3 className="w-3.5 h-3.5" />
              {editingHandle ? 'Close' : 'Edit handle'}
            </button>
          </div>
        </div>

        {editingHandle && (
          <form
            onSubmit={(e) => void handleSaveIdentity(e)}
            className="mt-5 pt-5 border-t border-slate-100 grid sm:grid-cols-2 gap-4"
          >
            <label className="block">
              <span className="text-xs font-medium text-slate-600">Unique username</span>
              <div className="mt-1.5 flex items-center bg-slate-50 border border-slate-200 rounded-lg px-3 focus-within:ring-2 focus-within:ring-blue-600/25">
                <AtSign className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <input
                  type="text"
                  maxLength={24}
                  value={handleInput}
                  onChange={(e) => setHandleInput(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
                  placeholder="arjun_jee"
                  className="w-full py-2 px-1.5 text-sm font-mono bg-transparent focus:outline-none text-slate-900"
                />
                {checkingAvail ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-400 shrink-0" />
                ) : handleAvail === true ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                ) : handleAvail === false ? (
                  <X className="w-3.5 h-3.5 text-red-600 shrink-0" />
                ) : null}
              </div>
              {handleError && <p className="text-[11px] text-red-700 mt-1">{handleError}</p>}
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-600">Short study bio (optional)</span>
              <input
                type="text"
                maxLength={160}
                value={bioInput}
                onChange={(e) => setBioInput(e.target.value)}
                placeholder="Preparing for JEE Main 2027 · Morning study buddy"
                className="mt-1.5 w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/25 text-slate-900"
              />
            </label>

            <div className="sm:col-span-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingHandle(false)}
                className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingHandle || handleAvail === false}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg"
              >
                {savingHandle && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Save handle
              </button>
            </div>
          </form>
        )}
      </section>

      {actionMsg && (
        <div className="px-4 py-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-medium text-emerald-800 flex items-center justify-between gap-2">
          <span>{actionMsg}</span>
          <button
            type="button"
            onClick={() => setActionMsg('')}
            aria-label="Dismiss message"
            className="text-emerald-700 hover:text-emerald-900"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Incoming Friend Requests */}
      {incoming.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              Friend requests <span className="text-blue-700 font-mono tabular-nums">({incoming.length})</span>
            </h3>
          </div>
          <div className="divide-y divide-slate-100">
            {incoming.map((req) => (
              <div
                key={req.requestId}
                className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <AvatarBadge name={req.fromName} src={req.fromAvatar} />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">{req.fromName}</p>
                    <p className="text-xs text-slate-500 truncate">
                      <span className="font-mono">@{req.fromUsername}</span> ·{' '}
                      {getExamSpec(req.fromExam).shortName}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={busyUid === req.requestId}
                    onClick={() => void handleRespond(req, true)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg whitespace-nowrap"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Accept
                  </button>
                  <button
                    type="button"
                    disabled={busyUid === req.requestId}
                    onClick={() => void handleRespond(req, false)}
                    className="px-3 py-1.5 text-xs font-medium text-slate-600 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg whitespace-nowrap"
                  >
                    Decline
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Add Friend Search */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Add a friend</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Search students by unique <span className="font-mono">@username</span> or full name.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus-within:ring-2 focus-within:ring-blue-600/25">
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search @username or name..."
              className="flex-1 text-sm bg-transparent focus:outline-none text-slate-900 placeholder:text-slate-400"
            />
            {searching && <Loader2 className="w-4 h-4 animate-spin text-slate-400 shrink-0" />}
            {searchQuery && !searching && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {searchError && <p className="text-xs text-red-700">{searchError}</p>}

          <div className="divide-y divide-slate-100">
            {!searching && searchResults.length === 0 ? (
              <div className="py-8 text-center">
                <p className="text-sm font-medium text-slate-700">
                  {searchQuery ? 'No matching students found' : 'No other students listed yet'}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Share your handle <span className="font-mono font-semibold">@{myUsername}</span> with classmates so they can connect here.
                </p>
              </div>
            ) : (
              searchResults.map((student) => {
                const rel = relationByUid.get(student.uid);
                const isFriend = rel?.status === 'accepted';
                const isPending = rel?.status === 'pending';
                const incomingPending = isPending && rel?.toUid === profile.uid;

                return (
                  <div
                    key={student.uid}
                    className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <AvatarBadge name={student.displayName} src={student.avatarDataUrl} />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {student.displayName}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          <span className="font-mono">@{student.username}</span> ·{' '}
                          {getExamSpec(student.activeExam).shortName} ·{' '}
                          <span className="tabular-nums">{student.currentStreak}d streak</span>
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0">
                      {isFriend ? (
                        <button
                          type="button"
                          onClick={() =>
                            void onOpenChatWithFriend({
                              uid: student.uid,
                              name: student.displayName,
                              username: student.username,
                              avatar: student.avatarDataUrl,
                              exam: student.activeExam,
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg whitespace-nowrap"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          Message
                        </button>
                      ) : incomingPending && rel ? (
                        <button
                          type="button"
                          disabled={busyUid === rel.requestId}
                          onClick={() => void handleRespond(rel, true)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg whitespace-nowrap"
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          Accept
                        </button>
                      ) : isPending && rel ? (
                        <button
                          type="button"
                          disabled={busyUid === rel.requestId}
                          onClick={() => void handleRemove(rel, 'Request cancelled.')}
                          className="px-3 py-1.5 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap"
                        >
                          Requested
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busyUid === student.uid}
                          onClick={() => void handleSendInvite(student)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg whitespace-nowrap"
                        >
                          {busyUid === student.uid ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <UserPlus className="w-3.5 h-3.5" />
                          )}
                          Add
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Your Friends & Outgoing Invites */}
        <div className="lg:col-span-5 space-y-6">
          <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                Your friends <span className="text-slate-500 font-mono tabular-nums">({friends.length})</span>
              </h3>
            </div>

            {friends.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 leading-relaxed">
                No study partners connected yet. Search by username or name to add friends, chat in Inbox, pick a common target, and run 1v1 quiz challenges.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {friends.map((req) => {
                  const peer = getPeerFromFriendRequest(req, profile.uid);
                  return (
                    <div key={req.requestId} className="py-3 first:pt-1 last:pb-1 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <AvatarBadge name={peer.name} src={peer.avatar} size="sm" />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900 truncate">
                              {peer.name}
                            </p>
                            <p className="text-[11px] text-slate-500 truncate">
                              <span className="font-mono">@{peer.username}</span> ·{' '}
                              {getExamSpec(peer.exam).shortName}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={busyUid === req.requestId}
                          onClick={() =>
                            void handleRemove(req, `Removed @${peer.username} from friends.`)
                          }
                          title="Remove friend"
                          className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors"
                        >
                          <UserMinus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void onOpenChatWithFriend(peer)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg whitespace-nowrap"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          Chat
                        </button>
                        <button
                          type="button"
                          onClick={() => onChallengeFriend(peer)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg whitespace-nowrap"
                        >
                          <Swords className="w-3.5 h-3.5" />
                          Challenge
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {outgoing.length > 0 && (
            <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">
                Sent requests <span className="text-slate-500 font-mono tabular-nums">({outgoing.length})</span>
              </h3>
              <div className="divide-y divide-slate-100">
                {outgoing.map((req) => (
                  <div
                    key={req.requestId}
                    className="py-2.5 first:pt-1 last:pb-1 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <AvatarBadge name={req.toName} src={req.toAvatar} size="sm" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 truncate">{req.toName}</p>
                        <p className="text-[11px] text-slate-500 font-mono truncate">
                          @{req.toUsername}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busyUid === req.requestId}
                      onClick={() => void handleRemove(req, 'Request cancelled.')}
                      className="px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:text-red-700 hover:bg-red-50 rounded-lg whitespace-nowrap"
                    >
                      Cancel
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
