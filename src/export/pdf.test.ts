import { readFileSync } from 'node:fs'
import { PDFDocument, StandardFonts } from 'pdf-lib'
import { describe, expect, it } from 'vitest'
import { newChart } from '../charts/builder'
import { newSchema, presetSteps } from '../charts/schema'
import { datasetFromRows } from '../data/dataset'
import type { Project } from '../projects'
import { DUTCH_TEST, newTest } from '../stats/testOut'
import { DUTCH, newTable } from '../tables/table'
import { PosterOverflow, reportToPdf, wrapRuns } from './pdf'
import { type ReportWords, buildReport } from './report'

const font = (name: string) => new Uint8Array(readFileSync(`${process.cwd()}/src/assets/fonts/LiberationSerif-${name}.ttf`))
const fonts = { regular: font('Regular'), bold: font('Bold'), italic: font('Italic') }
// Een PNG van 4 bij 2 pixels.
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

function project(rows = 4): Project {
  const ds = datasetFromRows('Groei', [['Licht (cm)', 'Donker (cm)'], ...Array.from({ length: rows }, (_, i) => [`${5 + (i % 3) / 10}`.replace('.', ','), `${6 + (i % 4) / 10}`.replace('.', ',')])], true)
  ds.notes = 'α = 0,05 en χ² ≤ 3 µl bij 37 °C'
  return {
    id: 'p',
    name: 'Proef',
    createdAt: 0,
    updatedAt: 0,
    datasets: [ds],
    charts: [newChart(ds, 'scatter', 'Grafiek 1')],
    tables: [{ ...newTable(ds, 'summary', 'Tabel 1'), style: 'practicum' }],
    tests: [newTest(ds, 'ttest', 'Toets 1')],
    schemas: [newSchema('Werkwijze', presetSteps('sanger', 'nl'))],
  }
}

async function text(bytes: Uint8Array) {
  const { execFileSync } = await import('node:child_process')
  const { writeFileSync, mkdtempSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const { join } = await import('node:path')
  // De tijdelijke map van het systeem, zodat de test ook op Windows draait.
  const file = join(mkdtempSync(join(tmpdir(), 'pdf-')), 'a.pdf')
  writeFileSync(file, bytes)
  return execFileSync('pdftotext', ['-layout', '-enc', 'UTF-8', file, '-']).toString('utf8')
}

describe('PDF (v0.35.0)', () => {
  it('breekt tekst af op woorden binnen de breedte', async () => {
    const doc = await PDFDocument.create()
    const f = await doc.embedFont(StandardFonts.TimesRoman)
    const lines = wrapRuns([{ text: 'een twee drie vier vijf zes', font: f }], 10, f.widthOfTextAtSize('een twee drie', 10) + 1)
    expect(lines.map((l) => l.map((r) => r.text).join(''))).toEqual(['een twee drie', 'vier vijf zes'])
    const long = wrapRuns([{ text: 'x'.repeat(50), font: f }], 10, 40)
    expect(long.length).toBeGreaterThan(3)
    expect(long.every((l) => f.widthOfTextAtSize(l[0]!.text, 10) <= 40)).toBe(true)
  })

  it('maakt een A4-verslag met tekst, tabellen, afbeeldingen en Griekse letters', async () => {
    const r = buildReport(project(), { site: 'nl', words, notes: true, data: true, methods: true, version: 'v0.35.0', date: new Date(2026, 11, 10) })
    const ids = r.blocks.flatMap((b) => (b.kind === 'image' ? [b.id] : []))
    const bytes = await reportToPdf(r, new Map(ids.map((id) => [id, PNG])), fonts)
    const doc = await PDFDocument.load(bytes)
    expect(doc.getPageCount()).toBe(1)
    expect(doc.getPage(0).getSize().width).toBeCloseTo(595.28, 1)
    expect(doc.getTitle()).toBe('Proef')
    const t = await text(bytes)
    for (const s of ['Proef', 'Methode', 'Figuur 1.', 'Werkwijze', 'Tabel 1.', 'Welch', 'Bijlage', 'Literatuur', 'α = 0,05 en χ² ≤ 3 µl bij 37 °C']) expect(t, s).toContain(s)
  })

  it('splitst een lange tabel over pagina’s en herhaalt de kop', async () => {
    const p = project(90)
    const r = buildReport({ ...p, charts: [], tests: [], tables: [], schemas: [] }, { site: 'nl', words, notes: false, data: true })
    const bytes = await reportToPdf(r, new Map(), fonts)
    const doc = await PDFDocument.load(bytes)
    expect(doc.getPageCount()).toBe(3)
    const t = await text(bytes)
    expect(t.split('Licht (cm)').length - 1).toBe(3)
  })

  it('poster op één pagina, en een melding als het niet past', async () => {
    const r = buildReport(project(), { site: 'nl', words, notes: false, data: false, methods: true, version: 'v0.35.0' })
    const ids = r.blocks.flatMap((b) => (b.kind === 'image' ? [b.id] : []))
    const bytes = await reportToPdf(r, new Map(ids.map((id) => [id, PNG])), fonts, { kind: 'poster', size: 'A1', columns: 3 })
    const doc = await PDFDocument.load(bytes)
    expect(doc.getPageCount()).toBe(1)
    expect(doc.getPage(0).getSize().width).toBeCloseTo(594 * (72 / 25.4), 0)
    const huge = buildReport(project(4000), { site: 'nl', words, notes: false, data: true })
    await expect(reportToPdf(huge, new Map(), fonts, { kind: 'poster', size: 'A2', columns: 2 })).rejects.toBeInstanceOf(PosterOverflow)
  }, 60000)
})
