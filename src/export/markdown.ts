import { strToU8, zipSync } from 'fflate'
import type { BuiltTable } from '../tables/table'
import type { Report } from './report'

/**
 * Het verslag als Markdown of Quarto (v0.53.0, ADR 0045): één tekstbestand met pipe-tabellen en de
 * figuren als PNG ernaast. Quarto krijgt een YAML-kop en labels (#fig-1, #tbl-1), zodat het zelf
 * nummert en kruisverwijzingen kan maken; gewone Markdown krijgt de nummers als tekst.
 */

/** Tekst in een tabelcel: geen regeleinden, en | als \|. */
const cell = (s: string) => s.replace(/[\r\n]+/g, ' ').replace(/\|/g, '\\|').trim()

export function tableMarkdown(t: BuiltTable) {
  if (!t.headers.length) return ''
  const line = (cells: string[]) => `| ${cells.map(cell).join(' | ')} |`
  const out = [line(t.headers), `|${t.align.map((a) => (a === 'right' ? '---:' : ':---')).join('|')}|`, ...t.rows.map(line)]
  if (t.totalRow) out.push(line(t.totalRow.map((c) => (c ? `**${c}**` : ''))))
  return out.join('\n')
}

const yaml = (s: string) => JSON.stringify(s)

export function reportToMarkdown(report: Report, files: Map<string, string>, quarto: boolean): string {
  const out: string[] = []
  for (const b of report.blocks) {
    switch (b.kind) {
      case 'title':
        if (quarto) out.push(['---', `title: ${yaml(b.text)}`, `subtitle: ${yaml(b.sub)}`, `lang: ${report.lang}`, 'format:', '  html: default', '  docx: default', '---'].join('\n'))
        else out.push(`# ${b.text}`, `*${b.sub}*`)
        break
      case 'heading':
        out.push(`## ${b.text}`)
        break
      case 'text':
        out.push(b.bold ? `**${b.text}**` : b.italic ? `*${b.text}*` : b.text)
        break
      case 'table': {
        const table = tableMarkdown(b.table)
        const notes = (b.table.notes ?? []).map((n) => `*${n}*`)
        // Quarto: het bijschrift onder de tabel met een label; Markdown: het nummer erboven, zoals in APA.
        if (quarto) out.push(`${table}\n\n: ${b.caption} {#tbl-${b.number}}`, ...notes)
        else out.push(`**${b.prefix}** ${b.caption}`, table, ...notes)
        break
      }
      case 'image': {
        const file = files.get(b.id)
        if (!file) break
        const alt = b.alt ?? b.caption
        if (quarto) out.push(`![${b.caption}](${file}){#fig-${b.number} fig-alt=${yaml(alt)}}`)
        else out.push(`![${alt}](${file})`, `**${b.prefix}** ${b.caption}`)
        break
      }
    }
  }
  return out.join('\n\n') + '\n'
}

/** Een zip met verslag.md of verslag.qmd en de map figuren. */
export function markdownZip(report: Report, pngs: Map<string, Uint8Array | null>, quarto: boolean, base: string) {
  const files: Record<string, Uint8Array> = {}
  const names = new Map<string, string>()
  for (const b of report.blocks)
    if (b.kind === 'image' && pngs.get(b.id)) {
      const name = `figuren/figuur-${b.number}.png`
      names.set(b.id, name)
      files[name] = pngs.get(b.id)!
    }
  files[`${base}.${quarto ? 'qmd' : 'md'}`] = strToU8(reportToMarkdown(report, names, quarto))
  return zipSync(files)
}

/** Platte tekst uit HTML voor het klembord: een regel per blok, tabs tussen cellen (v0.55.1). */
export function htmlToText(html: string): string {
  const marked = html
    .replace(/<\/(t[dh])>/gi, '</$1>\t')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|h[1-6]|li|tr|div|figcaption|figure|table|ul|ol|header|section)>/gi, '</$1>\n')
  const text = new DOMParser().parseFromString(marked, 'text/html').body.textContent ?? ''
  return text
    .split('\n')
    .map((l) => l.replace(/^ +/, '').replace(/[ \t]+$/, ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}
