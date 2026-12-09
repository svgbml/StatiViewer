import { type Dataset, parseNumber } from '../data/dataset'

export interface Summary {
  n: number
  mean: number | null
  /** Steekproef-SD (delen door n − 1). */
  sd: number | null
  sem: number | null
  median: number | null
  min: number | null
  max: number | null
}

export function describe(values: number[]): Summary {
  const n = values.length
  if (n === 0) return { n, mean: null, sd: null, sem: null, median: null, min: null, max: null }
  const mean = values.reduce((a, b) => a + b, 0) / n
  // Twee keer door de data: stabiel, ook bij grote getallen met kleine verschillen.
  const ss = values.reduce((a, v) => a + (v - mean) ** 2, 0)
  const sd = n > 1 ? Math.sqrt(ss / (n - 1)) : null
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(n / 2)
  const median = n % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2
  return { n, mean, sd, sem: sd === null ? null : sd / Math.sqrt(n), median, min: sorted[0]!, max: sorted[n - 1]! }
}

export interface Regression {
  n: number
  slope: number
  intercept: number
  /** Bij een lijn door de oorsprong: 1 − SSres / Σy², zoals Excel. */
  r2: number
  slopeSe: number | null
  interceptSe: number | null
  throughOrigin: boolean
}

/** Lineaire regressie met de kleinste-kwadratenmethode. */
export function regression(x: number[], y: number[], throughOrigin = false): Regression | null {
  const n = x.length
  if (n < 2 || y.length !== n) return null
  if (throughOrigin) {
    const sxx = x.reduce((a, v) => a + v * v, 0)
    if (sxx === 0) return null
    const slope = x.reduce((a, v, i) => a + v * y[i]!, 0) / sxx
    const ssRes = y.reduce((a, v, i) => a + (v - slope * x[i]!) ** 2, 0)
    const syy = y.reduce((a, v) => a + v * v, 0)
    const slopeSe = n > 1 ? Math.sqrt(ssRes / (n - 1) / sxx) : null
    return { n, slope, intercept: 0, r2: syy === 0 ? 1 : 1 - ssRes / syy, slopeSe, interceptSe: null, throughOrigin }
  }
  const mx = x.reduce((a, b) => a + b, 0) / n
  const my = y.reduce((a, b) => a + b, 0) / n
  let sxx = 0
  let sxy = 0
  let syy = 0
  for (let i = 0; i < n; i++) {
    sxx += (x[i]! - mx) ** 2
    sxy += (x[i]! - mx) * (y[i]! - my)
    syy += (y[i]! - my) ** 2
  }
  if (sxx === 0) return null
  const slope = sxy / sxx
  const intercept = my - slope * mx
  const ssRes = Math.max(syy - slope * sxy, 0)
  const s2 = n > 2 ? ssRes / (n - 2) : null
  return {
    n,
    slope,
    intercept,
    r2: syy === 0 ? 1 : 1 - ssRes / syy,
    slopeSe: s2 === null ? null : Math.sqrt(s2 / sxx),
    interceptSe: s2 === null ? null : Math.sqrt(s2 * (1 / n + (mx * mx) / sxx)),
    throughOrigin,
  }
}

/** Rekent x terug bij een gemeten y, bijvoorbeeld een concentratie uit een ijklijn. */
export function inverse(r: Regression, y: number) {
  return (y - r.intercept) / r.slope
}

/** Eén kolom, of een groep herhalingen (dan telt het gemiddelde per rij). */
export type SeriesRef = { column: number } | { group: string }

/** Zet `c:<kolom-id>` of `g:<groep-id>` om in een verwijzing, of null als die niet (meer) bestaat. */
export function resolveRef(ds: Dataset, value: string | null | undefined): SeriesRef | null {
  if (!value) return null
  const id = value.slice(2)
  if (value.startsWith('g:')) return ds.groups.some((g) => g.id === id) ? { group: id } : null
  const column = ds.columns.findIndex((c) => c.id === id)
  return column >= 0 ? { column } : null
}

/** De geldige herhalingen van een groep in één rij. */
export function rowValues(ds: Dataset, row: string[], group: string) {
  const values: number[] = []
  ds.columns.forEach((c, i) => {
    if (c.group !== group) return
    const v = parseNumber(row[i] ?? '')
    if (v !== null) values.push(v)
  })
  return values
}

export function rowStats(ds: Dataset, group: string): Summary[] {
  return ds.rows.map((row) => describe(rowValues(ds, row, group)))
}

/** Per rij één getal, of null als de rij voor deze reeks niets bevat. */
export function series(ds: Dataset, ref: SeriesRef): (number | null)[] {
  if ('column' in ref) return ds.rows.map((r) => parseNumber(r[ref.column] ?? ''))
  return rowStats(ds, ref.group).map((s) => s.mean)
}

export function pairs(ds: Dataset, xRef: SeriesRef, yRef: SeriesRef) {
  const xs = series(ds, xRef)
  const ys = series(ds, yRef)
  const x: number[] = []
  const y: number[] = []
  xs.forEach((v, i) => {
    const w = ys[i]
    if (v !== null && w !== null && w !== undefined) {
      x.push(v)
      y.push(w)
    }
  })
  return { x, y }
}

/** Alle getallen van een groep herhalingen samen. */
export function groupValues(ds: Dataset, group: string) {
  return ds.rows.flatMap((r) => rowValues(ds, r, group))
}
