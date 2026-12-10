import { describe, expect, it } from 'vitest'
import { buffer, cellCount, convert, molarMass, primerInfo, rfValues, standardSeries } from './bench'

describe('rekenhulpen voor het practicum (v0.42.0)', () => {
  it('telkamer: Neubauer, vier grote vakken, trypaanblauw 1:1', () => {
    // Het standaardvoorbeeld: gemiddeld 50 per groot vak × 10⁴ × verdunning 2 = 1,0 × 10⁶ cellen/mL.
    const r = cellCount({ chamber: 'neubauer', square: 'large', counts: [48, 52, 50, 50], dead: [5, 4, 6, 5], dilution: 2 })!
    expect(r.mean).toBe(50)
    expect(r.factor).toBeCloseTo(1e4, 6)
    expect(r.perMl).toBeCloseTo(1e6, 3)
    expect(r.viability).toBeCloseTo((50 / 55) * 100, 10)
    expect(r.fewCounted).toBe(false)
    // Een middelgroot vak (0,04 mm²) heeft factor 2,5 × 10⁵; Fuchs-Rosenthal is twee keer zo diep.
    expect(cellCount({ chamber: 'burker', square: 'medium', counts: [10], dilution: 1 })!.factor).toBeCloseTo(2.5e5, 3)
    expect(cellCount({ chamber: 'fuchs', square: 'large', counts: [10], dilution: 1 })!.factor).toBeCloseTo(5e3, 6)
    expect(cellCount({ chamber: 'neubauer', square: 'large', counts: [], dilution: 1 })).toBeNull()
  })

  it('standaardreeks: BSA uit 2000 µg/mL naar 1000 µL per buis', () => {
    const r = standardSeries(2000, [0, 250, 500, 1000, 3000], 1000)!
    expect(r.tubes.map((t) => t.stock)).toEqual([0, 125, 250, 500, null])
    expect(r.tubes[1]!.diluent).toBe(875)
    expect(r.stockTotal).toBe(875)
  })

  it('primer: GC, Wallace, basisformule en nearest neighbour zoals Biopython', () => {
    const p = primerInfo("5'-AGCG TACG ATCG ATCG ATCG-3'")!
    expect(p.bad).toEqual([])
    if (!('gc' in p)) throw new Error()
    expect(p.length).toBe(20)
    expect(p.gc).toBeCloseTo(55, 10)
    expect(p.wallace).toBe(62)
    expect(p.basic).toBeCloseTo(64.9 + (41 * (11 - 16.4)) / 20, 10)
    // Bio.SeqUtils.MeltingTemp.Tm_NN(seq, nn_table=DNA_NN3, Na=50, dnac1=250, dnac2=0, saltcorr=5)
    expect(p.nn).toBeCloseTo(58.32, 1)
    expect(primerInfo('ATGCATGCAT')!).toMatchObject({ wallace: 28 })
    // ATGCATGCAT is zelfcomplementair: Tm_NN(..., selfcomp=True) geeft 28,39.
    expect((primerInfo('ATGCATGCAT') as { nn: number }).nn).toBeCloseTo(28.39, 1)
    expect((primerInfo('GGGAAACCCTTTGGGCCCAA') as { nn: number }).nn).toBeCloseTo(61.24, 1)
    expect(p.reverse).toBe('CGATCGATCGATCGTACGCT')
    expect(primerInfo('ATGNNC')!.bad).toEqual(['N'])
  })

  it('molaire massa uit een brutoformule', () => {
    const m = (f: string) => (molarMass(f) as { mass: number }).mass
    expect(m('C6H12O6')).toBeCloseTo(180.156, 3)
    expect(m('Ca(OH)2')).toBeCloseTo(74.092, 3)
    expect(m('CuSO4·5H2O')).toBeCloseTo(249.677, 3)
    expect(m('K3[Fe(CN)6]')).toBeCloseTo(329.248, 2)
    expect(m('C₆H₁₂O₆')).toBeCloseTo(180.156, 3)
    expect(m('SO4^2-')).toBeCloseTo(96.056, 3)
    expect(molarMass('Xy2')).toEqual({ error: 'Xy' })
  })

  it('buffer: acetaat pH 5,0, 0,1 M, uit twee stocks van 1 M', () => {
    const r = buffer({ pka: 4.76, ph: 5, total: 0.1, volume: 1, acidStock: 1, baseStock: 1, acidMass: 60.052, baseMass: 82.034 })!
    expect(r.ratio).toBeCloseTo(1.7378, 4)
    expect(r.acid).toBeCloseTo(0.03653, 5)
    expect(r.base).toBeCloseTo(0.06347, 5)
    expect(r.acidVolume).toBeCloseTo(0.03653, 5)
    expect(r.water).toBeCloseTo(0.9, 10)
    expect(r.baseGrams).toBeCloseTo(0.06347 * 82.034, 3)
    expect(r.weak).toBe(false)
    expect(buffer({ pka: 4.76, ph: 7, total: 0.1, volume: 1 })!.weak).toBe(true)
  })

  it('Rf-waarden en vergelijken met een referentie', () => {
    const r = rfValues(8, [3.2, 6], [{ name: 'cafeïne', rf: 0.42 }, { name: 'aspirine', rf: 0.74 }])!
    expect(r.map((x) => x.rf)).toEqual([0.4, 0.75])
    expect(r.map((x) => x.match)).toEqual(['cafeïne', 'aspirine'])
    expect(rfValues(0, [1])).toBeNull()
  })

  it('temperatuur, druk en energie omrekenen', () => {
    expect(convert('temperature', 37, '°C', '°F')).toBeCloseTo(98.6, 10)
    expect(convert('temperature', 37, '°C', 'K')).toBeCloseTo(310.15, 10)
    expect(convert('temperature', -500, '°C', 'K')).toBeNull()
    expect(convert('pressure', 1, 'atm', 'mmHg')).toBeCloseTo(760, 2)
    expect(convert('pressure', 1, 'atm', 'psi')).toBeCloseTo(14.696, 3)
    expect(convert('pressure', 1, 'bar', 'kPa')).toBe(100)
    expect(convert('energy', 1, 'kcal', 'kJ')).toBeCloseTo(4.184, 10)
    expect(convert('molarEnergy', 1, 'eV', 'kJ/mol')).toBeCloseTo(96.485, 3)
  })
})
