import { describe, expect, it } from 'vitest'
import { adjustP, chiEffect, cohenD, cohenDz, correlationEffect, differenceCi, effectSize, epsilonSquared, etaSquared, meanCi, nctCdf, power, rankBiserial, sampleSize } from './effect'

// Verwachte waarden uit SciPy 1.18.1 en statsmodels 0.15.0:
// stats.nct.cdf, TTestIndPower/TTestPower (power en solve_power), multipletests(method='holm'/'bonferroni'),
// ttest_ind(...).confidence_interval(), stats.t.interval, pearsonr(...).confidence_interval(),
// mannwhitneyu (U₁), kruskal, chi2_contingency(correction=False).

const a = [5.1, 4.9, 5.6, 5.8, 6.0, 5.4]
const b = [4.2, 4.8, 4.4, 4.9, 4.1, 4.6, 4.3]

describe('effectgroottes', () => {
  it("Cohen's d met de gepoolde SD en d_z bij paren", () => {
    expect(cohenD(a, b)!.value).toBeCloseTo(2.7625946540628, 10)
    expect(cohenD(a, b)!.size).toBe('large')
    expect(cohenDz([1.2, 0.8, 1.5, -0.3, 0.9, 1.1])!.value).toBeCloseTo(1.3937462952891335, 10)
  })

  it('η², ε², rangbiseriële correlatie en Cramérs V', () => {
    const g = [[4.2, 4.8, 4.4, 4.9], [5.1, 5.5, 5.0, 5.9], [6.1, 6.4, 5.8, 6.6]]
    expect(etaSquared(g)!.value).toBeCloseTo(0.8191502694573249, 10)
    // H uit scipy.stats.kruskal: ε² = H/(n − 1) = 0,842657…
    expect(epsilonSquared(0.842657342657343 * 11, 12).value).toBeCloseTo(0.842657342657343, 12)
    expect(rankBiserial(41.5, 6, 7).value).toBeCloseTo(0.9761904761904763, 12)
    expect(chiEffect(4.6, 38, 2, 2).kind).toBe('V')
    // χ² van [[12, 5], [7, 14]] zonder Yates: V = 0,37048
    const chi2 = 0.3704792868174742 ** 2 * 38
    expect(chiEffect(chi2, 38, 2, 2).value).toBeCloseTo(0.3704792868174742, 12)
    expect(chiEffect(chi2, 38, 2, 2).size).toBe('medium')
  })

  it('grenzen van Cohen', () => {
    expect(['d', 'd', 'd', 'd'].map((k, i) => effectSize(k as 'd', [0.1, 0.3, 0.6, 1][i]!))).toEqual(['negligible', 'small', 'medium', 'large'])
    expect(effectSize('eta2', 0.07)).toBe('medium')
    expect(effectSize('r', -0.55)).toBe('large')
  })
})

describe('betrouwbaarheidsintervallen', () => {
  it('van een gemiddelde en van een verschil (Welch en Student)', () => {
    const m = meanCi(a)!
    expect(m[0]).toBeCloseTo(5.028074545960438, 8)
    expect(m[1]).toBeCloseTo(5.905258787372894, 8)
    const w = differenceCi(a, b, true)!
    expect(w[0]).toBeCloseTo(0.5300666470045643, 8)
    expect(w[1]).toBeCloseTo(1.4604095434716244, 8)
    const s = differenceCi(a, b, false)!
    expect(s[0]).toBeCloseTo(0.5541006033604399, 8)
    expect(s[1]).toBeCloseTo(1.4363755871157489, 8)
  })

  it('van een correlatie via Fisher z', () => {
    const e = correlationEffect(0.9992630925660191, 8)
    expect(e.ci![0]).toBeCloseTo(0.995753923777439, 10)
    expect(e.ci![1]).toBeCloseTo(0.9998722951334068, 10)
  })
})

describe('meerdere toetsen', () => {
  it('Holm en Bonferroni zoals statsmodels', () => {
    const p = [0.01, 0.04, 0.03, 0.2, 0.005]
    adjustP(p, 'holm').forEach((v, i) => expect(v).toBeCloseTo([0.04, 0.09, 0.09, 0.2, 0.025][i]!, 12))
    adjustP(p, 'bonferroni').forEach((v, i) => expect(v).toBeCloseTo([0.05, 0.2, 0.15, 1, 0.025][i]!, 12))
  })
})

describe('power en steekproefgrootte', () => {
  it('niet-centrale t zoals scipy.stats.nct', () => {
    expect(nctCdf(2.1, 10, 1.5)).toBeCloseTo(0.6897680934422801, 8)
    expect(nctCdf(-1.3, 7, 0.8)).toBeCloseTo(0.02563090027570698, 8)
    expect(nctCdf(3.0, 40, 3.2)).toBeCloseTo(0.4176217746639489, 8)
  })

  it('power en n zoals TTestIndPower en TTestPower', () => {
    expect(power('two', 0.5, 20)).toBeCloseTo(0.3379390289250411, 8)
    expect(power('paired', 0.6, 15)).toBeCloseTo(0.580427108882411, 8)
    // solve_power geeft 63,77 en 23,79: afgerond naar boven 64 en 24.
    expect(sampleSize('two', 0.5)).toBe(64)
    expect(sampleSize('paired', 0.6)).toBe(24)
    expect(sampleSize('correlation', 0.3)).toBe(85)
  })
})
