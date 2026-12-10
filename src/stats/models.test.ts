import { describe, expect, it } from 'vitest'
import { bootstrap, kaplanMeier, logRank, logisticRegression, multipleRegression, nonlinearFit, rng } from './models'

// Verwachte waarden uit statsmodels 0.15.0 (OLS, Logit, SurvfuncRight, survdiff) en SciPy 1.18.1 (curve_fit).

describe('meervoudige lineaire regressie', () => {
  it('zoals statsmodels OLS', () => {
    const x1 = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
    const x2 = [2.1, 1.9, 3.5, 3.0, 4.8, 4.1, 6.2, 5.9, 7.5, 7.0]
    const y = [3.2, 4.1, 6.3, 6.8, 9.4, 9.1, 12.5, 12.2, 15.8, 15.1]
    const r = multipleRegression(x1.map((v, i) => [v, x2[i]!]), y, ['x1', 'x2'])!
    const est = [0.1352200279894209, 0.6012906235422162, 1.3060177266366066]
    const se = [0.3101344706926661, 0.12415199059929337, 0.18789222411236933]
    const p = [0.6759634327267672, 0.00187090727301405, 0.00022101808926106083]
    r.coefficients.forEach((c, i) => {
      expect(c.estimate).toBeCloseTo(est[i]!, 10)
      expect(c.se).toBeCloseTo(se[i]!, 10)
      expect(c.p).toBeCloseTo(p[i]!, 9)
    })
    expect(r.coefficients[1]!.ci[0]).toBeCloseTo(0.30771781568760775, 8)
    expect(r.r2).toBeCloseTo(0.995568119496463, 12)
    expect(r.adjR2).toBeCloseTo(0.9943018679240238, 12)
    expect(r.F).toBeCloseTo(786.2324842595929, 7)
    expect(r.pF).toBeCloseTo(5.795062805439817e-9, 12)
    expect(r.s).toBeCloseTo(0.33178067276601264, 12)
  })

  it('null bij te weinig rijen of samenhangende kolommen', () => {
    expect(multipleRegression([[1, 2], [2, 3]], [1, 2], ['a', 'b'])).toBeNull()
    expect(multipleRegression([[1, 2], [2, 4], [3, 6], [4, 8]], [1, 2, 4, 3], ['a', 'b'])).toBeNull()
  })
})

describe('niet-lineaire regressie', () => {
  it('a·exp(−b·x) + c zoals scipy curve_fit', () => {
    const x = [0, 1, 2, 3, 4, 5, 6, 8, 10]
    const y = [10.1, 6.2, 3.9, 2.6, 1.9, 1.4, 1.2, 1.05, 1.0]
    const r = nonlinearFit((v, p) => p[0]! * Math.exp(-p[1]! * v) + p[2]!, x, y, [1, 1, 1], ['a', 'b', 'c'])!
    expect(r.converged).toBe(true)
    const est = [9.19969325370285, 0.5635829761496222, 0.919534760626645]
    const se = [0.0467377406840348, 0.006908359900940977, 0.027611260017317868]
    r.coefficients.forEach((c, i) => {
      expect(c.estimate).toBeCloseTo(est[i]!, 6)
      expect(c.se).toBeCloseTo(se[i]!, 6)
    })
    expect(r.sse).toBeCloseTo(0.01173617993506368, 10)
    expect(r.coefficients[1]!.ci[1]).toBeCloseTo(0.5804871238632094, 6)
  })
})

describe('logistische regressie', () => {
  it('zoals statsmodels Logit', () => {
    const dose = [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8]
    const sex = dose.map((_, i) => i % 2)
    const y = [0, 0, 0, 0, 0, 1, 0, 1, 1, 0, 1, 1, 1, 1, 1, 1]
    const r = logisticRegression(dose.map((d, i) => [d, sex[i]!]), y, ['dosis', 'geslacht'])!
    expect(r.converged).toBe(true)
    const est = [-5.726468686744131, 1.2725485970542512, 1.2917370262347259]
    const se = [2.97736341368196, 0.6117117996170882, 1.7092253992757795]
    const p = [0.05443793164432843, 0.03749734444821441, 0.4498026326103495]
    r.coefficients.forEach((c, i) => {
      expect(c.estimate).toBeCloseTo(est[i]!, 7)
      expect(c.se).toBeCloseTo(se[i]!, 6)
      expect(c.p).toBeCloseTo(p[i]!, 7)
    })
    expect(r.llf).toBeCloseTo(-4.997774523020665, 9)
    expect(r.llnull).toBeCloseTo(-10.965027316430653, 9)
    expect(r.pseudoR2).toBeCloseTo(0.5442077453348703, 9)
    expect(r.pLr).toBeCloseTo(0.0025612680952981836, 9)
    expect(r.coefficients[1]!.orCi[1]).toBeCloseTo(11.83997707501243, 5)
    expect(r.separation).toBe(false)
  })

  it('merkt perfecte scheiding op', () => {
    const r = logisticRegression([[1], [2], [3], [4], [5], [6]], [0, 0, 0, 1, 1, 1], ['x'])
    expect(r?.separation ?? true).toBe(true)
  })
})

