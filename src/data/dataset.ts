import type { SeriesKind } from '../stats/series'
import type { Weighting } from '../stats/methodcomp'
import type { TrendType } from '../stats/fit'
import type { Formula } from './formula'
import type { Quantity } from './quantity'

export interface Column {
  id: string
  name: string
  unit: string
  kind: 'number' | 'text'
  /** Id van de groep herhalingen waar deze kolom bij hoort. */
  group: string | null
  /** Zelf gekozen grootheid; leeg betekent dat de site hem herkent uit naam, eenheid en waarden. */
  quantity?: Quantity
  /** Berekende kolom: de cellen worden uit andere kolommen berekend en zijn niet zelf te typen. */
  formula?: Formula
  /** Verborgen in de tabel; telt gewoon mee in de berekeningen (ADR 0016). */
  hidden?: boolean
  /** Eigen grenzen; een waarde daarbuiten geeft alleen een waarschuwing (ADR 0032). */
  limits?: { min?: number | null; max?: number | null }
  /** Detectie- en bepalingsgrens, voor cellen als `<LOD` en `<LOQ` (ADR 0032). */
  lod?: number
  loq?: number
}

export interface Group {
  id: string
  name: string
}

/** Cellen staan als tekst, precies zoals de gebruiker ze invoerde. */
export interface Dataset {
  id: string
  name: string
  columns: Column[]
  groups: Group[]
  rows: string[][]
  /** Gemiddelde en SD per rij tonen naast elke groep herhalingen. */
  showStats?: boolean
  /** Reeksen als `c:<kolom-id>` of `g:<groep-id>`. */
  regression?: { x: string | null; y: string | null; origin: boolean; type?: TrendType; degree?: number; period?: number; /** Alleen rijen met x in dit bereik. */ range?: [number, number] | null; /** Soort reeks; leeg = herkennen, 'none' = geen. */ series?: SeriesKind | 'none' | null; /** Gewogen standaardreeks (v0.45.0). */ weight?: Weighting | null }
  /** Open tabblad rechts: 'stats' of het id van een grafiek. */
  currentOutput?: string
  /** Eigen notities bij deze dataset (werkwijze, bijzonderheden). */
  notes?: string
  /** Het voorstel na het plakken is overgenomen of weggeklikt (v0.55.0). */
  setupSeen?: boolean
  /** Opmerking en kleur per cel, met als sleutel `rij:kolom-id` (zie grid.ts). */
  cells?: Record<string, { note?: string; color?: 'yellow' | 'green' | 'red' | 'blue' }>
  /** Verborgen rijen (indexen); ze tellen gewoon mee in de berekeningen. */
  hiddenRows?: number[]
  /** Methode voor uitschieters in een kolom (ADR 0021); leeg = Dixon of Grubbs. */
  outlierMethod?: 'auto' | 'iqr' | 'mad' | 'esd'
  /** Model in het statistiekpaneel (v0.31.0). */
  model?: import('../stats/modelOut').ModelSettings
  /** Hoe waarden onder de detectiegrens meetellen; leeg is weglaten (ADR 0032). */
  censored?: import('./checks').CensoredMode
  /** Controles die je hebt weggeklikt, als sleutel (zie checks.ts). */
  ignoredChecks?: string[]
  /** Referentiegenen, controlemonster en efficiënties voor de qPCR-kaart (ADR 0033). */
  qpcr?: import('../stats/qpcr').QpcrSettings
}

/**
 * Een uitgesloten cel begint met dit teken. Elke berekening leest cellen met parseNumber, en die geeft
 * hier null: zo telt een uitgesloten waarde overal niet mee, terwijl hij bewaard blijft (ADR 0010).
 */
export const EXCLUDED = '⊘'
export const isExcluded = (cell: string) => cell.startsWith(EXCLUDED)
/** De cel zonder het uitsluitteken: wat de gebruiker ziet en typt. */
export const cellText = (cell: string) => (isExcluded(cell) ? cell.slice(EXCLUDED.length) : cell)
/** Een getal, ook als de cel is uitgesloten (voor het tonen ervan). */
export const cellValue = (cell: string) => parseNumber(cellText(cell))
export function setExcluded(row: string[], index: number, excluded: boolean) {
  const text = cellText(row[index] ?? '')
  row[index] = excluded && text.trim() ? EXCLUDED + text : text
}

