import { useEffect, useMemo, useState } from 'react';
import { Loader2, Play, Swords, Trophy, X } from 'lucide-react';
import { EXAM_LIST, getExamSpec } from '../data/examCatalog';
import {
  createStudyChallenge,
  ensureConversationForPair,
  getPeerFromFriendRequest,
  respondToChallenge,
} from '../lib/socialDb';
import type {
  DifficultyLevel,
  ExamId,
  FriendRequest,
  StudyChallenge,
  UserProfile,
} from '../types/exam';

interface ChallengesTabViewProps {
  profile: UserProfile;
  myUsername: string;
  friends: FriendRequest[];
  challenges: StudyChallenge[];
  preselectedFriendUid?: string;
  onStartChallenge: (challenge: StudyChallenge) => Promise<void>;
  onGoToFriends: () => void;
}

export function ChallengesTabView({
  profile,
  myUsername,
  friends,
  challenges,
  preselectedFriendUid,
  onStartChallenge,
  onGoToFriends,
}: ChallengesTabViewProps) {
  const friendPeers = useMemo(
    () => friends.map((req) => getPeerFromFriendRequest(req, profile.uid)),
    [friends, profile.uid]
  );

  const [selectedUid, setSelectedUid] = useState(
    preselectedFriendUid || friendPeers[0]?.uid || ''
  );
  const [exam, setExam] = useState<ExamId>(profile.activeExam);
  const [subject, setSubject] = useState('Physics');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('exam');
  const [questionCount, setQuestionCount] = useState(10);
  const [creating, setCreating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [notice, setNotice] = useState('');
  const [busyId, setBusyId] = useState('');

  useEffect(() => {
    if (preselectedFriendUid) {
      setSelectedUid(preselectedFriendUid);
    } else if (!selectedUid && friendPeers[0]) {
      setSelectedUid(friendPeers[0].uid);
    }
  }, [preselectedFriendUid, friendPeers, selectedUid]);

  const examSpec = getExamSpec(exam);
  useEffect(() => {
    const names = examSpec.subjects.map((s) => s.name);
    if (!names.includes(subject)) setSubject(names[0] || 'Mixed');
  }, [examSpec, subject]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = friendPeers.find((f) => f.uid === selectedUid);
    if (!target) {
      setErrorMsg('Please select a friend to challenge.');
      return;
    }
    setCreating(true);
    setErrorMsg('');
    setNotice('');
    try {
      const convId = await ensureConversationForPair(
        {
          uid: profile.uid,
          name: profile.displayName,
          username: myUsername,
          avatar: profile.avatarDataUrl,
          exam: profile.activeExam,
        },
        target
      );
      await createStudyChallenge({
        me: profile,
        myUsername,
        friend: target,
        convId,
        exam,
        subject,
        difficulty,
        questionCount,
      });
      setNotice(`Challenge sent to @${target.username} and shared in Inbox.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to send challenge.');
    } finally {
      setCreating(false);
    }
  };

  const handleDecline = async (chId: string) => {
    setBusyId(chId);
    try {
      await respondToChallenge(chId, false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not decline challenge.');
    } finally {
      setBusyId('');
    }
  };

  const activeList = challenges.filter((c) => c.status === 'pending' || c.status === 'active');
  const completedList = challenges.filter((c) => c.status === 'completed' || c.status === 'declined');

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Create 1v1 Challenge */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">Start a 1v1 challenge</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Both friends solve the same subject set and compare live scores.
            </p>
          </div>
          <Swords className="w-5 h-5 text-blue-700 shrink-0" />
        </div>

        {friendPeers.length === 0 ? (
          <div className="py-6 px-4 bg-slate-50 border border-slate-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-slate-600">
              Add at least one friend in the Friends tab to send a head-to-head challenge.
            </p>
            <button
              type="button"
              onClick={onGoToFriends}
              className="px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg whitespace-nowrap shrink-0"
            >
              Go to Friends
            </button>
          </div>
        ) : (
          <form onSubmit={(e) => void handleCreate(e)} className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
            <label className="block">
              <span className="text-xs font-medium text-slate-600">Friend</span>
              <select
                value={selectedUid}
                onChange={(e) => setSelectedUid(e.target.value)}
                className="mt-1 w-full px-2.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg"
              >
                {friendPeers.map((f) => (
                  <option key={f.uid} value={f.uid}>
                    {f.name} (@{f.username})
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-600">Exam</span>
              <select
                value={exam}
                onChange={(e) => setExam(e.target.value as ExamId)}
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
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="mt-1 w-full px-2.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg"
              >
                {examSpec.subjects.map((s) => (
                  <option key={s.id} value={s.name}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="text-xs font-medium text-slate-600">Qs</span>
                <select
                  value={questionCount}
                  onChange={(e) => setQuestionCount(Number(e.target.value))}
                  className="mt-1 w-full px-2 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-lg"
                >
                  {[5, 10, 15, 20].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-600">Level</span>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)}
                  className="mt-1 w-full px-2 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg"
                >
                  <option value="foundation">Easy</option>
                  <option value="exam">Exam</option>
                  <option value="challenge">Hard</option>
                </select>
              </label>
            </div>

            <button
              type="submit"
              disabled={creating}
              className="h-[38px] inline-flex items-center justify-center gap-1.5 px-4 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg whitespace-nowrap"
            >
              {creating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Swords className="w-3.5 h-3.5" />}
              Send invite
            </button>
          </form>
        )}

        {errorMsg && <p className="text-xs text-red-700">{errorMsg}</p>}
        {notice && (
          <p className="text-xs font-medium text-emerald-700 flex items-center justify-between gap-2">
            <span>{notice}</span>
            <button type="button" onClick={() => setNotice('')} className="text-emerald-700">
              <X className="w-3.5 h-3.5" />
            </button>
          </p>
        )}
      </section>

      {/* Active & Pending Challenges */}
      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-slate-900">
          Active challenges <span className="text-slate-500 font-mono tabular-nums">({activeList.length})</span>
        </h3>

        {activeList.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-xs text-slate-500">
            No active challenges right now. Invite a friend above to race on a timed quiz!
          </div>
        ) : (
          <div className="grid md:grid-cols-2 gap-4">
            {activeList.map((ch) => {
              const amCreator = ch.creatorUid === profile.uid;
              const myDone = amCreator ? ch.creatorDone : ch.opponentDone;
              return (
                <article
                  key={ch.challengeId}
                  className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h4 className="text-sm font-bold text-slate-900 truncate">
                        {getExamSpec(ch.exam).shortName} · {ch.subject}
                      </h4>
                      <p className="text-xs text-slate-500 mt-0.5 capitalize">
                        {ch.questionCount} questions · {ch.difficulty} · {ch.status}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 border border-slate-100 rounded-xl text-xs font-mono tabular-nums">
                    <div className="min-w-0">
                      <p className="text-slate-500 truncate">@{ch.creatorUsername}</p>
                      <p className="text-base font-bold text-slate-900 mt-0.5">
                        {ch.creatorDone ? `${ch.creatorScore} pts` : 'Pending'}
                      </p>
                    </div>
                    <div className="min-w-0">
                      <p className="text-slate-500 truncate">@{ch.opponentUsername}</p>
                      <p className="text-base font-bold text-slate-900 mt-0.5">
                        {ch.opponentDone ? `${ch.opponentScore} pts` : 'Pending'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {!myDone ? (
                      <button
                        type="button"
                        onClick={() => void onStartChallenge(ch)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg"
                      >
                        <Play className="w-3.5 h-3.5" />
                        {ch.status === 'pending' && !amCreator ? 'Accept & Play' : 'Play Now'}
                      </button>
                    ) : (
                      <span className="flex-1 text-center py-2 text-xs font-medium text-slate-500 bg-slate-50 border border-slate-200 rounded-lg">
                        Score submitted · Waiting for opponent
                      </span>
                    )}

                    {ch.status === 'pending' && !amCreator && !myDone && (
                      <button
                        type="button"
                        disabled={busyId === ch.challengeId}
                        onClick={() => void handleDecline(ch.challengeId)}
                        className="px-3 py-2 text-xs font-medium text-slate-600 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg"
                      >
                        Decline
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Completed & Past Challenges */}
      {completedList.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">History</h3>
          <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
            {completedList.map((ch) => {
              const tied = ch.creatorScore === ch.opponentScore;
              const winnerUsername =
                ch.creatorScore > ch.opponentScore ? ch.creatorUsername : ch.opponentUsername;
              return (
                <div
                  key={ch.challengeId}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {getExamSpec(ch.exam).shortName} · {ch.subject} · {ch.questionCount} Qs
                    </p>
                    <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                      @{ch.creatorUsername} {ch.creatorScore} pts vs @{ch.opponentUsername}{' '}
                      {ch.opponentScore} pts
                    </p>
                  </div>
                  <div className="shrink-0">
                    {ch.status === 'declined' ? (
                      <span className="text-xs text-slate-400 font-medium">Declined</span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                        <Trophy className="w-3.5 h-3.5" />
                        {tied ? 'Tie' : `Winner @${winnerUsername}`}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
