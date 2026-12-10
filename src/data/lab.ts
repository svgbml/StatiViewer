import { type Column, type Dataset, newColumn, newId, parseNumber, parseTable } from './dataset'
import { escapeHtml } from '../print'

/**
 * Importeren uit het lab (v0.26.0, ADR 0018): wellsplaten uit platereaderexports en meetblokken uit
 * spectrofotometerbestanden, met de regels met apparaatinformatie eromheen.
 */

// ---- Een tekstbestand met apparaatinformatie ----

/** Leest tekst met het scheidingsteken dat over alle regels het vaakst een vaste breedte geeft. */
export function parseLabText(text: string): string[][] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim())
  const score = (sep: string) => {
    const widths = lines.map((l) => l.split(sep).length).filter((w) => w > 1)
    if (!widths.length) return 0
    const count = new Map<number, number>()
    for (const w of widths) count.set(w, (count.get(w) ?? 0) + 1)
    return Math.max(...count.values())
  }
  const seps = ['\t', ';', ',']
  const best = seps.reduce((a, b) => (score(b) > score(a) ? b : a), '\t')
  // Komma's als decimaalteken naast een komma als scheiding kunnen niet; dan wint de puntkomma of tab al.
  return parseTable(text, 'file', best)
}

/**
 * Het grootste blok rijen met minstens twee getallen per rij, met de kopregel erboven als die tekst is.
 * Alles erboven en eronder is apparaatinformatie (naam, datum, instellingen).
 */
export function findDataBlock(rows: string[][]): { rows: string[][]; skipped: string[][] } {
  const numeric = (r: string[]) => r.filter((c) => parseNumber(c) !== null).length >= 2
  const onlyNumbers = (r: string[]) => r.some((c) => parseNumber(c) !== null) && r.every((c) => !c.trim() || parseNumber(c) !== null)
  let best = { from: 0, to: -1 }
  for (let i = 0; i < rows.length; ) {
    if (!numeric(rows[i]!)) {
      i++
      continue
    }
    let j = i
    // Een blok loopt door over rijen met alleen getallen en lege cellen, ook als er maar één getal in staat:
    // twee groepen van ongelijke grootte (v0.46.0).
    while (j + 1 < rows.length && (numeric(rows[j + 1]!) || onlyNumbers(rows[j + 1]!))) j++
    if (j - i > best.to - best.from) best = { from: i, to: j }
    i = j + 1
  }
  if (best.to < best.from) return { rows, skipped: [] }
  let from = best.from
  const above = rows[from - 1]
  if (above && above.filter((c) => c.trim()).length >= 2 && above.some((c) => c.trim() && parseNumber(c) === null)) from--
  const block = rows.slice(from, best.to + 1)
  // Kolommen die in het hele blok leeg zijn weg (een export eindigt vaak op een scheidingsteken).
  const used = block[0]!.map((_, i) => block.some((r) => (r[i] ?? '').trim()))
  return {
    rows: block.map((r) => r.filter((_, i) => used[i])),
    skipped: [...rows.slice(0, from), ...rows.slice(best.to + 1)].filter((r) => r.some((c) => c.trim())),
  }
}

// ---- Wellsplaten ----

export interface Plate {
  /** Waarden per rij (A, B, ...) en kolom (1, 2, ...), als tekst. */
  values: string[][]
  /** Wat er boven de plaat stond, zoals een golflengte of de naam van de meting. */
  label: string
}

const ROW_LETTERS = 'ABCDEFGHIJKLMNOP'
export const wellName = (r: number, c: number) => `${ROW_LETTERS[r]}${c + 1}`

/** Formaten: 6, 12, 24, 48, 96 en 384 wells. */
const SIZES: [number, number][] = [[2, 3], [3, 4], [4, 6], [6, 8], [8, 12], [16, 24]]

/**
 * Platen in een export: een kopregel met 1, 2, 3, ... en daaronder rijen die met A, B, C, ... beginnen,
 * of een lijst met een kolom wells (A1, A2, ...) en een kolom waarden.
 */
