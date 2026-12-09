import { type Dataset, EXCLUDED, cellText, isExcluded, parseNumber } from './dataset'

/**
 * Werken in de tabel zoals in Excel (v0.24.0): een reeks doortrekken, zoeken en vervangen, kolommen
 * verplaatsen, rijen verbergen, en opmerkingen en kleuren per cel. Zie ADR 0016.
 */

/** Kleuren om een cel te markeren; de namen zijn ook de CSS-klassen. */
export const CELL_COLORS = ['yellow', 'green', 'red', 'blue'] as const
export type CellColor = (typeof CELL_COLORS)[number]

export interface CellMeta {
  note?: string
  color?: CellColor
}

/** Sleutel van een cel: rij-index en kolom-id, zodat een kolom verplaatsen niets verschuift. */
export const cellKey = (row: number, columnId: string) => `${row}:${columnId}`

export function cellMeta(ds: Dataset, row: number, columnId: string): CellMeta | undefined {
  return ds.cells?.[cellKey(row, columnId)]
}

export function setCellMeta(ds: Dataset, row: number, columnId: string, meta: CellMeta) {
  const key = cellKey(row, columnId)
  const next: CellMeta = {}
  if (meta.note?.trim()) next.note = meta.note.trim()
  if (meta.color && CELL_COLORS.includes(meta.color)) next.color = meta.color
  const cells = { ...(ds.cells ?? {}) }
  if (next.note || next.color) cells[key] = next
  else delete cells[key]
  ds.cells = cells
}

/**
 * Past opmerkingen, kleuren en verborgen rijen aan na het verschuiven van rijen. `map` geeft de nieuwe
 * index van een oude rij, of null als die rij weg is.
 */
export function remapRows(ds: Dataset, map: (old: number) => number | null) {
  if (ds.cells) {
    const cells: Record<string, CellMeta> = {}
    for (const [key, meta] of Object.entries(ds.cells)) {
      const i = key.indexOf(':')
      const to = map(Number(key.slice(0, i)))
      if (to !== null) cells[`${to}${key.slice(i)}`] = meta
    }
    ds.cells = cells
  }
  if (ds.hiddenRows) ds.hiddenRows = ds.hiddenRows.map(map).filter((r): r is number => r !== null).sort((a, b) => a - b)
}

/** Rijen verwijderen; opmerkingen en verborgen rijen schuiven mee. */
export function removeRows(ds: Dataset, rows: number[]) {
  const gone = new Set(rows)
  const keep = ds.rows.map((_, i) => i).filter((i) => !gone.has(i))
  const index = new Map(keep.map((old, i) => [old, i]))
  ds.rows = keep.map((i) => ds.rows[i]!)
  remapRows(ds, (old) => index.get(old) ?? null)
}

/** Een lege rij invoegen op `at`. */
export function insertRow(ds: Dataset, at: number) {
  ds.rows.splice(at, 0, Array<string>(ds.columns.length).fill(''))
  remapRows(ds, (old) => (old >= at ? old + 1 : old))
}

/** Een kolom verplaatsen van `from` naar `to` (index na het weghalen). */
export function moveColumn(ds: Dataset, from: number, to: number) {
  if (from === to || from < 0 || to < 0 || from >= ds.columns.length || to >= ds.columns.length) return
  const [col] = ds.columns.splice(from, 1)
  ds.columns.splice(to, 0, col!)
  for (const r of ds.rows) {
    const [cell] = r.splice(from, 1)
    r.splice(to, 0, cell ?? '')
  }
}

export function setRowsHidden(ds: Dataset, rows: number[], hidden: boolean) {
  const set = new Set(ds.hiddenRows ?? [])
  for (const r of rows) {
    if (hidden) set.add(r)
    else set.delete(r)
  }
  ds.hiddenRows = [...set].sort((a, b) => a - b)
  if (!ds.hiddenRows.length) delete ds.hiddenRows
}

// ---- Een reeks doortrekken ----

/** Tekst met een getal aan het eind: `Monster 1`, `B12`. */
const TRAILING = /^(.*?)(\d+)$/

function formatLike(value: number, examples: string[]) {
  const comma = examples.some((x) => x.includes(','))
  const decimals = Math.max(0, ...examples.map((x) => (x.split(/[.,]/)[1] ?? '').length))
  const text = Number(value.toFixed(Math.min(12, decimals)))
  const s = decimals ? text.toFixed(decimals) : String(text)
  return comma ? s.replace('.', ',') : s
}

/**
 * De volgende `count` waarden na de gekozen cellen, zoals het vulgreepje in Excel:
 * - getallen: een rekenkundige reeks met de stap tussen de laatste twee (één getal: telkens +1 als het
 *   een geheel getal is, anders hetzelfde getal), of een meetkundige als de verhouding gelijk blijft
 *   (1, 10, 100);
 * - tekst met een getal aan het eind (Monster 1, Monster 2): het getal loopt door;
 * - andere tekst: de gekozen cellen herhalen.
 */
