import { describe, expect, it } from 'vitest'
import { CHART_TYPES, buildSpec, newChart, normalizeChart } from '../charts/builder'
import { newFigure } from '../charts/figure'
import { recompute } from '../data/formula'
import { exampleProject } from '../learn/examples'
import type { Project } from '../projects'
import { DUTCH_TEST, TEST_KINDS, newTest, runTest } from '../stats/testOut'
import { buildTable, newTable } from '../tables/table'
import { parseProject, serializeProject } from './projectFile'

/** Een project waarin elk veld dat een bestand kan bevatten ook echt gevuld is. */
function full(): Project {
  const p = exampleProject('growth', 'nl', 0)
  const q = exampleProject('treatments', 'nl', 0)
  p.charts ??= []
  p.datasets.push(...q.datasets)
  p.charts.push(...(q.charts ?? []))
  p.tables = [...(p.tables ?? []), ...(q.tables ?? [])]
  p.tests = [...(p.tests ?? []), ...(q.tests ?? [])]
  const [a, b] = p.datasets as [Project['datasets'][number], Project['datasets'][number]]
  const ref = (i: number) => `c:${a.columns[i]!.id}`
  a.showStats = true
  a.outlierMethod = 'mad'
  a.regression = { x: ref(0), y: ref(1), origin: false, type: 'polynomial', degree: 3, period: 2, range: [0, 5], series: 'kinetics', weight: '1/x2' }
  a.model = { kind: 'nonlinear', y: ref(1), xs: [ref(0)], formula: 'a*exp(b*x)', start: { a: '1', b: '0,1' }, time: null, event: null, group: null, stat: 'median', samples: [ref(1)] }
  a.columns[0]!.quantity = 'time'
  a.columns[1]!.hidden = true
  a.columns[1]!.limits = { min: 0, max: null }
  a.columns[1]!.lod = 0.02
  a.columns[1]!.loq = 0.06
  a.censored = 'half'
  a.ignoredChecks = ['limit:0:x']
  a.qpcr = { reference: ['GAPDH'], control: 'Controle', efficiency: { IL6: 95 } }
  p.plateLayouts = [{ id: 'pl1', name: 'Bradford', rows: 8, cols: 12, layout: { A1: { role: 'standard', conc: 0 }, A2: { role: 'blank' }, B1: { role: 'sample', name: 'M1' } } }]
  a.columns.push({ id: 'f1', name: 'log', unit: '', kind: 'number', group: null, formula: { op: 'log10', of: a.columns[1]!.id } })
  a.columns.push({ id: 'f2', name: 'expr', unit: '', kind: 'number', group: null, formula: { op: 'expr', expr: '{c:f1} * 2' } })
  for (const r of a.rows) r.push('', '')
  recompute(a, 'nl')
  for (const t of CHART_TYPES) p.charts!.push(newChart(b, t, t))
  const c = newChart(a, 'scatter', 'Alles')
  Object.assign(c, {
    lang: 'en',
    decimal: '.',
    starsMethod: 'tukey',
    bins: 12,
    trend: { type: 'logistic4', degree: 2, period: 3, range: [1, 4] },
    axes: { x: { min: 0, max: 10, log: false }, y: { min: 0.1, max: 100, log: true } },
    xTitle: 'Tijd',
    yTitle: null,
    annotations: [{ id: 'n1', x: 1, y: 2, text: 'Hier', arrow: true, dx: 10, dy: -20 }],
    extra: [{ datasetId: b.id, x: `c:${b.columns[0]!.id}`, y: `c:${b.columns[1]!.id}` }],
    bar: { stacked: true, horizontal: true },
    y2: [ref(1)],
    yBreak: [5, 50],
    errorCols: { x: null, y: ref(1) },
    shades: [{ id: 's1', from: 1, to: 2, label: 'lag' }],
    guides: [{ id: 'g1', axis: 'y', value: 3, label: 'grens' }],
    colors: { [ref(1)]: '#123456' },
    palette: 'tol',
    font: 'Arial, Helvetica, sans-serif',
    fontSize: 9,
    journal: 'nature',
    exportWidthCm: 8.9,
  })
  p.charts!.push(c)
  for (const k of ['data', 'means', 'summary', 'tests'] as const) p.tables!.push(newTable(b, k, k))
  const t = newTable(a, 'data', 'Alles')
  Object.assign(t, { lang: 'nl', decimal: ',', columns: [a.columns[0]!.id], decimals: { [a.columns[0]!.id]: 2 }, style: 'apa', total: true, meanSd: true, merge: true, firstLine: true, unitsInCells: true, spans: [{ label: 'Kop', from: 'a', to: 'b' }], italic: ['a'], joins: [{ a: 'a', b: 'b', sep: '/' }], splits: [{ key: 'a', sep: ';' }], correction: 'holm' })
  p.tables!.push(t)
  for (const k of TEST_KINDS) p.tests!.push(newTest(b, k, k))
  p.tests!.push({ ...newTest(b, 'anova2', 'f'), posthoc: true, factors: ['x', 'y'], lang: 'en', decimal: null })
  p.figures = [{ ...newFigure('Fig', [c.id]), columns: 3, letters: false, caption: 'Bijschrift', lang: 'en', decimal: '.' }]
  return p
}

