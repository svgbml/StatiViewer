import { describe, expect, it } from 'vitest'
import { deming, lackOfFit, linearRange, mandel, passingBablok, tostPaired, weightedBackCalc, weightedRegression } from './methodcomp'

// Verwachte waarden uit SciPy (f.sf), NumPy (polyfit, SVD), NumPy (polyfit) en statsmodels (WLS, ttost_paired); scratch: ref045.py.
const BRADFORD_X = [0, 100, 200, 300, 400, 500, 600, 700, 800, 900, 1000]
const BRADFORD_Y = [0.002, 0.121, 0.233, 0.336, 0.43, 0.515, 0.59, 0.657, 0.716, 0.768, 0.812]
const XM = [4.1, 5.3, 6.0, 7.9, 8.4, 10.2, 11.5, 12.0, 14.8, 16.1]
const YM = [4.3, 5.0, 6.4, 8.3, 8.1, 10.9, 11.2, 12.9, 15.6, 16.0]

describe('past een rechte lijn? (v0.45.0)', () => {
  it('Mandel-toets: een afbuigende Bradford-reeks', () => {
    const m = mandel(BRADFORD_X, BRADFORD_Y)!
    expect(m.f).toBeCloseTo(11052.961342, 2)
    expect(m.p).toBeLessThan(1e-10)
    // Buigt overal af: geen recht stuk van vier punten of meer.
    expect(linearRange(BRADFORD_X, BRADFORD_Y)).toBeNull()
  })

  it('stelt een lineair bereik voor als de reeks pas later afbuigt', () => {
    const y = [0.003, 0.101, 0.199, 0.302, 0.398, 0.497, 0.58, 0.645, 0.69, 0.722, 0.741]
    expect(mandel(BRADFORD_X, y)!.f).toBeCloseTo(83.759918, 4)
    expect(linearRange(BRADFORD_X, y)).toEqual({ range: [0, 600], dropped: 4 })
  })

  it('lack-of-fit met drievouden', () => {
    const x = [1, 1, 1, 2, 2, 2, 4, 4, 4, 6, 6, 6, 8, 8, 8]
    const y = [0.11, 0.1, 0.12, 0.21, 0.2, 0.22, 0.41, 0.4, 0.42, 0.58, 0.6, 0.59, 0.75, 0.76, 0.74]
    const r = lackOfFit(x, y)!
    expect(r.f).toBeCloseTo(5.95122, 4)
    expect(r.p).toBeCloseTo(0.01350865, 6)
    expect(lackOfFit([1, 2, 3], [1, 2, 3])).toBeNull()
  })
})

describe('gewogen regressie zoals statsmodels WLS', () => {
  const x = [0.5, 1, 2, 5, 10, 20, 50]
  const y = [0.052, 0.098, 0.205, 0.49, 1.02, 1.97, 5.1]
  it('1/x en 1/x²', () => {
    const a = weightedRegression(x, y, '1/x')!
    expect(a.intercept).toBeCloseTo(-0.0005196, 7)
    expect(a.slope).toBeCloseTo(0.10100155, 8)
    expect(a.interceptSe).toBeCloseTo(0.00385927, 8)
    expect(a.slopeSe).toBeCloseTo(0.00080703, 8)
    expect(a.r2).toBeCloseTo(0.99968088, 8)
    const b = weightedRegression(x, y, '1/x2')!
    expect(b.intercept).toBeCloseTo(0.00134374, 8)
    expect(b.slope).toBeCloseTo(0.09997139, 8)
    expect(b.slopeSe).toBeCloseTo(0.00122277, 8)
    expect(b.r2).toBeCloseTo(0.99925255, 8)
    expect(weightedBackCalc(b, '1/x2', 0.5).x).toBeCloseTo((0.5 - 0.00134374) / 0.09997139, 5)
    // De blanco (x = 0) valt weg.
    expect(weightedRegression([0, ...x], [0.001, ...y], '1/x')!.dropped).toBe(1)
  })
})

describe('methodevergelijking', () => {
  it('Deming met λ = 1 is orthogonale regressie (SVD; scipy.odr geeft 1,033307)', () => {
    const d = deming(XM, YM)!
    expect(d.slope).toBeCloseTo(1.0333062678834806, 12)
    expect(d.intercept).toBeCloseTo(-0.0807393597179189, 12)
    expect(d.slopeCi![0]).toBeLessThan(1)
    expect(d.slopeCi![1]).toBeGreaterThan(1)
    expect(deming(XM, YM, 2)!.slope).toBeCloseTo(1.03115416750674, 12)
  })

  it('Passing-Bablok volgens het artikel van 1983', () => {
    const p = passingBablok(XM, YM)!
    expect(p.slope).toBeCloseTo(1.04347826, 8)
    expect(p.intercept).toBeCloseTo(0.03913043, 8)
    expect(p.slopeCi[0]).toBeCloseTo(0.93902439, 8)
    expect(p.slopeCi[1]).toBeCloseTo(1.11578947, 8)
  })

  it('TOST zoals statsmodels ttost_paired', () => {
    const r = tostPaired(XM, YM, 0.5)!
    expect(r.p).toBeCloseTo(0.05770828, 7)
    expect(r.tLow).toBeCloseTo(4.95911427, 7)
    expect(r.pLow).toBeCloseTo(0.00039074, 7)
    expect(r.tHigh).toBeCloseTo(-1.7423915, 7)
    expect(r.equivalent).toBe(false)
    expect(tostPaired(XM, YM, 1)!.equivalent).toBe(true)
  })
})
