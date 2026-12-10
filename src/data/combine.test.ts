import { describe, expect, it } from 'vitest'
import { datasetFromRows } from './dataset'
import { duplicateDataset, filterDataset, groupBy, joinDatasets, longToWide, matches, stackDatasets, wideToLong } from './combine'

const a = () => datasetFromRows('Dag 1', [['Monster', 'Concentratie (mg/L)', 'A'], ['M1', '0', '0,12'], ['M2', '2', '0,25']], true)
const b = () => datasetFromRows('Dag 2', [['Monster', 'A', 'Opmerking'], ['M3', '0,30', 'troebel'], ['M1', '0,14', '']], true)

describe('dupliceren', () => {
  it('maakt nieuwe id’s, en berekende kolommen en de regressie verwijzen mee', () => {
    const ds = a()
    ds.columns.push({ id: 'f', name: 'log A', unit: '', kind: 'number', group: null, formula: { op: 'log10', of: `c:${ds.columns[2]!.id}` } })
    ds.rows.forEach((r) => r.push(''))
    ds.regression = { x: `c:${ds.columns[1]!.id}`, y: `c:${ds.columns[2]!.id}`, origin: false }
    const copy = duplicateDataset(ds, 'Kopie')
    expect(copy.id).not.toBe(ds.id)
    expect(copy.columns.map((c) => c.id).some((id) => ds.columns.some((c) => c.id === id))).toBe(false)
    expect((copy.columns[3]!.formula as { of: string }).of).toBe(`c:${copy.columns[2]!.id}`)
    expect(copy.regression!.y).toBe(`c:${copy.columns[2]!.id}`)
    copy.rows[0]![0] = 'X'
    expect(ds.rows[0]![0]).toBe('M1')
  })
})

describe('samenvoegen', () => {
  it('onder elkaar: gelijke kolommen samen, andere erbij, met de bron ervoor', () => {
    const s = stackDatasets([a(), b()], 'Samen', 'Dataset')
    expect(s.columns.map((c) => c.name)).toEqual(['Dataset', 'Monster', 'Concentratie', 'A', 'Opmerking'])
    expect(s.rows).toEqual([
      ['Dag 1', 'M1', '0', '0,12', ''],
      ['Dag 1', 'M2', '2', '0,25', ''],
      ['Dag 2', 'M3', '', '0,30', 'troebel'],
      ['Dag 2', 'M1', '', '0,14', ''],
    ])
  })
  it('naast elkaar op een sleutelkolom, zoals vert.zoeken', () => {
    const x = a()
    const j = joinDatasets(x, b(), 'Naast', x.columns[0]!.id)
    expect(j.columns.map((c) => c.name)).toEqual(['Monster', 'Concentratie', 'A', 'A', 'Opmerking'])
    expect(j.rows).toEqual([
      ['M1', '0', '0,12', '0,14', ''],
      ['M2', '2', '0,25', '', ''],
      ['M3', '', '', '0,30', 'troebel'],
    ])
  })
  it('naast elkaar rij voor rij', () => {
    const j = joinDatasets(a(), b(), 'Naast')
    expect(j.rows[1]).toEqual(['M2', '2', '0,25', 'M1', '0,14', ''])
  })
})

describe('breed en lang', () => {
  const wide = () => datasetFromRows('Breed', [['Tijd (h)', 'Controle', 'Behandeld'], ['0', '0,10', '0,11'], ['1', '0,20', ''], ['2', '0,40', '0,30']], true)
  it('breed naar lang en terug', () => {
    const w = wide()
    const long = wideToLong(w, [w.columns[1]!.id, w.columns[2]!.id], 'Groep', 'OD', 'Lang')
    expect(long.columns.map((c) => c.name)).toEqual(['Tijd', 'Groep', 'OD'])
    expect(long.rows).toEqual([
      ['0', 'Controle', '0,10'],
      ['0', 'Behandeld', '0,11'],
      ['1', 'Controle', '0,20'],
      ['2', 'Controle', '0,40'],
      ['2', 'Behandeld', '0,30'],
    ])
    const back = longToWide(long, long.columns[1]!.id, long.columns[2]!.id, 'Breed 2')
    expect(back.columns.map((c) => c.name)).toEqual(['Tijd', 'Controle', 'Behandeld'])
    expect(back.rows).toEqual([['0', '0,10', '0,11'], ['1', '0,20', ''], ['2', '0,40', '0,30']])
  })
  it('herhalingen met dezelfde sleutel krijgen elk een rij', () => {
    const d = datasetFromRows('L', [['Groep', 'Waarde'], ['a', '1'], ['b', '2'], ['a', '3']], true)
    const w = longToWide(d, d.columns[0]!.id, d.columns[1]!.id, 'W')
    expect(w.rows).toEqual([['1', '2'], ['3', '']])
  })
})

describe('filteren en groeperen', () => {
  it('voorwaarden op getallen en tekst', () => {
    expect(matches('0,25', { column: '', op: 'gt', value: '0,2' })).toBe(true)
    expect(matches('⊘0,25', { column: '', op: 'ge', value: '0.25' })).toBe(true)
    expect(matches('Blanco', { column: '', op: 'eq', value: 'blanco' })).toBe(true)
    expect(matches('M12', { column: '', op: 'contains', value: 'm1' })).toBe(true)
    expect(matches('', { column: '', op: 'empty', value: '' })).toBe(true)
    expect(matches('', { column: '', op: 'lt', value: 'b' })).toBe(false)
  })
  it('een gefilterde kopie', () => {
    const x = a()
    const f = filterDataset(x, [{ column: x.columns[2]!.id, op: 'gt', value: '0,2' }], 'Filter')
    expect(f.rows).toEqual([['M2', '2', '0,25']])
    expect(x.rows).toHaveLength(2)
  })
  it('groeperen: gemiddelde, SD en n per groep', () => {
    // NumPy 2.5.3: mean([1, 2, 4]) = 2.3333, std(ddof=1) = 1.5275; mean([10, 12]) = 11, std = 1.4142
    const d = datasetFromRows('G', [['Behandeling', 'Lengte (cm)'], ['A', '1'], ['B', '10'], ['A', '2'], ['A', '4'], ['B', '12'], ['', '99']], true)
    const g = groupBy(d, d.columns[0]!.id, { mean: 'Gemiddelde', sd: 'SD', n: 'n' }, 'Per behandeling')
    expect(g.columns.map((c) => c.name)).toEqual(['Behandeling', 'Lengte: gemiddelde', 'Lengte: SD', 'Lengte: n'])
    expect(g.rows).toEqual([['A', '2,3', '1,5', '3'], ['B', '11,0', '1,4', '2']])
  })
})
