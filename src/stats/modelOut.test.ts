import { describe, expect, it } from 'vitest'
import { datasetFromRows } from '../data/dataset'
import { parseModel } from '../data/expr'
import { defaultModel, runModel } from './modelOut'

const t = (key: string, v: Record<string, unknown> = {}) => `${key}${Object.keys(v).length ? JSON.stringify(v) : ''}`

describe('modelformule', () => {
  it('x is de variabele, andere namen zijn parameters, functies blijven functies', () => {
    const m = parseModel('Vmax*x/(Km+x)')
    expect(m.params).toEqual(['Vmax', 'Km'])
    expect(m.f(2, [10, 2])).toBe(5)
    const e = parseModel('a*exp(-b*x)+c')
    expect(e.params).toEqual(['a', 'b', 'c'])
    expect(e.f(0, [2, 1, 3])).toBe(5)
    expect(() => parseModel('a*b')).toThrow()
    expect(() => parseModel('2*x')).toThrow()
  })
})

describe('modellen op een dataset', () => {
  it('niet-lineair met Michaelis-Menten', () => {
    const S = [0.5, 1, 2, 4, 8, 16]
    const v = S.map((s) => (10 * s) / (2 + s))
    const ds = datasetFromRows('MM', [['S (mM)', 'v'], ...S.map((s, i) => [String(s).replace('.', ','), v[i]!.toFixed(4).replace('.', ',')])], true)
    const m = { ...defaultModel(), kind: 'nonlinear' as const, formula: 'Vmax*x/(Km+x)', xs: [`c:${ds.columns[0]!.id}`], y: `c:${ds.columns[1]!.id}`, start: { Vmax: '5', Km: '1' } }
    const r = runModel(ds, m, 'nl', t)!
    expect(r.table.rows.map((x) => x[0])).toEqual(['Vmax', 'Km'])
    expect(r.table.rows[0]![1]).toBe('10')
    expect(r.table.rows[1]![1]).toBe('2')
    expect(r.plot).not.toBeNull()
  })

  it('logistisch met een tekstkolom als uitkomst', () => {
    const dose = [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8]
    const y = [0, 0, 0, 0, 0, 1, 0, 1, 1, 0, 1, 1, 1, 1, 1, 1]
    const ds = datasetFromRows('L', [['Dosis', 'Uitkomst'], ...dose.map((d, i) => [String(d), y[i] ? 'dood' : 'levend'])], true)
    const m = { ...defaultModel(), kind: 'logistic' as const, y: `c:${ds.columns[1]!.id}`, xs: [`c:${ds.columns[0]!.id}`] }
    const r = runModel(ds, m, 'nl', t)!
    // "levend" komt alfabetisch na "dood" en telt dus als 1.
    expect(r.sentence).toContain('"one":"levend"')
    expect(r.table.rows).toHaveLength(2)
  })

  it('overleving per groep met log-rank', () => {
    const rows = [['5', '1', 'A'], ['8', '1', 'A'], ['12', '0', 'A'], ['3', '1', 'B'], ['4', '1', 'B'], ['6', '1', 'B']]
    const ds = datasetFromRows('S', [['Dagen', 'Dood', 'Groep'], ...rows], true)
    const m = { ...defaultModel(), kind: 'survival' as const, time: `c:${ds.columns[0]!.id}`, event: `c:${ds.columns[1]!.id}`, group: `c:${ds.columns[2]!.id}` }
    const r = runModel(ds, m, 'nl', t)!
    expect(r.table.rows).toHaveLength(5)
    expect(r.sentence).toContain('model.logRankSentence')
  })

  it('bootstrap van een verschil vraagt twee reeksen', () => {
    const ds = datasetFromRows('B', [['A', 'B'], ['1', '2'], ['2', '3'], ['3', '5'], ['4', '4']], true)
    const m = { ...defaultModel(), kind: 'bootstrap' as const, stat: 'meanDiff' as const, samples: [`c:${ds.columns[0]!.id}`] }
    expect(runModel(ds, m, 'nl', t)).toBeNull()
    const r = runModel(ds, { ...m, samples: [`c:${ds.columns[0]!.id}`, `c:${ds.columns[1]!.id}`] }, 'nl', t)!
    expect(r.table.rows[0]![1]).toBe('−1')
    expect(r.warning).toBe('model.bootFew')
  })
})
