import type { TopLevelSpec } from 'vega-lite'
import { type Dataset, headerLabel, newId, parseNumber } from '../data/dataset'
import { significant } from '../format'
import { type SeriesRef, groupValues, regression, resolveRef, rowStats } from '../stats/stats'

export type ChartType = 'scatter' | 'line' | 'bar' | 'histogram' | 'boxplot'

/** Een grafiek hoort bij precies één dataset. Reeksen zijn `c:<kolom-id>` of `g:<groep-id>`. */
export interface Chart {
  id: string
  datasetId: string
  name: string
  type: ChartType
  x: string | null
  y: string[]
  errorBars: 'sd' | 'sem' | 'none'
  trendline: boolean
  equation: boolean
  origin: boolean
  /** Aantal klassen van een histogram; null kiest met de regel van Sturges. */
  bins: number | null
  title: string
  caption: string
  xTitle: string | null
  yTitle: string | null
}

export interface BuildOptions {
  locale: string
  words: { count: string; value: string }
}

const ACCENT = '#0F766E'
const TREND = '#C2410C'
/** Okabe-Ito: te onderscheiden voor kleurenblinden. */
const PALETTE = ['#0072B2', '#E69F00', '#009E73', '#CC79A7', '#56B4E9', '#D55E00', '#000000', '#F0E442']

export function sturges(n: number) {
  return n < 2 ? 1 : Math.ceil(Math.log2(n)) + 1
}

export function seriesOptions(ds: Dataset) {
  return [
    ...ds.columns.filter((c) => !c.group).map((c) => ({ value: `c:${c.id}`, label: headerLabel(c), kind: c.kind })),
    ...ds.groups.map((g) => ({ value: `g:${g.id}`, label: refLabel(ds, `g:${g.id}`), kind: 'number' as const })),
  ]
}

/** Naam met eenheid, voor astitels en legenda. Een groep krijgt de eenheid van zijn kolommen. */
export function refLabel(ds: Dataset, value: string | null) {
  if (!value) return ''
  const id = value.slice(2)
  if (value.startsWith('g:')) {
    const g = ds.groups.find((x) => x.id === id)
    if (!g) return ''
    return headerLabel({ name: g.name, unit: ds.columns.find((c) => c.group === id)?.unit ?? '' })
  }
  const c = ds.columns.find((x) => x.id === id)
  return c ? headerLabel(c) : ''
}

export function newChart(ds: Dataset, type: ChartType, name: string): Chart {
  const options = seriesOptions(ds)
  const numeric = options.filter((o) => o.kind === 'number').map((o) => o.value)
  const y = numeric.find((v) => v.startsWith('g:')) ?? numeric[1] ?? numeric[0] ?? null
  const text = options.find((o) => o.kind === 'text')?.value
  const x = type === 'bar' && text ? text : (numeric.find((v) => v !== y) ?? null)
  return {
    id: newId(),
    datasetId: ds.id,
    name,
    type,
    x,
    y: y ? [y] : [],
    errorBars: 'sd',
    trendline: type === 'scatter',
    equation: type === 'scatter',
    origin: false,
    bins: null,
    title: '',
    caption: '',
    xTitle: null,
    yTitle: null,
  }
}

interface Point {
  x: number | string
  y: number
  lo?: number
  hi?: number
  series: string
}

/** Per rij een punt: de waarde van een kolom, of het gemiddelde met foutbalk van een groep. */
function points(ds: Dataset, chart: Chart, xRef: SeriesRef, numericX: boolean): Point[] {
  const out: Point[] = []
  const xs = ds.rows.map((r) => {
    const cell = 'column' in xRef ? (r[xRef.column] ?? '') : ''
    return numericX ? ('column' in xRef ? parseNumber(cell) : null) : cell.trim() || null
  })
  const groupMeans = 'group' in xRef ? rowStats(ds, xRef.group).map((s) => s.mean) : null
  for (const value of chart.y) {
    const ref = resolveRef(ds, value)
    if (!ref) continue
    const label = refLabel(ds, value)
    const stats = 'group' in ref ? rowStats(ds, ref.group) : null
    ds.rows.forEach((r, i) => {
      const x = groupMeans ? groupMeans[i] : xs[i]
      if (x === null || x === undefined) return
      if (stats) {
        const s = stats[i]!
        if (s.mean === null) return
        const spread = chart.errorBars === 'sem' ? s.sem : chart.errorBars === 'sd' ? s.sd : null
        out.push({ x, y: s.mean, ...(spread !== null ? { lo: s.mean - spread, hi: s.mean + spread } : {}), series: label })
      } else {
        const y = parseNumber(r[(ref as { column: number }).column] ?? '')
        if (y !== null) out.push({ x, y, series: label })
      }
    })
  }
  return out
}

function values(ds: Dataset, value: string): number[] {
  const ref = resolveRef(ds, value)
  if (!ref) return []
  if ('group' in ref) return groupValues(ds, ref.group)
  return ds.rows.map((r) => parseNumber(r[ref.column] ?? '')).filter((v): v is number => v !== null)
}

function equationText(slope: number, intercept: number, origin: boolean, r2: number, locale: string) {
  const a = significant(slope, 4, locale)
  const line = origin ? `y = ${a}x` : `y = ${a}x ${intercept < 0 ? '−' : '+'} ${significant(Math.abs(intercept), 4, locale)}`
  return [line, `R² = ${significant(r2, 5, locale)}`]
}

