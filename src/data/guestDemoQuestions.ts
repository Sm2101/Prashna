import type { ExamId, GeneratedQuestion } from '../types/exam';

const METER_BRIDGE_SVG = `<svg viewBox="0 0 520 230" xmlns="http://www.w3.org/2000/svg">
  <rect x="0" y="0" width="520" height="230" fill="#ffffff"/>
  <path d="M55 155 L55 70 L105 70 M205 70 L260 70 L260 112 M315 70 L465 70 L465 155" stroke="#1e293b" stroke-width="3" fill="none" stroke-linecap="round"/>
  <rect x="105" y="54" width="100" height="32" rx="4" fill="#eff6ff" stroke="#1d4ed8" stroke-width="2"/>
  <text x="155" y="75" text-anchor="middle" font-family="system-ui, sans-serif" font-size="14" font-weight="700" fill="#1e3a8a">R (Left)</text>
  <rect x="215" y="54" width="100" height="32" rx="4" fill="#eff6ff" stroke="#1d4ed8" stroke-width="2"/>
  <text x="265" y="75" text-anchor="middle" font-family="system-ui, sans-serif" font-size="14" font-weight="700" fill="#1e3a8a">S (Right)</text>
  <line x1="205" y1="70" x2="215" y2="70" stroke="#1e293b" stroke-width="3"/>
  <path d="M210 70 L210 112" stroke="#1e293b" stroke-width="2" fill="none"/>
  <circle cx="210" cy="126" r="14" fill="#ffffff" stroke="#1e293b" stroke-width="2"/>
  <text x="210" y="131" text-anchor="middle" font-family="system-ui, sans-serif" font-size="13" font-weight="700" fill="#0f172a">G</text>
  <line x1="210" y1="140" x2="210" y2="152" stroke="#1e293b" stroke-width="2"/>
  <polygon points="210,160 205,149 215,149" fill="#dc2626"/>
  <line x1="55" y1="162" x2="465" y2="162" stroke="#0f172a" stroke-width="3"/>
  <circle cx="55" cy="162" r="4" fill="#0f172a"/>
  <circle cx="465" cy="162" r="4" fill="#0f172a"/>
  <text x="45" y="166" text-anchor="end" font-family="system-ui, sans-serif" font-size="12" font-weight="700" fill="#0f172a">A</text>
  <text x="475" y="166" text-anchor="start" font-family="system-ui, sans-serif" font-size="12" font-weight="700" fill="#0f172a">C</text>
  <text x="210" y="178" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="#dc2626">D (null point)</text>
  <line x1="55" y1="196" x2="210" y2="196" stroke="#15803d" stroke-width="1.5" stroke-dasharray="4 3"/>
  <text x="132" y="213" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" font-weight="700" fill="#15803d">l₁ = 40 cm</text>
  <line x1="210" y1="196" x2="465" y2="196" stroke="#475569" stroke-width="1.5" stroke-dasharray="4 3"/>
  <text x="338" y="213" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" font-weight="600" fill="#475569">100 − l₁ = 60 cm</text>
</svg>`;

