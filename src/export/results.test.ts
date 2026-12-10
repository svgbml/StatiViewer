import { describe, expect, it } from 'vitest'
import { newChart } from '../charts/builder'
import { newFigure } from '../charts/figure'
import { datasetFromRows } from '../data/dataset'
import type { Project } from '../projects'
import { DUTCH_TEST, newTest } from '../stats/testOut'
import { DUTCH, newTable } from '../tables/table'
import { type ReportWords, buildReport } from './report'
import { reportChecks, resultsParagraphs, resultsText } from './results'

const words = (): ReportWords => ({
  table: DUTCH,
  test: DUTCH_TEST,
  chart: { count: 'Aantal', value: 'Waarde' },
  tablePrefix: (n) => `Tabel ${n}.`,
  figurePrefix: (n) => `Figuur ${n}.`,
  results: 'Resultaten',
  notes: 'Notities',
  data: 'Gegevens',
  made: (d) => `Gemaakt op ${d}`,
  methods: 'Methode',
  appendix: 'Bijlage',
  references: 'Literatuur',
  introduction: 'Inleiding',
  introHint: '[Inleiding]',
  discussion: 'Discussie',
  discussionHint: '[Discussie]',
})

function bradford(): Project {
  const ds = datasetFromRows('Bradford', [['Concentratie (mg/ml)', 'Absorbantie'], ['0,00', '0,012'], ['0,25', '0,145'], ['0,50', '0,281'], ['0,75', '0,420'], ['1,00', '0,551']], true)
  ds.regression = { x: `c:${ds.columns[0]!.id}`, y: `c:${ds.columns[1]!.id}`, origin: false }
  const chart = newChart(ds, 'scatter', 'Grafiek 1')
  return { id: 'p', name: 'Eiwit', createdAt: 0, updatedAt: 0, datasets: [ds], charts: [chart] }
}

function growth(): Project {
  const ds = datasetFromRows('Groei', [['Conc (mM)', 'A1', 'A2', 'A3', 'B1', 'B2', 'B3'], ['1', '5,1', '5,3', '5,0', '6,2', '6,0', '6,4'], ['2', '4,9', '5,2', '5,1', '6,8', '6,5', '7,0'], ['3', '5,6', '5,4', '5,5', '5,9', '6,1', '6,0']], true)
  ds.groups = [{ id: 'gA', name: 'A' }, { id: 'gB', name: 'B' }]
  ds.columns.forEach((c, i) => (c.group = i === 0 ? null : i <= 3 ? 'gA' : 'gB'))
  const chart = newChart(ds, 'scatter', 'Grafiek 1')
  chart.y = ['g:gA']
  const table = newTable(ds, 'means', 'Tabel A')
  return {
    id: 'p', name: 'Proef', createdAt: 0, updatedAt: 0, datasets: [ds], charts: [chart], tables: [table],
    tests: [{ ...newTest(ds, 'ttest', 'Toets 1'), series: ['g:gA', 'g:gB'] }],
    figures: [newFigure('Figuur X', [chart.id])],
  }
}

describe('resultaten in lopende tekst (v0.52.0)', () => {
  it('beschrijft de ijklijn met vergelijking, R² en n, en verwijst naar de figuur', () => {
    // NumPy: helling 0,5412, snijpunt 0,0112, R² 0,99992.
    const p = bradford()
    expect(resultsParagraphs(p, 'nl').get(p.datasets[0]!.id)).toEqual([
      'De resultaten van Bradford staan in figuur 1.',
      'Voor Absorbantie tegen Concentratie (mg/ml) geldt y = 0,5412·x + 0,0112 (R² = 0,9999, n = 5).',
    ])
    expect(resultsText(p, 'en')).toBe('The results for Bradford are shown in Figure 1. For Absorbantie against Concentratie (mg/ml), y = 0.5412·x + 0.0112 (R² = 0.9999, n = 5).')
  })

  it('zet de toetszin erbij met het nummer van de tabel', () => {
    const text = resultsText(growth(), 'nl')
    expect(text.startsWith('De resultaten van Groei staan in tabel 1, figuur 1 en tabel 2.')).toBe(true)
    expect(text).toMatch(/\(tabel 2\)\.$/)
  })

  it('de verslagopzet heeft inleiding en discussie, de tekst bovenaan en de gegevens als bijlage', () => {
    const r = buildReport(growth(), { site: 'nl', words, notes: false, data: false, outline: true })
    const headings = r.blocks.filter((b) => b.kind === 'heading').map((b) => ('text' in b ? b.text : ''))
    expect(headings).toEqual(['Inleiding', 'Methode', 'Resultaten: Groei', 'Discussie', 'Bijlage'])
    const texts = r.blocks.filter((b) => b.kind === 'text').map((b) => ('text' in b ? b.text : ''))
    expect(texts[0]).toBe('[Inleiding]')
    // De toetszin staat één keer in het verslag: in de lopende tekst, niet nog eens onder de tabel.
    const sentence = texts.find((t) => t.includes('(tabel 2).'))!
    expect(texts.filter((t) => t.includes(sentence.slice(0, 40))).length).toBe(1)
    expect(r.blocks.at(-1)).toMatchObject({ kind: 'table', caption: 'Gegevens: Groei' })
  })
})

describe('controlelijst (v0.52.0)', () => {
  it('vindt ontbrekende bijschriften, eenheden, wisselende decimalen, te veel decimalen en dubbele figuren', () => {
    const p = growth()
    p.datasets[0]!.rows[1]![1] = '4,90'
    p.tables![0]!.decimals = { [`g:gA:mean`]: 4 }
    const c = Object.fromEntries(reportChecks(p).map((x) => [x.key, x.items]))
    expect(c.captions).toEqual(['Tabel A', 'Grafiek 1', 'Figuur X'])
    expect(c.units).toEqual(['Grafiek 1 (y)'])
    expect(c.decimals).toEqual(['Groei: A1'])
    expect(c.tableDecimals).toEqual(['Tabel A'])
    expect(c.twice).toEqual(['Grafiek 1'])
    expect(c.alt).toEqual(['Grafiek 1'])
  })

  it('alles in orde na het invullen', () => {
    const p = bradford()
    const chart = p.charts![0]!
    chart.caption = 'IJklijn'
    chart.yTitle = 'Absorbantie bij 595 nm (-)'
    chart.alt = 'IJklijn'
    expect(reportChecks(p).filter((x) => !x.ok)).toEqual([])
  })
})
