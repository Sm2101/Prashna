import type { ExamId } from '../types/exam';

export type CbtQuestionStatus =
  | 'not_visited'
  | 'not_answered'
  | 'answered'
  | 'marked'
  | 'answered_marked';

export interface CbtSectionSpec {
  id: string;
  label: string;
  subject: string;
  ratio: number; // share of total questions
  includeNumerical: boolean;
}

export interface CbtPaperPreset {
  id: string;
  exam: ExamId;
  year: number;
  title: string;
  shiftLabel: string;
  tag: 'Latest' | 'Popular' | 'Classic';
  portalName: string;
  portalUrl: string;
  officialNote: string;
}

export interface CbtLengthOption {
  id: 'quick' | 'half' | 'full';
  label: string;
  subtitle: string;
  totalQuestions: number;
  durationMinutes: number;
}

export interface CbtLaunchConfig {
  preset: CbtPaperPreset;
  lengthOption: CbtLengthOption;
  sections: {
    id: string;
    label: string;
    subject: string;
    count: number;
    includeNumerical: boolean;
  }[];
  resumeSaved?: boolean;
}

export const CBT_SECTIONS_BY_EXAM: Record<ExamId, CbtSectionSpec[]> = {
  jee_main: [
    { id: 'physics', label: 'PHYSICS', subject: 'Physics', ratio: 1 / 3, includeNumerical: true },
    { id: 'chemistry', label: 'CHEMISTRY', subject: 'Chemistry', ratio: 1 / 3, includeNumerical: true },
    { id: 'mathematics', label: 'MATHEMATICS', subject: 'Mathematics', ratio: 1 / 3, includeNumerical: true },
  ],
  jee_advanced: [
    { id: 'physics', label: 'PHYSICS', subject: 'Physics', ratio: 1 / 3, includeNumerical: true },
    { id: 'chemistry', label: 'CHEMISTRY', subject: 'Chemistry', ratio: 1 / 3, includeNumerical: true },
    { id: 'mathematics', label: 'MATHEMATICS', subject: 'Mathematics', ratio: 1 / 3, includeNumerical: true },
  ],
  neet_ug: [
    { id: 'physics', label: 'PHYSICS', subject: 'Physics', ratio: 0.25, includeNumerical: false },
    { id: 'chemistry', label: 'CHEMISTRY', subject: 'Chemistry', ratio: 0.25, includeNumerical: false },
    { id: 'botany', label: 'BOTANY', subject: 'Biology', ratio: 0.25, includeNumerical: false },
    { id: 'zoology', label: 'ZOOLOGY', subject: 'Biology', ratio: 0.25, includeNumerical: false },
  ],
  cuet_ug: [
    { id: 'general_test', label: 'GENERAL TEST', subject: 'General Test', ratio: 0.4, includeNumerical: false },
    { id: 'english', label: 'ENGLISH', subject: 'English Language', ratio: 0.3, includeNumerical: false },
    { id: 'physics', label: 'PHYSICS', subject: 'Physics (Domain)', ratio: 0.3, includeNumerical: false },
  ],
  cbse_12: [
    { id: 'physics', label: 'PHYSICS', subject: 'Physics', ratio: 1 / 3, includeNumerical: true },
    { id: 'chemistry', label: 'CHEMISTRY', subject: 'Chemistry', ratio: 1 / 3, includeNumerical: true },
    { id: 'mathematics', label: 'MATHEMATICS', subject: 'Mathematics', ratio: 1 / 3, includeNumerical: true },
  ],
  cbse_10: [
    { id: 'mathematics', label: 'MATHEMATICS', subject: 'Mathematics', ratio: 0.4, includeNumerical: true },
    { id: 'science', label: 'SCIENCE', subject: 'Science', ratio: 0.35, includeNumerical: false },
    { id: 'social_science', label: 'SOCIAL SCIENCE', subject: 'Social Science', ratio: 0.25, includeNumerical: false },
  ],
};

