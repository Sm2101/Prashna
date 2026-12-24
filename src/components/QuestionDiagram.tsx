import { useEffect, useRef, useState } from 'react';
import { Maximize2, X } from 'lucide-react';
import type { QuestionDiagram as QuestionDiagramData } from '../types/exam';

const ALLOWED_TAGS = new Set([
  'svg',
  'g',
  'path',
  'line',
  'polyline',
  'polygon',
  'rect',
  'circle',
  'ellipse',
  'text',
  'tspan',
  'defs',
  'marker',
  'clippath',
  'lineargradient',
  'radialgradient',
  'stop',
]);

const ALLOWED_ATTRS = new Set([
  'xmlns',
  'viewbox',
  'width',
  'height',
  'x',
  'y',
  'x1',
  'y1',
  'x2',
  'y2',
  'cx',
  'cy',
  'r',
  'rx',
  'ry',
  'd',
  'points',
  'fill',
  'stroke',
  'stroke-width',
  'stroke-dasharray',
  'stroke-dashoffset',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-miterlimit',
  'opacity',
  'fill-opacity',
  'stroke-opacity',
  'fill-rule',
  'transform',
  'font-size',
  'font-weight',
  'font-family',
  'font-style',
  'text-anchor',
  'dominant-baseline',
  'alignment-baseline',
  'dx',
  'dy',
  'letter-spacing',
  'marker-end',
  'marker-start',
  'marker-mid',
  'markerwidth',
  'markerheight',
  'refx',
  'refy',
  'orient',
  'markerunits',
  'id',
  'clip-path',
  'offset',
  'stop-color',
  'stop-opacity',
  'preserveaspectratio',
]);

const ATTR_CANONICAL_CASE: Record<string, string> = {
  viewbox: 'viewBox',
  markerwidth: 'markerWidth',
  markerheight: 'markerHeight',
  refx: 'refX',
  refy: 'refY',
  markerunits: 'markerUnits',
  preserveaspectratio: 'preserveAspectRatio',
};

const TAG_CANONICAL_CASE: Record<string, string> = {
  clippath: 'clipPath',
  lineargradient: 'linearGradient',
  radialgradient: 'radialGradient',
};

const SVG_NS = 'http://www.w3.org/2000/svg';

function isSafeAttrValue(name: string, value: string): boolean {
  const lower = value.toLowerCase().trim();
  if (!lower) return true;
  if (lower.includes('javascript:') || lower.includes('vbscript:') || lower.includes('data:')) {
    return false;
  }
  if (lower.includes('expression(')) return false;
  // Only allow local fragment url(#id) references (markers, clipPath, gradients)
  if (lower.includes('url(') && !/^url\(\s*#[\w-]+\s*\)$/.test(lower)) {
    return false;
  }
  if (name === 'id' && !/^[\w-]+$/.test(value.trim())) return false;
  return true;
}

function buildSafeSvgNode(source: Element): SVGElement | null {
  const tagLower = source.localName.toLowerCase();
  if (!ALLOWED_TAGS.has(tagLower)) return null;
  const tagName = TAG_CANONICAL_CASE[tagLower] ?? tagLower;
  const node = document.createElementNS(SVG_NS, tagName);

  for (const attr of Array.from(source.attributes)) {
    const attrLower = attr.name.toLowerCase();
    if (!ALLOWED_ATTRS.has(attrLower)) continue;
    if (!isSafeAttrValue(attrLower, attr.value)) continue;
    const finalName = ATTR_CANONICAL_CASE[attrLower] ?? attrLower;
    node.setAttribute(finalName, attr.value);
  }

  for (const child of Array.from(source.childNodes)) {
    if (child.nodeType === Node.TEXT_NODE) {
      if (tagLower === 'text' || tagLower === 'tspan') {
        node.appendChild(document.createTextNode(child.textContent ?? ''));
      }
    } else if (child.nodeType === Node.ELEMENT_NODE) {
      const safeChild = buildSafeSvgNode(child as Element);
      if (safeChild) node.appendChild(safeChild);
    }
  }

  return node;
}

function renderSanitizedSvgInto(container: HTMLElement | null, rawSvg: string): boolean {
  if (!container) return false;
  while (container.firstChild) container.removeChild(container.firstChild);
  if (!rawSvg || !rawSvg.includes('<svg')) return false;

  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(rawSvg, 'image/svg+xml');
    if (doc.querySelector('parsererror')) return false;
    const root = doc.documentElement;
    if (!root || root.localName.toLowerCase() !== 'svg') return false;

    const safeSvg = buildSafeSvgNode(root);
    if (!safeSvg) return false;

    if (!safeSvg.getAttribute('viewBox')) {
      const w = safeSvg.getAttribute('width') || '380';
      const h = safeSvg.getAttribute('height') || '240';
      const numW = parseFloat(w) || 380;
      const numH = parseFloat(h) || 240;
      safeSvg.setAttribute('viewBox', `0 0 ${numW} ${numH}`);
    }
    safeSvg.setAttribute('xmlns', SVG_NS);
    safeSvg.removeAttribute('width');
    safeSvg.removeAttribute('height');
    safeSvg.setAttribute('role', 'img');
    safeSvg.style.width = '100%';
    safeSvg.style.height = 'auto';
    safeSvg.style.display = 'block';
    safeSvg.style.maxHeight = '320px';

    container.appendChild(safeSvg);
    return true;
  } catch {
    return false;
  }
}

