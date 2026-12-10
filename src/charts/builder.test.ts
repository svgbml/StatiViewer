import { describe, expect, it } from 'vitest'
import { compile } from 'vega-lite'
import { datasetFromRows } from '../data/dataset'
import { parseExpression } from 'vega-expression'
import { type Chart, applyJournal, applyStyle, buildSpec, chartForDataset, exprLiteral, newChart, normalizeChart, sturges } from './builder'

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
    expect(layerWith(buildSpec(ds, { ...chart, show: { ...chart.show, errorBars: false } }, opts), 'errorbar')).toBeUndefined()
  })

  it('tekent een trendlijn met de vergelijking in de taal van de uitvoer', () => {
    const s: Spec = buildSpec(ds, { ...chart, show: { ...chart.show, trendline: true, equation: true } }, opts)
    expect(layerWith(s, 'line')).toBeDefined()
    expect(JSON.stringify(layerWith(s, 'text'))).toMatch(/y = 0,0499\d*x \+ 0,00\d+/)
    const en: Spec = buildSpec(ds, { ...chart, show: { ...chart.show, trendline: true, equation: true } }, { ...opts, locale: 'en' })
    expect(JSON.stringify(layerWith(en, 'text'))).toMatch(/y = 0\.0499\d*x \+ 0\.00\d+/)
  })

  it('laat de vergelijking weg zonder trendlijn', () => {
    const s: Spec = buildSpec(ds, { ...chart, show: { ...chart.show, trendline: false, equation: true } }, opts)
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
  it.each(['scatter', 'line', 'bar', 'histogram', 'boxplot', 'pie', 'violin', 'beeswarm'] as const)('%s compileert zonder fouten', (type) => {
    const chart = { ...newChart(ds, type, 'Grafiek 1'), y: newChart(ds, type, 'Grafiek 1').y.concat(`c:${ds.columns[0]!.id}`) }
    expect(() => compile(buildSpec(ds, chart, opts))).not.toThrow()
    expect(() => compile(buildSpec(ds, newChart(ds, type, 'Grafiek 1'), opts))).not.toThrow()
    for (const style of ['report', 'presentation', 'screen'] as const) {
      const alles = { ...chart, style, show: { grid: true, legend: true, axisTitles: true, units: true, errorBars: true, dataLabels: true, trendline: true, equation: true, significance: true, excluded: true, points: true, band: true } }
      expect(() => compile(buildSpec(ds, { ...alles, axes: { x: { min: 1, max: null, log: false }, y: { min: null, max: null, log: true } } }, opts))).not.toThrow()
    }
  })
})

describe('stijlen', () => {
  it('geeft een presentatie grotere letters en lijnen dan een verslag', () => {
    const verslag: Spec = buildSpec(ds, newChart(ds, 'scatter', 'G', 'report'), opts)
    const presentatie: Spec = buildSpec(ds, newChart(ds, 'scatter', 'G', 'presentation'), opts)
    expect(presentatie.config.axis.labelFontSize).toBeGreaterThan(verslag.config.axis.labelFontSize)
    expect(presentatie.width).toBeGreaterThan(verslag.width)
  })

  it('heeft in een verslag geen rasterlijnen en op een scherm wel', () => {
    expect((buildSpec(ds, newChart(ds, 'scatter', 'G', 'report'), opts) as Spec).config.axis.grid).toBe(false)
    expect((buildSpec(ds, newChart(ds, 'scatter', 'G', 'screen'), opts) as Spec).config.axis.grid).toBe(true)
  })

  it('zet de vakjes terug naar de standaard van de nieuwe stijl', () => {
    const chart = newChart(ds, 'scatter', 'G', 'report')
    chart.show.grid = true
    chart.show.equation = false
    applyStyle(chart, 'report')
    expect(chart.show.grid).toBe(false)
    expect(chart.show.equation).toBe(true)
  })

  it('vult grafieken uit v0.5.0 aan', () => {
    const oud = { ...newChart(ds, 'scatter', 'G'), errorBars: 'none', trendline: false, equation: true } as unknown as Chart
    delete (oud as Partial<Chart>).show
    delete (oud as Partial<Chart>).axes
    const nieuw = normalizeChart(oud)
    expect(nieuw.show.errorBars).toBe(false)
    expect(nieuw.show.trendline).toBe(false)
    expect(nieuw.errorBars).toBe('sd')
    expect(nieuw.axes.y.log).toBe(false)
  })
})

