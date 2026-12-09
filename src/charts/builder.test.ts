import { describe, expect, it } from 'vitest'
import { compile } from 'vega-lite'
import { datasetFromRows } from '../data/dataset'
import { buildSpec, newChart, sturges } from './builder'

const ds = datasetFromRows(
  'IJklijn',
  [
    ['Concentratie (mg/L)', 'Meting 1 (AU)', 'Meting 2 (AU)', 'Meting 3 (AU)', 'Monster'],
    ['0', '0,002', '0,004', '0,001', 'A'],
    ['2', '0,101', '0,098', '0,104', 'B'],
    ['4', '0,198', 'fout', '0,195', 'C'],
    ['', '0,3', '0,3', '0,3', 'D'],
    ['8', '0,398', '0,404', '0,401', 'E'],
    ['10', '0,502', '0,497', '0,505', 'F'],
  ],
  true,
)
const words = { count: 'Aantal', value: 'Waarde' }
const opts = { locale: 'nl', words }

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Spec = any
const layers = (s: Spec) => s.layer as Spec[]
const layerWith = (s: Spec, mark: string) => layers(s).find((l) => (typeof l.mark === 'string' ? l.mark : l.mark.type) === mark)

describe('spreidingsdiagram', () => {
  const chart = newChart(ds, 'scatter', 'Grafiek 1')

  it('kiest zelf de concentratie als x en het gemiddelde van de herhalingen als y', () => {
    const s: Spec = buildSpec(ds, chart, opts)
    const p = layerWith(s, 'point')
    expect(p.encoding.x.title).toBe('Concentratie (mg/L)')
    expect(p.encoding.y.title).toBe('Meting (AU)')
  })

  it('slaat rijen zonder x over en rekent met de geldige herhalingen', () => {
    const s: Spec = buildSpec(ds, chart, opts)
    const values = s.data.values as { x: number; y: number }[]
    expect(values.map((v) => v.x)).toEqual([0, 2, 4, 8, 10])
    expect(values[2]!.y).toBeCloseTo((0.198 + 0.195) / 2, 10)
  })

  it('tekent foutbalken van ±1 SD', () => {
    const s: Spec = buildSpec(ds, { ...chart, errorBars: 'sd' }, opts)
    expect(layerWith(s, 'errorbar')).toBeDefined()
    const row = s.data.values[0]
    const sd = Math.sqrt(((0.002 - row.y) ** 2 + (0.004 - row.y) ** 2 + (0.001 - row.y) ** 2) / 2)
    expect(row.lo).toBeCloseTo(row.y - sd, 10)
    expect(row.hi).toBeCloseTo(row.y + sd, 10)
  })

  it('tekent foutbalken van ±1 SEM', () => {
    const s: Spec = buildSpec(ds, { ...chart, errorBars: 'sem' }, opts)
    const row = s.data.values[0]
    expect(row.hi - row.y).toBeCloseTo(Math.sqrt(((0.002 - row.y) ** 2 + (0.004 - row.y) ** 2 + (0.001 - row.y) ** 2) / 2) / Math.sqrt(3), 10)
  })

  it('laat foutbalken weg als ze uit staan', () => {
    expect(layerWith(buildSpec(ds, { ...chart, errorBars: 'none' }, opts), 'errorbar')).toBeUndefined()
  })

  it('tekent een trendlijn met de vergelijking in de taal van de uitvoer', () => {
    const s: Spec = buildSpec(ds, { ...chart, trendline: true, equation: true }, opts)
    expect(layerWith(s, 'line')).toBeDefined()
    expect(JSON.stringify(layerWith(s, 'text'))).toMatch(/y = 0,0499\d*x \+ 0,00\d+/)
    const en: Spec = buildSpec(ds, { ...chart, trendline: true, equation: true }, { ...opts, locale: 'en' })
    expect(JSON.stringify(layerWith(en, 'text'))).toMatch(/y = 0\.0499\d*x \+ 0\.00\d+/)
  })

  it('laat de vergelijking weg zonder trendlijn', () => {
    const s: Spec = buildSpec(ds, { ...chart, trendline: false, equation: true }, opts)
    expect(layerWith(s, 'text')).toBeUndefined()
  })

  it('gebruikt zelf getypte astitels en een titel', () => {
    const s: Spec = buildSpec(ds, { ...chart, xTitle: 'c', yTitle: 'A', title: 'IJklijn' }, opts)
    expect(layerWith(s, 'point').encoding.x.title).toBe('c')
    expect(layerWith(s, 'point').encoding.y.title).toBe('A')
    expect(s.title.text).toBe('IJklijn')
  })
})

describe('staafdiagram', () => {
  it('houdt de volgorde van de dataset aan en zet foutbalken bij de staven', () => {
    const chart = { ...newChart(ds, 'bar', 'Grafiek 1'), x: `c:${ds.columns[4]!.id}` }
    const s: Spec = buildSpec(ds, chart, opts)
    const bar = layerWith(s, 'bar')
    expect(bar.encoding.x.sort).toBeNull()
    expect(s.data.values.map((v: { x: string }) => v.x)).toEqual(['A', 'B', 'C', 'D', 'E', 'F'])
    expect(layerWith(s, 'errorbar')).toBeDefined()
  })
})

describe('histogram', () => {
  it('kiest het aantal klassen met de regel van Sturges', () => {
    expect(sturges(18)).toBe(6)
    expect(sturges(1)).toBe(1)
    const s: Spec = buildSpec(ds, newChart(ds, 'histogram', 'Grafiek 1'), opts)
    const bar = layerWith(s, 'bar')
    expect(bar.encoding.x.bin.maxbins).toBe(sturges(17))
    expect(bar.encoding.y.title).toBe('Aantal')
  })

  it('gebruikt een zelf gekozen aantal klassen', () => {
    const s: Spec = buildSpec(ds, { ...newChart(ds, 'histogram', 'Grafiek 1'), bins: 4 }, opts)
    expect(layerWith(s, 'bar').encoding.x.bin.maxbins).toBe(4)
  })
})

describe('boxplot', () => {
  it('zet alle geldige waarden van de herhalingen in één doos', () => {
    const s: Spec = buildSpec(ds, newChart(ds, 'boxplot', 'Grafiek 1'), opts)
    expect(layerWith(s, 'boxplot')).toBeDefined()
    expect(s.data.values).toHaveLength(17)
  })
})

describe('geldige Vega-Lite', () => {
  it.each(['scatter', 'line', 'bar', 'histogram', 'boxplot'] as const)('%s compileert zonder fouten', (type) => {
    const chart = { ...newChart(ds, type, 'Grafiek 1'), y: newChart(ds, type, 'Grafiek 1').y.concat(`c:${ds.columns[0]!.id}`) }
    expect(() => compile(buildSpec(ds, chart, opts))).not.toThrow()
    expect(() => compile(buildSpec(ds, newChart(ds, type, 'Grafiek 1'), opts))).not.toThrow()
  })
})
