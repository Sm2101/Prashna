import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MODEL_NAME = 'gemini-helium';
const FAST_MODEL_NAME = 'gemini-3.5-flash-lite';

const OFFICIAL_DOMAINS = [
  'nta.gov.in',
  'nta.nic.in',
  'jeeadv.ac.in',
  'cbse.gov.in',
  'cbseacademic.nic.in',
  'ncert.nic.in',
  'samarth.ac.in',
  'gov.in',
  'nic.in',
  'ac.in',
];

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please check your key in the Settings > Secrets panel.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

const EXAM_NAMES: Record<string, string> = {
  jee_main: 'JEE Main (NTA)',
  jee_advanced: 'JEE Advanced (IIT)',
  neet_ug: 'NEET UG (NTA)',
  cbse_12: 'CBSE Class 12 Board Examination',
  cbse_10: 'CBSE Class 10 Board Examination',
  cuet_ug: 'CUET UG (NTA)',
};

const EXAM_PORTAL_HINTS: Record<string, string> = {
  jee_main: 'site:jeemain.nta.nic.in OR site:nta.gov.in OR JEE Main previous year question papers',
  jee_advanced: 'site:jeeadv.ac.in OR JEE Advanced archive Paper 1 Paper 2 question papers',
  neet_ug: 'site:neet.nta.nic.in OR site:nta.gov.in OR NEET UG previous year question papers',
  cbse_12: 'site:cbse.gov.in OR site:cbseacademic.nic.in Class 12 sample question paper marking scheme',
  cbse_10: 'site:cbse.gov.in OR site:cbseacademic.nic.in Class 10 sample question paper marking scheme',
  cuet_ug: 'site:cuetug.nta.nic.in OR site:nta.gov.in CUET UG previous year question papers',
};

interface ExtractedCitation {
  title: string;
  url: string;
  domain: string;
  isOfficial: boolean;
}

function getSafeDomain(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

function isOfficialDomain(domain: string): boolean {
  const lower = domain.toLowerCase();
  return OFFICIAL_DOMAINS.some((suffix) => lower === suffix || lower.endsWith(`.${suffix}`));
}

function extractUrlCitations(interaction: unknown): ExtractedCitation[] {
  const map = new Map<string, ExtractedCitation>();
  const steps = (interaction as { steps?: Array<Record<string, unknown>> })?.steps ?? [];
  for (const step of steps) {
    if (step.type === 'model_output') {
      const content = (step.content as Array<Record<string, unknown>>) ?? [];
      for (const block of content) {
        if (block.type === 'text') {
          const annotations = (block.annotations as Array<Record<string, unknown>>) ?? [];
          for (const ann of annotations) {
            if (ann.type === 'url_citation' && typeof ann.url === 'string' && ann.url.startsWith('http')) {
              const url = ann.url;
              if (!map.has(url)) {
                const domain = getSafeDomain(url);
                map.set(url, {
                  url,
                  title:
                    typeof ann.title === 'string' && ann.title.trim().length > 0
                      ? ann.title.trim()
                      : domain || 'Official Reference',
                  domain,
                  isOfficial: isOfficialDomain(domain),
                });
              }
            }
          }
        }
      }
    }
  }
  return Array.from(map.values()).sort((a, b) => Number(b.isOfficial) - Number(a.isOfficial));
}

function isAuthOrKeyError(err: unknown): boolean {
  const errObj = err && typeof err === 'object' ? (err as Record<string, unknown>) : null;
  const httpStatus = typeof errObj?.status === 'number' ? errObj.status : 0;
  const raw = err instanceof Error ? err.message : String(err);
  const bodyStr = typeof errObj?.body === 'string' ? errObj.body : '';
  const combined = `${raw} ${bodyStr}`;
  return (
    httpStatus === 403 ||
    combined.includes('API_KEY_INVALID') ||
    combined.includes('API key not valid') ||
    combined.includes('PERMISSION_DENIED') ||
    combined.includes('GEMINI_API_KEY')
  );
}

function formatLogError(err: unknown): string {
  const errObj = err && typeof err === 'object' ? (err as Record<string, unknown>) : null;
  const httpStatus = typeof errObj?.status === 'number' ? errObj.status : 0;
  const bodyStr = typeof errObj?.body === 'string' ? errObj.body : '';
  if (bodyStr) {
    try {
      const parsed = JSON.parse(bodyStr);
      const first = Array.isArray(parsed) ? parsed[0] : parsed;
      const msg = first?.error?.message;
      const reason = first?.error?.details?.[0]?.reason;
      if (msg) return `HTTP ${httpStatus} ${reason ? `(${reason}) ` : ''}${msg}`;
    } catch {
      // fall through
    }
  }
  return err instanceof Error ? err.message : String(err);
}

function mapGeminiError(err: unknown): { status: number; message: string } {
  const errObj = err && typeof err === 'object' ? (err as Record<string, unknown>) : null;
  const httpStatus = typeof errObj?.status === 'number' ? errObj.status : 0;
  const raw = err instanceof Error ? err.message : String(err);
  const bodyStr = typeof errObj?.body === 'string' ? errObj.body : '';
  const combined = `${raw} ${bodyStr}`;

  if (raw.includes('GEMINI_API_KEY')) {
    return { status: 500, message: raw };
  }
  if (httpStatus === 429 || combined.includes('429') || combined.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'The question generator is temporarily rate-limited. Please retry in a few seconds.',
    };
  }
  if (isAuthOrKeyError(err)) {
    return {
      status: 502,
      message: 'Your Gemini API key appears invalid or lacks permission. Please check or select a valid key in Settings > Secrets.',
    };
  }
  if (httpStatus === 400) {
    return {
      status: 400,
      message: 'The question request was rejected by the API. Please check your selected options and try again.',
    };
  }
  return {
    status: 502,
    message: 'Could not reach the question service right now. Please try again.',
  };
}

