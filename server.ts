import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import {
  cleanLatexForSvgText,
  cleanSvgTextNodes,
  maybeUpgradeDiagramFromPrompt,
  renderDiagramFromSpec,
} from './serverDiagrams.ts';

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

let heliumCooldownUntil = 0;
const HELIUM_COOLDOWN_DEFAULT_MS = 15 * 60 * 1000;
const HELIUM_COOLDOWN_MAX_MS = 60 * 60 * 1000;

function isRateLimitError(err: unknown): boolean {
  const errObj = err && typeof err === 'object' ? (err as Record<string, unknown>) : null;
  const httpStatus = typeof errObj?.status === 'number' ? errObj.status : 0;
  const raw = err instanceof Error ? err.message : String(err);
  const bodyStr = typeof errObj?.body === 'string' ? errObj.body : '';
  const combined = `${raw} ${bodyStr}`;
  return (
    httpStatus === 429 ||
    combined.includes('429') ||
    combined.includes('RESOURCE_EXHAUSTED') ||
    combined.includes('Rate limit exceeded')
  );
}

function parseRetryDelayMs(err: unknown): number | null {
  const raw = formatLogError(err);
  const match = raw.match(/retry in\s+(?:(\d+)h)?(?:(\d+)m)?(?:(\d+(?:\.\d+)?)s)?/i);
  if (!match) return null;
  const hours = Number(match[1] || 0);
  const minutes = Number(match[2] || 0);
  const seconds = Number(match[3] || 0);
  const totalMs = (hours * 3600 + minutes * 60 + seconds) * 1000;
  return totalMs > 0 ? totalMs : null;
}

function extractRetryHint(err: unknown): string | null {
  const raw = formatLogError(err);
  const match = raw.match(/retry in\s+([0-9]+(?:\.[0-9]+)?[hms](?:\s*[0-9]+(?:\.[0-9]+)?[ms])*)/i);
  return match ? match[1].trim() : null;
}

function isHeliumAvailable(): boolean {
  return Date.now() >= heliumCooldownUntil;
}

function markHeliumRateLimited(err: unknown) {
  const retryMs = parseRetryDelayMs(err) ?? HELIUM_COOLDOWN_DEFAULT_MS;
  const boundedMs = Math.min(Math.max(retryMs, 60_000), HELIUM_COOLDOWN_MAX_MS);
  heliumCooldownUntil = Math.max(heliumCooldownUntil, Date.now() + boundedMs);
}

type ModelInteractionParams = Extract<
  Parameters<GoogleGenAI['interactions']['create']>[0],
  { model: string }
> & { stream?: false };

type NonStreamInteractionResult = Exclude<
  Awaited<ReturnType<GoogleGenAI['interactions']['create']>>,
  AsyncIterable<unknown>
>;

function withFallbackModel(params: ModelInteractionParams): ModelInteractionParams {
  const requested =
    params.generation_config && 'thinking_level' in params.generation_config
      ? params.generation_config.thinking_level
      : undefined;
  // Never strip reasoning to 'minimal' for math/physics questions or explanations — keep at least 'low'
  const fallbackThinking = requested === 'minimal' ? ('minimal' as const) : ('low' as const);
  const nextGenConfig =
    params.generation_config && 'thinking_level' in params.generation_config
      ? { ...params.generation_config, thinking_level: fallbackThinking }
      : params.generation_config;
  return {
    ...params,
    model: FAST_MODEL_NAME,
    stream: false,
    ...(nextGenConfig ? { generation_config: nextGenConfig } : {}),
  };
}

async function createInteractionWithFallback(
  ai: GoogleGenAI,
  params: ModelInteractionParams
): Promise<NonStreamInteractionResult> {
  const wantsHelium = params.model === MODEL_NAME;
  if (wantsHelium && !isHeliumAvailable()) {
    return (await ai.interactions.create(
      withFallbackModel(params)
    )) as NonStreamInteractionResult;
  }

  try {
    return (await ai.interactions.create({
      ...params,
      stream: false,
    })) as NonStreamInteractionResult;
  } catch (err) {
    if (wantsHelium && isRateLimitError(err)) {
      markHeliumRateLimited(err);
      console.warn(
        `Model ${MODEL_NAME} rate-limited; falling back to ${FAST_MODEL_NAME}:`,
        formatLogError(err)
      );
      return (await ai.interactions.create(
        withFallbackModel(params)
      )) as NonStreamInteractionResult;
    }
    throw err;
  }
}