/** Zet een dataset en grafiekinstellingen om in een Vega-Lite-definitie. De enige plek die Vega-Lite kent. */
export function buildSpec(ds: Dataset, chart: Chart, opts: BuildOptions): TopLevelSpec {
  const multi = chart.y.length > 1
  const color = multi
    ? { field: 'series', type: 'nominal' as const, title: null, scale: { range: PALETTE }, sort: null }
    : { value: ACCENT }
  const yAuto = multi ? opts.words.value : refLabel(ds, chart.y[0] ?? null)
  const xTitle = chart.xTitle ?? refLabel(ds, chart.x)
  const yTitle = chart.yTitle ?? yAuto
  const base = {
    $schema: 'https://vega.github.io/schema/vega-lite/v6.json',
    width: 520,
    height: 320,
    ...(chart.title ? { title: { text: chart.title } } : {}),
    config: { font: 'Figtree Variable, Figtree, system-ui, sans-serif', view: { stroke: null }, axis: { grid: true, gridColor: '#E5E7EB', domainColor: '#374151', tickColor: '#374151', labelColor: '#4B5563', titleColor: '#111827', titleFontWeight: 500 } },
  }

  if (chart.type === 'histogram') {
    const v = values(ds, chart.y[0] ?? '')
    return {
      ...base,
      data: { values: v.map((value) => ({ value })) },
      layer: [
        {
          mark: { type: 'bar', color: ACCENT, stroke: '#FFFFFF', strokeWidth: 1 },
          encoding: {
            x: { field: 'value', type: 'quantitative', bin: { maxbins: chart.bins ?? sturges(v.length) }, title: chart.xTitle ?? refLabel(ds, chart.y[0] ?? null) },
            y: { aggregate: 'count', type: 'quantitative', title: chart.yTitle ?? opts.words.count },
          },
        },
      ],
    } as TopLevelSpec
  }

  if (chart.type === 'boxplot') {
    const data = chart.y.flatMap((value) => values(ds, value).map((v) => ({ series: refLabel(ds, value), value: v })))
    return {
      ...base,
      data: { values: data },
      layer: [
        {
          mark: { type: 'boxplot', extent: 1.5, size: 40, color: ACCENT, median: { color: '#FFFFFF' } },
          encoding: {
            x: { field: 'series', type: 'nominal', title: chart.xTitle ?? null, sort: null, axis: { labelAngle: 0 } },
            y: { field: 'value', type: 'quantitative', title: chart.yTitle ?? (multi ? opts.words.value : refLabel(ds, chart.y[0] ?? null)) },
          },
        },
      ],
    } as TopLevelSpec
  }

  const xRef = resolveRef(ds, chart.x)
  const numericX = chart.type !== 'bar'
  const data = xRef ? points(ds, chart, xRef, numericX) : []
  const xEnc = numericX
    ? { field: 'x', type: 'quantitative' as const, title: xTitle }
    : { field: 'x', type: 'nominal' as const, title: xTitle, sort: null, axis: { labelAngle: 0 } }
  const yEnc = { field: 'y', type: 'quantitative' as const, title: yTitle }
  const offset = multi && chart.type === 'bar' ? { xOffset: { field: 'series', sort: null } } : {}
  const layer: object[] = []

  if (chart.type === 'bar') layer.push({ mark: { type: 'bar' }, encoding: { x: xEnc, y: yEnc, color, ...offset } })
  if (chart.type === 'line') layer.push({ mark: { type: 'line', strokeWidth: 2 }, encoding: { x: xEnc, y: yEnc, color, ...(multi ? { detail: { field: 'series' } } : {}) } })
  if (chart.type === 'scatter' || chart.type === 'line') layer.push({ mark: { type: 'point', filled: true, size: 60, opacity: 1 }, encoding: { x: xEnc, y: yEnc, color } })

  if (chart.errorBars !== 'none' && data.some((p) => p.lo !== undefined)) {
    layer.push({
      mark: { type: 'errorbar', ticks: { size: 8 }, color: '#374151' },
      encoding: { x: xEnc, y: { field: 'lo', type: 'quantitative', title: yTitle }, y2: { field: 'hi' }, ...offset },
    })
  }

  if (chart.trendline && numericX) {
    const lines: { x: number; y: number; series: string }[] = []
    const labels: string[] = []
    for (const series of [...new Set(data.map((p) => p.series))]) {
      const pts = data.filter((p) => p.series === series)
      const fit = regression(pts.map((p) => p.x as number), pts.map((p) => p.y), chart.origin)
      if (!fit) continue
      const xs = pts.map((p) => p.x as number)
      const lo = chart.origin ? Math.min(0, ...xs) : Math.min(...xs)
      const hi = Math.max(...xs)
      lines.push({ x: lo, y: fit.intercept + fit.slope * lo, series }, { x: hi, y: fit.intercept + fit.slope * hi, series })
      labels.push(...equationText(fit.slope, fit.intercept, chart.origin, fit.r2, opts.locale).map((l) => (multi ? `${series}: ${l}` : l)))
    }
    if (lines.length) {
      layer.push({
        data: { values: lines },
        mark: { type: 'line', strokeDash: [6, 4], strokeWidth: 2, ...(multi ? {} : { color: TREND }) },
        encoding: { x: { field: 'x', type: 'quantitative' }, y: { field: 'y', type: 'quantitative' }, ...(multi ? { color, detail: { field: 'series' } } : {}) },
      })
      if (chart.equation) {
        layer.push({
          data: { values: [{}] },
          mark: { type: 'text', align: 'left', baseline: 'top', x: 12, y: 8, fontSize: 12, lineHeight: 16, color: '#111827' },
          encoding: { text: { value: labels } },
        })
      }
    }
  }

  return { ...base, data: { values: data }, layer } as TopLevelSpec
}

/** Een korte beschrijving voor schermlezers. */
export function describeChart(ds: Dataset, chart: Chart) {
  return [chart.title || chart.name, refLabel(ds, chart.x), ...chart.y.map((y) => refLabel(ds, y))].filter(Boolean).join(', ')
}
