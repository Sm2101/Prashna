import {
  collection,
  deleteDoc,
  doc,
  endAt,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  startAt,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import type {
  ChatMessage,
  Conversation,
  DifficultyLevel,
  ExamId,
  FriendRequest,
  PublicProfile,
  SharedTargetPayload,
  StudyChallenge,
  UserProfile,
} from '../types/exam';

const USERNAME_RE = /^[a-z0-9_]{3,24}$/;

export function normalizeUsername(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^@+/, '')
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 24);
}

export function isValidUsername(raw: string): boolean {
  return USERNAME_RE.test(raw);
}

export function generateDefaultUsername(displayName: string, uid: string): string {
  const base = normalizeUsername(displayName || 'student').slice(0, 16) || 'student';
  const suffix = uid.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 4) || '101';
  const merged = `${base}_${suffix}`.slice(0, 24);
  if (isValidUsername(merged)) return merged;
  return `user_${suffix}`.slice(0, 24);
}

export function makePairId(uid1: string, uid2: string): string {
  return [uid1, uid2].sort().join('_');
}

function clamp(raw: string | undefined, max: number): string {
  return (raw ?? '').trim().slice(0, max);
}

function tsToMs(ts?: { toDate?: () => Date; seconds?: number }): number {
  if (ts?.toDate) return ts.toDate().getTime();
  if (typeof ts?.seconds === 'number') return ts.seconds * 1000;
  return 0;
}

function cleanAvatar(url?: string): string {
  if (!url) return '';
  if (url.length > 140000) return '';
  return /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(url) ? url : '';
}

function buildPublicProfilePayload(
  profile: UserProfile,
  username: string,
  bio?: string
) {
  const displayName = clamp(profile.displayName || 'Student', 100) || 'Student';
  const payload: Record<string, unknown> = {
    uid: profile.uid,
    username,
    displayName,
    displayNameLower: displayName.toLowerCase(),
    studentClass: profile.studentClass,
    activeExam: profile.activeExam,
    targetExams:
      profile.targetExams.length > 0 ? profile.targetExams.slice(0, 6) : [profile.activeExam],
    dailyGoal: Math.max(5, Math.min(200, Math.round(profile.dailyGoal || 20))),
    currentStreak: Math.max(0, Math.min(10000, Math.round(profile.currentStreak || 0))),
    bio: clamp(bio !== undefined ? bio : profile.bio, 160),
    updatedAt: serverTimestamp(),
  };
  const avatar = cleanAvatar(profile.avatarDataUrl);
  if (avatar) {
    payload.avatarDataUrl = avatar;
  } else {
    payload.avatarDataUrl = '';
  }
  return payload;
}

/**
 * Ensures the signed-in user has a unique @username claim and a PII-free /publicProfiles doc.
 * Safe to run on startup or when entering Community Space.
 */