describe('vakjes', () => {
  const chart = newChart(ds, 'scatter', 'G', 'screen')
  const met = (show: Partial<Chart['show']>): Spec => buildSpec(ds, { ...chart, show: { ...chart.show, ...show } }, opts)

  it('zet rasterlijnen uit', () => {
    expect(met({ grid: false }).config.axis.grid).toBe(false)
  })

  it('laat astitels weg', () => {
    const p = layerWith(met({ axisTitles: false }), 'point')
    expect(p.encoding.x.title).toBeNull()
    expect(p.encoding.y.title).toBeNull()
  })

  it('laat eenheden weg uit de astitels', () => {
    expect(layerWith(met({ units: false }), 'point').encoding.x.title).toBe('Concentratie')
  })

  it('zet datalabels met decimale komma bij de punten', () => {
    const s = met({ dataLabels: true, trendline: false })
    const t = layerWith(s, 'text')
    expect(t.encoding.text.field).toBe('label')
    expect(s.data.values[1].label).toBe('0,101')
  })

  it('toont een legenda alleen bij meer reeksen en alleen als het vakje aan staat', () => {
    const twee = { ...chart, y: [...chart.y, `c:${ds.columns[1]!.id}`] }
    const metLegenda: Spec = buildSpec(ds, twee, opts)
    expect(layerWith(metLegenda, 'point').encoding.color.legend).toEqual({})
    expect(layerWith(metLegenda, 'point').encoding.shape).toBeDefined()
    const zonder: Spec = buildSpec(ds, { ...twee, show: { ...twee.show, legend: false } }, opts)
    expect(layerWith(zonder, 'point').encoding.color.legend).toBeNull()
  })
})

describe('assen', () => {
  const chart = newChart(ds, 'scatter', 'G', 'screen')

  it('gebruikt een zelf gekozen begin en eind', () => {
    const s: Spec = buildSpec(ds, { ...chart, axes: { x: { min: 0, max: 12, log: false }, y: { min: null, max: 1, log: false } } }, opts)
    const p = layerWith(s, 'point')
    expect(p.encoding.x.scale).toMatchObject({ domainMin: 0, domainMax: 12, nice: false })
    expect(p.encoding.y.scale).toMatchObject({ domainMax: 1 })
    // Punten buiten het bereik vallen weg in plaats van afgeknipt te worden (bugcheck na v0.38.0).
    expect(p.mark.clip).toBeUndefined()
    expect(p.transform).toEqual([{ filter: 'datum.x >= 0 && datum.x <= 12 && datum.y <= 1' }])
  })

  it('maakt een as logaritmisch en laat waarden van nul en lager weg', () => {
    const s: Spec = buildSpec(ds, { ...chart, axes: { x: { min: null, max: null, log: true }, y: { min: null, max: null, log: false } } }, opts)
    expect(layerWith(s, 'point').encoding.x.scale.type).toBe('log')
    expect(s.data.values.every((v: { x: number }) => v.x > 0)).toBe(true)
  })
})

describe('trendlijn op een logaritmische as, gevonden bij de review', () => {
  it('rekent met alle punten, zodat de vergelijking gelijk is aan die op een gewone as', () => {
    const chart = newChart(ds, 'scatter', 'G', 'screen')
    const eq = (s: Spec) => JSON.stringify(layerWith(s, 'text').encoding.text.value)
    const gewoon: Spec = buildSpec(ds, chart, opts)
    const log: Spec = buildSpec(ds, { ...chart, axes: { x: { min: null, max: null, log: true }, y: { min: null, max: null, log: false } } }, opts)
    expect(eq(log)).toBe(eq(gewoon))
    const line = layers(log).find((l) => l.mark.type === 'line')
    expect(line.data.values.length).toBeGreaterThan(2)
    expect(line.data.values.every((v: { x: number }) => v.x > 0)).toBe(true)
  })
})