const generateSchema = z.object({
  exam: z.enum(['jee_main', 'jee_advanced', 'neet_ug', 'cbse_12', 'cbse_10', 'cuet_ug']),
  subject: z.string().max(80).optional().default(''),
  chapter: z.string().max(120).optional().default(''),
  topic: z.string().max(120).optional().default(''),
  questionType: z.enum(['mcq', 'numerical', 'mixed']).default('mixed'),
  sourceMix: z.enum(['all', 'pyq', 'generated']).default('all'),
  difficulty: z.enum(['foundation', 'exam', 'challenge']).default('exam'),
  count: z.number().int().min(1).max(10).default(5),
  focusTopics: z
    .array(
      z.object({
        subject: z.string().max(80),
        chapter: z.string().max(120),
        topic: z.string().max(120),
      })
    )
    .max(6)
    .optional()
    .default([]),
  excludePrompts: z.array(z.string().max(200)).max(20).optional().default([]),
  seedQuery: z.string().max(200).optional().default(''),
  fastStart: z.boolean().optional().default(false),
});

const pyqSearchSchema = z.object({
  exam: z.enum(['jee_main', 'jee_advanced', 'neet_ug', 'cbse_12', 'cbse_10', 'cuet_ug']),
  subject: z.string().max(80).optional().default(''),
  year: z.string().max(20).optional().default(''),
  query: z.string().max(200).optional().default(''),
});

const explainSchema = z.object({
  exam: z.enum(['jee_main', 'jee_advanced', 'neet_ug', 'cbse_12', 'cbse_10', 'cuet_ug']),
  subject: z.string().max(80),
  chapter: z.string().max(120),
  topic: z.string().max(120),
  prompt: z.string().max(4000),
  options: z.array(z.string().max(500)).max(6).optional().default([]),
  correctAnswer: z.string().max(120),
  studentAnswer: z.string().max(120).optional().default(''),
  followUp: z.string().max(500).optional().default(''),
});