export async function ensureSocialIdentity(profile: UserProfile): Promise<{
  username: string;
  bio: string;
}> {
  const pubRef = doc(db, 'publicProfiles', profile.uid);
  const userRef = doc(db, 'users', profile.uid);

  try {
    const existingPubSnap = await getDoc(pubRef);
    if (existingPubSnap.exists()) {
      const data = existingPubSnap.data() as PublicProfile;
      const resolvedUsername = isValidUsername(data.username)
        ? data.username
        : generateDefaultUsername(profile.displayName, profile.uid);
      // Keep display fields fresh if user edited their profile
      const desiredName = clamp(profile.displayName || 'Student', 100) || 'Student';
      const desiredAvatar = cleanAvatar(profile.avatarDataUrl);
      if (
        data.displayName !== desiredName ||
        data.activeExam !== profile.activeExam ||
        data.studentClass !== profile.studentClass ||
        data.dailyGoal !== profile.dailyGoal ||
        data.currentStreak !== profile.currentStreak ||
        (data.avatarDataUrl ?? '') !== desiredAvatar
      ) {
        await updateDoc(pubRef, {
          displayName: desiredName,
          displayNameLower: desiredName.toLowerCase(),
          activeExam: profile.activeExam,
          targetExams:
            profile.targetExams.length > 0
              ? profile.targetExams.slice(0, 6)
              : [profile.activeExam],
          studentClass: profile.studentClass,
          dailyGoal: Math.max(5, Math.min(200, Math.round(profile.dailyGoal || 20))),
          currentStreak: Math.max(0, Math.min(10000, Math.round(profile.currentStreak || 0))),
          avatarDataUrl: desiredAvatar,
          updatedAt: serverTimestamp(),
        });
      }
      if (profile.username !== resolvedUsername) {
        await updateDoc(userRef, {
          username: resolvedUsername,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
      return { username: resolvedUsername, bio: data.bio ?? profile.bio ?? '' };
    }

    // Generate candidate usernames until we atomically claim a free one
    const candidates: string[] = [];
    if (profile.username && isValidUsername(profile.username)) {
      candidates.push(profile.username);
    }
    const base = normalizeUsername(profile.displayName || 'student').slice(0, 15) || 'student';
    const uidPart = profile.uid.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5) || '101';
    candidates.push(generateDefaultUsername(profile.displayName, profile.uid));
    for (let i = 1; i <= 5; i++) {
      const rand = Math.floor(100 + Math.random() * 899);
      candidates.push(`${base}_${uidPart.slice(0, 2)}${rand}`.slice(0, 24));
    }

    for (const candidate of candidates) {
      if (!isValidUsername(candidate)) continue;
      try {
        const claimed = await runTransaction(db, async (tx) => {
          const unameRef = doc(db, 'usernames', candidate);
          const unameSnap = await tx.get(unameRef);
          if (unameSnap.exists() && unameSnap.data().uid !== profile.uid) {
            return false;
          }
          if (!unameSnap.exists()) {
            tx.set(unameRef, {
              username: candidate,
              uid: profile.uid,
              createdAt: serverTimestamp(),
            });
          }
          tx.set(pubRef, buildPublicProfilePayload(profile, candidate, profile.bio ?? ''));
          tx.update(userRef, {
            username: candidate,
            bio: clamp(profile.bio, 160),
            updatedAt: serverTimestamp(),
          });
          return true;
        });
        if (claimed) {
          return { username: candidate, bio: clamp(profile.bio, 160) };
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (msg.toLowerCase().includes('already') || msg.toLowerCase().includes('permission')) {
          continue;
        }
        throw err;
      }
    }

    throw new Error('Could not assign a unique username right now. Please try choosing one manually.');
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `publicProfiles/${profile.uid}`);
  }
}

export async function isUsernameAvailable(rawUsername: string, myUid: string): Promise<boolean> {
  const normalized = normalizeUsername(rawUsername);
  if (!isValidUsername(normalized)) return false;
  try {
    const snap = await getDoc(doc(db, 'usernames', normalized));
    if (!snap.exists()) return true;
    return snap.data().uid === myUid;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `usernames/${normalized}`);
  }
}

/**
 * Atomically updates a user's @username (releasing the old claim) and bio.
 */
export async function updateUsernameAndBio(
  profile: UserProfile,
  rawUsername: string,
  bio: string
): Promise<{ username: string; bio: string }> {
  const nextUsername = normalizeUsername(rawUsername);
  if (!isValidUsername(nextUsername)) {
    throw new Error('Username must be 3–24 characters using only lowercase letters, numbers, or underscores.');
  }
  const cleanBio = clamp(bio, 160);
  const pubRef = doc(db, 'publicProfiles', profile.uid);
  const userRef = doc(db, 'users', profile.uid);
  const newUnameRef = doc(db, 'usernames', nextUsername);

  try {
    await runTransaction(db, async (tx) => {
      const pubSnap = await tx.get(pubRef);
      const newUnameSnap = await tx.get(newUnameRef);

      const oldUsername = pubSnap.exists() ? String((pubSnap.data() as PublicProfile).username ?? '') : '';

      if (newUnameSnap.exists() && newUnameSnap.data().uid !== profile.uid) {
        throw new Error(`@${nextUsername} is already taken. Try another handle.`);
      }

      if (!newUnameSnap.exists()) {
        tx.set(newUnameRef, {
          username: nextUsername,
          uid: profile.uid,
          createdAt: serverTimestamp(),
        });
      }

      if (pubSnap.exists()) {
        tx.update(pubRef, {
          username: nextUsername,
          bio: cleanBio,
          displayName: clamp(profile.displayName || 'Student', 100) || 'Student',
          displayNameLower: (clamp(profile.displayName || 'Student', 100) || 'Student').toLowerCase(),
          activeExam: profile.activeExam,
          targetExams:
            profile.targetExams.length > 0
              ? profile.targetExams.slice(0, 6)
              : [profile.activeExam],
          studentClass: profile.studentClass,
          dailyGoal: Math.max(5, Math.min(200, Math.round(profile.dailyGoal || 20))),
          currentStreak: Math.max(0, Math.min(10000, Math.round(profile.currentStreak || 0))),
          avatarDataUrl: cleanAvatar(profile.avatarDataUrl),
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(pubRef, buildPublicProfilePayload(profile, nextUsername, cleanBio));
      }

      tx.update(userRef, {
        username: nextUsername,
        bio: cleanBio,
        updatedAt: serverTimestamp(),
      });

      if (oldUsername && oldUsername !== nextUsername && isValidUsername(oldUsername)) {
        tx.delete(doc(db, 'usernames', oldUsername));
      }
    });

    return { username: nextUsername, bio: cleanBio };
  } catch (err) {
    if (err instanceof Error && err.message.includes('already taken')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `publicProfiles/${profile.uid}`);
  }
}

export async function syncPublicProfile(profile: UserProfile): Promise<void> {
  if (!profile.username || !isValidUsername(profile.username)) return;
  try {
    const pubRef = doc(db, 'publicProfiles', profile.uid);
    const snap = await getDoc(pubRef);
    if (!snap.exists()) return;
    await updateDoc(pubRef, {
      displayName: clamp(profile.displayName || 'Student', 100) || 'Student',
      displayNameLower: (clamp(profile.displayName || 'Student', 100) || 'Student').toLowerCase(),
      studentClass: profile.studentClass,
      activeExam: profile.activeExam,
      targetExams:
        profile.targetExams.length > 0 ? profile.targetExams.slice(0, 6) : [profile.activeExam],
      dailyGoal: Math.max(5, Math.min(200, Math.round(profile.dailyGoal || 20))),
      currentStreak: Math.max(0, Math.min(10000, Math.round(profile.currentStreak || 0))),
      avatarDataUrl: cleanAvatar(profile.avatarDataUrl),
      bio: clamp(profile.bio, 160),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-critical sync
  }
}

/**
 * Searches users by @username prefix OR display name prefix using real Firestore queries.
 */
export async function searchUsersByQuery(
  rawQuery: string,
  myUid: string
): Promise<PublicProfile[]> {
  const cleaned = rawQuery.trim().toLowerCase().replace(/^@+/, '');
  const col = collection(db, 'publicProfiles');
  try {
    if (!cleaned) {
      const recentSnap = await getDocs(query(col, limit(16)));
      return recentSnap.docs
        .map((d) => d.data() as PublicProfile)
        .filter((p) => p.uid !== myUid);
    }

    const [byHandleSnap, byNameSnap] = await Promise.all([
      getDocs(
        query(
          col,
          orderBy('username'),
          startAt(cleaned),
          endAt(`${cleaned}\uf8ff`),
          limit(12)
        )
      ),
      getDocs(
        query(
          col,
          orderBy('displayNameLower'),
          startAt(cleaned),
          endAt(`${cleaned}\uf8ff`),
          limit(12)
        )
      ),
    ]);

    const seen = new Set<string>();
    const results: PublicProfile[] = [];
    for (const d of [...byHandleSnap.docs, ...byNameSnap.docs]) {
      const profile = d.data() as PublicProfile;
      if (profile.uid === myUid || seen.has(profile.uid)) continue;
      seen.add(profile.uid);
      results.push(profile);
    }
    return results;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'publicProfiles');
  }
}

export function subscribeFriendRequests(
  uid: string,
  onChange: (requests: FriendRequest[]) => void,
  onError?: (msg: string) => void
): Unsubscribe {
  const q = query(
    collection(db, 'friendRequests'),
    where('participants', 'array-contains', uid),
    limit(80)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as FriendRequest)
        .sort((a, b) => tsToMs(b.updatedAt) - tsToMs(a.updatedAt));
      onChange(list);
    },
    (err) => {
      onError?.(err.message || 'Could not sync friends.');
    }
  );
}

export async function sendFriendRequest(
  me: UserProfile,
  myUsername: string,
  target: PublicProfile
): Promise<void> {
  if (me.uid === target.uid) {
    throw new Error('You cannot add yourself as a friend.');
  }
  const safeFromUsername = isValidUsername(myUsername)
    ? myUsername
    : generateDefaultUsername(me.displayName, me.uid);
  const requestId = makePairId(me.uid, target.uid);
  const reqRef = doc(db, 'friendRequests', requestId);
  let op: OperationType = OperationType.GET;

  try {
    const existingSnap = await getDoc(reqRef);
    if (existingSnap.exists()) {
      const existing = existingSnap.data() as FriendRequest;
      if (existing.status === 'accepted') {
        throw new Error(`You and @${target.username} are already friends.`);
      }
      if (existing.status === 'pending') {
        throw new Error('A friend request is already pending.');
      }
      // Re-inviting after a previous decline: delete old record first
      op = OperationType.DELETE;
      await deleteDoc(reqRef);
    }

    op = OperationType.CREATE;
    await setDoc(reqRef, {
      requestId,
      fromUid: me.uid,
      toUid: target.uid,
      fromName: clamp(me.displayName || 'Student', 100) || 'Student',
      fromUsername: safeFromUsername,
      fromAvatar: cleanAvatar(me.avatarDataUrl),
      fromExam: me.activeExam,
      toName: clamp(target.displayName || 'Student', 100) || 'Student',
      toUsername: target.username,
      toAvatar: cleanAvatar(target.avatarDataUrl),
      toExam: target.activeExam,
      status: 'pending',
      participants: [me.uid, target.uid].sort(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes('already friends') ||
        err.message.includes('already pending') ||
        err.message.includes('yourself'))
    ) {
      throw err;
    }
    handleFirestoreError(err, op, `friendRequests/${requestId}`);
  }
}

export async function ensureConversationForPair(
  user1: { uid: string; name: string; username: string; avatar?: string; exam: ExamId },
  user2: { uid: string; name: string; username: string; avatar?: string; exam: ExamId }
): Promise<string> {
  const convId = makePairId(user1.uid, user2.uid);
  const convRef = doc(db, 'conversations', convId);

  try {
    const snap = await getDoc(convRef);
    if (snap.exists()) return convId;

    const [userA, userB] = [user1, user2].sort((a, b) => a.uid.localeCompare(b.uid));
    await setDoc(convRef, {
      convId,
      participants: [userA.uid, userB.uid],
      userAUid: userA.uid,
      userAName: clamp(userA.name || 'Student', 100) || 'Student',
      userAUsername: userA.username,
      userAAvatar: cleanAvatar(userA.avatar),
      userAExam: userA.exam,
      userBUid: userB.uid,
      userBName: clamp(userB.name || 'Student', 100) || 'Student',
      userBUsername: userB.username,
      userBAvatar: cleanAvatar(userB.avatar),
      userBExam: userB.exam,
      lastMessageText: 'Connected on Prashna — say hello!',
      lastMessageAt: serverTimestamp(),
      lastSenderUid: '',
      unreadForUid: '',
      sharedTargetExam: '',
      sharedTargetLabel: '',
      sharedTargetDate: '',
      sharedTargetDailyGoal: 0,
      sharedTargetUpdatedBy: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return convId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `conversations/${convId}`);
  }
}

export async function respondToFriendRequest(
  req: FriendRequest,
  accept: boolean
): Promise<string | null> {
  const reqRef = doc(db, 'friendRequests', req.requestId);
  try {
    await updateDoc(reqRef, {
      status: accept ? 'accepted' : 'declined',
      updatedAt: serverTimestamp(),
    });
    if (accept) {
      return await ensureConversationForPair(
        {
          uid: req.fromUid,
          name: req.fromName,
          username: req.fromUsername,
          avatar: req.fromAvatar,
          exam: req.fromExam,
        },
        {
          uid: req.toUid,
          name: req.toName,
          username: req.toUsername,
          avatar: req.toAvatar,
          exam: req.toExam,
        }
      );
    }
    return null;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `friendRequests/${req.requestId}`);
  }
}

export async function removeFriendRequest(requestId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'friendRequests', requestId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `friendRequests/${requestId}`);
  }
}

export function subscribeConversations(
  uid: string,
  onChange: (conversations: Conversation[]) => void,
  onError?: (msg: string) => void
): Unsubscribe {
  const q = query(
    collection(db, 'conversations'),
    where('participants', 'array-contains', uid),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as Conversation)
        .sort((a, b) => tsToMs(b.lastMessageAt) - tsToMs(a.lastMessageAt));
      onChange(list);
    },
    (err) => {
      onError?.(err.message || 'Could not load inbox.');
    }
  );
}