describe('oude grafiek uit een ander tabblad', () => {
  it('tekent ook een grafiek zonder de velden van v0.6.0, zonder hem zelf aan te passen', () => {
    const oud = { ...newChart(ds, 'scatter', 'G') } as Partial<Chart>
    delete oud.show
    delete oud.axes
    delete oud.style
    expect(() => buildSpec(ds, oud as Chart, opts)).not.toThrow()
    expect(oud.show).toBeUndefined()
  })
})

describe('95%-betrouwbaarheidsinterval en sterretjes (v0.9.0)', () => {
  it('tekent foutbalken van het 95%-betrouwbaarheidsinterval met de t-verdeling', () => {
    const chart = { ...newChart(ds, 'scatter', 'G'), errorBars: 'ci95' as const }
    const s: Spec = buildSpec(ds, chart, opts)
    const row = s.data.values[0]
    const sd = Math.sqrt(((0.002 - row.y) ** 2 + (0.004 - row.y) ** 2 + (0.001 - row.y) ** 2) / 2)
    // t(0,975; 2) = 4,302652729749462 volgens SciPy.
    expect(row.hi - row.y).toBeCloseTo((4.302652729749462 * sd) / Math.sqrt(3), 7)
  })

  it('zet sterretjes boven elke staaf, vergeleken met de eerste', () => {
    const chart = { ...newChart(ds, 'bar', 'G'), x: `c:${ds.columns[4]!.id}` }
    chart.show.significance = true
    const s: Spec = buildSpec(ds, chart, opts)
    const stars = layers(s).find((l) => l.data && l.mark.type === 'text' && l.encoding.text.field === 'stars')
    expect(stars).toBeDefined()
    const labels = stars.data.values.map((v: { x: string; stars: string }) => `${v.x}:${v.stars}`)
    expect(labels).toEqual(['B:***', 'C:***', 'D:***', 'E:***', 'F:***'])
  })

  it('rekent sterretjes ook met Tukey over alle staven (v0.19.0)', () => {
    // SciPy 1.18.1: Welch B tegen A p = 0,01183; tukey_hsd B tegen A p = 0,008326, C 0,4372, D 0,9672.
    const d = datasetFromRows('s', [['Stam', 'R1', 'R2', 'R3'], ['A', '1,0', '1,2', '1,1'], ['B', '1,5', '1,35', '1,45'], ['C', '1,3', '1,1', '1,25'], ['D', '1,05', '1,15', '1,2']], true)
    const g = { id: 'g1', name: 'OD' }
    d.groups = [g]
    d.columns.slice(1).forEach((c) => (c.group = g.id))
    const chart = { ...newChart(d, 'bar', 'G'), x: `c:${d.columns[0]!.id}`, y: ['g:g1'] }
    chart.show.significance = true
    const labels = (m: 'welch' | 'tukey') => {
      const s: Spec = buildSpec(d, { ...chart, starsMethod: m }, opts)
      return layers(s).find((l) => l.encoding?.text?.field === 'stars').data.values.map((v: { x: string; stars: string }) => `${v.x}:${v.stars}`)
    }
    expect(labels('welch')).toEqual(['B:*', 'C:ns', 'D:ns'])
    expect(labels('tukey')).toEqual(['B:**', 'C:ns', 'D:ns'])
  })

  it('laat sterretjes weg als het vakje uit staat', () => {
    const chart = { ...newChart(ds, 'bar', 'G'), x: `c:${ds.columns[4]!.id}` }
    const s: Spec = buildSpec(ds, chart, opts)
    expect(layers(s).some((l) => l.encoding?.text?.field === 'stars')).toBe(false)
  })
})

