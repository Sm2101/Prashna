/**
 * Deterministic textbook-grade SVG diagram generators for Indian exam questions
 * (JEE Main, JEE Advanced, NEET UG, CBSE 10/12, CUET UG).
 *
 * Also provides LaTeX-to-Unicode cleanup for SVG text nodes so raw `$R$` or
 * `$40\text{ cm}$` never appears inside figures.
 */

export type DiagramKind =
  | 'graph'
  | 'physics'
  | 'optics'
  | 'circuit'
  | 'geometry'
  | 'chemistry'
  | 'biology';

export interface DiagramSpec {
  template:
    | 'meter_bridge'
    | 'wheatstone_bridge'
    | 'circuit_loop'
    | 'projectile'
    | 'inclined_plane'
    | 'pulley_system'
    | 'ray_optics'
    | 'prism_optics'
    | 'graph_plot'
    | 'alkene_isomer'
    | 'benzene_ring'
    | 'triangle_geometry';
  caption?: string;
  // Shared optional text params
  title?: string;
  // Meter bridge
  leftLabel?: string;
  rightLabel?: string;
  shuntLabel?: string;
  nullPointCm?: number;
  shiftedNullPointCm?: number;
  // Wheatstone bridge
  r1?: string;
  r2?: string;
  r3?: string;
  r4?: string;
  batteryLabel?: string;
  // Circuit loop (series/RC/RL)
  components?: Array<{
    type: 'resistor' | 'capacitor' | 'inductor' | 'battery' | 'switch' | 'ammeter' | 'voltmeter';
    label?: string;
  }>;
  currentLabel?: string;
  // Projectile
  speedLabel?: string;
  angleDeg?: number;
  rangeLabel?: string;
  heightLabel?: string;
  // Inclined plane
  massLabel?: string;
  showFriction?: boolean;
  frictionLabel?: string;
  appliedForceLabel?: string;
  // Pulley
  leftMass?: string;
  rightMass?: string;
  showTension?: boolean;
  // Ray optics
  lensType?: 'convex_lens' | 'concave_lens' | 'concave_mirror' | 'convex_mirror';
  objectDistLabel?: string;
  focalLabel?: string;
  imageDistLabel?: string;
  objectBeyond2F?: boolean;
  // Prism
  apexAngleLabel?: string;
  incidentAngleLabel?: string;
  emergentAngleLabel?: string;
  deviationLabel?: string;
  // Graph plot
  xLabel?: string;
  yLabel?: string;
  xMin?: number;
  xMax?: number;
  yMin?: number;
  yMax?: number;
  series?: Array<{
    label?: string;
    color?: string;
    dashed?: boolean;
    fillArea?: boolean;
    points: Array<[number, number]>;
  }>;
  annotations?: Array<{
    x: number;
    y: number;
    label: string;
    dashedToAxes?: boolean;
  }>;
  // Alkene cis/trans or E/Z
  gTopLeft?: string;
  gBottomLeft?: string;
  gTopRight?: string;
  gBottomRight?: string;
  isomerLabel?: string;
  // Benzene ring
  substituents?: Record<string, string>; // "1".."6" -> label
  kekule?: boolean;
  // Triangle geometry
  labels?: [string, string, string];
  sideLabels?: [string, string, string]; // opposite A (BC), opposite B (CA), opposite C (AB)
  angleLabels?: [string, string, string];
  rightAngleAt?: 0 | 1 | 2;
}

const GREEK_MAP: Record<string, string> = {
  alpha: 'α',
  beta: 'β',
  gamma: 'γ',
  delta: 'δ',
  Delta: 'Δ',
  epsilon: 'ε',
  varepsilon: 'ε',
  zeta: 'ζ',
  eta: 'η',
  theta: 'θ',
  Theta: 'Θ',
  kappa: 'κ',
  lambda: 'λ',
  Lambda: 'Λ',
  mu: 'μ',
  nu: 'ν',
  xi: 'ξ',
  pi: 'π',
  Pi: 'Π',
  rho: 'ρ',
  sigma: 'σ',
  Sigma: 'Σ',
  tau: 'τ',
  phi: 'φ',
  varphi: 'φ',
  Phi: 'Φ',
  chi: 'χ',
  psi: 'ψ',
  omega: 'ω',
  Omega: 'Ω',
};

const SUB_MAP: Record<string, string> = {
  '0': '₀',
  '1': '₁',
  '2': '₂',
  '3': '₃',
  '4': '₄',
  '5': '₅',
  '6': '₆',
  '7': '₇',
  '8': '₈',
  '9': '₉',
  '+': '₊',
  '-': '₋',
};

const SUP_MAP: Record<string, string> = {
  '0': '⁰',
  '1': '¹',
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '8': '⁸',
  '9': '⁹',
  '+': '⁺',
  '-': '⁻',
};

export function cleanLatexForSvgText(raw: string): string {
  if (!raw) return '';
  let s = String(raw);
  // Strip surrounding math delimiters
  s = s.replace(/\$\$/g, '').replace(/\$/g, '');
  s = s.replace(/\\\(|\\\)/g, '').replace(/\\\[|\\\]/g, '');
  // Unwrap \text{...}, \mathrm{...}, \mathbf{...}, \mathit{...}, \unit{...}
  s = s.replace(/\\(?:text|mathrm|mathbf|mathit|operatorname|unit|mbox)\s*\{([^{}]*)\}/g, '$1');
  // Fractions
  s = s.replace(/\\(?:d|t)?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, '($1)/($2)');
  // Square roots
  s = s.replace(/\\sqrt\s*\{([^{}]*)\}/g, '√($1)');
  // Degree symbols
  s = s.replace(/\^\s*\{?\s*\\circ\s*\}?/g, '°');
  s = s.replace(/\\circ\b/g, '°');
  // Common operators & symbols
  s = s.replace(/\\times\b/g, '×');
  s = s.replace(/\\cdot\b/g, '·');
  s = s.replace(/\\pm\b/g, '±');
  s = s.replace(/\\mp\b/g, '∓');
  s = s.replace(/\\approx\b/g, '≈');
  s = s.replace(/\\neq\b/g, '≠');
  s = s.replace(/\\leq?\b/g, '≤');
  s = s.replace(/\\geq?\b/g, '≥');
  s = s.replace(/\\infty\b/g, '∞');
  s = s.replace(/\\rightarrow\b|\\to\b/g, '→');
  s = s.replace(/\\leftarrow\b/g, '←');
  s = s.replace(/\\parallel\b/g, '∥');
  s = s.replace(/\\perp\b/g, '⊥');
  s = s.replace(/\\angle\b/g, '∠');
  s = s.replace(/\\triangle\b/g, '△');
  s = s.replace(/\\vec\s*\{([^{}]*)\}/g, '$1⃗');
  s = s.replace(/\\hat\s*\{([^{}]*)\}/g, '$1̂');
  s = s.replace(/\\bar\s*\{([^{}]*)\}/g, '$1̄');
  s = s.replace(/\\,/g, ' ').replace(/\\;/g, ' ').replace(/\\quad/g, ' ');
  s = s.replace(/\\left|\\right/g, '');
  // Greek letters
  s = s.replace(/\\([A-Za-z]+)/g, (_m, cmd: string) => GREEK_MAP[cmd] ?? cmd);
  // Subscripts _{12} or _1
  s = s.replace(/_\{([0-9+-]+)\}/g, (_m, d: string) =>
    d.split('').map((c) => SUB_MAP[c] ?? c).join('')
  );
  s = s.replace(/_([0-9])/g, (_m, d: string) => SUB_MAP[d] ?? d);
  // Superscripts ^{2} or ^2
  s = s.replace(/\^\{([0-9+-]+)\}/g, (_m, d: string) =>
    d.split('').map((c) => SUP_MAP[c] ?? c).join('')
  );
  s = s.replace(/\^([0-9])/g, (_m, d: string) => SUP_MAP[d] ?? d);
  // Remaining braces
  s = s.replace(/[{}]/g, '');
  return s.replace(/\s{2,}/g, ' ').trim();
}

export function cleanSvgTextNodes(svg: string): string {
  return svg.replace(/(<(?:text|tspan)\b[^>]*>)([\s\S]*?)(<\/(?:text|tspan)>)/gi, (m, open, body, close) => {
    // Only touch pure text content (don't corrupt nested <tspan> tags)
    if (body.includes('<')) return m;
    const cleaned = cleanLatexForSvgText(body);
    return `${open}${escXml(cleaned)}${close}`;
  });
}