describe('Kaplan-Meier en log-rank', () => {
  const tA = [5, 8, 8, 12, 15, 20, 22, 30, 30, 35]
  const eA = [1, 1, 0, 1, 1, 0, 1, 1, 0, 1]
  const tB = [10, 14, 18, 25, 28, 33, 40, 45, 50, 52]
  const eB = [1, 0, 1, 1, 0, 1, 1, 0, 1, 0]
  it('overleving en Greenwood zoals SurvfuncRight', () => {
    const r = kaplanMeier(tA, eA)!
    const ev = r.steps.filter((s) => s.events > 0)
    expect(ev.map((s) => s.time)).toEqual([5, 8, 12, 15, 22, 30, 35])
    const S = [0.9, 0.8, 0.6857142857142857, 0.5714285714285715, 0.42857142857142866, 0.2857142857142858, 0]
    const se = [0.09486832980505137, 0.12649110640673517, 0.1514940174323206, 0.163774715491746, 0.17433756338159287, 0.16466238982811685]
    ev.forEach((s, i) => expect(s.survival).toBeCloseTo(S[i]!, 12))
    se.forEach((v, i) => expect(ev[i]!.se).toBeCloseTo(v, 12))
    expect(r.median).toBe(22)
    // log-BI: S·exp(±1,96·se/S)
    expect(ev[0]!.ci[0]).toBeCloseTo(0.9 * Math.exp((-1.959963984540054 * 0.09486832980505137) / 0.9), 12)
  })
  it('log-ranktoets met twee en drie groepen zoals survdiff', () => {
    const two = logRank([{ time: tA, event: eA }, { time: tB, event: eB }])!
    expect(two.chi2).toBeCloseTo(3.5816505536592076, 10)
    expect(two.p).toBeCloseTo(0.05842107726465395, 10)
    const three = logRank([{ time: tA, event: eA }, { time: tB, event: eB }, { time: [3, 4, 6, 9, 9, 11], event: [1, 1, 1, 0, 1, 1] }])!
    expect(three.chi2).toBeCloseTo(17.714866282136867, 9)
    expect(three.p).toBeCloseTo(0.00014231991084201479, 10)
  })
})

describe('bootstrap', () => {
  it('is voorspelbaar met dezelfde seed', () => {
    const a = rng(7)
    const b = rng(7)
    expect([a(), a(), a()]).toEqual([b(), b(), b()])
    const v = [4.1, 5.2, 3.9, 6.1, 5.5, 4.8, 5.0, 4.4, 5.9, 6.3]
    const m = (s: number[][]) => s[0]!.reduce((x, y) => x + y, 0) / s[0]!.length
    expect(bootstrap([v], m, 500, 3)).toEqual(bootstrap([v], m, 500, 3))
  })
  it('percentiel en BCa zoals scipy.stats.bootstrap op dezelfde trekkingen', () => {
    // Referentie: de 2000 trekkingen uit deze functie in scipy 1.18.1 _bca_interval en stats.quantile gestopt.
    const a = [4.1, 5.2, 3.9, 6.1, 5.5, 4.8, 5.0, 4.4, 5.9, 6.3, 9.8]
    const b = [3.1, 3.8, 4.0, 2.9, 3.5, 4.4, 3.3]
    const mean = (v: number[]) => v.reduce((x, y) => x + y, 0) / v.length
    const r = bootstrap([a, b], (s) => mean(s[0]!) - mean(s[1]!), 2000, 1)!
    expect(r.percentile[0]).toBeCloseTo(1.0869480519480514, 12)
    expect(r.percentile[1]).toBeCloseTo(3.0767207792207794, 12)
    expect(r.bca[0]).toBeCloseTo(1.1857142857142857, 12)
    expect(r.bca[1]).toBeCloseTo(3.360628171594451, 12)
    expect(r.se).toBeCloseTo(0.50835506323468, 12)
  })
})