function exercise(p: Project) {
  for (const ds of p.datasets) recompute(ds, 'nl')
  for (const c of p.charts ?? []) buildSpec(p.datasets.find((d) => d.id === c.datasetId)!, normalizeChart(c), { locale: 'nl', words: { count: 'n', value: 'v' }, datasets: p.datasets })
  for (const t of p.tables ?? []) buildTable(p.datasets.find((d) => d.id === t.datasetId)!, t, 'nl')
  for (const t of p.tests ?? []) runTest(p.datasets.find((d) => d.id === t.datasetId)!, t, 'nl', DUTCH_TEST)
}

type Path = (string | number)[]
function paths(v: unknown, at: Path, out: Path[], seen: Set<string>) {
  const generic = at.map((k) => (typeof k === 'number' ? '#' : k)).join('.')
  if (at.length > 1 && !seen.has(generic)) {
    seen.add(generic)
    out.push(at)
  }
  // Bovenaan de rijkste onderdelen eerst, zodat elk veld één keer verandert waar het het meest bevat.
  if (Array.isArray(v) && at.length === 1)
    v.map((x, i) => [x, i] as const)
      .sort((a, b) => JSON.stringify(b[0]).length - JSON.stringify(a[0]).length)
      .forEach(([x, i]) => paths(x, [...at, i], out, seen))
  else if (Array.isArray(v)) v.slice(0, 2).forEach((x, i) => paths(x, [...at, i], out, seen))
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) if (k !== 'rows') paths(x, [...at, k], out, seen)
}

describe('projectbestand: controle per veld', () => {
  it('een volledig gevuld project komt ongewijzigd terug', () => {
    const p = full()
    const back = parseProject(serializeProject(p))
    const plain = (x: unknown) => JSON.parse(JSON.stringify(x))
    for (const d of p.datasets) delete d.currentOutput
    expect(plain(back.datasets)).toEqual(plain(p.datasets))
    expect(plain(back.charts)).toEqual(plain(p.charts))
    expect(plain(back.tables)).toEqual(plain(p.tables))
    expect(plain(back.tests)).toEqual(plain(p.tests))
    expect(plain(back.figures)).toEqual(plain(p.figures))
    expect(plain(back.plateLayouts)).toEqual(plain(p.plateLayouts))
  })

  it('oude grafieken zonder vakjes houden trendlijn en foutbalken', () => {
    const p = full()
    const json = JSON.parse(serializeProject(p))
    const c = json.project.charts[0]
    delete c.show
    Object.assign(c, { trendline: true, equation: false, errorBars: 'none' })
    const back = parseProject(JSON.stringify(json)).charts![0]!
    expect(back.show.trendline).toBe(true)
    expect(back.show.equation).toBe(false)
    expect(back.show.errorBars).toBe(false)
    expect(back.errorBars).toBe('sd')
  })

  it('kleuren en lettertypen die CSS of een url kunnen zijn, vallen weg', () => {
    const json = JSON.parse(serializeProject(full()))
    const c = json.project.charts.at(-1)
    c.colors = { a: 'url(https://example.com/x)', b: 'red;background:url(x)', c: '#00FF00' }
    c.font = 'x"/><script>alert(1)</script>'
    const back = parseProject(JSON.stringify(json)).charts!.at(-1)!
    expect(back.colors).toEqual({ c: '#00FF00' })
    expect(back.font).toBe(newChart(full().datasets[0]!, 'scatter', 'x').font ?? undefined)
  })

  it('een veld van het verkeerde type laat niets vastlopen (fuzz over alle velden)', () => {
    const json = JSON.parse(serializeProject(full()))
    const all: Path[] = []
    for (const top of ['datasets', 'charts', 'tables', 'tests', 'figures', 'schemas', 'plateLayouts']) paths(json.project[top], [top], all, new Set())
    const fails: string[] = []
    for (const path of all)
      for (const bad of [null, 7, 'x', {}, ['x']]) {
        const j = JSON.parse(JSON.stringify(json))
        let o = j.project
        for (const k of path.slice(0, -1)) o = o[k]
        o[path.at(-1)!] = bad
        let p: Project
        try {
          p = parseProject(JSON.stringify(j))
        } catch {
          continue
        }
        try {
          exercise(p)
        } catch (e) {
          fails.push(`${path.join('.')} = ${JSON.stringify(bad)}: ${String(e).slice(0, 80)}`)
        }
      }
    expect(all.length).toBeGreaterThan(150)
    expect(fails).toEqual([])
  }, 120_000)
})

describe('foto in een grafiek (v0.49.0)', () => {
  it('houdt een PNG-foto, weigert een SVG-foto', async () => {
    const { checkChart } = await import('./sanitize')
    const { datasetFromRows } = await import('../data/dataset')
    const ds = datasetFromRows('D', [['a'], ['1']], true)
    const base = { id: 'c1', type: 'photo', name: 'F' }
    const png = { src: 'data:image/png;base64,AAAA', width: 10, height: 5, bands: [{ x: 1, y: 2, size: 100 }] }
    expect(checkChart({ ...base, photo: png }, ds).photo?.bands).toEqual([{ x: 1, y: 2, size: 100 }])
    expect(checkChart({ ...base, photo: { ...png, src: 'data:image/svg+xml;base64,AAAA' } }, ds).photo ?? null).toBeNull()
  })
})
