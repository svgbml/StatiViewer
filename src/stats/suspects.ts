import { type Dataset, parseNumber } from '../data/dataset'
import { isIndependent, quantityOf } from '../data/quantity'
import { type OutlierMethod, flagOutliers, outlierTest } from './outliers'

export interface Suspect {
  test: 'dixon' | 'grubbs' | 'iqr' | 'mad' | 'esd'
  value: number
  stat: number
  critical: number
  lo?: number
  hi?: number
  row: number
  column: number
  /** Waar de waarde mee vergeleken is: de herhalingen in die rij, of de hele kolom. */
  among: 'replicates' | 'column'
  n: number
}

/**
 * Opvallende waarden: per rij de herhalingen van elke groep (minstens drie), en per gemeten kolom
 * zonder groep alle waarden. Herhalingen altijd met Dixon (tot 10) of Grubbs, bij 95%; een kolom met de
 * gekozen methode (ADR 0021), maar bij minder dan 6 waarden ook met Dixon.
 * De site wijst ze alleen aan; uitsluiten doet de gebruiker zelf.
 */
export function findSuspects(ds: Dataset, method: OutlierMethod = ds.outlierMethod ?? 'auto'): Suspect[] {
  const out: Suspect[] = []
  for (const g of ds.groups) {
    const idx = ds.columns.flatMap((c, i) => (c.group === g.id && !c.formula ? [i] : []))
    ds.rows.forEach((row, r) => {
      const cells = idx.flatMap((i) => {
        const v = parseNumber(row[i] ?? '')
        return v === null ? [] : [{ i, v }]
      })
      const res = cells.length >= 3 ? outlierTest(cells.map((c) => c.v)) : null
      if (res?.outlier) out.push({ ...res, row: r, column: cells[res.index]!.i, among: 'replicates', n: cells.length })
    })
  }
  ds.columns.forEach((c, i) => {
    if (c.kind !== 'number' || c.group || c.formula) return
    const cells = ds.rows.flatMap((row, r) => {
      const v = parseNumber(row[i] ?? '')
      return v === null ? [] : [{ r, v }]
    })
    // Een ingestelde reeks (concentratie, tijd) loopt op of af; een lengte in cm kan ook een meting zijn.
    if (isIndependent(quantityOf(c)) && monotonic(cells.map((x) => x.v))) return
    if (cells.length < 3) return
    const m = cells.length < 6 ? 'auto' : method
    const values = cells.map((x) => x.v)
    const test = m === 'auto' ? (outlierTest(values)?.test ?? 'dixon') : m
    for (const f of flagOutliers(values, m)) out.push({ ...f, test, row: cells[f.index]!.r, column: i, among: 'column', n: cells.length })
  })
  return out
}

function monotonic(v: number[]) {
  let up = true
  let down = true
  for (let i = 1; i < v.length; i++) {
    if (v[i]! < v[i - 1]!) up = false
    if (v[i]! > v[i - 1]!) down = false
  }
  return up || down
}