function escXml(str: string): string {
  return str
    .replace(/&(?!(?:amp|lt|gt|quot|apos);)/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function t(raw: string | undefined, fallback = ''): string {
  return escXml(cleanLatexForSvgText(raw ?? fallback));
}

function svgWrap(viewW: number, viewH: number, body: string): string {
  return `<svg viewBox="0 0 ${viewW} ${viewH}" xmlns="http://www.w3.org/2000/svg" font-family="system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif">
<defs>
  <marker id="arrDark" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
    <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#0f172a"/>
  </marker>
  <marker id="arrBlue" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
    <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#1d4ed8"/>
  </marker>
  <marker id="arrRed" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
    <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#dc2626"/>
  </marker>
  <marker id="arrGreen" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
    <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#059669"/>
  </marker>
  <pattern id="hatch" width="7" height="7" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
    <line x1="0" y1="0" x2="0" y2="7" stroke="#64748b" stroke-width="1.2"/>
  </pattern>
</defs>
<rect width="${viewW}" height="${viewH}" fill="#ffffff"/>
${body}
</svg>`;
}

function resistorPathH(x1: number, y: number, len: number, amp = 7, peaks = 6): string {
  const step = len / (peaks * 2);
  let d = `M ${x1.toFixed(1)} ${y.toFixed(1)}`;
  for (let i = 0; i < peaks * 2; i += 1) {
    const px = x1 + step * (i + 0.5);
    const py = y + (i % 2 === 0 ? -amp : amp);
    d += ` L ${px.toFixed(1)} ${py.toFixed(1)}`;
  }
  d += ` L ${(x1 + len).toFixed(1)} ${y.toFixed(1)}`;
  return d;
}

function resistorPathBetween(x1: number, y1: number, x2: number, y2: number, amp = 6.5, peaks = 5): string {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const total = Math.hypot(dx, dy);
  if (total < 1) return '';
  const ux = dx / total;
  const uy = dy / total;
  const nx = -uy;
  const ny = ux;
  const lead = total * 0.22;
  const bodyLen = total - lead * 2;
  const pts: string[] = [`M ${x1.toFixed(1)} ${y1.toFixed(1)}`];
  const sx = x1 + ux * lead;
  const sy = y1 + uy * lead;
  pts.push(`L ${sx.toFixed(1)} ${sy.toFixed(1)}`);
  const step = bodyLen / (peaks * 2);
  for (let i = 0; i < peaks * 2; i += 1) {
    const along = lead + step * (i + 0.5);
    const off = i % 2 === 0 ? -amp : amp;
    pts.push(`L ${(x1 + ux * along + nx * off).toFixed(1)} ${(y1 + uy * along + ny * off).toFixed(1)}`);
  }
  pts.push(`L ${(x2 - ux * lead).toFixed(1)} ${(y2 - uy * lead).toFixed(1)}`);
  pts.push(`L ${x2.toFixed(1)} ${y2.toFixed(1)}`);
  return pts.join(' ');
}

function batterySymbolH(cx: number, cy: number, vertical = false): string {
  if (vertical) {
    return `
      <line x1="${cx - 11}" y1="${cy - 4}" x2="${cx + 11}" y2="${cy - 4}" stroke="#0f172a" stroke-width="2"/>
      <line x1="${cx - 6}" y1="${cy + 3}" x2="${cx + 6}" y2="${cy + 3}" stroke="#0f172a" stroke-width="3.2"/>
    `;
  }
  return `
    <rect x="${cx - 8}" y="${cy - 14}" width="16" height="28" fill="#ffffff"/>
    <line x1="${cx - 6}" y1="${cy - 13}" x2="${cx - 6}" y2="${cy + 13}" stroke="#0f172a" stroke-width="2"/>
    <line x1="${cx - 1}" y1="${cy - 7}" x2="${cx - 1}" y2="${cy + 7}" stroke="#0f172a" stroke-width="3.2"/>
    <line x1="${cx + 3}" y1="${cy - 13}" x2="${cx + 3}" y2="${cy + 13}" stroke="#0f172a" stroke-width="2"/>
    <line x1="${cx + 8}" y1="${cy - 7}" x2="${cx + 8}" y2="${cy + 7}" stroke="#0f172a" stroke-width="3.2"/>
    <text x="${cx - 13}" y="${cy - 10}" font-size="10" font-weight="700" fill="#dc2626" text-anchor="middle">+</text>
    <text x="${cx + 14}" y="${cy - 10}" font-size="11" font-weight="700" fill="#1d4ed8" text-anchor="middle">−</text>
  `;
}

function renderMeterBridge(spec: DiagramSpec): string {
  const lCm = Math.max(10, Math.min(90, Number(spec.nullPointCm) || 40));
  const shiftedCm =
    typeof spec.shiftedNullPointCm === 'number' && spec.shiftedNullPointCm >= 10 && spec.shiftedNullPointCm <= 90
      ? spec.shiftedNullPointCm
      : undefined;

  const wireX1 = 60;
  const wireX2 = 380;
  const wireW = wireX2 - wireX1; // 320px -> 100cm
  const wireY = 178;
  const nullX = wireX1 + (lCm / 100) * wireW;
  const shiftedX = shiftedCm !== undefined ? wireX1 + (shiftedCm / 100) * wireW : undefined;

  const leftLbl = t(spec.leftLabel, 'R');
  const rightLbl = t(spec.rightLabel, 'S');
  const shuntLbl = spec.shuntLabel ? t(spec.shuntLabel) : '';

  const tickLines: string[] = [];
  for (let cm = 0; cm <= 100; cm += 10) {
    const tx = wireX1 + (cm / 100) * wireW;
    const major = cm % 20 === 0;
    tickLines.push(
      `<line x1="${tx.toFixed(1)}" y1="186" x2="${tx.toFixed(1)}" y2="${major ? 196 : 191}" stroke="#475569" stroke-width="${major ? 1.2 : 0.9}"/>`
    );
    if (major) {
      tickLines.push(
        `<text x="${tx.toFixed(1)}" y="207" font-size="9.5" fill="#475569" text-anchor="middle">${cm}</text>`
      );
    }
  }

  const shuntMarkup = shuntLbl
    ? `
      <g>
        <polyline points="256,74 256,34 275,34" fill="none" stroke="#1d4ed8" stroke-width="1.6" stroke-dasharray="4 3"/>
        <path d="${resistorPathH(275, 34, 54, 5.5, 5)}" fill="none" stroke="#1d4ed8" stroke-width="1.6"/>
        <polyline points="329,34 348,34 348,74" fill="none" stroke="#1d4ed8" stroke-width="1.6" stroke-dasharray="4 3"/>
        <circle cx="256" cy="74" r="2.8" fill="#1d4ed8"/>
        <circle cx="348" cy="74" r="2.8" fill="#1d4ed8"/>
        <text x="302" y="22" font-size="11" font-weight="700" fill="#1d4ed8" text-anchor="middle">${shuntLbl} (parallel)</text>
      </g>`
    : '';

  const shiftedMarkup =
    shiftedX !== undefined && Math.abs(shiftedX - nullX) > 10
      ? `
      <g opacity="0.8">
        <line x1="${shiftedX.toFixed(1)}" y1="138" x2="${shiftedX.toFixed(1)}" y2="${wireY - 4}" stroke="#059669" stroke-width="1.4" stroke-dasharray="3 3" marker-end="url(#arrGreen)"/>
        <text x="${shiftedX.toFixed(1)}" y="133" font-size="9.5" font-weight="700" fill="#059669" text-anchor="middle">J′ (${shiftedCm} cm)</text>
      </g>`
      : '';

  const body = `
    <!-- Thick copper/brass strips (NCERT Meter Bridge layout) -->
    <!-- Left L-strip -->
    <path d="M 48 66 H 96 V 82 H 64 V 182 H 48 Z" fill="#fef3c7" stroke="#b45309" stroke-width="1.5" stroke-linejoin="round"/>
    <!-- Center strip -->
    <rect x="176" y="66" width="88" height="16" rx="2" fill="#fef3c7" stroke="#b45309" stroke-width="1.5"/>
    <!-- Right L-strip -->
    <path d="M 344 66 H 392 V 182 H 376 V 82 H 344 Z" fill="#fef3c7" stroke="#b45309" stroke-width="1.5" stroke-linejoin="round"/>

    <!-- Binding screws -->
    <circle cx="88" cy="74" r="3" fill="#b45309"/>
    <circle cx="184" cy="74" r="3" fill="#b45309"/>
    <circle cx="220" cy="74" r="3.2" fill="#0f172a"/>
    <circle cx="256" cy="74" r="3" fill="#b45309"/>
    <circle cx="352" cy="74" r="3" fill="#b45309"/>
    <circle cx="56" cy="178" r="3.2" fill="#0f172a"/>
    <circle cx="384" cy="178" r="3.2" fill="#0f172a"/>

    <!-- Left Gap Resistor (R) -->
    <line x1="88" y1="74" x2="108" y2="74" stroke="#0f172a" stroke-width="1.8"/>
    <path d="${resistorPathH(108, 74, 56, 7.5, 6)}" fill="none" stroke="#0f172a" stroke-width="2" stroke-linejoin="round"/>
    <line x1="164" y1="74" x2="184" y2="74" stroke="#0f172a" stroke-width="1.8"/>
    <text x="136" y="57" font-size="12" font-weight="700" fill="#0f172a" text-anchor="middle">${leftLbl}</text>
    <text x="136" y="96" font-size="9.5" fill="#64748b" text-anchor="middle">Left Gap</text>

    <!-- Right Gap Resistor (S) -->
    <line x1="256" y1="74" x2="274" y2="74" stroke="#0f172a" stroke-width="1.8"/>
    <path d="${resistorPathH(274, 74, 56, 7.5, 6)}" fill="none" stroke="#0f172a" stroke-width="2" stroke-linejoin="round"/>
    <line x1="330" y1="74" x2="352" y2="74" stroke="#0f172a" stroke-width="1.8"/>
    <text x="302" y="57" font-size="12" font-weight="700" fill="#0f172a" text-anchor="middle">${rightLbl}</text>
    <text x="302" y="96" font-size="9.5" fill="#64748b" text-anchor="middle">Right Gap</text>

    ${shuntMarkup}

    <!-- Terminal B & Galvanometer path to Jockey D -->
    <text x="220" y="57" font-size="11.5" font-weight="700" fill="#0f172a" text-anchor="middle">B</text>
    <line x1="220" y1="74" x2="220" y2="108" stroke="#0f172a" stroke-width="1.8"/>
    <circle cx="220" cy="123" r="15" fill="#ffffff" stroke="#1d4ed8" stroke-width="2"/>
    <text x="220" y="127" font-size="12" font-weight="700" fill="#1d4ed8" text-anchor="middle">G</text>
    <line x1="214" y1="129" x2="227" y2="115" stroke="#1d4ed8" stroke-width="1.2" opacity="0.55"/>

    <!-- Wire from G to Jockey touching null point -->
    <polyline points="220,138 220,149 ${nullX.toFixed(1)},149 ${nullX.toFixed(1)},${wireY - 4}" fill="none" stroke="#dc2626" stroke-width="1.9"/>
    <polygon points="${(nullX - 5).toFixed(1)},${wireY - 11} ${(nullX + 5).toFixed(1)},${wireY - 11} ${nullX.toFixed(1)},${wireY - 1}" fill="#dc2626"/>
    <text x="${(nullX - 10).toFixed(1)}" y="167" font-size="11" font-weight="700" fill="#dc2626" text-anchor="end">D</text>

    ${shiftedMarkup}

    <!-- Uniform 100 cm Resistance Wire AC -->
    <line x1="${wireX1}" y1="${wireY}" x2="${wireX2}" y2="${wireY}" stroke="#0f172a" stroke-width="2.6"/>
    <text x="41" y="${wireY + 4}" font-size="12" font-weight="700" fill="#0f172a" text-anchor="end">A</text>
    <text x="399" y="${wireY + 4}" font-size="12" font-weight="700" fill="#0f172a" text-anchor="start">C</text>

    <!-- Wooden Meter Scale -->
    <rect x="${wireX1}" y="186" width="${wireW}" height="26" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.2" rx="2"/>
    ${tickLines.join('\n')}
    <text x="220" y="224" font-size="9.5" fill="#64748b" text-anchor="middle">Meter Scale (cm)</text>

    <!-- Dimension arrows for l and (100 - l) -->
    <line x1="${wireX1 + 2}" y1="162" x2="${(nullX - 3).toFixed(1)}" y2="162" stroke="#059669" stroke-width="1.4" marker-start="url(#arrGreen)" marker-end="url(#arrGreen)"/>
    <text x="${((wireX1 + nullX) / 2).toFixed(1)}" y="157" font-size="10.5" font-weight="700" fill="#059669" text-anchor="middle">${lCm} cm</text>

    <line x1="${(nullX + 3).toFixed(1)}" y1="162" x2="${wireX2 - 2}" y2="162" stroke="#1d4ed8" stroke-width="1.4" marker-start="url(#arrBlue)" marker-end="url(#arrBlue)"/>
    <text x="${((nullX + wireX2) / 2).toFixed(1)}" y="157" font-size="10.5" font-weight="700" fill="#1d4ed8" text-anchor="middle">${100 - lCm} cm</text>

    <!-- External Battery & Key Circuit at bottom -->
    <polyline points="56,181 56,246 175,246" fill="none" stroke="#0f172a" stroke-width="1.7"/>
    <polyline points="265,246 384,246 384,181" fill="none" stroke="#0f172a" stroke-width="1.7"/>
    <line x1="175" y1="246" x2="265" y2="246" stroke="#0f172a" stroke-width="1.7"/>
    ${batterySymbolH(198, 246)}
    <circle cx="242" cy="246" r="8" fill="#ffffff" stroke="#0f172a" stroke-width="1.6"/>
    <circle cx="242" cy="246" r="2.2" fill="#0f172a"/>
    <text x="242" y="264" font-size="10" font-weight="600" fill="#334155" text-anchor="middle">K</text>
    <text x="198" y="266" font-size="10" font-weight="600" fill="#334155" text-anchor="middle">E</text>
  `;
  return svgWrap(440, 276, body);
}

function renderWheatstoneBridge(spec: DiagramSpec): string {
  const r1 = t(spec.r1, 'R₁');
  const r2 = t(spec.r2, 'R₂');
  const r3 = t(spec.r3, 'R₃');
  const r4 = t(spec.r4, 'R₄');
  const bat = t(spec.batteryLabel, 'E');

  const A = { x: 80, y: 112 };
  const B = { x: 210, y: 34 };
  const C = { x: 340, y: 112 };
  const D = { x: 210, y: 190 };

  const body = `
    <path d="${resistorPathBetween(A.x, A.y, B.x, B.y)}" fill="none" stroke="#0f172a" stroke-width="2" stroke-linejoin="round"/>
    <path d="${resistorPathBetween(B.x, B.y, C.x, C.y)}" fill="none" stroke="#0f172a" stroke-width="2" stroke-linejoin="round"/>
    <path d="${resistorPathBetween(A.x, A.y, D.x, D.y)}" fill="none" stroke="#0f172a" stroke-width="2" stroke-linejoin="round"/>
    <path d="${resistorPathBetween(D.x, D.y, C.x, C.y)}" fill="none" stroke="#0f172a" stroke-width="2" stroke-linejoin="round"/>

    <!-- Center Galvanometer -->
    <line x1="${B.x}" y1="${B.y}" x2="${D.x}" y2="${D.y}" stroke="#1d4ed8" stroke-width="1.8"/>
    <circle cx="210" cy="112" r="16" fill="#ffffff" stroke="#1d4ed8" stroke-width="2"/>
    <text x="210" y="116" font-size="12" font-weight="700" fill="#1d4ed8" text-anchor="middle">G</text>

    <!-- Bottom Battery loop -->
    <polyline points="${A.x},${A.y} ${A.x},234 340,234 ${C.x},${C.y}" fill="none" stroke="#0f172a" stroke-width="1.7"/>
    ${batterySymbolH(210, 234)}
    <text x="210" y="256" font-size="11" font-weight="700" fill="#334155" text-anchor="middle">${bat}</text>

    <!-- Nodes -->
    ${[
      [A.x, A.y, 'A', -14, 4],
      [B.x, B.y, 'B', 0, -12],
      [C.x, C.y, 'C', 14, 4],
      [D.x, D.y, 'D', 15, 6],
    ]
      .map(
        ([x, y, lbl, dx, dy]) =>
          `<circle cx="${x}" cy="${y}" r="3.6" fill="#0f172a"/>
           <text x="${Number(x) + Number(dx)}" y="${Number(y) + Number(dy)}" font-size="12" font-weight="700" fill="#0f172a" text-anchor="middle">${lbl}</text>`
      )
      .join('')}

    <!-- Resistor Labels -->
    <text x="132" y="56" font-size="12" font-weight="700" fill="#0f172a" text-anchor="end">${r1}</text>
    <text x="288" y="56" font-size="12" font-weight="700" fill="#0f172a" text-anchor="start">${r2}</text>
    <text x="132" y="172" font-size="12" font-weight="700" fill="#0f172a" text-anchor="end">${r3}</text>
    <text x="288" y="172" font-size="12" font-weight="700" fill="#0f172a" text-anchor="start">${r4}</text>
  `;
  return svgWrap(420, 268, body);
}

function renderCircuitLoop(spec: DiagramSpec): string {
  const comps =
    Array.isArray(spec.components) && spec.components.length > 0
      ? spec.components.slice(0, 4)
      : [
          { type: 'resistor' as const, label: 'R' },
          { type: 'capacitor' as const, label: 'C' },
        ];
  const bat = t(spec.batteryLabel, 'E');
  const currentLbl = spec.currentLabel ? t(spec.currentLabel) : '';

  const segW = 280 / comps.length;
  const topMarkup = comps
    .map((c, idx) => {
      const sx = 70 + idx * segW;
      const cx = sx + segW / 2;
      const lbl = t(c.label, c.type === 'resistor' ? 'R' : c.type === 'capacitor' ? 'C' : c.type === 'inductor' ? 'L' : '');
      if (c.type === 'capacitor') {
        return `
          <rect x="${(cx - 8).toFixed(1)}" y="46" width="16" height="28" fill="#ffffff"/>
          <line x1="${(cx - 5).toFixed(1)}" y1="45" x2="${(cx - 5).toFixed(1)}" y2="75" stroke="#1d4ed8" stroke-width="2.4"/>
          <line x1="${(cx + 5).toFixed(1)}" y1="45" x2="${(cx + 5).toFixed(1)}" y2="75" stroke="#1d4ed8" stroke-width="2.4"/>
          <text x="${cx.toFixed(1)}" y="34" font-size="12" font-weight="700" fill="#1d4ed8" text-anchor="middle">${lbl}</text>`;
      }
      if (c.type === 'inductor') {
        const w = 44;
        const start = cx - w / 2;
        return `
          <rect x="${(start - 2).toFixed(1)}" y="48" width="${w + 4}" height="20" fill="#ffffff"/>
          <path d="M ${start.toFixed(1)} 60 Q ${(start + 5.5).toFixed(1)} 42 ${(start + 11).toFixed(1)} 60 Q ${(start + 16.5).toFixed(1)} 42 ${(start + 22).toFixed(1)} 60 Q ${(start + 27.5).toFixed(1)} 42 ${(start + 33).toFixed(1)} 60 Q ${(start + 38.5).toFixed(1)} 42 ${(start + 44).toFixed(1)} 60" fill="none" stroke="#059669" stroke-width="2.1"/>
          <text x="${cx.toFixed(1)}" y="34" font-size="12" font-weight="700" fill="#059669" text-anchor="middle">${lbl}</text>`;
      }
      if (c.type === 'switch') {
        return `
          <rect x="${(cx - 16).toFixed(1)}" y="46" width="32" height="24" fill="#ffffff"/>
          <circle cx="${(cx - 14).toFixed(1)}" cy="60" r="2.6" fill="#0f172a"/>
          <circle cx="${(cx + 14).toFixed(1)}" cy="60" r="2.6" fill="#0f172a"/>
          <line x1="${(cx - 12).toFixed(1)}" y1="59" x2="${(cx + 11).toFixed(1)}" y2="45" stroke="#0f172a" stroke-width="2"/>
          <text x="${cx.toFixed(1)}" y="34" font-size="11.5" font-weight="700" fill="#0f172a" text-anchor="middle">${lbl || 'S'}</text>`;
      }
      if (c.type === 'ammeter' || c.type === 'voltmeter') {
        const ch = c.type === 'ammeter' ? 'A' : 'V';
        return `
          <circle cx="${cx.toFixed(1)}" cy="60" r="14" fill="#ffffff" stroke="#0f172a" stroke-width="2"/>
          <text x="${cx.toFixed(1)}" y="64" font-size="12" font-weight="700" fill="#0f172a" text-anchor="middle">${ch}</text>`;
      }
      const rLen = Math.min(54, segW - 24);
      const rx = cx - rLen / 2;
      return `
        <rect x="${(rx - 1).toFixed(1)}" y="48" width="${rLen + 2}" height="24" fill="#ffffff"/>
        <path d="${resistorPathH(rx, 60, rLen, 7.5, 6)}" fill="none" stroke="#0f172a" stroke-width="2" stroke-linejoin="round"/>
        <text x="${cx.toFixed(1)}" y="36" font-size="12" font-weight="700" fill="#0f172a" text-anchor="middle">${lbl}</text>`;
    })
    .join('\n');

  const body = `
    <rect x="70" y="60" width="280" height="128" fill="none" stroke="#0f172a" stroke-width="1.9"/>
    ${topMarkup}
    ${batterySymbolH(210, 188)}
    <text x="210" y="213" font-size="11.5" font-weight="700" fill="#0f172a" text-anchor="middle">${bat}</text>
    ${
      currentLbl
        ? `<line x1="70" y1="150" x2="70" y2="112" stroke="#dc2626" stroke-width="2" marker-end="url(#arrRed)"/>
           <text x="56" y="132" font-size="11.5" font-weight="700" fill="#dc2626" text-anchor="end">${currentLbl}</text>`
        : ''
    }
  `;
  return svgWrap(420, 232, body);
}

function renderProjectile(spec: DiagramSpec): string {
  const angle = Math.max(15, Math.min(75, Number(spec.angleDeg) || 45));
  const rad = (angle * Math.PI) / 180;
  const speed = t(spec.speedLabel, 'u');
  const rangeLbl = t(spec.rangeLabel, 'R');
  const heightLbl = t(spec.heightLabel, 'H');

  const ox = 56;
  const oy = 196;
  const Rpx = 296;
  const Hpx = Math.max(66, Math.min(130, 128 * Math.sin(rad) * 1.15));

  const pts: string[] = [];
  for (let i = 0; i <= 40; i += 1) {
    const f = i / 40;
    const x = ox + Rpx * f;
    const y = oy - 4 * Hpx * f * (1 - f);
    pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }
  const apexX = ox + Rpx / 2;
  const apexY = oy - Hpx;
  const vLen = 74;
  const vx = ox + vLen * Math.cos(rad);
  const vy = oy - vLen * Math.sin(rad);
  const arcR = 38;
  const ax = ox + arcR * Math.cos(rad);
  const ay = oy - arcR * Math.sin(rad);

  const body = `
    <!-- Axes -->
    <line x1="36" y1="${oy}" x2="394" y2="${oy}" stroke="#0f172a" stroke-width="1.9" marker-end="url(#arrDark)"/>
    <line x1="${ox}" y1="216" x2="${ox}" y2="26" stroke="#0f172a" stroke-width="1.9" marker-end="url(#arrDark)"/>
    <text x="398" y="${oy + 4}" font-size="11.5" font-weight="700" fill="#0f172a">x</text>
    <text x="${ox}" y="18" font-size="11.5" font-weight="700" fill="#0f172a" text-anchor="middle">y</text>
    <text x="${ox - 10}" y="${oy + 15}" font-size="10.5" fill="#475569" text-anchor="end">O</text>

    <!-- Trajectory -->
    <polyline points="${pts.join(' ')}" fill="none" stroke="#1d4ed8" stroke-width="2.4" stroke-dasharray="6 3"/>

    <!-- Initial Velocity Vector & Angle -->
    <line x1="${ox}" y1="${oy}" x2="${vx.toFixed(1)}" y2="${vy.toFixed(1)}" stroke="#dc2626" stroke-width="2.2" marker-end="url(#arrRed)"/>
    <text x="${(vx + 6).toFixed(1)}" y="${(vy - 6).toFixed(1)}" font-size="12" font-weight="700" fill="#dc2626">${speed}</text>
    <path d="M ${ox + arcR} ${oy} A ${arcR} ${arcR} 0 0 0 ${ax.toFixed(1)} ${ay.toFixed(1)}" fill="none" stroke="#0f172a" stroke-width="1.4"/>
    <text x="${(ox + arcR + 10).toFixed(1)}" y="${(oy - 12).toFixed(1)}" font-size="11" font-weight="700" fill="#0f172a">${angle}°</text>

    <!-- Max Height H -->
    <line x1="${apexX}" y1="${apexY}" x2="${apexX}" y2="${oy}" stroke="#059669" stroke-width="1.5" stroke-dasharray="4 3" marker-start="url(#arrGreen)" marker-end="url(#arrGreen)"/>
    <circle cx="${apexX}" cy="${apexY}" r="3.6" fill="#1d4ed8"/>
    <text x="${apexX + 9}" y="${(apexY + oy) / 2 + 4}" font-size="11.5" font-weight="700" fill="#059669">${heightLbl}</text>

    <!-- Range R -->
    <line x1="${ox}" y1="${oy + 22}" x2="${ox + Rpx}" y2="${oy + 22}" stroke="#475569" stroke-width="1.4" marker-start="url(#arrDark)" marker-end="url(#arrDark)"/>
    <text x="${apexX}" y="${oy + 36}" font-size="11.5" font-weight="700" fill="#0f172a" text-anchor="middle">${rangeLbl}</text>
    <circle cx="${ox + Rpx}" cy="${oy}" r="3.2" fill="#0f172a"/>
  `;
  return svgWrap(424, 246, body);
}

function renderInclinedPlane(spec: DiagramSpec): string {
  const angle = Math.max(15, Math.min(55, Number(spec.angleDeg) || 30));
  const rad = (angle * Math.PI) / 180;
  const massLbl = t(spec.massLabel, 'm');

  const x0 = 64;
  const y0 = 204;
  const baseLen = 280;
  const h = Math.min(148, baseLen * Math.tan(rad));
  const topX = x0 + baseLen;
  const topY = y0 - h;

  // Block center halfway up the slope
  const slopeAngleDeg = (Math.atan2(h, baseLen) * 180) / Math.PI;
  const slopeRad = Math.atan2(h, baseLen);
  const bx = x0 + baseLen * 0.52;
  const by = y0 - h * 0.52;
  const boxW = 54;
  const boxH = 38;
  // Center of block pushed outward along plane normal
  const nx = -Math.sin(slopeRad);
  const ny = -Math.cos(slopeRad);
  const cx = bx + nx * (boxH / 2);
  const cy = by + ny * (boxH / 2);

  const fFriction = spec.showFriction
    ? `<line x1="${cx.toFixed(1)}" y1="${cy.toFixed(1)}" x2="${(cx + Math.cos(slopeRad) * 62).toFixed(1)}" y2="${(cy - Math.sin(slopeRad) * 62).toFixed(1)}" stroke="#059669" stroke-width="2" marker-end="url(#arrGreen)"/>
       <text x="${(cx + Math.cos(slopeRad) * 68).toFixed(1)}" y="${(cy - Math.sin(slopeRad) * 68 - 4).toFixed(1)}" font-size="11" font-weight="700" fill="#059669">${t(spec.frictionLabel, 'f')}</text>`
    : '';

  const fApplied = spec.appliedForceLabel
    ? `<line x1="${(cx - Math.cos(slopeRad) * 28).toFixed(1)}" y1="${(cy + Math.sin(slopeRad) * 28).toFixed(1)}" x2="${(cx - Math.cos(slopeRad) * 86).toFixed(1)}" y2="${(cy + Math.sin(slopeRad) * 86).toFixed(1)}" stroke="#dc2626" stroke-width="2.1" marker-end="url(#arrRed)"/>
       <text x="${(cx - Math.cos(slopeRad) * 90).toFixed(1)}" y="${(cy + Math.sin(slopeRad) * 90 - 4).toFixed(1)}" font-size="11" font-weight="700" fill="#dc2626" text-anchor="end">${t(spec.appliedForceLabel)}</text>`
    : '';

  const body = `
    <!-- Ground with hatch -->
    <rect x="34" y="${y0}" width="352" height="10" fill="url(#hatch)" stroke="none"/>
    <line x1="34" y1="${y0}" x2="386" y2="${y0}" stroke="#0f172a" stroke-width="2"/>

    <!-- Wedge -->
    <polygon points="${x0},${y0} ${topX},${y0} ${topX},${topY.toFixed(1)}" fill="#f1f5f9" stroke="#0f172a" stroke-width="2" stroke-linejoin="round"/>
    <path d="M ${x0 + 48} ${y0} A 48 48 0 0 0 ${(x0 + 48 * Math.cos(slopeRad)).toFixed(1)} ${(y0 - 48 * Math.sin(slopeRad)).toFixed(1)}" fill="none" stroke="#1d4ed8" stroke-width="1.5"/>
    <text x="${x0 + 58}" y="${y0 - 11}" font-size="11.5" font-weight="700" fill="#1d4ed8">${angle}°</text>

    <!-- Block -->
    <g transform="translate(${cx.toFixed(1)}, ${cy.toFixed(1)}) rotate(${(-slopeAngleDeg).toFixed(1)})">
      <rect x="${-boxW / 2}" y="${-boxH / 2}" width="${boxW}" height="${boxH}" rx="3" fill="#dbeafe" stroke="#1d4ed8" stroke-width="2"/>
      <text x="0" y="5" font-size="12.5" font-weight="700" fill="#0f172a" text-anchor="middle">${massLbl}</text>
    </g>

    <!-- Normal Force N -->
    <line x1="${cx.toFixed(1)}" y1="${cy.toFixed(1)}" x2="${(cx + nx * 62).toFixed(1)}" y2="${(cy + ny * 62).toFixed(1)}" stroke="#1d4ed8" stroke-width="2" marker-end="url(#arrBlue)"/>
    <text x="${(cx + nx * 70).toFixed(1)}" y="${(cy + ny * 70).toFixed(1)}" font-size="11.5" font-weight="700" fill="#1d4ed8" text-anchor="middle">N</text>

    <!-- Weight mg straight down -->
    <line x1="${cx.toFixed(1)}" y1="${cy.toFixed(1)}" x2="${cx.toFixed(1)}" y2="${(cy + 66).toFixed(1)}" stroke="#dc2626" stroke-width="2.1" marker-end="url(#arrRed)"/>
    <text x="${(cx + 8).toFixed(1)}" y="${(cy + 68).toFixed(1)}" font-size="11.5" font-weight="700" fill="#dc2626">mg</text>

    ${fFriction}
    ${fApplied}
  `;
  return svgWrap(420, 238, body);
}

function renderPulleySystem(spec: DiagramSpec): string {
  const m1 = t(spec.leftMass, 'm₁');
  const m2 = t(spec.rightMass, 'm₂');
  const showT = spec.showTension !== false;

  const px = 210;
  const py = 72;
  const pr = 26;

  const body = `
    <!-- Ceiling -->
    <rect x="130" y="18" width="160" height="10" fill="url(#hatch)"/>
    <line x1="130" y1="28" x2="290" y2="28" stroke="#0f172a" stroke-width="2.2"/>
    <line x1="${px}" y1="28" x2="${px}" y2="${py}" stroke="#475569" stroke-width="4.5" stroke-linecap="round"/>

    <!-- Ropes -->
    <line x1="${px - pr}" y1="${py}" x2="${px - pr}" y2="162" stroke="#0f172a" stroke-width="2"/>
    <line x1="${px + pr}" y1="${py}" x2="${px + pr}" y2="188" stroke="#0f172a" stroke-width="2"/>

    <!-- Grooved pulley -->
    <circle cx="${px}" cy="${py}" r="${pr}" fill="#e2e8f0" stroke="#0f172a" stroke-width="2.2"/>
    <circle cx="${px}" cy="${py}" r="${pr - 5}" fill="#f8fafc" stroke="#64748b" stroke-width="1"/>
    <circle cx="${px}" cy="${py}" r="4.5" fill="#0f172a"/>

    <!-- Tension arrows -->
    ${
      showT
        ? `<line x1="${px - pr}" y1="150" x2="${px - pr}" y2="118" stroke="#dc2626" stroke-width="2" marker-end="url(#arrRed)"/>
           <text x="${px - pr - 10}" y="132" font-size="11.5" font-weight="700" fill="#dc2626" text-anchor="end">T</text>
           <line x1="${px + pr}" y1="176" x2="${px + pr}" y2="144" stroke="#dc2626" stroke-width="2" marker-end="url(#arrRed)"/>
           <text x="${px + pr + 10}" y="158" font-size="11.5" font-weight="700" fill="#dc2626" text-anchor="start">T</text>`
        : ''
    }

    <!-- Left block m1 -->
    <rect x="${px - pr - 26}" y="162" width="52" height="40" rx="3" fill="#dbeafe" stroke="#1d4ed8" stroke-width="2"/>
    <text x="${px - pr}" y="186" font-size="12.5" font-weight="700" fill="#0f172a" text-anchor="middle">${m1}</text>

    <!-- Right block m2 -->
    <rect x="${px + pr - 26}" y="188" width="52" height="42" rx="3" fill="#dcfce7" stroke="#059669" stroke-width="2"/>
    <text x="${px + pr}" y="213" font-size="12.5" font-weight="700" fill="#0f172a" text-anchor="middle">${m2}</text>
  `;
  return svgWrap(420, 250, body);
}

function renderRayOptics(spec: DiagramSpec): string {
  const kind = spec.lensType ?? 'convex_lens';
  const fLbl = t(spec.focalLabel, 'F');
  const cx = 210;
  const cy = 128;
  const f = 74;

  const isMirror = kind === 'concave_mirror' || kind === 'convex_mirror';
  const isConverging = kind === 'convex_lens' || kind === 'concave_mirror';

  const elementSvg =
    kind === 'convex_lens'
      ? `<path d="M ${cx} 44 Q ${cx + 18} ${cy} ${cx} 212 Q ${cx - 18} ${cy} ${cx} 44 Z" fill="#dbeafe" fill-opacity="0.55" stroke="#1d4ed8" stroke-width="2"/>`
      : kind === 'concave_lens'
      ? `<path d="M ${cx - 12} 44 Q ${cx - 2} ${cy} ${cx - 12} 212 H ${cx + 12} Q ${cx + 2} ${cy} ${cx + 12} 44 Z" fill="#dbeafe" fill-opacity="0.55" stroke="#1d4ed8" stroke-width="2"/>`
      : kind === 'concave_mirror'
      ? `<path d="M ${cx - 10} 44 Q ${cx + 16} ${cy} ${cx - 10} 212" fill="none" stroke="#1d4ed8" stroke-width="2.6"/>
         <path d="M ${cx - 4} 44 Q ${cx + 22} ${cy} ${cx - 4} 212" fill="none" stroke="#94a3b8" stroke-width="5" stroke-dasharray="3 4"/>`
      : `<path d="M ${cx + 10} 44 Q ${cx - 16} ${cy} ${cx + 10} 212" fill="none" stroke="#1d4ed8" stroke-width="2.6"/>
         <path d="M ${cx + 16} 44 Q ${cx - 10} ${cy} ${cx + 16} 212" fill="none" stroke="#94a3b8" stroke-width="5" stroke-dasharray="3 4"/>`;

  const objX = spec.objectBeyond2F === false ? cx - 108 : cx - 160;
  const objTopY = cy - 48;

  let raysSvg = '';
  if (!isMirror && isConverging) {
    // Classic convex lens ray diagram
    const u = cx - objX;
    const v = 1 / (1 / f - 1 / u);
    const imgX = Math.min(396, cx + v);
    const imgY = cy + (v / u) * 48;
    raysSvg = `
      <line x1="${objX}" y1="${objTopY}" x2="${cx}" y2="${objTopY}" stroke="#dc2626" stroke-width="1.7" marker-end="url(#arrRed)"/>
      <line x1="${cx}" y1="${objTopY}" x2="${imgX.toFixed(1)}" y2="${imgY.toFixed(1)}" stroke="#dc2626" stroke-width="1.7" marker-end="url(#arrRed)"/>
      <line x1="${objX}" y1="${objTopY}" x2="${imgX.toFixed(1)}" y2="${imgY.toFixed(1)}" stroke="#059669" stroke-width="1.6" marker-end="url(#arrGreen)"/>
      <line x1="${imgX.toFixed(1)}" y1="${cy}" x2="${imgX.toFixed(1)}" y2="${imgY.toFixed(1)}" stroke="#0f172a" stroke-width="2.3" marker-end="url(#arrDark)"/>
      <text x="${imgX.toFixed(1)}" y="${(imgY + 15).toFixed(1)}" font-size="11" font-weight="700" fill="#0f172a" text-anchor="middle">A′B′</text>
    `;
  } else {
    raysSvg = `
      <line x1="${objX}" y1="${objTopY}" x2="${cx}" y2="${objTopY}" stroke="#dc2626" stroke-width="1.7" marker-end="url(#arrRed)"/>
      <line x1="${cx}" y1="${objTopY}" x2="${isMirror ? cx - 150 : cx + 150}" y2="${isMirror ? cy + 52 : objTopY - 40}" stroke="#dc2626" stroke-width="1.6" stroke-dasharray="${isConverging ? '' : '4 3'}" marker-end="url(#arrRed)"/>
    `;
  }

  const body = `
    <!-- Principal Axis -->
    <line x1="20" y1="${cy}" x2="404" y2="${cy}" stroke="#475569" stroke-width="1.4" stroke-dasharray="5 4"/>
    ${elementSvg}

    <!-- Focal marks -->
    <circle cx="${cx - f}" cy="${cy}" r="3" fill="#1d4ed8"/>
    <circle cx="${cx - 2 * f}" cy="${cy}" r="3" fill="#1d4ed8"/>
    <text x="${cx - f}" y="${cy + 17}" font-size="10.5" font-weight="700" fill="#1d4ed8" text-anchor="middle">${fLbl}</text>
    <text x="${cx - 2 * f}" y="${cy + 17}" font-size="10.5" font-weight="700" fill="#1d4ed8" text-anchor="middle">2${fLbl}</text>
    <text x="${cx}" y="${cy + 17}" font-size="10.5" font-weight="700" fill="#0f172a" text-anchor="middle">${isMirror ? 'P' : 'O'}</text>
    ${
      !isMirror
        ? `<circle cx="${cx + f}" cy="${cy}" r="3" fill="#1d4ed8"/>
           <text x="${cx + f}" y="${cy + 17}" font-size="10.5" font-weight="700" fill="#1d4ed8" text-anchor="middle">${fLbl}₂</text>
           <circle cx="${cx + 2 * f}" cy="${cy}" r="3" fill="#1d4ed8"/>
           <text x="${cx + 2 * f}" y="${cy + 17}" font-size="10.5" font-weight="700" fill="#1d4ed8" text-anchor="middle">2${fLbl}₂</text>`
        : ''
    }

    <!-- Object AB -->
    <line x1="${objX}" y1="${cy}" x2="${objX}" y2="${objTopY}" stroke="#0f172a" stroke-width="2.6" marker-end="url(#arrDark)"/>
    <text x="${objX}" y="${objTopY - 8}" font-size="11" font-weight="700" fill="#0f172a" text-anchor="middle">A</text>
    <text x="${objX}" y="${cy + 16}" font-size="11" font-weight="700" fill="#0f172a" text-anchor="middle">B</text>

    ${raysSvg}
  `;
  return svgWrap(424, 240, body);
}

function renderPrismOptics(spec: DiagramSpec): string {
  const A = t(spec.apexAngleLabel, 'A');
  const iLbl = t(spec.incidentAngleLabel, 'i');
  const eLbl = t(spec.emergentAngleLabel, 'e');
  const dLbl = t(spec.deviationLabel, 'δ');

  const body = `
    <!-- Equilateral glass prism -->
    <polygon points="210,36 124,196 296,196" fill="#e0f2fe" fill-opacity="0.6" stroke="#1d4ed8" stroke-width="2.2" stroke-linejoin="round"/>
    <text x="210" y="65" font-size="12" font-weight="700" fill="#1d4ed8" text-anchor="middle">${A}</text>

    <!-- Normals (dashed) -->
    <line x1="126" y1="100" x2="206" y2="143" stroke="#64748b" stroke-width="1.2" stroke-dasharray="4 3"/>
    <line x1="294" y1="100" x2="214" y2="143" stroke="#64748b" stroke-width="1.2" stroke-dasharray="4 3"/>

    <!-- Incident, Internal & Emergent rays -->
    <line x1="68" y1="164" x2="162" y2="125" stroke="#dc2626" stroke-width="2.2" marker-end="url(#arrRed)"/>
    <line x1="162" y1="125" x2="258" y2="125" stroke="#dc2626" stroke-width="2.1"/>
    <line x1="258" y1="125" x2="356" y2="164" stroke="#dc2626" stroke-width="2.2" marker-end="url(#arrRed)"/>

    <!-- Extended incident & emergent for deviation angle δ -->
    <line x1="162" y1="125" x2="262" y2="84" stroke="#059669" stroke-width="1.3" stroke-dasharray="3 3"/>
    <line x1="258" y1="125" x2="190" y2="97" stroke="#059669" stroke-width="1.3" stroke-dasharray="3 3"/>

    <text x="120" y="136" font-size="11.5" font-weight="700" fill="#0f172a">${iLbl}</text>
    <text x="294" y="136" font-size="11.5" font-weight="700" fill="#0f172a">${eLbl}</text>
    <text x="210" y="100" font-size="11.5" font-weight="700" fill="#059669" text-anchor="middle">${dLbl}</text>
  `;
  return svgWrap(420, 224, body);
}

function renderGraphPlot(spec: DiagramSpec): string {
  const series = Array.isArray(spec.series) ? spec.series.filter((s) => Array.isArray(s.points) && s.points.length >= 2) : [];
  if (series.length === 0) return '';

  const allX = series.flatMap((s) => s.points.map((p) => Number(p[0]))).filter(Number.isFinite);
  const allY = series.flatMap((s) => s.points.map((p) => Number(p[1]))).filter(Number.isFinite);
  if (allX.length === 0 || allY.length === 0) return '';

  const xMin = Number.isFinite(spec.xMin) ? Number(spec.xMin) : Math.min(0, ...allX);
  const xMax = Number.isFinite(spec.xMax) ? Number(spec.xMax) : Math.max(...allX);
  const yMin = Number.isFinite(spec.yMin) ? Number(spec.yMin) : Math.min(0, ...allY);
  const yMax = Number.isFinite(spec.yMax) ? Number(spec.yMax) : Math.max(...allY);

  const safeXRange = Math.max(1e-6, xMax - xMin);
  const safeYRange = Math.max(1e-6, yMax - yMin);

  const padL = 56;
  const padR = 28;
  const padT = 26;
  const padB = 46;
  const W = 420;
  const H = 250;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const mapX = (v: number) => padL + ((v - xMin) / safeXRange) * plotW;
  const mapY = (v: number) => padT + plotH - ((v - yMin) / safeYRange) * plotH;

  // Grid & Ticks
  const grid: string[] = [];
  const ticks = 4;
  for (let i = 0; i <= ticks; i += 1) {
    const xv = xMin + (safeXRange * i) / ticks;
    const gx = mapX(xv);
    grid.push(`<line x1="${gx.toFixed(1)}" y1="${padT}" x2="${gx.toFixed(1)}" y2="${padT + plotH}" stroke="#e2e8f0" stroke-width="1"/>`);
    grid.push(`<text x="${gx.toFixed(1)}" y="${padT + plotH + 15}" font-size="9.5" fill="#475569" text-anchor="middle">${Number(xv.toFixed(1))}</text>`);

    const yv = yMin + (safeYRange * i) / ticks;
    const gy = mapY(yv);
    grid.push(`<line x1="${padL}" y1="${gy.toFixed(1)}" x2="${padL + plotW}" y2="${gy.toFixed(1)}" stroke="#e2e8f0" stroke-width="1"/>`);
    grid.push(`<text x="${padL - 8}" y="${(gy + 3.5).toFixed(1)}" font-size="9.5" fill="#475569" text-anchor="end">${Number(yv.toFixed(1))}</text>`);
  }

  const palette = ['#1d4ed8', '#dc2626', '#059669', '#7c3aed'];
  const curves = series
    .map((s, idx) => {
      const col = s.color || palette[idx % palette.length];
      const coords = s.points.map(([px, py]) => `${mapX(px).toFixed(1)},${mapY(py).toFixed(1)}`);
      const fillPoly = s.fillArea
        ? `<polygon points="${mapX(s.points[0][0]).toFixed(1)},${mapY(0).toFixed(1)} ${coords.join(' ')} ${mapX(s.points[s.points.length - 1][0]).toFixed(1)},${mapY(0).toFixed(1)}" fill="${col}" fill-opacity="0.14"/>`
        : '';
      return `${fillPoly}<polyline points="${coords.join(' ')}" fill="none" stroke="${col}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"${s.dashed ? ' stroke-dasharray="5 4"' : ''}/>`;
    })
    .join('\n');

  const anns = (spec.annotations ?? [])
    .slice(0, 6)
    .map((a) => {
      const ax = mapX(a.x);
      const ay = mapY(a.y);
      return `
        ${
          a.dashedToAxes
            ? `<line x1="${ax.toFixed(1)}" y1="${ay.toFixed(1)}" x2="${ax.toFixed(1)}" y2="${padT + plotH}" stroke="#94a3b8" stroke-width="1" stroke-dasharray="3 3"/>
               <line x1="${padL}" y1="${ay.toFixed(1)}" x2="${ax.toFixed(1)}" y2="${ay.toFixed(1)}" stroke="#94a3b8" stroke-width="1" stroke-dasharray="3 3"/>`
            : ''
        }
        <circle cx="${ax.toFixed(1)}" cy="${ay.toFixed(1)}" r="3.4" fill="#dc2626"/>
        <text x="${(ax + 6).toFixed(1)}" y="${(ay - 6).toFixed(1)}" font-size="10.5" font-weight="700" fill="#0f172a">${t(a.label)}</text>`;
    })
    .join('\n');

  const body = `
    ${grid.join('\n')}
    <!-- Axes -->
    <line x1="${padL}" y1="${padT + plotH}" x2="${padL + plotW + 10}" y2="${padT + plotH}" stroke="#0f172a" stroke-width="1.9" marker-end="url(#arrDark)"/>
    <line x1="${padL}" y1="${padT + plotH}" x2="${padL}" y2="${padT - 10}" stroke="#0f172a" stroke-width="1.9" marker-end="url(#arrDark)"/>
    <text x="${padL + plotW / 2}" y="${H - 10}" font-size="11.5" font-weight="700" fill="#0f172a" text-anchor="middle">${t(spec.xLabel, 'x')}</text>
    <text x="16" y="${padT + plotH / 2}" font-size="11.5" font-weight="700" fill="#0f172a" text-anchor="middle" transform="rotate(-90 16 ${padT + plotH / 2})">${t(spec.yLabel, 'y')}</text>
    ${curves}
    ${anns}
  `;
  return svgWrap(W, H, body);
}

function renderAlkeneIsomer(spec: DiagramSpec): string {
  const tl = t(spec.gTopLeft, 'CH₃');
  const bl = t(spec.gBottomLeft, 'H');
  const tr = t(spec.gTopRight, 'CH₃');
  const br = t(spec.gBottomRight, 'H');
  const label = spec.isomerLabel ? t(spec.isomerLabel) : '';

  const body = `
    <!-- Double bond C=C -->
    <line x1="168" y1="101" x2="232" y2="101" stroke="#0f172a" stroke-width="2.6"/>
    <line x1="168" y1="111" x2="232" y2="111" stroke="#0f172a" stroke-width="2.6"/>
    <text x="155" y="111" font-size="17" font-weight="700" fill="#0f172a" text-anchor="middle">C</text>
    <text x="245" y="111" font-size="17" font-weight="700" fill="#0f172a" text-anchor="middle">C</text>

    <!-- Trigonal planar 120° bonds -->
    <line x1="145" y1="95" x2="108" y2="58" stroke="#0f172a" stroke-width="2.2"/>
    <line x1="145" y1="117" x2="108" y2="154" stroke="#0f172a" stroke-width="2.2"/>
    <line x1="255" y1="95" x2="292" y2="58" stroke="#0f172a" stroke-width="2.2"/>
    <line x1="255" y1="117" x2="292" y2="154" stroke="#0f172a" stroke-width="2.2"/>

    <text x="102" y="50" font-size="14" font-weight="700" fill="#1d4ed8" text-anchor="end">${tl}</text>
    <text x="102" y="168" font-size="14" font-weight="700" fill="#334155" text-anchor="end">${bl}</text>
    <text x="298" y="50" font-size="14" font-weight="700" fill="#1d4ed8" text-anchor="start">${tr}</text>
    <text x="298" y="168" font-size="14" font-weight="700" fill="#334155" text-anchor="start">${br}</text>

    ${label ? `<text x="200" y="198" font-size="12" font-weight="700" fill="#059669" text-anchor="middle">${label}</text>` : ''}
  `;
  return svgWrap(400, 214, body);
}

function renderBenzeneRing(spec: DiagramSpec): string {
  const cx = 200;
  const cy = 114;
  const r = 56;
  const verts = Array.from({ length: 6 }, (_, i) => {
    const ang = ((i * 60 - 90) * Math.PI) / 180;
    return { x: cx + r * Math.cos(ang), y: cy + r * Math.sin(ang), ang };
  });

  const subs = spec.substituents ?? {};
  const subMarkup = verts
    .map((v, idx) => {
      const lbl = subs[String(idx + 1)];
      if (!lbl) return '';
      const x2 = cx + (r + 24) * Math.cos(v.ang);
      const y2 = cy + (r + 24) * Math.sin(v.ang);
      const lx = cx + (r + 40) * Math.cos(v.ang);
      const ly = cy + (r + 40) * Math.sin(v.ang) + 5;
      return `
        <line x1="${v.x.toFixed(1)}" y1="${v.y.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#0f172a" stroke-width="2"/>
        <text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" font-size="13.5" font-weight="700" fill="#1d4ed8" text-anchor="middle">${t(lbl)}</text>`;
    })
    .join('\n');

  const aromaticInner = spec.kekule
    ? [0, 2, 4]
        .map((i) => {
          const a = verts[i];
          const b = verts[(i + 1) % 6];
          const ax = a.x + (cx - a.x) * 0.16;
          const ay = a.y + (cy - a.y) * 0.16;
          const bx = b.x + (cx - b.x) * 0.16;
          const by = b.y + (cy - b.y) * 0.16;
          return `<line x1="${ax.toFixed(1)}" y1="${ay.toFixed(1)}" x2="${bx.toFixed(1)}" y2="${by.toFixed(1)}" stroke="#0f172a" stroke-width="2"/>`;
        })
        .join('\n')
    : `<circle cx="${cx}" cy="${cy}" r="${(r * 0.62).toFixed(1)}" fill="none" stroke="#0f172a" stroke-width="2"/>`;

  const body = `
    <polygon points="${verts.map((v) => `${v.x.toFixed(1)},${v.y.toFixed(1)}`).join(' ')}" fill="#f8fafc" stroke="#0f172a" stroke-width="2.4" stroke-linejoin="round"/>
    ${aromaticInner}
    ${subMarkup}
  `;
  return svgWrap(400, 228, body);
}

function renderTriangleGeometry(spec: DiagramSpec): string {
  const [lA, lB, lC] = spec.labels ?? ['A', 'B', 'C'];
  const sLabels = spec.sideLabels ?? ['', '', ''];
  const aLabels = spec.angleLabels ?? ['', '', ''];

  const isRight = spec.rightAngleAt !== undefined;
  const A = isRight ? { x: 100, y: 46 } : { x: 204, y: 42 };
  const B = { x: 96, y: 194 };
  const C = { x: 324, y: 194 };

  const rightSquare =
    isRight && spec.rightAngleAt === 1
      ? `<polyline points="${B.x + 16},${B.y} ${B.x + 16},${B.y - 16} ${B.x},${B.y - 16}" fill="none" stroke="#dc2626" stroke-width="1.6"/>`
      : '';

  const body = `
    <polygon points="${A.x},${A.y} ${B.x},${B.y} ${C.x},${C.y}" fill="#eff6ff" fill-opacity="0.65" stroke="#0f172a" stroke-width="2.2" stroke-linejoin="round"/>
    ${rightSquare}
    <text x="${A.x}" y="${A.y - 10}" font-size="13" font-weight="700" fill="#0f172a" text-anchor="middle">${t(lA)}</text>
    <text x="${B.x - 12}" y="${B.y + 8}" font-size="13" font-weight="700" fill="#0f172a" text-anchor="end">${t(lB)}</text>
    <text x="${C.x + 12}" y="${C.y + 8}" font-size="13" font-weight="700" fill="#0f172a" text-anchor="start">${t(lC)}</text>

    ${sLabels[0] ? `<text x="${(B.x + C.x) / 2}" y="${B.y + 20}" font-size="11.5" font-weight="700" fill="#1d4ed8" text-anchor="middle">${t(sLabels[0])}</text>` : ''}
    ${sLabels[1] ? `<text x="${(A.x + C.x) / 2 + 12}" y="${(A.y + C.y) / 2 - 4}" font-size="11.5" font-weight="700" fill="#1d4ed8" text-anchor="start">${t(sLabels[1])}</text>` : ''}
    ${sLabels[2] ? `<text x="${(A.x + B.x) / 2 - 12}" y="${(A.y + B.y) / 2 - 4}" font-size="11.5" font-weight="700" fill="#1d4ed8" text-anchor="end">${t(sLabels[2])}</text>` : ''}

    ${aLabels[0] ? `<text x="${A.x}" y="${A.y + 30}" font-size="10.5" font-weight="700" fill="#059669" text-anchor="middle">${t(aLabels[0])}</text>` : ''}
    ${aLabels[1] ? `<text x="${B.x + 28}" y="${B.y - 10}" font-size="10.5" font-weight="700" fill="#059669">${t(aLabels[1])}</text>` : ''}
    ${aLabels[2] ? `<text x="${C.x - 32}" y="${C.y - 10}" font-size="10.5" font-weight="700" fill="#059669" text-anchor="end">${t(aLabels[2])}</text>` : ''}
  `;
  return svgWrap(410, 230, body);
}

export function renderDiagramFromSpec(spec: unknown): {
  svg: string;
  caption?: string;
  kind?: DiagramKind;
} | null {
  if (!spec || typeof spec !== 'object') return null;
  const s = spec as DiagramSpec;
  let svg = '';
  let kind: DiagramKind = 'physics';

  switch (s.template) {
    case 'meter_bridge':
      svg = renderMeterBridge(s);
      kind = 'circuit';
      break;
    case 'wheatstone_bridge':
      svg = renderWheatstoneBridge(s);
      kind = 'circuit';
      break;
    case 'circuit_loop':
      svg = renderCircuitLoop(s);
      kind = 'circuit';
      break;
    case 'projectile':
      svg = renderProjectile(s);
      kind = 'physics';
      break;
    case 'inclined_plane':
      svg = renderInclinedPlane(s);
      kind = 'physics';
      break;
    case 'pulley_system':
      svg = renderPulleySystem(s);
      kind = 'physics';
      break;
    case 'ray_optics':
      svg = renderRayOptics(s);
      kind = 'optics';
      break;
    case 'prism_optics':
      svg = renderPrismOptics(s);
      kind = 'optics';
      break;
    case 'graph_plot':
      svg = renderGraphPlot(s);
      kind = 'graph';
      break;
    case 'alkene_isomer':
      svg = renderAlkeneIsomer(s);
      kind = 'chemistry';
      break;
    case 'benzene_ring':
      svg = renderBenzeneRing(s);
      kind = 'chemistry';
      break;
    case 'triangle_geometry':
      svg = renderTriangleGeometry(s);
      kind = 'geometry';
      break;
    default:
      return null;
  }

  if (!svg) return null;
  const caption =
    typeof s.caption === 'string' && s.caption.trim().length > 0
      ? cleanLatexForSvgText(s.caption.trim()).slice(0, 180)
      : undefined;

  return { svg, ...(caption ? { caption } : {}), kind };
}

/**
 * Fallback detector: if Gemini skipped diagramSpec and produced a crude
 * freehand SVG for a classic apparatus (like a meter bridge), automatically
 * upgrade it to our textbook-grade SVG by extracting numeric values from the prompt.
 */
export function maybeUpgradeDiagramFromPrompt(
  prompt: string,
  caption?: string
): { svg: string; caption?: string; kind: DiagramKind } | null {
  const normalizedPrompt = cleanLatexForSvgText(prompt);
  const hay = `${normalizedPrompt} ${caption || ''}`.toLowerCase();

  if (hay.includes('meter bridge') || hay.includes('metre bridge')) {
    const nullMatch = normalizedPrompt.match(/(?:null|balance)\s+point[^0-9]{0,40}(\d+(?:\.\d+)?)\s*cm/i);
    const shiftMatch = normalizedPrompt.match(/shifts?\s+by\s+(\d+(?:\.\d+)?)\s*cm\s+towards\s+the\s+(right|left)/i);
    const shuntMatch = normalizedPrompt.match(/resistance\s+of\s+(\d+(?:\.\d+)?)\s*(?:Ω|ohm)/i);

    const nullPointCm = nullMatch ? Number(nullMatch[1]) : 40;
    let shiftedNullPointCm: number | undefined;
    if (shiftMatch) {
      const delta = Number(shiftMatch[1]);
      shiftedNullPointCm = shiftMatch[2].toLowerCase() === 'right' ? nullPointCm + delta : nullPointCm - delta;
    }

    return renderDiagramFromSpec({
      template: 'meter_bridge',
      leftLabel: 'R',
      rightLabel: 'S',
      shuntLabel: shuntMatch ? `${shuntMatch[1]} Ω` : undefined,
      nullPointCm,
      shiftedNullPointCm,
      caption: caption || 'Meter Bridge Setup',
    }) as { svg: string; caption?: string; kind: DiagramKind };
  }

  return null;
}
