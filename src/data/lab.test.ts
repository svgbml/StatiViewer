import { describe, expect, it } from 'vitest'
import { evaluate } from './formula'
import { parseTable } from './dataset'
import { type Layout, findDataBlock, findPlates, heat, ocrToRows, parseLabText, plateToDataset, plateWorksheetHtml, seriesFor, sheetsCsvUrl, wellName } from './lab'

// Zoals een export van een BioTek-platereader (Gen5): apparaatinformatie, dan de plaat met de golflengte erachter.
const CONC = [0, 25, 125, 250, 500, 750, 1000, 1500]
const A = [0.102, 0.131, 0.215, 0.318, 0.512, 0.701, 0.88, 1.247]
const B = [0.098, 0.127, 0.221, 0.322, 0.508, 0.709, 0.892, 1.239]
const gen5 = [
  'Software Version\t3.11.19',
  'Experiment File Path:\tC:\\Data\\BCA.xpt',
  'Plate Number\tPlate 1',
  'Date\t9-12-2026',
  'Reader Type:\tSynergy HTX',
  '',
  'Results',
  '\t1\t2\t3\t4\t5\t6\t7\t8\t9\t10\t11\t12',
  ...'ABCDEFGH'.split('').map((l, i) => [l, A[i], B[i], i === 0 ? 0.4 : '', i === 0 ? 0.41 : '', ...Array(8).fill(''), '562'].join('\t')),
].join('\r\n')

describe('platen in een export', () => {
  it('vindt een 96-wellsplaat tussen de apparaatinformatie', () => {
    const plates = findPlates(parseLabText(gen5))
    expect(plates).toHaveLength(1)
    expect(plates[0]!.values).toHaveLength(8)
    expect(plates[0]!.values[0]).toHaveLength(12)
    expect(plates[0]!.values[7]![1]).toBe('1.239')
    expect(plates[0]!.label).toBe('Results')
  })
  it('ook met <> in de hoek en meerdere platen (Tecan)', () => {
    const one = (label: string, v: string) => [label, ['<>', ...Array.from({ length: 12 }, (_, i) => String(i + 1))].join(';'), ...'ABCDEFGH'.split('').map((l) => [l, ...Array(12).fill(v)].join(';'))]
    const rows = parseLabText([...one('450 nm', '0,5'), '', ...one('620 nm', '0,1')].join('\n'))
    const plates = findPlates(rows)
    expect(plates.map((p) => p.label)).toEqual(['450 nm', '620 nm'])
    expect(plates[1]!.values[3]![5]).toBe('0,1')
  })
  it('een lijst met wells', () => {
    const text = ['Well,Abs', ...Array.from({ length: 96 }, (_, i) => `${'ABCDEFGH'[Math.floor(i / 12)]}${String((i % 12) + 1).padStart(2, '0')},${(i / 100).toFixed(2)}`)].join('\n')
    const p = findPlates(parseLabText(text))[0]!
    expect(p.values[1]![0]).toBe('0.12')
    expect(p.values[7]![11]).toBe('0.95')
  })
})

describe('plaat naar dataset', () => {
  it('standaarden, monsters en herhalingen, met terugrekenen', () => {
    const plate = findPlates(parseLabText(gen5))[0]!
    const layout: Layout = {}
    CONC.forEach((c, r) => [0, 1].forEach((col) => (layout[wellName(r, col)] = { role: 'standard', conc: c })))
    layout.A3 = layout.A4 = { role: 'sample', name: 'Monster 1' }
    const ds = plateToDataset(plate, layout, { name: 'BCA', sample: 'Monster', standard: 'Standaard', conc: 'Concentratie', unit: 'µg/mL', value: 'Absorbantie', blank: 'Blanco', computed: 'Berekend', locale: 'nl' })
    expect(ds.columns.map((c) => c.name)).toEqual(['Monster', 'Concentratie', 'Absorbantie 1', 'Absorbantie 2', 'Berekend'])
    expect(ds.rows[0]!.slice(0, 4)).toEqual(['Standaard 0', '0', '0.102', '0.098'])
    expect(ds.rows[8]!.slice(0, 4)).toEqual(['Monster 1', '', '0.4', '0.41'])
    // NumPy 2.5.3: polyfit op de gemiddelden geeft y = 0,00076047x + 0,11938205; (0,405 − b)/a = 375,58.
    const back = evaluate(ds, ds.columns[4]!)
    expect(back.v[8]).toBeCloseTo(375.5816, 3)
  })
  it('een reeks waarden en namen', () => {
    expect(seriesFor('0; 1; 2,5', 4, true)).toEqual(['0', '1', '2,5', ''])
    expect(seriesFor('M1', 3, false)).toEqual(['M1', 'M2', 'M3'])
    expect(seriesFor('5', 2, true)).toEqual(['5', '5'])
  })
  it('heatmapkleuren van wit naar teal', () => {
    expect(heat(0, 0, 1)).toBe('rgb(255, 255, 255)')
    expect(heat(1, 0, 1)).toBe('rgb(13, 148, 136)')
    expect(heat(null, 0, 1)).toBe('#FFFFFF')
  })
})

