import { computed, type ComputedRef } from 'vue'
import { type Column, type Dataset, cellText, decimalSeparator, isExcluded, looksCensored, parseNumber } from './dataset'
import { conversionFactor } from './formula'
import { type Quantity, isIndependent, quantityOf } from './quantity'

/**
 * Invoercontrole (v0.40.0, ADR 0032). De site wijst alleen aan; hij weigert of verandert nooit iets
 * zonder dat jij op een knop drukt. Een waarde buiten de grenzen mag gewoon (een pH kan negatief zijn).
 */

// ---- Waarden onder de detectiegrens (114) ----

/** Hoe een waarde onder de detectiegrens meetelt. `omit` is weglaten, zoals een lege cel. */
export const CENSORED_MODES = ['omit', 'half', 'sqrt2', 'lod', 'zero'] as const
export type CensoredMode = (typeof CENSORED_MODES)[number]
const FACTOR: Record<Exclude<CensoredMode, 'omit'>, number> = { half: 0.5, sqrt2: Math.SQRT1_2, lod: 1, zero: 0 }

const CENSORED = /^\s*(?:[<≤]\s*(.+?)|(n\.?\s?d\.?|not detected|niet aangetoond))\s*$/i
const WORD = /^(lod|loq|dl|ql|ag|bg|aantoonbaarheidsgrens|bepalingsgrens|detectiegrens)$/i
const LOQ_WORD = /^(loq|ql|bg|bepalingsgrens)$/i

/**
 * Een cel als `<0,05`, `< LOD`, `<LOQ` of `n.d.`. `bound` is de grens als getal, of null als de cel een
 * woord noemt en de kolom die grens niet heeft. Geen getal en geen bekend woord: geen censored cel.
 */
export function parseCensored(cell: string, col?: Pick<Column, 'lod' | 'loq'>): { bound: number | null; word: 'lod' | 'loq' | null } | null {
  const text = cellText(cell)
  const m = text.match(CENSORED)
  if (!m) return null
  if (m[2]) return { bound: col?.lod ?? null, word: 'lod' }
  const inner = m[1]!.trim()
  const n = parseNumber(inner)
  if (n !== null) return n >= 0 ? { bound: n, word: null } : null
  if (!WORD.test(inner)) return null
  const word = LOQ_WORD.test(inner) ? 'loq' : 'lod'
  return { bound: (word === 'loq' ? col?.loq : col?.lod) ?? null, word }
}
export const isCensored = looksCensored

/** De rekenwaarde van een censored cel, of null (weglaten, of de grens is onbekend). */
export function censoredValue(cell: string, col: Column | undefined, mode: CensoredMode): number | null {
  if (mode === 'omit' || !col || col.kind !== 'number' || isExcluded(cell)) return null
  const c = parseCensored(cell, col)
  if (!c || c.bound === null) return null
  return c.bound * FACTOR[mode]
}

export const RAW = Symbol('raw')
/** De dataset zoals ingevoerd, ook als je een rekenweergave van `calcView` hebt. */
export function original(ds: Dataset): Dataset {
  return (ds as Dataset & { [RAW]?: Dataset })[RAW] ?? ds
}

const views = new WeakMap<object, { mode: CensoredMode; view: Dataset }>()

/**
 * De dataset zoals de berekeningen hem zien: een cel als `<0,05` krijgt de gekozen rekenwaarde
 * (de helft van de grens, enz.). Alleen de rijen met zo'n cel zijn een kopie; schrijven in die rijen moet
 * via `original(ds)`. Al het andere (instellingen, kolommen) gaat rechtstreeks naar de echte dataset.
 */
export function calcView(ds: Dataset): Dataset {
  const raw = original(ds)
  const mode = raw.censored ?? 'omit'
  if (mode === 'omit') return raw
  const hit = views.get(raw)
  if (hit && hit.mode === mode) return hit.view
  const rows: ComputedRef<string[][]> = computed(() => {
    const cols = raw.columns
    return raw.rows.map((row) => {
      if (!row.some((c, i) => cols[i]?.kind === 'number' && isCensored(c))) return row
      return row.map((c, i) => {
        const v = censoredValue(c, cols[i], mode)
        return v === null ? c : String(v)
      })
    })
  })
  const view = new Proxy(raw, {
    get(t, k, r) {
      if (k === RAW) return t
      if (k === 'rows') return rows.value
      return Reflect.get(t, k, r)
    },
    set(t, k, v) {
      ;(t as unknown as Record<string | symbol, unknown>)[k] = v
      return true
    },
    deleteProperty(t, k) {
      delete (t as unknown as Record<string | symbol, unknown>)[k]
      return true
    },
  })
  views.set(raw, { mode, view })
  return view
}