const NUMBER = /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i

/** Leest een getal met decimale komma of punt. Geeft null als de cel geen getal is. */
export function parseNumber(text: string): number | null {
  let s = text.trim().replace(/[\s  ]/g, '').replace(/−/g, '-')
  if (!s) return null
  const comma = s.lastIndexOf(',')
  const dot = s.lastIndexOf('.')
  if (comma >= 0 && dot >= 0) {
    // Het laatste teken is het decimaalteken, het andere scheidt duizendtallen.
    s = comma > dot ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '')
  } else if (comma >= 0) {
    if (s.indexOf(',') !== comma) return null
    s = s.replace(',', '.')
  }
  return NUMBER.test(s) ? Number(s) : null
}

/** Het decimaalteken dat de dataset gebruikt: een komma zodra één getal er een heeft. */
export function decimalSeparator(ds: Pick<Dataset, 'rows'>): ',' | '.' {
  for (const row of ds.rows) for (const c of row) if (/\d,\d/.test(c) && parseNumber(c) !== null && !/\d\.\d/.test(c)) return ','
  for (const row of ds.rows) for (const c of row) if (/\d\.\d/.test(c) && parseNumber(c) !== null) return '.'
  return ','
}

/** Splitst `Concentratie (mg/L)` in naam en eenheid. */
export function splitHeader(text: string): { name: string; unit: string } {
  const m = text.trim().match(/^(.*?)\s*\(([^()]*)\)$/)
  if (m && m[1]) return { name: m[1], unit: m[2]!.trim() }
  return { name: text.trim(), unit: '' }
}

export function headerLabel(col: { name: string; unit: string }) {
  return col.unit ? `${col.name} (${col.unit})` : col.name
}

/** Een groep herhalingen heeft de eenheid van zijn kolommen. */
export function groupUnit(ds: Dataset, groupId: string) {
  return ds.columns.find((c) => c.group === groupId)?.unit ?? ''
}

const BOM = String.fromCharCode(0xfeff)

/** Het scheidingsteken van de eerste regel, buiten aanhalingstekens: tab, dan puntkomma, dan komma. */
function detectSeparator(text: string) {
  const found = new Set<string>()
  let quoted = false
  for (const ch of text) {
    if (ch === '"') quoted = !quoted
    else if (!quoted && (ch === '\n' || ch === '\r')) break
    else if (!quoted && (ch === '\t' || ch === ';' || ch === ',')) found.add(ch)
  }
  return found.has('\t') ? '\t' : found.has(';') ? ';' : ','
}

/**
 * Leest geplakte cellen of een CSV-bestand. Plakken uit Excel of Google Sheets gebruikt altijd tabs,
 * zodat één kolom met decimale komma's heel blijft. Bij een bestand wordt het scheidingsteken herkend.
 */
export function parseTable(text: string, source: 'paste' | 'file' = 'file', separator?: string): string[][] {
  if (text.startsWith(BOM)) text = text.slice(1)
  const sep = separator ?? (source === 'paste' ? '\t' : detectSeparator(text))

  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"'
        i++
      } else if (ch === '"') quoted = false
      else cell += ch
    } else if (ch === '"' && cell === '') quoted = true
    else if (ch === sep) {
      row.push(cell)
      cell = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else cell += ch
  }
  if (cell !== '' || row.length) {
    row.push(cell)
    rows.push(row)
  }
  return tidy(rows)
}

/** Maakt rijen even lang en haalt lege rijen en kolommen aan het eind weg. */
export function tidy(rows: string[][]): string[][] {
  const filled = (r: string[]) => r.some((c) => c.trim() !== '')
  let end = rows.length
  while (end > 0 && !filled(rows[end - 1]!)) end--
  const kept = rows.slice(0, end)
  let width = 0
  for (const r of kept) r.forEach((c, i) => c.trim() !== '' && (width = Math.max(width, i + 1)))
  return kept.map((r) => Array.from({ length: width }, (_, i) => r[i] ?? ''))
}

export function newId() {
  return crypto.randomUUID()
}

export function newColumn(name: string, unit = '', kind: Column['kind'] = 'number'): Column {
  return { id: newId(), name, unit, kind, group: null }
}