function mapGeminiError(err: unknown): { status: number; message: string } {
  const errObj = err && typeof err === 'object' ? (err as Record<string, unknown>) : null;
  const httpStatus = typeof errObj?.status === 'number' ? errObj.status : 0;
  const raw = err instanceof Error ? err.message : String(err);

  if (raw.includes('GEMINI_API_KEY')) {
    return { status: 500, message: raw };
  }
  if (isRateLimitError(err)) {
    const retryHint = extractRetryHint(err);
    return {
      status: 429,
      message: retryHint
        ? `Free Tier daily quota reached (retry in ${retryHint}). Upgrading to a billing-enabled API key in Settings > Secrets lifts this limit.`
        : 'Free Tier quota reached for question generation right now. Please retry shortly, or select a billing-enabled API key in Settings > Secrets to lift the limit.',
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
  subjects: z.array(z.string().max(80)).max(8).optional().default([]),
  chapters: z.array(z.string().max(120)).max(30).optional().default([]),
  topics: z.array(z.string().max(120)).max(40).optional().default([]),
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

const ALLOWED_DIAGRAM_KINDS = new Set([
  'graph',
  'physics',
  'optics',
  'circuit',
  'geometry',
  'chemistry',
  'biology',
]);

const DIAGRAM_TEMPLATES = [
  'meter_bridge',
  'wheatstone_bridge',
  'circuit_loop',
  'projectile',
  'inclined_plane',
  'pulley_system',
  'ray_optics',
  'prism_optics',
  'graph_plot',
  'alkene_isomer',
  'benzene_ring',
  'triangle_geometry',
] as const;

const diagramSpecSchema = {
  type: 'object',
  properties: {
    template: { type: 'string', enum: [...DIAGRAM_TEMPLATES] },
    caption: { type: 'string' },
    leftLabel: { type: 'string' },
    rightLabel: { type: 'string' },
    shuntLabel: { type: 'string' },
    nullPointCm: { type: 'number' },
    shiftedNullPointCm: { type: 'number' },
    r1: { type: 'string' },
    r2: { type: 'string' },
    r3: { type: 'string' },
    r4: { type: 'string' },
    batteryLabel: { type: 'string' },
    currentLabel: { type: 'string' },
    components: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          type: {
            type: 'string',
            enum: ['resistor', 'capacitor', 'inductor', 'battery', 'switch', 'ammeter', 'voltmeter'],
          },
          label: { type: 'string' },
        },
        required: ['type'],
      },
    },
    speedLabel: { type: 'string' },
    angleDeg: { type: 'number' },
    rangeLabel: { type: 'string' },
    heightLabel: { type: 'string' },
    massLabel: { type: 'string' },
    showFriction: { type: 'boolean' },
    frictionLabel: { type: 'string' },
    appliedForceLabel: { type: 'string' },
    leftMass: { type: 'string' },
    rightMass: { type: 'string' },
    showTension: { type: 'boolean' },
    lensType: {
      type: 'string',
      enum: ['convex_lens', 'concave_lens', 'concave_mirror', 'convex_mirror'],
    },
    focalLabel: { type: 'string' },
    objectBeyond2F: { type: 'boolean' },
    apexAngleLabel: { type: 'string' },
    incidentAngleLabel: { type: 'string' },
    emergentAngleLabel: { type: 'string' },
    deviationLabel: { type: 'string' },
    xLabel: { type: 'string' },
    yLabel: { type: 'string' },
    xMin: { type: 'number' },
    xMax: { type: 'number' },
    yMin: { type: 'number' },
    yMax: { type: 'number' },
    series: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          label: { type: 'string' },
          color: { type: 'string' },
          dashed: { type: 'boolean' },
          fillArea: { type: 'boolean' },
          points: {
            type: 'array',
            items: { type: 'array', items: { type: 'number' } },
          },
        },
        required: ['points'],
      },
    },
    annotations: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          x: { type: 'number' },
          y: { type: 'number' },
          label: { type: 'string' },
          dashedToAxes: { type: 'boolean' },
        },
        required: ['x', 'y', 'label'],
      },
    },
    gTopLeft: { type: 'string' },
    gBottomLeft: { type: 'string' },
    gTopRight: { type: 'string' },
    gBottomRight: { type: 'string' },
    isomerLabel: { type: 'string' },
    substituents: {
      type: 'object',
      properties: {
        '1': { type: 'string' },
        '2': { type: 'string' },
        '3': { type: 'string' },
        '4': { type: 'string' },
        '5': { type: 'string' },
        '6': { type: 'string' },
      },
    },
    kekule: { type: 'boolean' },
    labels: { type: 'array', items: { type: 'string' } },
    sideLabels: { type: 'array', items: { type: 'string' } },
    angleLabels: { type: 'array', items: { type: 'string' } },
    rightAngleAt: { type: 'number' },
  },
  required: ['template'],
};