const PROJECTILE_SVG = `<svg viewBox="0 0 500 220" xmlns="http://www.w3.org/2000/svg">
  <rect x="0" y="0" width="500" height="220" fill="#ffffff"/>
  <line x1="50" y1="180" x2="460" y2="180" stroke="#1e293b" stroke-width="2"/>
  <line x1="50" y1="180" x2="50" y2="25" stroke="#1e293b" stroke-width="2"/>
  <polygon points="466,180 456,175 456,185" fill="#1e293b"/>
  <polygon points="50,19 45,29 55,29" fill="#1e293b"/>
  <path d="M50 180 Q 245 -10 440 180" fill="none" stroke="#1d4ed8" stroke-width="3"/>
  <line x1="50" y1="180" x2="145" y2="125" stroke="#dc2626" stroke-width="2.5"/>
  <polygon points="150,122 138,123 144,132" fill="#dc2626"/>
  <path d="M92 180 A 42 42 0 0 0 86 159" fill="none" stroke="#dc2626" stroke-width="1.8"/>
  <text x="108" y="170" font-family="system-ui, sans-serif" font-size="12" font-weight="700" fill="#dc2626">30°</text>
  <text x="128" y="114" font-family="system-ui, sans-serif" font-size="12" font-weight="700" fill="#dc2626">u = 20 m/s</text>
  <line x1="245" y1="85" x2="245" y2="180" stroke="#15803d" stroke-width="1.8" stroke-dasharray="5 4"/>
  <circle cx="245" cy="85" r="4" fill="#15803d"/>
  <text x="255" y="135" font-family="system-ui, sans-serif" font-size="12" font-weight="700" fill="#15803d">H = ?</text>
  <text x="245" y="202" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" fill="#475569">Horizontal range R</text>
  <text x="36" y="34" text-anchor="end" font-family="system-ui, sans-serif" font-size="12" font-weight="600" fill="#1e293b">y</text>
  <text x="462" y="198" text-anchor="end" font-family="system-ui, sans-serif" font-size="12" font-weight="600" fill="#1e293b">x</text>
</svg>`;

const METER_BRIDGE_Q: GeneratedQuestion = {
  id: 'demo_meter_bridge',
  exam: 'jee_main',
  subject: 'Physics',
  chapter: 'Current Electricity',
  topic: 'Meter Bridge',
  questionType: 'mcq',
  sourceType: 'pyq',
  sourceLabel: 'Classic Exam PYQ Pattern',
  difficulty: 'exam',
  prompt:
    'In a meter bridge experiment shown below, the null point is obtained at $40\\text{ cm}$ from the left end. When a resistance of $12\\ \\Omega$ is connected in parallel with the resistor $S$ in the right gap, the null point shifts by $10\\text{ cm}$ towards the right end. Find the resistance $R$ in the left gap.',
  diagram: {
    svg: METER_BRIDGE_SVG,
    caption: 'Meter bridge setup with null point D at 40 cm from end A',
    kind: 'circuit',
  },
  options: ['$4\\ \\Omega$', '$6\\ \\Omega$', '$8\\ \\Omega$', '$12\\ \\Omega$'],
  correctAnswer: '$4\\ \\Omega$',
  hint: 'Apply $\\frac{R}{S} = \\frac{l}{100-l}$ before and after connecting $12\\ \\Omega$ in parallel with $S$.',
  explanation:
    'Initially, $l_1 = 40\\text{ cm}$, so $\\frac{R}{S} = \\frac{40}{60} = \\frac{2}{3} \\Rightarrow S = 1.5R$. After connecting $12\\ \\Omega$ in parallel with $S$, the new resistance is $S\' = \\frac{12S}{12+S}$ and the new null point is $l_2 = 50\\text{ cm}$. Thus $\\frac{R}{S\'} = \\frac{50}{50} = 1 \\Rightarrow R = S\' = \\frac{12S}{12+S}$. Substituting $S = 1.5R$ gives $12 + 1.5R = 12(1.5) = 18 \\Rightarrow 1.5R = 6 \\Rightarrow R = \\frac{6}{1.5} = 4\\ \\Omega$.',
  citationUrl: 'https://jeemain.nta.nic.in/',
};

export const GUEST_DEMO_EXAMS: { id: ExamId; label: string }[] = [
  { id: 'jee_main', label: 'JEE Main' },
  { id: 'neet_ug', label: 'NEET UG' },
  { id: 'cbse_12', label: 'CBSE 12' },
  { id: 'cuet_ug', label: 'CUET UG' },
];

