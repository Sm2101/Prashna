import { useMemo } from 'react';
import katex from 'katex';

interface MathTextProps {
  text: string;
  className?: string;
}

type Segment = { type: 'text'; value: string } | { type: 'math'; value: string; display: boolean };

function tokenizeMath(input: string): Segment[] {
  const segments: Segment[] = [];
  // Matches $$...$$ display math, \[...\] display math, $...$ inline math, or \(...\) inline math
  const regex = /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\$(?!\s)(?:\\.|[^$\\])+(?<!\s)\$)/g;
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
      segments.push({ type: 'math', value: token.slice(1, -1).trim(), display: false });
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

function renderFormattedText(text: string, keyPrefix: string) {
  // Lightly format simple caret powers like x^2 or 10^-3 when not wrapped in $...$
  const parts = text.split(/([A-Za-z0-9)\]]+\^-?\d+)/g);
  return parts.map((part, idx) => {
    const powMatch = /^([A-Za-z0-9)\]]+)\^(-?\d+)$/.exec(part);
    if (powMatch && powMatch[1].length <= 8) {
      return (
        <span key={`${keyPrefix}-${idx}`}>
          {powMatch[1]}
          <sup className="text-[0.75em] leading-none">{powMatch[2]}</sup>
        </span>
      );
    }
    return <span key={`${keyPrefix}-${idx}`}>{part}</span>;
  });
}

export function MathText({ text, className = '' }: MathTextProps) {
  const rendered = useMemo(() => {
    if (!text) return null;
    const segments = tokenizeMath(text);
    return segments.map((seg, i) => {
      if (seg.type === 'text') {
        return <span key={i}>{renderFormattedText(seg.value, `t-${i}`)}</span>;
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
            className={seg.display ? 'block my-2 overflow-x-auto text-center' : 'inline-block align-middle px-0.5'}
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
