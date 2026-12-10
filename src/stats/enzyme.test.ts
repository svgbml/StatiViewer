import { describe, expect, it } from 'vitest'
import { datasetFromRows } from '../data/dataset'
import { arrhenius, binding, eadieHofstee, enzymeActivity, hanes, inhibition, inhibitionData, initialRate, kineticPlate, plateRates, purification } from './enzyme'
import { fitTrend } from './fit'
import { lineweaverBurk } from './series'

// Vmax 10, Km 2, competitieve remming met Ki 3, bij [I] = 0, 3 en 6, met een vaste ruis van ±2 %.
const DATA = [[0.5, 0.0, 2.04], [1.0, 0.0, 3.283333], [2.0, 0.0, 5.05], [4.0, 0.0, 6.533333], [8.0, 0.0, 8.12], [16.0, 0.0, 8.8], [0.5, 3.0, 1.1], [1.0, 3.0, 2.04], [2.0, 3.0, 3.283333], [4.0, 3.0, 5.05], [8.0, 3.0, 6.533333], [16.0, 3.0, 8.12], [0.5, 6.0, 0.780769], [1.0, 6.0, 1.414286], [2.0, 6.0, 2.55], [4.0, 6.0, 3.94], [8.0, 6.0, 5.771429], [16.0, 6.0, 7.127273]] as const
const s0 = DATA.filter((d) => d[1] === 0).map((d) => d[0])
const v0 = DATA.filter((d) => d[1] === 0).map((d) => d[2])

