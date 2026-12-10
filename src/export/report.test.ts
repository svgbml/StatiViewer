import { describe, expect, it } from 'vitest'
import { newChart } from '../charts/builder'
import { newFigure } from '../charts/figure'
import { newSchema, presetSteps } from '../charts/schema'
import { datasetFromRows } from '../data/dataset'
import type { Project } from '../projects'
import { DUTCH_TEST, newTest } from '../stats/testOut'
import { DUTCH, newTable } from '../tables/table'
import { type ReportWords, buildReport, reportNumbers } from './report'
import { citation, methodsParagraphs } from './methods'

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
})

function project(): Project {
  const ds = datasetFromRows('Groei', [['Conc (mM)', 'A1', 'A2', 'A3', 'B1', 'B2', 'B3'], ['1', '5,1', '5,3', '5,0', '6,2', '6,0', '6,4'], ['2', '4,9', '5,2', '5,1', '6,8', '6,5', '7,0'], ['3', '5,6', '5,4', '5,5', '5,9', '6,1', '6,0']], true)
  ds.groups = [{ id: 'gA', name: 'A' }, { id: 'gB', name: 'B' }]
  ds.columns.forEach((c, i) => (c.group = i === 0 ? null : i <= 3 ? 'gA' : 'gB'))
  const chart = newChart(ds, 'scatter', 'Grafiek 1')
  chart.y = ['g:gA']
  chart.show.trendline = true
  const t2 = newTest(ds, 'anova', 'Toets 2')
  t2.series = ['c:' + ds.columns[1]!.id, 'c:' + ds.columns[2]!.id, 'c:' + ds.columns[3]!.id]
  const p: Project = {
    id: 'p',
    name: 'Proef',
    createdAt: 0,
    updatedAt: 0,
    datasets: [ds],
    charts: [chart],
    tables: [newTable(ds, 'means', 'Tabel A')],
    tests: [{ ...newTest(ds, 'ttest', 'Toets 1'), series: ['g:gA', 'g:gB'] }, t2],
    figures: [newFigure('Figuur X', [chart.id])],
    schemas: [newSchema('Werkwijze', presetSteps('sanger', 'nl'))],
  }
  return p
}

describe('verslag (v0.35.0)', () => {
  it('nummert schema, tabellen en figuren in de volgorde van het verslag', () => {
    const p = project()
    const r = buildReport(p, { site: 'nl', words, notes: false, data: true, methods: true, version: 'v0.35.0', date: new Date(2026, 11, 10) })
    const seq = r.blocks.filter((b) => b.kind === 'table' || b.kind === 'image').map((b) => ('prefix' in b ? b.prefix : ''))
    // Schema (Figuur 1), gemiddelden (Tabel 1), grafiek (Figuur 2), t-toets (Tabel 2), ANOVA + Tukey (Tabel 3, 4), figuur (Figuur 3), bijlage (Tabel 5).
    expect(seq).toEqual(['Figuur 1.', 'Tabel 1.', 'Figuur 2.', 'Tabel 2.', 'Tabel 3.', 'Tabel 4.', 'Figuur 3.', 'Tabel 5.'])
    const headings = r.blocks.filter((b) => b.kind === 'heading').map((b) => ('text' in b ? b.text : ''))
    expect(headings).toEqual(['Methode', 'Resultaten: Groei', 'Bijlage', 'Literatuur'])
    expect(r.blocks.at(-1)).toMatchObject({ kind: 'text', text: 'StatiViewer (Versie 0.35.0) [Computersoftware]. (2026). https://svgbml.github.io/StatiViewer/' })
  })

  it('de nummers in de site zijn die van het verslag, ook met gegevens in de bijlage', () => {
    const p = project()
    const n = reportNumbers(p)
    const r = buildReport(p, { site: 'nl', words, notes: true, data: true, methods: false })
    for (const b of r.blocks) if ((b.kind === 'table' || b.kind === 'image') && !b.id.startsWith('data:')) expect(n.get(b.id)?.n, b.id).toBe(b.number)
    expect(n.get(p.schemas![0]!.id)).toEqual({ kind: 'figure', n: 1 })
    expect(n.get(`${p.tests![1]!.id}#posthoc`)).toEqual({ kind: 'table', n: 4 })
  })

  it('zonder schema en zonder methode geen kopje Methode', () => {
    const p = { ...project(), schemas: [] }
    const r = buildReport(p, { site: 'nl', words, notes: false, data: false })
    expect(r.blocks.some((b) => b.kind === 'heading' && b.text === 'Methode')).toBe(false)
    expect(r.blocks.some((b) => b.kind === 'heading' && b.text === 'Literatuur')).toBe(false)
  })
})

describe('methodensectie (v0.35.0)', () => {
  it('beschrijft foutbalken, toetsen, trendlijn en software', () => {
    const text = methodsParagraphs(project(), 'nl', 'v0.35.0', 2026).join(' ')
    expect(text).toContain('gemiddelde ± standaarddeviatie (SD) van 3 herhalingen')
    expect(text).toContain('de t-toets van Welch (geen gelijke varianties aangenomen) en one-way ANOVA met de posthoctoets van Tukey (HSD)')
    expect(text).toContain('tweezijdig')
    expect(text).toContain('een rechte lijn')
    expect(text).toContain('StatiViewer 0.35.0 (StatiViewer, 2026)')
  })

  it('in het Engels, met correctie en uitgesloten waarden', () => {
    const p = project()
    p.tables!.push({ ...newTable(p.datasets[0]!, 'tests', 'T'), correction: 'holm' })
    p.datasets[0]!.rows[0]![1] = '⊘5,1'
    p.charts![0]!.trend = { type: 'polynomial', degree: 3, period: 2 }
    const text = methodsParagraphs(p, 'en', 'v0.35.0', 2026).join(' ')
    expect(text).toContain("Welch's t-test (unequal variances) and one-way ANOVA with Tukey's post hoc test (HSD)")
    expect(text).toContain('adjusted with the Holm method')
    expect(text).toContain('Using least squares, a polynomial of degree 3 was fitted')
    expect(text).toContain('One value was excluded')
  })

  it('zonder analyses alleen de software', () => {
    const ds = datasetFromRows('D', [['x'], ['1']], true)
    expect(methodsParagraphs({ id: 'p', name: 'P', createdAt: 0, updatedAt: 0, datasets: [ds] }, 'nl', 'v1.0.0', 2027)).toEqual(['De berekeningen en grafieken zijn gemaakt met StatiViewer 1.0.0 (StatiViewer, 2027).'])
  })

  it('citatie in APA en BibTeX', () => {
    const c = citation('en', 'v0.35.0', 2026)
    expect(c.apa).toBe('StatiViewer (Version 0.35.0) [Computer software]. (2026). https://svgbml.github.io/StatiViewer/')
    expect(c.inText).toBe('(StatiViewer, 2026)')
    expect(c.bibtex).toContain('@misc{stativiewer,')
    expect(c.bibtex).toContain('\\url{https://svgbml.github.io/StatiViewer/}')
  })
})