export function subscribeMessages(
  convId: string,
  onChange: (messages: ChatMessage[]) => void,
  onError?: (msg: string) => void
): Unsubscribe {
  const q = query(
    collection(db, 'conversations', convId, 'messages'),
    orderBy('createdAt', 'asc'),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      onChange(snap.docs.map((d) => d.data() as ChatMessage));
    },
    (err) => {
      onError?.(err.message || 'Could not load messages.');
    }
  );
}

export async function sendChatMessage(
  convId: string,
  senderUid: string,
  recipientUid: string,
  rawText: string
): Promise<void> {
  const text = clamp(rawText, 1200);
  if (!text) return;
  const msgRef = doc(collection(db, 'conversations', convId, 'messages'));
  const convRef = doc(db, 'conversations', convId);

  try {
    await setDoc(msgRef, {
      messageId: msgRef.id,
      convId,
      senderUid,
      kind: 'text',
      text,
      createdAt: serverTimestamp(),
    });
    await updateDoc(convRef, {
      lastMessageText: text.slice(0, 400),
      lastMessageAt: serverTimestamp(),
      lastSenderUid: senderUid,
      unreadForUid: recipientUid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `conversations/${convId}/messages`);
  }
}

export async function markConversationRead(convId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'conversations', convId), {
      unreadForUid: '',
      updatedAt: serverTimestamp(),
    });
  } catch {
    // non-fatal
  }
}

