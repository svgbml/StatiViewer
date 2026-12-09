import { describe, expect, it } from 'vitest'
import { datasetFromRows, sortRows } from './dataset'
import { cellMeta, clearRange, fillDown, fillSeries, findCells, insertRow, moveColumn, normalize, rangeText, removeRows, replaceCells, setCellMeta, setRowsHidden } from './grid'

const make = () =>
  datasetFromRows('D', [['Monster', 'Concentratie (mg/L)', 'A'], ['M1', '0', '0,12'], ['M2', '2', '0,25'], ['M3', '4', '⊘0,90'], ['blanco', '', '0,01']], true)

describe('reeks doortrekken (vulgreepje)', () => {
  it('rekenkundige reeks met de stap tussen de laatste twee', () => {
    expect(fillSeries(['0', '50', '100'], 3)).toEqual(['150', '200', '250'])
    expect(fillSeries(['0,5', '1,0'], 2)).toEqual(['1,5', '2,0'])
    expect(fillSeries(['10', '8'], 3)).toEqual(['6', '4', '2'])
  })
  it('meetkundige reeks (verdunningen)', () => {
    expect(fillSeries(['1', '10', '100'], 2)).toEqual(['1000', '10000'])
    expect(fillSeries(['1', '0,5', '0,25'], 2)).toEqual(['0,125', '0,0625'])
  })
  it('één getal: gehele getallen lopen op, andere blijven gelijk', () => {
    expect(fillSeries(['7'], 3)).toEqual(['8', '9', '10'])
    expect(fillSeries(['2,5'], 2)).toEqual(['2,5', '2,5'])
  })
  it('tekst met een nummer loopt door, met voorloopnullen', () => {
    expect(fillSeries(['Monster 1'], 2)).toEqual(['Monster 2', 'Monster 3'])
    expect(fillSeries(['B02', 'B04'], 2)).toEqual(['B06', 'B08'])
  })
  it('andere tekst wordt herhaald', () => {
    expect(fillSeries(['a', 'b'], 5)).toEqual(['a', 'b', 'a', 'b', 'a'])
  })
  it('vult een kolom, en maakt rijen bij als dat nodig is', () => {
    const ds = make()
    fillDown(ds, 1, [0, 1], [2, 3, 4])
    expect(ds.rows.map((r) => r[1])).toEqual(['0', '2', '4', '6', '8'])
  })
})

describe('zoeken en vervangen', () => {
  it('vindt cellen, ook met een uitsluitteken, en zonder hoofdlettergevoeligheid', () => {
    const ds = make()
    expect(findCells(ds, 'm')).toEqual([{ r: 0, c: 0 }, { r: 1, c: 0 }, { r: 2, c: 0 }])
    expect(findCells(ds, '0,90', { whole: true })).toEqual([{ r: 2, c: 2 }])
    expect(findCells(ds, 'M', { matchCase: true })).toHaveLength(3)
  })
  it('vervangt en houdt het uitsluitteken', () => {
    const ds = make()
    expect(replaceCells(ds, '0,', '0.')).toBe(4)
    expect(ds.rows[2]![2]).toBe('⊘0.90')
    expect(replaceCells(ds, 'blanco', 'Blanco', { whole: true })).toBe(1)
    expect(ds.rows[3]![0]).toBe('Blanco')
  })
  it('speciale tekens in de zoektekst zijn gewone tekens', () => {
    const ds = datasetFromRows('D', [['A'], ['1.5'], ['105']], true)
    expect(findCells(ds, '1.5')).toEqual([{ r: 0, c: 0 }])
    expect(replaceCells(ds, '$', 'x')).toBe(0)
  })
})

describe('rijen, kolommen en opmerkingen', () => {
  it('opmerkingen en verborgen rijen schuiven mee bij verwijderen, invoegen en sorteren', () => {
    const ds = make()
    const id = ds.columns[2]!.id
    setCellMeta(ds, 2, id, { note: 'luchtbel', color: 'red' })
    setRowsHidden(ds, [3], true)
    removeRows(ds, [0])
    expect(cellMeta(ds, 1, id)).toEqual({ note: 'luchtbel', color: 'red' })
    expect(ds.hiddenRows).toEqual([2])
    insertRow(ds, 0)
    expect(cellMeta(ds, 2, id)?.note).toBe('luchtbel')
    expect(ds.hiddenRows).toEqual([3])
    sortRows(ds, 1, -1)
    // Na sorteren aflopend op concentratie: 4, 2, dan de lege cellen.
    expect(ds.rows[0]![1]).toBe('4')
    expect(cellMeta(ds, 0, id)?.note).toBe('luchtbel')
  })
  it('een lege opmerking zonder kleur haalt de cel weg; onbekende kleuren tellen niet', () => {
    const ds = make()
    setCellMeta(ds, 0, ds.columns[0]!.id, { note: 'x' })
    setCellMeta(ds, 0, ds.columns[0]!.id, { note: ' ', color: 'purple' as never })
    expect(ds.cells).toEqual({})
  })
  it('verplaatst een kolom met zijn cellen', () => {
    const ds = make()
    moveColumn(ds, 2, 0)
    expect(ds.columns.map((c) => c.name)).toEqual(['A', 'Monster', 'Concentratie'])
    expect(ds.rows[0]).toEqual(['0,12', 'M1', '0'])
  })
})

describe('een blok cellen', () => {
  it('kopieert als tekst met tabs, zonder verborgen rijen en kolommen', () => {
    const ds = make()
    setRowsHidden(ds, [1], true)
    ds.columns[1]!.hidden = true
    expect(rangeText(ds, normalize({ r: 2, c: 2 }, { r: 0, c: 0 }))).toBe('M1\t0,12\nM3\t0,90')
  })
  it('wist een blok, maar geen berekende kolom', () => {
    const ds = make()
    ds.columns[1]!.formula = { op: 'log', a: ds.columns[2]!.id } as never
    expect(clearRange(ds, { r0: 0, c0: 0, r1: 1, c1: 1 })).toBe(2)
    expect(ds.rows[0]).toEqual(['', '0', '0,12'])
  })
})
