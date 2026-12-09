import type { TopLevelSpec } from 'vega-lite'
import { type Dataset, cellValue, headerLabel, isExcluded, newId, parseNumber } from '../data/dataset'
import { isGrowthCurve, refRole, xPriority } from '../data/quantity'
import { significant } from '../format'
import type { OutputSettings } from '../output'
import { type TrendType, fitTrend, predict } from '../stats/fit'
import { trendFormula } from '../stats/formula-view'
import { type SeriesRef, groupValues, resolveRef, rowStats, rowValues } from '../stats/stats'
import { stars, tCritical, tTestIndependent } from '../stats/tests'

export type ChartType = 'scatter' | 'line' | 'bar' | 'histogram' | 'boxplot'
export type StyleName = 'report' | 'presentation' | 'screen'

/** De vakjes: onderdelen van een grafiek die aan of uit kunnen. */
export interface Toggles {
  grid: boolean
  legend: boolean
  axisTitles: boolean
  units: boolean
  errorBars: boolean
  dataLabels: boolean
  trendline: boolean
  equation: boolean
  /** Sterretjes boven staven: elke staaf vergeleken met de eerste. */
  significance: boolean
  /** Uitgesloten punten grijs en open tonen (ze tellen nergens mee). */
  excluded: boolean
}
export const TOGGLES: (keyof Toggles)[] = ['grid', 'legend', 'axisTitles', 'units', 'errorBars', 'dataLabels', 'trendline', 'equation', 'significance', 'excluded']

export interface AxisSettings {
  min: number | null
  max: number | null
  log: boolean
}

/** Een grafiek hoort bij precies één dataset. Reeksen zijn `c:<kolom-id>` of `g:<groep-id>`. */
export interface Chart extends OutputSettings {
  id: string
  datasetId: string
  name: string
  type: ChartType
  x: string | null
  y: string[]
  style: StyleName
  show: Toggles
  errorBars: 'sd' | 'sem' | 'ci95'
  /** Door de oorsprong (alleen bij een lineaire of polynoom-trendlijn). */
  origin: boolean
  /** Soort trendlijn, met de graad van een polynoom en de periode van een voortschrijdend gemiddelde. */
  trend: { type: TrendType; degree: number; period: number; /** Alleen punten met x in dit bereik (bijvoorbeeld de log-fase). */ range?: [number, number] | null }
  /** Hoe e-machten in de vergelijking staan: e^(0,23x) of exp(0,23x). */
  expNotation: 'caret' | 'exp'
  /** Aantal klassen van een histogram; null kiest met de regel van Sturges. */
  bins: number | null
  axes: { x: AxisSettings; y: AxisSettings }
  title: string
  caption: string
  xTitle: string | null
  yTitle: string | null
}

export interface BuildOptions {
  locale: string
  words: { count: string; value: string }
}

/** Een stijl is een vaste set standaardinstellingen voor één bestemming. */
export const STYLES: Record<StyleName, { width: number; height: number; font: string; fontSize: number; titleSize: number; stroke: number; point: number; color: string; grid: boolean; dataLabels: (type: ChartType) => boolean }> = {
  report: { width: 460, height: 300, font: 'Arial, Helvetica, sans-serif', fontSize: 11, titleSize: 13, stroke: 1.5, point: 36, color: '#111827', grid: false, dataLabels: () => false },
  presentation: { width: 640, height: 400, font: 'Figtree Variable, Figtree, Arial, sans-serif', fontSize: 16, titleSize: 20, stroke: 3, point: 120, color: '#0F766E', grid: true, dataLabels: (t) => t === 'bar' },
  screen: { width: 520, height: 320, font: 'Figtree Variable, Figtree, Arial, sans-serif', fontSize: 12, titleSize: 14, stroke: 2, point: 60, color: '#0F766E', grid: true, dataLabels: () => false },
}

const TREND = '#C2410C'
/** Okabe-Ito: te onderscheiden voor kleurenblinden en met verschillende helderheid voor zwart-wit. */
const PALETTE = ['#0072B2', '#E69F00', '#009E73', '#CC79A7', '#56B4E9', '#D55E00', '#000000', '#F0E442']
/** Vormen en streepjes, zodat reeksen ook zonder kleur te onderscheiden zijn. */
const SHAPES = ['circle', 'square', 'triangle-up', 'diamond', 'cross', 'triangle-down', 'triangle-left', 'triangle-right']
const DASHES = [[1, 0], [6, 3], [2, 2], [8, 3, 2, 3], [4, 4], [10, 2]]

