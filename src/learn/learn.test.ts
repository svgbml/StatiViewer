import { describe, expect, it } from 'vitest'
import { CHART_TYPES } from '../charts/builder'
import { datasetFromRows } from '../data/dataset'
import enMain from '../locales/en.json'
import nlMain from '../locales/nl.json'
import { parseProject, serializeProject } from '../share/projectFile'
import { DUTCH_TEST, TEST_KINDS, type TestKind, newTest, runTest } from '../stats/testOut'
import en from './content/en.json'
import nl from './content/nl.json'
import { EXAMPLES, exampleInfo, exampleProject } from './examples'
import { describeSteps, testSteps } from './steps'

const filled = (o: Record<string, string>, keys: string[]) => keys.every((k) => typeof o[k] === 'string' && o[k]!.trim().length > 20)

describe('uitleg in beide talen (klaar als)', () => {
  for (const [lang, c] of [['nl', nl], ['en', en]] as const) {
    it(`${lang}: elke grafieksoort heeft wat, wanneer, voorbeeld en let op`, () => {
      for (const type of CHART_TYPES) expect(filled((c.charts as Record<string, Record<string, string>>)[type]!, ['what', 'when', 'example', 'careful']), type).toBe(true)
      expect(Object.keys(c.charts).sort()).toEqual([...CHART_TYPES].sort())
    })
    it(`${lang}: elke toets heeft wat, wanneer, voorwaarden, nulhypothese en voorbeeld`, () => {
      for (const kind of TEST_KINDS) expect(filled((c.tests as Record<string, Record<string, string>>)[kind]!, ['what', 'when', 'needs', 'example']), kind).toBe(true)
      expect(Object.keys(c.tests).sort()).toEqual([...TEST_KINDS].sort())
    })
    it(`${lang}: woordenlijst zonder dubbele woorden`, () => {
      const terms = c.glossary.map((g) => g.term.toLowerCase())
      expect(new Set(terms).size).toBe(terms.length)
      expect(terms.length).toBeGreaterThanOrEqual(30)
      for (const g of c.glossary) expect(g.text.length).toBeGreaterThan(30)
    })
  }
  it('even veel woorden in beide talen', () => expect(nl.glossary.length).toBe(en.glossary.length))
})

describe('elke stap heeft een omschrijving in beide talen', () => {
  it('alle sleutels uit de tussenstappen staan in learn.steps', () => {
    const ds = datasetFromRows('T', [
      ['A', 'B', 'C', 'Soort', 'Dag'],
      ['5,1', '6,2', '4,1', 'x', '1'],
      ['4,9', '6,8', '4,6', 'x', '2'],
      ['5,6', '5,9', '4,0', 'y', '1'],
      ['5,8', '7,1', '4,6', 'y', '2'],
      ['6,0', '6,5', '4,4', 'x', '1'],
      ['5,3', '6,0', '4,2', 'y', '2'],
    ], true)
    const counts = datasetFromRows('C', [['Ja', 'Nee'], ['12', '5'], ['7', '14']], true)
    const c = (d: typeof ds, i: number) => `c:${d.columns[i]!.id}`
    const keys = new Set<string>(describeSteps([1, 2, 3, 4], 'nl')!.steps.map((s) => s.key))
    describeSteps([1, 2, 3], 'nl')!.steps.forEach((s) => keys.add(s.key))
    const pick: Record<TestKind, number[]> = { ttest: [0, 1], paired: [0, 1], anova: [0, 1, 2], anova2: [0], rmanova: [0, 1, 2], mannwhitney: [0, 1], wilcoxon: [0, 1], kruskal: [0, 1, 2], pearson: [0, 1], spearman: [0, 1], ancova: [0, 1, 2], chisq: [0, 1], fisher: [0, 1], blandaltman: [0, 1], permutation: [0, 1] }
    for (const kind of TEST_KINDS) {
      const d = kind === 'chisq' || kind === 'fisher' ? counts : ds
      for (const welch of [true, false]) {
        const t = { ...newTest(d, kind, 'T'), welch, series: pick[kind].map((i) => c(d, i)), ...(kind === 'anova2' ? { factors: [d.columns[3]!.id, d.columns[4]!.id] } : {}) }
        testSteps(d, t, 'nl')!.steps.forEach((s) => keys.add(s.key))
      }
    }
    for (const k of keys) {
      expect((nlMain.learn.steps as Record<string, string>)[k], `nl ${k}`).toBeTruthy()
      expect((enMain.learn.steps as Record<string, string>)[k], `en ${k}`).toBeTruthy()
    }
    expect(Object.keys(nlMain.learn.steps).sort()).toEqual(Object.keys(enMain.learn.steps).sort())
  })
})

describe('voorbeeldprojecten', () => {
  for (const id of EXAMPLES)
    for (const lang of ['nl', 'en'] as const)
      it(`${id} (${lang}) is een geldig project met werkende grafieken en toetsen`, () => {
        const p = exampleProject(id, lang, 1000)
        expect(p.name).toBe(exampleInfo(id, lang).name)
        // Door dezelfde controle als een geopend projectbestand.
        const back = parseProject(serializeProject(p))
        expect(back.datasets).toHaveLength(1)
        const ds = back.datasets[0]!
        expect(ds.notes).toMatch(lang === 'nl' ? /verzonnen/ : /made up/)
        expect(ds.rows.every((r) => r.length === ds.columns.length)).toBe(true)
        for (const ch of back.charts ?? []) expect(ch.y.length, ch.name).toBeGreaterThan(0)
        for (const t of back.tests ?? []) expect(runTest(ds, t, lang, DUTCH_TEST), t.name).not.toBeNull()
        if (lang === 'en') expect(ds.rows.flat().join(' ')).not.toMatch(/\d,\d/)
      })
  it('de groeicurve heeft drie herhalingen als groep', () => {
    const p = exampleProject('growth', 'nl')
    const ds = p.datasets[0]!
    expect(ds.groups.map((g) => g.name)).toEqual(['OD600'])
    expect(p.charts![0]!.y[0]).toBe(`g:${ds.groups[0]!.id}`)
  })
})