describe('x-as en y-reeksen', () => {
  it('tekent de kolom op de x-as niet ook als reeks op de y-as', () => {
    const chart = newChart(ds, 'scatter', 'G')
    const x = chart.x!
    const s: Spec = buildSpec(ds, { ...chart, y: [x, ...chart.y] }, opts)
    expect(new Set((s.data.values as { series: string }[]).map((v) => v.series)).size).toBe(1)
    expect(layerWith(s, 'point').encoding.y.title).toBe('Meting (AU)')
  })
})

describe('assen kiezen met grootheden', () => {
  it('zet de concentratie op x, ook als de absorbantie eerst staat', () => {
    const d = datasetFromRows('d', [['Abs', 'Concentratie (mg/L)'], ['0,1', '1'], ['0,2', '2'], ['0,31', '3']], true)
    const chart = newChart(d, 'scatter', 'G')
    expect(chart.x).toBe(`c:${d.columns[1]!.id}`)
    expect(chart.y).toEqual([`c:${d.columns[0]!.id}`])
  })

  it('zet bij een reeks zonder namen de nette reeks op x (testronde)', () => {
    const d = datasetFromRows('d', [['1,08', '1000'], ['1,06', '750'], ['1,05', '500'], ['1,03', '400']], false)
    const chart = newChart(d, 'scatter', 'G')
    expect(chart.x).toBe(`c:${d.columns[1]!.id}`)
    expect(chart.y).toEqual([`c:${d.columns[0]!.id}`])
  })

  it('kiest de tijd boven de temperatuur als beide er zijn', () => {
    const d = datasetFromRows('d', [['T (°C)', 'OD600', 'Tijd (h)'], ['30', '0,1', '0'], ['30', '0,2', '1'], ['30', '0,4', '2']], true)
    expect(newChart(d, 'line', 'G').x).toBe(`c:${d.columns[2]!.id}`)
  })
})

describe('trendlijnen van elk type (v0.14.0)', () => {
  const groei = datasetFromRows('Groei', [['Tijd (h)', 'OD600'], ['0', '0,052'], ['1', '0,071'], ['2', '0,118'], ['3', '0,19'], ['4', '0,33'], ['5', '0,52'], ['6', '0,88'], ['7', '1,42']], true)
  // Tijd en OD krijgen sinds v0.16.0 een exponentiële lijn; hier begint elke test lineair.
  const base = () => ({ ...newChart(groei, 'scatter', 'G'), trend: { type: 'linear' as const, degree: 2, period: 2 } })
  const trendLine = (s: Spec) => layers(s).find((l) => l.data && l.mark.type === 'line')
  const eq = (s: Spec) => layers(s).find((l) => l.mark.type === 'text')?.encoding.text.value as string[] | undefined

  it('tekent een rechte lijn met twee punten en een kromme met veel punten', () => {
    expect(trendLine(buildSpec(groei, base(), opts)).data.values).toHaveLength(2)
    const c = { ...base(), trend: { type: 'exponential' as const, degree: 2, period: 2 } }
    const s: Spec = buildSpec(groei, c, opts)
    expect(trendLine(s).data.values.length).toBeGreaterThan(60)
    // Zelfde coëfficiënten als fit.test.ts (NumPy 2.5.5): a = 0,04666, b = 0,485, R² = 0,99778.
    expect(eq(s)).toEqual(['y = 0,04666·e^(0,485x)', 'R² = 0,99778'])
    expect(eq(buildSpec(groei, { ...c, expNotation: 'exp' }, opts))).toEqual(['y = 0,04666·exp(0,485x)', 'R² = 0,99778'])
  })

  it('de lijn gaat door de berekende waarden', () => {
    const c = { ...base(), trend: { type: 'polynomial' as const, degree: 2, period: 2 } }
    const pts = trendLine(buildSpec(groei, c, opts)).data.values as { x: number; y: number }[]
    const last = pts[pts.length - 1]!
    expect(last.x).toBe(7)
    expect(last.y).toBeCloseTo(0.040125 * 49 - 0.10269642857142867 * 7 + 0.10487500000000005, 10)
    expect(eq(buildSpec(groei, c, opts))![0]).toBe('y = 0,04012x² − 0,1027x + 0,1049')
  })

  it('een voortschrijdend gemiddelde volgt de punten en heeft geen vergelijking', () => {
    const c = { ...base(), trend: { type: 'movingAverage' as const, degree: 2, period: 3 } }
    const s: Spec = buildSpec(groei, c, opts)
    const pts = trendLine(s).data.values as { x: number; y: number }[]
    expect(pts.map((p) => p.x)).toEqual([2, 3, 4, 5, 6, 7])
    expect(pts[0]!.y).toBeCloseTo((0.052 + 0.071 + 0.118) / 3, 12)
    expect(eq(s)).toBeUndefined()
  })

  it('door de oorsprong telt alleen bij lineair en polynoom', () => {
    const lin = { ...base(), origin: true }
    expect(eq(buildSpec(groei, lin, opts))![0]).toMatch(/^y = [\d,]+x$/)
    const exp = { ...lin, trend: { type: 'exponential' as const, degree: 2, period: 2 } }
    expect(eq(buildSpec(groei, exp, opts))![0]).toBe('y = 0,04666·e^(0,485x)')
  })

  it('een oude grafiek krijgt een lineaire trendlijn met e^(…)', () => {
    const oud = base() as Partial<Chart>
    delete oud.trend
    delete oud.expNotation
    const n = normalizeChart(oud as Chart)
    expect(n.trend).toEqual({ type: 'linear', degree: 2, period: 2 })
    expect(n.expNotation).toBe('caret')
  })
})

