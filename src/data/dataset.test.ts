import { describe, expect, it } from 'vitest'
import {
  columnValues,
  sortRows,
  insertColumn,
  datasetFromRows,
  headerLabel,
  parseNumber,
  parseTable,
  splitHeader,
  toCsv,
} from './dataset'

const BOM = String.fromCharCode(0xfeff)

describe('getallen lezen', () => {
  it.each([
    ['0,002', 0.002],
    ['0.002', 0.002],
    ['-1,5', -1.5],
    ['−1,5', -1.5],
    ['12', 12],
    [' 3,25 ', 3.25],
    ['1.234,5', 1234.5],
    ['1,234.5', 1234.5],
    ['1 234,5', 1234.5],
    ['1,2E-3', 0.0012],
    ['2.5e3', 2500],
    [',5', 0.5],
  ])('%s wordt %d', (tekst, getal) => {
    expect(parseNumber(tekst)).toBeCloseTo(getal, 10)
  })

  it.each(['', '  ', 'n.v.t.', 'abc', '1,2,3', '0x10', '1..2', 'Infinity', '12 mg'])('"%s" is geen getal', (tekst) => {
    expect(parseNumber(tekst)).toBeNull()
  })
})

describe('kolomkoppen', () => {
  it('splitst naam en eenheid', () => {
    expect(splitHeader('Concentratie (mg/L)')).toEqual({ name: 'Concentratie', unit: 'mg/L' })
    expect(splitHeader('  Tijd(s) ')).toEqual({ name: 'Tijd', unit: 's' })
  })

  it('laat de eenheid leeg zonder haakjes', () => {
    expect(splitHeader('Meting 1')).toEqual({ name: 'Meting 1', unit: '' })
  })

  it('kijkt alleen naar haakjes aan het eind', () => {
    expect(splitHeader('Groei (dag 1) totaal')).toEqual({ name: 'Groei (dag 1) totaal', unit: '' })
  })

  it('zet naam en eenheid weer samen', () => {
    expect(headerLabel({ name: 'Concentratie', unit: 'mg/L' })).toBe('Concentratie (mg/L)')
    expect(headerLabel({ name: 'Meting 1', unit: '' })).toBe('Meting 1')
  })
})

describe('tekst als tabel lezen', () => {
  it('leest cellen die uit Excel geplakt zijn', () => {
    const tekst = 'Concentratie (mg/L)\tMeting 1\r\n0\t0,002\r\n2\t0,101\r\n'
    expect(parseTable(tekst)).toEqual([
      ['Concentratie (mg/L)', 'Meting 1'],
      ['0', '0,002'],
      ['2', '0,101'],
    ])
  })

  it('leest een cel met een regeleinde tussen aanhalingstekens', () => {
    expect(parseTable('"Naam\nlang"\tB\n1\t2')).toEqual([
      ['Naam\nlang', 'B'],
      ['1', '2'],
    ])
  })

  it('leest een Nederlandse CSV met puntkomma', () => {
    expect(parseTable('x;y\n1;0,5\n2;1,5\n')).toEqual([
      ['x', 'y'],
      ['1', '0,5'],
      ['2', '1,5'],
    ])
  })

  it('leest een Engelse CSV met komma en aanhalingstekens', () => {
    expect(parseTable('naam,waarde\n"Smit, J.",1.5\n"zei ""hoi""",2\n')).toEqual([
      ['naam', 'waarde'],
      ['Smit, J.', '1.5'],
      ['zei "hoi"', '2'],
    ])
  })

  it('maakt rijen even lang en laat lege rijen en kolommen aan het eind weg', () => {
    expect(parseTable('a\tb\t\n1\n\n\n')).toEqual([
      ['a', 'b'],
      ['1', ''],
    ])
  })
})

