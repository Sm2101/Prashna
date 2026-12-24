import { useMemo } from 'react';
import katex from 'katex';

interface MathTextProps {
  text: string;
  className?: string;
}

type Segment = { type: 'text'; value: string } | { type: 'math'; value: string; display: boolean };

/**
 * Normalizes occasional double-escaped or un-delimited LaTeX strings produced
 * in JSON responses so formulas render cleanly via KaTeX without raw backslashes leaking.
 */
function normalizeMathInput(raw: string): string {
  let out = raw;
  // Normalize literal "\\(" / "\\)" / "\\[" / "\\]" or double-escaped common LaTeX commands
  out = out.replace(/\\\\([a-zA-Z]+)/g, '\\$1');
  return out;
}

function tokenizeMath(input: string): Segment[] {
  const segments: Segment[] = [];
  // Matches $$...$$, \[...\], \(...\), or $...$ (including expressions with spaces)
  const regex = /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\$(?!\$)([^$\n]+?)(?<!\$)\$)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(input)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ type: 'text', value: input.slice(lastIndex, match.index) });
    }
    const token = match[0];
    if (token.startsWith('$$') && token.endsWith('$$')) {
      segments.push({ type: 'math', value: token.slice(2, -2).trim(), display: true });
    } else if (token.startsWith('\\[') && token.endsWith('\\]')) {
      segments.push({ type: 'math', value: token.slice(2, -2).trim(), display: true });
    } else if (token.startsWith('\\(') && token.endsWith('\\)')) {
      segments.push({ type: 'math', value: token.slice(2, -2).trim(), display: false });
    } else if (token.startsWith('$') && token.endsWith('$')) {
      const inner = token.slice(1, -1).trim();
      // Guard against plain currency like "$5 to $10" (only treat as math if it looks mathematical)
      if (/[\\^_=+\-*/<>()[\]{}a-zA-Z]/.test(inner) || inner.length <= 4) {
        segments.push({ type: 'math', value: inner, display: false });
      } else {
        segments.push({ type: 'text', value: token });
      }
    } else {
      segments.push({ type: 'text', value: token });
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < input.length) {
    segments.push({ type: 'text', value: input.slice(lastIndex) });
  }

  return segments;
}

/**
 * Fallback renderer for bare LaTeX commands leaked outside $...$,
 * plus light caret superscript formatting for plain text like x^2 or 10^-3.
 */
function renderWithBoldAndPowers(text: string, keyPrefix: string) {
  const boldParts = text.split(/(\*\*[^*\n]+\*\*)/g);
  return boldParts.map((chunk, bIdx) => {
    if (!chunk) return null;
    const isBold = chunk.startsWith('**') && chunk.endsWith('**') && chunk.length > 4;
    const content = isBold ? chunk.slice(2, -2) : chunk;
    const powParts = content.split(/([A-Za-z0-9)\]]+\^-?\d+)/g);
    const inner = powParts.map((sub, sIdx) => {
      const powMatch = /^([A-Za-z0-9)\]]+)\^(-?\d+)$/.exec(sub);
      if (powMatch && powMatch[1].length <= 8) {
        return (
          <span key={`${keyPrefix}-s-${bIdx}-${sIdx}`}>
            {powMatch[1]}
            <sup className="text-[0.75em] leading-none">{powMatch[2]}</sup>
          </span>
        );
      }
      return <span key={`${keyPrefix}-t-${bIdx}-${sIdx}`}>{sub}</span>;
    });
    return isBold ? (
      <strong key={`${keyPrefix}-b-${bIdx}`} className="font-semibold text-slate-900">
        {inner}
      </strong>
    ) : (
      <span key={`${keyPrefix}-p-${bIdx}`}>{inner}</span>
    );
  });
}

function renderPlainWithStrayLatex(text: string, keyPrefix: string) {
  const strayLatexRegex =
    /(\\(?:frac|dfrac|tfrac|sqrt|ln|log|sin|cos|tan|cot|sec|csc|int|sum|prod|lim|times|cdot|div|pm|mp|approx|neq|leq|geq|le|ge|infty|rightarrow|leftarrow|leftrightarrow|rightleftharpoons|to|Delta|alpha|beta|gamma|delta|theta|lambda|mu|pi|sigma|omega|Omega|phi|rho|varepsilon)\b(?:\s*\{[^{}]*\}(?:\s*\{[^{}]*\})?)?)/g;

  const parts = text.split(strayLatexRegex);
  return parts.map((part, idx) => {
    if (!part) return null;
    if (part.startsWith('\\') && strayLatexRegex.test(part)) {
      strayLatexRegex.lastIndex = 0;
      try {
        const html = katex.renderToString(part, {
          displayMode: false,
          throwOnError: false,
          strict: false,
          trust: false,
        });
        return (
          <span
            key={`${keyPrefix}-l-${idx}`}
            className="inline"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        );
      } catch {
        // fall through to plain text
      }
    }
    strayLatexRegex.lastIndex = 0;

    return <span key={`${keyPrefix}-r-${idx}`}>{renderWithBoldAndPowers(part, `${keyPrefix}-${idx}`)}</span>;
  });
}

export function MathText({ text, className = '' }: MathTextProps) {
  const rendered = useMemo(() => {
    if (!text) return null;
    const normalized = normalizeMathInput(text);
    const segments = tokenizeMath(normalized);
    return segments.map((seg, i) => {
      if (seg.type === 'text') {
        return <span key={i}>{renderPlainWithStrayLatex(seg.value, `t-${i}`)}</span>;
      }
      try {
        const html = katex.renderToString(seg.value, {
          displayMode: seg.display,
          throwOnError: false,
          strict: false,
          trust: false,
        });
        return (
          <span
            key={i}
            className={seg.display ? 'block my-2 overflow-x-auto text-center' : 'inline px-[1px]'}
            // KaTeX HTML output is generated strictly locally with trust:false
            dangerouslySetInnerHTML={{ __html: html }}
          />
        );
      } catch {
        return <span key={i}>{seg.value}</span>;
      }
    });
  }, [text]);

  return <span className={className}>{rendered}</span>;
}
