import { newId } from '../data/dataset'

/**
 * Een getekend schema: stappen als blokken met pijlen ertussen, bijvoorbeeld een werkwijze
 * (PCR, gel, clean-up, Sanger). Het schema is een rechte rij stappen; bij meer stappen dan
 * er op een rij passen, loopt de volgende rij terug (slang), zodat elke pijl kort blijft. Zie ADR 0026.
 */

export type StepShape = 'box' | 'round' | 'diamond'
export const STEP_SHAPES: StepShape[] = ['box', 'round', 'diamond']
/** Lichte vulkleuren, die ook in zwart-wit leesbaar blijven (de tekst is altijd zwart). */
export const STEP_FILLS = ['#FFFFFF', '#E0F2F1', '#E3F2FD', '#FFF8E1', '#FCE4EC', '#F3E5F5', '#EEEEEE'] as const

export interface SchemaStep {
  id: string
  label: string
  /** Kleinere tekst onder de naam, zoals een temperatuur of tijd. */
  note: string
  shape: StepShape
  fill: string
  /** Tekst bij de pijl naar de volgende stap. */
  arrow: string
}

export interface Schema {
  id: string
  name: string
  steps: SchemaStep[]
  /** Aantal stappen per rij; 1 is één kolom onder elkaar. */
  perRow: number
  caption: string
  fontSize: number
}

export function newStep(label = '', note = '', arrow = ''): SchemaStep {
  return { id: newId(), label, note, shape: 'box', fill: STEP_FILLS[0], arrow }
}

export function newSchema(name: string, steps: SchemaStep[] = []): Schema {
  return { id: newId(), name, steps, perRow: 4, caption: '', fontSize: 13 }
}

type Preset = { label: string; note: string; arrow?: string; shape?: StepShape }[]
/** Voorbeelden om mee te beginnen. De teksten zijn algemeen; pas ze aan naar je eigen handleiding. */
export const SCHEMA_PRESETS: Record<string, { nl: Preset; en: Preset }> = {
  sanger: {
    nl: [
      { label: 'DNA-isolatie', note: 'uit het monster', shape: 'round' },
      { label: 'PCR', note: 'vermenigvuldigen van het doelfragment' },
      { label: 'Agarosegel', note: 'controle op lengte van het product' },
      { label: 'Clean-up', note: 'primers en dNTP’s verwijderen' },
      { label: 'Sanger-sequencing', note: 'basevolgorde bepalen' },
      { label: 'Analyse', note: 'vergelijken met een referentie', shape: 'round' },
    ],
    en: [
      { label: 'DNA isolation', note: 'from the sample', shape: 'round' },
      { label: 'PCR', note: 'amplify the target fragment' },
      { label: 'Agarose gel', note: 'check the product length' },
      { label: 'Clean-up', note: 'remove primers and dNTPs' },
      { label: 'Sanger sequencing', note: 'determine the base sequence' },
      { label: 'Analysis', note: 'compare with a reference', shape: 'round' },
    ],
  },
  growth: {
    nl: [
      { label: 'Voorkweek', note: 'een nacht groeien', shape: 'round' },
      { label: 'Verdunnen', note: 'tot een lage begin-OD' },
      { label: 'Incuberen', note: 'met schudden', arrow: 'elk uur' },
      { label: 'OD meten', note: 'bij 600 nm' },
      { label: 'Groeicurve', note: 'groeisnelheid en verdubbelingstijd', shape: 'round' },
    ],
    en: [
      { label: 'Overnight culture', note: 'grow for one night', shape: 'round' },
      { label: 'Dilute', note: 'to a low starting OD' },
      { label: 'Incubate', note: 'with shaking', arrow: 'every hour' },
      { label: 'Measure OD', note: 'at 600 nm' },
      { label: 'Growth curve', note: 'growth rate and doubling time', shape: 'round' },
    ],
  },
  elisa: {
    nl: [
      { label: 'Coaten', note: 'antigeen of antilichaam op de plaat', shape: 'round' },
      { label: 'Blokkeren', note: 'vrije plekken afdekken' },
      { label: 'Monster', note: 'en standaardreeks', arrow: 'wassen' },
      { label: 'Detectie-antilichaam', note: 'met enzym', arrow: 'wassen' },
      { label: 'Substraat', note: 'kleurreactie, dan stoppen' },
      { label: 'Absorbantie meten', note: 'en ijklijn maken', shape: 'round' },
    ],
    en: [
      { label: 'Coat', note: 'antigen or antibody on the plate', shape: 'round' },
      { label: 'Block', note: 'cover free binding sites' },
      { label: 'Sample', note: 'and standard series', arrow: 'wash' },
      { label: 'Detection antibody', note: 'enzyme-linked', arrow: 'wash' },
      { label: 'Substrate', note: 'colour reaction, then stop' },
      { label: 'Measure absorbance', note: 'and fit a standard curve', shape: 'round' },
    ],
  },
}

