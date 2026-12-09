import { AlignmentType, BorderStyle, Document, HeadingLevel, ImageRun, Packer, Paragraph, Table, TableCell, TableRow, TextRun, WidthType } from 'docx'
import type { TopLevelSpec } from 'vega-lite'

import { type BuildOptions, buildSpec, normalizeChart } from '../charts/builder'
import { buildFigureSpec, figurePanels } from '../charts/figure'
import { cellText } from '../data/dataset'
import { type Lang } from '../i18n'
import { outputLocales } from '../output'
import type { Project } from '../projects'
import { type TestWords, runTest } from '../stats/testOut'
import { type BuiltTable, type Words, buildTable } from '../tables/table'

/** Woorden in één uitvoertaal. */
export interface ReportWords {
  table: Words
  test: TestWords
  chart: BuildOptions['words']
  /** "Tabel {n}." en "Figuur {n}." */
  tablePrefix: (n: number) => string
  figurePrefix: (n: number) => string
  results: string
  notes: string
  data: string
  made: (date: string) => string
}

export interface ReportOptions {
  /** Taal van de site; een uitvoer zonder eigen taal volgt die. */
  site: string
  words: (lang: Lang) => ReportWords
  notes: boolean
  /** Ook de ingevoerde gegevens als tabel. */
  data: boolean
  /** Zet een grafiek om in een PNG; null als dat niet lukt. Breedte in cm. */
  image: (spec: TopLevelSpec, locale: string, widthCm: number) => Promise<Uint8Array | null>
  date?: Date
}

const FONT = 'Times New Roman'
const WIDTH_CM = 15
const LINE = { style: BorderStyle.SINGLE, size: 8, color: '000000' }
const THICK = { style: BorderStyle.SINGLE, size: 12, color: '000000' }
const NONE = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }

/** Breedte en hoogte uit de IHDR van een PNG. */
export function pngSize(png: Uint8Array) {
  const v = new DataView(png.buffer, png.byteOffset)
  return { width: v.getUint32(16), height: v.getUint32(20) }
}

function caption(prefix: string, text: string) {
  return new Paragraph({ spacing: { before: 160, after: 80 }, children: [new TextRun({ text: prefix, bold: true }), ...(text ? [new TextRun({ text: ` ${text}` })] : [])] })
}

/** Een tabel zoals in een verslag: lijn boven, onder de kop en onder (APA). */
function table(t: BuiltTable) {
  const align = (i: number) => (t.align[i] === 'right' ? AlignmentType.RIGHT : AlignmentType.LEFT)
  const row = (cells: string[], top: boolean, head: boolean, last: boolean) =>
    new TableRow({
      tableHeader: head,
      children: cells.map(
        (c, i) =>
          new TableCell({
            borders: { top: top ? THICK : NONE, bottom: head ? LINE : last ? THICK : NONE, left: NONE, right: NONE },
            margins: { left: 100, right: 100, top: 30, bottom: 30 },
            children: [new Paragraph({ alignment: align(i), children: [new TextRun(c)] })],
          }),
      ),
    })
  return new Table({
    width: { size: 0, type: WidthType.AUTO },
    borders: { top: NONE, bottom: NONE, left: NONE, right: NONE, insideHorizontal: NONE, insideVertical: NONE },
    rows: [row(t.headers, true, true, false), ...t.rows.map((r, i) => row(r, false, false, i === t.rows.length - 1))],
  })
}

async function picture(png: Uint8Array | null) {
  if (!png) return []
  const { width, height } = pngSize(png)
  const w = Math.round((WIDTH_CM / 2.54) * 96)
  return [new Paragraph({ children: [new ImageRun({ type: 'png', data: png, transformation: { width: w, height: Math.round((w * height) / width) } })] })]
}

