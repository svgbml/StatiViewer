import { describe, expect, it } from 'vitest'
import { datasetFromRows } from '../data/dataset'
import { efficiencyFromSlope, guessReference, qpcrColumns, relativeExpression } from './qpcr'

// Met de hand: ΔCt controle = 28,1 − 18,1 = 10; ΔCt behandeld = 25,5 − 18,4 = 7,1; ΔΔCt = −2,9; 2^2,9 = 7,464.
const rows = [
  ['Monster', 'Target', 'Taak', 'Cq'],
  ...[['Controle', 'GAPDH', 18.0, 18.2, 18.1], ['Controle', 'IL6', 28.0, 28.2, 28.1], ['Behandeld', 'GAPDH', 18.3, 18.4, 18.5], ['Behandeld', 'IL6', 25.4, 25.5, 25.6]].flatMap(
    ([s, g, ...v]) => v.map((x) => [String(s), String(g), 'Unknown', String(x).replace('.', ',')]),
  ),
  ['NTC', 'IL6', 'NTC', '36,2'],
  ['Behandeld', 'IL6', 'Unknown', ''],
]
const ds = datasetFromRows('qPCR', rows, true)
const cols = qpcrColumns(ds)!

describe('qPCR (v0.41.0)', () => {
  it('vindt de kolommen en het referentiegen', () => {
    expect(cols).toEqual({ sample: 0, target: 1, task: 2, cq: 3 })
    expect(guessReference(ds, cols)).toBe('GAPDH')
  })

  it('ΔΔCt volgens Livak, met het bereik uit de SD van ΔCt', () => {
    const r = relativeExpression(ds, cols, { reference: ['GAPDH'], control: 'Controle' })
    expect(r.map((x) => [x.sample, x.target])).toEqual([['Controle', 'IL6'], ['Behandeld', 'IL6']])
    const [c, b] = r as [NonNullable<(typeof r)[0]>, NonNullable<(typeof r)[0]>]
    expect(c.fold).toBeCloseTo(1, 10)
    expect(b.n).toBe(3)
    expect(b.dct).toBeCloseTo(7.1, 10)
    expect(b.ddct).toBeCloseTo(-2.9, 10)
    expect(b.fold).toBeCloseTo(7.464264, 5)
    expect(b.low).toBeCloseTo(6.767292, 5)
    expect(b.spread).toBe(false)
  })

  it('Pfaffl met een efficiëntie per gen', () => {
    const r = relativeExpression(ds, cols, { reference: ['GAPDH'], control: 'Controle', efficiency: { IL6: 90 } })
    // 1,9^(28,1 − 25,5) / 2^(18,1 − 18,4)
    expect(r[1]!.fold).toBeCloseTo(6.532334, 5)
  })

  it('twee referentiegenen tellen als geometrisch gemiddelde', () => {
    const two = datasetFromRows('q', [...rows, ['Controle', 'ACTB', 'Unknown', '20'], ['Controle', 'ACTB', 'Unknown', '20'], ['Behandeld', 'ACTB', 'Unknown', '20,5'], ['Behandeld', 'ACTB', 'Unknown', '20,5']], true)
    const r = relativeExpression(two, qpcrColumns(two)!, { reference: ['GAPDH', 'ACTB'], control: 'Controle' })
    expect(r.find((x) => x.sample === 'Behandeld')!.fold).toBeCloseTo(8, 10)
  })

  it('efficiëntie uit de helling van een standaardreeks', () => {
    expect(efficiencyFromSlope(-3.32)).toBeCloseTo(100.08, 2)
  })

  it('zonder bekend controlemonster of referentie geen uitkomst', () => {
    expect(relativeExpression(ds, cols, { reference: ['ACTB'], control: 'Controle' })).toEqual([])
    expect(relativeExpression(ds, cols, { reference: ['GAPDH'], control: 'Onbekend' })).toEqual([])
  })
})
