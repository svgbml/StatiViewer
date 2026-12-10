import { describe, expect, it } from 'vitest'
import { coefficientCi, trendBand } from './ci'
import { defaultTrend, fitTrend } from './fit'

// Verwachte intervallen uit statsmodels 0.15.0 (OLS(...).fit().conf_int(), ook op ln y voor exponentieel)
// en SciPy 1.18.1 (curve_fit: p ± t(0,975; n − 2) · √diag(pcov)).

const x = [0, 1, 2, 3, 4, 5]
const close = (got: { lo: number; hi: number } | null | undefined, lo: number, hi: number, d = 6) => {
  expect(got!.lo).toBeCloseTo(lo, d)
  expect(got!.hi).toBeCloseTo(hi, d)
}

describe('betrouwbaarheidsintervallen van coëfficiënten', () => {
  const y = [0.02, 0.21, 0.39, 0.62, 0.79, 1.01]

  it('rechte lijn, met en zonder snijpunt', () => {
    const f = fitTrend(x, y, defaultTrend())!
    const ci = coefficientCi(f, x, y)!
    close(ci[0], 0.18808549928090537, 0.2073430721476661)
    close(ci[1], -0.01677164627360092, 0.04153355103550546)
    const f0 = fitTrend(x, y, { ...defaultTrend(), origin: true })!
    close(coefficientCi(f0, x, y)![0], 0.19586964046473054, 0.2063121777170877)
  })

  it('polynoom van graad 2', () => {
    const f = fitTrend(x, y, { ...defaultTrend(), type: 'polynomial', degree: 2 })!
    const ci = coefficientCi(f, x, y)!
    close(ci[0], -0.005979642986732382, 0.009908214415303858)
    close(ci[1], 0.146513197642734, 0.22927251664298)
    close(ci[2], -0.025062913713559898, 0.0629200565707027)
  })

  it('exponentieel: interval op de ln-schaal en terug, dus scheef voor a', () => {
    const od = [0.05, 0.11, 0.22, 0.46, 0.88, 1.83]
    const f = fitTrend(x, od, { ...defaultTrend(), type: 'exponential' })!
    const ci = coefficientCi(f, x, od)!
    close(ci[0], 0.04849820295032192, 0.05608676706447488)
    close(ci[1], 0.6895971206787124, 0.7376122947616821)
  })

  it('Michaelis-Menten zoals curve_fit', () => {
    const s = [0.5, 1, 2, 4, 8, 16]
    const v = [0.62, 1.05, 1.61, 2.21, 2.62, 2.89]
    const f = fitTrend(s, v, { ...defaultTrend(), type: 'michaelisMenten' })!
    const ci = coefficientCi(f, s, v)!
    close(ci[0], 3.1951608897569104, 3.3902349718879403, 4)
    close(ci[1], 1.883803283598059, 2.273417926409172, 4)
  })

  it('geen interval bij te weinig punten', () => {
    expect(coefficientCi(fitTrend([0, 1], [1, 2], defaultTrend())!, [0, 1], [1, 2])).toBeNull()
  })
})

describe('betrouwbaarheidsband rond de trendlijn (v0.33.0)', () => {
  // statsmodels 0.15.0: OLS(...).get_prediction(...).conf_int() bij x = 0, 5 en 12.
  const x = [0, 2, 4, 6, 8, 10]
  const y = [0.02, 0.19, 0.43, 0.58, 0.83, 0.99]
  it('rechte lijn', () => {
    const band = trendBand(fitTrend(x, y, { type: 'linear', degree: 2, period: 2, origin: false })!, x, y, [0, 5, 12])!
    const ref = [[-0.03726800714977556, 0.06202991191167982], [0.4786608764557879, 0.5346724568775459], [1.134803639148815, 1.2625296941845199]]
    band.forEach((b, i) => (expect(b.lo).toBeCloseTo(ref[i]![0]!, 8), expect(b.hi).toBeCloseTo(ref[i]![1]!, 8)))
  })
  it('polynoom door de oorsprong', () => {
    const band = trendBand(fitTrend(x, y, { type: 'polynomial', degree: 2, period: 2, origin: true })!, x, y, [0, 5, 12])!
    const ref = [[0, 0], [0.4645952278309202, 0.552469989560384], [1.0691456031874595, 1.3105065707255823]]
    band.forEach((b, i) => (expect(b.lo).toBeCloseTo(ref[i]![0]!, 8), expect(b.hi).toBeCloseTo(ref[i]![1]!, 8)))
  })
  it('geen band bij andere soorten', () => {
    expect(trendBand(fitTrend(x.slice(1), y.slice(1), { type: 'exponential', degree: 2, period: 2, origin: false })!, x, y, [1])).toBeNull()
  })
})