const DIAGRAM_SPEC_GUIDE = [
  'DIAGRAMS (STRICT TEXTBOOK QUALITY):',
  'For ANY standard figure, DO NOT hand-write SVG coordinates! Instead return `diagramSpec` using one of these crisp textbook templates:',
  '- meter_bridge: { template, caption, leftLabel, rightLabel, shuntLabel?, nullPointCm, shiftedNullPointCm? }',
  '- wheatstone_bridge: { template, caption, r1, r2, r3, r4, batteryLabel }',
  '- circuit_loop: { template, caption, components:[{type,label}], batteryLabel, currentLabel? }',
  '- projectile: { template, caption, speedLabel, angleDeg, rangeLabel, heightLabel }',
  '- inclined_plane: { template, caption, angleDeg, massLabel, showFriction?, frictionLabel?, appliedForceLabel? }',
  '- pulley_system: { template, caption, leftMass, rightMass, showTension }',
  '- ray_optics: { template, caption, lensType, focalLabel, objectBeyond2F }',
  '- prism_optics: { template, caption, apexAngleLabel, incidentAngleLabel, emergentAngleLabel, deviationLabel }',
  '- graph_plot: { template, caption, xLabel, yLabel, xMin, xMax, yMin, yMax, series:[{points:[[x,y],...], color?, dashed?, fillArea?}], annotations?:[{x,y,label,dashedToAxes?}] }',
  '- alkene_isomer: { template, caption, gTopLeft, gBottomLeft, gTopRight, gBottomRight, isomerLabel }',
  '- benzene_ring: { template, caption, substituents:{"1":"OH",...}, kekule? }',
  '- triangle_geometry: { template, caption, labels:[A,B,C], sideLabels:[BC,CA,AB], angleLabels:[A,B,C], rightAngleAt? }',
  'Only use raw `diagram.svg` when a figure genuinely cannot fit any template above. Inside ANY SVG `<text>` or `diagramSpec` label, NEVER put LaTeX delimiters (`$...$`, `\\text{}`, `\\Omega`) — use plain Unicode symbols (`40 cm`, `12 Ω`, `θ`, `CH₃`, `m₁`). NEVER write "as shown in the figure" unless you provide `diagramSpec` or `diagram.svg`.',
].join(' ');

