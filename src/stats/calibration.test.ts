import { describe, expect, it } from 'vitest'
import { datasetFromRows } from '../data/dataset'
import { evaluate, recompute } from '../data/formula'
import { suggestFormula } from '../data/suggest'
import { backCalculate, calibrate, unknownRows } from './calibration'
import { weightedBackCalc, weightedRegression } from './methodcomp'

// Referentiewaarden: NumPy 2.5.3 en SciPy 1.18.1 (scipy.stats.linregress; scratch-script ref_cal.py).
// s(x₀) volgens Miller & Miller, Statistics and Chemometrics for Analytical Chemistry, formule 5.9.
const rows = [
  ['Monster', 'BSA (mg/mL)', 'Abs595'],
  ['S0', '0', '0,003'],
  ['S1', '0,1', '0,071'],
  ['S2', '0,2', '0,142'],
  ['S3', '0,4', '0,270'],
  ['S4', '0,6', '0,405'],
  ['S5', '0,8', '0,531'],
  ['S6', '1,0', '0,668'],
  ['Monster A', '', '0,35'],
  ['Monster B', '', '0,9'],
]
const bradford = () => datasetFromRows('Bradford', rows, true)

describe('standaardreeks', () => {
  const ds = bradford()
  const cal = calibrate(ds, { column: 1 }, { column: 2 })!

  it('rekent helling, snijpunt, R² en s(y/x) zoals SciPy', () => {
    expect(cal.n).toBe(7)
    expect(cal.fit.slope).toBeCloseTo(0.6614505119453925, 12)
    expect(cal.fit.intercept).toBeCloseTo(0.005643344709897635, 12)
    expect(cal.fit.r2).toBeCloseTo(0.9998753316286354, 12)
    expect(cal.sy).toBeCloseTo(0.0030221593437434863, 12)
    expect(cal.residuals[2]!.res).toBeCloseTo(0.00406655290102384, 12)
  })

  it('LOD = 3,3·σ/a en LOQ = 10·σ/a', () => {
    expect(cal.lod).toBeCloseTo(0.015077659861539056, 12)
    expect(cal.loq).toBeCloseTo(0.04568987836830017, 12)
  })

  it('rekent onbekenden terug met hun standaardfout en ziet wat buiten het bereik valt', () => {
    expect(unknownRows(ds, { column: 1 }, { column: 2 })).toEqual([7, 8])
    const a = backCalculate(cal, 0.35)!
    expect(a.x).toBeCloseTo(0.5206083434379917, 12)
    expect(a.se).toBeCloseTo(0.004899860672946433, 12)
    expect(a.outside).toBe(false)
    expect(backCalculate(cal, 0.35, 3)!.se).toBeCloseTo(0.0031767176003258415, 12)
    const b = backCalculate(cal, 0.9)!
    expect(b.x).toBeCloseTo(1.3521142385387372, 12)
    expect(b.se).toBeCloseTo(0.006668907910841584, 12)
    expect(b.outside).toBe(true)
    expect(backCalculate(cal, 0.02)!.belowLoq).toBe(true)
  })
})

describe('terugrekenen als berekende kolom', () => {
  it('zet de concentratie van elke rij met een signaal in de kolom, afgerond op de onzekerheid', () => {
    const ds = bradford()
    const [, x, y] = ds.columns.map((c) => `c:${c.id}`)
    ds.columns.push({ id: 'k', name: 'BSA berekend', unit: 'mg/mL', kind: 'number', group: null, formula: { op: 'backCalc', of: y!, x: x!, y: y! } })
    ds.rows.forEach((r) => r.push(''))
    const res = evaluate(ds, ds.columns[3]!)
    expect(res.v[7]).toBeCloseTo(0.5206083434379917, 12)
    expect(res.u[7]).toBeCloseTo(0.004899860672946433, 12)
    recompute(ds, 'nl')
    // Mediane onzekerheid ~0,005 → drie decimalen.
    expect(ds.rows[7]![3]).toBe('0,521')
    expect(ds.rows[8]![3]).toBe('1,352')
  })

  it('rekent met de verdunning terug naar het oorspronkelijke monster (v0.43.0)', () => {
    const ds = bradford()
    const [, x, y] = ds.columns.map((c) => `c:${c.id}`)
    ds.columns.push({ id: 'k', name: 'In het monster', unit: 'mg/mL', kind: 'number', group: null, formula: { op: 'backCalc', of: y!, x: x!, y: y!, factor: 10 } })
    ds.rows.forEach((r) => r.push(''))
    const res = evaluate(ds, ds.columns[3]!)
    expect(res.v[7]).toBeCloseTo(5.206083434379917, 11)
    expect(res.u[7]).toBeCloseTo(0.04899860672946433, 11)
    // Een fractie (0,1) is dezelfde verdunning; per rij uit een kolom kan ook.
    ds.columns[3]!.formula = { op: 'backCalc', of: y!, x: x!, y: y!, factor: 0.1 }
    expect(evaluate(ds, ds.columns[3]!).v[7]).toBeCloseTo(5.206083434379917, 11)
    ds.columns.push({ id: 'f', name: 'Verdunning', unit: '', kind: 'number', group: null })
    ds.rows.forEach((r, i) => r.push(i === 7 ? '20' : ''))
    ds.columns[3]!.formula = { op: 'backCalc', of: y!, x: x!, y: y!, by: 'c:f' }
    const per = evaluate(ds, ds.columns[3]!)
    expect(per.v[7]).toBeCloseTo(10.412166868759834, 10)
    expect(per.v[8]).toBeNull()
  })

  it('rekent terug met een gewogen lijn (v0.45.0)', () => {
    const ds = bradford()
    const [, x, y] = ds.columns.map((c) => `c:${c.id}`)
    ds.columns.push({ id: 'k', name: 'Gewogen', unit: 'mg/mL', kind: 'number', group: null, formula: { op: 'backCalc', of: y!, x: x!, y: y!, weight: '1/x' } })
    ds.rows.forEach((r) => r.push(''))
    const cal = calibrate(ds, { column: 1 }, { column: 2 })!
    const w = weightedRegression(cal.residuals.map((p) => p.x), cal.residuals.map((p) => p.y), '1/x')!
    const yv = Number(ds.rows[7]![2]!.replace(',', '.'))
    expect(evaluate(ds, ds.columns[3]!).v[7]).toBeCloseTo(weightedBackCalc(w, '1/x', yv).x, 12)
    expect(evaluate(ds, ds.columns[3]!).v[7]).not.toBeCloseTo(backCalculate(cal, yv)!.x, 6)
  })

  it('stelt terugrekenen voor bij een kolom die `BSA berekend` heet', () => {
    const ds = bradford()
    ds.columns.push({ id: 'k', name: 'BSA berekend', unit: 'mg/mL', kind: 'number', group: null })
    ds.rows.forEach((r) => r.push(''))
    // De grootheid van BSA (mg/mL) is concentratie, herkend uit de eenheid.
    expect(suggestFormula(ds, 3)).toEqual({ op: 'backCalc', of: `c:${ds.columns[2]!.id}`, x: `c:${ds.columns[1]!.id}`, y: `c:${ds.columns[2]!.id}` })
  })
})
