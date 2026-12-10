import { strFromU8, unzipSync } from 'fflate'
import { describe, expect, it } from 'vitest'

import { newChart } from '../charts/builder'
import { datasetFromRows } from '../data/dataset'
import type { Project } from '../projects'
import { DUTCH_TEST, newTest } from '../stats/testOut'
import { DUTCH, newTable } from '../tables/table'
import { type ReportWords, pngSize, projectToDocxBytes } from './docx'

// Een PNG van 4 bij 2 pixels (alleen de kop telt voor de afmeting).
const PNG = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 4, 0, 0, 0, 2, 8, 6, 0, 0, 0])

const words = (): ReportWords => ({
  table: DUTCH,
  test: DUTCH_TEST,
  chart: { count: 'Aantal', value: 'Waarde' },
  tablePrefix: (n) => `Tabel ${n}.`,
  figurePrefix: (n) => `Figuur ${n}.`,
  results: 'Resultaten',
  notes: 'Notities',
  data: 'Gegevens',
  made: (d) => `Gemaakt met StatiViewer op ${d}`,
  methods: 'Methode',
  appendix: 'Bijlage: gegevens',
  references: 'Literatuur',
})

describe('Word-export', () => {
  it('leest de afmeting uit een PNG', () => {
    expect(pngSize(PNG)).toEqual({ width: 4, height: 2 })
  })

  it('zet tabellen, grafieken, toetsen en notities in volgorde, met nummers', async () => {
    const ds = datasetFromRows('Groei', [['Licht (cm)', 'Donker (cm)'], ['5,1', '6,2'], ['4,9', '6,8'], ['5,6', '5,9'], ['5,8', '7,1']], true)
    ds.notes = 'Gemeten op dag 7 & 14 <test>'
    const chart = newChart(ds, 'scatter', 'Grafiek 1')
    chart.caption = 'Lengte per plant'
    chart.alt = 'Spreidingsdiagram van donker tegen licht'
    const project: Project = {
      id: 'p',
      name: 'Proef',
      createdAt: 0,
      updatedAt: 0,
      datasets: [ds],
      charts: [chart],
      tables: [{ ...newTable(ds, 'summary', 'Tabel 1'), caption: 'Samenvatting', heat: 'columns', notes: 'Noot. Vier planten per groep.' }],
      tests: [{ ...newTest(ds, 'ttest', 'Toets 1'), caption: 'Licht tegen donker' }],
      figures: [],
    }
    let images = 0
    const bytes = await projectToDocxBytes(project, { site: 'nl', words, notes: true, data: true, image: async () => (images++, PNG), date: new Date(2026, 11, 9) })
    const files = unzipSync(bytes)
    const xml = strFromU8(files['word/document.xml']!)
    const text = [...xml.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join('|')
    expect(images).toBe(1)
    expect(Object.keys(files).some((f) => f.startsWith('word/media/'))).toBe(true)
    // De gegevens staan in de bijlage, zodat de nummers erboven niet verschuiven (v0.35.0).
    const order = ['Proef', 'Gemaakt met StatiViewer op 9 december 2026', 'Resultaten: Groei', 'Notities', 'Gemeten op dag 7 &amp; 14 &lt;test&gt;', 'Tabel 1.', 'Samenvatting', 'Figuur 1.', 'Lengte per plant', 'Tabel 2.', 'Licht tegen donker', 'Welch t-toets', 'Bijlage: gegevens', 'Tabel 3.', 'Gegevens: Groei']
    let at = -1
    for (const o of order) {
      const i = text.indexOf(o, at + 1)
      expect(i, o).toBeGreaterThan(at)
      at = i
    }
    expect(text).toContain('verschilt significant')
    // De alt-tekst staat bij de afbeelding (v0.50.0).
    expect(xml).toContain('descr="Spreidingsdiagram van donker tegen licht"')
    // Voetnoten en kleuren op waarde (v0.51.0).
    expect(text).toContain('Noot. Vier planten per groep.')
    expect(xml).toContain('w:fill="9ECAE1"')
  })

  it('laat notities en gegevens weg als dat niet gevraagd is', async () => {
    const ds = datasetFromRows('D', [['A'], ['1']], true)
    ds.notes = 'geheim'
    const project: Project = { id: 'p', name: 'P', createdAt: 0, updatedAt: 0, datasets: [ds] }
    const xml = strFromU8(unzipSync(await projectToDocxBytes(project, { site: 'nl', words, notes: false, data: false, image: async () => null }))['word/document.xml']!)
    expect(xml).not.toContain('geheim')
    expect(xml).not.toContain('Tabel 1.')
  })

  it('neemt de tabelstijl mee: Practicum met kleur, toetsentabel, totaalrij en cursief (v0.23.0)', async () => {
    const ds = datasetFromRows('Mix', [['Gen', 'Volume (µl)', 'Licht', 'Donker'], ['BRCA1', '1', '5,1', '6,2'], ['TP53', '2,5', '4,9', '6,8'], ['MYC', '0,5', '5,6', '5,9']], true)
    const project: Project = {
      id: 'p',
      name: 'Mix',
      createdAt: 0,
      updatedAt: 0,
      datasets: [ds],
      charts: [],
      tables: [{ ...newTable(ds, 'data', 'Tabel 1'), total: true }, newTable(ds, 'tests', 'Tabel 2')],
      tests: [newTest(ds, 'ttest', 'Toets 1')],
      figures: [],
    }
    const bytes = await projectToDocxBytes(project, { site: 'nl', words, notes: false, data: false, image: async () => null })
    const xml = strFromU8(unzipSync(bytes)['word/document.xml']!)
    expect(xml).toContain('w:fill="DDEBF7"')
    expect(xml).toContain('w:fill="F2F2F2"')
    expect(xml).toContain('w:color="808080"')
    expect(xml).toMatch(/<w:i\/>.*BRCA1/s)
    const text = [...xml.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1])
    expect(text).toContain('Totaal')
    expect(text).toContain('4,0')
    // De toetsentabel: één rij met de vergelijking en de uitkomst.
    expect(text).toContain('Volume en Licht')
  })
})