describe('spectrofotometer en andere bronnen', () => {
  it('slaat de apparaatinformatie over en houdt de kopregel', () => {
    const text = 'Instrument;UV-1900\nDatum;9-12-2026\nMonster;Chlorofyl\n\nGolflengte (nm);Abs\n400;0,512\n410;0,634\n420;0,701\n\nEinde van de meting'
    const { rows, skipped } = findDataBlock(parseLabText(text))
    expect(rows).toEqual([['Golflengte (nm)', 'Abs'], ['400', '0,512'], ['410', '0,634'], ['420', '0,701']])
    expect(skipped.map((r) => r[0])).toEqual(['Instrument', 'Datum', 'Monster', 'Einde van de meting'])
  })
  it('maakt van een deellink van Google Sheets een CSV-adres, en weigert andere adressen', () => {
    expect(sheetsCsvUrl('https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOp_-x/edit#gid=123')).toBe('https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOp_-x/gviz/tq?tqx=out:csv&gid=123')
    expect(sheetsCsvUrl('https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOp_-x/edit')).toBe('https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOp_-x/gviz/tq?tqx=out:csv')
    expect(sheetsCsvUrl('http://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOp/edit')).toBeNull()
    expect(sheetsCsvUrl('https://evil.example/spreadsheets/d/1AbCdEfGhIjKlMnOp/edit')).toBeNull()
    expect(sheetsCsvUrl('geen link')).toBeNull()
  })
  it('maakt van herkende tekst een tabel, en verbetert O en l in getallen', () => {
    expect(ocrToRows('Tijd (h)   0D600\n0    0,O5\n1    0,l2\n')).toEqual([['Tijd (h)', 'OD600'], ['0', '0,05'], ['1', '0,12']])
  })
})

describe('werkblad voor een plaatindeling (v0.41.0)', () => {
  it('toont de plaat en een lijst per waarde, met ge-escapete namen', () => {
    const html = plateWorksheetHtml(
      { id: 'x', name: 'Proef <1>', rows: 8, cols: 12, layout: { A1: { role: 'standard', conc: 0.5 }, A2: { role: 'standard', conc: 0.5 }, B1: { role: 'blank' }, C1: { role: 'sample', name: '<img src=x>' } } },
      { title: 'Plaatindeling', date: 'Datum:', who: 'Naam:', standard: 'Standaard', blank: 'Blanco', sample: 'Monster', empty: '', unit: 'µg/mL' },
    )
    expect(html).toContain('Proef &#60;1&#62;')
    expect(html).not.toContain('<img')
    expect(html).toContain('<b>Standaard 0,5 µg/mL</b>: A1, A2')
    expect(html.match(/<td class="w/g)).toHaveLength(96)
  })
})

describe('ongelijke groepen', () => {
  const rows = (...r: string[][]) => r.map((c) => c.join(String.fromCharCode(9))).join(String.fromCharCode(10))
  it('houdt een rij met één getal aan het eind van het blok', () => {
    const r = parseTable(rows(['Licht', 'Donker'], ['12,1', '11,2'], ['14,3', '12,0'], ['', '12,2'], ['12,4', '']), 'paste')
    const b = findDataBlock(r)
    expect(b.rows).toHaveLength(5)
    expect(b.skipped).toEqual([])
    // Apparaatinformatie met tekst blijft eruit.
    expect(findDataBlock(parseTable(rows(['1', '2'], ['3', '4'], ['Temperatuur', '25']), 'paste')).skipped).toEqual([['Temperatuur', '25']])
  })
})
