import { beforeEach, describe, expect, it, vi } from 'vitest'
import { type Dataset, datasetFromRows } from './data/dataset'
import type { Project } from './projects'

// De SDK wordt nagebootst: zo is te zien wat er verstuurd zou worden, en of er überhaupt iets verstuurd wordt.
const create = vi.fn()
const constructed = vi.fn()
vi.mock('@anthropic-ai/sdk', () => ({
  default: class {
    beta = { messages: { create } }
    constructor(opts: unknown) {
      constructed(opts)
    }
  },
}))

const { MODEL, ask, checkIntent, understand } = await import('./ask')

const ref = (ds: Dataset, name: string) => {
  const c = ds.columns.find((x) => x.name === name)
  if (c) return `c:${c.id}`
  return `g:${ds.groups.find((g) => g.name === name)!.id}`
}

const stammen = datasetFromRows('Stammen', [['Stam', 'Groei (OD600)', 'Temperatuur (°C)'], ['A', '0,41', '30'], ['B', '0,52', '37'], ['C', '0,33', '25']], true)
const strains = datasetFromRows('Strains', [['Strain', 'Growth (OD600)', 'Temperature (°C)'], ['A', '0.41', '30'], ['B', '0.52', '37']], true)
const bradford = datasetFromRows('Bradford', [['Concentratie (µg/ml)', 'Absorbantie'], ['0', '0,012'], ['250', '0,281'], ['500', '0,551']], true)
const groepen = datasetFromRows('Groepen', [['Controle', 'Zout', 'Suiker'], ['5,1', '4,2', '6,0'], ['4,9', '4,5', '5,8']], true)
const voorNa = datasetFromRows('Voor en na', [['Proefpersoon', 'Voor', 'Na'], ['1', '120', '112'], ['2', '131', '125']], true)

describe('vragen in gewone taal, zelf begrepen (v0.56.0)', () => {
  // De tien gewone vragen uit de roadmap, plus een paar die niets mogen opleveren.
  const cases: [string, Dataset, string, unknown][] = [
    ['1', stammen, 'Maak een staafdiagram van groei per stam', { kind: 'chart', type: 'bar', x: ref(stammen, 'Stam'), y: [ref(stammen, 'Groei')] }],
    ['2', bradford, 'spreidingsdiagram van absorbantie tegen concentratie', { kind: 'chart', type: 'scatter', x: ref(bradford, 'Concentratie'), y: [ref(bradford, 'Absorbantie')] }],
    ['3', stammen, 'histogram van de groei', { kind: 'chart', type: 'histogram', x: null, y: [ref(stammen, 'Groei')] }],
    ['4', groepen, 'boxplot van controle, zout en suiker', { kind: 'chart', type: 'boxplot', x: null, y: ['Controle', 'Zout', 'Suiker'].map((n) => ref(groepen, n)) }],
    ['5', groepen, 'Is er een verschil tussen controle en zout?', { kind: 'test', test: 'ttest', series: [ref(groepen, 'Controle'), ref(groepen, 'Zout')] }],
    ['6', groepen, 'ANOVA op controle, zout en suiker', { kind: 'test', test: 'anova', series: ['Controle', 'Zout', 'Suiker'].map((n) => ref(groepen, n)) }],
    ['7', voorNa, 'gepaarde t-toets voor en na', { kind: 'test', test: 'paired', series: [ref(voorNa, 'Voor'), ref(voorNa, 'Na')] }],
    ['8', strains, 'Is there a correlation between temperature and growth?', { kind: 'test', test: 'pearson', series: [ref(strains, 'Temperature'), ref(strains, 'Growth')] }],
    ['9', strains, 'bar chart of growth by strain', { kind: 'chart', type: 'bar', x: ref(strains, 'Strain'), y: [ref(strains, 'Growth')] }],
    ['10', groepen, 'Mann-Whitney controle versus zout', { kind: 'test', test: 'mannwhitney', series: [ref(groepen, 'Controle'), ref(groepen, 'Zout')] }],
    ['11', bradford, 'lijngrafiek van de absorbantie', { kind: 'chart', type: 'line', x: null, y: [ref(bradford, 'Absorbantie')] }],
    ['12', groepen, 'vergelijk alle drie de behandelingen: controle, zout, suiker', { kind: 'test', test: 'anova', series: ['Controle', 'Zout', 'Suiker'].map((n) => ref(groepen, n)) }],
  ]
  for (const [n, ds, q, want] of cases) it(`${n}. ${q}`, () => expect(understand(ds, q)).toEqual(want))

  it('herkent geen grafiek of toets waar er geen is (ook niet in ‘kopie’ of ‘machine’)', () => {
    expect(understand(stammen, 'wat voor weer wordt het morgen')).toBeNull()
    expect(understand(stammen, 'maak een kopie van de tabel')).toBeNull()
    expect(understand(stammen, 'welke machine gebruikte ik')).toBeNull()
  })
})

