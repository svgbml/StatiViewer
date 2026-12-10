import { strToU8, zipSync } from 'fflate'
import { type BuiltTable, mergeSpans } from '../tables/table'
import { pngSize } from './docx'
import type { Report } from './report'

/**
 * Het verslag als LaTeX (v0.35.0, ADR 0027): main.tex met booktabs-tabellen (longtable, zodat lange
 * tabellen over pagina's lopen), de figuren als PNG en een BibTeX-bestand voor StatiViewer.
 * LaTeX nummert figuren en tabellen zelf op volgorde; dat is dezelfde volgorde als in het verslag.
 */

const SYMBOLS: Record<string, string> = {
  α: '$\\alpha$', β: '$\\beta$', γ: '$\\gamma$', δ: '$\\delta$', ε: '$\\varepsilon$', η: '$\\eta$', θ: '$\\theta$', κ: '$\\kappa$', λ: '$\\lambda$',
  μ: '\\textmu{}', µ: '\\textmu{}', ν: '$\\nu$', π: '$\\pi$', ρ: '$\\rho$', σ: '$\\sigma$', τ: '$\\tau$', φ: '$\\varphi$', χ: '$\\chi$', ψ: '$\\psi$', ω: '$\\omega$',
  Δ: '$\\Delta$', Σ: '$\\Sigma$', Ω: '$\\Omega$',
  '²': '\\textsuperscript{2}', '³': '\\textsuperscript{3}', '¹': '\\textsuperscript{1}', '⁻': '\\textsuperscript{$-$}',
  '≤': '$\\leq$', '≥': '$\\geq$', '±': '$\\pm$', '×': '$\\times$', '−': '$-$', '≈': '$\\approx$', '≠': '$\\neq$', '√': '$\\surd$', '∞': '$\\infty$',
  '→': '$\\rightarrow$', '·': '$\\cdot$', '°': '\\textdegree{}', '‰': '\\textperthousand{}', '…': '\\ldots{}', '⊘': '',
  '\\': '\\textbackslash{}', '&': '\\&', '%': '\\%', $: '\\$', '#': '\\#', _: '\\_', '{': '\\{', '}': '\\}', '~': '\\textasciitilde{}', '^': '\\textasciicircum{}',
}

/** Tekst veilig in LaTeX: speciale tekens ge-escaped, Griekse letters en symbolen als LaTeX-opdracht. */
export function escapeLatex(s: string) {
  return [...s.replace(/[\r\n\t]+/g, ' ')].map((c) => SYMBOLS[c] ?? c).join('')
}

export function tableLatex(t: BuiltTable, prefixCaption: { caption: string; label: string }, merge = false) {
  const cols = t.headers.length
  if (!cols) return ''
  const spec = t.align.map((a) => (a === 'right' ? 'r' : 'l')).join('')
  const cell = (c: string, i: number, italic = false) => (italic && c ? `\\textit{${escapeLatex(c)}}` : escapeLatex(c)) + (i < cols - 1 ? ' & ' : '')
  const spanRows: string[] = []
  if (t.spans?.length) {
    const parts: string[] = []
    const rules: string[] = []
    for (let i = 0; i < cols; ) {
      const s = t.spans.find((x) => x.from === i)
      if (s) {
        parts.push(`\\multicolumn{${s.to - s.from + 1}}{c}{${escapeLatex(s.label)}}`)
        rules.push(`\\cmidrule(lr){${s.from + 1}-${s.to + 1}}`)
        i = s.to + 1
      } else (parts.push(''), i++)
    }
    spanRows.push(`${parts.join(' & ')} \\\\`, rules.join(' '))
  }
  const head = [...spanRows, `${t.headers.map((h, i) => cell(h, i)).join('')} \\\\`, '\\midrule']
  const spans = merge ? mergeSpans(t.rows) : t.rows.map(() => 1)
  const body = t.rows.map((r, ri) => `${r.map((c, i) => cell(i === 0 && spans[ri] === 0 ? '' : c, i, !!t.italic?.[i])).join('')} \\\\`)
  const total = t.totalRow ? ['\\midrule', `${t.totalRow.map((c, i) => (i < cols - 1 ? `\\textbf{${escapeLatex(c)}} & ` : `\\textbf{${escapeLatex(c)}}`)).join('')} \\\\`] : []
  return [
    `\\begin{longtable}{${spec}}`,
    `\\caption{${escapeLatex(prefixCaption.caption)}}\\label{${prefixCaption.label}} \\\\`,
    '\\toprule',
    ...head,
    '\\endfirsthead',
    '\\toprule',
    ...head,
    '\\endhead',
    '\\bottomrule',
    '\\endlastfoot',
    ...body,
    ...total,
    '\\end{longtable}',
  ].join('\n')
}