export const GUEST_DEMO_SETS: Record<ExamId, GeneratedQuestion[]> = {
  jee_main: [
    METER_BRIDGE_Q,
    {
      id: 'demo_jee_proj',
      exam: 'jee_main',
      subject: 'Physics',
      chapter: 'Kinematics',
      topic: 'Projectile Motion',
      questionType: 'mcq',
      sourceType: 'pyq',
      sourceLabel: 'Kinematics Standard',
      difficulty: 'foundation',
      prompt:
        'A projectile is fired from level ground with speed $u = 20\\text{ m/s}$ at an angle of $30^\\circ$ above the horizontal (take $g = 10\\text{ m/s}^2$). What is the maximum height $H$ attained?',
      diagram: {
        svg: PROJECTILE_SVG,
        caption: 'Projectile launched at 30° with initial speed 20 m/s',
        kind: 'physics',
      },
      options: ['$5\\text{ m}$', '$10\\text{ m}$', '$15\\text{ m}$', '$20\\text{ m}$'],
      correctAnswer: '$5\\text{ m}$',
      hint: 'Use $H = \\frac{u^2 \\sin^2\\theta}{2g}$ with $\\sin 30^\\circ = \\frac{1}{2}$.',
      explanation:
        'Vertical component $u_y = u\\sin 30^\\circ = 20 \\times \\frac{1}{2} = 10\\text{ m/s}$. Therefore $H = \\frac{u_y^2}{2g} = \\frac{100}{20} = 5\\text{ m}$.',
      citationUrl: 'https://jeemain.nta.nic.in/',
    },
    {
      id: 'demo_jee_chem',
      exam: 'jee_main',
      subject: 'Chemistry',
      chapter: 'Chemical Equilibrium',
      topic: 'Relation between Kp and Kc',
      questionType: 'mcq',
      sourceType: 'pyq',
      sourceLabel: 'JEE Main Equilibrium',
      difficulty: 'foundation',
      prompt:
        'For the reaction $\\text{N}_2(g) + 3\\text{H}_2(g) \\rightleftharpoons 2\\text{NH}_3(g)$, the value of $\\frac{K_p}{K_c}$ is equal to:',
      options: ['$(RT)^{-2}$', '$(RT)^{-1}$', '$(RT)^{2}$', '$RT$'],
      correctAnswer: '$(RT)^{-2}$',
      hint: 'Recall $K_p = K_c (RT)^{\\Delta n_g}$.',
      explanation:
        '$\\Delta n_g = n_{\\text{products}} - n_{\\text{reactants}} = 2 - (1 + 3) = -2$. Hence $\\frac{K_p}{K_c} = (RT)^{-2}$.',
      citationUrl: 'https://jeemain.nta.nic.in/',
    },
    {
      id: 'demo_jee_math_int',
      exam: 'jee_main',
      subject: 'Mathematics',
      chapter: 'Definite Integration',
      topic: 'Properties of Definite Integrals',
      questionType: 'mcq',
      sourceType: 'pyq',
      sourceLabel: 'JEE Main Calculus',
      difficulty: 'exam',
      prompt:
        'Evaluate the definite integral $I = \\int_0^{\\pi/2} \\frac{\\sin x}{\\sin x + \\cos x}\\,dx$.',
      options: ['$\\frac{\\pi}{4}$', '$\\frac{\\pi}{2}$', '$1$', '$\\frac{\\pi}{3}$'],
      correctAnswer: '$\\frac{\\pi}{4}$',
      hint: 'Replace $x$ with $\\frac{\\pi}{2} - x$ and add the two integrals.',
      explanation:
        'Using $\\int_0^a f(x)\\,dx = \\int_0^a f(a-x)\\,dx$, we get $I = \\int_0^{\\pi/2} \\frac{\\cos x}{\\cos x + \\sin x}\\,dx$. Adding gives $2I = \\int_0^{\\pi/2} 1\\,dx = \\frac{\\pi}{2} \\Rightarrow I = \\frac{\\pi}{4}$.',
      citationUrl: 'https://jeemain.nta.nic.in/',
    },
    {
      id: 'demo_jee_math_quad',
      exam: 'jee_main',
      subject: 'Mathematics',
      chapter: 'Quadratic Equations',
      topic: 'Modulus Equations',
      questionType: 'mcq',
      sourceType: 'pyq',
      sourceLabel: 'JEE Main Algebra',
      difficulty: 'exam',
      prompt:
        'The total number of distinct real solutions of the equation $x^2 - 5|x| + 6 = 0$ is:',
      options: ['$4$', '$2$', '$3$', '$0$'],
      correctAnswer: '$4$',
      hint: 'Substitute $t = |x| \\ge 0$ and factor the quadratic in $t$.',
      explanation:
        'Let $t = |x| \\ge 0$. Then $t^2 - 5t + 6 = (t-2)(t-3) = 0$, giving $t = 2$ or $t = 3$. Since both are positive, $x \\in \\{-3, -2, 2, 3\\}$, which is $4$ real solutions.',
      citationUrl: 'https://jeemain.nta.nic.in/',
    },
  ],
  neet_ug: [
    {
      id: 'demo_neet_bio_1',
      exam: 'neet_ug',
      subject: 'Biology',
      chapter: 'Cell: The Unit of Life',
      topic: 'Endoplasmic Reticulum',
      questionType: 'mcq',
      sourceType: 'pyq',
      sourceLabel: 'NEET NCERT Pattern',
      difficulty: 'foundation',
      prompt:
        'In eukaryotic animal cells, the major site for synthesis of lipids and steroid hormones is the:',
      options: [
        'Smooth Endoplasmic Reticulum (SER)',
        'Rough Endoplasmic Reticulum (RER)',
        'Lysosome',
        'Peroxisome',
      ],
      correctAnswer: 'Smooth Endoplasmic Reticulum (SER)',
      hint: 'RER has ribosomes for proteins; the smooth form lacks ribosomes.',
      explanation:
        'The Smooth Endoplasmic Reticulum (SER) lacks attached ribosomes and is the primary site for synthesis of lipids and steroidal hormones in animal cells.',
      citationUrl: 'https://neet.nta.nic.in/',
    },
    {
      id: 'demo_neet_bio_2',
      exam: 'neet_ug',
      subject: 'Biology',
      chapter: 'Body Fluids and Circulation',
      topic: 'Conducting System of Heart',
      questionType: 'mcq',
      sourceType: 'pyq',
      sourceLabel: 'NEET NCERT Pattern',
      difficulty: 'foundation',
      prompt: 'The sino-atrial (SA) node, known as the pacemaker of the human heart, is located in the:',
      options: [
        'Right upper corner of the right atrium',
        'Lower-left corner of the right atrium',
        'Upper-left corner of the left atrium',
        'Inter-ventricular septum',
      ],
      correctAnswer: 'Right upper corner of the right atrium',
      hint: 'It initiates the rhythmic contractile activity near the superior vena cava.',
      explanation:
        'As per NCERT, the patch of nodal tissue called the sino-atrial node (SAN) is present in the right upper corner of the right atrium.',
      citationUrl: 'https://neet.nta.nic.in/',
    },
    {
      id: 'demo_neet_chem_1',
      exam: 'neet_ug',
      subject: 'Chemistry',
      chapter: 'd- and f-Block Elements',
      topic: 'Oxidation State',
      questionType: 'mcq',
      sourceType: 'pyq',
      sourceLabel: 'NEET Inorganic Pattern',
      difficulty: 'foundation',
      prompt: 'What is the oxidation state of chromium ($\\text{Cr}$) in $\\text{K}_2\\text{Cr}_2\\text{O}_7$?',
      options: ['$+6$', '$+3$', '$+4$', '$+7$'],
      correctAnswer: '$+6$',
      hint: 'Sum of oxidation numbers in a neutral compound is zero.',
      explanation:
        '$2(+1) + 2x + 7(-2) = 0 \\Rightarrow 2 + 2x - 14 = 0 \\Rightarrow 2x = 12 \\Rightarrow x = +6$.',
      citationUrl: 'https://neet.nta.nic.in/',
    },
    {
      id: 'demo_neet_phy_1',
      exam: 'neet_ug',
      subject: 'Physics',
      chapter: 'Current Electricity',
      topic: 'Parallel Resistors',
      questionType: 'mcq',
      sourceType: 'pyq',
      sourceLabel: 'NEET Physics Pattern',
      difficulty: 'foundation',
      prompt:
        'A $6\\ \\Omega$ resistor and a $3\\ \\Omega$ resistor are connected in parallel across a $6\\text{ V}$ ideal battery. What total current is drawn from the battery?',
      options: ['$3\\text{ A}$', '$2\\text{ A}$', '$1.5\\text{ A}$', '$0.67\\text{ A}$'],
      correctAnswer: '$3\\text{ A}$',
      hint: 'Find $R_{eq} = \\frac{R_1 R_2}{R_1 + R_2}$, then use Ohm’s law.',
      explanation:
        '$R_{eq} = \\frac{6 \\times 3}{6 + 3} = \\frac{18}{9} = 2\\ \\Omega$. Total current $I = \\frac{V}{R_{eq}} = \\frac{6}{2} = 3\\text{ A}$.',
      citationUrl: 'https://neet.nta.nic.in/',
    },
    {
      id: 'demo_neet_bio_3',
      exam: 'neet_ug',
      subject: 'Biology',
      chapter: 'Photosynthesis in Higher Plants',
      topic: 'Calvin Cycle',
      questionType: 'mcq',
      sourceType: 'pyq',
      sourceLabel: 'NEET NCERT Pattern',
      difficulty: 'foundation',
      prompt: 'Which enzyme catalyzes the primary carboxylation step of the Calvin cycle?',
      options: ['RuBisCO', 'PEP carboxylase', 'Catalase', 'DNA polymerase'],
      correctAnswer: 'RuBisCO',
      hint: 'It is the most abundant enzyme on Earth.',
      explanation:
        'RuBisCO (Ribulose-1,5-bisphosphate carboxylase-oxygenase) catalyzes the fixation of $\\text{CO}_2$ with RuBP in the stroma of chloroplasts.',
      citationUrl: 'https://neet.nta.nic.in/',
    },
  ],
  cbse_12: [
    METER_BRIDGE_Q,
    {
      id: 'demo_cbse_flux',
      exam: 'cbse_12',
      subject: 'Physics',
      chapter: 'Electric Charges and Fields',
      topic: 'Electric Flux',
      questionType: 'mcq',
      sourceType: 'pyq',
      sourceLabel: 'CBSE Board Pattern',
      difficulty: 'foundation',
      prompt: 'The SI unit of electric flux is:',
      options: [
        '$\\text{N}\\cdot\\text{m}^2\\cdot\\text{C}^{-1}$',
        '$\\text{N}\\cdot\\text{C}^{-1}$',
        '$\\text{J}\\cdot\\text{C}^{-1}$',
        '$\\text{C}\\cdot\\text{m}$',
      ],
      correctAnswer: '$\\text{N}\\cdot\\text{m}^2\\cdot\\text{C}^{-1}$',
      hint: 'Electric flux is $\\Phi_E = \\vec{E} \\cdot \\vec{A}$.',
      explanation:
        'Since $E$ has unit $\\text{N/C}$ and area $A$ has unit $\\text{m}^2$, the SI unit of electric flux is $\\text{N}\\cdot\\text{m}^2\\cdot\\text{C}^{-1}$ (equivalently $\\text{V}\\cdot\\text{m}$).',
      citationUrl: 'https://cbseacademic.nic.in/',
    },
    {
      id: 'demo_cbse_kinetics',
      exam: 'cbse_12',
      subject: 'Chemistry',
      chapter: 'Chemical Kinetics',
      topic: 'Order of Reaction',
      questionType: 'mcq',
      sourceType: 'pyq',
      sourceLabel: 'CBSE Board Pattern',
      difficulty: 'foundation',
      prompt:
        'A chemical reaction has rate constant units $\\text{L}\\cdot\\text{mol}^{-1}\\cdot\\text{s}^{-1}$. What is the order of this reaction?',
      options: ['Second order ($n=2$)', 'First order ($n=1$)', 'Zero order ($n=0$)', 'Third order ($n=3$)'],
      correctAnswer: 'Second order ($n=2$)',
      hint: 'Unit of $k$ for order $n$ is $(\\text{mol}\\cdot\\text{L}^{-1})^{1-n}\\text{s}^{-1}$.',
      explanation:
        'Setting $1 - n = -1$ gives $n = 2$, so the reaction is second order.',
      citationUrl: 'https://cbseacademic.nic.in/',
    },
    {
      id: 'demo_cbse_deriv',
      exam: 'cbse_12',
      subject: 'Mathematics',
      chapter: 'Continuity and Differentiability',
      topic: 'Chain Rule',
      questionType: 'mcq',
      sourceType: 'pyq',
      sourceLabel: 'CBSE Board Pattern',
      difficulty: 'foundation',
      prompt: 'Find $\\frac{d}{dx}[\\sin(x^2)]$.',
      options: ['$2x\\cos(x^2)$', '$\\cos(x^2)$', '$2x\\sin(x^2)$', '$-2x\\cos(x^2)$'],
      correctAnswer: '$2x\\cos(x^2)$',
      hint: 'Apply the chain rule: derivative of outer times derivative of inner.',
      explanation:
        'Differentiating $\\sin(x^2)$ gives $\\cos(x^2) \\cdot \\frac{d}{dx}(x^2) = 2x\\cos(x^2)$.',
      citationUrl: 'https://cbseacademic.nic.in/',
    },
    {
      id: 'demo_cbse_det',
      exam: 'cbse_12',
      subject: 'Mathematics',
      chapter: 'Determinants',
      topic: 'Properties of Determinants',
      questionType: 'mcq',
      sourceType: 'pyq',
      sourceLabel: 'CBSE Board Pattern',
      difficulty: 'foundation',
      prompt: 'If $A$ is a $3 \\times 3$ square matrix with $|A| = 5$, then $|2A|$ equals:',
      options: ['$40$', '$10$', '$15$', '$25$'],
      correctAnswer: '$40$',
      hint: 'For an $n \\times n$ matrix, $|kA| = k^n |A|$.',
      explanation:
        'Since $n = 3$, $|2A| = 2^3 |A| = 8 \\times 5 = 40$.',
      citationUrl: 'https://cbseacademic.nic.in/',
    },
  ],
  cuet_ug: [
    {
      id: 'demo_cuet_opt',
      exam: 'cuet_ug',
      subject: 'Physics',
      chapter: 'Ray Optics',
      topic: 'Power of a Lens',
      questionType: 'mcq',
      sourceType: 'pyq',
      sourceLabel: 'CUET Domain Pattern',
      difficulty: 'foundation',
      prompt: 'What is the focal length of a convex lens having power $+4\\text{ D}$?',
      options: ['$+25\\text{ cm}$', '$+40\\text{ cm}$', '$-25\\text{ cm}$', '$+50\\text{ cm}$'],
      correctAnswer: '$+25\\text{ cm}$',
      hint: '$f(\\text{m}) = \\frac{1}{P(\\text{D})}$.',
      explanation:
        '$f = \\frac{1}{+4}\\text{ m} = +0.25\\text{ m} = +25\\text{ cm}$.',
      citationUrl: 'https://cuetug.nta.nic.in/',
    },
    {
      id: 'demo_cuet_chem',
      exam: 'cuet_ug',
      subject: 'Chemistry',
      chapter: 'Haloalkanes and Haloarenes',
      topic: 'Optical Isomerism',
      questionType: 'mcq',
      sourceType: 'pyq',
      sourceLabel: 'CUET Domain Pattern',
      difficulty: 'foundation',
      prompt: 'Which of the following compounds exhibits optical isomerism?',
      options: ['2-Bromobutane', '1-Bromobutane', '2-Bromopropane', 'Bromoethane'],
      correctAnswer: '2-Bromobutane',
      hint: 'Look for a carbon atom bonded to four different groups.',
      explanation:
        'In 2-bromobutane ($\\text{CH}_3\\text{CH(Br)CH}_2\\text{CH}_3$), C-2 is attached to four different groups ($-\\text{H}, -\\text{Br}, -\\text{CH}_3, -\\text{C}_2\\text{H}_5$), making it chiral.',
      citationUrl: 'https://cuetug.nta.nic.in/',
    },
    {
      id: 'demo_cuet_math',
      exam: 'cuet_ug',
      subject: 'Mathematics',
      chapter: 'Limits and Continuity',
      topic: 'Trigonometric Limits',
      questionType: 'mcq',
      sourceType: 'pyq',
      sourceLabel: 'CUET Domain Pattern',
      difficulty: 'foundation',
      prompt: 'Evaluate $\\lim_{x \\to 0} \\frac{\\sin(5x)}{x}$.',
      options: ['$5$', '$1$', '$0$', '$\\frac{1}{5}$'],
      correctAnswer: '$5$',
      hint: 'Multiply numerator and denominator by $5$.',
      explanation:
        '$\\lim_{x \\to 0} 5 \\cdot \\frac{\\sin(5x)}{5x} = 5 \\times 1 = 5$.',
      citationUrl: 'https://cuetug.nta.nic.in/',
    },
    {
      id: 'demo_cuet_phy_photon',
      exam: 'cuet_ug',
      subject: 'Physics',
      chapter: 'Dual Nature of Radiation',
      topic: 'Photon Energy',
      questionType: 'mcq',
      sourceType: 'pyq',
      sourceLabel: 'CUET Domain Pattern',
      difficulty: 'foundation',
      prompt: 'The energy of a single photon of frequency $\\nu$ is given by:',
      options: ['$h\\nu$', '$\\frac{h}{\\nu}$', '$h\\nu^2$', '$\\frac{\\nu}{h}$'],
      correctAnswer: '$h\\nu$',
      hint: 'Planck’s quantum relation connects energy and frequency linearly.',
      explanation:
        'According to Planck’s quantum theory, each photon carries energy $E = h\\nu = \\frac{hc}{\\lambda}$.',
      citationUrl: 'https://cuetug.nta.nic.in/',
    },
    {
      id: 'demo_cuet_ph',
      exam: 'cuet_ug',
      subject: 'Chemistry',
      chapter: 'Equilibrium',
      topic: 'pH Calculation',
      questionType: 'mcq',
      sourceType: 'pyq',
      sourceLabel: 'CUET Domain Pattern',
      difficulty: 'foundation',
      prompt: 'What is the pH of a $0.001\\text{ M}$ aqueous solution of $\\text{HCl}$ at $25^\\circ\\text{C}$?',
      options: ['$3$', '$1$', '$4$', '$11$'],
      correctAnswer: '$3$',
      hint: '$\\text{HCl}$ is a strong acid, so $[\\text{H}^+] = 10^{-3}\\text{ M}$.',
      explanation:
        '$\\text{pH} = -\\log_{10}[\\text{H}^+] = -\\log_{10}(10^{-3}) = 3$.',
      citationUrl: 'https://cuetug.nta.nic.in/',
    },
  ],
  jee_advanced: [],
  cbse_10: [],
};

export function getDemoQuestionsForExam(exam: ExamId): GeneratedQuestion[] {
  const list = GUEST_DEMO_SETS[exam];
  if (list && list.length > 0) return list;
  return GUEST_DEMO_SETS.jee_main;
}