export async function updateSharedTarget(
  convId: string,
  senderUid: string,
  recipientUid: string,
  senderName: string,
  target: SharedTargetPayload
): Promise<void> {
  const label = clamp(target.label, 120) || 'Shared study goal';
  const date = /^\d{4}-\d{2}-\d{2}$/.test(target.date) ? target.date : '';
  const dailyGoal = Math.max(0, Math.min(200, Math.round(target.dailyGoal || 0)));
  const summaryText = `${senderName} updated shared target: ${label}`;

  const convRef = doc(db, 'conversations', convId);
  const msgRef = doc(collection(db, 'conversations', convId, 'messages'));

  try {
    await updateDoc(convRef, {
      sharedTargetExam: target.exam,
      sharedTargetLabel: label,
      sharedTargetDate: date,
      sharedTargetDailyGoal: dailyGoal,
      sharedTargetUpdatedBy: senderUid,
      lastMessageText: summaryText.slice(0, 400),
      lastMessageAt: serverTimestamp(),
      lastSenderUid: senderUid,
      unreadForUid: recipientUid,
      updatedAt: serverTimestamp(),
    });

    await setDoc(msgRef, {
      messageId: msgRef.id,
      convId,
      senderUid,
      kind: 'target_update',
      text: summaryText,
      metaExam: target.exam,
      metaLabel: label,
      metaDate: date,
      metaDailyGoal: dailyGoal,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `conversations/${convId}`);
  }
}

export function subscribeChallenges(
  uid: string,
  onChange: (challenges: StudyChallenge[]) => void,
  onError?: (msg: string) => void
): Unsubscribe {
  const q = query(
    collection(db, 'studyChallenges'),
    where('participants', 'array-contains', uid),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as StudyChallenge)
        .sort((a, b) => tsToMs(b.updatedAt) - tsToMs(a.updatedAt));
      onChange(list);
    },
    (err) => {
      onError?.(err.message || 'Could not load challenges.');
    }
  );
}