/** `images`: bestandsnaam en breedte in cm per afbeelding. */
export function reportToLatex(report: Report, images: Map<string, { file: string; cm: number }>, o: { citation?: boolean } = {}) {
  const babel = report.lang === 'en' ? 'english' : 'dutch'
  const out: string[] = [
    '% Gemaakt met StatiViewer. Compileer met pdflatex (of xelatex als een teken niet lukt).',
    '\\documentclass[11pt,a4paper]{article}',
    '\\usepackage[utf8]{inputenc}',
    '\\usepackage[T1]{fontenc}',
    `\\usepackage[${babel}]{babel}`,
    '\\usepackage{textcomp,amsmath,graphicx,booktabs,longtable,url}',
    '\\usepackage[margin=2.5cm]{geometry}',
    '\\usepackage[labelfont=bf]{caption}',
  ]
  const title = report.blocks.find((b) => b.kind === 'title')
  if (title?.kind === 'title') out.push(`\\title{${escapeLatex(title.text)}}`, '\\author{}', `\\date{${escapeLatex(title.sub)}}`)
  out.push('', '\\begin{document}', title ? '\\maketitle' : '', '')
  for (const b of report.blocks) {
    if (b.kind === 'title') continue
    if (b.kind === 'heading') out.push(`\\section*{${escapeLatex(b.text)}}`, '')
    else if (b.kind === 'text') out.push(b.bold ? `\\textbf{${escapeLatex(b.text)}}` : b.italic ? `\\textit{${escapeLatex(b.text)}}` : escapeLatex(b.text), '')
    else if (b.kind === 'table') out.push(tableLatex(b.table, { caption: b.caption, label: `tab:${b.number}` }, !!b.render.merge), '')
    else {
      const img = images.get(b.id)
      out.push('\\begin{figure}[htbp]', '\\centering', img ? `\\includegraphics[width=${img.cm >= 15.95 ? '\\linewidth' : `${img.cm.toFixed(2)}cm`}]{${img.file}}` : '% (afbeelding ontbreekt)', `\\caption{${escapeLatex(b.caption)}}`, `\\label{fig:${b.number}}`, '\\end{figure}', '')
    }
  }
  if (o.citation) out.push('% Met BibTeX: \\nocite{stativiewer} en \\bibliography{stativiewer} (zie stativiewer.bib).')
  out.push('\\end{document}', '')
  return out.join('\n')
}

/** Een zip met main.tex, figures/figuur-n.png en stativiewer.bib. */
export function latexZip(report: Report, pngs: Map<string, Uint8Array | null>, bibtex: string) {
  const files: Record<string, Uint8Array> = {}
  const names = new Map<string, { file: string; cm: number }>()
  for (const b of report.blocks)
    if (b.kind === 'image' && pngs.get(b.id)) {
      const name = `figures/figuur-${b.number}.png`
      names.set(b.id, { file: name, cm: Math.min(16, (pngSize(pngs.get(b.id)!).width / 300) * 2.54) })
      files[name] = pngs.get(b.id)!
    }
  files['main.tex'] = strToU8(reportToLatex(report, names, { citation: !!bibtex }))
  if (bibtex) files['stativiewer.bib'] = strToU8(bibtex)
  return zipSync(files)
}
