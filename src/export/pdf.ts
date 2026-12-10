import fontkit from '@pdf-lib/fontkit'
import { PDFDocument, type PDFFont, type PDFImage, type PDFPage, rgb } from 'pdf-lib'

import { type BuiltTable, type RenderOptions, STYLE_COLORS, mergeSpans } from '../tables/table'
import type { Block, Report } from './report'

/**
 * Het verslag als PDF (v0.35.0, ADR 0027): een A4-verslag of een poster op één pagina, met
 * Liberation Serif (gelijk aan Times New Roman, met Griekse letters voor α, χ² en η²) als ingesloten lettertype.
 * Beide gebruiken dezelfde opmaak: blokken lopen door kaders (pagina's of kolommen), tabellen
 * splitsen tussen rijen en herhalen dan de kop, een kop blijft bij wat erna komt.
 */

export interface PdfFonts {
  regular: Uint8Array
  bold: Uint8Array
  italic: Uint8Array
}

export type PdfLayout = { kind: 'a4' } | { kind: 'poster'; size: 'A0' | 'A1' | 'A2'; columns: number }

const MM = 72 / 25.4
const POSTER_MM = { A0: [841, 1189], A1: [594, 841], A2: [420, 594] } as const
const BLACK = rgb(0, 0, 0)
const GREY = rgb(0.42, 0.45, 0.5)
const hex = (h: string) => rgb(parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255)

interface Fonts {
  regular: PDFFont
  bold: PDFFont
  italic: PDFFont
}
type Run = { text: string; font: PDFFont; color?: ReturnType<typeof rgb> }
interface Sizes {
  body: number
  small: number
  table: number
  heading: number
  title: number
}

/** Tekst die het lettertype niet kan tekenen (tabs, regeleinden), wordt een spatie. */
const clean = (s: string) => s.replace(/[\t\r\n\u0000-\u001f]/g, ' ')

/** Breekt tekstdelen met verschillende lettertypen af op woorden binnen `width`. */
export function wrapRuns(runs: Run[], size: number, width: number): Run[][] {
  const lines: Run[][] = []
  let line: Run[] = []
  let used = 0
  const push = (text: string, r: Run) => {
    const last = line[line.length - 1]
    if (last && last.font === r.font && last.color === r.color) last.text += text
    else line.push({ ...r, text })
  }
  const newLine = () => {
    if (line.length) {
      const last = line[line.length - 1]!
      last.text = last.text.replace(/\s+$/, '')
      lines.push(line)
    }
    line = []
    used = 0
  }
  for (const r of runs)
    for (const token of clean(r.text).split(/(\s+)/)) {
      if (!token) continue
      const space = /^\s+$/.test(token)
      if (space) {
        if (!line.length) continue
        push(' ', r)
        used += r.font.widthOfTextAtSize(' ', size)
        continue
      }
      let word = token
      let w = r.font.widthOfTextAtSize(word, size)
      if (used + w > width && line.length) newLine()
      // Een woord dat in zijn eentje te lang is, gaat per teken verder.
      while (w > width && word.length > 1) {
        let k = word.length - 1
        while (k > 1 && r.font.widthOfTextAtSize(word.slice(0, k), size) > width) k--
        push(word.slice(0, k), r)
        newLine()
        word = word.slice(k)
        w = r.font.widthOfTextAtSize(word, size)
      }
      push(word, r)
      used += w
    }
  newLine()
  return lines
}

/** Iets om te tekenen met een vaste hoogte; `y` is de bovenkant, gemeten vanaf de bovenkant van de pagina. */
interface Item {
  height: number
  /** Ruimte erboven, die bovenaan een kader wegvalt. */
  before: number
  keepWithNext?: boolean
  /** De kop van de tabel waar deze rij bij hoort: komt opnieuw bovenaan een nieuw kader. */
  header?: Item
  draw: (page: PDFPage, x: number, y: number) => void
}

function drawRuns(page: PDFPage, line: Run[], x: number, yTop: number, size: number, align: 'left' | 'center' | 'right' = 'left', width = 0) {
  const total = line.reduce((a, r) => a + r.font.widthOfTextAtSize(r.text, size), 0)
  let cx = align === 'center' ? x + (width - total) / 2 : align === 'right' ? x + width - total : x
  const base = page.getHeight() - yTop - size * 0.85
  for (const r of line) {
    page.drawText(r.text, { x: cx, y: base, size, font: r.font, color: r.color ?? BLACK })
    cx += r.font.widthOfTextAtSize(r.text, size)
  }
}