interface QuestionDiagramProps {
  diagram?: QuestionDiagramData;
  compact?: boolean;
}

export function QuestionDiagram({ diagram, compact = false }: QuestionDiagramProps) {
  const inlineRef = useRef<HTMLDivElement | null>(null);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const [valid, setValid] = useState(true);
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    if (!diagram?.svg) {
      setValid(false);
      return;
    }
    setValid(renderSanitizedSvgInto(inlineRef.current, diagram.svg));
  }, [diagram?.svg]);

  useEffect(() => {
    if (zoomed && diagram?.svg) {
      const svgOk = renderSanitizedSvgInto(modalRef.current, diagram.svg);
      if (svgOk && modalRef.current?.firstElementChild) {
        (modalRef.current.firstElementChild as SVGElement).style.maxHeight = '75vh';
      }
    }
  }, [zoomed, diagram?.svg]);

  if (!diagram?.svg || !valid) return null;

  return (
    <>
      <figure
        className={`relative rounded-xl border border-slate-300 bg-white overflow-hidden shadow-xs ${
          compact ? 'max-w-sm p-2.5' : 'max-w-lg p-3.5 sm:p-4'
        }`}
        style={{ backgroundColor: '#ffffff', color: '#0f172a' }}
      >
        <button
          type="button"
          onClick={() => setZoomed(true)}
          title="Enlarge figure"
          aria-label="Enlarge diagram"
          className="absolute top-2 right-2 p-1.5 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 transition-colors"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>

        <div ref={inlineRef} className="w-full" />

        {diagram.caption && (
          <figcaption
            className="mt-2 pt-2 border-t border-slate-200 text-[11px] font-medium text-center leading-snug"
            style={{ color: '#334155' }}
          >
            {diagram.caption}
          </figcaption>
        )}
      </figure>

      {zoomed && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[70] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setZoomed(false)}
        >
          <div
            className="relative max-w-3xl w-full rounded-2xl border border-slate-300 p-5 shadow-2xl"
            style={{ backgroundColor: '#ffffff', color: '#0f172a' }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setZoomed(false)}
              aria-label="Close diagram preview"
              className="absolute top-3 right-3 p-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
            <div ref={modalRef} className="w-full pt-4" />
            {diagram.caption && (
              <p className="mt-3 text-xs font-semibold text-center" style={{ color: '#334155' }}>
                {diagram.caption}
              </p>
            )}
          </div>
        </div>
      )}
    </>
  );
}