export async function createStudyChallenge(params: {
  me: UserProfile;
  myUsername: string;
  friend: { uid: string; name: string; username: string; avatar?: string; exam: ExamId };
  convId: string;
  exam: ExamId;
  subject: string;
  difficulty: DifficultyLevel;
  questionCount: number;
}): Promise<StudyChallenge> {
  const { me, myUsername, friend, convId, exam, subject, difficulty } = params;
  const questionCount = Math.max(5, Math.min(25, Math.round(params.questionCount || 10)));
  const challengeRef = doc(collection(db, 'studyChallenges'));
  const msgRef = doc(collection(db, 'conversations', convId, 'messages'));
  const convRef = doc(db, 'conversations', convId);

  const safeSubject = clamp(subject || 'Mixed', 80) || 'Mixed';
  const summary = `${clamp(me.displayName, 40)} challenged you: ${questionCount} Qs · ${safeSubject}`;

  try {
    const payload = {
      challengeId: challengeRef.id,
      convId,
      participants: [me.uid, friend.uid].sort(),
      creatorUid: me.uid,
      creatorName: clamp(me.displayName || 'Student', 100) || 'Student',
      creatorUsername: myUsername,
      opponentUid: friend.uid,
      opponentName: clamp(friend.name || 'Student', 100) || 'Student',
      opponentUsername: friend.username,
      exam,
      subject: safeSubject,
      difficulty,
      questionCount,
      status: 'pending' as const,
      creatorScore: 0,
      creatorCorrect: 0,
      creatorDone: false,
      opponentScore: 0,
      opponentCorrect: 0,
      opponentDone: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(challengeRef, payload);
    await setDoc(msgRef, {
      messageId: msgRef.id,
      convId,
      senderUid: me.uid,
      kind: 'challenge',
      text: summary,
      challengeId: challengeRef.id,
      metaExam: exam,
      metaSubject: safeSubject,
      metaCount: questionCount,
      metaDifficulty: difficulty,
      createdAt: serverTimestamp(),
    });
    await updateDoc(convRef, {
      lastMessageText: summary.slice(0, 400),
      lastMessageAt: serverTimestamp(),
      lastSenderUid: me.uid,
      unreadForUid: friend.uid,
      updatedAt: serverTimestamp(),
    });

    return {
      ...payload,
      createdAt: undefined,
      updatedAt: undefined,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'studyChallenges');
  }
}

export async function respondToChallenge(challengeId: string, accept: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'studyChallenges', challengeId), {
      status: accept ? 'active' : 'declined',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `studyChallenges/${challengeId}`);
  }
}

