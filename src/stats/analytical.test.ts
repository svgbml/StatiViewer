import { describe, expect, it } from 'vitest'
import { findPeaks, recovery, standardAddition, validation } from './analytical'

describe('analytische chemie (v0.44.0), nagerekend met SciPy', () => {
  it('pieken zoals scipy.signal.find_peaks met een minimale prominentie', () => {
    const y = [0.007143, 0.014722, 0.023648, 0.041353, 0.081271, 0.159147, 0.284444, 0.449469, 0.623293, 0.75827, 0.809932, 0.759799, 0.625603, 0.451431, 0.2851, 0.158179, 0.079165, 0.039177, 0.022588, 0.015639, 0.010486, 0.005504, 0.003606, 0.009929, 0.029688, 0.066552, 0.121572, 0.192515, 0.273495, 0.355147, 0.425756, 0.473608, 0.490061, 0.472162, 0.42357, 0.353291, 0.272876, 0.193435, 0.123582, 0.068668, 0.030874, 0.009588, 0.001835, 0.002881, 0.007279, 0.010327, 0.011002, 0.018862, 0.02685, 0.006378, -0.007972, -0.006201, 0.00038, 0.006833, 0.009946, 0.008197, 0.00244, -0.004509, -0.009254, -0.009475, -0.005064]
    const x = y.map((_, i) => 400 + 5 * i)
    const p = findPeaks(x, y)
    expect(p.map((q) => Math.round(q.x))).toEqual([450, 560])
    expect(p[0]!.prominence).toBeCloseTo(0.802789, 6)
    expect(p[1]!.prominence).toBeCloseTo(0.486455, 6)
    // Met een lagere drempel komt de kleine piek bij 640 nm erbij.
    expect(findPeaks(x, y, 0.02).some((q) => Math.abs(q.x - 640) < 5)).toBe(true)
    // Een vlakke top telt één keer.
    expect(findPeaks([1, 2, 3, 4, 5], [0, 1, 1, 1, 0]).map((q) => q.x)).toEqual([3])
  })

  it('standaardadditie: concentratie en standaardfout volgens Miller & Miller', () => {
    const r = standardAddition([0, 5, 10, 15, 20, 25, 30], [0.32, 0.41, 0.52, 0.6, 0.7, 0.77, 0.89])!
    expect(r.c).toBeCloseTo(17.260536, 5)
    expect(r.se).toBeCloseTo(0.747871, 5)
    expect(r.ci[1] - r.c).toBeCloseTo(2.570582 * 0.747871, 4)
    expect(standardAddition([0, 1, 2], [0.3, 0.2, 0.1])).toBeNull()
  })

  it('terugvinding van een gespiket monster', () => {
    const r = recovery([12.1, 11.8, 12.3], [2.0, 2.2], 10)!
    expect(r.base).toBeCloseTo(2.1, 10)
    expect(r.each.map((v) => Math.round(v * 10) / 10)).toEqual([100, 97, 102])
    expect(r.mean).toBeCloseTo(99.666667, 5)
  })

  it('validatierapport: dezelfde getallen als Excel en SciPy', () => {
    const v = validation({
      standards: [0, 2, 4, 6, 8, 10].map((x, i) => ({ x, y: [0.004, 0.209, 0.398, 0.611, 0.797, 1.002][i]! })),
      replicates: [5.02, 4.95, 5.1, 4.98, 5.05, 4.91],
      reference: 5.1,
    })
    const l = v.linearity!
    expect(l.slope).toBeCloseTo(0.09952857, 8)
    expect(l.intercept).toBeCloseTo(0.00585714, 8)
    expect(l.r2).toBeCloseTo(0.99978957, 8)
    expect(l.sy).toBeCloseTo(0.00604034, 8)
    expect(l.lod).toBeCloseTo(0.200275, 6)
    expect(l.loq).toBeCloseTo(0.606895, 6)
    expect(l.slopeSe).toBeCloseTo(0.00072196, 8)
    expect(l.interceptSe).toBeCloseTo(0.00437168, 8)
    const p = v.precision!
    expect(p.mean).toBeCloseTo(5.001667, 6)
    expect(p.sd).toBeCloseTo(0.069113, 6)
    expect(p.rsd).toBeCloseTo(1.381808, 6)
    const t = v.trueness!
    expect(t.t).toBeCloseTo(-3.485089, 5)
    expect(t.p).toBeCloseTo(0.017563, 5)
    expect(t.recovery).toBeCloseTo(98.071895, 5)
  })
})