export function styleDefaults(style: StyleName, type: ChartType): Toggles {
  const trend = type === 'scatter'
  return { grid: STYLES[style].grid, legend: true, axisTitles: true, units: true, errorBars: true, dataLabels: STYLES[style].dataLabels(type), trendline: trend, equation: trend, significance: false, excluded: true }
}

/** Een stijl kiezen zet de vakjes terug naar de standaard van die stijl. */
export function applyStyle(chart: Chart, style: StyleName) {
  chart.style = style
  chart.show = styleDefaults(style, chart.type)
}

const noAxis = (): AxisSettings => ({ min: null, max: null, log: false })

/** Vult velden aan die in oudere versies nog niet bestonden. */
export function normalizeChart(chart: Chart) {
  const old = chart as Omit<Chart, 'errorBars'> & { trendline?: boolean; equation?: boolean; errorBars: string }
  chart.style ??= 'report'
  if (!chart.show) {
    chart.show = styleDefaults(chart.style, chart.type)
    if (old.trendline !== undefined) chart.show.trendline = old.trendline
    if (old.equation !== undefined) chart.show.equation = old.equation
    if (old.errorBars === 'none') chart.show.errorBars = false
    delete old.trendline
    delete old.equation
  }
  chart.show.significance ??= false
  chart.show.excluded ??= true
  if (old.errorBars !== 'sd' && old.errorBars !== 'sem' && old.errorBars !== 'ci95') old.errorBars = 'sd'
  chart.axes ??= { x: noAxis(), y: noAxis() }
  chart.trend ??= { type: 'linear', degree: 2, period: 2 }
  chart.expNotation ??= 'caret'
  return chart
}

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
export function refLabel(ds: Dataset, value: string | null, withUnit = true) {
  if (!value) return ''
  const id = value.slice(2)
  let label: { name: string; unit: string } | undefined
  if (value.startsWith('g:')) {
    const g = ds.groups.find((x) => x.id === id)
    if (g) label = { name: g.name, unit: ds.columns.find((c) => c.group === id)?.unit ?? '' }
  } else label = ds.columns.find((x) => x.id === id)
  if (!label) return ''
  return withUnit ? headerLabel(label) : label.name
}

