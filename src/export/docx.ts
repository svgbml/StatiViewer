import { AlignmentType, BorderStyle, Document, HeadingLevel, ImageRun, Packer, Paragraph, ShadingType, Table, TableCell, TableRow, TextRun, VerticalAlign, WidthType } from 'docx'
import type { TopLevelSpec } from 'vega-lite'

import { type BuildOptions, buildSpec, normalizeChart } from '../charts/builder'
import { buildFigureSpec, figurePanels } from '../charts/figure'
import { cellText } from '../data/dataset'
import { type Lang } from '../i18n'
import { outputLocales } from '../output'
import type { Project } from '../projects'
import { type TestWords, runTest, testRows } from '../stats/testOut'
import { type BuiltTable, type RenderOptions, type Words, STYLE_COLORS, buildTable, mergeSpans } from '../tables/table'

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

/** Een tabel in de gekozen stijl, net als de HTML van toHtml (ADR 0015). Zonder stijl: APA, drie lijnen. */
function table(t: BuiltTable, o: RenderOptions = {}) {
  const style = o.style ?? 'apa'
  const grey = { style: BorderStyle.SINGLE, size: 6, color: STYLE_COLORS.border }
  const align = (i: number) => (t.align[i] === 'right' ? AlignmentType.RIGHT : AlignmentType.LEFT)
  const spans = o.merge ? mergeSpans(t.rows) : t.rows.map(() => 1)
  const lastBody = t.rows.length - 1
  type Kind = 'span' | 'head' | 'body' | 'total'
  const cell = (text: string, i: number, kind: Kind, ri: number, extra: { columnSpan?: number; rowSpan?: number; center?: boolean } = {}) => {
    const head = kind === 'span' || kind === 'head'
    const apa = style === 'apa'
    const top = apa && (kind === 'span' || (kind === 'head' && !t.spans?.length)) ? THICK : kind === 'total' ? LINE : NONE
    const bottom = apa ? (kind === 'head' || (kind === 'span' && extra.columnSpan) ? LINE : (kind === 'body' && ri === lastBody && !t.totalRow) || kind === 'total' ? THICK : NONE) : NONE
    const right = o.firstLine && i === 0 ? grey : NONE
    const fill = style === 'practicum' && head ? STYLE_COLORS.head : style === 'practicum' && kind === 'body' && ri % 2 === 1 ? STYLE_COLORS.zebra : undefined
    const bold = (head && style !== 'apa') || kind === 'total'
    return new TableCell({
      borders: { top, bottom, left: NONE, right },
      ...(fill ? { shading: { type: ShadingType.CLEAR, color: 'auto', fill } } : {}),
      ...(extra.columnSpan ? { columnSpan: extra.columnSpan } : {}),
      ...(extra.rowSpan ? { rowSpan: extra.rowSpan, verticalAlign: VerticalAlign.CENTER } : {}),
      margins: { left: 100, right: 100, top: 30, bottom: 30 },
      children: [new Paragraph({ alignment: extra.center ? AlignmentType.CENTER : align(i), children: [new TextRun({ text, bold, italics: kind === 'body' && !!t.italic?.[i] })] })],
    })
  }
  const rows: TableRow[] = []
  if (t.spans?.length) {
    const cells: TableCell[] = []
    for (let i = 0; i < t.headers.length; ) {
      const s = t.spans.find((x) => x.from === i)
      if (s) {
        cells.push(cell(s.label, i, 'span', -1, { columnSpan: s.to - s.from + 1, center: true }))
        i = s.to + 1
      } else cells.push(cell('', i++, 'span', -1))
    }
    rows.push(new TableRow({ tableHeader: true, children: cells }))
  }
  rows.push(new TableRow({ tableHeader: true, children: t.headers.map((h, i) => cell(h, i, 'head', -1)) }))
  t.rows.forEach((r, ri) => {
    const cells = r.flatMap((c, i) => (i === 0 && spans[ri] === 0 ? [] : [cell(c, i, 'body', ri, i === 0 && spans[ri]! > 1 ? { rowSpan: spans[ri] } : {})]))
    rows.push(new TableRow({ children: cells }))
  })
  if (t.totalRow) rows.push(new TableRow({ children: t.totalRow.map((c, i) => cell(c, i, 'total', -1)) }))
  const outer = style === 'practicum' ? grey : NONE
  return new Table({
    width: { size: 0, type: WidthType.AUTO },
    borders: { top: outer, bottom: outer, left: outer, right: outer, insideHorizontal: NONE, insideVertical: NONE },
    rows,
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
      const tests = tab.kind === 'tests' ? testRows(ds, (project.tests ?? []).filter((x) => x.datasetId === ds.id), loc.numbers, w.test, tab.correction) : []
      const built = buildTable(ds, tab, loc.numbers, w.table, tests)
      body.push(caption(w.tablePrefix(++tableNo), tab.caption || tab.name), table(built, { style: tab.style ?? 'apa', merge: !!tab.merge, firstLine: !!tab.firstLine }))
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
      body.push(caption(w.tablePrefix(++tableNo), test.caption || test.name), table(r.table, { style: 'practicum' }), new Paragraph({ spacing: { before: 120 }, text: [r.sentence, r.effectSentence].filter(Boolean).join(' ') }))
      if (r.warning) body.push(new Paragraph({ children: [new TextRun({ text: r.warning, italics: true })] }))
      if (r.posthoc) body.push(caption(w.tablePrefix(++tableNo), w.test.tukey), table(r.posthoc.table, { style: 'practicum' }), new Paragraph({ spacing: { before: 120 }, text: r.posthoc.sentence }))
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
