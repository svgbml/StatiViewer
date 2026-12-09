import { describe, expect, it } from 'vitest'
import { anova, chiSquare, stars, tCritical, tTestIndependent, tTestPaired } from './tests'

/** Referentiewaarden uit SciPy 1.18 (ttest_ind, ttest_rel, f_oneway, chi2_contingency zonder Yates, chisquare, t.ppf). */
const a = [5.1, 4.9, 5.6, 5.8, 6.0, 5.3]
const b = [6.2, 6.8, 5.9, 7.1, 6.5]
const c = [4.1, 4.6, 4.0, 4.9, 4.4, 4.2, 4.8]

function close(actual: number | undefined, expected: number, rel = 1e-8) {
  expect(actual).toBeDefined()
  expect(Math.abs(actual! - expected)).toBeLessThanOrEqual(rel * Math.max(Math.abs(expected), 1e-300))
}

describe('t-toets voor onafhankelijke groepen', () => {
  it('met gelijke varianties (Student) klopt met SciPy', () => {
    const r = tTestIndependent(a, b, false)!
    close(r.t, -3.882778463889681)
    close(r.df, 9)
    close(r.p, 0.003715628227056754, 1e-6)
  })

  it('zonder gelijke varianties (Welch) klopt met SciPy', () => {
    const r = tTestIndependent(a, b, true)!
    close(r.t, -3.8383250801535094)
    close(r.df, 8.184117370053427)
    close(r.p, 0.004750834368040175, 1e-6)
  })

  it('kan niet rekenen met minder dan twee waarden per groep', () => {
    expect(tTestIndependent([1], [2, 3], true)).toBeNull()
  })
})

describe('gepaarde t-toets', () => {
  it('klopt met SciPy', () => {
    const r = tTestPaired([12.1, 11.8, 13.0, 12.6, 12.9, 11.5], [12.8, 12.0, 13.9, 13.1, 13.2, 12.3])!
    close(r.t, -4.9488913327864354)
    close(r.df, 5)
    close(r.p, 0.004289037319247348, 1e-6)
  })

  it('kan niet rekenen als alle verschillen gelijk zijn', () => {
    expect(tTestPaired([1, 2, 3], [2, 3, 4])).toBeNull()
  })
})

describe('one-way ANOVA', () => {
  it('klopt met SciPy', () => {
    const r = anova([a, b, c])!
    close(r.F, 37.40727666384262)
    expect(r.dfBetween).toBe(2)
    expect(r.dfWithin).toBe(15)
    close(r.p, 1.481098987787913e-6, 1e-5)
  })

  it('heeft minstens twee groepen nodig', () => {
    expect(anova([a])).toBeNull()
  })
})

describe('chi-kwadraattoets', () => {
  it('kruistabel 3×2 klopt met SciPy', () => {
    const r = chiSquare([[20, 15], [30, 35], [10, 25]])!
    close(r.chi2, 5.934065934065934)
    expect(r.df).toBe(2)
    close(r.p, 0.05145575498731649, 1e-6)
  })

  it('kruistabel 2×2 zonder Yates-correctie klopt met SciPy', () => {
    const r = chiSquare([[12, 8], [5, 15]])!
    close(r.chi2, 5.012787723785166)
    close(r.p, 0.025160759200408785, 1e-6)
  })

  it('één kolom toetst tegen een gelijke verdeling (goodness of fit)', () => {
    const r = chiSquare([[18], [22], [30], [30]])!
    close(r.chi2, 4.32)
    expect(r.df).toBe(3)
    close(r.p, 0.22891886433610517, 1e-6)
  })

  it('meldt verwachte aantallen onder 5', () => {
    expect(chiSquare([[2, 3], [4, 1]])!.lowExpected).toBe(true)
    expect(chiSquare([[20, 15], [30, 35], [10, 25]])!.lowExpected).toBe(false)
  })
})

describe('t-waarde voor een 95%-betrouwbaarheidsinterval', () => {
  it.each([
    [2, 4.302652729749462],
    [5, 2.5705818356363146],
    [30, 2.0422724563012378],
    // De inverse t-verdeling van jStat is benaderend: tot ongeveer 2·10⁻⁸ relatief, ruim genoeg voor een interval.
  ])('df = %d klopt met SciPy', (df, t) => close(tCritical(df), t, 1e-7))
})

describe('sterretjes', () => {
  it.each([
    [0.0004, '***'],
    [0.004, '**'],
    [0.04, '*'],
    [0.05, 'ns'],
    [0.2, 'ns'],
  ])('p = %f geeft %s', (p, s) => expect(stars(p)).toBe(s))
})