describe('groeicurve (v0.16.0)', () => {
  const groei = datasetFromRows('Groei', [['Tijd (h)', 'OD600'], ['0', '0,05'], ['0,5', '0,052'], ['1', '0,055'], ['1,5', '0,08'], ['2', '0,16'], ['2,5', '0,32'], ['3', '0,64'], ['3,5', '1,1'], ['4', '1,4']], true)

  it('begint bij tijd en OD met een exponentiële trendlijn', () => {
    expect(newChart(groei, 'scatter', 'G').trend.type).toBe('exponential')
    expect(newChart(ds, 'scatter', 'G').trend.type).toBe('linear')
  })

  it('rekent de trendlijn alleen over het gekozen bereik en tekent hem daar', () => {
    const c = newChart(groei, 'scatter', 'G')
    c.trend.range = [2, 3]
    const s: Spec = buildSpec(groei, c, opts)
    const line = layers(s).find((l) => l.data && l.mark.type === 'line')
    const xs = line.data.values.map((v: { x: number }) => v.x)
    expect(Math.min(...xs)).toBe(2)
    expect(Math.max(...xs)).toBe(3)
    // Precies verdubbelen per 0,5 h: b = ln 2 / 0,5 = 1,386.
    expect(layers(s).find((l) => l.mark.type === 'text').encoding.text.value[0]).toBe('y = 0,01·e^(1,386x)')
  })
})

describe('uitgesloten punten (v0.17.0)', () => {
  it('telt in de grafiek en de trendlijn niet mee, maar staat er grijs en open bij', async () => {
    const { setExcluded } = await import('../data/dataset')
    const rows = [['c (mg/L)', 'Abs'], ['0', '0,01'], ['1', '0,11'], ['2', '0,40'], ['3', '0,31'], ['4', '0,41']]
    const met = datasetFromRows('d', rows, true)
    setExcluded(met.rows[2]!, 1, true)
    const zonder = datasetFromRows('d', rows.filter((_, i) => i !== 3), true)
    const eq = (d: typeof met) => layers(buildSpec(d, newChart(d, 'scatter', 'G'), opts) as Spec).find((l) => l.mark.type === 'text').encoding.text.value
    expect(eq(met)).toEqual(eq(zonder))
    const s: Spec = buildSpec(met, newChart(met, 'scatter', 'G'), opts)
    expect(s.data.values.map((v: { x: number }) => v.x)).toEqual([0, 1, 3, 4])
    const grey = layers(s).find((l) => l.mark.type === 'point' && l.mark.filled === false)
    expect(grey.data.values).toEqual([{ x: 2, y: 0.4 }])
  })
})