function textItems(runs: Run[], size: number, width: number, before: number, keepWithNext = false): Item[] {
  const lh = size * 1.3
  return wrapRuns(runs, size, width).map((line, i, all) => ({
    height: lh,
    before: i === 0 ? before : 0,
    keepWithNext: keepWithNext || (i < all.length - 1 && all.length <= 3),
    draw: (page, x, y) => drawRuns(page, line, x, y, size),
  }))
}

function tableItems(t: BuiltTable, render: RenderOptions, f: Fonts, sizes: Sizes, width: number): Item[] {
  const style = render.style ?? 'apa'
  const cols = t.headers.length
  if (!cols) return []
  let size = sizes.table
  const pad = size * 0.5
  const natural = (s: number) =>
    Array.from({ length: cols }, (_, i) => {
      const cells = [t.headers[i] ?? '', ...t.rows.map((r) => r[i] ?? ''), t.totalRow?.[i] ?? '']
      return Math.max(...cells.map((c) => f.bold.widthOfTextAtSize(clean(c), s))) + pad * 2
    })
  let widths = natural(size)
  // Eerst kleiner (tot 60%), daarna de breedste kolommen laten afbreken.
  while (widths.reduce((a, b) => a + b, 0) > width && size > sizes.table * 0.6) widths = natural((size *= 0.95))
  const sum = widths.reduce((a, b) => a + b, 0)
  if (sum > width) widths = widths.map((w) => (w / sum) * width)
  const total = widths.reduce((a, b) => a + b, 0)
  const lh = size * 1.25
  const spans = render.merge ? mergeSpans(t.rows) : t.rows.map(() => 1)
  const thick = size * 0.09
  const thin = size * 0.05
  type Cell = { text: string; font: PDFFont; align: 'left' | 'right' | 'center'; x: number; w: number }
  const row = (cells: Cell[], o: { fill?: string; top?: number; bottom?: number; bold?: boolean }): Item => {
    const lines = cells.map((c) => wrapRuns([{ text: c.text, font: c.font }], size, Math.max(1, c.w - pad * 2)))
    const h = Math.max(1, ...lines.map((l) => l.length)) * lh + size * 0.35
    return {
      height: h,
      before: 0,
      draw: (page, x, y) => {
        const yb = page.getHeight() - y - h
        if (o.fill) page.drawRectangle({ x, y: yb, width: total, height: h, color: hex(o.fill) })
        cells.forEach((c, i) => lines[i]!.forEach((l, k) => drawRuns(page, l, x + c.x + pad, y + size * 0.18 + k * lh, size, c.align, c.w - pad * 2)))
        if (o.top) page.drawLine({ start: { x, y: page.getHeight() - y }, end: { x: x + total, y: page.getHeight() - y }, thickness: o.top, color: BLACK })
        if (o.bottom) page.drawLine({ start: { x, y: yb }, end: { x: x + total, y: yb }, thickness: o.bottom, color: BLACK })
        if (render.firstLine) page.drawLine({ start: { x: x + widths[0]!, y: page.getHeight() - y }, end: { x: x + widths[0]!, y: yb }, thickness: thin, color: hex(STYLE_COLORS.border) })
      },
    }
  }
  const xs = widths.map((_, i) => widths.slice(0, i).reduce((a, b) => a + b, 0))
  const align = (i: number) => (t.align[i] === 'right' ? 'right' : 'left') as Cell['align']
  const apa = style === 'apa'
  const headBold = style !== 'apa'
  const items: Item[] = []
  // Kopjes boven kolommen en de kop samen als één geheel, zodat ze bij een nieuw kader samen terugkomen.
  const headRows: Item[] = []
  if (t.spans?.length) {
    const cells: Cell[] = t.spans.map((s) => ({ text: s.label, font: headBold ? f.bold : f.regular, align: 'center' as const, x: xs[s.from]!, w: widths.slice(s.from, s.to + 1).reduce((a, b) => a + b, 0) }))
    headRows.push(row(cells, { top: apa ? thick : 0, fill: style === 'practicum' ? STYLE_COLORS.head : undefined }))
  }
  headRows.push(row(t.headers.map((h, i) => ({ text: h, font: headBold ? f.bold : f.regular, align: align(i), x: xs[i]!, w: widths[i]! })), { top: apa && !t.spans?.length ? thick : 0, bottom: apa ? thin : 0, fill: style === 'practicum' ? STYLE_COLORS.head : undefined }))
  const header: Item = { height: headRows.reduce((a, r) => a + r.height, 0), before: 0, keepWithNext: true, draw: (page, x, y) => headRows.reduce((yy, r) => (r.draw(page, x, yy), yy + r.height), y) }
  items.push(header)
  t.rows.forEach((r, ri) => {
    const last = ri === t.rows.length - 1 && !t.totalRow
    const cells = r.map((c, i) => ({ text: i === 0 && spans[ri] === 0 ? '' : c, font: t.italic?.[i] ? f.italic : f.regular, align: align(i), x: xs[i]!, w: widths[i]! }))
    items.push({ ...row(cells, { bottom: apa && last ? thick : 0, fill: style === 'practicum' && ri % 2 === 1 ? STYLE_COLORS.zebra : undefined }), header })
  })
  if (t.totalRow) items.push({ ...row(t.totalRow.map((c, i) => ({ text: c, font: f.bold, align: align(i), x: xs[i]!, w: widths[i]! })), { top: thin, bottom: apa ? thick : 0 }), header })
  if (style === 'practicum') {
    // Een grijze rand om de hele tabel: als lijnen onder de laatste rij en boven de kop.
    const last = items[items.length - 1]!
    const draw = last.draw
    last.draw = (page, x, y) => (draw(page, x, y), page.drawLine({ start: { x, y: page.getHeight() - y - last.height }, end: { x: x + total, y: page.getHeight() - y - last.height }, thickness: thin, color: hex(STYLE_COLORS.border) }))
  }
  return items
}