export function newChart(ds: Dataset, type: ChartType, name: string, style: StyleName = 'report'): Chart {
  const options = seriesOptions(ds)
  const numeric = options.filter((o) => o.kind === 'number').map((o) => o.value)
  const role = new Map(numeric.map((v) => [v, refRole(ds, v)]))
  // Wat je instelt (concentratie, tijd) op x; wat je meet op y. Onbekende kolommen vullen aan.
  const settings = numeric.filter((v) => role.get(v) === 'independent').sort((a, b) => xPriority(ds, a) - xPriority(ds, b))
  const x0 = settings[0] ?? null
  const y =
    numeric.find((v) => v !== x0 && role.get(v) === 'dependent') ??
    numeric.find((v) => v !== x0 && v.startsWith('g:')) ??
    numeric.find((v) => v !== x0 && role.get(v) === null && v !== numeric[0]) ??
    numeric.find((v) => v !== x0) ??
    null
  const texts = options.filter((o) => o.kind === 'text').map((o) => o.value)
  const text = texts.find((v) => refRole(ds, v) === 'label') ?? texts[0]
  const x = type === 'bar' && text ? text : (x0 ?? numeric.find((v) => v !== y) ?? null)
  return {
    id: newId(),
    datasetId: ds.id,
    name,
    type,
    x,
    y: y ? [y] : [],
    style,
    show: styleDefaults(style, type),
    errorBars: 'sd',
    origin: false,
    // Een groeicurve (tijd en OD) begint met een exponentiële lijn.
    trend: { type: isGrowthCurve(ds, x, y) ? 'exponential' : 'linear', degree: 2, period: 2 },
    expNotation: 'caret',
    bins: null,
    axes: { x: noAxis(), y: noAxis() },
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
  label: string
  /** Rijnummer in de dataset. */
  row: number
}

/** Per rij een punt: de waarde van een kolom, of het gemiddelde met foutbalk van een groep. */
function points(ds: Dataset, chart: Chart, xRef: SeriesRef, numericX: boolean, locale: string): Point[] {
  const out: Point[] = []
  const xs = ds.rows.map((r) => {
    const cell = 'column' in xRef ? (r[xRef.column] ?? '') : ''
    return numericX ? ('column' in xRef ? parseNumber(cell) : null) : cell.trim() || null
  })
  const groupMeans = 'group' in xRef ? rowStats(ds, xRef.group).map((s) => s.mean) : null
  for (const value of chart.y) {
    const ref = resolveRef(ds, value)
    if (!ref) continue
    const series = refLabel(ds, value, chart.show.units)
    const stats = 'group' in ref ? rowStats(ds, ref.group) : null
    ds.rows.forEach((r, i) => {
      const x = groupMeans ? groupMeans[i] : xs[i]
      if (x === null || x === undefined) return
      if (stats) {
        const s = stats[i]!
        if (s.mean === null) return
        const spread = chart.errorBars === 'sem' ? s.sem : chart.errorBars === 'ci95' ? (s.sem === null ? null : s.sem * tCritical(s.n - 1)) : s.sd
        out.push({ x, y: s.mean, ...(spread !== null ? { lo: s.mean - spread, hi: s.mean + spread } : {}), series, label: significant(s.mean, 3, locale), row: i })
      } else {
        const y = parseNumber(r[(ref as { column: number }).column] ?? '')
        if (y !== null) out.push({ x, y, series, label: significant(y, 3, locale), row: i })
      }
    })
  }
  return out
}

/** Uitgesloten waarden van kolommen op de y-as (of rijen met een uitgesloten x), om grijs te tonen. */
function excludedPoints(ds: Dataset, chart: Chart, xRef: SeriesRef): { x: number; y: number }[] {
  if (!('column' in xRef)) return []
  const out: { x: number; y: number }[] = []
  for (const value of chart.y) {
    const ref = resolveRef(ds, value)
    if (!ref || !('column' in ref)) continue
    ds.rows.forEach((r) => {
      const xc = r[xRef.column] ?? ''
      const yc = r[ref.column] ?? ''
      if (!isExcluded(xc) && !isExcluded(yc)) return
      const x = cellValue(xc)
      const y = cellValue(yc)
      if (x !== null && y !== null) out.push({ x, y })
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

function scale(axis: AxisSettings) {
  return {
    ...(axis.log ? { type: 'log' as const } : { zero: axis.min === null ? undefined : false }),
    ...(axis.min !== null ? { domainMin: axis.min } : {}),
    ...(axis.max !== null ? { domainMax: axis.max } : {}),
    ...(axis.min !== null || axis.max !== null ? { nice: false } : {}),
  }
}

/** Zet een dataset en grafiekinstellingen om in een Vega-Lite-definitie. De enige plek die Vega-Lite kent. */
export function buildSpec(ds: Dataset, original: Chart, opts: BuildOptions): TopLevelSpec {
  // Een kopie aanvullen: een ander tabblad met een oudere versie kan een grafiek zonder nieuwe velden bewaren.
  const chart = normalizeChart({ ...original })
  // De kolom op de x-as is geen reeks op de y-as.
  if (chart.type !== 'histogram' && chart.type !== 'boxplot') chart.y = chart.y.filter((y) => y !== chart.x)
  const st = STYLES[chart.style]
  const show = chart.show
  const multi = chart.y.length > 1
  const legend = show.legend && multi ? {} : null
  const color = multi ? { field: 'series', type: 'nominal' as const, title: null, scale: { range: PALETTE }, sort: null, legend } : { value: st.color }
  const shape = multi ? { shape: { field: 'series', type: 'nominal' as const, title: null, scale: { range: SHAPES }, sort: null, legend } } : {}
  const title = (custom: string | null, auto: string) => (show.axisTitles ? (custom ?? auto) : null)
  const clip = chart.axes.x.min !== null || chart.axes.x.max !== null || chart.axes.y.min !== null || chart.axes.y.max !== null
  const base = {
    $schema: 'https://vega.github.io/schema/vega-lite/v6.json',
    width: st.width,
    height: st.height,
    ...(chart.title ? { title: { text: chart.title } } : {}),
    config: {
      font: st.font,
      view: { stroke: null },
      title: { fontSize: st.titleSize, fontWeight: 600, anchor: 'start' as const },
      axis: { grid: show.grid, gridColor: '#E5E7EB', domainColor: '#374151', tickColor: '#374151', labelColor: '#374151', titleColor: '#111827', titleFontWeight: 500, labelFontSize: st.fontSize, titleFontSize: st.fontSize + 1 },
      legend: { labelFontSize: st.fontSize, symbolSize: st.point },
      text: { fontSize: st.fontSize },
    },
  }

  if (chart.type === 'histogram') {
    const label = refLabel(ds, chart.y[0] ?? null, show.units)
    const enc = {
      x: { field: 'value', type: 'quantitative', bin: { maxbins: chart.bins ?? sturges(values(ds, chart.y[0] ?? '').length) }, title: title(chart.xTitle, label) },
      y: { aggregate: 'count', type: 'quantitative', title: title(chart.yTitle, opts.words.count), scale: scale(chart.axes.y) },
    }
    return {
      ...base,
      data: { values: values(ds, chart.y[0] ?? '').map((value) => ({ value })) },
      layer: [
        { mark: { type: 'bar', color: st.color, stroke: '#FFFFFF', strokeWidth: 1, clip }, encoding: enc },
        ...(show.dataLabels ? [{ mark: { type: 'text', baseline: 'bottom', dy: -3, color: '#111827' }, encoding: { ...enc, text: { aggregate: 'count', type: 'quantitative' } } }] : []),
      ],
    } as TopLevelSpec
  }

  if (chart.type === 'boxplot') {
    const data = chart.y.flatMap((value) => values(ds, value).map((v) => ({ series: refLabel(ds, value, show.units), value: v })))
    return {
      ...base,
      data: { values: chart.axes.y.log ? data.filter((d) => d.value > 0) : data },
      layer: [
        {
          mark: { type: 'boxplot', extent: 1.5, size: Math.max(24, st.point / 2), color: st.color, median: { color: '#FFFFFF' }, clip },
          encoding: {
            x: { field: 'series', type: 'nominal', title: show.axisTitles ? chart.xTitle : null, sort: null, axis: { labelAngle: 0 } },
            y: { field: 'value', type: 'quantitative', title: title(chart.yTitle, multi ? opts.words.value : refLabel(ds, chart.y[0] ?? null, show.units)), scale: scale(chart.axes.y) },
          },
        },
      ],
    } as TopLevelSpec
  }

  const xRef = resolveRef(ds, chart.x)
  const numericX = chart.type !== 'bar'
  const all = xRef ? points(ds, chart, xRef, numericX, opts.locale) : []
  let data = all
  if (chart.axes.y.log) data = data.filter((p) => p.y > 0)
  if (numericX && chart.axes.x.log) data = data.filter((p) => (p.x as number) > 0)
  const xEnc = numericX
    ? { field: 'x', type: 'quantitative' as const, title: title(chart.xTitle, refLabel(ds, chart.x, show.units)), scale: scale(chart.axes.x) }
    : { field: 'x', type: 'nominal' as const, title: title(chart.xTitle, refLabel(ds, chart.x, show.units)), sort: null, axis: { labelAngle: 0 } }
  const yEnc = { field: 'y', type: 'quantitative' as const, title: title(chart.yTitle, multi ? opts.words.value : refLabel(ds, chart.y[0] ?? null, show.units)), scale: scale(chart.axes.y) }
  const offset = multi && chart.type === 'bar' ? { xOffset: { field: 'series', sort: null } } : {}
  const layer: object[] = []

  if (chart.type === 'bar') layer.push({ mark: { type: 'bar', clip }, encoding: { x: xEnc, y: yEnc, color, ...offset } })
  if (chart.type === 'line') {
    const dash = multi ? { strokeDash: { field: 'series', type: 'nominal', scale: { range: DASHES }, sort: null, legend } } : {}
    layer.push({ mark: { type: 'line', strokeWidth: st.stroke, clip }, encoding: { x: xEnc, y: yEnc, color, ...dash } })
  }
  if (chart.type === 'scatter' || chart.type === 'line') {
    layer.push({ mark: { type: 'point', filled: true, size: st.point, opacity: 1, clip }, encoding: { x: xEnc, y: yEnc, color, ...shape } })
  }

  if (show.excluded && numericX && xRef) {
    let ex = excludedPoints(ds, chart, xRef)
    if (chart.axes.y.log) ex = ex.filter((p) => p.y > 0)
    if (chart.axes.x.log) ex = ex.filter((p) => p.x > 0)
    if (ex.length) {
      layer.push({
        data: { values: ex },
        mark: { type: 'point', filled: false, shape: 'circle', size: st.point, color: '#9CA3AF', strokeWidth: 1.2, clip },
        encoding: { x: { field: 'x', type: 'quantitative' }, y: { field: 'y', type: 'quantitative' } },
      })
    }
  }

  if (show.errorBars && data.some((p) => p.lo !== undefined)) {
    layer.push({
      mark: { type: 'errorbar', ticks: { size: Math.max(6, st.point / 8) }, color: '#374151', thickness: Math.max(1, st.stroke / 1.5), clip },
      encoding: { x: xEnc, y: { field: 'lo', type: 'quantitative', title: yEnc.title, scale: yEnc.scale }, y2: { field: 'hi' }, ...offset },
    })
  }

  if (show.dataLabels) {
    layer.push({
      mark: { type: 'text', baseline: 'bottom', dy: chart.type === 'bar' ? -3 : -8, color: '#111827', clip },
      encoding: { x: xEnc, y: yEnc, text: { field: 'label' }, ...offset },
    })
  }

  // Sterretjes: elke staaf tegen de eerste (Welch t-toets op de herhalingen van die rijen, zonder correctie).
  const group = chart.y.length === 1 && chart.y[0]!.startsWith('g:') ? chart.y[0]!.slice(2) : null
  if (show.significance && chart.type === 'bar' && group && data.length > 1) {
    const first = rowValues(ds, ds.rows[data[0]!.row]!, group)
    const marks = data.slice(1).flatMap((p) => {
      const r = tTestIndependent(rowValues(ds, ds.rows[p.row]!, group), first, true)
      return r ? [{ x: p.x, y: show.errorBars && p.hi !== undefined ? p.hi : p.y, stars: stars(r.p) }] : []
    })
    layer.push({
      data: { values: marks },
      mark: { type: 'text', baseline: 'bottom', dy: -4, fontWeight: 600, color: '#111827', clip },
      encoding: { x: xEnc, y: { field: 'y', type: 'quantitative', scale: yEnc.scale }, text: { field: 'stars' } },
    })
  }

  if (show.trendline && numericX) {
    const lines: { x: number; y: number; series: string }[] = []
    const labels: string[] = []
    const logX = chart.axes.x.log
    const logY = chart.axes.y.log
    const origin = chart.origin && (chart.trend.type === 'linear' || chart.trend.type === 'polynomial')
    // Rekenen met alle punten, zodat de vergelijking gelijk is aan die in de statistiek.
    for (const series of [...new Set(all.map((p) => p.series))]) {
      const range = chart.trend.range
      const pts = all.filter((p) => p.series === series && (!range || ((p.x as number) >= range[0] && (p.x as number) <= range[1])))
      const fit = fitTrend(pts.map((p) => p.x as number), pts.map((p) => p.y), { ...chart.trend, origin })
      if (!fit) continue
      if (fit.points) {
        for (const p of fit.points) if ((!logX || p.x > 0) && (!logY || p.y > 0)) lines.push({ ...p, series })
      } else {
        // Tekenen over het bereik van de punten die meedoen; op een logaritmische as alleen positieve x.
        let [lo, hi] = fit.range
        if (origin && !logX) lo = Math.min(lo, 0)
        if (logX) lo = Math.max(lo, (data.filter((p) => p.series === series && (p.x as number) > 0).reduce((a, p) => Math.min(a, p.x as number), Infinity)))
        if (!(hi >= lo) || !Number.isFinite(lo)) continue
        // Een rechte lijn op gewone assen heeft twee punten nodig; al het andere is een kromme.
        const steps = fit.type === 'linear' && !logX && !logY ? 1 : 80
        for (let i = 0; i <= steps; i++) {
          const x = logX ? lo * (hi / lo) ** (i / steps) : lo + ((hi - lo) * i) / steps
          const y = predict(fit, x)
          if (Number.isFinite(y) && (!logY || y > 0)) lines.push({ x, y, series })
        }
      }
      const formula = trendFormula(fit, true, { locale: opts.locale, exp: chart.expNotation })
      const text = [formula?.text, fit.r2 === null ? null : `R² = ${significant(fit.r2, 5, opts.locale)}`].filter((v): v is string => !!v)
      labels.push(...text.map((l) => (multi ? `${series}: ${l}` : l)))
    }
    if (lines.length) {
      layer.push({
        data: { values: lines },
        mark: { type: 'line', strokeDash: [6, 4], strokeWidth: st.stroke, clip, ...(multi ? {} : { color: TREND }) },
        encoding: { x: { field: 'x', type: 'quantitative' }, y: { field: 'y', type: 'quantitative' }, ...(multi ? { color, detail: { field: 'series' } } : {}) },
      })
      if (show.equation && labels.length) {
        layer.push({
          data: { values: [{}] },
          mark: { type: 'text', align: 'left', baseline: 'top', x: 12, y: 8, lineHeight: st.fontSize + 4, color: '#111827' },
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
