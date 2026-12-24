import type {
  CitationSource,
  ExamId,
  GeneratedQuestion,
  PracticeConfig,
  PyqSearchResult,
} from '../types/exam';

export async function generateQuestionBatch(
  config: PracticeConfig,
  count: number,
  excludePrompts: string[] = [],
  fastStart = false
): Promise<{ questions: GeneratedQuestion[]; citations: CitationSource[] }> {
  const res = await fetch('/api/questions/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      exam: config.exam,
      subject: config.subject,
      chapter: config.chapter,
      topic: config.topic,
      subjects: (config.subjects ?? []).slice(0, 8),
      chapters: (config.chapters ?? []).slice(0, 30),
      topics: (config.topics ?? []).slice(0, 40),
      questionType: config.questionType,
      sourceMix: config.sourceMix,
      difficulty: config.difficulty,
      count,
      focusTopics: (config.focusTopics ?? []).slice(0, 6),
      excludePrompts: excludePrompts.slice(-15).map((p) => p.slice(0, 180)),
      seedQuery: config.seedQuery ?? '',
      fastStart,
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Could not generate practice questions. Please try again.');
  }
  return {
    questions: data.questions as GeneratedQuestion[],
    citations: (data.citations ?? []) as CitationSource[],
  };
}

export async function searchOfficialPyqs(params: {
  exam: ExamId;
  subject: string;
  year: string;
  query: string;
}): Promise<PyqSearchResult> {
  const res = await fetch('/api/pyq/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Could not search official PYQ archives right now.');
  }
  return data as PyqSearchResult;
}

export async function requestConceptExplanation(params: {
  exam: ExamId;
  subject: string;
  chapter: string;
  topic: string;
  prompt: string;
  options: string[];
  correctAnswer: string;
  studentAnswer: string;
  followUp?: string;
}): Promise<string> {
  const res = await fetch('/api/questions/explain', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Could not fetch concept walkthrough.');
  }
  return String(data.explanation ?? '');
}

export async function fetchCbtSection(params: {
  exam: ExamId;
  year: number;
  shiftLabel: string;
  presetId: string;
  sectionId: string;
  sectionLabel: string;
  subject: string;
  count: number;
  mcqCount?: number;
  numericalCount?: number;
  includeNumerical: boolean;
  fast?: boolean;
}): Promise<{ questions: GeneratedQuestion[]; citations: CitationSource[]; cached: boolean }> {
  const res = await fetch('/api/cbt/section', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Could not load ${params.sectionLabel} section.`);
  }
  return {
    questions: (data.questions ?? []) as GeneratedQuestion[],
    citations: (data.citations ?? []) as CitationSource[],
    cached: Boolean(data.cached),
  };
}

