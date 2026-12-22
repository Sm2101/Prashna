import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import type {
  ExamId,
  FeedbackCategory,
  FeedbackReport,
  FeedbackStatus,
  UserProfile,
} from '../types/exam';
import { db, handleFirestoreError, OperationType } from './firebase';

export async function createFeedbackReport(params: {
  profile: UserProfile;
  category: FeedbackCategory;
  exam: ExamId;
  subject: string;
  message: string;
}): Promise<FeedbackReport> {
  const reportId = `rpt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `feedbackReports/${reportId}`;
  const authorName = (params.profile.displayName || 'Student').trim().slice(0, 100) || 'Student';
  const subject = params.subject.trim().slice(0, 120);
  const message = params.message.trim().slice(0, 2000);

  if (subject.length < 2) {
    throw new Error('Please enter a short subject (at least 2 characters).');
  }
  if (message.length < 5) {
    throw new Error('Please describe your feedback or issue (at least 5 characters).');
  }

  const record = {
    authorUid: params.profile.uid,
    authorName,
    category: params.category,
    exam: params.exam,
    subject,
    message,
    status: 'open' as const,
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'feedbackReports', reportId), record);
    return {
      id: reportId,
      authorUid: params.profile.uid,
      authorName,
      category: params.category,
      exam: params.exam,
      subject,
      message,
      status: 'open',
      createdAt: { toDate: () => new Date() },
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function fetchMyFeedbackReports(uid: string): Promise<FeedbackReport[]> {
  const path = 'feedbackReports';
  try {
    const q = query(
      collection(db, 'feedbackReports'),
      where('authorUid', '==', uid),
      limit(30)
    );
    const snap = await getDocs(q);
    const rows = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<FeedbackReport, 'id'>),
    }));
    // Sort client-side by createdAt descending to avoid requiring a composite index
    return rows.sort((a, b) => {
      const aSec = a.createdAt?.seconds ?? (a.createdAt?.toDate ? a.createdAt.toDate().getTime() / 1000 : 0);
      const bSec = b.createdAt?.seconds ?? (b.createdAt?.toDate ? b.createdAt.toDate().getTime() / 1000 : 0);
      return bSec - aSec;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchAllFeedbackReportsAdmin(): Promise<FeedbackReport[]> {
  const path = 'feedbackReports';
  try {
    const snap = await getDocs(query(collection(db, 'feedbackReports'), limit(100)));
    const rows = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<FeedbackReport, 'id'>),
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

export async function updateFeedbackReportAdmin(
  reportId: string,
  status: FeedbackStatus,
  adminReply: string
): Promise<void> {
  const path = `feedbackReports/${reportId}`;
  try {
    await updateDoc(doc(db, 'feedbackReports', reportId), {
      status,
      adminReply: adminReply.trim().slice(0, 1000),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteFeedbackReport(reportId: string): Promise<void> {
  const path = `feedbackReports/${reportId}`;
  try {
    await deleteDoc(doc(db, 'feedbackReports', reportId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