export function findPlates(rows: string[][]): Plate[] {
  const plates: Plate[] = []
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i]!
    const start = r.findIndex((c, j) => c.trim() === '1' && r[j + 1]?.trim() === '2')
    if (start < 0) continue
    let cols = 0
    while (r[start + cols]?.trim() === String(cols + 1)) cols++
    const body: string[][] = []
    for (let k = 0; k < 16; k++) {
      const row = rows[i + 1 + k]
      const letter = row?.[start - 1]?.trim().toUpperCase()
      if (!row || letter !== ROW_LETTERS[k]) break
      body.push(Array.from({ length: cols }, (_, c) => (row[start + c] ?? '').trim()))
    }
    if (!SIZES.some(([h, w]) => h === body.length && w === cols)) continue
    const label = [rows[i - 1], r.slice(0, start - 1)].flatMap((x) => x ?? []).map((c) => c.trim()).filter(Boolean).join(' ')
    plates.push({ values: body, label })
    i += body.length
  }
  if (plates.length) return plates

  // Een lijst: zoek een kolom met wellnamen en de eerste getalkolom ernaast.
  const WELL = /^([A-P])0?(\d{1,2})$/i
  for (let col = 0; col < (rows[0]?.length ?? 0) + 3; col++) {
    const hits = rows.filter((r) => WELL.test((r[col] ?? '').trim()))
    if (hits.length < 6) continue
    const valueCol = [...Array(hits[0]!.length).keys()].find((j) => j !== col && hits.every((r) => parseNumber(r[j] ?? '') !== null))
    if (valueCol === undefined) continue
    const wells = hits.map((r) => {
      const m = r[col]!.trim().match(WELL)!
      return { r: ROW_LETTERS.indexOf(m[1]!.toUpperCase()), c: Number(m[2]) - 1, v: (r[valueCol] ?? '').trim() }
    })
    const h = Math.max(...wells.map((w) => w.r)) + 1
    const w = Math.max(...wells.map((x) => x.c)) + 1
    const size = SIZES.find(([a, b]) => a >= h && b >= w) ?? [h, w]
    const values = Array.from({ length: size[0] }, () => Array<string>(size[1]).fill(''))
    for (const x of wells) values[x.r]![x.c] = x.v
    return [{ values, label: '' }]
  }
  return []
}

export type WellRole = 'standard' | 'blank' | 'sample' | 'empty'
export interface Well {
  role: WellRole
  /** Concentratie van een standaard. */
  conc?: number
  /** Naam van een monster. */
  name?: string
}
export type Layout = Record<string, Well>

/** Een bewaarde indeling: naam, formaat en wat er in elke well komt (v0.41.0, ADR 0033). */
export interface PlateLayout {
  id: string
  name: string
  rows: number
  cols: number
  layout: Layout
}

/** De formaten die je kunt ontwerpen, als [rijen, kolommen]. */
export const PLATE_SIZES = SIZES

/** Een lege plaat van een formaat, om een indeling op te ontwerpen. */
export const emptyPlate = (rows: number, cols: number): Plate => ({ values: Array.from({ length: rows }, () => Array<string>(cols).fill('')), label: '' })

/**
 * Een plaat met een indeling als dataset: één rij per standaard (op concentratie), de blanco en elk
 * monster, met de wells van dezelfde rij als herhalingen. Er komt een kolom bij die de monsters
 * terugrekent met de standaardreeks (zie formula.ts).
 */
