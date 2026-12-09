import { type Dataset, parseNumber } from '../data/dataset'
import { isIndependent, quantityOf } from '../data/quantity'
import { type OutlierResult, outlierTest } from './outliers'

export interface Suspect extends OutlierResult {
  row: number
  column: number
  /** Waar de waarde mee vergeleken is: de herhalingen in die rij, of de hele kolom. */
  among: 'replicates' | 'column'
  n: number
}

/**
 * Opvallende waarden: per rij de herhalingen van elke groep (minstens drie), en per gemeten kolom
 * zonder groep alle waarden. Dixon bij 3 tot 10 waarden, Grubbs daarboven, steeds bij 95%.
 * De site wijst ze alleen aan; uitsluiten doet de gebruiker zelf.
 */
export function findSuspects(ds: Dataset): Suspect[] {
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
    if (c.kind !== 'number' || c.group || c.formula || isIndependent(quantityOf(c))) return
    const cells = ds.rows.flatMap((row, r) => {
      const v = parseNumber(row[i] ?? '')
      return v === null ? [] : [{ r, v }]
    })
    const res = cells.length >= 3 ? outlierTest(cells.map((x) => x.v)) : null
    if (res?.outlier) out.push({ ...res, row: cells[res.index]!.r, column: i, among: 'column', n: cells.length })
  })
  return out
}
