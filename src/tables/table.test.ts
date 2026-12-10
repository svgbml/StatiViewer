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

const metEenheid = datasetFromRows(
  'Bradford',
  [
    ['BSA (µg/ml)', 'A595 1 (AU)', 'A595 2 (AU)'],
    ['0', '0,450', '0,467'],
    ['100', '0,540', '0,567'],
  ],
  true,
)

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
    // v0.23.0: de groepsnaam staat als kopje boven de drie kolommen.
    expect(t.headers).toEqual(['Concentratie (mg/L)', 'Gemiddelde', 'SD', 'n', 'Opmerking'])
    expect(t.spans).toEqual([{ label: 'Meting', from: 1, to: 3 }])
    expect(t.rows[1]!.slice(0, 4)).toEqual(['2', '0,1025', '0,0021', '2'])
    expect(t.rows[2]![3]).toBe('2')
  })

  it('biedt de berekende kolommen aan als keuze', () => {
    expect(tableColumns(ds, 'means').map((c) => c.key)).toContain(`g:${groep}:sd`)
  })

  it('zet de eenheid van de herhalingen bij gemiddelde en SD', () => {
    const t = buildTable(metEenheid, newTable(metEenheid, 'means', 'Tabel 1'), 'nl')
    expect(t.headers).toEqual(['BSA (µg/ml)', 'Gemiddelde (AU)', 'SD (AU)', 'n'])
    expect(t.spans).toEqual([{ label: 'A595', from: 1, to: 3 }])
    const samen = buildTable(metEenheid, { ...newTable(metEenheid, 'means', 'Tabel 1'), meanSd: true }, 'nl')
    expect(samen.headers).toEqual(['BSA (µg/ml)', 'Gemiddelde ± SD (AU)', 'n'])
    const inCellen = buildTable(metEenheid, { ...newTable(metEenheid, 'means', 'Tabel 1'), unitsInCells: true }, 'nl')
    expect(inCellen.headers).toEqual(['BSA', 'Gemiddelde', 'SD', 'n'])
  })
})

describe('samenvatting', () => {
  it('geeft per kolom en per groep n, gemiddelde, SD, mediaan, minimum en maximum', () => {
    const t = buildTable(ds, newTable(ds, 'summary', 'Tabel 1'), 'nl')
    expect(t.headers).toEqual(['', 'n', 'Gemiddelde', 'SD', 'Mediaan', 'Min.', 'Max.'])
    expect(t.rows.map((r) => r[0])).toEqual(['Concentratie (mg/L)', 'Meting, alle herhalingen'])
    expect(t.rows[0]!.slice(1)).toEqual(['3', '2,0', '2,0', '2,0', '0', '4'])
    expect(t.rows[1]![1]).toBe('7')
  })

  it('zet de eenheid van de herhalingen in het label', () => {
    const t = buildTable(metEenheid, newTable(metEenheid, 'summary', 'Tabel 1'), 'nl')
    expect(t.rows.map((r) => r[0])).toEqual(['BSA (µg/ml)', 'A595 (AU), alle herhalingen'])
  })
})

describe('naar Word en CSV', () => {
  const table = { ...newTable(ds, 'data', 'Tabel 1'), caption: 'Absorbantie <per> concentratie' }
  const t = buildTable(ds, table, 'nl')

  it('maakt een HTML-tabel met bijschrift die Word als echte tabel plakt', () => {
    const html = toHtml(t, 'Tabel 1.', table.caption)
    expect(html).toContain('<table')
    expect(html).toContain('<b>Tabel 1.</b> Absorbantie &lt;per&gt; concentratie')
    // Kopjesrij (Meting boven de drie herhalingen), kop en drie rijen.
    expect(html.match(/<tr/g)).toHaveLength(5)
    expect(html).toContain('colspan="3"')
    expect(html).toContain('<td style="text-align:right')
  })

  it('schrijft de tabel zoals getoond als CSV', () => {
    expect(toTableCsv(t).split('\r\n')[1]).toBe('0;0,002;0,004;0,001;blanco')
  })
})

