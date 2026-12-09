import { describe, expect, it } from 'vitest'
import { abc, defaultTrend, fitTrend, inverseTrend, predict } from './fit'

// Referentiewaarden: NumPy 2.5.5 en SciPy 1.18.1 (scratch-script ref_fit.py); Excel rekent R² op dezelfde manier.
const x = [0, 1, 2, 3, 4, 5, 6, 7]
const y = [0.052, 0.071, 0.118, 0.19, 0.33, 0.52, 0.88, 1.42]
const x2 = [1, 2, 4, 8, 16]
const y2 = [2.1, 2.9, 4.2, 5.8, 8.3]
const t = (type: Parameters<typeof fitTrend>[2]['type'], extra = {}) => ({ ...defaultTrend(), type, ...extra })

describe('trendlijnen zoals Excel', () => {
  it('exponentieel: y = a·e^(bx), R² op de ln-schaal', () => {
    const f = fitTrend(x, y, t('exponential'))!
    expect(f.coef[0]).toBeCloseTo(0.046662874987965626, 12)
    expect(f.coef[1]).toBeCloseTo(0.48497488476049183, 12)
    expect(f.r2).toBeCloseTo(0.9977805324738188, 12)
  })

  it('exponentieel met verschuiving: y = a·e^(bx) + c', () => {
    const f = fitTrend(x, y, t('expOffset'))!
    expect(f.coef[0]).toBeCloseTo(0.04486438739074488, 6)
    expect(f.coef[1]).toBeCloseTo(0.49392742951225943, 6)
    expect(f.coef[2]).toBeCloseTo(-0.0002283972899912987, 6)
    expect(f.r2).toBeCloseTo(0.9997520720000881, 9)
  })

  it('polynoom van graad 2, 3 en 6', () => {
    const p2 = fitTrend(x, y, t('polynomial', { degree: 2 }))!
    expect(p2.coef[0]).toBeCloseTo(0.040125, 12)
    expect(p2.coef[1]).toBeCloseTo(-0.10269642857142867, 12)
    expect(p2.coef[2]).toBeCloseTo(0.10487500000000005, 12)
    expect(p2.r2).toBeCloseTo(0.9870505252350448, 12)
    const p3 = fitTrend(x, y, t('polynomial', { degree: 3 }))!
    expect(p3.coef[0]).toBeCloseTo(0.005800505050505039, 11)
    expect(p3.coef[3]).toBeCloseTo(0.043969696969697436, 11)
    const p6 = fitTrend(x, y, t('polynomial', { degree: 6 }))!
    expect(p6.coef[0]).toBeCloseTo(-9.791666666662974e-5, 9)
    expect(p6.coef[6]).toBeCloseTo(0.05178059440559068, 8)
  })

  it('polynoom door de oorsprong', () => {
    const f = fitTrend(x, y, t('polynomial', { degree: 2, origin: true }))!
    expect(f.coef[0]).toBeCloseTo(0.033955882352941176, 12)
    expect(f.coef[1]).toBeCloseTo(-0.04717436974789917, 12)
    expect(f.coef[2]).toBe(0)
    expect(f.r2).toBeCloseTo(0.9886706741097818, 12)
  })

  it('macht en logaritmisch', () => {
    const p = fitTrend(x2, y2, t('power'))!
    expect(p.coef[0]).toBeCloseTo(2.085091009069465, 12)
    expect(p.coef[1]).toBeCloseTo(0.496544401713633, 12)
    expect(p.r2).toBeCloseTo(0.9995704295702034, 12)
    const l = fitTrend(x2, y2, t('logarithmic'))!
    expect(l.coef[0]).toBeCloseTo(2.2073234125601147, 12)
    expect(l.coef[1]).toBeCloseTo(1.6, 12)
    expect(l.r2).toBeCloseTo(0.9589136490250694, 12)
  })

  it('slaat punten over die niet kunnen (y ≤ 0 bij exponentieel)', () => {
    const f = fitTrend([0, 1, 2, 3], [0, 1, 2.7, 7.4], t('exponential'))!
    expect(f.skipped).toBe(1)
    expect(f.n).toBe(3)
  })

  it('voortschrijdend gemiddelde over 3 punten', () => {
    const f = fitTrend([3, 1, 2, 4], [30, 10, 20, 40], t('movingAverage', { period: 3 }))!
    expect(f.points).toEqual([
      { x: 3, y: 20 },
      { x: 4, y: 30 },
    ])
    expect(f.r2).toBeNull()
  })
})

describe('terugrekenen', () => {
  it('rekent bij elk type een gemeten y terug naar x', () => {
    for (const [type, xs, ys] of [
      ['linear', x, y],
      ['exponential', x, y],
      ['expOffset', x, y],
      ['power', x2, y2],
      ['logarithmic', x2, y2],
      ['polynomial', x, y],
    ] as const) {
      const f = fitTrend([...xs], [...ys], t(type, { degree: 3 }))!
      const target = predict(f, xs[2]! + 0.5)
      expect(inverseTrend(f, target).x, type).toBeCloseTo(xs[2]! + 0.5, 6)
    }
  })

  it('gebruikt de abc-formule bij een kwadratische lijn en kiest de oplossing in het meetbereik', () => {
    const f = fitTrend(x, y, t('polynomial', { degree: 2 }))!
    const r = inverseTrend(f, 0.5)
    expect(r.roots).toHaveLength(2)
    expect(r.x).toBeGreaterThanOrEqual(0)
    expect(r.x).toBeLessThanOrEqual(7)
    expect(predict(f, r.x!)).toBeCloseTo(0.5, 10)
  })

  it('abc-formule: twee, één of geen oplossingen', () => {
    expect(abc(1, -3, 2)).toEqual([1, 2])
    expect(abc(1, 2, 1)).toEqual([-1])
    expect(abc(1, 0, 1)).toEqual([])
  })
})