/** Het hele project als Word-document: per dataset de tabellen, grafieken en toetsen, daarna de figuren. */
export async function projectToDocx(project: Project, o: ReportOptions) {
  const site = o.site
  const siteWords = o.words(site === 'en' ? 'en' : 'nl')
  const date = (o.date ?? new Date()).toLocaleDateString(site, { day: 'numeric', month: 'long', year: 'numeric' })
  const body: (Paragraph | Table)[] = [new Paragraph({ heading: HeadingLevel.TITLE, text: project.name }), new Paragraph({ children: [new TextRun({ text: siteWords.made(date), italics: true, color: '6B7280' })] })]
  let tableNo = 0
  let figureNo = 0

  for (const ds of project.datasets) {
    body.push(new Paragraph({ heading: HeadingLevel.HEADING_1, text: `${siteWords.results}: ${ds.name}` }))
    if (o.notes && ds.notes?.trim()) {
      body.push(new Paragraph({ children: [new TextRun({ text: siteWords.notes, bold: true })] }))
      for (const line of ds.notes.trim().split(/\r?\n/)) body.push(new Paragraph({ text: line }))
    }
    if (o.data && ds.rows.length) {
      const t: BuiltTable = {
        keys: ds.columns.map((c) => c.id),
        headers: ds.columns.map((c) => (c.unit ? `${c.name} (${c.unit})` : c.name)),
        rows: ds.rows.filter((r) => r.some((c) => c.trim())).map((r) => r.map(cellText)),
        values: [],
        align: ds.columns.map((c) => (c.kind === 'number' ? 'right' : 'left')),
        decimals: [],
      }
      body.push(caption(siteWords.tablePrefix(++tableNo), `${siteWords.data}: ${ds.name}`), table(t))
    }
    for (const tab of (project.tables ?? []).filter((x) => x.datasetId === ds.id)) {
      const loc = outputLocales(site, tab)
      const w = o.words(loc.words)
      body.push(caption(w.tablePrefix(++tableNo), tab.caption || tab.name), table(buildTable(ds, tab, loc.numbers, w.table)))
    }
    for (const chart of (project.charts ?? []).filter((x) => x.datasetId === ds.id)) {
      const c = normalizeChart({ ...chart })
      const loc = outputLocales(site, c)
      const w = o.words(loc.words)
      const spec = buildSpec(ds, c, { locale: loc.numbers, words: w.chart, datasets: project.datasets })
      body.push(...(await picture(await o.image(spec, loc.numbers, WIDTH_CM))), caption(w.figurePrefix(++figureNo), c.caption || c.name))
    }
    for (const test of (project.tests ?? []).filter((x) => x.datasetId === ds.id)) {
      const loc = outputLocales(site, test)
      const w = o.words(loc.words)
      const r = runTest(ds, test, loc.numbers, w.test)
      if (!r) continue
      body.push(caption(w.tablePrefix(++tableNo), test.caption || test.name), table(r.table), new Paragraph({ spacing: { before: 120 }, text: r.sentence }))
      if (r.warning) body.push(new Paragraph({ children: [new TextRun({ text: r.warning, italics: true })] }))
      if (r.posthoc) body.push(caption(w.tablePrefix(++tableNo), w.test.tukey), table(r.posthoc.table), new Paragraph({ spacing: { before: 120 }, text: r.posthoc.sentence }))
    }
  }

  for (const fig of project.figures ?? []) {
    if (!figurePanels(fig, project.charts ?? [], project.datasets).length) continue
    const loc = outputLocales(site, fig)
    const w = o.words(loc.words)
    const spec = buildFigureSpec(fig, project.charts ?? [], project.datasets, { locale: loc.numbers, words: w.chart, datasets: project.datasets })
    if (!spec) continue
    body.push(...(await picture(await o.image(spec, loc.numbers, WIDTH_CM))), caption(w.figurePrefix(++figureNo), fig.caption || fig.name))
  }

  const doc = new Document({
    creator: 'StatiViewer',
    title: project.name,
    styles: { default: { document: { run: { font: FONT, size: 24 } } } },
    sections: [{ properties: { page: { margin: { top: 1418, bottom: 1418, left: 1418, right: 1418 } } }, children: body }],
  })
  return doc
}

export async function projectToDocxBlob(project: Project, o: ReportOptions) {
  return Packer.toBlob(await projectToDocx(project, o))
}

export async function projectToDocxBytes(project: Project, o: ReportOptions) {
  return new Uint8Array(await Packer.toArrayBuffer(await projectToDocx(project, o)))
}