describe('dataset maken', () => {
  const rijen = [
    ['Concentratie (mg/L)', 'Meting 1', 'Meting 2', 'Meting 3', 'Opmerking'],
    ['0', '0,002', '0,004', '', 'blanco'],
    ['2', '0,101', 'fout', '0,104', ''],
    ['4', '0,198', '0,203', '0,195', 'troebel'],
  ]

  it('haalt namen en eenheden uit de eerste rij', () => {
    const ds = datasetFromRows('IJklijn', rijen, true)
    expect(ds.name).toBe('IJklijn')
    expect(ds.columns.map((c) => [c.name, c.unit])).toEqual([
      ['Concentratie', 'mg/L'],
      ['Meting 1', ''],
      ['Meting 2', ''],
      ['Meting 3', ''],
      ['Opmerking', ''],
    ])
    expect(ds.rows).toHaveLength(3)
  })

  it('herkent getal- en tekstkolommen', () => {
    const ds = datasetFromRows('IJklijn', rijen, true)
    expect(ds.columns.map((c) => c.kind)).toEqual(['number', 'number', 'number', 'number', 'text'])
  })

  it('stelt herhalingen voor bij genummerde kolommen', () => {
    const ds = datasetFromRows('IJklijn', rijen, true)
    expect(ds.groups).toHaveLength(1)
    expect(ds.groups[0]!.name).toBe('Meting')
    const groep = ds.groups[0]!.id
    expect(ds.columns.map((c) => c.group === groep)).toEqual([false, true, true, true, false])
  })

  it('noemt kolommen zelf als de eerste rij geen namen bevat', () => {
    const ds = datasetFromRows('Data', [['1', '2'], ['3', '4']], false)
    expect(ds.columns.map((c) => c.name)).toEqual(['Kolom 1', 'Kolom 2'])
    expect(ds.rows).toEqual([['1', '2'], ['3', '4']])
  })

  it('past de cellen zelf niet aan', () => {
    const ds = datasetFromRows('IJklijn', rijen, true)
    expect(ds.rows[1]).toEqual(['2', '0,101', 'fout', '0,104', ''])
  })
})

describe('waarden van een kolom', () => {
  it('slaat lege en foute cellen over en telt wat meetelt', () => {
    const ds = datasetFromRows('d', [['A'], ['1,5'], [''], ['x'], ['2']], true)
    expect(columnValues(ds, 0)).toEqual({ values: [1.5, 2], n: 2, invalid: 1, empty: 1, excluded: 0 })
  })
})

describe('CSV-export', () => {
  it('schrijft kopjes met eenheid en de cellen zoals ingevoerd', () => {
    const ds = datasetFromRows('d', [['Conc (mg/L)', 'Opmerking'], ['0,5', 'a;b'], ['1', 'zei "ja"']], true)
    expect(toCsv(ds)).toBe(BOM + 'Conc (mg/L);Opmerking\r\n0,5;"a;b"\r\n1;"zei ""ja"""\r\n')
  })

  it('leest de eigen export terug als dezelfde dataset', () => {
    const ds = datasetFromRows('d', [['Conc (mg/L)', 'Meting 1', 'Meting 2'], ['0,5', '1', ''], ['1', 'x', '2']], true)
    const terug = datasetFromRows('d', parseTable(toCsv(ds)), true)
    expect(terug.columns.map(headerLabel)).toEqual(ds.columns.map(headerLabel))
    expect(terug.rows).toEqual(ds.rows)
  })
})

describe('plakken en CSV, gevonden bij de review', () => {
  it('splitst één geplakte kolom met decimale komma niet', () => {
    expect(parseTable('Massa (g)\r\n1,25\r\n2,5\r\n', 'paste')).toEqual([['Massa (g)'], ['1,25'], ['2,5']])
  })

  it('kijkt voor het scheidingsteken niet binnen aanhalingstekens', () => {
    expect(parseTable('naam,waarde\n"a\tb",1\n')).toEqual([['naam', 'waarde'], ['a\tb', '1']])
    expect(parseTable('"a;b",c\n1,2\n')).toEqual([['a;b', 'c'], ['1', '2']])
  })

  it('haalt een BOM aan het begin weg', () => {
    expect(parseTable(BOM + 'x;y\n1;2')).toEqual([['x', 'y'], ['1', '2']])
  })

  it('begint de CSV-export met een BOM voor Excel', () => {
    expect(toCsv(datasetFromRows('d', [['T (°C)'], ['1']], true)).charCodeAt(0)).toBe(0xfeff)
  })
})

