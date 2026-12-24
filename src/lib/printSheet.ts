import { getExamSpec } from '../data/examCatalog';
import type { BookmarkEntry } from '../types/exam';

function escapeHtml(raw: string): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function printRevisionSheet(params: {
  studentName: string;
  title: string;
  entries: BookmarkEntry[];
}): void {
  if (typeof document === 'undefined' || params.entries.length === 0) return;

  const dateStr = new Date().toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const rowsHtml = params.entries
    .map((entry, idx) => {
      const optionsHtml =
        entry.options.length > 0
          ? `<ul class="opts">${entry.options
              .map((opt, oIdx) => {
                const isKey =
                  opt.trim().toLowerCase() === entry.correctAnswer.trim().toLowerCase();
                return `<li class="${isKey ? 'correct' : ''}"><strong>${String.fromCharCode(65 + oIdx)}.</strong> ${escapeHtml(opt)}</li>`;
              })
              .join('')}</ul>`
          : '';

      const noteHtml = entry.note.trim()
        ? `<div class="note"><strong>My Note:</strong> ${escapeHtml(entry.note)}</div>`
        : '';

      return `
        <article class="card">
          <div class="meta">
            <span><strong>Q${idx + 1}</strong> · ${escapeHtml(getExamSpec(entry.exam).shortName)} · ${escapeHtml(entry.subject)} · ${escapeHtml(entry.chapter)}</span>
            <span class="tag">${entry.reason === 'wrong_answer' ? 'Missed' : 'Bookmarked'}</span>
          </div>
          <p class="prompt">${escapeHtml(entry.prompt)}</p>
          ${optionsHtml}
          <p class="answer"><strong>Answer:</strong> ${escapeHtml(entry.correctAnswer)}</p>
          <p class="expl">${escapeHtml(entry.explanation)}</p>
          ${noteHtml}
        </article>
      `;
    })
    .join('');

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(params.title)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      color: #0f172a;
      margin: 0;
      padding: 28px 34px;
      line-height: 1.5;
      font-size: 12.5px;
    }
    header {
      border-bottom: 2px solid #1d4ed8;
      padding-bottom: 12px;
      margin-bottom: 20px;
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 16px;
    }
    header h1 { margin: 0; font-size: 20px; color: #0f172a; }
    header p { margin: 4px 0 0; font-size: 11.5px; color: #475569; }
    .card {
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 12px 14px;
      margin-bottom: 12px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .meta {
      display: flex;
      justify-content: space-between;
      font-size: 11px;
      color: #475569;
      margin-bottom: 6px;
      border-bottom: 1px solid #e2e8f0;
      padding-bottom: 4px;
    }
    .tag {
      font-weight: 600;
      color: #1d4ed8;
    }
    .prompt { margin: 6px 0 8px; font-weight: 500; white-space: pre-wrap; }
    .opts { list-style: none; padding: 0; margin: 0 0 8px; display: grid; grid-template-columns: 1fr 1fr; gap: 4px 12px; font-size: 11.5px; }
    .opts li.correct { color: #065f46; font-weight: 600; }
    .answer { margin: 4px 0; font-size: 11.5px; color: #065f46; }
    .expl { margin: 4px 0 0; font-size: 11.5px; color: #334155; white-space: pre-wrap; }
    .note {
      margin-top: 8px;
      padding: 6px 10px;
      background: #f8fafc;
      border-left: 3px solid #1d4ed8;
      font-size: 11.5px;
      color: #1e293b;
      white-space: pre-wrap;
    }
    @media print {
      body { padding: 14px 18px; }
    }
  </style>
</head>
<body>
  <header>
    <div>
      <h1>${escapeHtml(params.title)}</h1>
      <p>Prepared for ${escapeHtml(params.studentName)} · ${params.entries.length} ${params.entries.length === 1 ? 'item' : 'items'}</p>
    </div>
    <p>${escapeHtml(dateStr)} · Prashna</p>
  </header>
  ${rowsHtml}
</body>
</html>`;

  // Render inside a hidden iframe to avoid window.open() popup blockers inside embedded frames
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc) {
    iframe.remove();
    return;
  }
  doc.open();
  doc.write(html);
  doc.close();

  window.setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      window.setTimeout(() => iframe.remove(), 1000);
    }
  }, 250);
}

export function printCbtPaper(params: {
  studentName: string;
  title: string;
  subtitle: string;
  includeAnswers: boolean;
  sections: {
    label: string;
    questions: {
      prompt: string;
      diagram?: { svg: string; caption?: string };
      options: string[];
      correctAnswer: string;
      explanation: string;
      studentAnswer?: string;
    }[];
  }[];
  scoreSummary?: string;
}): void {
  if (typeof document === 'undefined') return;
  const dateStr = new Date().toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const stripUnsafeSvg = (raw: string): string =>
    raw
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<style[\s\S]*?<\/style>/gi, '')
      .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
      .replace(/<(iframe|object|embed|image|use|animate|set|feImage)\b[^>]*\/?>/gi, '')
      .replace(/\s+on[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/javascript\s*:/gi, '')
      .replace(/data\s*:/gi, '');

  let globalIndex = 0;
  const sectionsHtml = params.sections
    .map((sec) => {
      const qsHtml = sec.questions
        .map((q) => {
          globalIndex += 1;
          const figHtml =
            q.diagram?.svg && /<svg[\s>]/i.test(q.diagram.svg)
              ? `<figure class="fig">${stripUnsafeSvg(q.diagram.svg)}${
                  q.diagram.caption ? `<figcaption>${escapeHtml(q.diagram.caption)}</figcaption>` : ''
                }</figure>`
              : '';
          const optsHtml =
            q.options.length > 0
              ? `<ul class="opts">${q.options
                  .map((o, idx) => {
                    const isKey =
                      params.includeAnswers &&
                      o.trim().toLowerCase() === q.correctAnswer.trim().toLowerCase();
                    return `<li class="${isKey ? 'correct' : ''}">(${idx + 1}) ${escapeHtml(o)}</li>`;
                  })
                  .join('')}</ul>`
              : `<p class="num">Numerical Answer: _________________</p>`;

          const ansBlock = params.includeAnswers
            ? `<div class="ans"><strong>Key:</strong> ${escapeHtml(q.correctAnswer)}${
                q.studentAnswer ? ` · <strong>Your Response:</strong> ${escapeHtml(q.studentAnswer)}` : ''
              }<div class="expl">${escapeHtml(q.explanation)}</div></div>`
            : '';

          return `<article class="q">
            <p class="prompt"><strong>Q${globalIndex}.</strong> ${escapeHtml(q.prompt)}</p>
            ${figHtml}
            ${optsHtml}
            ${ansBlock}
          </article>`;
        })
        .join('');

      return `<section><h2>${escapeHtml(sec.label)}</h2>${qsHtml}</section>`;
    })
    .join('');

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(params.title)}</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; padding: 24px 32px; font-size: 12px; line-height: 1.5; }
    header { border-bottom: 3px solid #ea580c; padding-bottom: 10px; margin-bottom: 18px; display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; }
    header h1 { margin: 0; font-size: 19px; }
    header p { margin: 3px 0 0; color: #475569; font-size: 11px; }
    h2 { background: #eff6ff; border-left: 4px solid #1d4ed8; padding: 5px 10px; font-size: 13px; margin: 16px 0 10px; }
    .q { border: 1px solid #cbd5e1; border-radius: 6px; padding: 10px 12px; margin-bottom: 9px; break-inside: avoid; }
    .prompt { margin: 0 0 6px; white-space: pre-wrap; }
    .fig { margin: 6px auto 8px; max-width: 320px; border: 1px solid #cbd5e1; border-radius: 6px; padding: 6px; text-align: center; background: #fff; }
    .fig svg { width: 100%; height: auto; max-height: 190px; display: block; }
    .fig figcaption { font-size: 10px; color: #475569; margin-top: 3px; }
    .opts { list-style: none; padding: 0; margin: 0; display: grid; grid-template-columns: 1fr 1fr; gap: 3px 12px; }
    .opts li.correct { color: #065f46; font-weight: 600; }
    .num { margin: 4px 0; color: #475569; }
    .ans { margin-top: 6px; padding-top: 6px; border-top: 1px dashed #cbd5e1; color: #065f46; font-size: 11px; }
    .expl { color: #334155; margin-top: 3px; white-space: pre-wrap; }
    footer { margin-top: 20px; border-top: 1px solid #e2e8f0; padding-top: 8px; text-align: center; font-size: 10.5px; color: #64748b; }
  </style>
</head>
<body>
  <header>
    <div>
      <h1>${escapeHtml(params.title)}</h1>
      <p>${escapeHtml(params.subtitle)} · Candidate: ${escapeHtml(params.studentName)}${
        params.scoreSummary ? ` · ${escapeHtml(params.scoreSummary)}` : ''
      }</p>
    </div>
    <p>${escapeHtml(dateStr)} · Prashna CBT</p>
  </header>
  ${sectionsHtml}
  <footer>Prashna CBT Simulator · Official archives available via NTA, IIT JEE Advanced &amp; CBSE portals</footer>
</body>
</html>`;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc) {
    iframe.remove();
    return;
  }
  doc.open();
  doc.write(html);
  doc.close();
  window.setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      window.setTimeout(() => iframe.remove(), 1000);
    }
  }, 250);
}