describe('werken in de grafiek (v0.18.0)', () => {
  it('zet annotaties als tekst met een pijl, en reeksen uit een andere dataset in de legenda', async () => {
    const { copyStyle } = await import('./builder')
    const a = datasetFromRows('Reeks A', [['c (mg/L)', 'Abs'], ['0', '0,01'], ['1', '0,11']], true)
    const b = datasetFromRows('Reeks B', [['c (mg/L)', 'Abs'], ['0', '0,02'], ['2', '0,25']], true)
    const c = newChart(a, 'scatter', 'G')
    c.annotations = [{ id: 'n1', x: 1, y: 0.11, text: 'IJkpunt', arrow: true, dx: 40, dy: -40 }]
    c.extra = [{ datasetId: b.id, x: `c:${b.columns[0]!.id}`, y: `c:${b.columns[1]!.id}` }]
    const s: Spec = buildSpec(a, c, { ...opts, datasets: [a, b] })
    const note = layers(s).find((l) => l.data?.values?.[0]?._k === 'note' && l.mark.type === 'text')
    expect(note.data.values[0].text).toBe('IJkpunt')
    expect(layers(s).some((l) => l.mark.type === 'rule' && l.data?.values?.[0]?._k === 'note')).toBe(true)
    expect(new Set(s.data.values.map((v: { series: string }) => v.series))).toEqual(new Set(['Abs', 'Reeks B: Abs']))
    // Zonder de andere dataset in de opties blijft alleen de eigen reeks over.
    expect(new Set((buildSpec(a, c, opts) as Spec).data.values.map((v: { series: string }) => v.series))).toEqual(new Set(['Abs']))
    const d = newChart(b, 'bar', 'H')
    const src = { ...newChart(a, 'scatter', 'S'), style: 'presentation' as const, expNotation: 'exp' as const }
    src.axes.y.log = true
    copyStyle(d, src)
    expect(d.style).toBe('presentation')
    expect(d.axes.y.log).toBe(true)
    expect(d.type).toBe('bar')
  })
})

describe('tijdas (v0.25.0)', () => {
  it('een kolom met kloktijden wordt een tijdas in UTC, zonder trendlijn', () => {
    const t = datasetFromRows('Groei', [['Tijd', 'OD600'], ['23:00', '0,05'], ['23:30', '0,07'], ['00:30', '0,12']], true)
    const chart = newChart(t, 'scatter', 'G')
    chart.x = `c:${t.columns[0]!.id}`
    chart.y = [`c:${t.columns[1]!.id}`]
    const s: Spec = buildSpec(t, { ...chart, show: { ...chart.show, trendline: true } }, opts)
    const point = layerWith(s, 'point')!
    expect(point.encoding.x.type).toBe('temporal')
    expect(point.encoding.x.scale.type).toBe('utc')
    expect(point.encoding.x.axis.format).toBe('%H:%M')
    // Over middernacht: 00:30 is de volgende dag.
    expect((s.data as { values: { x: number }[] }).values.map((p) => p.x)).toEqual([23 * 3600000, 23.5 * 3600000, 24.5 * 3600000])
    expect(layers(s).some((l) => l.mark?.strokeDash)).toBe(false)
    expect(() => compile(s as never)).not.toThrow()
  })
})

