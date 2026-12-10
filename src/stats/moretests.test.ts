import { describe, expect, it } from 'vitest'
import { classResults, goodnessOfFit, hardyWeinberg, mad, parseRatio, permutationTest, uncertaintyBudget } from './moretests'

// Verwachte waarden uit SciPy (chisquare, permutation_test, median_abs_deviation, f_oneway); scratch: ref046.py.
describe('verwachte verhoudingen en Hardy-Weinberg', () => {
  it('Mendels erwten: 9:3:3:1', () => {
    expect(parseRatio('9:3:3:1')).toEqual([9, 3, 3, 1])
    expect(parseRatio('1 : 2,5')).toEqual([1, 2.5])
    expect(parseRatio('3')).toBeNull()
    const r = goodnessOfFit([315, 108, 101, 32], [9, 3, 3, 1])!
    expect(r.chi2).toBeCloseTo(0.4700239808153477, 12)
    expect(r.p).toBeCloseTo(0.925425895103616, 10)
    expect(r.df).toBe(3)
    expect(goodnessOfFit([705, 224], [3, 1])!.p).toBeCloseTo(0.5319092473839089, 10)
    expect(goodnessOfFit([1, 2, 3], [1, 1])).toBeNull()
  })

  it('Hardy-Weinberg met df = 1', () => {
    const r = hardyWeinberg(298, 489, 213)!
    expect(r.alleleP).toBeCloseTo(0.5425, 12)
    expect(r.chi2).toBeCloseTo(0.22148958764658605, 10)
    expect(r.p).toBeCloseTo(0.6379072637822243, 10)
    expect(hardyWeinberg(10, 0, 0)).toBeNull()
  })
})

describe('permutatietoets', () => {
  const a = [12.1, 14.3, 13.8, 15.2, 12.9, 14.7]
  const b = [11.2, 12.0, 13.1, 11.8, 12.5, 11.4, 12.2]
  it('exact, zoals scipy.stats.permutation_test', () => {
    const r = permutationTest(a, b)!
    expect(r.exact).toBe(true)
    expect(r.permutations).toBe(1716)
    expect(r.diff).toBeCloseTo(1.8047619047619072, 12)
    expect(r.p).toBeCloseTo(0.009324009324009324, 12)
    expect(permutationTest([5.1, 4.8, 6.0, 5.5], [5.0, 4.9, 5.2, 5.3, 4.7])!.p).toBeCloseTo(0.30158730158730157, 12)
  })
  it('met willekeurige verdelingen bij veel waarden: dicht bij exact en steeds hetzelfde', () => {
    const r = permutationTest(a, b, 100)!
    expect(r.exact).toBe(false)
    expect(r.p).toBeGreaterThan(0.006)
    expect(r.p).toBeLessThan(0.0125)
    expect(permutationTest(a, b, 100)!.p).toBe(r.p)
  })
})

describe('robuuste maten, budget en klasresultaten', () => {
  it('geschaalde MAD', () => {
    expect(mad([2.1, 2.4, 2.2, 2.3, 9.0, 2.2, 2.5, 2.0])).toBeCloseTo(0.22239033277584017, 12)
  })

  it('onzekerheidsbudget voor c = m / (M · V)', () => {
    const r = uncertaintyBudget((v) => v.m! / (v.M! * v.V!), [
      { name: 'm', x: 0.5, u: 0.0005 },
      { name: 'M', x: 58.44, u: 0.01 },
      { name: 'V', x: 0.1, u: 0.0008 },
    ])!
    const c = 0.5 / (58.44 * 0.1)
    expect(r.y).toBeCloseTo(c, 12)
    // Relatief: u_c/c = √((0,0005/0,5)² + (0,01/58,44)² + (0,0008/0,1)²).
    expect(r.u / c).toBeCloseTo(Math.hypot(0.001, 0.01 / 58.44, 0.008), 8)
    expect(r.rows.map((x) => x.name)).toEqual(['V', 'm', 'M'])
    expect(r.rows[0]!.share).toBeCloseTo(0.008 ** 2 / (0.001 ** 2 + (0.01 / 58.44) ** 2 + 0.008 ** 2), 6)
  })

  it('klasresultaten (ISO 5725-2) zoals f_oneway', () => {
    const r = classResults([[10.1, 10.3, 10.2], [10.6, 10.8], [9.9, 10.0, 10.1, 9.8], [10.4, 10.5, 10.3]])!
    expect(r.grand).toBeCloseTo(10.3125, 12)
    expect(r.sdMeans).toBeCloseTo(0.3172144385112381, 12)
    expect(r.ci[0]).toBeCloseTo(9.807741041088633, 10)
    expect(r.anova!.F).toBeCloseTo(20.363636363636413, 9)
    expect(r.anova!.p).toBeCloseTo(0.00042135233564366835, 10)
    expect(r.anova!.sr).toBeCloseTo(0.1172603939955857, 12)
    expect(r.anova!.sL).toBeCloseTo(0.3007067147602243, 12)
    expect(r.anova!.sR).toBeCloseTo(0.32276079114707673, 12)
    // Eén resultaat per groep: alleen het gemiddelde en de spreiding tussen groepen.
    expect(classResults([[5], [6], [7]])!.anova).toBeNull()
  })
})

describe('in de toets (chi-kwadraat met verwachte verhouding)', async () => {
  const { datasetFromRows } = await import('../data/dataset')
  const { newTest, runTest, DUTCH_TEST } = await import('./testOut')
  const { testSteps } = await import('../learn/steps')
  const ds = datasetFromRows('Erwten', [['Fenotype', 'Aantal'], ['rond geel', '315'], ['rond groen', '108'], ['hoekig geel', '101'], ['hoekig groen', '32']], true)
  const t = { ...newTest(ds, 'chisq', 'T'), series: [`c:${ds.columns[1]!.id}`] }
  it('9:3:3:1, ook in de rekenstappen', () => {
    const r = runTest(ds, { ...t, expected: '9:3:3:1' }, 'nl', DUTCH_TEST)!
    expect(r.p).toBeCloseTo(0.925425895103616, 10)
    expect(r.sentence).toContain('9:3:3:1')
    expect(testSteps(ds, { ...t, expected: '9:3:3:1' }, 'nl')!.p).toBe(r.p)
    // Zonder verhouding: gelijke verdeling, zoals eerst.
    expect(runTest(ds, t, 'nl', DUTCH_TEST)!.p).toBeLessThan(1e-10)
  })
  it('Hardy-Weinberg', () => {
    const hw = datasetFromRows('MN', [['Genotype', 'Aantal'], ['MM', '298'], ['MN', '489'], ['NN', '213']], true)
    const r = runTest(hw, { ...newTest(hw, 'chisq', 'T'), series: [`c:${hw.columns[1]!.id}`], expected: 'hw' }, 'nl', DUTCH_TEST)!
    expect(r.p).toBeCloseTo(0.6379072637822243, 10)
    expect(r.sentence).toContain('Hardy-Weinberg')
  })
})