function sanitizeQuestionBatch(
  rawItems: unknown[],
  exam: string,
  citations: ExtractedCitation[],
  requestedType: 'mcq' | 'numerical' | 'mixed',
  sourceMix: 'all' | 'pyq' | 'generated'
) {
  const bestCitation = citations.find((c) => c.isOfficial) ?? citations[0];
  return rawItems
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => {
      let questionType: 'mcq' | 'numerical' =
        item.questionType === 'numerical' ? 'numerical' : 'mcq';
      if (requestedType === 'mcq') questionType = 'mcq';
      if (requestedType === 'numerical') questionType = 'numerical';

      const options =
        questionType === 'mcq' && Array.isArray(item.options)
          ? item.options
              .map((o) => String(o ?? '').trim())
              .filter(Boolean)
              .slice(0, 4)
          : [];

      const safeSourceType: 'pyq' | 'generated' =
        sourceMix === 'generated'
          ? 'generated'
          : sourceMix === 'pyq'
          ? 'pyq'
          : item.sourceType === 'pyq'
          ? 'pyq'
          : 'generated';

      const citation =
        safeSourceType === 'pyq'
          ? citations[idx % Math.max(1, citations.length)] ?? bestCitation
          : undefined;

      const correctAnswer = String(item.correctAnswer ?? '').trim();
      if (!correctAnswer) return null;

      return {
        id: `q_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 7)}`,
        exam,
        subject: String(item.subject || 'General').slice(0, 80),
        chapter: String(item.chapter || 'Core Concepts').slice(0, 120),
        topic: String(item.topic || 'Mixed Practice').slice(0, 120),
        questionType,
        sourceType: safeSourceType,
        sourceLabel: (() => {
          const cleaned =
            typeof item.sourceLabel === 'string'
              ? item.sourceLabel
                  .replace(/\s*(?:question\s*type|source\s*type)\s*=\s*["']?[^"')]+["']?/gi, '')
                  .replace(/\s*\(\s*\)/g, '')
                  .replace(/\s{2,}/g, ' ')
                  .trim()
                  .slice(0, 160)
              : '';
          return (
            cleaned ||
            (safeSourceType === 'pyq'
              ? `${EXAM_NAMES[exam] || exam} Archive Reference`
              : 'Adaptive Practice')
          );
        })(),
        difficulty:
          item.difficulty === 'foundation' || item.difficulty === 'challenge'
            ? item.difficulty
            : 'exam',
        prompt: String(item.prompt || '').trim().slice(0, 4000),
        options,
        correctAnswer: correctAnswer.slice(0, 120),
        tolerance:
          questionType === 'numerical' && typeof item.tolerance === 'number' && Number.isFinite(item.tolerance)
            ? Math.max(0, Math.min(item.tolerance, 5))
            : questionType === 'numerical'
            ? 0.05
            : undefined,
        unit: typeof item.unit === 'string' ? item.unit.trim().slice(0, 30) : '',
        hint: String(item.hint || 'Break the problem down using the governing formula or definition.').slice(0, 400),
        explanation: String(item.explanation || '').trim().slice(0, 4000),
        citationUrl: citation?.url ? citation.url.slice(0, 500) : '',
        citationTitle: citation?.title ? citation.title.slice(0, 140) : '',
      };
    })
    .filter((q): q is NonNullable<typeof q> => Boolean(q && q.prompt && (q.questionType === 'numerical' || q.options.length === 4)));
}

const app = express();
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true });
});