export function presetSteps(name: string, lang: 'nl' | 'en'): SchemaStep[] {
  const preset = SCHEMA_PRESETS[name]?.[lang] ?? []
  return preset.map((p) => ({ ...newStep(p.label, p.note, p.arrow ?? ''), shape: p.shape ?? 'box' }))
}

const escapeXml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]!)

/** Breekt tekst op woorden zodat een regel ongeveer binnen `max` tekens blijft; lange woorden worden gesplitst. */
export function wrap(text: string, max: number): string[] {
  const lines: string[] = []
  for (const para of text.split('\n')) {
    let line = ''
    for (let word of para.split(/\s+/).filter(Boolean)) {
      while (word.length > max) {
        if (line) lines.push(line), (line = '')
        lines.push(word.slice(0, max - 1) + '-')
        word = word.slice(max - 1)
      }
      if (!line) line = word
      else if (line.length + 1 + word.length <= max) line += ' ' + word
      else lines.push(line), (line = word)
    }
    if (line) lines.push(line)
  }
  return lines
}

export interface SchemaLayout {
  width: number
  height: number
  boxes: { step: SchemaStep; x: number; y: number; w: number; h: number; label: string[]; note: string[] }[]
  arrows: { x1: number; y1: number; x2: number; y2: number; label: string[]; vertical: boolean }[]
}

/** Plaatst de blokken: per rij `perRow` stappen, de even rijen van links naar rechts, de oneven terug. */
export function layoutSchema(schema: Schema): SchemaLayout {
  const fs = schema.fontSize
  const small = Math.round(fs * 0.85)
  const perRow = Math.max(1, Math.min(schema.perRow, schema.steps.length || 1))
  const w = Math.round(fs * 11.5)
  // Gemiddelde breedte van een letter in Arial is ongeveer 0,55 keer de grootte.
  const maxLabel = Math.max(4, Math.floor((w - fs * 1.6) / (fs * 0.56)))
  const maxNote = Math.max(4, Math.floor((w - fs * 1.6) / (small * 0.52)))
  const texts = schema.steps.map((s) => ({ label: wrap(s.label, s.shape === 'diamond' ? Math.ceil(maxLabel * 0.6) : maxLabel), note: wrap(s.note, s.shape === 'diamond' ? Math.ceil(maxNote * 0.6) : maxNote) }))
  const lineH = fs * 1.25
  const smallH = small * 1.25
  const textH = (t: { label: string[]; note: string[] }) => t.label.length * lineH + (t.note.length ? fs * 0.3 + t.note.length * smallH : 0)
  // Alle blokken even hoog, zodat de rijen recht blijven; een ruit heeft meer ruimte nodig.
  const h = Math.round(Math.max(fs * 3.6, ...texts.map((t, i) => textH(t) * (schema.steps[i]!.shape === 'diamond' ? 1.7 : 1) + fs * 1.6)))
  const arrowLabels = schema.steps.map((s) => wrap(s.arrow, 12))
  const gapX = Math.round(fs * (arrowLabels.some((a) => a.length) && perRow > 1 ? 6 : 3.6))
  const gapY = Math.round(fs * (arrowLabels.some((a) => a.length) ? 4 : 3))
  const pad = Math.round(fs)
  const rows = Math.ceil(schema.steps.length / perRow)
  const boxes = schema.steps.map((step, i) => {
    const row = Math.floor(i / perRow)
    const col0 = i % perRow
    const col = row % 2 === 0 ? col0 : perRow - 1 - col0
    return { step, x: pad + col * (w + gapX), y: pad + row * (h + gapY), w, h, ...texts[i]! }
  })
  const arrows = boxes.slice(0, -1).map((a, i) => {
    const b = boxes[i + 1]!
    const label = arrowLabels[i]!
    if (a.y === b.y) {
      const right = b.x > a.x
      return { x1: right ? a.x + a.w : a.x, y1: a.y + h / 2, x2: right ? b.x : b.x + b.w, y2: b.y + h / 2, label, vertical: false }
    }
    return { x1: a.x + w / 2, y1: a.y + h, x2: b.x + w / 2, y2: b.y, label, vertical: true }
  })
  const width = pad * 2 + perRow * w + (perRow - 1) * gapX
  const height = pad * 2 + rows * h + (rows - 1) * gapY
  return { width: Math.max(width, pad * 2 + w), height: Math.max(height, pad * 2), boxes, arrows }
}

