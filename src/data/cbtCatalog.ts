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
  includeNumerical: boolean;
  fullMcq: number;
  fullNumerical: number;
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
  totalMarks: number;
  /** Per-section question distribution keyed by sectionId */
  perSection: Record<string, { mcq: number; numerical: number }>;
}

export interface CbtLaunchSection {
  id: string;
  label: string;
  subject: string;
  count: number;
  mcqCount: number;
  numericalCount: number;
  includeNumerical: boolean;
}

export interface CbtLaunchConfig {
  preset: CbtPaperPreset;
  lengthOption: CbtLengthOption;
  sections: CbtLaunchSection[];
  resumeSaved?: boolean;
}

export const CBT_SECTIONS_BY_EXAM: Record<ExamId, CbtSectionSpec[]> = {
  jee_main: [
    { id: 'physics', label: 'PHYSICS', subject: 'Physics', includeNumerical: true, fullMcq: 20, fullNumerical: 5 },
    { id: 'chemistry', label: 'CHEMISTRY', subject: 'Chemistry', includeNumerical: true, fullMcq: 20, fullNumerical: 5 },
    { id: 'mathematics', label: 'MATHEMATICS', subject: 'Mathematics', includeNumerical: true, fullMcq: 20, fullNumerical: 5 },
  ],
  jee_advanced: [
    { id: 'physics', label: 'PHYSICS', subject: 'Physics', includeNumerical: true, fullMcq: 12, fullNumerical: 6 },
    { id: 'chemistry', label: 'CHEMISTRY', subject: 'Chemistry', includeNumerical: true, fullMcq: 12, fullNumerical: 6 },
    { id: 'mathematics', label: 'MATHEMATICS', subject: 'Mathematics', includeNumerical: true, fullMcq: 12, fullNumerical: 6 },
  ],
  neet_ug: [
    { id: 'physics', label: 'PHYSICS', subject: 'Physics', includeNumerical: false, fullMcq: 45, fullNumerical: 0 },
    { id: 'chemistry', label: 'CHEMISTRY', subject: 'Chemistry', includeNumerical: false, fullMcq: 45, fullNumerical: 0 },
    { id: 'botany', label: 'BOTANY', subject: 'Biology', includeNumerical: false, fullMcq: 45, fullNumerical: 0 },
    { id: 'zoology', label: 'ZOOLOGY', subject: 'Biology', includeNumerical: false, fullMcq: 45, fullNumerical: 0 },
  ],
  cuet_ug: [
    { id: 'general_test', label: 'GENERAL TEST', subject: 'General Test', includeNumerical: false, fullMcq: 50, fullNumerical: 0 },
    { id: 'english', label: 'ENGLISH', subject: 'English Language', includeNumerical: false, fullMcq: 50, fullNumerical: 0 },
    { id: 'physics', label: 'PHYSICS', subject: 'Physics (Domain)', includeNumerical: false, fullMcq: 50, fullNumerical: 0 },
  ],
  cbse_12: [
    { id: 'physics', label: 'PHYSICS', subject: 'Physics', includeNumerical: true, fullMcq: 20, fullNumerical: 5 },
    { id: 'chemistry', label: 'CHEMISTRY', subject: 'Chemistry', includeNumerical: true, fullMcq: 20, fullNumerical: 5 },
    { id: 'mathematics', label: 'MATHEMATICS', subject: 'Mathematics', includeNumerical: true, fullMcq: 20, fullNumerical: 5 },
  ],
  cbse_10: [
    { id: 'mathematics', label: 'MATHEMATICS', subject: 'Mathematics', includeNumerical: true, fullMcq: 24, fullNumerical: 6 },
    { id: 'science', label: 'SCIENCE', subject: 'Science', includeNumerical: false, fullMcq: 30, fullNumerical: 0 },
    { id: 'social_science', label: 'SOCIAL SCIENCE', subject: 'Social Science', includeNumerical: false, fullMcq: 20, fullNumerical: 0 },
  ],
};

