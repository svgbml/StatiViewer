import { AlignmentType, BorderStyle, Document, HeadingLevel, ImageRun, Packer, Paragraph, ShadingType, Table, TableCell, TableRow, TextRun, VerticalAlign, WidthType } from 'docx'
import type { Project } from '../projects'
import { type BuiltTable, type RenderOptions, STYLE_COLORS, mergeSpans } from '../tables/table'
import { type ImageSource, type Report, type ReportOptions, buildReport } from './report'

export type { ReportWords } from './report'

export interface DocxOptions extends ReportOptions {
  /** Zet een grafiek of schema om in een PNG; null als dat niet lukt. Breedte in cm. */
  image: (source: ImageSource, widthCm: number) => Promise<Uint8Array | null>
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
    const left = t.halfAt && i === t.halfAt ? grey : NONE
    const own = kind === 'body' ? t.fills?.[ri]?.[i] : null
    const fill = own ?? (style === 'practicum' && head ? STYLE_COLORS.head : style === 'practicum' && kind === 'body' && ri % 2 === 1 ? STYLE_COLORS.zebra : undefined)
    const bold = (head && style !== 'apa') || kind === 'total'
    return new TableCell({
      borders: { top, bottom, left, right },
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

function picture(png: Uint8Array | null, alt?: string) {
  if (!png) return []
  const { width, height } = pngSize(png)
  // Op de echte grootte bij 300 dpi, hoogstens de tekstbreedte (een klein schema wordt niet opgeblazen).
  const w = Math.round((Math.min(WIDTH_CM, (width / 300) * 2.54) / 2.54) * 96)
  return [new Paragraph({ children: [new ImageRun({ type: 'png', data: png, transformation: { width: w, height: Math.round((w * height) / width) }, ...(alt ? { altText: { name: alt.slice(0, 60), title: alt.slice(0, 60), description: alt } } : {}) })] })]
}

/** Het verslag als Word-document, met de afbeeldingen al als PNG (op id). */
export function reportToDocx(report: Report, images: Map<string, Uint8Array | null>) {
  const body: (Paragraph | Table)[] = []
  for (const b of report.blocks) {
    if (b.kind === 'title') body.push(new Paragraph({ heading: HeadingLevel.TITLE, text: b.text }), new Paragraph({ children: [new TextRun({ text: b.sub, italics: true, color: '6B7280' })] }))
    else if (b.kind === 'heading') body.push(new Paragraph({ heading: HeadingLevel.HEADING_1, text: b.text }))
    else if (b.kind === 'text') body.push(new Paragraph({ spacing: { before: 120 }, children: [new TextRun({ text: b.text, bold: b.bold, italics: b.italic })] }))
    // Tabeltitel boven de tabel, figuuronderschrift onder de figuur (APA).
    else if (b.kind === 'table') body.push(caption(b.prefix, b.caption), table(b.table, b.render), ...(b.table.notes ?? []).map((n) => new Paragraph({ spacing: { before: 40 }, children: [new TextRun({ text: n, size: 18 })] })))
    else body.push(...picture(images.get(b.id) ?? null, b.alt || b.caption), caption(b.prefix, b.caption))
  }
  return new Document({
    creator: 'StatiViewer',
    title: report.title,
    styles: { default: { document: { run: { font: FONT, size: 24 } } } },
    sections: [{ properties: { page: { margin: { top: 1418, bottom: 1418, left: 1418, right: 1418 } } }, children: body }],
  })
}

/** Elke afbeelding in het verslag als PNG, op id. */
export async function reportImages(report: Report, image: DocxOptions['image'], widthCm = WIDTH_CM) {
  const out = new Map<string, Uint8Array | null>()
  for (const b of report.blocks) if (b.kind === 'image') out.set(b.id, await image(b.source, widthCm))
  return out
}

/** Het hele project als Word-document: methode, per dataset de tabellen, grafieken en toetsen, de figuren en de bijlage. */
export async function projectToDocx(project: Project, o: DocxOptions) {
  const report = buildReport(project, o)
  return reportToDocx(report, await reportImages(report, o.image))
}

export async function projectToDocxBlob(project: Project, o: DocxOptions) {
  return Packer.toBlob(await projectToDocx(project, o))
}

export async function projectToDocxBytes(project: Project, o: DocxOptions) {
  return new Uint8Array(await Packer.toArrayBuffer(await projectToDocx(project, o)))
}