export const CBT_LENGTH_OPTIONS: Record<ExamId, CbtLengthOption[]> = {
  jee_main: [
    { id: 'quick', label: 'Quick (15Q)', subtitle: '30 min · 5/subject', totalQuestions: 15, durationMinutes: 30 },
    { id: 'half', label: 'Half Mock (30Q)', subtitle: '60 min · 10/subject', totalQuestions: 30, durationMinutes: 60 },
    { id: 'full', label: 'Full CBT (45Q)', subtitle: '120 min · 15/subject', totalQuestions: 45, durationMinutes: 120 },
  ],
  jee_advanced: [
    { id: 'quick', label: 'Quick (15Q)', subtitle: '40 min · 5/subject', totalQuestions: 15, durationMinutes: 40 },
    { id: 'half', label: 'Half Paper (30Q)', subtitle: '90 min · 10/subject', totalQuestions: 30, durationMinutes: 90 },
    { id: 'full', label: 'Full Paper (45Q)', subtitle: '150 min · 15/subject', totalQuestions: 45, durationMinutes: 150 },
  ],
  neet_ug: [
    { id: 'quick', label: 'Quick (16Q)', subtitle: '20 min · 4/section', totalQuestions: 16, durationMinutes: 20 },
    { id: 'half', label: 'Half Mock (32Q)', subtitle: '45 min · 8/section', totalQuestions: 32, durationMinutes: 45 },
    { id: 'full', label: 'Full CBT (60Q)', subtitle: '90 min · 15/section', totalQuestions: 60, durationMinutes: 90 },
  ],
  cuet_ug: [
    { id: 'quick', label: 'Quick (15Q)', subtitle: '20 min · Fast drill', totalQuestions: 15, durationMinutes: 20 },
    { id: 'half', label: 'Half Mock (30Q)', subtitle: '45 min · Balanced', totalQuestions: 30, durationMinutes: 45 },
    { id: 'full', label: 'Full CBT (50Q)', subtitle: '60 min · Exam pace', totalQuestions: 50, durationMinutes: 60 },
  ],
  cbse_12: [
    { id: 'quick', label: 'Quick (15Q)', subtitle: '25 min · 5/subject', totalQuestions: 15, durationMinutes: 25 },
    { id: 'half', label: 'Half Paper (30Q)', subtitle: '50 min · 10/subject', totalQuestions: 30, durationMinutes: 50 },
    { id: 'full', label: 'Full Mock (45Q)', subtitle: '90 min · 15/subject', totalQuestions: 45, durationMinutes: 90 },
  ],
  cbse_10: [
    { id: 'quick', label: 'Quick (15Q)', subtitle: '25 min · Balanced', totalQuestions: 15, durationMinutes: 25 },
    { id: 'half', label: 'Half Paper (30Q)', subtitle: '50 min · Balanced', totalQuestions: 30, durationMinutes: 50 },
    { id: 'full', label: 'Full Mock (45Q)', subtitle: '90 min · Exam pace', totalQuestions: 45, durationMinutes: 90 },
  ],
};

function distributeQuestions(exam: ExamId, total: number): CbtLaunchConfig['sections'] {
  const specs = CBT_SECTIONS_BY_EXAM[exam];
  const counts = specs.map((s) => Math.max(1, Math.floor(total * s.ratio)));
  let remainder = total - counts.reduce((a, b) => a + b, 0);
  let i = 0;
  while (remainder > 0) {
    counts[i % counts.length] += 1;
    remainder -= 1;
    i += 1;
  }
  while (remainder < 0) {
    const idx = i % counts.length;
    if (counts[idx] > 1) {
      counts[idx] -= 1;
      remainder += 1;
    }
    i += 1;
  }
  return specs.map((s, idx) => ({
    id: s.id,
    label: s.label,
    subject: s.subject,
    count: counts[idx],
    includeNumerical: s.includeNumerical,
  }));
}

export function buildCbtLaunchConfig(
  preset: CbtPaperPreset,
  lengthOption: CbtLengthOption
): CbtLaunchConfig {
  return {
    preset,
    lengthOption,
    sections: distributeQuestions(preset.exam, lengthOption.totalQuestions),
  };
}

function makeJeeMainPresets(): CbtPaperPreset[] {
  const years = [2025, 2024, 2023, 2022, 2021, 2020, 2019, 2018, 2017, 2016];
  return years.flatMap((year, idx) => {
    const tag: CbtPaperPreset['tag'] = idx <= 1 ? 'Latest' : idx <= 4 ? 'Popular' : 'Classic';
    if (year >= 2019) {
      return [
        {
          id: `jee_main_${year}_s1`,
          exam: 'jee_main' as const,
          year,
          title: `JEE Main ${year}`,
          shiftLabel: 'Session 1 · Jan Shift 1',
          tag,
          portalName: 'jeemain.nta.nic.in',
          portalUrl: 'https://jeemain.nta.nic.in',
          officialNote: `Official ${year} NTA shift pattern (+4 / -1)`,
        },
        {
          id: `jee_main_${year}_s2`,
          exam: 'jee_main' as const,
          year,
          title: `JEE Main ${year}`,
          shiftLabel: 'Session 2 · Apr Shift 2',
          tag,
          portalName: 'nta.gov.in',
          portalUrl: 'https://nta.gov.in/Downloads',
          officialNote: `Official ${year} NTA shift pattern (+4 / -1)`,
        },
      ];
    }
    return [
      {
        id: `jee_main_${year}_offline`,
        exam: 'jee_main' as const,
        year,
        title: `JEE Main ${year}`,
        shiftLabel: 'Annual Paper · Set A',
        tag: 'Classic',
        portalName: 'nta.gov.in',
        portalUrl: 'https://nta.gov.in/Downloads',
        officialNote: `Classic ${year} JEE Main blueprint (+4 / -1)`,
      },
    ];
  });
}