describe('controle van wat er terugkomt (v0.56.0)', () => {
  it('laat alleen bekende soorten en kolommen van deze dataset door', () => {
    const g = ref(groepen, 'Controle')
    expect(checkIntent(groepen, { kind: 'chart', type: 'bar', x: 'c:bestaatniet', y: [g, 'g:nope', g] })).toEqual({ kind: 'chart', type: 'bar', x: null, y: [g] })
    expect(checkIntent(groepen, { kind: 'chart', type: 'photo', x: '', y: [] })).toBeNull()
    expect(checkIntent(groepen, { kind: 'test', test: 'rm -rf', series: [] })).toBeNull()
    expect(checkIntent(groepen, { kind: 'none' })).toBeNull()
  })
})

describe('met en zonder eigen sleutel (v0.56.0)', () => {
  const names = { chart: 'Grafiek 1', test: 'Toets 1' }
  const project = (ds: Dataset): Project => ({ id: 'p', name: 'P', createdAt: 0, updatedAt: 0, datasets: [ds] })
  beforeEach(() => {
    create.mockReset()
    constructed.mockReset()
  })

  it('zonder sleutel gaat er niets naar buiten', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    const p = project(groepen)
    const r = await ask(p, groepen, 'welke van mijn behandelingen werkt het best, denk je?', names, '')
    expect(r).toEqual({ ok: false, reason: 'needKey', answer: '' })
    expect(constructed).not.toHaveBeenCalled()
    expect(fetchSpy).not.toHaveBeenCalled()
    fetchSpy.mockRestore()
  })

  it('een vraag die de site zelf begrijpt, gaat ook met sleutel niet naar buiten', async () => {
    const p = project(stammen)
    const r = await ask(p, stammen, 'staafdiagram van groei per stam', names, 'sk-test')
    expect(r.ok && r.via).toBe('local')
    expect(constructed).not.toHaveBeenCalled()
  })

  it('met sleutel: alleen kolomnamen naar Claude, en het antwoord wordt gecontroleerd', async () => {
    const zout = ref(groepen, 'Zout')
    const suiker = ref(groepen, 'Suiker')
    create.mockResolvedValue({ stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify({ kind: 'test', type: '', x: '', y: [], test: 'kruskal', series: [zout, suiker, 'c:verzonnen'], answer: 'Kruskal-Wallis op zout en suiker.' }) }] })
    const p = project(groepen)
    const r = await ask(p, groepen, 'welke van mijn behandelingen werkt het best, zonder normale verdeling?', names, 'sk-test')
    expect(r).toMatchObject({ ok: true, via: 'claude', answer: 'Kruskal-Wallis op zout en suiker.' })
    expect(p.tests![0]).toMatchObject({ kind: 'kruskal', series: [zout, suiker] })
    expect(constructed).toHaveBeenCalledWith({ apiKey: 'sk-test', dangerouslyAllowBrowser: true })
    const req = create.mock.calls[0]![0]
    expect(req.model).toBe(MODEL)
    expect(req.output_config.format.type).toBe('json_schema')
    const sent = JSON.stringify(req)
    expect(sent).toContain('Controle')
    for (const value of ['5,1', '4,2', '6,0', '4,9', '4,5', '5,8']) expect(sent).not.toContain(value)
  })

  it('een weigering of kapot antwoord maakt niets', async () => {
    create.mockResolvedValue({ stop_reason: 'refusal', content: [] })
    const p = project(groepen)
    expect(await ask(p, groepen, 'iets heel anders', names, 'sk-test')).toMatchObject({ ok: false, reason: 'notUnderstood' })
    create.mockResolvedValue({ stop_reason: 'end_turn', content: [{ type: 'text', text: 'geen json' }] })
    expect(await ask(p, groepen, 'iets heel anders', names, 'sk-test')).toMatchObject({ ok: false, reason: 'notUnderstood' })
    create.mockRejectedValue(new Error('401'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(await ask(p, groepen, 'iets heel anders', names, 'sk-test')).toMatchObject({ ok: false, reason: 'failed' })
    expect(p.charts ?? []).toEqual([])
    expect(p.tests ?? []).toEqual([])
  })
})
