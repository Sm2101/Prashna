import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { db } from './firebase';
import type { ExamId, GeneratedQuestion } from '../types/exam';

const MAX_CHUNK_ITEMS = 10;
const MAX_CHUNK_JSON_CHARS = 420000;

function safeId(raw: string, maxLen = 120): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return (cleaned.slice(0, maxLen) || 'item').replace(/_+$/, '') || 'item';
}

export interface PaperBankMetaInput {
  paperId: string;
  exam: ExamId;
  year: number;
  shiftLabel: string;
  totalQuestions: number;
  subjects: string[];
}

/**
 * Returns the set of paperIds already cached in the shared cloud directory.
 * Capped to 100 reads so the Tests Hub stays fast and quota-friendly.
 */
export async function listCloudPaperIds(): Promise<Set<string>> {
  try {
    const snap = await getDocs(query(collection(db, 'paperBank'), limit(100)));
    const ids = new Set<string>();
    snap.forEach((docSnap) => ids.add(docSnap.id));
    return ids;
  } catch {
    return new Set<string>();
  }
}

/**
 * Loads a cached section directly from the shared Firestore paperBank directory.
 * Returns null if the section is missing or incomplete so the caller can fetch fresh.
 */
export async function fetchPaperSectionFromCloud(
  paperIdRaw: string,
  sectionIdRaw: string,
  expectedMinCount = 1
): Promise<GeneratedQuestion[] | null> {
  const paperId = safeId(paperIdRaw);
  const sectionId = safeId(sectionIdRaw);
  try {
    const sectionRef = doc(db, 'paperBank', paperId, 'sections', sectionId);
    const sectionSnap = await getDoc(sectionRef);
    if (!sectionSnap.exists()) return null;

    const chunksSnap = await getDocs(
      query(
        collection(db, 'paperBank', paperId, 'sections', sectionId, 'chunks'),
        orderBy('chunkIndex', 'asc'),
        limit(20)
      )
    );
    if (chunksSnap.empty) return null;

    const questions: GeneratedQuestion[] = [];
    chunksSnap.forEach((chunkDoc) => {
      const data = chunkDoc.data() as { questionsJson?: string };
      if (!data.questionsJson) return;
      try {
        const parsed = JSON.parse(data.questionsJson) as unknown;
        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            if (item && typeof item === 'object') {
              questions.push(item as GeneratedQuestion);
            }
          }
        }
      } catch {
        // skip corrupted chunk
      }
    });

    if (questions.length < Math.max(1, expectedMinCount)) {
      return null;
    }
    return questions;
  } catch {
    return null;
  }
}

/**
 * Splits a section's questions into compact JSON chunks (<= 10 questions & < 420 KB each)
 * and persists them into the shared Firestore paperBank directory for instant future loads.
 * Fails silently so network/permission errors never interrupt a student's active exam.
 */
export async function savePaperSectionToCloud(params: {
  uid: string;
  meta: PaperBankMetaInput;
  sectionId: string;
  sectionLabel: string;
  subject: string;
  questions: GeneratedQuestion[];
}): Promise<boolean> {
  const { uid, meta, sectionLabel, subject, questions } = params;
  if (!uid || questions.length === 0) return false;

  const paperId = safeId(meta.paperId);
  const sectionId = safeId(params.sectionId);

  // Build bounded chunks respecting both item count and Firestore doc size limit
  const chunks: GeneratedQuestion[][] = [];
  let bucket: GeneratedQuestion[] = [];
  for (const q of questions) {
    const candidate = [...bucket, q];
    const encoded = JSON.stringify(candidate);
    if (
      bucket.length >= MAX_CHUNK_ITEMS ||
      (bucket.length > 0 && encoded.length > MAX_CHUNK_JSON_CHARS)
    ) {
      chunks.push(bucket);
      bucket = [q];
    } else {
      bucket = candidate;
    }
  }
  if (bucket.length > 0) chunks.push(bucket);

  try {
    // Only create metadata if absent (verified students can create, never overwrite)
    const paperRef = doc(db, 'paperBank', paperId);
    const paperSnap = await getDoc(paperRef);
    if (!paperSnap.exists()) {
      await setDoc(paperRef, {
        paperId,
        exam: meta.exam,
        year: Math.max(2000, Math.min(2035, Math.round(meta.year))),
        shiftLabel: meta.shiftLabel.trim().slice(0, 120) || paperId,
        totalQuestions: Math.max(1, Math.min(250, Math.round(meta.totalQuestions))),
        subjects: meta.subjects.slice(0, 12).map((s) => s.trim().slice(0, 60)),
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const sectionRef = doc(db, 'paperBank', paperId, 'sections', sectionId);
    const sectionSnap = await getDoc(sectionRef);
    if (sectionSnap.exists()) {
      return true;
    }

    for (let i = 0; i < chunks.length; i++) {
      const encoded = JSON.stringify(chunks[i]);
      if (encoded.length > MAX_CHUNK_JSON_CHARS) continue;
      const chunkId = `chunk_${String(i).padStart(2, '0')}`;
      await setDoc(doc(db, 'paperBank', paperId, 'sections', sectionId, 'chunks', chunkId), {
        paperId,
        sectionId,
        chunkIndex: i,
        questionCount: chunks[i].length,
        questionsJson: encoded,
        createdBy: uid,
        createdAt: serverTimestamp(),
      });
    }

    await setDoc(sectionRef, {
      paperId,
      sectionId,
      label: sectionLabel.trim().slice(0, 80) || subject,
      subject: subject.trim().slice(0, 80) || sectionLabel,
      questionCount: questions.length,
      chunkCount: chunks.length,
      createdBy: uid,
      createdAt: serverTimestamp(),
    });
    return true;
  } catch {
    return false;
  }
}
