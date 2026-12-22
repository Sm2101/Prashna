import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import type {
  CommunityCategory,
  CommunityMedia,
  CommunityPost,
  CommunityReply,
  DepartmentId,
  UserProfile,
} from '../types/exam';

const MAX_MEDIA_BYTES = 340_000;
const ALLOWED_IMAGE_MIMES = ['image/jpeg', 'image/png', 'image/webp'];
const ALLOWED_AUDIO_MIMES = [
  'audio/webm',
  'audio/mp4',
  'audio/mpeg',
  'audio/ogg',
  'audio/wav',
  'audio/x-m4a',
];

export interface PreparedMedia {
  mediaType: 'image' | 'audio';
  mimeType: string;
  fileName: string;
  dataUrl: string;
  sizeBytes: number;
}

function estimateBase64Bytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  return Math.floor((base64.length * 3) / 4);
}

export async function compressImageFile(file: File): Promise<PreparedMedia> {
  if (!ALLOWED_IMAGE_MIMES.includes(file.type)) {
    throw new Error('Please upload a JPG, PNG, or WebP image.');
  }

  const bitmap = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not read the selected image.'));
    };
    img.src = url;
  });

  const canvas = document.createElement('canvas');
  const maxDim = 1280;
  let width = bitmap.width;
  let height = bitmap.height;
  if (width > maxDim || height > maxDim) {
    const scale = maxDim / Math.max(width, height);
    width = Math.round(width * scale);
    height = Math.round(height * scale);
  }
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Image compression is not available in this browser.');
  ctx.drawImage(bitmap, 0, 0, width, height);

  // Try decreasing JPEG quality until within Firestore safe size budget
  const qualities = [0.78, 0.64, 0.5, 0.38];
  for (const q of qualities) {
    const dataUrl = canvas.toDataURL('image/jpeg', q);
    const sizeBytes = estimateBase64Bytes(dataUrl);
    if (sizeBytes <= MAX_MEDIA_BYTES && dataUrl.length <= 440_000) {
      return {
        mediaType: 'image',
        mimeType: 'image/jpeg',
        fileName: (file.name || 'image.jpg').slice(0, 120),
        dataUrl,
        sizeBytes,
      };
    }
  }

  // Fallback smaller resize
  const smallCanvas = document.createElement('canvas');
  const smallScale = 800 / Math.max(width, height);
  smallCanvas.width = Math.max(1, Math.round(width * Math.min(1, smallScale)));
  smallCanvas.height = Math.max(1, Math.round(height * Math.min(1, smallScale)));
  const sCtx = smallCanvas.getContext('2d');
  if (!sCtx) throw new Error('Could not compress image.');
  sCtx.drawImage(bitmap, 0, 0, smallCanvas.width, smallCanvas.height);
  const dataUrl = smallCanvas.toDataURL('image/jpeg', 0.45);
  const sizeBytes = estimateBase64Bytes(dataUrl);
  if (sizeBytes > MAX_MEDIA_BYTES || dataUrl.length > 440_000) {
    throw new Error('This image is too large even after compression. Try a smaller photo.');
  }

  return {
    mediaType: 'image',
    mimeType: 'image/jpeg',
    fileName: (file.name || 'image.jpg').slice(0, 120),
    dataUrl,
    sizeBytes,
  };
}

export async function prepareAudioBlob(blob: Blob, fileName: string): Promise<PreparedMedia> {
  const baseMime = (blob.type || 'audio/webm').split(';')[0].trim().toLowerCase();
  const normalizedMime = ALLOWED_AUDIO_MIMES.includes(baseMime) ? baseMime : 'audio/webm';

  if (blob.size <= 0) {
    throw new Error('The audio clip appears empty.');
  }
  if (blob.size > MAX_MEDIA_BYTES) {
    throw new Error('Audio clips must be under 330 KB (~60s voice note) so they load fast for everyone.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read audio clip.'));
    reader.readAsDataURL(blob);
  });

  // Normalize data URL MIME header so it matches Firestore rules regex cleanly
  const commaIdx = rawDataUrl.indexOf(',');
  const base64Part = commaIdx >= 0 ? rawDataUrl.slice(commaIdx + 1) : '';
  const dataUrl = `data:${normalizedMime};base64,${base64Part}`;
  const sizeBytes = estimateBase64Bytes(dataUrl);

  if (sizeBytes > MAX_MEDIA_BYTES || dataUrl.length > 440_000) {
    throw new Error('Audio clip is too large. Please keep voice notes shorter.');
  }

  return {
    mediaType: 'audio',
    mimeType: normalizedMime,
    fileName: (fileName || 'voice-note.webm').slice(0, 120),
    dataUrl,
    sizeBytes,
  };
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function clamp(str: string, max: number): string {
  return (str ?? '').trim().slice(0, max);
}