export function plateToDataset(
  plate: Plate,
  layout: Layout,
  o: { name: string; sample: string; standard: string; conc: string; unit: string; value: string; blank: string; computed: string; locale?: string },
): Dataset {
  const groups = new Map<string, { label: string; conc: number | null; values: string[] }>()
  const add = (key: string, label: string, conc: number | null, v: string) => {
    if (!groups.has(key)) groups.set(key, { label, conc, values: [] })
    if (v) groups.get(key)!.values.push(v)
  }
  const fmt = (n: number) => String(n).replace('.', o.locale === 'en' ? '.' : ',')
  // Eerst de blanco, dan de standaarden van laag naar hoog, dan de monsters in volgorde van de plaat.
  const standards: { conc: number; v: string }[] = []
  const blanks: string[] = []
  const samples: { name: string; v: string }[] = []
  plate.values.forEach((row, r) =>
    row.forEach((v, c) => {
      const w = layout[wellName(r, c)]
      if (!w || w.role === 'empty') return
      if (w.role === 'blank') blanks.push(v)
      else if (w.role === 'standard' && w.conc !== undefined) standards.push({ conc: w.conc, v })
      else if (w.role === 'sample') samples.push({ name: w.name?.trim() || wellName(r, c), v })
    }),
  )
  for (const v of blanks) add('blank', o.blank, 0, v)
  for (const s of [...standards].sort((a, b) => a.conc - b.conc)) add(`s${s.conc}`, `${o.standard} ${fmt(s.conc)}`, s.conc, s.v)
  for (const s of samples) add(`m${s.name}`, s.name, null, s.v)

  const width = Math.max(1, ...[...groups.values()].map((g) => g.values.length))
  const group = { id: newId(), name: o.value }
  const sampleCol = newColumn(o.sample, '', 'text')
  const concCol = newColumn(o.conc, o.unit, 'number')
  const reps: Column[] = Array.from({ length: width }, (_, i) => ({ ...newColumn(`${o.value} ${i + 1}`), group: group.id }))
  const calc: Column = { ...newColumn(o.computed, o.unit), formula: { op: 'backCalc', of: `g:${group.id}`, x: `c:${concCol.id}`, y: `g:${group.id}` } }
  const rows = [...groups.values()].map((g) => [g.label, g.conc === null ? '' : fmt(g.conc), ...Array.from({ length: width }, (_, i) => g.values[i] ?? ''), ''])
  const ds: Dataset = { id: newId(), name: o.name, columns: [sampleCol, concCol, ...reps, calc], groups: [group], rows }
  if (plate.label) ds.notes = plate.label
  return ds
}

/**
 * Waarden in een reeks: `0; 1; 2; 5` of `M1; M2`. Eén waarde met een nummer aan het eind telt door
 * (M1 geeft M1, M2, M3, ...); één getal blijft hetzelfde.
 */
export function seriesFor(text: string, count: number, numeric: boolean): string[] {
  const parts = text.split(/[;\n]/).map((s) => s.trim()).filter(Boolean)
  if (parts.length > 1) return Array.from({ length: count }, (_, i) => parts[i] ?? '')
  const one = parts[0] ?? ''
  const m = one.match(/^(.*?)(\d+)$/)
  if (!numeric && m) return Array.from({ length: count }, (_, i) => `${m[1]}${Number(m[2]) + i}`)
  return Array.from({ length: count }, () => one)
}

/** Kleur voor een heatmap van wit naar teal, op de plek tussen min en max. */
export function heat(v: number | null, min: number, max: number) {
  if (v === null || !(max > min)) return '#FFFFFF'
  const t = Math.min(1, Math.max(0, (v - min) / (max - min)))
  const mix = (a: number, b: number) => Math.round(a + (b - a) * t)
  return `rgb(${mix(255, 13)}, ${mix(255, 148)}, ${mix(255, 136)})`
}

// ---- Google Sheets ----

/**
 * Van een deellink van Google Sheets het adres van de CSV-export. Alleen docs.google.com; de sheet moet
 * gedeeld zijn met iedereen met de link. Geeft null bij een ander adres.
 */
export function sheetsCsvUrl(link: string): string | null {
  let url: URL
  try {
    url = new URL(link.trim())
  } catch {
    return null
  }
  if (url.protocol !== 'https:' || url.hostname !== 'docs.google.com') return null
  const m = url.pathname.match(/^\/spreadsheets\/d\/([A-Za-z0-9_-]{10,})/)
  if (!m) return null
  const gid = (url.hash.match(/gid=(\d+)/) ?? url.search.match(/gid=(\d+)/))?.[1]
  return `https://docs.google.com/spreadsheets/d/${m[1]}/gviz/tq?tqx=out:csv${gid ? `&gid=${gid}` : ''}`
}

// ---- Tekst uit een foto (OCR) ----

/**
 * Regels tekst uit herkenning als tabel: cellen gescheiden door twee of meer spaties of een tab, of
 * anders door één spatie als elke regel dan even veel cellen heeft.
 */