export const CBT_LENGTH_OPTIONS: Record<ExamId, CbtLengthOption[]> = {
  jee_main: [
    {
      id: 'quick',
      label: 'Quick (15Q)',
      subtitle: '30 min · 5/subj (4 MCQ + 1 Int) · 60M',
      totalQuestions: 15,
      durationMinutes: 30,
      totalMarks: 60,
      perSection: {
        physics: { mcq: 4, numerical: 1 },
        chemistry: { mcq: 4, numerical: 1 },
        mathematics: { mcq: 4, numerical: 1 },
      },
    },
    {
      id: 'half',
      label: 'Half Mock (36Q)',
      subtitle: '90 min · 12/subj (10 MCQ + 2 Int) · 144M',
      totalQuestions: 36,
      durationMinutes: 90,
      totalMarks: 144,
      perSection: {
        physics: { mcq: 10, numerical: 2 },
        chemistry: { mcq: 10, numerical: 2 },
        mathematics: { mcq: 10, numerical: 2 },
      },
    },
    {
      id: 'full',
      label: 'Full CBT (75Q)',
      subtitle: '3 hrs · 25/subj (20 MCQ + 5 Int) · 300M',
      totalQuestions: 75,
      durationMinutes: 180,
      totalMarks: 300,
      perSection: {
        physics: { mcq: 20, numerical: 5 },
        chemistry: { mcq: 20, numerical: 5 },
        mathematics: { mcq: 20, numerical: 5 },
      },
    },
  ],
  jee_advanced: [
    {
      id: 'quick',
      label: 'Quick (15Q)',
      subtitle: '40 min · 5/subj (4 MCQ + 1 Num)',
      totalQuestions: 15,
      durationMinutes: 40,
      totalMarks: 45,
      perSection: {
        physics: { mcq: 4, numerical: 1 },
        chemistry: { mcq: 4, numerical: 1 },
        mathematics: { mcq: 4, numerical: 1 },
      },
    },
    {
      id: 'half',
      label: 'Half Paper (27Q)',
      subtitle: '90 min · 9/subj (6 MCQ + 3 Num)',
      totalQuestions: 27,
      durationMinutes: 90,
      totalMarks: 81,
      perSection: {
        physics: { mcq: 6, numerical: 3 },
        chemistry: { mcq: 6, numerical: 3 },
        mathematics: { mcq: 6, numerical: 3 },
      },
    },
    {
      id: 'full',
      label: 'Full Paper (54Q)',
      subtitle: '3 hrs · 18/subj (12 MCQ + 6 Num) · 162M',
      totalQuestions: 54,
      durationMinutes: 180,
      totalMarks: 162,
      perSection: {
        physics: { mcq: 12, numerical: 6 },
        chemistry: { mcq: 12, numerical: 6 },
        mathematics: { mcq: 12, numerical: 6 },
      },
    },
  ],
  neet_ug: [
    {
      id: 'quick',
      label: 'Quick (20Q)',
      subtitle: '20 min · 5/section · 80M',
      totalQuestions: 20,
      durationMinutes: 20,
      totalMarks: 80,
      perSection: {
        physics: { mcq: 5, numerical: 0 },
        chemistry: { mcq: 5, numerical: 0 },
        botany: { mcq: 5, numerical: 0 },
        zoology: { mcq: 5, numerical: 0 },
      },
    },
    {
      id: 'half',
      label: 'Half Mock (80Q)',
      subtitle: '90 min · 20/section · 320M',
      totalQuestions: 80,
      durationMinutes: 90,
      totalMarks: 320,
      perSection: {
        physics: { mcq: 20, numerical: 0 },
        chemistry: { mcq: 20, numerical: 0 },
        botany: { mcq: 20, numerical: 0 },
        zoology: { mcq: 20, numerical: 0 },
      },
    },
    {
      id: 'full',
      label: 'Full CBT (180Q)',
      subtitle: '3 hrs · 45/section · 720 Marks',
      totalQuestions: 180,
      durationMinutes: 180,
      totalMarks: 720,
      perSection: {
        physics: { mcq: 45, numerical: 0 },
        chemistry: { mcq: 45, numerical: 0 },
        botany: { mcq: 45, numerical: 0 },
        zoology: { mcq: 45, numerical: 0 },
      },
    },
  ],
  cuet_ug: [
    {
      id: 'quick',
      label: 'Quick (15Q)',
      subtitle: '20 min · 5/section · 75M',
      totalQuestions: 15,
      durationMinutes: 20,
      totalMarks: 75,
      perSection: {
        general_test: { mcq: 5, numerical: 0 },
        english: { mcq: 5, numerical: 0 },
        physics: { mcq: 5, numerical: 0 },
      },
    },
    {
      id: 'half',
      label: 'Single Slot (50Q)',
      subtitle: '60 min · Exact 1-subject pace · 250M',
      totalQuestions: 50,
      durationMinutes: 60,
      totalMarks: 250,
      perSection: {
        general_test: { mcq: 20, numerical: 0 },
        english: { mcq: 15, numerical: 0 },
        physics: { mcq: 15, numerical: 0 },
      },
    },
    {
      id: 'full',
      label: 'Full CBT (150Q)',
      subtitle: '3 hrs · 50/section · 750 Marks',
      totalQuestions: 150,
      durationMinutes: 180,
      totalMarks: 750,
      perSection: {
        general_test: { mcq: 50, numerical: 0 },
        english: { mcq: 50, numerical: 0 },
        physics: { mcq: 50, numerical: 0 },
      },
    },
  ],
  cbse_12: [
    {
      id: 'quick',
      label: 'Quick (15Q)',
      subtitle: '30 min · 5/subj (4 MCQ + 1 Num)',
      totalQuestions: 15,
      durationMinutes: 30,
      totalMarks: 15,
      perSection: {
        physics: { mcq: 4, numerical: 1 },
        chemistry: { mcq: 4, numerical: 1 },
        mathematics: { mcq: 4, numerical: 1 },
      },
    },
    {
      id: 'half',
      label: 'Half Paper (36Q)',
      subtitle: '90 min · 12/subj (10 MCQ + 2 Num)',
      totalQuestions: 36,
      durationMinutes: 90,
      totalMarks: 36,
      perSection: {
        physics: { mcq: 10, numerical: 2 },
        chemistry: { mcq: 10, numerical: 2 },
        mathematics: { mcq: 10, numerical: 2 },
      },
    },
    {
      id: 'full',
      label: 'Full CBT (75Q)',
      subtitle: '3 hrs · 25/subj (20 MCQ + 5 Num) · 75M',
      totalQuestions: 75,
      durationMinutes: 180,
      totalMarks: 75,
      perSection: {
        physics: { mcq: 20, numerical: 5 },
        chemistry: { mcq: 20, numerical: 5 },
        mathematics: { mcq: 20, numerical: 5 },
      },
    },
  ],
  cbse_10: [
    {
      id: 'quick',
      label: 'Quick (15Q)',
      subtitle: '25 min · 5/section',
      totalQuestions: 15,
      durationMinutes: 25,
      totalMarks: 15,
      perSection: {
        mathematics: { mcq: 4, numerical: 1 },
        science: { mcq: 5, numerical: 0 },
        social_science: { mcq: 5, numerical: 0 },
      },
    },
    {
      id: 'half',
      label: 'Half Paper (40Q)',
      subtitle: '90 min · Balanced',
      totalQuestions: 40,
      durationMinutes: 90,
      totalMarks: 40,
      perSection: {
        mathematics: { mcq: 12, numerical: 3 },
        science: { mcq: 15, numerical: 0 },
        social_science: { mcq: 10, numerical: 0 },
      },
    },
    {
      id: 'full',
      label: 'Full CBT (80Q)',
      subtitle: '3 hrs · Exact 80-mark Board pace',
      totalQuestions: 80,
      durationMinutes: 180,
      totalMarks: 80,
      perSection: {
        mathematics: { mcq: 24, numerical: 6 },
        science: { mcq: 30, numerical: 0 },
        social_science: { mcq: 20, numerical: 0 },
      },
    },
  ],
};