/** `dpi`: afbeeldingen op hun echte grootte (hoogstens de breedte van het kader); zonder: altijd de hele breedte. */
function blockItems(b: Block, f: Fonts, sizes: Sizes, width: number, frameHeight: number, images: Map<string, PDFImage>, skipTitle: boolean, dpi?: number): Item[] {
  const gap = sizes.body * 0.8
  switch (b.kind) {
    case 'title':
      return skipTitle ? [] : [...textItems([{ text: b.text, font: f.bold }], sizes.title, width, 0, true), ...textItems([{ text: b.sub, font: f.italic, color: GREY }], sizes.small, width, sizes.small * 0.3)]
    case 'heading':
      return textItems([{ text: b.text, font: f.bold }], sizes.heading, width, sizes.heading * 1.1, true)
    case 'text':
      return textItems([{ text: b.text, font: b.bold ? f.bold : b.italic ? f.italic : f.regular }], sizes.body, width, gap * 0.6)
    case 'table': {
      const caption = textItems([{ text: b.prefix, font: f.bold }, { text: b.caption ? ` ${b.caption}` : '', font: f.regular }], sizes.small, width, gap, true)
      return [...caption, ...tableItems(b.table, b.render, f, sizes, width)]
    }
    case 'image': {
      const img = images.get(b.id)
      const caption = textItems([{ text: b.prefix, font: f.bold }, { text: b.caption ? ` ${b.caption}` : '', font: f.regular }], sizes.small, width, sizes.small * 0.4)
      if (!img) return caption
      let w = dpi ? Math.min(width, (img.width / dpi) * 72) : width
      let h = (img.height / img.width) * w
      const max = frameHeight * 0.85
      if (h > max) (w = (w * max) / h), (h = max)
      return [{ height: h, before: gap, keepWithNext: true, draw: (page, x, y) => page.drawImage(img, { x, y: page.getHeight() - y - h, width: w, height: h }) }, ...caption]
    }
  }
}

class Overflow extends Error {}

/** Zet items in kaders; `next` geeft een nieuw kader of gooit Overflow. */
function flow(items: Item[], next: () => { page: PDFPage; x: number; y: number; h: number }) {
  let frame = next()
  let y = frame.y
  const bottom = () => frame.y + frame.h
  const fresh = () => y === frame.y
  for (let i = 0; i < items.length; i++) {
    const it = items[i]!
    // Een kop of onderschrift met wat erna komt bij elkaar houden (hoogstens een paar items).
    let need = it.before + it.height
    for (let k = i; items[k]?.keepWithNext && k < i + 6 && items[k + 1]; k++) need += items[k + 1]!.before + items[k + 1]!.height
    const space = fresh() ? 0 : it.before
    if (y + space + need > bottom() && !fresh()) {
      frame = next()
      y = frame.y
      if (it.header && it.header !== it) (it.header.draw(frame.page, frame.x, y), (y += it.header.height))
    } else y += space
    it.draw(frame.page, frame.x, y)
    y += it.height
  }
}