describe('nieuwe grafieksoorten en assen (v0.32.0)', () => {
  const group = `g:${ds.groups[0]!.id}`
  const col = (i: number) => `c:${ds.columns[i]!.id}`
  const ok = (c: Chart) => expect(() => compile(buildSpec(ds, c, opts))).not.toThrow()

  it('taartdiagram met percentages die samen 100 zijn', () => {
    const c = { ...newChart(ds, 'pie', 'T'), x: col(4), y: [col(0)] }
    const s: Spec = buildSpec(ds, c, opts)
    expect(s.data.values.map((d: Spec) => d.label)).toEqual(['B', 'C', 'E', 'F']) // 0 en leeg vallen weg
    expect(s.data.values.map((d: Spec) => d.pct)).toEqual(['8,33%', '16,7%', '33,3%', '41,7%'])
    ok(c)
  })

  it('gestapelde, liggende staven en losse punten', () => {
    const base = { ...newChart(ds, 'bar', 'T'), x: col(4), y: [group, col(0)] }
    const st: Spec = buildSpec(ds, { ...base, bar: { stacked: true, horizontal: false } }, opts)
    expect(layerWith(st, 'bar').encoding.y.stack).toBe('zero')
    expect(layerWith(st, 'bar').encoding.xOffset).toBeUndefined()
    expect(layerWith(st, 'errorbar')).toBeUndefined()
    const h: Spec = buildSpec(ds, { ...base, bar: { stacked: false, horizontal: true } }, opts)
    expect(layerWith(h, 'bar').encoding.y.type).toBe('nominal')
    expect(layerWith(h, 'bar').encoding.yOffset).toBeDefined()
    const pts: Spec = buildSpec(ds, { ...base, y: [group], show: { ...base.show, points: true } }, opts)
    // 6 rijen met 3, 3, 2, 3, 3, 3 geldige herhalingen
    expect(layerWith(pts, 'point').data.values).toHaveLength(17)
    for (const bar of [{ stacked: true, horizontal: true }, { stacked: false, horizontal: true }]) ok({ ...base, bar, show: { ...base.show, points: true, dataLabels: true } })
  })

  it('tweede y-as rechts met eigen schaal', () => {
    const c = { ...newChart(ds, 'line', 'T'), y: [group], y2: [col(1)] }
    const s: Spec = buildSpec(ds, c, opts)
    expect(s.resolve.scale.y).toBe('independent')
    expect(s.layer[1].layer[0].encoding.y.axis.orient).toBe('right')
    ok(c)
  })

  it('gebroken y-as met twee panelen', () => {
    const c = { ...newChart(ds, 'scatter', 'T'), yBreak: [0.15, 0.35] as [number, number] }
    const s: Spec = buildSpec(ds, c, opts)
    expect(s.vconcat).toHaveLength(2)
    expect(s.vconcat[0].layer[0].encoding.y.scale.domain[0]).toBe(0.35)
    expect(s.vconcat[1].layer[0].encoding.y.scale.domain[1]).toBe(0.15)
    ok(c)
    ok({ ...newChart(ds, 'bar', 'T'), yBreak: [0.15, 0.35] })
  })

  it('viool en beeswarm met de reeksen als categorieën', () => {
    const v: Spec = buildSpec(ds, { ...newChart(ds, 'violin', 'T'), y: [group, col(0)] }, opts)
    expect(v.layer[0].encoding.x.axis.labelExpr).toContain('Meting')
    const b: Spec = buildSpec(ds, { ...newChart(ds, 'beeswarm', 'T'), y: [group] }, opts)
    expect(b.layer[0].data.values).toHaveLength(17)
  })
})

