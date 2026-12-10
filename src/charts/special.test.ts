import { describe, expect, it } from 'vitest'
import { compile } from 'vega-lite'
import { datasetFromRows } from '../data/dataset'
import { buildSpec, newChart, type ChartType } from './builder'
import { contours, qqPoints, quadSurface, vennCounts } from './special'

// Verwachte waarden uit SciPy (norm.ppf, zoals R ppoints/qqline) en NumPy (lstsq).
describe('rekenwerk achter de nieuwe grafieken', () => {
  it('Q-Q: plotposities en referentielijn zoals R', () => {
    const r = qqPoints([4.2, 5.1, 3.9, 6.3, 5.5, 4.8, 5.0, 7.9])!
    ;[-1.4342001597, -0.8524950343, -0.472789121, -0.1525059742].forEach((q, i) => expect(r.pts[i]!.q).toBeCloseTo(q, 9))
    expect(r.slope).toBeCloseTo(0.7783661647154408, 12)
    expect(r.intercept).toBeCloseTo(5.175, 12)
  })
  it('kwadratisch responsoppervlak', () => {
    const x = [1, 1, 1, 2, 2, 2, 3, 3, 3]
    const y = [1, 2, 3, 1, 2, 3, 1, 2, 3]
    const z = [5.1, 6.0, 5.8, 6.4, 7.5, 7.1, 6.0, 6.9, 6.2]
    const s = quadSurface(x, y, z)!
    ;[-1.1, 4.6166666667, 3.3166666667, -1.0, -0.7, -0.125].forEach((c, i) => expect(s.coef[i]).toBeCloseTo(c, 8))
  })
  it('contourlijnen en Venn-tellingen', () => {
    // Een vlak z = x: het niveau 0,5 is de lijn x = 0,5.
    const segs = contours([[0, 1], [0, 1]], [0, 1], [0, 1], [0.5])
    expect(segs).toHaveLength(1)
    expect(segs[0]!.x).toBeCloseTo(0.5, 12)
    expect(segs[0]!.x2).toBeCloseTo(0.5, 12)
    const v = vennCounts([['a', 'b', 'c', ''], ['B', 'c', 'd'], ['c', 'e']])
    expect(Object.fromEntries(v.regions)).toEqual({ '100': 1, '110': 1, '111': 1, '010': 1, '001': 1 })
    expect(v.sizes).toEqual([3, 3, 2])
  })
})

describe('elke nieuwe grafieksoort compileert met echte gegevens', () => {
  const ds = datasetFromRows('D', [
    ['Gen', 'log2FC', 'p', 'Schatting', 'Onder', 'Boven', 'pH', 'T', 'Opbrengst', 'Lijst A', 'Lijst B'],
    ...Array.from({ length: 12 }, (_, i) => [`G${i + 1}`, String((i - 6) / 2).replace('.', ','), String(0.001 * (i + 1) ** 2).replace('.', ','), String(1 + i / 10).replace('.', ','), String(0.5 + i / 10).replace('.', ','), String(1.6 + i / 10).replace('.', ','), String(5 + (i % 4)), String(20 + 5 * Math.floor(i / 4)), String(10 - ((i % 4) - 1.5) ** 2 - (Math.floor(i / 4) - 1) ** 2 + i / 20).replace('.', ','), `g${i}`, `g${i + 4}`]),
  ], true)
  const words = { count: 'Aantal', value: 'Waarde' }
  for (const type of ['qq', 'volcano', 'forest', 'contour', 'surface', 'radar', 'venn'] as ChartType[])
    it(type, () => {
      const c = newChart(ds, type, 'G')
      const id = (name: string) => `c:${ds.columns.find((col) => col.name === name)!.id}`
      if (type === 'volcano') Object.assign(c, { x: id('log2FC'), y: [id('p')] })
      if (type === 'forest') Object.assign(c, { x: id('Gen'), y: [id('Schatting'), id('Onder'), id('Boven')] })
      if (type === 'contour' || type === 'surface') Object.assign(c, { x: id('pH'), y: [id('T'), id('Opbrengst')] })
      if (type === 'radar') Object.assign(c, { x: id('Gen'), y: [id('Schatting'), id('Onder'), id('Boven'), id('pH')] })
      if (type === 'venn') Object.assign(c, { y: [id('Lijst A'), id('Lijst B')] })
      if (type === 'qq') Object.assign(c, { y: [id('Opbrengst')] })
      const spec = buildSpec(ds, c, { locale: 'nl', words }) as { layer?: unknown[] }
      expect(spec.layer?.length, type).toBeGreaterThan(0)
      expect(() => compile(spec as never)).not.toThrow()
    })
  it('inset bij een spreidingsdiagram', () => {
    const id = (name: string) => `c:${ds.columns.find((col) => col.name === name)!.id}`
    const base = { ...newChart(ds, 'scatter', 'S'), x: id('log2FC'), y: [id('Schatting')] }
    const c = { ...base, inset: { x: [-1, 1] as [number, number] } }
    const plain = buildSpec(ds, base, { locale: 'nl', words }) as { layer: unknown[] }
    const spec = buildSpec(ds, c, { locale: 'nl', words }) as { layer: unknown[] }
    expect(spec.layer.length).toBe(plain.layer.length + 4)
    expect(() => compile(spec as never)).not.toThrow()
  })
})

describe('kolommen herkend aan hun naam (v0.51.1)', () => {
  it('vulkaan: log2FC en p, niet pH; forest: schatting, onder, boven', async () => {
    const { namedPicks, seriesOptions, CHART_TYPES } = await import('./builder')
    const ds = datasetFromRows('D', [['Gen', 'pH', 'log2FC', 'p', 'Onder', 'Schatting', 'Boven'], ['a', '7', '1,2', '0,01', '0,5', '1', '1,5']], true)
    const opts = seriesOptions(ds)
    const name = (ref?: string) => ds.columns.find((c) => `c:${c.id}` === ref)?.name
    const v = namedPicks('volcano', opts)!
    expect([name(v.x), ...v.y.map(name)]).toEqual(['log2FC', 'p'])
    expect(namedPicks('forest', opts)!.y.map(name)).toEqual(['Schatting', 'Onder', 'Boven'])
    expect(newChart(ds, 'volcano', 'V').y.map(name)).toEqual(['p'])
    expect(namedPicks('volcano', seriesOptions(datasetFromRows('E', [['pH', 'Temp'], ['7', '20']], true)))).toBeNull()
    // Elke soort heeft een naam voor de knop en voor de alt-tekst, in beide talen.
    for (const loc of [await import('../locales/nl.json'), await import('../locales/en.json')])
      for (const t of CHART_TYPES) {
        expect(loc.chart.types[t as keyof typeof loc.chart.types], t).toBeTruthy()
        expect(loc.alt.typeNames[t as keyof typeof loc.alt.typeNames], t).toBeTruthy()
      }
  })
})
