import type { Report } from './report'
import { pngSize } from './docx'

/**
 * Het verslag als PowerPoint (v0.35.0, ADR 0027): een titeldia en één dia per grafiek, figuur, schema
 * en tabel, met het nummer en bijschrift als titel. Tekst na een tabel (de zin van een toets) komt
 * onder de tabel. Lange tabellen lopen door op een volgende dia. De gegevens uit de bijlage gaan niet mee.
 */

const W = 13.333
const H = 7.5
const ROWS_PER_SLIDE = 14

function base64(bytes: Uint8Array) {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

export async function reportToPptx(report: Report, pngs: Map<string, Uint8Array | null>, words: { continued: string }) {
  const { default: PptxGenJS } = await import('pptxgenjs')
  const pptx = new PptxGenJS()
  pptx.layout = 'LAYOUT_WIDE'
  pptx.title = report.title
  pptx.company = 'StatiViewer'
  const font = 'Arial'
  const titleOpts = { x: 0.5, y: 0.3, w: W - 1, h: 0.9, fontFace: font, fontSize: 24, bold: true, color: '111827' } as const

  const title = report.blocks.find((b) => b.kind === 'title')
  if (title?.kind === 'title') {
    const s = pptx.addSlide()
    s.addText(title.text, { x: 0.8, y: 2.6, w: W - 1.6, h: 1.2, fontFace: font, fontSize: 40, bold: true, color: '111827' })
    s.addText(title.sub, { x: 0.8, y: 3.8, w: W - 1.6, h: 0.6, fontFace: font, fontSize: 16, italic: true, color: '6B7280' })
  }

  const blocks = report.blocks
  let lastHeading = ''
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i]!
    // Tekst die direct op een tabel volgt, hoort bij die tabel.
    const after: string[] = []
    if (b.kind === 'table') for (let k = i + 1; blocks[k]?.kind === 'text'; k++) after.push((blocks[k] as { text: string }).text)
    const heading = (b.kind === 'table' || b.kind === 'image') && `${b.prefix}${b.caption ? ` ${b.caption}` : ''}`
    if (b.kind === 'image') {
      const png = pngs.get(b.id)
      const s = pptx.addSlide()
      s.addText(heading as string, titleOpts)
      if (!png) continue
      const { width, height } = pngSize(png)
      const maxW = W - 1
      const maxH = H - 1.6
      let w = maxW
      let h = (height / width) * w
      if (h > maxH) (w = (w * maxH) / h), (h = maxH)
      s.addImage({ data: `data:image/png;base64,${base64(png)}`, x: (W - w) / 2, y: 1.3, w, h })
    } else if (b.kind === 'table' && !b.id.startsWith('data:')) {
      const t = b.table
      const pages = Math.max(1, Math.ceil(t.rows.length / ROWS_PER_SLIDE))
      for (let p = 0; p < pages; p++) {
        const s = pptx.addSlide()
        s.addText(p ? `${heading} (${words.continued})` : (heading as string), titleOpts)
        const rows = t.rows.slice(p * ROWS_PER_SLIDE, (p + 1) * ROWS_PER_SLIDE)
        const last = p === pages - 1
        const cell = (text: string, i: number, o: { bold?: boolean; fill?: string; italic?: boolean } = {}) => ({
          text,
          options: { align: t.align[i] === 'right' ? 'right' : 'left', bold: o.bold, italic: o.italic, fill: o.fill ? { color: o.fill } : undefined, fontFace: font, fontSize: 14, color: '111827' },
        })
        const data = [
          t.headers.map((h, i) => cell(h, i, { bold: true, fill: 'DDEBF7' })),
          ...rows.map((r, ri) => r.map((c, i) => cell(c, i, { fill: ri % 2 ? 'F2F2F2' : undefined, italic: !!t.italic?.[i] }))),
          ...(last && t.totalRow ? [t.totalRow.map((c, i) => cell(c, i, { bold: true }))] : []),
        ]
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        s.addTable(data as any, { x: 0.5, y: 1.3, w: W - 1, border: { type: 'solid', pt: 0.75, color: '808080' }, autoPage: false })
        if (last && after.length) s.addText(after.join(' '), { x: 0.5, y: H - 1.5, w: W - 1, h: 1.1, fontFace: font, fontSize: 14, color: '374151', valign: 'top' })
      }
    } else if (b.kind === 'heading') lastHeading = b.text
    else if (b.kind === 'text' && blocks[i - 1]?.kind !== 'text' && blocks[i - 1]?.kind !== 'table') {
      // Losse tekst (de methode, notities): één dia met de alinea's als opsomming, onder de laatste kop.
      const texts: string[] = []
      for (let k = i; blocks[k]?.kind === 'text'; k++) texts.push((blocks[k] as { text: string }).text)
      const s = pptx.addSlide()
      s.addText(lastHeading, titleOpts)
      s.addText(texts.map((t) => ({ text: t, options: { bullet: true, breakLine: true } })), { x: 0.6, y: 1.3, w: W - 1.2, h: H - 1.8, fontFace: font, fontSize: 16, color: '111827', valign: 'top', fit: 'shrink' })
    }
  }
  return (await pptx.write({ outputType: 'uint8array' })) as Uint8Array
}
