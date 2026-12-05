import { BlogPost, Project, User } from '../types';

/**
 * PDF export for a blog article: the printable A4 document is built as a plain
 * HTML page and opened in a print window — the browser's print dialog renders
 * the PDF ("Save as PDF" printer), so no PDF library is needed. The article
 * prose arrives pre-rendered: the reader's app-markdown shadow tree is
 * serialized by the caller (its adopted stylesheets come along as cssText), so
 * headings, tables, KaTeX formulas and base64 images print exactly as read.
 */
export interface BlogPrintData {
  post: Pick<BlogPost, 'title' | 'subtitle' | 'tags' | 'publishedAt' | 'createdAt' | 'updatedAt'>;
  author?: User;
  project?: Project;
  appName: string;
  lang: string;
  categoryLabel: string;
  statusLabel: string;
  dateText: string;
  readTimeText: string;
  footerText: string;
  barHintText: string;
  barPrintLabel: string;
  fileName: string;
  proseHtml: string;
  proseCss: string;
  fontFaceCss: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// paper palette overrides the app design tokens: the PDF pages A4 on white
// paper, no matter which theme (dark, cyberpunk…) the app runs in; it also
// resets the reader text zoom and reflows content that scrolls on screen
const PRINT_BASE_CSS = `
@page { size: A4; margin: 14mm 15mm 18mm; }
:root {
  --text-primary: #111827;
  --text-secondary: #475569;
  --text-muted: #64748b;
  --border-subtle: #e2e8f0;
  --border-strong: #cbd5e1;
  --bg-subtle: #f1f5f9;
  --bg-surface: #ffffff;
  --bg-canvas: #ffffff;
  --accent-primary: #4338ca;
  --accent-border: #c7d2fe;
  --accent-soft: #eef2ff;
  --radius-md: 8px;
  --font-mono: 'JetBrains Mono', monospace;
}
html, body { margin: 0; background: #ffffff; color: var(--text-primary); font-family: 'Manrope', 'Segoe UI', system-ui, sans-serif; }
.print-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 16px;
  background: var(--bg-subtle);
  border-bottom: 1px solid var(--border-subtle);
  color: var(--text-secondary);
  font-size: 12.5px;
}
.print-bar button {
  font: inherit;
  font-weight: 600;
  padding: 6px 16px;
  border-radius: 6px;
  border: 1px solid var(--border-strong);
  background: #ffffff;
  color: var(--text-primary);
  cursor: pointer;
}
/* the sheet fills the printable width (180mm of A4) so the prose runs edge to
   edge of the print area; on screen it keeps a centered paper column */
.print-sheet { width: 100%; max-width: 180mm; margin: 0 auto; padding: 8mm 0 12mm; }
.print-header { border-bottom: 1px solid var(--border-subtle); padding-bottom: 6mm; margin-bottom: 7mm; }
.print-kicker {
  font-size: 10pt;
  font-weight: 650;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--accent-primary);
}
.print-title { font-size: 21pt; line-height: 1.25; font-weight: 700; letter-spacing: -0.01em; margin: 4px 0 3px; }
.print-lead { font-size: 12.5pt; line-height: 1.5; color: var(--text-secondary); margin: 0 0 5px; }
.print-meta { display: flex; flex-wrap: wrap; font-size: 10.5pt; color: var(--text-muted); }
.print-meta span + span::before { content: '\\00B7'; margin: 0 7px; color: var(--border-strong); }
.print-project { margin-top: 4px; font-size: 10.5pt; color: var(--text-secondary); }
.prose { zoom: 1; }
app-button { display: none; }
app-checkbox { display: contents; }
/* checklist rows serialize their app-checkbox children as plain text: the print
   sheet draws its own ☐/☑ marker, keeping the checkbox visual on paper */
.checklist-row::before {
  content: '\\2610';
  font-family: 'Segoe UI Symbol', 'Manrope', sans-serif;
  font-size: 1.15em;
}
.checklist-row.is-checked::before { content: '\\2611'; color: var(--accent-primary); }
.checklist-row { break-inside: avoid; }
.prose-img { max-width: 130mm; }
/* screen scrollboxes (code, wide tables, display math) must not clip on paper */
pre.code-block-pre { white-space: pre-wrap; overflow: visible; scrollbar-gutter: auto; }
.table-wrap, .math-block { overflow: visible; }
.prose-table th { white-space: normal; }
.print-tags { margin-top: 9mm; padding-top: 4mm; border-top: 1px solid var(--border-subtle); color: var(--text-muted); font-size: 10.5pt; }
.print-footer { margin-top: 5mm; color: var(--text-muted); font-size: 9.5pt; }
@media print { .no-print { display: none; } }
`;

// the print dialog opens once the popup finishes loading (fonts, base64 images);
// canceling the dialog leaves the preview page with its Print button
const PRINT_AUTO_SCRIPT = `
window.addEventListener('load', function () {
  setTimeout(function () {
    window.focus();
    window.print();
  }, 400);
});
`;

export function buildBlogPrintDocumentHtml(data: BlogPrintData): string {
  const esc = escapeHtml;
  const authorMeta = data.author
    ? [data.author.role, data.author.department].filter(Boolean).join(' \u00b7 ')
    : '';
  const authorLine = data.author
    ? authorMeta
      ? `${data.author.name} (${authorMeta})`
      : data.author.name
    : '';
  const metaSpans = [
    authorLine ? `<span>${esc(authorLine)}</span>` : '',
    `<span>${esc(data.dateText)}</span>`,
    data.readTimeText ? `<span>${esc(data.readTimeText)}</span>` : '',
  ].filter(Boolean);
  const projectLine = data.project ? `${data.project.key} \u00b7 ${data.project.name}` : '';
  const tagsLine = data.post.tags.map((tag) => `#${tag}`).join(' \u00b7 ');

  return `<!doctype html>
<html lang="${esc(data.lang)}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(data.fileName)}</title>
<style>${data.fontFaceCss}</style>
<style>${data.proseCss}</style>
<style>${PRINT_BASE_CSS}</style>
</head>
<body>
<div class="print-bar no-print">
  <span>${esc(data.barHintText)}</span>
  <button type="button" onclick="window.print()">${esc(data.barPrintLabel)}</button>
</div>
<main class="print-sheet">
  <header class="print-header">
    <div class="print-kicker">${esc(data.appName)} \u00b7 ${esc(data.categoryLabel)} \u00b7 ${esc(data.statusLabel)}</div>
    <h1 class="print-title">${esc(data.post.title)}</h1>
    ${data.post.subtitle ? `<p class="print-lead">${esc(data.post.subtitle)}</p>` : ''}
    <div class="print-meta">${metaSpans.join('')}</div>
    ${projectLine ? `<div class="print-project">${esc(projectLine)}</div>` : ''}
  </header>
  <div class="prose">${data.proseHtml}</div>
  ${tagsLine ? `<div class="print-tags">${esc(tagsLine)}</div>` : ''}
  <footer class="print-footer">${esc(data.footerText)}</footer>
</main>
<script>${PRINT_AUTO_SCRIPT}</script>
</body>
</html>`;
}

// @font-face rules are global (the app defines them in the document stylesheet,
// never inside shadow roots); they are copied into the print window with
// absolute URLs, because a popup resolves relative url() against about:blank
export function collectPrintFontFaceCss(): string {
  const faces: string[] = [];
  for (const sheet of Array.from(document.styleSheets)) {
    let rules: CSSRuleList;
    try {
      rules = sheet.cssRules;
    } catch {
      continue; // cross-origin stylesheet
    }
    for (const rule of Array.from(rules)) {
      if (!(rule instanceof CSSFontFaceRule)) continue;
      faces.push(
        rule.cssText.replace(/url\((['"]?)([^'")]+)\1\)/g, (match, _quote: string, raw: string) => {
          if (raw.startsWith('data:') || raw.startsWith('http')) return match;
          return `url("${new URL(raw, document.baseURI).href}")`;
        })
      );
    }
  }
  return faces.join('\n');
}

export function openBlogPrintWindow(html: string): Window | null {
  const win = window.open('', '_blank');
  if (!win) return null;
  win.document.open();
  win.document.write(html);
  win.document.close();
  return win;
}
