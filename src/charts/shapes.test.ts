import { describe, expect, it } from 'vitest'
import { beeswarm, kde, scottBandwidth, violins } from './shapes'

const SCOTT = 1.4617017893354027
const DENS = [0.07098460094147527, 0.17835553167267834, 0.08882294585601934]

describe('kerndichtheid', () => {
  it('zoals scipy.stats.gaussian_kde (Scott)', () => {
    // SciPy 1.18.1: gaussian_kde([1, 2, 2.5, 3, 4, 7]) op 0, 2, 5 (SCOTT en DENS hierboven); bandbreedte = factor · SD.
    const v = [1, 2, 2.5, 3, 4, 7]
    expect(scottBandwidth(v)).toBeCloseTo(SCOTT, 12)
    const d = kde(v, [0, 2, 5])
    DENS.forEach((x, i) => expect(d[i]).toBeCloseTo(x, 12))
  })

  it('violen hebben dezelfde schaal en kwartielen', () => {
    const [a, b] = violins([[1, 2, 3, 4, 5], [2, 2.1, 2.2, 2.3, 2.4, 2.5, 2.6]])
    expect(Math.max(...a!.outline.map((o) => o.half), ...b!.outline.map((o) => o.half))).toBeCloseTo(0.45, 12)
    expect(a!.median).toBe(3)
    expect([a!.q1, a!.q3]).toEqual([2, 4])
    expect(violins([[3, 3, 3]])[0]).toBeNull()
  })
})

describe('beeswarm', () => {
  it('punten overlappen niet en blijven binnen hun categorie', () => {
    const v = [1, 1, 1, 1, 1.01, 1.02, 2, 3, 3, 3]
    const off = beeswarm(v, [0, 4], 300, 100, 8)
    const px = v.map((y, i) => ({ x: off[i]! * 100, y: (y / 4) * 300 }))
    for (let i = 0; i < px.length; i++) for (let j = i + 1; j < px.length; j++) expect(Math.hypot(px[i]!.x - px[j]!.x, px[i]!.y - px[j]!.y)).toBeGreaterThanOrEqual(8 - 1e-6)
    off.forEach((o) => expect(Math.abs(o)).toBeLessThanOrEqual(0.45))
    expect(off[6]).toBe(0)
  })
})
