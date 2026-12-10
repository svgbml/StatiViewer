import { describe, expect, it } from 'vitest'
import { TESTDATA_DEFAULTS, TESTDATA_KINDS, TESTDATA_PARAMS, codeSeed, newCode, testdataDataset, testdataKey, testdataSetup } from './testdata'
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

describe('elke code een andere opgave (v0.57.0)', () => {
  const opg = (kind: (typeof TESTDATA_KINDS)[number], code: string) => ({ kind, ...TESTDATA_DEFAULTS[kind], seed: codeSeed(code), vary: true })

  it('codes: zes tekens zonder O, 0, I of 1; cijfers blijven het oude zaadgetal', () => {
    for (let i = 0; i < 50; i++) expect(newCode()).toMatch(/^[A-HJ-NP-Z2-9]{6}$/)
    expect(codeSeed('123')).toBe(123)
    expect(codeSeed(' k7q3mx ')).toBe(codeSeed('K7Q3MX'))
    expect(codeSeed('K7Q3MX')).not.toBe(codeSeed('K7Q3MY'))
  })

  it('dezelfde code geeft dezelfde dataset en hetzelfde antwoordblad', () => {
    for (const kind of TESTDATA_KINDS) {
      expect(testdataDataset(opg(kind, 'ABC234'), 'a', 'nl').rows).toEqual(testdataDataset(opg(kind, 'ABC234'), 'b', 'nl').rows)
      expect(testdataKey(opg(kind, 'ABC234'))).toEqual(testdataKey(opg(kind, 'ABC234')))
    }
  })

  it('andere codes geven een andere helling, ruis en R²', () => {
    const keys = ['AAAAAA', 'BCDEFG', 'HJKLMN', 'PQRSTU', 'VWXYZ2', '345678', 'K7Q3MX', 'ZZ9988'].map((c) => testdataKey(opg('linear', c)))
    expect(new Set(keys.map((k) => k.params.slope)).size).toBe(keys.length)
    const r2 = keys.map((k) => k.fit!.r2)
    expect(Math.max(...r2) - Math.min(...r2)).toBeGreaterThan(0.002)
    for (const k of keys) {
      // De fit vindt de ingestelde helling terug.
      expect(Math.abs(k.fit!.slope - k.params.slope!) / k.params.slope!).toBeLessThan(0.2)
      expect(k.fit!.r2).toBeGreaterThan(0.8)
    }
  })

  it('het antwoordblad klopt met de tabel', () => {
    const o = opg('linear', 'K7Q3MX')
    const ds = testdataDataset(o, 'a', 'nl')
    const x: number[] = []
    const y: number[] = []
    for (const r of ds.rows) for (const c of r.slice(1)) {
      x.push(parseNumber(r[0]!)!)
      y.push(parseNumber(c)!)
    }
    expect(testdataKey(o).fit!.r2).toBeCloseTo(regression(x, y)!.r2, 10)
    const g = opg('groups', 'K7Q3MX')
    const rows = testdataDataset(g, 'a', 'nl').rows
    const control = rows.filter((r) => r[0] === 'Controle').map((r) => parseNumber(r[1]!)!)
    expect(testdataKey(g).means![0]).toBeCloseTo(control.reduce((a, b) => a + b, 0) / control.length, 10)
    expect(testdataKey(g).p).toBeGreaterThan(0)
  })

  it('krommen blijven herkenbaar: R² van de echte kromme hoog, parameters binnen de grenzen', () => {
    for (const kind of ['bradford', 'growth', 'dose', 'enzyme'] as const)
      for (const code of ['AAAAAA', 'K7Q3MX', 'ZZ9988', '345678']) {
        const k = testdataKey(opg(kind, code))
        expect(k.r2).toBeGreaterThan(0.7)
        expect(Object.values(k.params).every((v) => Number.isFinite(v) && v >= 0)).toBe(true)
      }
  })

  it('zonder ‘andere opgave’ blijft het de vaste kromme', () => {
    expect(testdataSetup({ kind: 'dose', ...TESTDATA_DEFAULTS.dose, seed: codeSeed('K7Q3MX') }).params).toEqual(TESTDATA_PARAMS.dose)
  })
})