// ---- Grenzen per kolom (113) ----

/** Standaardgrenzen per grootheid. Alleen wat echt niet kan; een pH onder 0 of boven 14 bestaat wel, maar is zeldzaam. */
const DEFAULT_LIMITS: Partial<Record<Quantity, [number | null, number | null]>> = {
  ph: [0, 14],
  concentration: [0, null],
  dose: [0, null],
  dilution: [0, null],
  volume: [0, null],
  wavelength: [0, null],
  mass: [0, null],
  count: [0, null],
  size: [0, null],
}

/** De grenzen van een kolom: zelf ingesteld, of de standaard van zijn grootheid. */
export function limitsOf(col: Column): { min: number | null; max: number | null; custom: boolean } {
  if (col.limits) return { min: col.limits.min ?? null, max: col.limits.max ?? null, custom: true }
  const q = quantityOf(col)
  const d = q ? DEFAULT_LIMITS[q] : undefined
  return { min: d?.[0] ?? null, max: d?.[1] ?? null, custom: false }
}

// ---- Eenheden (112) ----

const NUM_UNIT = /^\s*([+\-−]?(?:\d[\d.,]*|[.,]\d+)(?:e[+-]?\d+)?)\s*([^\d\s.,+−-].*?)\s*$/i
const norm = (u: string) => u.replace(/\s+/g, '').replace(/^u/, 'µ').replace(/μ/g, 'µ').toLowerCase()
export const sameUnit = (a: string, b: string) => norm(a) === norm(b)

// ---- Alle controles ----

export type Check =
  | { kind: 'decimal'; key: string; row: number; column: number; value: number; ref: number; factor: number; among: 'replicates' | 'neighbours'; fix: string }
  | { kind: 'unitInCell'; key: string; row: number; column: number; unit: string; fix: string | null; converted: boolean }
  | { kind: 'unitMix'; key: string; column: number; group: string; units: string[] }
  | { kind: 'limit'; key: string; row: number; column: number; value: number; min: number | null; max: number | null; custom: boolean }
  | { kind: 'censored'; key: string; column: number; n: number; unknown: number }

const median = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2
}
/** Alle waarden hetzelfde teken, niet 0, en dicht bij elkaar (max / min hoogstens `spread`). */
function tight(v: number[], spread: number) {
  if (!v.length || v.some((x) => x === 0) || !(v.every((x) => x > 0) || v.every((x) => x < 0))) return false
  const a = v.map(Math.abs)
  return Math.max(...a) / Math.min(...a) <= spread
}

/** Een factor 10, 100 of 1000 (of 1/10 ...) binnen ongeveer 25 %: typisch een vergeten of verschoven komma. */
function powerOfTen(value: number, ref: number): number | null {
  if (value === 0 || ref === 0 || Math.sign(value) !== Math.sign(ref)) return null
  const l = Math.log10(value / ref)
  const k = Math.round(l)
  return k !== 0 && Math.abs(k) <= 4 && Math.abs(l - k) <= 0.1 ? k : null
}

/** De verbeterde waarde in dezelfde schrijfwijze: 1170 met k = 3 wordt 1,170. */
function shifted(text: string, k: number, sep: ',' | '.') {
  const s = cellText(text).trim()
  const v = parseNumber(s)!
  const sepAt = Math.max(s.lastIndexOf(','), s.lastIndexOf('.'))
  const dec = /e/i.test(s) ? 3 : sepAt < 0 ? 0 : s.length - sepAt - 1
  const out = (v / 10 ** k).toFixed(Math.max(0, Math.min(12, dec + k)))
  return sep === ',' ? out.replace('.', ',') : out
}