describe('rijen sorteren', () => {
  const make = () => datasetFromRows('d', [['Conc', 'Naam'], ['10', 'b'], ['', 'a'], ['2', 'monster 10'], ['x', 'c'], ['2,5', 'monster 9']], true)

  it('sorteert getallen oplopend en zet lege en foute cellen onderaan', () => {
    const ds = make()
    sortRows(ds, 0, 1)
    expect(ds.rows.map((r) => r[0])).toEqual(['2', '2,5', '10', '', 'x'])
  })

  it('sorteert aflopend, met lege cellen nog steeds onderaan', () => {
    const ds = make()
    sortRows(ds, 0, -1)
    expect(ds.rows.map((r) => r[0]).slice(0, 3)).toEqual(['10', '2,5', '2'])
  })

  it('sorteert tekst met getallen op een natuurlijke manier', () => {
    const ds = make()
    ds.columns[1]!.kind = 'text'
    sortRows(ds, 1, 1)
    expect(ds.rows.map((r) => r[1])).toEqual(['a', 'b', 'c', 'monster 9', 'monster 10'])
  })
})

describe('kolom invoegen', () => {
  it('noemt de kolom na Meting 2 Meting 3, in dezelfde groep en met dezelfde eenheid', () => {
    const ds = datasetFromRows('d', [['c', 'Meting 1 (AU)', 'Meting 2 (AU)'], ['1', '2', '3']], true)
    insertColumn(ds, 3)
    expect(ds.columns[3]).toMatchObject({ name: 'Meting 3', unit: 'AU', group: ds.columns[1]!.group })
    expect(ds.rows[0]).toEqual(['1', '2', '3', ''])
  })

  it('kiest een gewone naam als het volgende nummer al bestaat', () => {
    const ds = datasetFromRows('d', [['Meting 1', 'Meting 2'], ['1', '2']], true)
    insertColumn(ds, 1)
    expect(ds.columns[1]!.name).toBe('Kolom 3')
  })
})

describe('rijen en kolommen omwisselen (v0.18.0)', () => {
  it('maakt van een liggende tabel een staande reeks', async () => {
    const { transposeDataset } = await import('./dataset')
    const ds = datasetFromRows('d', [['Concentratie (mg/L)', '0', '1', '2'], ['Abs', '0,01', '0,11', '0,2']], false)
    ds.columns[0]!.name = 'Grootheid'
    transposeDataset(ds)
    expect(ds.columns.map((c) => headerLabel(c))).toEqual(['Grootheid', 'Concentratie (mg/L)', 'Abs'])
    expect(ds.rows).toEqual([
      ['Kolom 2', '0', '0,01'],
      ['Kolom 3', '1', '0,11'],
      ['Kolom 4', '2', '0,2'],
    ])
    expect(ds.columns[1]!.kind).toBe('number')
  })
})

describe('herhalingen vanaf 10 (v0.51.0)', () => {
  it('Gewicht 1 tot en met Gewicht 12 is één groep', () => {
    const ds = datasetFromRows('D', [['Groep', ...Array.from({ length: 12 }, (_, i) => `Gewicht ${i + 1}`)], ['a', ...Array.from({ length: 12 }, () => '1')]], true)
    expect(ds.groups.map((g) => g.name)).toEqual(['Gewicht'])
    expect(ds.columns.filter((c) => c.group).length).toBe(12)
  })
})
