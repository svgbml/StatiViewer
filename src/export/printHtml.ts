import { toHtml } from '../tables/table'
import type { Report } from './report'

/**
 * Het verslag als HTML om af te drukken (v0.35.0): A4 met marges van 2,5 cm, Times, figuren en
 * tabellen niet over een pagina gebroken, kopjes niet onderaan een pagina. Alle tekst ge-escaped;
 * de afbeeldingen zijn data-URL's.
 */

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

export function reportToHtml(report: Report, images: Map<string, string>) {
  const body: string[] = []
  for (const b of report.blocks) {
    if (b.kind === 'title') body.push(`<h1>${esc(b.text)}</h1><p class="sub">${esc(b.sub)}</p>`)
    else if (b.kind === 'heading') body.push(`<h2>${esc(b.text)}</h2>`)
    else if (b.kind === 'text') body.push(`<p>${b.bold ? `<b>${esc(b.text)}</b>` : b.italic ? `<i>${esc(b.text)}</i>` : esc(b.text)}</p>`)
    else if (b.kind === 'table') body.push(`<div class="table">${toHtml(b.table, b.prefix, b.caption, b.render)}</div>`)
    else {
      const src = images.get(b.id)
      const img = src && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(src) ? `<img src="${src}" alt="${esc(b.alt || b.caption)}">` : ''
      body.push(`<figure>${img}<figcaption><b>${esc(b.prefix)}</b> ${esc(b.caption)}</figcaption></figure>`)
    }
  }
  return `<!DOCTYPE html>
<html lang="${report.lang}">
<head>
<meta charset="utf-8">
<title>${esc(report.title)}</title>
<style>
@page { size: A4; margin: 25mm; }
body { font-family: 'Times New Roman', Times, 'Liberation Serif', serif; font-size: 11pt; line-height: 1.4; color: #000; margin: 0; }
h1 { font-size: 20pt; margin: 0 0 4pt; }
h2 { font-size: 14pt; margin: 18pt 0 6pt; break-after: avoid; page-break-after: avoid; }
p { margin: 0 0 6pt; }
.sub { color: #555; font-style: italic; font-size: 10pt; }
figure { margin: 12pt 0; break-inside: avoid; page-break-inside: avoid; }
figure img { width: 100%; height: auto; display: block; }
figcaption { font-size: 10pt; margin-top: 4pt; }
.table { margin: 12pt 0; break-inside: avoid; page-break-inside: avoid; font-size: 10pt; }
.table p { break-after: avoid; page-break-after: avoid; }
table { width: auto; }
thead { display: table-header-group; }
</style>
</head>
<body>
${body.join('\n')}
</body>
</html>
`
}