export function buildCbtLaunchConfig(
  preset: CbtPaperPreset,
  lengthOption: CbtLengthOption
): CbtLaunchConfig {
  const specs = CBT_SECTIONS_BY_EXAM[preset.exam];
  return {
    preset,
    lengthOption,
    sections: specs.map((s) => {
      const dist = lengthOption.perSection[s.id] ?? {
        mcq: s.fullMcq,
        numerical: s.fullNumerical,
      };
      return {
        id: s.id,
        label: s.label,
        subject: s.subject,
        count: dist.mcq + dist.numerical,
        mcqCount: dist.mcq,
        numericalCount: dist.numerical,
        includeNumerical: dist.numerical > 0,
      };
    }),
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
          officialNote: `75Q (20 MCQ + 5 Integer / subject) · 300M · 3 hrs (+4 / -1)`,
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
          officialNote: `75Q (20 MCQ + 5 Integer / subject) · 300M · 3 hrs (+4 / -1)`,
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
        officialNote: `75Q (20 MCQ + 5 Integer / subject) · 300M · 3 hrs (+4 / -1)`,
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
    officialNote: `54Q (12 MCQ + 6 Num / subject) · 3 hrs (+3 / -1 MCQ · 0 Num)`,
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
    officialNote: `180Q (45/section) · 720 Marks · 3 hrs (+4 / -1)`,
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
      officialNote: `150Q (50/section) · 750 Marks · 3 hrs (+5 / -1)`,
    },
  ]);
}

function makeCbsePresets(exam: 'cbse_12' | 'cbse_10'): CbtPaperPreset[] {
  const years = [2025, 2024, 2023, 2022, 2021, 2020, 2019, 2018, 2017, 2016];
  const label = exam === 'cbse_12' ? 'CBSE Class 12' : 'CBSE Class 10';
  const note =
    exam === 'cbse_12'
      ? `75Q (20 MCQ + 5 Num / subject) · 3 hrs (+1 / 0)`
      : `80Q full objective Board mock · 3 hrs (+1 / 0)`;
  return years.map((year, idx) => ({
    id: `${exam}_${year}`,
    exam,
    year,
    title: `${label} · ${year}`,
    shiftLabel: year >= 2023 ? 'Board / Official SQP Pattern' : 'Board Set 1 Pattern',
    tag: idx <= 1 ? 'Latest' : idx <= 4 ? 'Popular' : 'Classic',
    portalName: 'cbseacademic.nic.in',
    portalUrl: 'https://cbseacademic.nic.in/SQP_CLASSX_XII.html',
    officialNote: note,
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
