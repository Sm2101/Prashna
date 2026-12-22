import type { ExamId, ExamSpec } from '../types/exam';

export const EXAM_CATALOG: Record<ExamId, ExamSpec> = {
  jee_main: {
    id: 'jee_main',
    name: 'JEE Main',
    shortName: 'JEE Main',
    conductingBody: 'NTA',
    portalName: 'jeemain.nta.nic.in',
    portalUrl: 'https://jeemain.nta.nic.in',
    pyqPortalUrl: 'https://nta.gov.in',
    markingSummary: '+4 correct · -1 wrong',
    correctMarks: 4,
    incorrectMarks: -1,
    numericalIncorrectMarks: -1,
    supportsNumerical: true,
    defaultDurationMinutes: 30,
    subjects: [
      {
        id: 'physics',
        name: 'Physics',
        chapters: [
          { name: 'Kinematics', topics: ['Projectile Motion', 'Relative Velocity', 'Graphs of Motion'] },
          { name: 'Laws of Motion & Friction', topics: ['Free Body Diagrams', 'Friction on Inclines', 'Circular Dynamics'] },
          { name: 'Work, Energy & Power', topics: ['Work-Energy Theorem', 'Conservative Forces', 'Vertical Circular Motion'] },
          { name: 'Rotational Motion', topics: ['Moment of Inertia', 'Rolling Motion', 'Angular Momentum Conservation'] },
          { name: 'Electrostatics', topics: ['Coulomb Law & Superposition', 'Gauss Law', 'Electric Potential & Dipoles'] },
          { name: 'Current Electricity', topics: ['Kirchhoff Laws', 'Wheatstone Bridge & Meter Bridge', 'RC Circuits'] },
          { name: 'Magnetism & EMI', topics: ['Biot-Savart Law', 'Faraday & Lenz Law', 'LCR AC Circuits'] },
          { name: 'Ray & Wave Optics', topics: ['Lens Maker Formula', 'Total Internal Reflection', 'Young Double Slit Experiment'] },
          { name: 'Modern Physics', topics: ['Photoelectric Effect', 'Bohr Hydrogen Model', 'Nuclear Binding Energy'] },
          { name: 'Thermodynamics & KTG', topics: ['First Law Processes', 'Carnot Engine', 'RMS Speed & Degrees of Freedom'] },
        ],
      },
      {
        id: 'chemistry',
        name: 'Chemistry',
        chapters: [
          { name: 'Mole Concept & Stoichiometry', topics: ['Limiting Reagent', 'Molarity & Molality', 'Equivalent Concept'] },
          { name: 'Atomic Structure', topics: ['Quantum Numbers', 'Bohr Spectrum', 'de Broglie & Heisenberg'] },
          { name: 'Chemical Bonding', topics: ['VSEPR Shapes', 'Hybridization', 'Molecular Orbital Theory'] },
          { name: 'Chemical Thermodynamics', topics: ['Enthalpy & Hess Law', 'Entropy & Gibbs Energy', 'Spontaneity'] },
          { name: 'Equilibrium', topics: ['Le Chatelier Principle', 'pH & Buffers', 'Solubility Product Ksp'] },
          { name: 'Electrochemistry', topics: ['Nernst Equation', 'Kohlrausch Law', 'Faraday Electrolysis'] },
          { name: 'Chemical Kinetics', topics: ['First Order Reactions', 'Arrhenius Equation', 'Rate Law Determination'] },
          { name: 'Coordination Compounds', topics: ['IUPAC Nomenclature', 'Crystal Field Theory', 'Isomerism'] },
          { name: 'GOC & Hydrocarbons', topics: ['Inductive & Resonance Effects', 'Aromaticity', 'Alkene Addition'] },
          { name: 'Carbonyls & Amines', topics: ['Aldol & Cannizzaro', 'Nucleophilic Addition', 'Basicity of Amines'] },
        ],
      },
      {
        id: 'mathematics',
        name: 'Mathematics',
        chapters: [
          { name: 'Quadratic Equations', topics: ['Nature of Roots', 'Location of Roots', 'Vieta Relations'] },
          { name: 'Sequences & Series', topics: ['AP & GP Sums', 'AGP & Telescoping', 'AM-GM Inequality'] },
          { name: 'Matrices & Determinants', topics: ['Properties of Determinants', 'Adjoint & Inverse', 'System of Linear Equations'] },
          { name: 'Permutations & Combinations', topics: ['Distribution of Objects', 'Circular Permutations', 'Inclusion-Exclusion'] },
          { name: 'Binomial Theorem', topics: ['General & Middle Term', 'Binomial Coefficients', 'Remainder Problems'] },
          { name: 'Straight Lines & Circles', topics: ['Distance & Family of Lines', 'Tangents to Circles', 'Orthogonal Circles'] },
          { name: 'Conic Sections', topics: ['Parabola Tangents', 'Ellipse Eccentricity', 'Hyperbola Properties'] },
          { name: 'Limits, Continuity & Differentiability', topics: ['Standard Limits', 'L-Hospital Rule', 'Differentiability Checks'] },
          { name: 'Definite Integration', topics: ['King Property', 'Area Under Curves', 'Leibniz Rule'] },
          { name: 'Vectors & 3D Geometry', topics: ['Dot & Cross Products', 'Shortest Distance Between Skew Lines', 'Plane Equations'] },
        ],
      },
    ],
  },
  jee_advanced: {
    id: 'jee_advanced',
    name: 'JEE Advanced',
    shortName: 'JEE Adv',
    conductingBody: 'Organising IIT',
    portalName: 'jeeadv.ac.in',
    portalUrl: 'https://jeeadv.ac.in',
    pyqPortalUrl: 'https://jeeadv.ac.in',
    markingSummary: '+3 correct · -1 MCQ · 0 num',
    correctMarks: 3,
    incorrectMarks: -1,
    numericalIncorrectMarks: 0,
    supportsNumerical: true,
    defaultDurationMinutes: 40,
    subjects: [
      {
        id: 'physics',
        name: 'Physics',
        chapters: [
          { name: 'Mechanics & Constraints', topics: ['Non-Inertial Frames', 'Variable Mass Systems', 'Pure Rolling Friction'] },
          { name: 'Rigid Body Dynamics', topics: ['Instantaneous Axis of Rotation', 'Angular Impulse', 'Toppling vs Sliding'] },
          { name: 'Fluid Mechanics', topics: ['Bernoulli Applications', 'Surface Tension & Capillarity', 'Terminal Velocity'] },
          { name: 'Electromagnetism', topics: ['Electrostatic Energy Density', 'Motional EMF', 'Mutual Inductance'] },
          { name: 'Optics & Interference', topics: ['Thin Film Interference', 'Prism Minimum Deviation', 'Curved Mirrors'] },
          { name: 'Modern & Thermal Physics', topics: ['Heat Conduction & Radiation', 'X-Rays & Moseley Law', 'Radioactive Decay Chains'] },
        ],
      },
      {
        id: 'chemistry',
        name: 'Chemistry',
        chapters: [
          { name: 'Physical Chemistry', topics: ['Real Gases & van der Waals', 'Colligative Properties', 'Solid State Packing'] },
          { name: 'Organic Reaction Mechanisms', topics: ['SN1/SN2/E1/E2 Competition', 'Carbocation Rearrangements', 'Stereochemistry & Optical Activity'] },
          { name: 'Named Reactions & Biomolecules', topics: ['Perkin & Reimer-Tiemann', 'Grignard Synthesis', 'Carbohydrates & Amino Acids'] },
          { name: 'Inorganic Qualitative Analysis', topics: ['Salt Analysis Cations', 'p-Block Oxoacids', 'd-Block Colour & Magnetism'] },
        ],
      },
      {
        id: 'mathematics',
        name: 'Mathematics',
        chapters: [
          { name: 'Complex Numbers', topics: ['Geometry of Complex Numbers', 'Roots of Unity', 'Rotation Theorem'] },
          { name: 'Differential Calculus', topics: ['Monotonicity & Extrema', 'Rolle & Lagrange MVT', 'Tangent & Normal Geometry'] },
          { name: 'Integral Calculus & ODEs', topics: ['Definite Integral Bounds', 'Linear & Exact Differential Equations', 'Curve Tracing'] },
          { name: 'Probability & Matrices', topics: ['Bayes Theorem', 'Random Variables', 'Cayley-Hamilton Theorem'] },
          { name: 'Coordinate & 3D Geometry', topics: ['Focal Chord Properties', 'Coaxial Systems', 'Image of Point in Plane'] },
        ],
      },
    ],
  },
  neet_ug: {
    id: 'neet_ug',
    name: 'NEET UG',
    shortName: 'NEET UG',
    conductingBody: 'NTA',
    portalName: 'neet.nta.nic.in',
    portalUrl: 'https://neet.nta.nic.in',
    pyqPortalUrl: 'https://nta.gov.in',
    markingSummary: '+4 correct · -1 wrong',
    correctMarks: 4,
    incorrectMarks: -1,
    numericalIncorrectMarks: -1,
    supportsNumerical: true,
    defaultDurationMinutes: 30,
    subjects: [
      {
        id: 'biology',
        name: 'Biology',
        chapters: [
          { name: 'Cell Biology & Division', topics: ['Cell Organelles', 'Mitosis & Meiosis', 'Cell Cycle Checkpoints'] },
          { name: 'Biomolecules & Enzymes', topics: ['Enzyme Kinetics', 'Proteins & Nucleic Acids', 'Metabolites'] },
          { name: 'Genetics & Molecular Basis', topics: ['Mendelian Crosses', 'DNA Replication & Transcription', 'Lac Operon'] },
          { name: 'Human Physiology', topics: ['Neural Control', 'Cardiac Cycle & ECG', 'Nephron & Urine Formation'] },
          { name: 'Plant Physiology', topics: ['Photosynthesis C3/C4', 'Glycolysis & Krebs Cycle', 'Plant Growth Regulators'] },
          { name: 'Reproduction', topics: ['Gametogenesis', 'Double Fertilization', 'Hormonal Control'] },
          { name: 'Biotechnology', topics: ['Restriction Enzymes & Vectors', 'PCR & Gel Electrophoresis', 'Transgenic Applications'] },
          { name: 'Ecology & Environment', topics: ['Population Interactions', 'Ecological Pyramids', 'Biodiversity Conservation'] },
        ],
      },
      {
        id: 'physics',
        name: 'Physics',
        chapters: [
          { name: 'Motion & Laws', topics: ['Projectile Range & Height', 'Newton Laws', 'Work-Energy Theorem'] },
          { name: 'Gravitation & Properties', topics: ['Escape Velocity', 'Kepler Laws', 'Elasticity & Viscosity'] },
          { name: 'Electrostatics & Circuits', topics: ['Capacitor Networks', 'Ohm Law & Cells', 'Power Dissipation'] },
          { name: 'Optics & Modern Physics', topics: ['Mirror & Lens Equations', 'Photoelectric Threshold', 'Semiconductor Logic Gates'] },
        ],
      },
      {
        id: 'chemistry',
        name: 'Chemistry',
        chapters: [
          { name: 'Chemical Bonding & Periodicity', topics: ['Periodic Trends', 'Dipole Moment', 'Bond Order'] },
          { name: 'Equilibrium & Kinetics', topics: ['Buffer Calculations', 'Ksp & Common Ion', 'Half-Life Problems'] },
          { name: 'Electrochemistry & Solutions', topics: ['Raoult Law', 'Osmotic Pressure', 'Standard Electrode Potential'] },
          { name: 'Organic Chemistry Essentials', topics: ['IUPAC & Isomerism', 'Alcohols, Phenols & Ethers', 'Biomolecules'] },
        ],
      },
    ],
  },
  cbse_12: {
    id: 'cbse_12',
    name: 'CBSE Class 12 Boards',
    shortName: 'CBSE 12',
    conductingBody: 'CBSE',
    portalName: 'cbseacademic.nic.in',
    portalUrl: 'https://www.cbse.gov.in',
    pyqPortalUrl: 'https://cbseacademic.nic.in/SQP_CLASSX_XII.html',
    markingSummary: '+1 objective · 0 wrong',
    correctMarks: 1,
    incorrectMarks: 0,
    numericalIncorrectMarks: 0,
    supportsNumerical: true,
    defaultDurationMinutes: 25,
    subjects: [
      {
        id: 'physics',
        name: 'Physics',
        chapters: [
          { name: 'Electric Charges & Fields', topics: ['Gauss Law Applications', 'Electric Dipole Torque', 'Flux'] },
          { name: 'Current & Moving Charges', topics: ['Drift Velocity', 'Moving Coil Galvanometer', 'Ampere Law'] },
          { name: 'EMI & Alternating Current', topics: ['Transformers', 'Resonance in LCR', 'Self Inductance'] },
          { name: 'Optics & Dual Nature', topics: ['Compound Microscope', 'Huygens Diffraction', 'Einstein Equation'] },
          { name: 'Semiconductors', topics: ['p-n Junction Diode', 'Rectifiers', 'Energy Bands'] },
        ],
      },
      {
        id: 'chemistry',
        name: 'Chemistry',
        chapters: [
          { name: 'Solutions', topics: ['Henry & Raoult Laws', 'Elevation in Boiling Point', 'van der Hoff Factor'] },
          { name: 'Electrochemistry & Kinetics', topics: ['Conductivity & Molar Conductivity', 'Integrated Rate Equations', 'Activation Energy'] },
          { name: 'd & f Block Elements', topics: ['Lanthanoid Contraction', 'KMnO4 & K2Cr2O7', 'Oxidation States'] },
          { name: 'Aldehydes, Ketones & Amines', topics: ['Tollens & Fehling Tests', 'Gabriel Phthalimide', 'Hinsberg Test'] },
        ],
      },
      {
        id: 'mathematics',
        name: 'Mathematics',
        chapters: [
          { name: 'Relations, Functions & ITF', topics: ['Equivalence Relations', 'Bijective Functions', 'Principal Values'] },
          { name: 'Matrices & Determinants', topics: ['Symmetric & Skew-Symmetric', 'Inverse by Adjoint', 'Consistent Systems'] },
          { name: 'Continuity, Applications & Integrals', topics: ['Increasing/Decreasing Functions', 'Maxima & Minima', 'Definite Integrals'] },
          { name: 'Differential Equations & Vectors', topics: ['Homogeneous Equations', 'Integrating Factor', 'Vector Projection'] },
          { name: 'Probability & LPP', topics: ['Conditional Probability', 'Bayes Theorem', 'Feasible Region Optimization'] },
        ],
      },
      {
        id: 'biology',
        name: 'Biology',
        chapters: [
          { name: 'Sexual Reproduction in Plants', topics: ['Pollination', 'Embryo Development', 'Apomixis'] },
          { name: 'Principles of Inheritance', topics: ['Dihybrid Cross', 'Pedigree Analysis', 'Chromosomal Disorders'] },
          { name: 'Human Health & Disease', topics: ['Immunity & Antibodies', 'Malaria Life Cycle', 'HIV/AIDS'] },
          { name: 'Biotechnology & Ecology', topics: ['rDNA Process', 'Bt Cotton', 'Species-Area Relationship'] },
        ],
      },
    ],
  },
  cbse_10: {
    id: 'cbse_10',
    name: 'CBSE Class 10 Boards',
    shortName: 'CBSE 10',
    conductingBody: 'CBSE',
    portalName: 'cbseacademic.nic.in',
    portalUrl: 'https://www.cbse.gov.in',
    pyqPortalUrl: 'https://cbseacademic.nic.in/SQP_CLASSX_XII.html',
    markingSummary: '+1 objective · 0 wrong',
    correctMarks: 1,
    incorrectMarks: 0,
    numericalIncorrectMarks: 0,
    supportsNumerical: true,
    defaultDurationMinutes: 20,
    subjects: [
      {
        id: 'mathematics',
        name: 'Mathematics',
        chapters: [
          { name: 'Real Numbers & Polynomials', topics: ['HCF & LCM', 'Zeroes of Quadratics', 'Irrationality Proofs'] },
          { name: 'Linear & Quadratic Equations', topics: ['Pair of Linear Equations', 'Discriminant', 'Word Problems'] },
          { name: 'Arithmetic Progressions', topics: ['nth Term Formula', 'Sum of n Terms', 'Applications'] },
          { name: 'Triangles & Coordinate Geometry', topics: ['BPT & Similarity', 'Distance Formula', 'Section Formula'] },
          { name: 'Trigonometry & Applications', topics: ['Trig Identities', 'Heights & Distances', 'Standard Angles'] },
          { name: 'Surface Areas, Volumes & Stats', topics: ['Combinations of Solids', 'Mean, Median & Mode', 'Probability'] },
        ],
      },
      {
        id: 'science',
        name: 'Science',
        chapters: [
          { name: 'Chemical Reactions & Acids', topics: ['Balancing Equations', 'Redox', 'pH & Salts'] },
          { name: 'Metals, Non-Metals & Carbon', topics: ['Reactivity Series', 'Homologous Series', 'Ethanol & Ethanoic Acid'] },
          { name: 'Life Processes & Control', topics: ['Nutrition & Respiration', 'Excretion', 'Reflex Arc & Hormones'] },
          { name: 'Heredity & Environment', topics: ['Monohybrid Cross', 'Sex Determination', 'Ozone & Food Chains'] },
          { name: 'Light — Reflection & Refraction', topics: ['Mirror Formula', 'Snell Law', 'Power of Lens'] },
          { name: 'Electricity & Magnetism', topics: ['Ohm Law & Circuits', 'Joule Heating', 'Solenoid & Right-Hand Rule'] },
        ],
      },
      {
        id: 'social_science',
        name: 'Social Science',
        chapters: [
          { name: 'Nationalism in Europe & India', topics: ['Unification of Germany & Italy', 'Non-Cooperation Movement', 'Civil Disobedience'] },
          { name: 'Resources, Agriculture & Minerals', topics: ['Soil Classification', 'Cropping Seasons', 'Energy Conservation'] },
          { name: 'Power Sharing & Federalism', topics: ['Belgium vs Sri Lanka', 'Three-Tier Governance', 'Decentralization'] },
          { name: 'Development & Sectors of Economy', topics: ['HDI Indicators', 'GDP & Organized Sector', 'Money & Credit'] },
        ],
      },
    ],
  },
  cuet_ug: {
    id: 'cuet_ug',
    name: 'CUET UG',
    shortName: 'CUET UG',
    conductingBody: 'NTA',
    portalName: 'cuetug.nta.nic.in',
    portalUrl: 'https://cuetug.nta.nic.in',
    pyqPortalUrl: 'https://nta.gov.in',
    markingSummary: '+5 correct · -1 wrong',
    correctMarks: 5,
    incorrectMarks: -1,
    numericalIncorrectMarks: -1,
    supportsNumerical: true,
    defaultDurationMinutes: 25,
    subjects: [
      {
        id: 'general_test',
        name: 'General Test',
        chapters: [
          { name: 'Quantitative Aptitude', topics: ['Percentages & Profit-Loss', 'Ratio & Proportion', 'Time, Speed & Work'] },
          { name: 'Logical Reasoning', topics: ['Number & Letter Series', 'Syllogisms', 'Blood Relations & Coding'] },
          { name: 'Data Interpretation', topics: ['Bar & Line Charts', 'Tables & Averages', 'Percentage Growth'] },
          { name: 'Current Affairs & GK', topics: ['Indian Polity Basics', 'Science & Space', 'Awards & Geography'] },
        ],
      },
      {
        id: 'english',
        name: 'English Language',
        chapters: [
          { name: 'Reading Comprehension', topics: ['Factual Passages', 'Inference & Tone', 'Vocabulary in Context'] },
          { name: 'Verbal Ability', topics: ['Para Jumbles', 'Synonyms & Antonyms', 'Idioms & Phrases'] },
        ],
      },
      {
        id: 'physics',
        name: 'Physics (Domain)',
        chapters: [
          { name: 'Electrostatics & Current', topics: ['Coulomb Law', 'Capacitors', 'Kirchhoff Rules'] },
          { name: 'Optics & Modern Physics', topics: ['Lens Combinations', 'Wave Interference', 'Atoms & Nuclei'] },
        ],
      },
      {
        id: 'chemistry',
        name: 'Chemistry (Domain)',
        chapters: [
          { name: 'Solutions & Electrochemistry', topics: ['Colligative Properties', 'Nernst Equation', 'Kinetics'] },
          { name: 'Organic & Coordination', topics: ['Haloalkanes', 'Aldehydes & Ketones', 'CFT & Ligands'] },
        ],
      },
      {
        id: 'mathematics',
        name: 'Mathematics (Domain)',
        chapters: [
          { name: 'Algebra & Matrices', topics: ['Determinants', 'Linear Programming', 'Relations & Functions'] },
          { name: 'Calculus & Probability', topics: ['Derivatives', 'Definite Integrals', 'Distributions'] },
        ],
      },
    ],
  },
};

