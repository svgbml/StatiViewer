import { describe, expect, it } from 'vitest'
import { dixon, grubbs, outlierTest, flagOutliers, generalizedEsd, iqrOutliers, madOutliers, regressionDiagnostics } from './outliers'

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

describe('meer methoden voor uitschieters (v0.29.0)', () => {
  // Rosners gegevens uit het NIST/SEMATECH e-Handbook (1.3.5.17.3): generalized ESD vindt 3 uitschieters.
  // Gecontroleerd met PyAstronomy 0.25.0 pyasl.generalizedESD (die SD met n gebruikt; R hieronder met n − 1,
  // zoals NIST: R₁ = 3,118 en λ₁ = 3,158).
  const ROSNER = [-0.25, 0.68, 0.94, 1.15, 1.2, 1.26, 1.26, 1.34, 1.38, 1.43, 1.49, 1.49, 1.55, 1.56, 1.58, 1.65, 1.69, 1.7, 1.76, 1.77, 1.81, 1.91, 1.94, 1.96, 1.99, 2.06, 2.09, 2.1, 2.14, 2.15, 2.23, 2.24, 2.26, 2.35, 2.37, 2.4, 2.47, 2.54, 2.62, 2.64, 2.9, 2.92, 2.92, 2.93, 3.21, 3.26, 3.3, 3.59, 3.68, 4.3, 4.64, 5.34, 5.42, 6.01]

  it('generalized ESD op de gegevens van Rosner', () => {
    const f = generalizedEsd(ROSNER, 10)
    expect(f.map((x) => x.value)).toEqual([6.01, 5.42, 5.34])
    expect(f[0]!.stat).toBeCloseTo(3.1482 / Math.sqrt(54 / 53), 3)
    expect(f[0]!.critical).toBeCloseTo(3.1588, 4)
    expect(f[2]!.stat).toBeCloseTo(3.2104 / Math.sqrt(52 / 51), 3)
    expect(f[2]!.critical).toBeCloseTo(3.1439, 4)
  })

  // NumPy 2.5.3: np.percentile (lineair) en de mediaan; statsmodels 0.15.0: get_influence().cooks_distance,
  // outlier_test(method='bonf').
  const V = [9.8, 10.1, 10.0, 9.9, 10.2, 10.4, 9.7, 13.5, 10.0, 6.2]

  it('boxplotregel en gemodificeerde z-score', () => {
    const iqr = iqrOutliers(V)
    expect(iqr.map((x) => x.value)).toEqual([13.5, 6.2])
    expect(iqr[0]!.lo).toBeCloseTo(9.3, 10)
    expect(iqr[0]!.hi).toBeCloseTo(10.7, 10)
    const mad = madOutliers(V)
    expect(mad.map((x) => x.value)).toEqual([13.5, 6.2])
    expect(mad[0]!.stat).toBeCloseTo(11.8038, 3)
    expect(mad[1]!.stat).toBeCloseTo(12.8155, 3)
    expect(flagOutliers(V, 'auto').map((x) => x.value)).toEqual([6.2])
  })

  it('residuen en Cooks afstand rond een rechte lijn', () => {
    const x = [0, 1, 2, 3, 4, 5, 6, 7]
    const y = [0.01, 0.2, 0.41, 0.58, 0.95, 1.02, 1.19, 1.41]
    const d = regressionDiagnostics(x, y)!
    const cook = [0.00460252, 0.02199519, 0.00292334, 0.0424588, 0.42616409, 0.0006141, 0.0995708, 0.05638088]
    const stud = [-0.10374166, -0.31488593, -0.15004396, -0.7199312, 9.07196848, -0.06864818, -0.69470469, -0.36757352]
    d.forEach((p, i) => {
      expect(p.cook).toBeCloseTo(cook[i]!, 7)
      expect(p.studentized).toBeCloseTo(stud[i]!, 6)
    })
    expect(d[4]!.pBonf).toBeCloseTo(0.00217744, 6)
    expect(d[0]!.pBonf).toBe(1)
  })
})