/**
 * Een waarde onder de detectiegrens: `<0,05`, `< LOD`, `<LOQ` of `n.d.`. Telt als getal bij het herkennen
 * van de kolom en is niet ongeldig; hoe hij meerekent staat in checks.ts (ADR 0032).
 */
export function looksCensored(cell: string) {
  const s = cellText(cell).trim()
  const m = s.match(/^[<≤]\s*(.+)$/)
  if (m) {
    const n = parseNumber(m[1]!)
    return n !== null ? n >= 0 : /^(lod|loq|dl|ql|ag|bg|aantoonbaarheidsgrens|bepalingsgrens|detectiegrens)$/i.test(m[1]!.trim())
  }
  return /^(n\.?\s?d\.?|not detected|niet aangetoond)$/i.test(s)
}

function detectKind(cells: string[]): Column['kind'] {
  const filled = cells.filter((c) => c.trim() !== '')
  const numbers = filled.filter((c) => parseNumber(c) !== null || looksCensored(c)).length
  return filled.length === 0 || numbers * 2 >= filled.length ? 'number' : 'text'
}

/** Stelt groepen herhalingen voor: naast elkaar staande kolommen als `Meting 1`, `Meting 2`. */
function suggestGroups(columns: Column[]): Group[] {
  const groups: Group[] = []
  // Niet-gretig: bij ‘Gewicht 10’ is de naam ‘Gewicht’, niet ‘Gewicht 1’.
  const base = (c: Column) => (c.kind === 'number' ? c.name.match(/^(.*?\S)\s*\d+$/)?.[1] : undefined)
  let i = 0
  while (i < columns.length) {
    const b = base(columns[i]!)
    let j = i + 1
    while (b && j < columns.length && base(columns[j]!) === b && columns[j]!.unit === columns[i]!.unit) j++
    if (b && j - i >= 2) {
      const group = { id: newId(), name: b }
      groups.push(group)
      for (let k = i; k < j; k++) columns[k]!.group = group.id
    }
    i = j
  }
  return groups
}

export function datasetFromRows(name: string, rows: string[][], headerRow: boolean, columnWord = 'Kolom'): Dataset {
  rows = tidy(rows)
  const width = rows[0]?.length ?? 0
  const body = headerRow ? rows.slice(1) : rows
  const columns = Array.from({ length: width }, (_, i) => {
    const head = headerRow ? splitHeader(rows[0]![i]!) : { name: '', unit: '' }
    return newColumn(head.name || `${columnWord} ${i + 1}`, head.unit, detectKind(body.map((r) => r[i]!)))
  })
  // Zonder kopregel heten de kolommen Kolom 1, Kolom 2: dat zijn geen herhalingen.
  return { id: newId(), name, columns, groups: headerRow ? suggestGroups(columns) : [], rows: body }
}

export function emptyDataset(name: string, columnWord = 'Kolom', columns = 3, rows = 5): Dataset {
  return {
    id: newId(),
    name,
    columns: Array.from({ length: columns }, (_, i) => newColumn(`${columnWord} ${i + 1}`)),
    groups: [],
    rows: Array.from({ length: rows }, () => Array<string>(columns).fill('')),
  }
}

/** De getallen in een kolom. Lege cellen en tekst tellen niet mee. */
export function columnValues(ds: Dataset, index: number) {
  const values: number[] = []
  let invalid = 0
  let empty = 0
  let excluded = 0
  for (const row of ds.rows) {
    const cell = row[index] ?? ''
    if (isExcluded(cell)) excluded++
    else if (cell.trim() === '') empty++
    else {
      const v = parseNumber(cell)
      if (v === null) invalid++
      else values.push(v)
    }
  }
  return { values, n: values.length, invalid, empty, excluded }
}

export function isInvalid(col: Column, cell: string) {
  return col.kind === 'number' && cell.trim() !== '' && !isExcluded(cell) && parseNumber(cell) === null && !looksCensored(cell)
}

