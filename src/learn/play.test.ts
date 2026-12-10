import { describe, expect, it } from 'vitest'
import { P_GROUPS, START_POINTS, lineStats, pSteps, score, tCurve } from './play'

describe('leren door te doen (v0.54.0)', () => {
  it('punten verslepen: helling, R² en p zoals SciPy linregress', () => {
    const s = lineStats(START_POINTS)!
    expect(s.slope).toBeCloseTo(1.9892857142857143, 12)
    expect(s.intercept).toBeCloseTo(0.060714285714285054, 12)
    expect(s.r2).toBeCloseTo(0.9980548189340965, 12)
    expect(s.p).toBeCloseTo(2.3016917966233295e-9, 15)
    // Een punt ver weg slepen: R² zakt, p stijgt.
    const moved = START_POINTS.map((p, i) => (i === 7 ? { ...p, y: 2 } : p))
    expect(lineStats(moved)!.r2).toBeLessThan(0.5)
  })

  it('p-waarde opbouwen: Welch zoals SciPy, en gelijk aan de toets van de site', () => {
    const s = pSteps(P_GROUPS.a, P_GROUPS.b)
    expect(s.t).toBeCloseTo(2.1340204531240654, 12)
    expect(s.df).toBeCloseTo(16.785764482605718, 10)
    expect(s.p).toBeCloseTo(0.04789925560196889, 9)
    expect(s.siteP).toBeCloseTo(s.p, 12)
    // Groep b zo verschoven dat beide gemiddelden gelijk zijn: t = 0 en p = 1.
    const same = pSteps(P_GROUPS.a, P_GROUPS.b, s.meanA - s.meanB)
    expect(same.t).toBeCloseTo(0, 12)
    expect(same.p).toBeCloseTo(1, 8)
    expect(tCurve(10).length).toBe(121)
  })

  it('fouten zoeken: vijf fouten, de x-as is goed', () => {
    expect(score(new Set(['title', 'xAxis']))).toEqual({ found: 1, total: 5 })
  })
})