const mediaCache = new Map<string, CommunityMedia>();

export async function fetchCommunityMedia(mediaId: string): Promise<CommunityMedia | null> {
  if (!mediaId) return null;
  const cached = mediaCache.get(mediaId);
  if (cached) return cached;

  const path = `communityMedia/${mediaId}`;
  try {
    const snap = await getDoc(doc(db, 'communityMedia', mediaId));
    if (!snap.exists()) return null;
    const data = { id: snap.id, ...(snap.data() as Omit<CommunityMedia, 'id'>) };
    mediaCache.set(mediaId, data);
    return data;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export function subscribeDepartmentPosts(
  department: DepartmentId,
  onData: (posts: CommunityPost[]) => void,
  onError: (err: Error) => void
): () => void {
  const q = query(
    collection(db, 'communityPosts'),
    where('department', '==', department),
    orderBy('createdAt', 'desc'),
    limit(40)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<CommunityPost, 'id'>),
      }));
      onData(list);
    },
    (err) => {
      onError(err instanceof Error ? err : new Error(String(err)));
    }
  );
}

export async function createCommunityPost(params: {
  profile: UserProfile;
  department: DepartmentId;
  category: CommunityCategory;
  subject: string;
  body: string;
  media?: PreparedMedia | null;
}): Promise<string> {
  const { profile, department, category, subject, body, media } = params;
  const safeBody = clamp(body, 2500);
  if (!safeBody && !media) {
    throw new Error('Write a message or attach an image or audio clip first.');
  }

  let mediaId = '';
  let mediaType: 'none' | 'image' | 'audio' = 'none';
  let mediaMime = '';
  let mediaName = '';

  if (media) {
    mediaId = makeId('med');
    mediaType = media.mediaType;
    mediaMime = clamp(media.mimeType, 80);
    mediaName = clamp(media.fileName, 120);
    try {
      await setDoc(doc(db, 'communityMedia', mediaId), {
        department,
        authorUid: profile.uid,
        mediaType: media.mediaType,
        mimeType: mediaMime,
        fileName: mediaName,
        dataUrl: media.dataUrl,
        sizeBytes: media.sizeBytes,
        createdAt: serverTimestamp(),
      });
      mediaCache.set(mediaId, {
        id: mediaId,
        department,
        authorUid: profile.uid,
        mediaType: media.mediaType,
        mimeType: mediaMime,
        fileName: mediaName,
        dataUrl: media.dataUrl,
        sizeBytes: media.sizeBytes,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `communityMedia/${mediaId}`);
    }
  }

  const postId = makeId('post');
  try {
    await setDoc(doc(db, 'communityPosts', postId), {
      department,
      authorUid: profile.uid,
      authorName: clamp(profile.displayName, 100) || 'Student',
      authorClass: profile.studentClass,
      category,
      subject: clamp(subject, 80),
      body: safeBody,
      mediaId,
      mediaType,
      mediaMime,
      mediaName,
      replyCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return postId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `communityPosts/${postId}`);
  }
}

export async function deleteCommunityPost(post: CommunityPost): Promise<void> {
  try {
    await deleteDoc(doc(db, 'communityPosts', post.id));
    if (post.mediaId) {
      await deleteDoc(doc(db, 'communityMedia', post.mediaId)).catch(() => {});
      mediaCache.delete(post.mediaId);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `communityPosts/${post.id}`);
  }
}

export async function fetchPostReplies(
  postId: string,
  department: DepartmentId
): Promise<CommunityReply[]> {
  const path = `communityPosts/${postId}/replies`;
  try {
    const snap = await getDocs(
      query(
        collection(db, 'communityPosts', postId, 'replies'),
        where('department', '==', department),
        orderBy('createdAt', 'asc'),
        limit(100)
      )
    );
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<CommunityReply, 'id'>),
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createCommunityReply(params: {
  profile: UserProfile;
  post: CommunityPost;
  body: string;
  media?: PreparedMedia | null;
}): Promise<CommunityReply> {
  const { profile, post, body, media } = params;
  const safeBody = clamp(body, 2000);
  if (!safeBody && !media) {
    throw new Error('Write a reply or attach an image or audio clip.');
  }

  let mediaId = '';
  let mediaType: 'none' | 'image' | 'audio' = 'none';
  let mediaMime = '';
  let mediaName = '';

  if (media) {
    mediaId = makeId('med');
    mediaType = media.mediaType;
    mediaMime = clamp(media.mimeType, 80);
    mediaName = clamp(media.fileName, 120);
    try {
      await setDoc(doc(db, 'communityMedia', mediaId), {
        department: post.department,
        authorUid: profile.uid,
        mediaType: media.mediaType,
        mimeType: mediaMime,
        fileName: mediaName,
        dataUrl: media.dataUrl,
        sizeBytes: media.sizeBytes,
        createdAt: serverTimestamp(),
      });
      mediaCache.set(mediaId, {
        id: mediaId,
        department: post.department,
        authorUid: profile.uid,
        mediaType: media.mediaType,
        mimeType: mediaMime,
        fileName: mediaName,
        dataUrl: media.dataUrl,
        sizeBytes: media.sizeBytes,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `communityMedia/${mediaId}`);
    }
  }

  const replyId = makeId('rep');
  try {
    await setDoc(doc(db, 'communityPosts', post.id, 'replies', replyId), {
      postId: post.id,
      department: post.department,
      authorUid: profile.uid,
      authorName: clamp(profile.displayName, 100) || 'Student',
      authorClass: profile.studentClass,
      body: safeBody,
      mediaId,
      mediaType,
      mediaMime,
      mediaName,
      createdAt: serverTimestamp(),
    });

    await updateDoc(doc(db, 'communityPosts', post.id), {
      replyCount: increment(1),
      updatedAt: serverTimestamp(),
    });

    return {
      id: replyId,
      postId: post.id,
      department: post.department,
      authorUid: profile.uid,
      authorName: clamp(profile.displayName, 100) || 'Student',
      authorClass: profile.studentClass,
      body: safeBody,
      mediaId,
      mediaType,
      mediaMime,
      mediaName,
      createdAt: { seconds: Math.floor(Date.now() / 1000) },
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `communityPosts/${post.id}/replies/${replyId}`);
  }
}

export async function deleteCommunityReply(
  post: CommunityPost,
  reply: CommunityReply
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'communityPosts', post.id, 'replies', reply.id));
    if (reply.mediaId) {
      await deleteDoc(doc(db, 'communityMedia', reply.mediaId)).catch(() => {});
      mediaCache.delete(reply.mediaId);
    }
    if (post.replyCount > 0) {
      await updateDoc(doc(db, 'communityPosts', post.id), {
        replyCount: increment(-1),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `communityPosts/${post.id}/replies/${reply.id}`);
  }
}

export async function togglePostUpvote(
  post: CommunityPost,
  uid: string
): Promise<{ upvoteCount: number; upvoterUids: string[] }> {
  const currentUids = Array.isArray(post.upvoterUids) ? post.upvoterUids : [];
  const hasUpvoted = currentUids.includes(uid);
  const nextUids = hasUpvoted
    ? currentUids.filter((id) => id !== uid)
    : [...currentUids, uid].slice(-300);
  const currentCount = typeof post.upvoteCount === 'number' ? post.upvoteCount : currentUids.length;
  const nextCount = hasUpvoted ? Math.max(0, currentCount - 1) : currentCount + 1;

  try {
    await updateDoc(doc(db, 'communityPosts', post.id), {
      upvoteCount: nextCount,
      upvoterUids: nextUids,
      updatedAt: serverTimestamp(),
    });
    return { upvoteCount: nextCount, upvoterUids: nextUids };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `communityPosts/${post.id}`);
  }
}

export async function toggleReplyUpvote(
  postId: string,
  reply: CommunityReply,
  uid: string
): Promise<{ upvoteCount: number; upvoterUids: string[] }> {
  const currentUids = Array.isArray(reply.upvoterUids) ? reply.upvoterUids : [];
  const hasUpvoted = currentUids.includes(uid);
  const nextUids = hasUpvoted
    ? currentUids.filter((id) => id !== uid)
    : [...currentUids, uid].slice(-300);
  const currentCount = typeof reply.upvoteCount === 'number' ? reply.upvoteCount : currentUids.length;
  const nextCount = hasUpvoted ? Math.max(0, currentCount - 1) : currentCount + 1;

  try {
    await updateDoc(doc(db, 'communityPosts', postId, 'replies', reply.id), {
      upvoteCount: nextCount,
      upvoterUids: nextUids,
    });
    return { upvoteCount: nextCount, upvoterUids: nextUids };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `communityPosts/${postId}/replies/${reply.id}`);
  }
}

export async function markBestSolution(
  post: CommunityPost,
  targetReply: CommunityReply,
  allReplies: CommunityReply[]
): Promise<{ bestReplyId: string }> {
  const isAlreadyBest = post.bestReplyId === targetReply.id || Boolean(targetReply.isBestSolution);
  const nextBestReplyId = isAlreadyBest ? '' : targetReply.id;

  try {
    // Unmark any previously marked reply first
    const prevBest = allReplies.filter((r) => r.isBestSolution && r.id !== targetReply.id);
    for (const r of prevBest) {
      await updateDoc(doc(db, 'communityPosts', post.id, 'replies', r.id), {
        isBestSolution: false,
      });
    }
    await updateDoc(doc(db, 'communityPosts', post.id, 'replies', targetReply.id), {
      isBestSolution: !isAlreadyBest,
    });
    await updateDoc(doc(db, 'communityPosts', post.id), {
      bestReplyId: nextBestReplyId,
      updatedAt: serverTimestamp(),
    });
    return { bestReplyId: nextBestReplyId };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `communityPosts/${post.id}`);
  }
}

