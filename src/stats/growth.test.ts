import { describe, expect, it } from 'vitest'
import { defaultTrend, fitTrend } from './fit'
import { detectPhase, growthRate } from './growth'

// Een OD600-meting die in de log-fase elke 0,5 h verdubbelt (0,08 → 0,16 → 0,32 → 0,64).
// Handberekening: μ = ln(0,64/0,08)/(3,0 − 1,5) = ln 8 / 1,5 = 1,3863 h⁻¹ en t_d = ln 2 / μ = 0,5000 h.
// Referentie: NumPy 2.5.3 en SciPy 1.18.1 (scipy.stats.linregress op ln(OD); scratch-script ref_growth.py).
const t = [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5]
const od = [0.05, 0.052, 0.055, 0.08, 0.16, 0.32, 0.64, 1.1, 1.4, 1.5, 1.52]
const inRange = (lo: number, hi: number) => t.flatMap((x, i) => (x >= lo && x <= hi ? [i] : []))

describe('groeicurve', () => {
  it('geeft in de log-fase dezelfde μ en t_d als de handberekening', () => {
    const rows = inRange(2, 3)
    const f = fitTrend(rows.map((i) => t[i]!), rows.map((i) => od[i]!), { ...defaultTrend(), type: 'exponential' })!
    expect(f.coef[1]).toBeCloseTo(Math.log(8) / 1.5, 12)
    const g = growthRate(f.coef[1]!)
    expect(g.mu).toBeCloseTo(1.386294361119891, 12)
    expect(g.td).toBeCloseTo(0.5, 12)
    expect(g.generationsPerUnit).toBeCloseTo(2, 12)
  })

  it('zoekt zelf de exponentiële fase, zonder lag- en stationaire fase', () => {
    const p = detectPhase(t, od)!
    expect(p.lo).toBe(1.5)
    expect(p.hi).toBe(3.5)
    // Rijen 3 t/m 7: helling 1,3256744018690103 en R² 0,9979133463443186 volgens SciPy.
    expect(p.slope).toBeCloseTo(1.3256744018690103, 12)
    expect(p.r2).toBeCloseTo(0.9979133463443186, 12)
  })

  it('geen fase bij te weinig of dalende punten', () => {
    expect(detectPhase([0, 1], [1, 2])).toBeNull()
    expect(detectPhase([0, 1, 2, 3], [4, 2, 1, 0.5])).toBeNull()
    expect(growthRate(-0.2).td).toBeNull()
  })
})
