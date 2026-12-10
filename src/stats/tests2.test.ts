import { describe, expect, it } from 'vitest'
import { blandAltman, compareSlopes, fisherExact, rmAnova, twoWayAnova } from './tests2'

// Verwachte waarden uit statsmodels 0.15.0 (anova_lm(ols(...), typ=2)), pingouin 0.7.0 (rm_anova met
// correction=True en effsize='np2') en SciPy 1.18.1 (fisher_exact, linregress, t.ppf).

describe('twee-weg ANOVA', () => {
  it('ongelijke groepen, Type II zoals statsmodels', () => {
    const A = ['L', 'L', 'L', 'L', 'L', 'L', 'D', 'D', 'D', 'D', 'D', 'D', 'D']
    const B = ['x', 'x', 'x', 'y', 'y', 'y', 'x', 'x', 'x', 'y', 'y', 'y', 'y']
    const y = [5.1, 4.9, 5.6, 6.2, 6.8, 6.5, 4.1, 4.6, 4.0, 5.0, 5.3, 4.8, 5.6]
    const r = twoWayAnova(y, A, B)!
    expect(r.interaction).toBe(true)
    const [a, b, ab, e] = r.rows
    expect(a!.ss).toBeCloseTo(4.308587, 5)
    expect(a!.F).toBeCloseTo(38.235615, 4)
    expect(a!.p).toBeCloseTo(0.000162, 6)
    expect(b!.F).toBeCloseTo(35.07468, 4)
    expect(ab!.F).toBeCloseTo(0.911586, 5)
    expect(ab!.p).toBeCloseTo(0.364634, 5)
    expect(e!.ss).toBeCloseTo(1.014167, 5)
    expect(e!.df).toBe(9)
  })

  it('zonder interactie bij één meting per cel, en null als een combinatie ontbreekt', () => {
    const r = twoWayAnova([1, 2, 3, 4.5], ['a', 'a', 'b', 'b'], ['x', 'y', 'x', 'y'])!
    expect(r.interaction).toBe(false) // additief model, df fout = 4 − 1 − 1 − 1 = 1
    expect(r.rows.map((x) => x.df)).toEqual([1, 1, 1])
    expect(twoWayAnova([1, 2, 3], ['a', 'a', 'b'], ['x', 'y', 'x'])).toBeNull()
    const s = twoWayAnova([1, 2, 3, 4.5, 5, 6.5], ['a', 'a', 'a', 'b', 'b', 'b'], ['x', 'y', 'z', 'x', 'y', 'z'])!
    expect(s.interaction).toBe(false)
    expect(s.rows.map((x) => x.df)).toEqual([1, 2, 2])
  })
})

describe('ANOVA met herhaalde metingen', () => {
  it('F, partiële η² en Greenhouse-Geisser zoals pingouin', () => {
    const d = [[10, 12, 15], [9, 11, 13], [11, 14, 14], [8, 9, 12], [10, 13, 16], [12, 12, 15]]
    const r = rmAnova(d)!
    expect(r.F).toBeCloseTo(37.380952, 5)
    expect([r.df1, r.df2]).toEqual([2, 10])
    expect(r.p).toBeCloseTo(0.000023, 6)
    expect(r.np2).toBeCloseTo(0.882022, 5)
    expect(r.epsilon).toBeCloseTo(0.997738, 5)
  })
})

describe('hellingen vergelijken (ANCOVA)', () => {
  it('interactie en groep zoals statsmodels', () => {
    const x = [0, 1, 2, 3, 4, 5]
    const r = compareSlopes([
      { x, y: [0.02, 0.21, 0.39, 0.62, 0.79, 1.01] },
      { x, y: [0.01, 0.25, 0.47, 0.7, 0.95, 1.18] },
    ])!
    expect(r.F).toBeCloseTo(83.704745, 3)
    expect(r.df2).toBe(8)
    expect(r.p).toBeCloseTo(1.642093e-5, 9)
    expect(r.Fi).toBeCloseTo(16.323496, 4)
    expect(r.pi).toBeCloseTo(2.927567e-3, 8)
  })
})

describe("Fisher's exact test", () => {
  it('tweezijdig zoals scipy.stats.fisher_exact', () => {
    const a = fisherExact([[8, 2], [1, 5]])!
    expect(a.p).toBeCloseTo(0.034965034965034975, 12)
    expect(a.oddsRatio).toBe(20)
    const b = fisherExact([[3, 7], [9, 2]])!
    expect(b.p).toBeCloseTo(0.02997312285237981, 12)
    expect(b.oddsRatio).toBeCloseTo(0.09523809523809523, 12)
  })
})

describe('Bland-Altman', () => {
  it('bias, grenzen van overeenstemming en proportionele bias', () => {
    const a = [10.2, 12.5, 9.8, 15.1, 11.3, 13.7, 8.9, 14.2]
    const b = [10.0, 12.9, 9.5, 15.6, 11.0, 14.3, 8.7, 14.9]
    const r = blandAltman(a, b)!
    expect(r.bias).toBeCloseTo(-0.15, 12)
    expect(r.sd).toBeCloseTo(0.43752550946038793, 12)
    expect(r.biasCi[0]).toBeCloseTo(-0.5157804796555825, 8)
    expect(r.lower).toBeCloseTo(-1.0075499985423604, 3)
    expect(r.upper).toBeCloseTo(0.7075499985423602, 3)
    expect(r.lowerCi[0]).toBeCloseTo(-1.6411003737227432, 3)
    expect(r.trend.slope).toBeCloseTo(-0.16253435385206444, 10)
    expect(r.trend.p).toBeCloseTo(0.001531362407952773, 8)
  })
})