describe('mooie tabellen (v0.23.0)', () => {
  const lab = datasetFromRows(
    'Mix',
    [
      ['Duo', 'Gen', 'SNP', 'Component', 'Volume (µl)', 'Positie'],
      ['Duo 1', 'BRCA1', 'rs80357713', 'Buffer', '4', '33951588'],
      ['Duo 1', 'BRCA1', 'rs1799950', 'Primer', '1', '-1200'],
      ['Duo 2', 'TP53', 'rs1042522', 'Water', '15', '7579472'],
    ],
    true,
  )
  const key = (i: number) => `c:${lab.columns[i]!.id}`

  it('scheidt duizendtallen vanaf 10 000 en schrijft een echt minteken', () => {
    const t = buildTable(lab, newTable(lab, 'data', 'T'), 'nl')
    expect(t.rows.map((r) => r[5])).toEqual(['33.951.588', '−1200', '7.579.472'])
    expect(buildTable(lab, newTable(lab, 'data', 'T'), 'en').rows[0]![5]).toBe('33,951,588')
  })

  it('zet eenheden in de kop of in de cellen', () => {
    expect(buildTable(lab, newTable(lab, 'data', 'T'), 'nl').headers[4]).toBe('Volume (µl)')
    const t = buildTable(lab, { ...newTable(lab, 'data', 'T'), unitsInCells: true }, 'nl')
    expect(t.headers[4]).toBe('Volume')
    expect(t.rows[0]![4]).toBe('4 µl')
  })

  it('maakt een totaalrij met de som van elke getalkolom', () => {
    const t = buildTable(lab, { ...newTable(lab, 'data', 'T'), columns: [key(3), key(4)], total: true }, 'nl')
    expect(t.totalRow).toEqual(['Totaal', '20'])
    const html = toHtml(t, '', '', { style: 'practicum' })
    expect(html).toContain('<td style="text-align:left;padding:3pt 8pt;font-weight:bold;border-top:1pt solid #000;">Totaal</td>')
  })

  it('zet gennamen cursief en maakt van rs-nummers een link naar dbSNP', () => {
    const t = buildTable(lab, newTable(lab, 'data', 'T'), 'nl')
    expect(t.italic).toEqual([false, true, false, false, false, false])
    const html = toHtml(t, '', '', { style: 'practicum' })
    expect(html).toContain('<i>BRCA1</i>')
    expect(html).toContain('<a href="https://www.ncbi.nlm.nih.gov/snp/rs80357713" target="_blank" rel="noopener noreferrer">rs80357713</a>')
  })

  it('voegt gelijke cellen in de eerste kolom samen en tekent een lijn na de eerste kolom', () => {
    const t = buildTable(lab, newTable(lab, 'data', 'T'), 'nl')
    const html = toHtml(t, '', '', { style: 'practicum', merge: true, firstLine: true })
    expect(html.match(/rowspan="2"/g)).toHaveLength(1)
    expect(html.match(/>Duo 1</g)).toHaveLength(1)
    expect(html).toContain('border-right:0.75pt solid #808080')
  })

  it('kopjes over kolommen, zelf gekozen', () => {
    const t = buildTable(lab, { ...newTable(lab, 'data', 'T'), spans: [{ label: 'Variant', from: key(1), to: key(2) }] }, 'nl')
    expect(t.spans).toEqual([{ label: 'Variant', from: 1, to: 2 }])
  })

  it('practicumstijl: lichtblauwe kop, grijze zebrarijen, één rand', () => {
    const html = toHtml(buildTable(lab, newTable(lab, 'data', 'T'), 'nl'), '', '', { style: 'practicum' })
    expect(html).toContain('background:#DDEBF7')
    expect(html.match(/background:#F2F2F2/g)!.length).toBe(6)
    expect(html).toContain('<table style="border-collapse:collapse;border:0.75pt solid #808080">')
  })

  it('gemiddelde ± SD in één cel', () => {
    const t = buildTable(ds, { ...newTable(ds, 'means', 'T'), meanSd: true }, 'nl')
    expect(t.headers).toEqual(['Concentratie (mg/L)', 'Gemiddelde ± SD', 'n', 'Opmerking'])
    expect(t.rows[1]!.slice(1, 3)).toEqual(['0,1025 ± 0,0021', '2'])
  })

  it('kolommen samenvoegen en splitsen', () => {
    const joined = buildTable(lab, { ...newTable(lab, 'data', 'T'), columns: [key(1), key(2)], joins: [{ a: key(1), b: key(2), sep: ' / ' }] }, 'nl')
    expect(joined.headers).toEqual(['Gen / SNP'])
    expect(joined.rows[0]).toEqual(['BRCA1 / rs80357713'])
    const split = buildTable(lab, { ...newTable(lab, 'data', 'T'), columns: [key(0)], splits: [{ key: key(0), sep: ' ' }] }, 'nl')
    expect(split.headers).toEqual(['Duo 1', 'Duo 2'])
    expect(split.rows[2]).toEqual(['Duo', '2'])
    expect(split.align).toEqual(['left', 'right'])
  })

  it('een tabel met de uitkomsten van meerdere toetsen', () => {
    const rows = [
      { name: 'Welch t-toets', comparison: 'A en B', statistic: 't = 2,31', df: '8,2', p: '0,049' },
      { name: 'Mann-Whitney U-toets', comparison: 'A en B', statistic: 'U = 4', df: '', p: '0,063' },
    ]
    const t = buildTable(lab, newTable(lab, 'tests', 'T'), 'nl', undefined, rows)
    expect(t.headers).toEqual(['Toets', 'Vergelijking', 'Toetsgrootheid', 'df', 'p', 'Effectgrootte'])
    expect(t.rows[1]).toEqual(['Mann-Whitney U-toets', 'A en B', 'U = 4', '', '0,063', ''])
    const h = buildTable(lab, { ...newTable(lab, 'tests', 'T'), correction: 'holm' }, 'nl', undefined, rows)
    expect(h.headers).toEqual(['Toets', 'Vergelijking', 'Toetsgrootheid', 'df', 'p', 'p (Holm)', 'Effectgrootte'])
  })
})