/** Het schema als losse SVG. Alle tekst wordt ge-escaped, dus een stap kan geen opmaak of script bevatten. */
export function schemaSvg(schema: Schema): string {
  const L = layoutSchema(schema)
  const fs = schema.fontSize
  const small = Math.round(fs * 0.85)
  const font = 'Arial, Helvetica, sans-serif'
  const fill = (f: string) => (STEP_FILLS as readonly string[]).includes(f) ? f : '#FFFFFF'
  const out: string[] = []
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${L.width}" height="${L.height}" viewBox="0 0 ${L.width} ${L.height}" font-family="${font}">`)
  out.push(`<defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="${fs * 0.6}" markerHeight="${fs * 0.6}" markerUnits="userSpaceOnUse" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#111827"/></marker></defs>`)
  out.push(`<rect width="${L.width}" height="${L.height}" fill="#FFFFFF"/>`)
  for (const a of L.arrows) {
    out.push(`<line x1="${a.x1}" y1="${a.y1}" x2="${a.x2}" y2="${a.y2}" stroke="#111827" stroke-width="1.5" marker-end="url(#arrow)"/>`)
    if (!a.label.length) continue
    const lh = small * 1.2
    if (a.vertical) {
      const y0 = (a.y1 + a.y2) / 2 - ((a.label.length - 1) * lh) / 2 + small * 0.35
      a.label.forEach((t, i) => out.push(`<text x="${a.x1 + fs * 0.6}" y="${y0 + i * lh}" font-size="${small}" fill="#374151">${escapeXml(t)}</text>`))
    } else {
      const x = (a.x1 + a.x2) / 2
      const y0 = a.y1 - fs * 0.5 - (a.label.length - 1) * lh
      a.label.forEach((t, i) => out.push(`<text x="${x}" y="${y0 + i * lh}" font-size="${small}" fill="#374151" text-anchor="middle">${escapeXml(t)}</text>`))
    }
  }
  for (const b of L.boxes) {
    const f = fill(b.step.fill)
    const common = `fill="${f}" stroke="#111827" stroke-width="1.5"`
    if (b.step.shape === 'diamond') out.push(`<polygon points="${b.x + b.w / 2},${b.y} ${b.x + b.w},${b.y + b.h / 2} ${b.x + b.w / 2},${b.y + b.h} ${b.x},${b.y + b.h / 2}" ${common}/>`)
    else out.push(`<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="${b.step.shape === 'round' ? b.h / 2 : 4}" ${common}/>`)
    const lineH = fs * 1.25
    const smallH = small * 1.25
    const total = b.label.length * lineH + (b.note.length ? fs * 0.3 + b.note.length * smallH : 0)
    let y = b.y + (b.h - total) / 2 + fs * 0.95
    const cx = b.x + b.w / 2
    for (const t of b.label) out.push(`<text x="${cx}" y="${y}" font-size="${fs}" font-weight="700" fill="#111827" text-anchor="middle">${escapeXml(t)}</text>`), (y += lineH)
    if (b.note.length) y += fs * 0.3 - (lineH - smallH)
    for (const t of b.note) out.push(`<text x="${cx}" y="${y}" font-size="${small}" fill="#374151" text-anchor="middle">${escapeXml(t)}</text>`), (y += smallH)
  }
  out.push('</svg>')
  return out.join('')
}

/** Een SVG als PNG, `scale` keer zo groot. Alleen in de browser. */
export async function svgToPng(svg: string, scale: number): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(img.naturalWidth * scale)
    canvas.height = Math.round(img.naturalHeight * scale)
    const ctx = canvas.getContext('2d')!
    ctx.scale(scale, scale)
    ctx.drawImage(img, 0, 0)
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG'))), 'image/png'))
  } finally {
    URL.revokeObjectURL(url)
  }
}