describe('enzymen (v0.43.0), nagerekend met SciPy', () => {
  it('Michaelis-Menten en de drie linearisaties', () => {
    const mm = fitTrend(s0, v0, { type: 'michaelisMenten', degree: 2, period: 2, origin: false })!
    expect(mm.coef[0]).toBeCloseTo(9.963401, 4)
    expect(mm.coef[1]).toBeCloseTo(1.990665, 4)
    const h = hanes(s0, v0)!
    expect(h.vmax).toBeCloseTo(9.911942, 5)
    expect(h.km).toBeCloseTo(1.954916, 5)
    expect(h.r2).toBeCloseTo(0.999665, 5)
    const e = eadieHofstee(s0, v0)!
    expect(e.vmax).toBeCloseTo(9.918359, 5)
    expect(e.km).toBeCloseTo(1.962569, 5)
    const lb = lineweaverBurk(s0, v0)!
    expect(lb.vmax).toBeCloseTo(9.793361, 5)
    expect(lb.km).toBeCloseTo(1.915083, 5)
  })

  it('type remming: globale fits en AICc zoals curve_fit', () => {
    const r = inhibition(DATA.map(([s, i, v]) => ({ s, i, v })))!
    expect(r[0]!.model).toBe('competitive')
    expect(r[0]!.vmax).toBeCloseTo(9.9688, 3)
    expect(r[0]!.km).toBeCloseTo(1.99139, 3)
    expect(r[0]!.ki).toBeCloseTo(2.98169, 3)
    expect(r[0]!.ss).toBeCloseTo(0.11330694, 6)
    expect(r[0]!.aicc).toBeCloseTo(-83.5102, 2)
    const by = Object.fromEntries(r.map((x) => [x.model, x], true))
    expect(by.noncompetitive!.ss).toBeCloseTo(2.89671535, 4)
    expect(by.uncompetitive!.ss).toBeCloseTo(5.8824397, 4)
    expect(by.mixed!.ss).toBeCloseTo(0.11099835, 5)
    expect(r[0]!.weight).toBeGreaterThan(0.8)
    expect(inhibition(DATA.filter((d) => d[1] === 0).map(([s, i, v]) => ({ s, i, v })))).toBeNull()
  })

  it('binding: Kd en Bmax zijn Km en Vmax van dezelfde vorm', () => {
    const b = binding(s0, v0)!
    expect(b.bmax).toBeCloseTo(9.963401, 4)
    expect(b.kd).toBeCloseTo(1.990665, 4)
    expect(b.scatchard!.kd).toBeCloseTo(1.969835, 5)
    expect(b.scatchard!.bmax).toBeCloseTo(9.934206, 5)
    expect(b.saturation).toBeCloseTo(8.8 / 9.963401, 4)
  })

  it('Arrhenius: Ea uit ln k tegen 1/T', () => {
    const r = arrhenius([20, 25, 30, 35, 40], [0.0123, 0.0201, 0.0318, 0.0495, 0.0752])!
    expect(r.ea).toBeCloseTo(69.06114, 3)
    expect(r.a / 25071755434.327347).toBeCloseTo(1, 6)
    expect(r.r2).toBeCloseTo(0.999878, 5)
    expect(r.q10).toBeGreaterThan(2)
  })

  it('beginsnelheid: eerste punten of het steilste stuk', () => {
    const t = [0, 0.5, 1, 1.5, 2, 2.5, 3, 4, 5]
    const a = [0.1, 0.152, 0.205, 0.251, 0.298, 0.338, 0.371, 0.42, 0.452]
    const r = initialRate(t, a, 5)!
    expect(r.slope).toBeCloseTo(0.099, 6)
    expect(r.r2).toBeCloseTo(0.999009, 5)
    // Met een aanloop van twee vlakke punten vindt 'steepest' het lineaire stuk erna.
    const lag = initialRate([0, 1, 2, 3, 4, 5, 6], [0.1, 0.1, 0.2, 0.3, 0.4, 0.45, 0.47], 3, 'steepest')!
    expect(lag.slope).toBeCloseTo(0.1, 10)
    expect(lag.t0).toBe(1)
    expect(initialRate([0, 1], [0.1, null], 2)).toBeNull()
  })

  it('beginsnelheid voor de hele plaat, met kloktijden', () => {
    const ds = datasetFromRows('t', [
      ['Tijd', 'A1', 'A2', 'A3'],
      ['0:00:00', '0,100', '0,100', '0,100'],
      ['0:00:30', '0,150', '0,125', '0,101'],
      ['0:01:00', '0,200', '0,150', '0,099'],
      ['0:01:30', '0,250', '0,175', '0,100'],
    ], true)
    const k = kineticPlate(ds)!
    expect(k.unit).toBe('min')
    expect(k.time).toEqual([0, 0.5, 1, 1.5])
    const r = plateRates(ds, 4, 'first')!
    expect(r.map((w) => w.name)).toEqual(['A1', 'A2', 'A3'])
    expect(r[0]!.r!.slope).toBeCloseTo(0.1, 10)
    expect(r[1]!.r!.slope).toBeCloseTo(0.05, 10)
    expect(Math.abs(r[2]!.r!.slope)).toBeLessThan(0.002)
    expect(kineticPlate(datasetFromRows('t', [['Monster', 'A'], ['x', '1']], true))).toBeNull()
  })

  it('remmerreeksen lezen: lang met een kolom [I], of breed met een kolom per concentratie', () => {
    const long = datasetFromRows('t', [['[S] (mM)', '[I] (mM)', 'v (µM/min)'], ...DATA.map((d) => d.map(String))], true)
    const a = inhibitionData(long, { column: 0 }, { column: 2 })!
    expect(a.form).toBe('long')
    expect(a.points).toHaveLength(18)
    const wide = datasetFromRows('t', [['[S] (mM)', 'v zonder remmer', 'v (3 mM)', 'v (6 mM)'], ...s0.map((s, k) => [String(s), ...[0, 3, 6].map((i) => String(DATA.find((d) => d[0] === s && d[1] === i)![2]))])], true)
    const b = inhibitionData(wide, { column: 0 }, { column: 1 })!
    expect(b.form).toBe('wide')
    expect(inhibition(b.points)![0]!.ki).toBeCloseTo(2.98169, 3)
  })

  it('enzymactiviteit in U/mL en U/mg', () => {
    // NADH bij 340 nm (ε = 6,22 mM⁻¹cm⁻¹): 0,150/min, 1,0 mL cuvet, 50 µL enzym, 10× verdund, 2 mg/mL eiwit.
    const r = enzymeActivity({ dA: 0.15, epsilon: 6.22, path: 1, total: 1, enzyme: 0.05, dilution: 10, protein: 2 })!
    expect(r.perMl).toBeCloseTo((0.15 * 1 * 10) / (6.22 * 1 * 0.05), 10)
    expect(r.perMl).toBeCloseTo(4.823, 3)
    expect(r.perMg).toBeCloseTo(2.4116, 4)
    expect(enzymeActivity({ dA: 0.1, epsilon: 6.22, path: 1, total: 1, enzyme: 2 })).toBeNull()
  })

  it('zuiveringstabel zoals in Lehninger (tabel 3-5)', () => {
    const r = purification([
      { name: 'Ruw extract', volume: 1, protein: 20000, activity: 4_000_000 },
      { name: 'Ammoniumsulfaat', volume: 1, protein: 5000, activity: 3_000_000 },
      { name: 'Ionenwisseling', volume: 1, protein: 1500, activity: 1_000_000 },
      { name: 'Gelfiltratie', volume: 1, protein: 500, activity: 750_000 },
      { name: 'Affiniteit', volume: 1, protein: 45, activity: 675_000 },
    ])!
    expect(r.map((x) => Math.round(x.specific))).toEqual([200, 600, 667, 1500, 15000])
    expect(r.map((x) => Math.round(x.yield!))).toEqual([100, 75, 25, 19, 17])
    expect(r.map((x) => Math.round(x.fold! * 10) / 10)).toEqual([1, 3, 3.3, 7.5, 75])
  })
})