describe('grafiekopmaak (v0.33.0)', () => {
  const group = `g:${ds.groups[0]!.id}`
  const col = (i: number) => `c:${ds.columns[i]!.id}`
  const ok = (c: Chart) => expect(() => compile(buildSpec(ds, c, opts))).not.toThrow()

  it('eigen kleuren en paletten op volgorde van de reeksen', () => {
    const c = { ...newChart(ds, 'scatter', 'T'), y: [group, col(1)], palette: 'tol' as const, colors: { [col(1)]: '#123456' } }
    const s: Spec = buildSpec(ds, c, opts)
    const enc = layerWith(s, 'point').encoding.color
    expect(enc.scale.range).toEqual(['#4477AA', '#123456'])
    expect(enc.scale.domain).toEqual(['Meting (AU)', 'Meting 1 (AU)'])
    ok(c)
  })

  it('foutbalken uit een kolom en in x-richting', () => {
    const c = { ...newChart(ds, 'scatter', 'T'), x: col(0), y: [col(1)], errorCols: { x: col(3), y: col(2) } }
    const s: Spec = buildSpec(ds, c, opts)
    const p = s.data.values[1]
    expect(p.lo).toBeCloseTo(0.101 - 0.098, 12)
    expect(p.xhi).toBeCloseTo(2 + 0.104, 12)
    const bars = layers(s).filter((l) => l.mark.type === 'errorbar')
    expect(bars).toHaveLength(2)
    expect(bars[1].encoding.x2.field).toBe('xhi')
    ok(c)
  })

  it('band, gearceerd gebied en hulplijnen', () => {
    const c = { ...newChart(ds, 'scatter', 'T'), shades: [{ id: 'a', from: 2, to: 6, label: 'Lineair' }], guides: [{ id: 'b', axis: 'y' as const, value: 0.3, label: 'LOD' }, { id: 'c', axis: 'x' as const, value: 5, label: '' }] }
    c.show = { ...c.show, band: true }
    const s: Spec = buildSpec(ds, c, opts)
    expect(layers(s)[0].mark.type).toBe('rect')
    expect(layers(s).some((l) => l.mark.type === 'area' && l.encoding.y2?.field === 'hi')).toBe(true)
    expect(layers(s).filter((l) => l.mark.type === 'rule')).toHaveLength(2)
    ok(c)
  })

  it('tijdschriftstijl geeft 7 pt bij 8,9 cm', () => {
    const c = newChart(ds, 'scatter', 'T')
    applyJournal(c, 'nature')
    // 460 px op 8,9 cm = 252,3 pt: 7 pt = 12,76 px, afgerond op een halve pixel.
    expect(c.fontSize).toBe(13)
    expect(c.exportWidthCm).toBe(8.9)
    const s: Spec = buildSpec(ds, c, opts)
    expect(s.config.axis.labelFontSize).toBe(13)
    expect(s.config.font).toContain('Arial')
  })

  it('dezelfde grafiek voor een andere dataset, reeksen op naam', () => {
    const other = datasetFromRows('Tweede', [['Monster', 'Concentratie (mg/L)', 'Meting 1 (AU)', 'Meting 2 (AU)', 'Meting 3 (AU)'], ['A', '1', '0,1', '0,1', '0,1']], true)
    const c = { ...newChart(ds, 'scatter', 'T'), y: [group, col(4)], title: 'Titel' }
    const copy = chartForDataset(c, other, ds, 'Kopie')
    expect(copy.datasetId).toBe(other.id)
    expect(copy.x).toBe(`c:${other.columns[1]!.id}`)
    expect(copy.y).toEqual([`g:${other.groups[0]!.id}`, `c:${other.columns[0]!.id}`])
    expect(copy.title).toBe('Titel')
    expect(copy.id).not.toBe(c.id)
  })
})

describe('bugcheck na v0.38.0', () => {
  it('een punt op de rand van een zelf gekozen asbereik wordt niet afgeknipt maar buiten het bereik weggelaten', () => {
    const d = datasetFromRows('r', [['x', 'y'], ['0', '1'], ['5', '2'], ['20', '3']], true)
    const c = newChart(d, 'scatter', 'g')
    c.axes.x = { min: 0, max: 10, log: false }
    const spec = buildSpec(d, c, { locale: 'nl', words: { count: 'n', value: 'v' } }) as unknown as { layer: { mark: { type: string; clip?: boolean }; transform?: { filter: string }[] }[] }
    const pts = spec.layer.find((l) => l.mark.type === 'point')!
    expect(pts.mark.clip).toBeUndefined()
    expect(pts.transform).toEqual([{ filter: 'datum.x >= 0 && datum.x <= 10' }])
    expect(() => compile(spec as never)).not.toThrow()
  })
  it('regelscheiders in een groepsnaam breken de as-labels niet', () => {
    const names = ['A\u2028B', 'C\u2029D', 'E"F']
    const text = exprLiteral(names)
    expect(text).not.toMatch(/[\u2028\u2029]/)
    expect(() => parseExpression(`${text}[datum.value]`)).not.toThrow()
    expect(() => parseExpression(`${JSON.stringify(names)}[datum.value]`)).toThrow()
  })
})