function csvCell(text: string) {
  return /[;"\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

/** CSV met puntkomma en BOM, zodat Nederlandse Excel hem goed opent. */
export function toCsv(ds: Dataset) {
  // Een uitgesloten waarde gaat als gewoon getal mee: Excel kent het uitsluitteken niet.
  const lines = [ds.columns.map(headerLabel), ...ds.rows.map((r) => r.map(cellText))].map((r) => r.map(csvCell).join(';'))
  return BOM + lines.map((l) => l + '\r\n').join('')
}

/** Sorteert de rijen op een kolom. Lege en foute cellen komen altijd onderaan. */
export function sortRows(ds: Dataset, index: number, direction: 1 | -1) {
  const col = ds.columns[index]
  if (!col) return
  const key = (row: string[]) => {
    const cell = cellText(row[index] ?? '').trim()
    return col.kind === 'number' ? parseNumber(cell) : cell || null
  }
  const keyed = ds.rows.map((row, i) => ({ row, i, k: key(row) }))
  keyed.sort((a, b) => {
    if (a.k === null || b.k === null) return a.k === null ? (b.k === null ? 0 : 1) : -1
    const d = typeof a.k === 'number' ? a.k - (b.k as number) : String(a.k).localeCompare(String(b.k), undefined, { numeric: true })
    return d * direction
  })
  ds.rows = keyed.map((x) => x.row)
  // Opmerkingen, kleuren en verborgen rijen gaan mee met hun rij.
  const to = new Map(keyed.map((x, j) => [x.i, j]))
  if (ds.cells) ds.cells = Object.fromEntries(Object.entries(ds.cells).map(([k, v]) => [`${to.get(Number(k.slice(0, k.indexOf(':'))))}${k.slice(k.indexOf(':'))}`, v]))
  if (ds.hiddenRows) ds.hiddenRows = ds.hiddenRows.map((r) => to.get(r)!).sort((a, b) => a - b)
}

export function insertColumn(ds: Dataset, index: number, columnWord = 'Kolom') {
  const col = newColumn(`${columnWord} ${ds.columns.length + 1}`)
  // Rechts van `Meting 2` komt `Meting 3`, met dezelfde eenheid en in dezelfde groep herhalingen.
  const left = ds.columns[index - 1]
  const m = left?.name.match(/^(.*\S)\s*(\d+)$/)
  if (left && m && m[1] !== columnWord) {
    const name = `${m[1]} ${Number(m[2]) + 1}`
    if (!ds.columns.some((c) => c.name === name)) Object.assign(col, { name, unit: left.unit, kind: left.kind, group: left.group })
  }
  ds.columns.splice(index, 0, col)
  for (const r of ds.rows) r.splice(index, 0, '')
}

export function removeColumn(ds: Dataset, index: number) {
  ds.columns.splice(index, 1)
  for (const r of ds.rows) r.splice(index, 1)
  removeEmptyGroups(ds)
}

export function removeEmptyGroups(ds: Dataset) {
  ds.groups = ds.groups.filter((g) => ds.columns.some((c) => c.group === g.id))
}

/** Plakt een blok cellen vanaf (row, col) en vult de dataset aan waar nodig. */
export function pasteBlock(ds: Dataset, row: number, col: number, block: string[][], columnWord = 'Kolom') {
  const width = block.reduce((w, r) => Math.max(w, r.length), 0)
  while (ds.columns.length < col + width) insertColumn(ds, ds.columns.length, columnWord)
  while (ds.rows.length < row + block.length) ds.rows.push(Array<string>(ds.columns.length).fill(''))
  block.forEach((r, i) => r.forEach((cell, j) => (ds.rows[row + i]![col + j] = cell)))
}

/**
 * Rijen en kolommen omwisselen: de kopregel wordt de eerste kolom, de eerste kolom de kopregel.
 * Zo werkt een liggende tabel (concentraties naast elkaar) ook als reeks. Een uitsluitteken vervalt.
 */
export function transposeDataset(ds: Dataset, columnWord = 'Kolom') {
  const matrix = [ds.columns.map(headerLabel), ...ds.rows.map((r) => r.map(cellText))]
  const width = matrix.length
  const height = ds.columns.length
  const t = Array.from({ length: height }, (_, i) => Array.from({ length: width }, (_, j) => matrix[j]![i] ?? ''))
  const next = datasetFromRows(ds.name, t, true, columnWord)
  ds.columns = next.columns
  ds.groups = next.groups
  ds.rows = next.rows
  delete ds.regression
  delete ds.cells
  delete ds.hiddenRows
}
