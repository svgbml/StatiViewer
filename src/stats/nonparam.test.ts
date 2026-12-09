import { describe, expect, it } from 'vitest'

import { kruskal, levene, mannWhitney, pearson, shapiroWilk, spearman, tukeyHsd, wilcoxon } from './nonparam'

// Verwachte waarden uit SciPy 1.18.1 met NumPy 2.5.3 (scratch: ref_np.py), standaardinstellingen.
const a = [4.2, 4.8, 5.1, 3.9, 4.5, 5.0, 4.7]
const b = [5.6, 6.1, 5.8, 6.4, 5.2, 5.9]
const c = [4.9, 5.3, 5.5, 5.0, 5.7, 5.1]

describe('Shapiro-Wilk', () => {
  it('rekent W en p zoals scipy.stats.shapiro', () => {
    const r = shapiroWilk(a)!
    expect(r.W).toBeCloseTo(0.951803992941911, 6)
    expect(r.p).toBeCloseTo(0.7460886225913945, 4)
    const big = shapiroWilk([2.1, 2.5, 2.2, 2.9, 3.1, 2.4, 2.6, 2.8, 2.0, 3.5, 2.7, 2.3, 4.8])!
    expect(big.W).toBeCloseTo(0.8283654236773887, 6)
    expect(big.p).toBeCloseTo(0.015110761336187939, 4)
    const three = shapiroWilk([1, 2, 4])!
    expect(three.W).toBeCloseTo(0.9642857142857144, 6)
    expect(three.p).toBeCloseTo(0.6368868450289701, 4)
    const five = shapiroWilk([1.1, 2.3, 2.9, 3.4, 7.0])!
    expect(five.W).toBeCloseTo(0.8902021470426973, 6)
    expect(five.p).toBeCloseTo(0.35812068474806397, 4)
  })
  it('weigert minder dan drie of gelijke waarden', () => {
    expect(shapiroWilk([1, 2])).toBeNull()
    expect(shapiroWilk([3, 3, 3, 3])).toBeNull()
  })
})

describe('Levene (mediaan)', () => {
  it('zoals scipy.stats.levene', () => {
    const r = levene([a, b, c])!
    expect(r.W).toBeCloseTo(0.18686385384949925, 8)
    expect(r.p).toBeCloseTo(0.8313412885868896, 8)
  })
})

describe('Mann-Whitney U', () => {
  it('exact bij kleine groepen zonder gelijke waarden', () => {
    const r = mannWhitney(a, b)!
    expect(r.exact).toBe(true)
    expect(r.statistic).toBe(0)
    expect(r.p).toBeCloseTo(0.0011655011655011655, 10)
  })
  it('normale benadering met continuïteitscorrectie bij gelijke waarden', () => {
    const r = mannWhitney([1, 2, 2, 3, 4, 5, 6, 7, 8, 9, 10], [3, 4, 4, 5, 6, 8, 9, 11, 12, 13])!
    expect(r.exact).toBe(false)
    expect(r.statistic).toBe(34.5)
    expect(r.p).toBeCloseTo(0.15766967323490688, 8)
  })
})

describe('Wilcoxon', () => {
  it('exact zonder gelijke waarden', () => {
    const r = wilcoxon([12.1, 11.4, 13.0, 12.6, 11.9, 12.8, 13.4, 12.2], [11.6, 11.5, 12.1, 12.0, 11.2, 12.9, 12.5, 11.8])!
    expect(r.statistic).toBe(3)
    expect(r.p).toBeCloseTo(0.0390625, 10)
  })
  it('exact over alle tekenwisselingen bij gelijke waarden', () => {
    const r = wilcoxon([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], [0, 1, 2, 2, 6, 4, 9, 6, 7, 11])!
    expect(r.statistic).toBe(14)
    expect(r.p).toBeCloseTo(0.216796875, 10)
  })
})

describe('Kruskal-Wallis', () => {
  it('zoals scipy.stats.kruskal', () => {
    const r = kruskal([a, b, c])!
    expect(r.statistic).toBeCloseTo(13.031885513432083, 8)
    expect(r.p).toBeCloseTo(0.0014796602820405607, 8)
  })
})

describe('Tukey HSD', () => {
  it('p-waarden en intervallen zoals scipy.stats.tukey_hsd', () => {
    const r = tukeyHsd([a, b, c])!
    const [ab, ac, bc] = r.pairs
    expect(ab!.p).toBeCloseTo(9.848010197233137e-5, 5)
    expect(ac!.p).toBeCloseTo(0.022444600841734608, 4)
    expect(bc!.p).toBeCloseTo(0.0497564972008363, 4)
    expect(ab!.lo).toBeCloseTo(-1.7948953347510033, 3)
    expect(ab!.hi).toBeCloseTo(-0.6717713319156619, 3)
    expect(bc!.lo).toBeCloseTo(0.0005729035941689498, 3)
  })
})

describe('Correlatie', () => {
  it('Pearson', () => {
    const r = pearson([0, 1, 2, 3, 4, 5], [0.02, 0.21, 0.39, 0.62, 0.79, 1.05])!
    expect(r.r).toBeCloseTo(0.9983968482926259, 10)
    expect(r.p).toBeCloseTo(3.8530829688725494e-6, 10)
  })
  it('Spearman, ook met gelijke waarden', () => {
    const r = spearman([1, 2, 3, 4, 5, 6, 7], [2, 1, 4, 3, 7, 5, 6])!
    expect(r.r).toBeCloseTo(0.8214285714285715, 10)
    expect(r.p).toBeCloseTo(0.0234488083456915, 8)
    const t = spearman([1, 2, 2, 3, 4], [1, 3, 2, 2, 5])!
    expect(t.r).toBeCloseTo(0.7631578947368421, 10)
    expect(t.p).toBeCloseTo(0.13333911953180624, 8)
  })
})