export function fillSeries(source: string[], count: number): string[] {
  const cells = source.map((c) => cellText(c).trim())
  const filled = cells.filter(Boolean)
  if (!filled.length || count <= 0) return Array<string>(Math.max(0, count)).fill('')
  const nums = filled.map(parseNumber)
  if (nums.every((n) => n !== null)) {
    const v = nums as number[]
    const last = v[v.length - 1]!
    if (v.length === 1) return Array.from({ length: count }, (_, i) => (Number.isInteger(last) ? formatLike(last + i + 1, filled) : filled[0]!))
    const close = (x: number, y: number) => Math.abs(x - y) <= 1e-9 * Math.max(1, Math.abs(x), Math.abs(y))
    const ratios = v.slice(1).map((x, i) => x / v[i]!)
    const diffs = v.slice(1).map((x, i) => x - v[i]!)
    const geometric = v.length >= 2 && v.every((x) => x !== 0) && ratios.every((r) => close(r, ratios[0]!)) && !close(ratios[0]!, 1) && !diffs.every((d) => close(d, diffs[0]!))
    if (geometric) {
      // Een verdunningsreeks krijgt zoveel decimalen als nodig is (0,125), niet die van de invoer.
      const comma = filled.some((x) => x.includes(','))
      return Array.from({ length: count }, (_, i) => {
        const t = String(Number((last * ratios[0]! ** (i + 1)).toPrecision(12)))
        return comma ? t.replace('.', ',') : t
      })
    }
    const step = diffs[diffs.length - 1]!
    return Array.from({ length: count }, (_, i) => formatLike(last + step * (i + 1), filled))
  }
  const parts = filled.map((c) => c.match(TRAILING))
  if (parts.every(Boolean) && parts.every((m) => m![1] === parts[0]![1])) {
    const prefix = parts[0]![1]!
    const n = parts.map((m) => Number(m![2]))
    const step = n.length > 1 ? n[n.length - 1]! - n[n.length - 2]! : 1
    const width = parts[parts.length - 1]![2]!.length
    const pad = parts[parts.length - 1]![2]!.startsWith('0') ? width : 0
    return Array.from({ length: count }, (_, i) => `${prefix}${String(n[n.length - 1]! + step * (i + 1)).padStart(pad, '0')}`)
  }
  return Array.from({ length: count }, (_, i) => cells[i % cells.length]!)
}

/** Vult `targetRows` van één kolom met de reeks die `sourceRows` begint. Berekende kolommen niet. */
export function fillDown(ds: Dataset, col: number, sourceRows: number[], targetRows: number[]) {
  if (ds.columns[col]?.formula) return
  const values = fillSeries(sourceRows.map((r) => ds.rows[r]?.[col] ?? ''), targetRows.length)
  while (ds.rows.length <= Math.max(...targetRows)) ds.rows.push(Array<string>(ds.columns.length).fill(''))
  targetRows.forEach((r, i) => (ds.rows[r]![col] = values[i]!))
}

// ---- Zoeken en vervangen ----

export interface FindOptions {
  matchCase?: boolean
  /** Alleen hele cellen. */
  whole?: boolean
}

function escapeRegExp(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function pattern(query: string, o: FindOptions) {
  const body = escapeRegExp(query)
  return new RegExp(o.whole ? `^${body}$` : body, o.matchCase ? 'g' : 'gi')
}

/** Alle cellen die de tekst bevatten, van links naar rechts en van boven naar beneden; verborgen rijen tellen mee. */
export function findCells(ds: Dataset, query: string, o: FindOptions = {}) {
  if (!query) return []
  const re = pattern(query, o)
  const out: { r: number; c: number }[] = []
  ds.rows.forEach((row, r) =>
    ds.columns.forEach((_, c) => {
      re.lastIndex = 0
      if (re.test(cellText(row[c] ?? ''))) out.push({ r, c })
    }),
  )
  return out
}

/** Vervangt in de gegeven cellen (of alle gevonden). Berekende kolommen blijven ongemoeid. Geeft het aantal cellen. */
export function replaceCells(ds: Dataset, query: string, replacement: string, o: FindOptions = {}, only?: { r: number; c: number }[]) {
  if (!query) return 0
  const re = pattern(query, o)
  let n = 0
  for (const { r, c } of only ?? findCells(ds, query, o)) {
    if (ds.columns[c]?.formula) continue
    const row = ds.rows[r]
    if (!row) continue
    const cell = row[c] ?? ''
    const text = cellText(cell)
    const next = text.replace(re, () => replacement)
    if (next === text) continue
    row[c] = isExcluded(cell) && next.trim() ? EXCLUDED + next : next
    n++
  }
  return n
}

// ---- Een blok cellen ----

export interface Range {
  r0: number
  c0: number
  r1: number
  c1: number
}

export function normalize(a: { r: number; c: number }, b: { r: number; c: number }): Range {
  return { r0: Math.min(a.r, b.r), c0: Math.min(a.c, b.c), r1: Math.max(a.r, b.r), c1: Math.max(a.c, b.c) }
}

/** Het blok als tekst met tabs en regeleinden, zoals Excel kopieert; verborgen rijen niet. */
export function rangeText(ds: Dataset, g: Range) {
  const hidden = new Set(ds.hiddenRows ?? [])
  const lines: string[] = []
  for (let r = g.r0; r <= g.r1; r++) {
    if (hidden.has(r)) continue
    const cells: string[] = []
    for (let c = g.c0; c <= g.c1; c++) if (!ds.columns[c]?.hidden) cells.push(cellText(ds.rows[r]?.[c] ?? ''))
    lines.push(cells.join('\t'))
  }
  return lines.join('\n')
}

/** Wist een blok; berekende kolommen niet. Geeft het aantal gewiste cellen. */
export function clearRange(ds: Dataset, g: Range) {
  let n = 0
  for (let r = g.r0; r <= g.r1; r++)
    for (let c = g.c0; c <= g.c1; c++) {
      const row = ds.rows[r]
      if (!row || ds.columns[c]?.formula || !row[c]) continue
      row[c] = ''
      n++
    }
  return n
}
