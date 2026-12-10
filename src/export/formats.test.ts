import { strFromU8, unzipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { newChart } from '../charts/builder'
import { newSchema, presetSteps } from '../charts/schema'
import { datasetFromRows } from '../data/dataset'
import type { Project } from '../projects'
import { DUTCH_TEST, newTest } from '../stats/testOut'
import { DUTCH, newTable } from '../tables/table'
import { escapeLatex, latexZip, tableLatex } from './latex'
import { citation } from './methods'
import { reportToHtml } from './printHtml'
import { reportToPptx } from './pptx'
import { type ReportWords, buildReport } from './report'

const PNG = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAQAAAACCAYAAACZgbYnAAAAEklEQVR4nGNgYGD4z8DAwMDAAAAPBAEAQGmrpgAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0))
const words = (): ReportWords => ({
  table: DUTCH,
  test: DUTCH_TEST,
  chart: { count: 'Aantal', value: 'Waarde' },
  tablePrefix: (n) => `Tabel ${n}.`,
  figurePrefix: (n) => `Figuur ${n}.`,
  results: 'Resultaten',
  notes: 'Notities',
  data: 'Gegevens',
  made: (d) => `Gemaakt op ${d}`,
  methods: 'Methode',
  appendix: 'Bijlage',
  references: 'Literatuur',
})
function report(rows = 4) {
  const ds = datasetFromRows('Groei & co', [['Licht (cm)', 'Donker (cm)'], ...Array.from({ length: rows }, (_, i) => [`5,${i % 9}`, `6,${i % 7}`])], true)
  const p: Project = {
    id: 'p',
    name: 'Proef 50% <b>',
    createdAt: 0,
    updatedAt: 0,
    datasets: [ds],
    charts: [{ ...newChart(ds, 'scatter', 'Grafiek 1'), caption: 'OD_600 bij 37 °C' }],
    tables: [newTable(ds, 'summary', 'Tabel 1')],
    tests: [newTest(ds, 'ttest', 'Toets 1')],
    schemas: [newSchema('Werkwijze', presetSteps('sanger', 'nl'))],
  }
  const r = buildReport(p, { site: 'nl', words, notes: false, data: true, methods: true, version: 'v0.35.0', date: new Date(2026, 11, 10) })
  const pngs = new Map(r.blocks.flatMap((b) => (b.kind === 'image' ? [[b.id, PNG] as const] : [])))
  return { r, pngs }
}

describe('LaTeX (v0.35.0)', () => {
  it('escapet speciale tekens en zet symbolen om', () => {
    expect(escapeLatex('50% & $5_a {x} ~^ \\ #1')).toBe('50\\% \\& \\$5\\_a \\{x\\} \\textasciitilde{}\\textasciicircum{} \\textbackslash{} \\#1')
    expect(escapeLatex('α = 0,05; χ² ≤ 3 µl ± 2 bij 37 °C')).toBe('$\\alpha$ = 0,05; $\\chi$\\textsuperscript{2} $\\leq$ 3 \\textmu{}l $\\pm$ 2 bij 37 \\textdegree{}C')
    expect(escapeLatex('ëé')).toBe('ëé')
  })

  it('maakt een booktabs-tabel met kopjes, cursief en totaal', () => {
    const t = { keys: ['a', 'b', 'c'], headers: ['Gen', 'Licht', 'Donker'], rows: [['BRCA1', '1,0', '2,0']], values: [], align: ['left', 'right', 'right'] as ('left' | 'right')[], decimals: [], spans: [{ label: 'OD', from: 1, to: 2 }], italic: [true, false, false], totalRow: ['Totaal', '1,0', '2,0'] }
    const tex = tableLatex(t, { caption: 'Groei', label: 'tab:1' })
    expect(tex).toContain('\\begin{longtable}{lrr}')
    expect(tex).toContain(' & \\multicolumn{2}{c}{OD} \\\\')
    expect(tex).toContain('\\cmidrule(lr){2-3}')
    expect(tex).toContain('\\textit{BRCA1} & 1,0 & 2,0 \\\\')
    expect(tex).toContain('\\textbf{Totaal} & \\textbf{1,0} & \\textbf{2,0} \\\\')
    expect(tex.indexOf('\\endhead')).toBeLessThan(tex.indexOf('BRCA1'))
  })

  it('zip met main.tex, figuren en bib; nummers in dezelfde volgorde', () => {
    const { r, pngs } = report()
    const files = unzipSync(latexZip(r, pngs, citation('nl', 'v0.35.0', 2026).bibtex))
    expect(Object.keys(files).sort()).toEqual(['figures/figuur-1.png', 'figures/figuur-2.png', 'main.tex', 'stativiewer.bib'])
    const tex = strFromU8(files['main.tex']!)
    expect(tex).toContain('\\usepackage[dutch]{babel}')
    expect(tex).toContain('\\title{Proef 50\\% <b>}')
    expect(tex).toMatch(/\\includegraphics\[width=0\.03cm\]\{figures\/figuur-2\.png\}/)
    expect(tex).toContain('\\caption{OD\\_600 bij 37 \\textdegree{}C}')
    expect(tex).toContain('\\section*{Resultaten: Groei \\& co}')
    // Volgorde: schema (figuur 1), tabel 1, figuur 2, toets.
    const order = ['figures/figuur-1.png', 'label{tab:1}', 'figures/figuur-2.png', 'label{tab:2}']
    let at = -1
    for (const o of order) (expect(tex.indexOf(o), o).toBeGreaterThan(at), (at = tex.indexOf(o)))
    expect(tex.trim().endsWith('\\end{document}')).toBe(true)
  })
})

describe('PowerPoint (v0.35.0)', () => {
  it('een titeldia en één dia per figuur en tabel, lange tabellen verdeeld', async () => {
    const { r, pngs } = report(30)
    const bytes = await reportToPptx(r, pngs, { continued: 'vervolg' })
    const files = unzipSync(bytes)
    const slides = Object.keys(files).filter((f) => /^ppt\/slides\/slide\d+\.xml$/.test(f))
    // Titel, methode-schema, methode-tekst, samenvatting, grafiek, toets; de gegevens (bijlage) niet.
    expect(slides.length).toBe(7)
    const all = slides.map((f) => strFromU8(files[f]!)).join('')
    expect(all).toContain('Proef 50% &lt;b&gt;')
    expect(all).toContain('Figuur 2. OD_600 bij 37 °C')
    expect(all).toContain('Welch')
    expect(Object.keys(files).filter((f) => f.startsWith('ppt/media/') && f.endsWith('.png')).length).toBe(2)
  })
})

describe('afdrukken (v0.35.0)', () => {
  it('HTML met ge-escapete tekst en alleen PNG-data als afbeelding', () => {
    const { r } = report()
    const ids = r.blocks.flatMap((b) => (b.kind === 'image' ? [b.id] : []))
    const html = reportToHtml(r, new Map([[ids[0]!, 'data:image/png;base64,AAAA'], [ids[1]!, 'javascript:alert(1)']]))
    expect(html).toContain('<title>Proef 50% &lt;b&gt;</title>')
    expect(html).toContain('<img src="data:image/png;base64,AAAA"')
    expect(html).not.toContain('javascript:')
    expect(html).toContain('@page { size: A4; margin: 25mm; }')
    expect(html).toContain('<b>Tabel 1.</b>')
  })
})