function sanitizeSvgDiagram(raw: unknown): {
  svg: string;
  caption?: string;
  kind?: 'graph' | 'physics' | 'optics' | 'circuit' | 'geometry' | 'chemistry' | 'biology';
} | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  const rawSvg = typeof obj.svg === 'string' ? obj.svg.trim() : '';
  if (!rawSvg || rawSvg.length > 20000) return undefined;
  if (!/<svg[\s>]/i.test(rawSvg) || !/<\/svg>/i.test(rawSvg)) return undefined;

  // Strip dangerous elements & attributes defensively on the server too
  let cleaned = rawSvg
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/<(iframe|object|embed|image|use|animate|set|feImage)\b[^>]*\/?>/gi, '')
    .replace(/\s+on[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\s+(?:xlink:)?href\s*=\s*("\s*(?!#)[^"]*"|'\s*(?!#)[^']*')/gi, '')
    .replace(/javascript\s*:/gi, '')
    .replace(/vbscript\s*:/gi, '')
    .replace(/data\s*:/gi, '');

  const match = cleaned.match(/<svg[\s\S]*<\/svg>/i);
  if (!match) return undefined;
  cleaned = match[0];

  if (!/viewBox\s*=/i.test(cleaned)) {
    cleaned = cleaned.replace(/<svg/i, '<svg viewBox="0 0 420 250"');
  }

  // Convert any raw LaTeX inside SVG <text>/<tspan> into crisp Unicode
  cleaned = cleanSvgTextNodes(cleaned);

  // Reject ultra-sparse broken freehand SVGs (fewer than 3 drawing primitives)
  const primitiveMatches = cleaned.match(/<(path|line|circle|ellipse|polygon|polyline)\b/gi) ?? [];
  const rectMatches = cleaned.match(/<rect\b/gi) ?? [];
  if (primitiveMatches.length + Math.max(0, rectMatches.length - 1) < 3) {
    return undefined;
  }

  const caption =
    typeof obj.caption === 'string' && obj.caption.trim().length > 0
      ? cleanLatexForSvgText(obj.caption.trim()).slice(0, 180)
      : undefined;
  const rawKind = typeof obj.kind === 'string' ? obj.kind.trim().toLowerCase() : '';
  const kind = ALLOWED_DIAGRAM_KINDS.has(rawKind)
    ? (rawKind as 'graph' | 'physics' | 'optics' | 'circuit' | 'geometry' | 'chemistry' | 'biology')
    : undefined;

  return { svg: cleaned, ...(caption ? { caption } : {}), ...(kind ? { kind } : {}) };
}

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
        diagram: (() => {
          const promptText = String(item.prompt || '');
          const rawCaption =
            item.diagramSpec && typeof item.diagramSpec === 'object'
              ? String((item.diagramSpec as Record<string, unknown>).caption || '')
              : item.diagram && typeof item.diagram === 'object'
              ? String((item.diagram as Record<string, unknown>).caption || '')
              : '';
          return (
            renderDiagramFromSpec(item.diagramSpec) ??
            maybeUpgradeDiagramFromPrompt(promptText, rawCaption || undefined) ??
            sanitizeSvgDiagram(item.diagram)
          );
        })(),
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

    if ((params.sourceMix === 'pyq' || params.sourceMix === 'all') && !params.fastStart && isHeliumAvailable()) {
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
        if (isRateLimitError(searchErr)) {
          markHeliumRateLimited(searchErr);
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

    const subjectList =
      params.subjects.length > 0 ? params.subjects : params.subject ? [params.subject] : [];
    const chapterList =
      params.chapters.length > 0 ? params.chapters : params.chapter ? [params.chapter] : [];
    const topicList =
      params.topics.length > 0 ? params.topics : params.topic ? [params.topic] : [];

    const focusBlock =
      params.focusTopics.length > 0
        ? `Prioritize these specific weak topics:\n${params.focusTopics
            .map((t) => `- ${t.subject} > ${t.chapter} > ${t.topic}`)
            .join('\n')}`
        : [
            subjectList.length > 0
              ? `Subjects (distribute fairly across selected): ${subjectList.join(', ')}`
              : 'Cover core subjects of the exam fairly.',
            chapterList.length > 0 ? `Selected Chapters ONLY: ${chapterList.join(', ')}` : '',
            topicList.length > 0 ? `Specific Topics to emphasize: ${topicList.join(', ')}` : '',
            params.seedQuery ? `Specific Focus Keyword: ${params.seedQuery}` : '',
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
      'Match true NTA / IIT exam-hall difficulty: AVOID trivial 1-line plug-in questions. Favor multi-step reasoning, graphs, edge cases, Assertion-Reason, Match-List, and clever realistic distractors.',
      DIAGRAM_SPEC_GUIDE,
      'MATH ACCURACY RULE (CRITICAL): Before finalizing EVERY calculation, solve it step-by-step converting decimals to exact fractions (e.g., 6 / 1.5 = 6 / (3/2) = 12/3 = 4, NOT 8). Then plug your final correctAnswer BACK into EVERY equation in the question statement to verify it satisfies all conditions. If it does not check out, recompute and fix correctAnswer and explanation.',
      'For math/chemistry expressions in prompt/options/explanation, ALWAYS wrap LaTeX formulas cleanly inside single $...$ (e.g., $\\frac{a}{b}$, $x^2$, $\\sqrt{3}$, $\\ln 2 = 0.693$) — never emit bare un-delimited backslash commands.',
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
      'Each question needs: subject, chapter, topic, questionType, sourceType, sourceLabel, difficulty, prompt, optional diagramSpec (STRONGLY preferred for crisp textbook figures) or diagram ({ svg, caption, kind }), options, correctAnswer, tolerance, unit, hint (concise nudge without giving away the answer), and explanation (clear step-by-step derivation leading exactly to correctAnswer).',
    ]
      .filter(Boolean)
      .join('\n\n');

    const interaction = await createInteractionWithFallback(ai, {
      model: params.fastStart ? FAST_MODEL_NAME : MODEL_NAME,
      input: userPrompt,
      system_instruction: systemInstruction,
      generation_config: { thinking_level: params.fastStart ? 'low' : 'medium' },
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
                  diagramSpec: diagramSpecSchema,
                  diagram: {
                    type: 'object',
                    properties: {
                      svg: { type: 'string' },
                      caption: { type: 'string' },
                      kind: {
                        type: 'string',
                        enum: ['graph', 'physics', 'optics', 'circuit', 'geometry', 'chemistry', 'biology'],
                      },
                    },
                    required: ['svg'],
                  },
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

    const interaction = await createInteractionWithFallback(ai, {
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
        const suggestInteraction = await createInteractionWithFallback(ai, {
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
      `Stored Answer Key (VERIFY INDEPENDENTLY — do NOT trust blindly; it may contain an error): ${data.correctAnswer}`,
      data.studentAnswer ? `Student's Answer: ${data.studentAnswer}` : '',
      data.followUp
        ? `Student's Question: ${data.followUp}`
        : 'Solve the problem from scratch step-by-step, check your final answer by substituting it back into the original question conditions, and explain clearly.',
      'Format rules: Wrap math formulas cleanly in single $...$ (e.g., $R = 6 / 1.5 = 4\\,\\Omega$). Do NOT use **markdown asterisks**. Keep it crisp and focused (max 240 words).',
    ]
      .filter(Boolean)
      .join('\n');

    const interaction = await createInteractionWithFallback(ai, {
      model: MODEL_NAME,
      input: promptText,
      system_instruction: [
        'You are a rigorous, honest Indian exam mentor (JEE, NEET, CBSE, CUET).',
        'CRITICAL ACCURACY RULES:',
        '1. ALWAYS solve the problem independently from scratch BEFORE looking at the Stored Answer Key.',
        '2. Verify EVERY arithmetic operation explicitly using exact fractions (e.g., 6 / 1.5 = 6 ÷ (3/2) = 6 × (2/3) = 4, NEVER guess).',
        '3. Plug your final value back into EVERY condition of the question to confirm it holds.',
        '4. If the Stored Answer Key disagrees with your verified calculation, DO NOT invent fake arithmetic to defend it! Clearly and politely state that the stored answer key appears to have a typo/error, show the exact verified answer, and validate the student if their answer is correct.',
      ].join(' '),
      generation_config: { thinking_level: 'medium' },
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
  count: z.number().int().min(1).max(60),
  mcqCount: z.number().int().min(0).max(60).optional(),
  numericalCount: z.number().int().min(0).max(25).optional(),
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

interface CbtChunkSpec {
  questionType: 'mcq' | 'numerical';
  count: number;
  label: string;
}

function splitIntoChunks(total: number, maxChunk: number, questionType: 'mcq' | 'numerical', baseLabel: string): CbtChunkSpec[] {
  if (total <= 0) return [];
  const chunks: CbtChunkSpec[] = [];
  let remaining = total;
  let part = 1;
  while (remaining > 0) {
    const size = Math.min(maxChunk, remaining);
    chunks.push({
      questionType,
      count: size,
      label: `${baseLabel} part ${part}`,
    });
    remaining -= size;
    part += 1;
  }
  return chunks;
}

app.post('/api/cbt/section', async (req: Request, res: Response) => {
  const parsed = cbtSectionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid CBT paper parameters.', details: parsed.error.flatten() });
    return;
  }

  const params = parsed.data;
  const hasExplicitCounts =
    typeof params.mcqCount === 'number' || typeof params.numericalCount === 'number';
  const targetNum = hasExplicitCounts
    ? Math.max(0, Math.min(25, params.numericalCount ?? 0))
    : params.includeNumerical
    ? Math.min(5, Math.max(1, Math.round(params.count * 0.2)))
    : 0;
  const targetMcq = hasExplicitCounts
    ? Math.max(0, Math.min(60, params.mcqCount ?? Math.max(0, params.count - targetNum)))
    : Math.max(0, params.count - targetNum);
  const effectiveTotal = Math.max(1, targetMcq + targetNum);

  const cacheKey = `${params.presetId}|${params.sectionId}|${targetMcq}|${targetNum}`;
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
    } else if (isHeliumAvailable()) {
      try {
        const searchPrompt = [
          `Search official previous year question paper records and memory-based solved papers for ${examLabel} ${params.year} (${params.shiftLabel})`,
          `section ${params.sectionLabel} (${params.subject})`,
          `(${EXAM_PORTAL_HINTS[params.exam] || 'official NTA IIT CBSE archive'}).`,
          'List 8-10 real high-difficulty concepts, exact numerical styles, diagram/graph/circuit/ray-optics/stereochemistry questions, assertion-reason, and match-list patterns asked in that exact paper and shift.',
        ].join(' ');
        const searchInteraction = await ai.interactions.create({
          model: MODEL_NAME,
          input: searchPrompt,
          tools: [{ type: 'google_search' }],
          generation_config: { thinking_level: 'low' },
          store: false,
        });
        groundingNotes = (searchInteraction.output_text ?? '').slice(0, 2800);
        citations = extractUrlCitations(searchInteraction);
        pruneCache(cbtGroundingCache, 180);
        cbtGroundingCache.set(groundKey, { createdAt: Date.now(), notes: groundingNotes, citations });
      } catch (searchErr) {
        if (isAuthOrKeyError(searchErr)) throw searchErr;
        if (isRateLimitError(searchErr)) markHeliumRateLimited(searchErr);
        console.warn('CBT grounding skipped:', formatLogError(searchErr));
      }
    }

    const branchNote =
      params.sectionId === 'botany'
        ? 'Focus strictly on Botany (plant biology, plant physiology, cell biology, genetics, ecology, biotechnology, plant kingdom). Include NCERT line-by-line traps, assertion-reason, Match Column I & II, and graph/pyramid/pedigree diagrams.'
        : params.sectionId === 'zoology'
        ? 'Focus strictly on Zoology (human physiology, animal kingdom, reproduction, human health & disease, evolution, biotechnology applications). Include NCERT traps, assertion-reason, Match Column I & II, and ECG/oxygen-dissociation/enzyme-kinetics/hormone graphs.'
        : `Focus strictly on ${params.subject}.`;

    const subjectDiagramGuide =
      params.sectionId === 'physics'
        ? 'MUST include crisp labeled vector SVG diagrams on AT LEAST 35% of questions: projectile trajectories with angle/velocity vectors, inclined planes & pulley FBDs, ray optics (convex/concave lens, mirror, prism ray paths with focal lengths/angles), RC/RL/Wheatstone circuits, v-t/a-t/F-x/P-V indicator graphs, and electric/magnetic field setups.'
        : params.sectionId === 'chemistry'
        ? 'MUST include crisp labeled vector SVG diagrams on AT LEAST 30% of questions: organic skeletal structures (cis/trans alkenes, E/Z stereoisomers, substituted benzene rings, chair/ring conformations, reaction schemes with reagents over arrows), potential-energy/reaction-coordinate curves, titration/kinetics/van-der-Waals graphs, and electrochemical/unit-cell schematics.'
        : params.sectionId === 'mathematics'
        ? 'MUST include crisp labeled vector SVG diagrams on AT LEAST 30% of questions: coordinate-geometry curves & shaded area-under-curve plots, conic sections (parabola/ellipse/hyperbola with foci/tangents), geometric triangles/circles with marked angles/lengths, piecewise/maxima-minima function graphs, and vector/3D sketches.'
        : params.sectionId === 'botany' || params.sectionId === 'zoology'
        ? 'Include crisp labeled vector SVG diagrams on ~25% of questions: sigmoid/logistic growth curves, enzyme-kinetics/Michaelis-Menten plots, ECG/action-potential/oxygen-dissociation curves, pedigree charts, ecological pyramids, or schematic floral/cell diagrams.'
        : 'Include crisp labeled vector SVG diagrams/graphs/charts on ~25% of questions where visually helpful (geometry figures, bar/line/pie charts, seating arrangements, or physics figures).';

    const syllabusBuckets = [
      'core fundamentals, laws, and high-weightage Class 11 chapters (multi-step problems)',
      'applications, graphs, multi-concept synthesis, and early Class 12 chapters',
      'modern topics, mechanisms, stereochemistry, calculus/optics, and late Class 12 chapters',
      'assertion-reason, Match List-I with List-II, Statement I & II, and rank-decider edge cases',
    ];

    // Keep chunk size <= 10-12 so rich SVG diagrams + rigorous derivations never truncate JSON
    const maxMcqChunk = 10;
    const chunks: CbtChunkSpec[] = [
      ...splitIntoChunks(targetMcq, maxMcqChunk, 'mcq', 'Section A MCQ'),
      ...splitIntoChunks(targetNum, 5, 'numerical', 'Section B Numerical'),
    ];

    const cbtSchema = {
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
              diagramSpec: diagramSpecSchema,
              diagram: {
                type: 'object',
                properties: {
                  svg: { type: 'string' },
                  caption: { type: 'string' },
                  kind: {
                    type: 'string',
                    enum: ['graph', 'physics', 'optics', 'circuit', 'geometry', 'chemistry', 'biology'],
                  },
                },
                required: ['svg'],
              },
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
    };

    const isJeeMain = params.exam === 'jee_main';
    const isJeeAdv = params.exam === 'jee_advanced';
    const rigorLevel = isJeeAdv
      ? 'JEE Advanced level (brutal multi-concept rank-decider problems combining 2-3 chapters, deep calculus/symmetry/mechanism traps; ZERO easy questions).'
      : isJeeMain
      ? 'EXACT real JEE Main NTA shift caliber: NO trivial 1-line plug-in questions! Every question MUST require 2-3 logical steps, unit/sign care, vector/calculus/algebraic manipulation, graph reading, exception knowledge, or stereochemical/mechanistic reasoning. Mix ~20% moderate, ~55% standard multi-step JEE Main, ~25% tough shift-deciders. Include Statement I/II, Assertion-Reason, and Match List-I with List-II items.'
      : params.exam === 'neet_ug'
      ? 'EXACT real NEET UG NTA caliber: NCERT line-by-line conceptual traps, Assertion-Reason, Statement I/II, Match List-I/II, multi-step Physics/Physical-Chem numericals, and tricky Organic/Inorganic exceptions — NO overly simplistic 1-word recall.'
      : 'Authentic full exam-hall difficulty with multi-step reasoning and clever distractors — NO overly easy textbook plugs.';

    const generateChunk = async (chunk: CbtChunkSpec, chunkIdx: number) => {
      const typeRule =
        chunk.questionType === 'mcq'
          ? `Every single question MUST be single-choice MCQ (questionType="mcq" with exactly 4 distinct plausible options, NO A./B./C./D. prefixes, clever exam-style distractors like sign flips or factor-of-2 errors, and correctAnswer matching the exact winning option text).`
          : isJeeMain
          ? `Every single question MUST be tough INTEGER-TYPE Numerical Value (questionType="numerical", options=[], multi-step derivation leading to an exact clean integer string correctAnswer like "12" or "4", tolerance=0, concise unit string).`
          : `Every single question MUST be multi-step Numerical Value (questionType="numerical", options=[], clean numeric string correctAnswer, unit, appropriate tolerance).`;

      const bucketFocus = syllabusBuckets[chunkIdx % syllabusBuckets.length];
      const systemInstruction = [
        `You are a veteran NTA / IIT paper setter assembling an authentic ${examLabel} ${params.year} (${params.shiftLabel}) Computer-Based Test section: ${params.sectionLabel} (${chunk.label}).`,
        branchNote,
        rigorLevel,
        subjectDiagramGuide,
        DIAGRAM_SPEC_GUIDE,
        `Spread questions across distinct chapters, emphasizing: ${bucketFocus}.`,
        'MATH ACCURACY RULE (CRITICAL): Solve every numerical step using exact fractions (e.g., 6 / 1.5 = 6 ÷ (3/2) = 4, NOT 8). Double-check EVERY calculation, sign, stereochemistry label (cis/trans, E/Z, R/S), ray direction, graph intercept/slope, and plug your final answer BACK into every original condition before finalizing the key.',
        'Wrap all math/chemistry expressions in prompt/options/explanation cleanly inside single $...$ (e.g., $\\frac{a}{b}$, $x^2$, $\\sqrt{3}$) — never output bare un-delimited LaTeX.',
        `Set sourceType="pyq" and sourceLabel="${examLabel} ${params.year} · ${params.sectionLabel}".`,
        'Return strictly valid JSON.',
      ].join(' ');

      const userPrompt = [
        `Produce EXACTLY ${chunk.count} distinct, high-rigor exam-hall questions (batch ${chunkIdx + 1} of ${chunks.length}) for ${examLabel} ${params.year} (${params.shiftLabel}) — Section: ${params.sectionLabel}.`,
        typeRule,
        `Ensure at least ${Math.max(1, Math.round(chunk.count * 0.3))} questions in this batch include a crisp diagram using \`diagramSpec\` (strongly preferred) or clean \`diagram.svg\`.`,
        'Avoid repeating identical formulas, numbers, or phrasing across questions in this batch.',
        groundingNotes ? `Reference notes from web search on ${params.year} paper:\n${groundingNotes}` : '',
        'Each question requires: subject, chapter, topic, questionType, sourceType, sourceLabel, difficulty, prompt, optional diagramSpec or diagram ({ svg, caption, kind }), options, correctAnswer, tolerance, unit, hint, explanation.',
      ]
        .filter(Boolean)
        .join('\n\n');

      // Use MODEL_NAME when available with thinking_level='medium', falling back to FAST_MODEL_NAME ('low') on 429
      const interaction = await createInteractionWithFallback(ai, {
        model: MODEL_NAME,
        input: userPrompt,
        system_instruction: systemInstruction,
        generation_config: { thinking_level: 'medium' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: cbtSchema,
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) return [];
      const parsedJson = JSON.parse(rawText) as { questions?: unknown[] };
      return sanitizeQuestionBatch(
        Array.isArray(parsedJson.questions) ? parsedJson.questions : [],
        params.exam,
        citations,
        chunk.questionType,
        'pyq'
      ).map((q) => ({
        ...q,
        subject: params.subject,
        tolerance: isJeeMain && chunk.questionType === 'numerical' ? 0 : q.tolerance,
        sourceLabel: `${examLabel.replace(/\s*\([^)]+\)/g, '')} ${params.year} · ${params.sectionLabel}`,
      }));
    };

    // Run max 2 chunks concurrently to balance speed vs free-tier rate limits
    const mcqs: ReturnType<typeof sanitizeQuestionBatch> = [];
    const nums: ReturnType<typeof sanitizeQuestionBatch> = [];
    const seenPrompts = new Set<string>();
    const addUnique = (items: ReturnType<typeof sanitizeQuestionBatch>, bucket: 'mcq' | 'numerical') => {
      for (const q of items) {
        const key = q.prompt.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 140);
        if (key && seenPrompts.has(key)) continue;
        if (key) seenPrompts.add(key);
        if (bucket === 'mcq' && q.questionType === 'mcq') mcqs.push(q);
        else if (bucket === 'numerical' && q.questionType === 'numerical') nums.push(q);
        else if (bucket === 'mcq' && targetNum === 0) mcqs.push(q);
      }
    };

    let lastChunkError: unknown = null;
    for (let i = 0; i < chunks.length; i += 2) {
      const slice = chunks.slice(i, i + 2);
      const settled = await Promise.allSettled(
        slice.map((ch, offset) => generateChunk(ch, i + offset))
      );
      let hitHardRateLimit = false;
      settled.forEach((result, offset) => {
        if (result.status === 'fulfilled') {
          addUnique(result.value, slice[offset].questionType);
        } else {
          if (isAuthOrKeyError(result.reason)) {
            throw result.reason;
          }
          lastChunkError = result.reason;
          if (isRateLimitError(result.reason)) {
            hitHardRateLimit = true;
          }
          console.warn('CBT chunk failed:', formatLogError(result.reason));
        }
      });
      if (hitHardRateLimit && mcqs.length === 0 && nums.length === 0) {
        break;
      }
    }

    // Order strictly: Section A (MCQs) first, Section B (Numerical/Integer) last
    const orderedQuestions = [
      ...mcqs.slice(0, targetMcq),
      ...nums.slice(0, targetNum),
    ];

    // If a chunk fell short, use whatever extra unique items were returned to avoid empty slots
    if (orderedQuestions.length === 0) {
      if (lastChunkError) {
        throw lastChunkError;
      }
      res.status(502).json({ error: 'Could not prepare questions for this section. Please retry.' });
      return;
    }

    // Re-number IDs uniquely within this section so palette keys never collide
    const questions = orderedQuestions.map((q, idx) => ({
      ...q,
      id: `${params.presetId}_${params.sectionId}_${idx + 1}`,
    }));

    // Only cache when we got at least 80% of the target count
    if (questions.length >= Math.max(1, Math.floor(effectiveTotal * 0.8))) {
      pruneCache(cbtSectionCache, 200);
      cbtSectionCache.set(cacheKey, { createdAt: Date.now(), questions, citations });
    }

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
