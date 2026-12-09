import { describe, expect, it } from 'vitest'
import { dixon, grubbs, outlierTest } from './outliers'

// Grubbs: kritieke waarde (n−1)/√n · √(t²/(n−2+t²)) met t = t(1 − α/2n; n − 2),
// nagerekend met NumPy 2.5.3 en SciPy 1.18.1 (scratch-script ref_out.py).
describe('Grubbs-toets', () => {
  it('vindt een uitschieter in twaalf metingen', () => {
    const r = grubbs([9.8, 10.1, 10.0, 9.9, 10.2, 10.0, 9.7, 10.1, 12.4, 10.0, 9.9, 10.3])!
    expect(r.index).toBe(8)
    expect(r.stat).toBeCloseTo(3.088886310305516, 10)
    expect(r.critical).toBeCloseTo(2.4115595184316527, 8)
    expect(r.outlier).toBe(true)
  })
  it('geen uitschieter als G onder de kritieke waarde blijft', () => {
    const r = grubbs([2.1, 2.3, 2.2, 2.25, 2.15, 2.2, 2.35])!
    expect(r.index).toBe(6)
    expect(r.stat).toBeCloseTo(1.496539787778967, 10)
    expect(r.critical).toBeCloseTo(2.0199685076795975, 8)
    expect(r.outlier).toBe(false)
  })
})

// Dixon: Q = gat / spreiding; kritieke waarden uit Rorabacher (1991).
describe('Dixons Q-toets', () => {
  it('drie herhalingen met één afwijkende waarde', () => {
    // Q = (0,412 − 0,315) / (0,412 − 0,312) = 0,97; Q(95%, n = 3) = 0,970: net geen uitschieter.
    const r = dixon([0.312, 0.315, 0.412])!
    expect(r.index).toBe(2)
    expect(r.stat).toBeCloseTo(0.97, 12)
    expect(r.critical).toBe(0.97)
    expect(r.outlier).toBe(false)
  })
  it('vier herhalingen: de laagste wijkt af', () => {
    // Q = (0,501 − 0,402) / (0,507 − 0,402) = 0,9429 > 0,829.
    const r = dixon([0.501, 0.402, 0.507, 0.504])!
    expect(r.index).toBe(1)
    expect(r.stat).toBeCloseTo(0.099 / 0.105, 12)
    expect(r.outlier).toBe(true)
  })
  it('kiest Dixon tot en met 10 waarden en Grubbs daarboven', () => {
    expect(outlierTest([1, 2, 3])!.test).toBe('dixon')
    expect(outlierTest([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])!.test).toBe('grubbs')
    expect(dixon([1, 1, 1])).toBeNull()
  })
})

import { datasetFromRows, setExcluded, toCsv, columnValues } from '../data/dataset'
import { findSuspects } from './suspects'
import { groupValues } from './stats'

describe('uitsluiten en opvallende waarden (v0.17.0)', () => {
  const make = () =>
    datasetFromRows('d', [['Concentratie (mg/L)', 'Abs 1', 'Abs 2', 'Abs 3', 'Abs 4'], ['0', '0,010', '0,012', '0,011', '0,013'], ['1', '0,501', '0,402', '0,507', '0,504'], ['2', '0,99', '1,01', '1,00', '1,02']], true)

  it('wijst een afwijkende herhaling aan, maar sluit niets zelf uit', () => {
    const ds = make()
    const s = findSuspects(ds)
    expect(s).toHaveLength(1)
    expect(s[0]).toMatchObject({ row: 1, column: 2, among: 'replicates', test: 'dixon', n: 4 })
    expect(groupValues(ds, ds.groups[0]!.id)).toHaveLength(12)
  })

  it('een uitgesloten cel telt nergens mee, maar blijft bewaard en gaat zonder teken naar CSV', () => {
    const ds = make()
    setExcluded(ds.rows[1]!, 2, true)
    expect(ds.rows[1]![2]).toBe('⊘0,402')
    expect(groupValues(ds, ds.groups[0]!.id)).toHaveLength(11)
    expect(columnValues(ds, 2)).toMatchObject({ n: 2, invalid: 0, excluded: 1 })
    expect(findSuspects(ds)).toHaveLength(0)
    expect(toCsv(ds)).toContain('1;0,501;0,402;0,507;0,504')
    setExcluded(ds.rows[1]!, 2, false)
    expect(ds.rows[1]![2]).toBe('0,402')
  })
})