export async function submitChallengeResult(
  challengeId: string,
  myUid: string,
  score: number,
  correctCount: number
): Promise<void> {
  const ref = doc(db, 'studyChallenges', challengeId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    const ch = snap.data() as StudyChallenge;
    if (ch.status === 'completed' || ch.status === 'declined') return;

    const safeScore = Math.max(-200, Math.min(400, Math.round(score)));
    const safeCorrect = Math.max(0, Math.min(25, Math.round(correctCount)));

    if (ch.creatorUid === myUid && !ch.creatorDone) {
      const nextStatus = ch.opponentDone ? 'completed' : ch.status;
      await updateDoc(ref, {
        creatorScore: safeScore,
        creatorCorrect: safeCorrect,
        creatorDone: true,
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
    } else if (ch.opponentUid === myUid && !ch.opponentDone) {
      const nextStatus = ch.creatorDone ? 'completed' : 'active';
      await updateDoc(ref, {
        opponentScore: safeScore,
        opponentCorrect: safeCorrect,
        opponentDone: true,
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `studyChallenges/${challengeId}`);
  }
}

export function getPeerFromConversation(conv: Conversation, myUid: string): {
  uid: string;
  name: string;
  username: string;
  avatar: string;
  exam: ExamId;
} {
  if (conv.userAUid === myUid) {
    return {
      uid: conv.userBUid,
      name: conv.userBName,
      username: conv.userBUsername,
      avatar: conv.userBAvatar ?? '',
      exam: conv.userBExam,
    };
  }
  return {
    uid: conv.userAUid,
    name: conv.userAName,
    username: conv.userAUsername,
    avatar: conv.userAAvatar ?? '',
    exam: conv.userAExam,
  };
}

export function getPeerFromFriendRequest(req: FriendRequest, myUid: string): {
  uid: string;
  name: string;
  username: string;
  avatar: string;
  exam: ExamId;
} {
  if (req.fromUid === myUid) {
    return {
      uid: req.toUid,
      name: req.toName,
      username: req.toUsername,
      avatar: req.toAvatar ?? '',
      exam: req.toExam,
    };
  }
  return {
    uid: req.fromUid,
    name: req.fromName,
    username: req.fromUsername,
    avatar: req.fromAvatar ?? '',
    exam: req.fromExam,
  };
}
