import { describe, expect, it } from 'vitest'
import { TESTDATA_DEFAULTS, TESTDATA_KINDS, testdataDataset } from './testdata'
import { parseNumber } from './dataset'
import { groupValues, regression } from '../stats/stats'

const make = (kind: (typeof TESTDATA_KINDS)[number], extra = {}) => testdataDataset({ kind, ...TESTDATA_DEFAULTS[kind], seed: 7, ...extra }, 'Test', 'nl')

describe('testdata (116)', () => {
  it('geeft met hetzelfde zaadgetal precies dezelfde dataset', () => {
    expect(make('linear').rows).toEqual(make('linear').rows)
    expect(make('linear', { seed: 8 }).rows).not.toEqual(make('linear').rows)
  })

  it('maakt elke soort met herkende herhalingen en decimale komma', () => {
    for (const kind of TESTDATA_KINDS) {
      const ds = make(kind)
      expect(ds.rows.length).toBeGreaterThan(1)
      if (kind !== 'groups') expect(ds.groups).toHaveLength(1)
      expect(ds.rows.flat().every((c) => !c.includes('.'))).toBe(true)
    }
  })

  it('een standaardreeks zonder ruis ligt precies op de lijn', () => {
    const ds = make('linear', { noise: 0 })
    const x = ds.rows.map((r) => parseNumber(r[0]!)!)
    const y = ds.rows.map((r) => parseNumber(r[1]!)!)
    const res = regression(x, y)
    expect(res!.slope).toBeCloseTo(0.1, 6)
    expect(res!.r2).toBeCloseTo(1, 9)
  })

  it('de Bradford-reeks loopt van 1000 naar 0 en buigt af', () => {
    const ds = make('bradford', { noise: 0 })
    expect(ds.rows.map((r) => parseNumber(r[0]!))).toEqual([1000, 900, 800, 700, 600, 500, 400, 300, 200, 100, 0])
    const y = ds.rows.map((r) => parseNumber(r[1]!)!)
    expect(y[9]! - y[10]!).toBeGreaterThan(y[0]! - y[1]!)
  })

  it('groepen staan in lang formaat met de ruis die je kiest', () => {
    const ds = make('groups', { points: 200, noise: 10 })
    expect(ds.columns[0]!.kind).toBe('text')
    const control = ds.rows.filter((r) => r[0] === 'Controle').map((r) => parseNumber(r[1]!)!)
    const mean = control.reduce((a, b) => a + b, 0) / control.length
    const sd = Math.sqrt(control.reduce((a, b) => a + (b - mean) ** 2, 0) / (control.length - 1))
    expect(mean).toBeGreaterThan(9.6)
    expect(mean).toBeLessThan(10.4)
    expect(sd / mean).toBeGreaterThan(0.08)
    expect(sd / mean).toBeLessThan(0.12)
    expect(groupValues).toBeTypeOf('function')
  })
})