function makeJeeAdvPresets(): CbtPaperPreset[] {
  const years = [2025, 2024, 2023, 2022, 2021, 2020, 2019, 2018, 2017, 2016];
  return years.map((year, idx) => ({
    id: `jee_adv_${year}_p1`,
    exam: 'jee_advanced' as const,
    year,
    title: `JEE Advanced ${year}`,
    shiftLabel: idx % 2 === 0 ? 'Paper 1 (PCM)' : 'Paper 2 (PCM)',
    tag: idx <= 1 ? 'Latest' : idx <= 4 ? 'Popular' : 'Classic',
    portalName: 'jeeadv.ac.in',
    portalUrl: 'https://jeeadv.ac.in/archive.html',
    officialNote: `Organising IIT ${year} archive pattern (+3 / -1 MCQ · 0 Num)`,
  }));
}

function makeNeetPresets(): CbtPaperPreset[] {
  const years = [2025, 2024, 2023, 2022, 2021, 2020, 2019, 2018, 2017, 2016];
  return years.map((year, idx) => ({
    id: `neet_ug_${year}`,
    exam: 'neet_ug' as const,
    year,
    title: `NEET UG ${year}`,
    shiftLabel: 'Annual Paper · Physics, Chem, Botany & Zoology',
    tag: idx <= 1 ? 'Latest' : idx <= 4 ? 'Popular' : 'Classic',
    portalName: 'neet.nta.nic.in',
    portalUrl: 'https://neet.nta.nic.in',
    officialNote: `NCERT-aligned ${year} NTA pattern (+4 / -1)`,
  }));
}

function makeCuetPresets(): CbtPaperPreset[] {
  const years = [2025, 2024, 2023, 2022];
  return years.flatMap((year, idx) => [
    {
      id: `cuet_ug_${year}_slot1`,
      exam: 'cuet_ug' as const,
      year,
      title: `CUET UG ${year}`,
      shiftLabel: 'Slot 1 · General Test, English & Physics',
      tag: idx <= 1 ? 'Latest' : 'Popular',
      portalName: 'cuetug.nta.nic.in',
      portalUrl: 'https://cuetug.nta.nic.in',
      officialNote: `Official ${year} CUET NTA pattern (+5 / -1)`,
    },
  ]);
}

function makeCbsePresets(exam: 'cbse_12' | 'cbse_10'): CbtPaperPreset[] {
  const years = [2025, 2024, 2023, 2022, 2021, 2020, 2019, 2018, 2017, 2016];
  const label = exam === 'cbse_12' ? 'CBSE Class 12' : 'CBSE Class 10';
  return years.map((year, idx) => ({
    id: `${exam}_${year}`,
    exam,
    year,
    title: `${label} · ${year}`,
    shiftLabel: year >= 2023 ? 'Board / Official SQP Pattern' : 'Board Set 1 Pattern',
    tag: idx <= 1 ? 'Latest' : idx <= 4 ? 'Popular' : 'Classic',
    portalName: 'cbseacademic.nic.in',
    portalUrl: 'https://cbseacademic.nic.in/SQP_CLASSX_XII.html',
    officialNote: `Objective CBT drill based on ${year} CBSE pattern (+1 / 0)`,
  }));
}

export const CBT_PRESETS_BY_EXAM: Record<ExamId, CbtPaperPreset[]> = {
  jee_main: makeJeeMainPresets(),
  jee_advanced: makeJeeAdvPresets(),
  neet_ug: makeNeetPresets(),
  cuet_ug: makeCuetPresets(),
  cbse_12: makeCbsePresets('cbse_12'),
  cbse_10: makeCbsePresets('cbse_10'),
};