async function setup(fontsBytes: PdfFonts, report: Report, pngs: Map<string, Uint8Array | null>) {
  const pdf = await PDFDocument.create()
  pdf.registerFontkit(fontkit)
  pdf.setTitle(report.title)
  pdf.setCreator('StatiViewer')
  pdf.setLanguage(report.lang === 'en' ? 'en' : 'nl')
  const f: Fonts = {
    regular: await pdf.embedFont(fontsBytes.regular, { subset: true }),
    bold: await pdf.embedFont(fontsBytes.bold, { subset: true }),
    italic: await pdf.embedFont(fontsBytes.italic, { subset: true }),
  }
  const images = new Map<string, PDFImage>()
  for (const [id, png] of pngs) if (png) images.set(id, await pdf.embedPng(png))
  return { pdf, f, images }
}

export async function reportToPdf(report: Report, pngs: Map<string, Uint8Array | null>, fonts: PdfFonts, layout: PdfLayout = { kind: 'a4' }): Promise<Uint8Array> {
  if (layout.kind === 'a4') {
    const { pdf, f, images } = await setup(fonts, report, pngs)
    const [W, H] = [210 * MM, 297 * MM]
    const m = 25 * MM
    const sizes: Sizes = { body: 11, small: 10, table: 9.5, heading: 14, title: 20 }
    const items = report.blocks.flatMap((b) => blockItems(b, f, sizes, W - 2 * m, H - 2 * m, images, false, 300))
    flow(items, () => ({ page: pdf.addPage([W, H]), x: m, y: m, h: H - 2 * m }))
    const pages = pdf.getPages()
    pages.forEach((p, i) => {
      const s = `${i + 1}`
      p.drawText(s, { x: (W - f.regular.widthOfTextAtSize(s, 9)) / 2, y: m / 2, size: 9, font: f.regular, color: GREY })
    })
    return pdf.save()
  }
  // Poster: alles op één pagina in kolommen, zo groot als past (van groot naar klein proberen).
  const [wmm, hmm] = POSTER_MM[layout.size]
  const [W, H] = [wmm * MM, hmm * MM]
  const m = W * 0.035
  const gutter = W * 0.025
  const cols = Math.max(1, layout.columns)
  const colW = (W - 2 * m - (cols - 1) * gutter) / cols
  for (let scale = 1.8; scale >= 0.35; scale *= 0.9) {
    const { pdf, f, images } = await setup(fonts, report, pngs)
    const page = pdf.addPage([W, H])
    const k = (colW / (160 * MM)) * 1.35 * scale
    const sizes: Sizes = { body: 11 * k, small: 10 * k, table: 9.5 * k, heading: 15 * k, title: 20 * k }
    // Titelbalk over de hele breedte.
    const title = report.blocks.find((b) => b.kind === 'title')
    let top = m
    if (title?.kind === 'title') {
      const titleSize = (W / 595) * 22
      const items = [...textItems([{ text: title.text, font: f.bold }], titleSize, W - 2 * m, 0), ...textItems([{ text: title.sub, font: f.italic, color: GREY }], titleSize * 0.35, W - 2 * m, titleSize * 0.2)]
      for (const it of items) (top += it.before), it.draw(page, m, top), (top += it.height)
      top += titleSize * 0.4
      page.drawLine({ start: { x: m, y: H - top }, end: { x: W - m, y: H - top }, thickness: titleSize * 0.05, color: hex('0F766E') })
      top += titleSize * 0.6
    }
    const frameH = H - top - m
    const items = report.blocks.flatMap((b) => blockItems(b, f, sizes, colW, frameH, images, true))
    let col = 0
    try {
      flow(items, () => {
        if (col >= cols) throw new Overflow()
        return { page, x: m + col++ * (colW + gutter), y: top, h: frameH }
      })
      return pdf.save()
    } catch (e) {
      if (!(e instanceof Overflow)) throw e
    }
  }
  throw new Overflow('poster')
}

export { Overflow as PosterOverflow }