export async function createCommunityReport(params: {
  profile: UserProfile;
  targetType: 'post' | 'reply';
  postId: string;
  replyId?: string;
  department: DepartmentId;
  reason: 'spam' | 'incorrect' | 'abusive' | 'other';
  note: string;
  excerpt: string;
}): Promise<void> {
  const reportId = makeId('crpt');
  const path = `communityReports/${reportId}`;
  try {
    await setDoc(doc(db, 'communityReports', reportId), {
      reporterUid: params.profile.uid,
      reporterName: clamp(params.profile.displayName, 100) || 'Student',
      targetType: params.targetType,
      postId: params.postId,
      replyId: params.replyId ?? '',
      department: params.department,
      reason: params.reason,
      note: clamp(params.note, 500),
      excerpt: clamp(params.excerpt, 300),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function fetchCommunityReportsAdmin() {
  const path = 'communityReports';
  try {
    const snap = await getDocs(query(collection(db, 'communityReports'), limit(100)));
    const rows = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as {
        reporterUid: string;
        reporterName: string;
        targetType: 'post' | 'reply';
        postId: string;
        replyId: string;
        department: DepartmentId;
        reason: 'spam' | 'incorrect' | 'abusive' | 'other';
        note: string;
        excerpt: string;
        createdAt?: { toDate?: () => Date; seconds?: number };
      }),
    }));
    return rows.sort((a, b) => {
      const aSec = a.createdAt?.seconds ?? (a.createdAt?.toDate ? a.createdAt.toDate().getTime() / 1000 : 0);
      const bSec = b.createdAt?.seconds ?? (b.createdAt?.toDate ? b.createdAt.toDate().getTime() / 1000 : 0);
      return bSec - aSec;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function deleteCommunityReportAdmin(reportId: string): Promise<void> {
  const path = `communityReports/${reportId}`;
  try {
    await deleteDoc(doc(db, 'communityReports', reportId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function deleteCommunityPostAdmin(postId: string): Promise<void> {
  const path = `communityPosts/${postId}`;
  try {
    await deleteDoc(doc(db, 'communityPosts', postId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function deleteCommunityReplyAdmin(postId: string, replyId: string): Promise<void> {
  const path = `communityPosts/${postId}/replies/${replyId}`;
  try {
    await deleteDoc(doc(db, 'communityPosts', postId, 'replies', replyId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