app.post('/api/questions/generate', async (req: Request, res: Response) => {
  const parsed = generateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid practice parameters.', details: parsed.error.flatten() });
    return;
  }

  const params = parsed.data;
  try {
    const ai = getAiClient();
    const examLabel = EXAM_NAMES[params.exam] ?? params.exam;

    let groundingNotes = '';
    let citations: ExtractedCitation[] = [];

    if ((params.sourceMix === 'pyq' || params.sourceMix === 'all') && !params.fastStart) {
      try {
        const searchSubject = params.subject || params.focusTopics[0]?.subject || '';
        const searchChapter = params.chapter || params.focusTopics[0]?.chapter || '';
        const searchPrompt = [
          `Find official previous year question paper patterns, recent questions, and official archive references for ${examLabel}`,
          searchSubject ? `subject ${searchSubject}` : '',
          searchChapter ? `chapter ${searchChapter}` : '',
          params.seedQuery ? `topic ${params.seedQuery}` : '',
          `(${EXAM_PORTAL_HINTS[params.exam] || 'official exam papers'})`,
          'Summarize 3-5 representative concepts, formulas, or past-paper question patterns with years if found.',
        ]
          .filter(Boolean)
          .join(' ');

        const searchInteraction = await ai.interactions.create({
          model: MODEL_NAME,
          input: searchPrompt,
          tools: [{ type: 'google_search' }],
          generation_config: { thinking_level: 'low' },
          store: false,
        });

        groundingNotes = (searchInteraction.output_text ?? '').slice(0, 2200);
        citations = extractUrlCitations(searchInteraction);
      } catch (searchErr) {
        if (isAuthOrKeyError(searchErr)) {
          throw searchErr;
        }
        console.warn('PYQ grounding pass skipped:', formatLogError(searchErr));
      }
    }

    const formatInstruction =
      params.questionType === 'mcq'
        ? 'Every question MUST have questionType="mcq" and exactly 4 distinct options (do NOT prefix options with A./B./C./D., just clean text). Set correctAnswer to the EXACT text of the right option.'
        : params.questionType === 'numerical'
        ? 'Every question MUST have questionType="numerical" and options=[] (empty array). Set correctAnswer to a clean numeric string (integer or decimal, e.g., "42" or "3.5") with no units inside correctAnswer; put units in the unit field and an appropriate rounding tolerance (e.g., 0 for integers, 0.05 for decimals).'
        : 'Produce a balanced mix of questionType="mcq" (with exactly 4 clean option strings and correctAnswer matching the exact winning option text) and questionType="numerical" (with options=[], clean numeric string correctAnswer, unit, and tolerance).';

    const sourceInstruction =
      params.sourceMix === 'pyq'
        ? 'Set sourceType="pyq" for every question. Base every question faithfully on authentic previous-year exam concepts/patterns from the exam archive notes below and label sourceLabel with the likely exam & year/shift pattern (e.g., "JEE Main PYQ Pattern · 2023" or "NEET UG Archive Style · 2022"). Never fabricate exact official claim numbers you are unsure of; mark clearly as PYQ Pattern when reconstructed.'
        : params.sourceMix === 'generated'
        ? 'Set sourceType="generated" for every question. Create completely original, exam-grade fresh questions with crisp numeric values and unique problem contexts.'
        : 'Blend authentic PYQ-style questions (sourceType="pyq") and fresh adaptive variations (sourceType="generated").';

    const focusBlock =
      params.focusTopics.length > 0
        ? `Prioritize these specific weak topics:\n${params.focusTopics
            .map((t) => `- ${t.subject} > ${t.chapter} > ${t.topic}`)
            .join('\n')}`
        : [
            params.subject ? `Subject: ${params.subject}` : 'Cover core subjects of the exam fairly.',
            params.chapter ? `Chapter: ${params.chapter}` : '',
            params.topic ? `Topic: ${params.topic}` : '',
            params.seedQuery ? `Specific Focus: ${params.seedQuery}` : '',
          ]
            .filter(Boolean)
            .join('\n');

    const excludeBlock =
      params.excludePrompts.length > 0
        ? `Do NOT repeat or closely paraphrase any of these already-seen stems:\n${params.excludePrompts
            .map((p) => `- ${p}`)
            .join('\n')}`
        : '';

    const systemInstruction = [
      `You are a senior Indian exam paper setter for ${examLabel}.`,
      'Double-check EVERY calculation, sign convention, unit conversion, and answer key BEFORE outputting.',
      'For math/chemistry expressions, ALWAYS wrap LaTeX formulas cleanly inside single $...$ (e.g., $\\frac{a}{b}$, $x^2$, $\\sqrt{3}$, $\\ln 2 = 0.693$) — never emit bare un-delimited backslash commands.',
      'Keep sourceLabel short and student-friendly (e.g., "JEE Main PYQ Pattern · 2023" or "Adaptive Practice") — never include field names like questionType="mcq".',
      'Return strictly valid JSON matching the requested schema.',
    ].join(' ');

    const userPrompt = [
      `Generate exactly ${params.count} distinct ${params.difficulty}-level questions for ${examLabel}.`,
      formatInstruction,
      sourceInstruction,
      focusBlock,
      groundingNotes ? `Grounded web search notes from official portals:\n${groundingNotes}` : '',
      excludeBlock,
      'Each question needs: subject, chapter, topic, questionType, sourceType, sourceLabel, difficulty, prompt, options, correctAnswer, tolerance, unit, hint (concise nudge without giving away the answer), and explanation (clear step-by-step derivation leading exactly to correctAnswer).',
    ]
      .filter(Boolean)
      .join('\n\n');

    const interaction = await ai.interactions.create({
      model: params.fastStart ? FAST_MODEL_NAME : MODEL_NAME,
      input: userPrompt,
      system_instruction: systemInstruction,
      generation_config: { thinking_level: params.fastStart ? 'minimal' : 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            questions: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  subject: { type: 'string' },
                  chapter: { type: 'string' },
                  topic: { type: 'string' },
                  questionType: { type: 'string', enum: ['mcq', 'numerical'] },
                  sourceType: { type: 'string', enum: ['pyq', 'generated'] },
                  sourceLabel: { type: 'string' },
                  difficulty: { type: 'string', enum: ['foundation', 'exam', 'challenge'] },
                  prompt: { type: 'string' },
                  options: { type: 'array', items: { type: 'string' } },
                  correctAnswer: { type: 'string' },
                  tolerance: { type: 'number' },
                  unit: { type: 'string' },
                  hint: { type: 'string' },
                  explanation: { type: 'string' },
                },
                required: [
                  'subject',
                  'chapter',
                  'topic',
                  'questionType',
                  'sourceType',
                  'sourceLabel',
                  'difficulty',
                  'prompt',
                  'options',
                  'correctAnswer',
                  'hint',
                  'explanation',
                ],
              },
            },
          },
          required: ['questions'],
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: 'Empty response received from question generator.' });
      return;
    }

    const parsedJson = JSON.parse(rawText) as { questions?: unknown[] };
    const questions = sanitizeQuestionBatch(
      Array.isArray(parsedJson.questions) ? parsedJson.questions : [],
      params.exam,
      citations,
      params.questionType,
      params.sourceMix
    );

    if (questions.length === 0) {
      res.status(502).json({ error: 'Could not format valid questions. Please retry.' });
      return;
    }

    res.json({ questions, citations });
  } catch (err) {
    console.error('Error generating questions:', formatLogError(err));
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

app.post('/api/pyq/search', async (req: Request, res: Response) => {
  const parsed = pyqSearchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid search parameters.' });
    return;
  }

  const { exam, subject, year, query } = parsed.data;
  try {
    const ai = getAiClient();
    const examLabel = EXAM_NAMES[exam] ?? exam;

    const searchPrompt = [
      `Search official exam archives (${EXAM_PORTAL_HINTS[exam] || 'NTA CBSE official website'}) for ${examLabel}`,
      subject ? `in ${subject}` : '',
      year ? `from year ${year}` : '',
      query ? `specifically about "${query}"` : 'previous years question papers, official sample papers, and marking scheme details.',
      'Provide a clear, structured plain-text study summary covering: (1) Official portals where students can download the papers & answer keys, (2) Exam format / weightage & marking scheme notes, and (3) High-frequency chapters & question patterns to practice immediately. Cite official pages directly.',
    ]
      .filter(Boolean)
      .join(' ');

    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      input: searchPrompt,
      tools: [{ type: 'google_search' }],
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    const summary = interaction.output_text?.trim() ?? '';
    const sources = extractUrlCitations(interaction);

    let suggestedChapters: Array<{ subject: string; chapter: string; topic: string; reason: string }> = [];
    if (summary) {
      try {
        const suggestInteraction = await ai.interactions.create({
          model: MODEL_NAME,
          input: `Based on this ${examLabel} PYQ search summary, extract 4 concrete high-yield chapters/topics a student should drill next:\n\n${summary.slice(0, 2000)}`,
          generation_config: { thinking_level: 'minimal' },
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                items: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      subject: { type: 'string' },
                      chapter: { type: 'string' },
                      topic: { type: 'string' },
                      reason: { type: 'string' },
                    },
                    required: ['subject', 'chapter', 'topic', 'reason'],
                  },
                },
              },
              required: ['items'],
            },
          },
        });
        const suggestParsed = JSON.parse(suggestInteraction.output_text?.trim() || '{"items":[]}');
        if (Array.isArray(suggestParsed.items)) {
          suggestedChapters = suggestParsed.items.slice(0, 4);
        }
      } catch {
        suggestedChapters = [];
      }
    }

    res.json({
      summary,
      exam,
      subject,
      year,
      sources,
      suggestedChapters,
    });
  } catch (err) {
    console.error('Error searching PYQs:', formatLogError(err));
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

app.post('/api/questions/explain', async (req: Request, res: Response) => {
  const parsed = explainSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid explanation request.' });
    return;
  }

  const data = parsed.data;
  try {
    const ai = getAiClient();
    const examLabel = EXAM_NAMES[data.exam] ?? data.exam;
    const promptText = [
      `Exam: ${examLabel} · ${data.subject} · ${data.chapter} (${data.topic})`,
      `Question: ${data.prompt}`,
      data.options.length > 0 ? `Options: ${data.options.join(' | ')}` : 'Type: Numerical Value',
      `Correct Answer: ${data.correctAnswer}`,
      data.studentAnswer ? `Student's Answer: ${data.studentAnswer}` : '',
      data.followUp
        ? `Student's Question: ${data.followUp}`
        : 'Explain the underlying concept clearly, show the fastest exam-hall method, and highlight the single most common trap students fall into on this question.',
      'Use clean plain-text Unicode math/chemistry symbols (no raw LaTeX). Keep it concise and focused (max 220 words).',
    ]
      .filter(Boolean)
      .join('\n');

    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      input: promptText,
      system_instruction: 'You are a calm, clear Indian exam mentor helping a student master JEE, NEET, CBSE, and CUET concepts.',
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    res.json({ explanation: interaction.output_text?.trim() ?? 'No explanation returned.' });
  } catch (err) {
    console.error('Error explaining question:', formatLogError(err));
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

const cbtSectionSchema = z.object({
  exam: z.enum(['jee_main', 'jee_advanced', 'neet_ug', 'cbse_12', 'cbse_10', 'cuet_ug']),
  year: z.number().int().min(2015).max(2026),
  shiftLabel: z.string().max(120),
  presetId: z.string().max(80),
  sectionId: z.string().max(60),
  sectionLabel: z.string().max(60),
  subject: z.string().max(80),
  count: z.number().int().min(1).max(20),
  includeNumerical: z.boolean().default(false),
  fast: z.boolean().optional().default(false),
});

interface CachedCbtEntry {
  createdAt: number;
  questions: ReturnType<typeof sanitizeQuestionBatch>;
  citations: ExtractedCitation[];
}

const CBT_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const cbtSectionCache = new Map<string, CachedCbtEntry>();
const cbtGroundingCache = new Map<string, { createdAt: number; notes: string; citations: ExtractedCitation[] }>();

function pruneCache<T extends { createdAt: number }>(map: Map<string, T>, maxSize: number) {
  const now = Date.now();
  for (const [k, v] of map.entries()) {
    if (now - v.createdAt > CBT_CACHE_TTL_MS) map.delete(k);
  }
  while (map.size > maxSize) {
    const firstKey = map.keys().next().value;
    if (!firstKey) break;
    map.delete(firstKey);
  }
}

app.post('/api/cbt/section', async (req: Request, res: Response) => {
  const parsed = cbtSectionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid CBT paper parameters.', details: parsed.error.flatten() });
    return;
  }

  const params = parsed.data;
  const cacheKey = `${params.presetId}|${params.sectionId}|${params.count}`;
  const cached = cbtSectionCache.get(cacheKey);
  if (cached && Date.now() - cached.createdAt < CBT_CACHE_TTL_MS && cached.questions.length > 0) {
    res.json({
      questions: cached.questions,
      citations: cached.citations,
      cached: true,
    });
    return;
  }

  try {
    const ai = getAiClient();
    const examLabel = EXAM_NAMES[params.exam] ?? params.exam;

    // Grounded web lookup once per (presetId, sectionId) — cached across all students!
    const groundKey = `${params.presetId}|${params.sectionId}`;
    let groundingNotes = '';
    let citations: ExtractedCitation[] = [];
    const cachedGround = cbtGroundingCache.get(groundKey);
    if (cachedGround && Date.now() - cachedGround.createdAt < CBT_CACHE_TTL_MS) {
      groundingNotes = cachedGround.notes;
      citations = cachedGround.citations;
    } else if (!params.fast) {
      try {
        const searchPrompt = [
          `Search official previous year question paper records for ${examLabel} ${params.year} (${params.shiftLabel})`,
          `section ${params.sectionLabel} (${params.subject})`,
          `(${EXAM_PORTAL_HINTS[params.exam] || 'official NTA IIT CBSE archive'}).`,
          'List 4-6 real topics, exact question concepts, numerical types, or recalled question patterns asked in that year and section.',
        ].join(' ');
        const searchInteraction = await ai.interactions.create({
          model: MODEL_NAME,
          input: searchPrompt,
          tools: [{ type: 'google_search' }],
          generation_config: { thinking_level: 'low' },
          store: false,
        });
        groundingNotes = (searchInteraction.output_text ?? '').slice(0, 2200);
        citations = extractUrlCitations(searchInteraction);
        pruneCache(cbtGroundingCache, 180);
        cbtGroundingCache.set(groundKey, { createdAt: Date.now(), notes: groundingNotes, citations });
      } catch (searchErr) {
        if (isAuthOrKeyError(searchErr)) throw searchErr;
        console.warn('CBT grounding skipped:', formatLogError(searchErr));
      }
    }

    const numCount = params.includeNumerical ? Math.min(3, Math.max(1, Math.round(params.count * 0.25))) : 0;
    const mcqCount = params.count - numCount;
    const typeRule =
      numCount > 0
        ? `Include ${mcqCount} single-choice MCQ questions (questionType="mcq" with exactly 4 distinct options, NO A./B./C./D. prefixes, correctAnswer matching the exact winning option text) followed by ${numCount} numerical value questions (questionType="numerical", options=[], clean numeric string correctAnswer, unit, tolerance).`
        : `Every question MUST be single-choice MCQ (questionType="mcq" with exactly 4 distinct options, NO A./B./C./D. prefixes, correctAnswer matching the exact winning option text).`;

    const branchNote =
      params.sectionId === 'botany'
        ? 'Focus strictly on Botany (plant biology, plant physiology, genetics, ecology, biotechnology).'
        : params.sectionId === 'zoology'
        ? 'Focus strictly on Zoology (human physiology, animal kingdom, reproduction, health, evolution).'
        : `Focus strictly on ${params.subject}.`;

    const systemInstruction = [
      `You are assembling an authentic ${examLabel} ${params.year} (${params.shiftLabel}) Computer-Based Test section: ${params.sectionLabel}.`,
      branchNote,
      'Match the exact difficulty, syllabus weightage, and style of that year\'s official paper.',
      'Double-check EVERY calculation, sign, unit, and answer key BEFORE outputting.',
      'Wrap all math/chemistry expressions cleanly inside single $...$ (e.g., $\\frac{a}{b}$, $x^2$, $\\sqrt{3}$) — never output bare un-delimited LaTeX.',
      `Set sourceType="pyq" and sourceLabel="${examLabel} ${params.year} · ${params.sectionLabel}".`,
      'Return strictly valid JSON.',
    ].join(' ');

    const userPrompt = [
      `Produce exactly ${params.count} distinct exam-hall questions for ${examLabel} ${params.year} (${params.shiftLabel}) — Section: ${params.sectionLabel}.`,
      typeRule,
      groundingNotes ? `Reference notes from web search on ${params.year} paper:\n${groundingNotes}` : '',
      'Each question requires: subject, chapter, topic, questionType, sourceType, sourceLabel, difficulty, prompt, options, correctAnswer, tolerance, unit, hint, explanation.',
    ]
      .filter(Boolean)
      .join('\n\n');

    const interaction = await ai.interactions.create({
      model: params.fast ? FAST_MODEL_NAME : MODEL_NAME,
      input: userPrompt,
      system_instruction: systemInstruction,
      generation_config: { thinking_level: params.fast ? 'minimal' : 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            questions: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  subject: { type: 'string' },
                  chapter: { type: 'string' },
                  topic: { type: 'string' },
                  questionType: { type: 'string', enum: ['mcq', 'numerical'] },
                  sourceType: { type: 'string', enum: ['pyq', 'generated'] },
                  sourceLabel: { type: 'string' },
                  difficulty: { type: 'string', enum: ['foundation', 'exam', 'challenge'] },
                  prompt: { type: 'string' },
                  options: { type: 'array', items: { type: 'string' } },
                  correctAnswer: { type: 'string' },
                  tolerance: { type: 'number' },
                  unit: { type: 'string' },
                  hint: { type: 'string' },
                  explanation: { type: 'string' },
                },
                required: [
                  'subject',
                  'chapter',
                  'topic',
                  'questionType',
                  'sourceType',
                  'sourceLabel',
                  'difficulty',
                  'prompt',
                  'options',
                  'correctAnswer',
                  'hint',
                  'explanation',
                ],
              },
            },
          },
          required: ['questions'],
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: 'Empty response received while loading CBT section.' });
      return;
    }

    const parsedJson = JSON.parse(rawText) as { questions?: unknown[] };
    const requestedFormat = numCount > 0 ? 'mixed' : 'mcq';
    const questions = sanitizeQuestionBatch(
      Array.isArray(parsedJson.questions) ? parsedJson.questions : [],
      params.exam,
      citations,
      requestedFormat,
      'pyq'
    ).map((q) => ({
      ...q,
      subject: params.subject,
      sourceLabel: `${examLabel.replace(/\s*\([^)]+\)/g, '')} ${params.year} · ${params.sectionLabel}`,
    }));

    if (questions.length === 0) {
      res.status(502).json({ error: 'Could not prepare questions for this section. Please retry.' });
      return;
    }

    pruneCache(cbtSectionCache, 200);
    cbtSectionCache.set(cacheKey, { createdAt: Date.now(), questions, citations });

    res.json({ questions, citations, cached: false });
  } catch (err) {
    console.error('Error building CBT section:', formatLogError(err));
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

async function startServer() {
  // Always serve Android Digital Asset Links directly (Express ignores dotfiles by default)
  app.get('/.well-known/assetlinks.json', (_req: Request, res: Response) => {
    const prodFile = path.resolve(__dirname, 'dist', '.well-known', 'assetlinks.json');
    const pubFile = path.resolve(__dirname, 'public', '.well-known', 'assetlinks.json');
    const targetFile = fs.existsSync(prodFile) ? prodFile : pubFile;
    if (fs.existsSync(targetFile)) {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(targetFile);
    } else {
      res.status(404).json([]);
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.webmanifest')) {
            res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          } else if (filePath.endsWith('.apk')) {
            res.setHeader('Content-Type', 'application/vnd.android.package-archive');
            res.setHeader('Content-Disposition', 'attachment; filename="Prashna.apk"');
          } else if (
            filePath.endsWith('sw.js') ||
            filePath.endsWith('registerSW.js') ||
            /workbox-.*\.js$/.test(filePath) ||
            filePath.endsWith('index.html')
          ) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          }
        },
      })
    );
    app.get(/^(?!\/api\/).*/, (req: Request, res: Response) => {
      if (/\.(?:js|mjs|css|png|jpg|jpeg|svg|ico|json|webmanifest|map|woff2?|apk)$/i.test(req.path)) {
        res.status(404).send('Asset not found.');
        return;
      }
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Prashna server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
