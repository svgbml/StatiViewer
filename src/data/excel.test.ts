import { describe, expect, it } from 'vitest'
import { utils, write } from 'xlsx'
import { datasetFromRows } from './dataset'
import { readWorkbook, writeDatasetsWorkbook, writeWorkbook } from './excel'

function workbook(sheets: Record<string, unknown[][]>) {
  const wb = utils.book_new()
  for (const [name, rows] of Object.entries(sheets)) utils.book_append_sheet(wb, utils.aoa_to_sheet(rows), name)
  return write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer
}

describe('Excelbestand lezen', () => {
  const bestand = workbook({
    IJklijn: [
      ['Concentratie (mg/L)', 'Meting 1'],
      [0, 0.002],
      [2, 0.101],
    ],
    Notities: [['Alleen tekst']],
  })

  it('geeft alle tabbladen met hun cellen', () => {
    const sheets = readWorkbook(bestand, ',')
    expect(sheets.map((s) => s.name)).toEqual(['IJklijn', 'Notities'])
    expect(sheets[0]!.rows).toEqual([
      ['Concentratie (mg/L)', 'Meting 1'],
      ['0', '0,002'],
      ['2', '0,101'],
    ])
  })

  it('schrijft getallen met een punt als de uitvoer Engels is', () => {
    expect(readWorkbook(bestand, '.')[0]!.rows[1]).toEqual(['0', '0.002'])
  })
})

describe('Excelbestand schrijven', () => {
  it('geeft na teruglezen dezelfde kolommen en waarden', () => {
    const ds = datasetFromRows('IJklijn', [['Conc (mg/L)', 'Opmerking'], ['0,5', 'blanco'], ['fout', ''], ['2', 'x']], true)
    const [sheet] = readWorkbook(writeWorkbook(ds), ',')
    expect(sheet!.name).toBe('IJklijn')
    expect(sheet!.rows).toEqual([
      ['Conc (mg/L)', 'Opmerking'],
      ['0,5', 'blanco'],
      ['fout', ''],
      ['2', 'x'],
    ])
  })
})

describe('reservekopie', () => {
  it('zet elke dataset op een eigen tabblad, ook bij dezelfde naam', () => {
    const a = datasetFromRows('IJklijn', [['x'], ['1']], true)
    const b = datasetFromRows('IJklijn', [['y'], ['2']], true)
    const c = datasetFromRows('Monsters: week 1/2', [['z'], ['3']], true)
    const sheets = readWorkbook(writeDatasetsWorkbook([a, b, c]), ',')
    expect(sheets.map((s) => s.name)).toEqual(['IJklijn', 'IJklijn 2', 'Monsters  week 1 2'])
    expect(sheets[1]!.rows).toEqual([['y'], ['2']])
  })
})