export function ocrToRows(text: string): string[][] {
  const lines = text.split(/\r?\n/).map((l) => l.replace(/[|]/g, ' ').trim()).filter(Boolean)
  const wide = lines.map((l) => l.split(/\t| {2,}/).map((c) => c.trim()).filter(Boolean))
  const single = lines.map((l) => l.split(/\s+/))
  const consistent = (rows: string[][]) => {
    const counts = new Map<number, number>()
    for (const r of rows) counts.set(r.length, (counts.get(r.length) ?? 0) + 1)
    return Math.max(0, ...counts.values()) / Math.max(1, rows.length)
  }
  const rows = consistent(wide) >= consistent(single) && wide.some((r) => r.length > 1) ? wide : single
  // Veelvoorkomende verwarringen in getallen: O voor 0, l en I voor 1, als de rest van de cel een getal is.
  // En andersom: een 0 vóór een letter is in een woord een O (0D600 wordt OD600).
  return rows.map((r) => r.map((c) => (/^[\d.,\-−OolI]+$/.test(c) && /\d/.test(c) ? c.replace(/[Oo]/g, '0').replace(/[lI]/g, '1') : c.replace(/^0(?=[A-Za-z]{1,3}\d*\b)/, 'O'))))
}

/**
 * Een werkblad om af te drukken vóór het experiment (v0.41.0): de plaat met wat er in elke well komt,
 * en daaronder de standaarden en monsters als lijst. Alle tekst wordt ge-escapet.
 */
export function plateWorksheetHtml(
  p: PlateLayout,
  w: { title: string; date: string; who: string; standard: string; blank: string; sample: string; empty: string; unit: string; locale?: string },
): string {
  const esc = escapeHtml
  const fmt = (n: number) => String(n).replace('.', w.locale === 'en' ? '.' : ',')
  const cell = (r: number, c: number) => {
    const x = p.layout[wellName(r, c)]
    if (!x || x.role === 'empty') return '<td class="w"></td>'
    const text = x.role === 'standard' ? fmt(x.conc ?? 0) : x.role === 'blank' ? w.blank : (x.name || wellName(r, c))
    return `<td class="w ${x.role}">${esc(text)}</td>`
  }
  const head = `<tr><th></th>${Array.from({ length: p.cols }, (_, c) => `<th>${c + 1}</th>`).join('')}</tr>`
  const body = Array.from({ length: p.rows }, (_, r) => `<tr><th>${ROW_LETTERS[r]}</th>${Array.from({ length: p.cols }, (_, c) => cell(r, c)).join('')}</tr>`).join('')
  const wells = (role: WellRole) => Object.entries(p.layout).filter(([, x]) => x.role === role)
  const byValue = new Map<string, string[]>()
  for (const [k, x] of [...wells('standard'), ...wells('blank'), ...wells('sample')]) {
    const label = x.role === 'standard' ? `${w.standard} ${fmt(x.conc ?? 0)}${w.unit ? ` ${w.unit}` : ''}` : x.role === 'blank' ? w.blank : `${w.sample}: ${x.name || k}`
    byValue.set(label, [...(byValue.get(label) ?? []), k])
  }
  const list = [...byValue].map(([label, ks]) => `<li><b>${esc(label)}</b>: ${ks.map(esc).join(', ')}</li>`).join('')
  const size = p.cols > 12 ? '7.5mm' : '14mm'
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(p.name)}</title><style>
@page { size: A4 landscape; margin: 12mm }
body { font: 10pt Arial, sans-serif; color: #000 }
h1 { font-size: 15pt; margin: 0 0 4mm }
.meta { display: flex; gap: 20mm; margin-bottom: 5mm }
.meta span { border-bottom: 1px solid #000; min-width: 55mm; display: inline-block }
table { border-collapse: separate; border-spacing: 1.2mm }
th { font-size: 8pt; color: #444 }
td.w { width: ${size}; height: ${size}; border: 0.4mm solid #999; border-radius: 50%; text-align: center; font-size: ${p.cols > 12 ? '5pt' : '7pt'}; overflow: hidden }
td.standard { border-color: #0D9488; background: #CCFBF1 }
td.blank { border-style: dashed; background: #F3F4F6 }
td.sample { border-color: #D97706; background: #FEF3C7 }
ul { columns: 2; font-size: 9pt; padding-left: 5mm; margin-top: 5mm }
</style></head><body><h1>${esc(w.title)}: ${esc(p.name)}</h1>
<div class="meta"><div>${esc(w.date)} <span></span></div><div>${esc(w.who)} <span></span></div></div>
<table>${head}${body}</table><ul>${list}</ul></body></html>`
}
