import { describe, expect, it } from 'vitest'
import { datasetFromRows } from '../data/dataset'
import { buildTable, newTable, tableColumns, toHtml, toTableCsv } from './table'

const ds = datasetFromRows(
  'IJklijn',
  [
    ['Concentratie (mg/L)', 'Meting 1', 'Meting 2', 'Meting 3', 'Opmerking'],
    ['0', '0,002', '0,004', '0,001', 'blanco'],
    ['2', '0,101', '', '0,104', ''],
    ['4', '0,198', 'fout', '0,195', 'troebel'],
  ],
  true,
)
const groep = ds.groups[0]!.id

describe('tabel van de dataset zoals ingevoerd', () => {
  it('toont kopjes met eenheid en getallen met vaste decimalen', () => {
    const t = buildTable(ds, newTable(ds, 'data', 'Tabel 1'), 'nl')
    expect(t.headers).toEqual(['Concentratie (mg/L)', 'Meting 1', 'Meting 2', 'Meting 3', 'Opmerking'])
    expect(t.rows[0]).toEqual(['0', '0,002', '0,004', '0,001', 'blanco'])
    expect(t.align).toEqual(['right', 'right', 'right', 'right', 'left'])
  })

  it('laat lege en foute cellen leeg', () => {
    const t = buildTable(ds, newTable(ds, 'data', 'Tabel 1'), 'nl')
    expect(t.rows[1]![2]).toBe('')
    expect(t.rows[2]![2]).toBe('')
  })

  it('gebruikt het gekozen aantal decimalen per kolom', () => {
    const table = newTable(ds, 'data', 'Tabel 1')
    table.decimals[`c:${ds.columns[1]!.id}`] = 1
    table.decimals[`c:${ds.columns[0]!.id}`] = 2
    const t = buildTable(ds, table, 'nl')
    expect(t.rows[1]!.slice(0, 2)).toEqual(['2,00', '0,1'])
  })

  it('toont alleen de gekozen kolommen', () => {
    const table = newTable(ds, 'data', 'Tabel 1')
    table.columns = [`c:${ds.columns[0]!.id}`, `c:${ds.columns[4]!.id}`]
    expect(buildTable(ds, table, 'nl').headers).toEqual(['Concentratie (mg/L)', 'Opmerking'])
  })

  it('schrijft een decimale punt in een Engelse tabel', () => {
    expect(buildTable(ds, newTable(ds, 'data', 'Tabel 1'), 'en').rows[0]![1]).toBe('0.002')
  })
})

describe('tabel met gemiddelde en SD per rij', () => {
  it('rekent per rij over de geldige herhalingen', () => {
    const t = buildTable(ds, newTable(ds, 'means', 'Tabel 1'), 'nl')
    expect(t.headers).toEqual(['Concentratie (mg/L)', 'Meting: gemiddelde', 'Meting: SD', 'Meting: n', 'Opmerking'])
    expect(t.rows[1]!.slice(0, 4)).toEqual(['2', '0,1025', '0,0021', '2'])
    expect(t.rows[2]![3]).toBe('2')
  })

  it('biedt de berekende kolommen aan als keuze', () => {
    expect(tableColumns(ds, 'means').map((c) => c.key)).toContain(`g:${groep}:sd`)
  })
})

describe('samenvatting', () => {
  it('geeft per kolom en per groep n, gemiddelde, SD, mediaan, minimum en maximum', () => {
    const t = buildTable(ds, newTable(ds, 'summary', 'Tabel 1'), 'nl')
    expect(t.headers).toEqual(['', 'n', 'Gemiddelde', 'SD', 'Mediaan', 'Min.', 'Max.'])
    expect(t.rows.map((r) => r[0])).toEqual(['Concentratie (mg/L)', 'Meting (alle herhalingen)'])
    expect(t.rows[0]!.slice(1)).toEqual(['3', '2,0', '2,0', '2,0', '0', '4'])
    expect(t.rows[1]![1]).toBe('7')
  })
})

describe('naar Word en CSV', () => {
  const table = { ...newTable(ds, 'data', 'Tabel 1'), caption: 'Absorbantie <per> concentratie' }
  const t = buildTable(ds, table, 'nl')

  it('maakt een HTML-tabel met bijschrift die Word als echte tabel plakt', () => {
    const html = toHtml(t, 'Tabel 1.', table.caption)
    expect(html).toContain('<table')
    expect(html).toContain('<b>Tabel 1.</b> Absorbantie &lt;per&gt; concentratie')
    expect(html.match(/<tr/g)).toHaveLength(4)
    expect(html).toContain('<td style="text-align:right')
  })

  it('schrijft de tabel zoals getoond als CSV', () => {
    expect(toTableCsv(t).split('\r\n')[1]).toBe('0;0,002;0,004;0,001;blanco')
  })
})