export function checkDataset(ds: Dataset): Check[] {
  const out: Check[] = []
  const ignored = new Set(ds.ignoredChecks ?? [])
  const sep = decimalSeparator(ds)
  const num = (r: number, i: number) => parseNumber(ds.rows[r]?.[i] ?? '')
  const add = (c: Check) => !ignored.has(c.key) && out.push(c)

  // Factor 10: eerst tegen de herhalingen in dezelfde rij, anders tegen de buren in de kolom.
  const decimalDone = new Set<string>()
  for (const g of ds.groups) {
    const idx = ds.columns.flatMap((c, i) => (c.group === g.id && !c.formula ? [i] : []))
    ds.rows.forEach((row, r) => {
      for (const i of idx) {
        const v = num(r, i)
        if (v === null) continue
        const others = idx.filter((j) => j !== i).map((j) => num(r, j)).filter((x): x is number => x !== null)
        if (others.length < 2 || !tight(others, 1.5)) continue
        const ref = median(others)
        const k = powerOfTen(v, ref)
        if (k === null) continue
        const col = ds.columns[i]!
        decimalDone.add(`${r}:${i}`)
        add({ kind: 'decimal', key: `decimal:${r}:${col.id}`, row: r, column: i, value: v, ref, factor: 10 ** k, among: 'replicates', fix: shifted(row[i]!, k, sep) })
      }
    })
  }
  ds.columns.forEach((col, i) => {
    if (col.kind !== 'number' || col.formula || isIndependent(quantityOf(col))) return
    const cells = ds.rows.flatMap((_, r) => {
      const v = num(r, i)
      return v === null ? [] : [{ r, v }]
    })
    cells.forEach(({ r, v }, n) => {
      if (decimalDone.has(`${r}:${i}`)) return
      const near = [...cells.slice(Math.max(0, n - 2), n), ...cells.slice(n + 1, n + 3)].map((x) => x.v)
      if (near.length < 2 || !tight(near, 2)) return
      const k = powerOfTen(v, median(near))
      if (k === null) return
      add({ kind: 'decimal', key: `decimal:${r}:${col.id}`, row: r, column: i, value: v, ref: median(near), factor: 10 ** k, among: 'neighbours', fix: shifted(ds.rows[r]![i]!, k, sep) })
    })
  })

  // Eenheden: een eenheid in de cel, of herhalingen met verschillende eenheden.
  ds.columns.forEach((col, i) => {
    if (col.kind !== 'number' || col.formula) return
    ds.rows.forEach((row, r) => {
      const text = cellText(row[i] ?? '')
      if (!text.trim() || parseNumber(text) !== null || isCensored(text)) return
      const m = text.match(NUM_UNIT)
      if (!m) return
      const n = parseNumber(m[1]!)
      if (n === null) return
      const unit = m[2]!
      let fix: string | null = null
      let converted = false
      if (!col.unit || sameUnit(unit, col.unit)) fix = m[1]!.replace(/[.,]/, sep)
      else {
        const f = conversionFactor(unit.replace(/^u/, 'µ'), col.unit)
        if (f !== null) {
          fix = String(Number((n * f).toPrecision(6))).replace('.', sep)
          converted = true
        }
      }
      add({ kind: 'unitInCell', key: `unit:${r}:${col.id}`, row: r, column: i, unit, fix, converted })
    })
  })
  for (const g of ds.groups) {
    const cols = ds.columns.map((c, i) => ({ c, i })).filter((x) => x.c.group === g.id)
    const units = [...new Set(cols.map((x) => x.c.unit.trim()))]
    if (units.length > 1 && !units.every((u) => sameUnit(u, units[0]!))) add({ kind: 'unitMix', key: `unitmix:${g.id}`, column: cols[0]!.i, group: g.id, units })
  }

  // Grenzen: alleen een waarschuwing.
  ds.columns.forEach((col, i) => {
    if (col.kind !== 'number' || col.formula) return
    const { min, max, custom } = limitsOf(col)
    if (min === null && max === null) return
    ds.rows.forEach((_, r) => {
      const v = num(r, i)
      if (v === null || ((min === null || v >= min) && (max === null || v <= max))) return
      add({ kind: 'limit', key: `limit:${r}:${col.id}`, row: r, column: i, value: v, min, max, custom })
    })
  })

  // Onder de detectiegrens: per kolom hoeveel, en hoeveel zonder bekende grens.
  ds.columns.forEach((col, i) => {
    if (col.kind !== 'number' || col.formula) return
    let n = 0
    let unknown = 0
    for (const row of ds.rows) {
      const c = parseCensored(row[i] ?? '', col)
      if (!c) continue
      n++
      if (c.bound === null) unknown++
    }
    if (n) add({ kind: 'censored', key: `censored:${col.id}`, column: i, n, unknown })
  })
  return out
}

/** Per cel de controles, voor de markering in de tabel. */
export function checksByCell(checks: Check[]) {
  const m = new Map<string, Check[]>()
  for (const c of checks) {
    if (!('row' in c)) continue
    const k = `${c.row}:${c.column}`
    m.set(k, [...(m.get(k) ?? []), c])
  }
  return m
}