export const EXAM_LIST: ExamSpec[] = [
  EXAM_CATALOG.jee_main,
  EXAM_CATALOG.jee_advanced,
  EXAM_CATALOG.neet_ug,
  EXAM_CATALOG.cbse_12,
  EXAM_CATALOG.cbse_10,
  EXAM_CATALOG.cuet_ug,
];

export const STUDENT_CLASSES = [
  { id: 'class_10', label: 'Class 10' },
  { id: 'class_11', label: 'Class 11' },
  { id: 'class_12', label: 'Class 12' },
  { id: 'dropper', label: 'Dropper / Repeater' },
] as const;

export function getExamSpec(examId: ExamId): ExamSpec {
  return EXAM_CATALOG[examId] ?? EXAM_CATALOG.jee_main;
}

export const DEPARTMENT_CATALOG: Record<
  'jee' | 'neet' | 'cbse_12' | 'cbse_10' | 'cuet',
  {
    id: 'jee' | 'neet' | 'cbse_12' | 'cbse_10' | 'cuet';
    name: string;
    shortName: string;
    description: string;
    exams: ExamId[];
    subjects: string[];
  }
> = {
  jee: {
    id: 'jee',
    name: 'JEE Community',
    shortName: 'JEE',
    description: 'Shared doubts, derivations, voice notes, and strategy for JEE Main & Advanced aspirants.',
    exams: ['jee_main', 'jee_advanced'],
    subjects: ['Physics', 'Chemistry', 'Mathematics'],
  },
  neet: {
    id: 'neet',
    name: 'NEET Community',
    shortName: 'NEET',
    description: 'Shared Biology, Physics, and Chemistry doubts, NCERT traps, and revision notes for NEET UG.',
    exams: ['neet_ug'],
    subjects: ['Biology', 'Physics', 'Chemistry'],
  },
  cbse_12: {
    id: 'cbse_12',
    name: 'CBSE Class 12 Community',
    shortName: 'CBSE 12',
    description: 'Board paper discussions, derivations, sample papers, and study notes for Class 12.',
    exams: ['cbse_12'],
    subjects: ['Physics', 'Chemistry', 'Mathematics', 'Biology'],
  },
  cbse_10: {
    id: 'cbse_10',
    name: 'CBSE Class 10 Community',
    shortName: 'CBSE 10',
    description: 'Science, Maths, and Social Science doubts and tips for Class 10 board students.',
    exams: ['cbse_10'],
    subjects: ['Mathematics', 'Science', 'Social Science'],
  },
  cuet: {
    id: 'cuet',
    name: 'CUET UG Community',
    shortName: 'CUET',
    description: 'General Test, English, and domain-subject practice discussions for CUET aspirants.',
    exams: ['cuet_ug'],
    subjects: ['General Test', 'English', 'Physics', 'Chemistry', 'Mathematics'],
  },
};

export function getDepartmentForExam(examId: ExamId): 'jee' | 'neet' | 'cbse_12' | 'cbse_10' | 'cuet' {
  if (examId === 'jee_main' || examId === 'jee_advanced') return 'jee';
  if (examId === 'neet_ug') return 'neet';
  if (examId === 'cbse_12') return 'cbse_12';
  if (examId === 'cbse_10') return 'cbse_10';
  return 'cuet';
}
