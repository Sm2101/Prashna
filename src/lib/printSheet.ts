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
