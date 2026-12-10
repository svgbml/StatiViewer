import { tukeyLetters } from '../tables/extras'
import { type Photo, mapSpec, photoSpec } from './photo'
import { SPECIAL_TYPES, type SpecialType, insetLayers, specialSpec } from './special'
import type { TopLevelSpec } from 'vega-lite'
import { type Dataset, cellText, cellValue, groupUnit, headerLabel, isExcluded, newId, parseNumber } from '../data/dataset'
import { columnTimes, isTimeColumn, parseDateTime, timeFormat } from '../data/time'
import { refRole, xPriority } from '../data/quantity'
import { significant } from '../format'
import type { OutputSettings } from '../output'
import { type TrendType, fitTrend, predict } from '../stats/fit'
import { trendFormula } from '../stats/formula-view'
import { type SeriesRef, groupValues, resolveRef, rowStats, rowValues } from '../stats/stats'
import { tukeyHsd } from '../stats/nonparam'
import { defaultTrendType } from '../stats/series'
import { stars, tCritical, tTestIndependent } from '../stats/tests'
import { beeswarm, violins } from './shapes'
import { trendBand } from '../stats/ci'

export type ChartType = 'scatter' | 'line' | 'bar' | 'histogram' | 'boxplot' | 'pie' | 'violin' | 'beeswarm' | SpecialType | 'photo' | 'map'
/** Alle grafieksoorten, in de volgorde van de keuzelijst. */
export const CHART_TYPES: ChartType[] = ['scatter', 'line', 'bar', 'pie', 'histogram', 'boxplot', 'violin', 'beeswarm', ...SPECIAL_TYPES, 'map', 'photo']
/** De gewone soorten staan als knoppen; de rest in een keuzelijst. */
export const BASIC_TYPES: ChartType[] = ['scatter', 'line', 'bar', 'pie', 'histogram', 'boxplot', 'violin', 'beeswarm']
/** Grafieksoorten zonder x-kolom: elke reeks is een categorie. */
export const NO_X: ChartType[] = ['histogram', 'boxplot', 'violin', 'beeswarm', 'qq', 'venn', 'photo']
/** Grafieken met categorieën (een tekstkolom) op x. */
export const TEXT_X: ChartType[] = ['bar', 'pie', 'forest', 'radar']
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
  /** De losse herhalingen als punten op de staven (v0.32.0). */
  points: boolean
  /** 95%-betrouwbaarheidsband rond de trendlijn (v0.33.0). */
  band: boolean
}
export const TOGGLES: (keyof Toggles)[] = ['grid', 'legend', 'axisTitles', 'units', 'errorBars', 'dataLabels', 'trendline', 'equation', 'band', 'significance', 'excluded', 'points']

export type PaletteName = 'okabe' | 'grey' | 'viridis' | 'tol'
/** Kleurenpaletten: Okabe-Ito (standaard), grijstinten, viridis en Paul Tol 'bright'; alle vier kleurenblindvriendelijk. */
export const PALETTES: Record<PaletteName, string[]> = {
  okabe: ['#0072B2', '#E69F00', '#009E73', '#CC79A7', '#56B4E9', '#D55E00', '#000000', '#F0E442'],
  grey: ['#000000', '#6B7280', '#A3A3A3', '#404040', '#D4D4D4', '#262626'],
  viridis: ['#440154', '#3B528B', '#21918C', '#5EC962', '#FDE725', '#482878', '#2C728E', '#ADDC30'],
  tol: ['#4477AA', '#EE6677', '#228833', '#CCBB44', '#66CCEE', '#AA3377', '#BBBBBB'],
}
export const FONTS = ['Arial, Helvetica, sans-serif', 'Helvetica, Arial, sans-serif', 'Times New Roman, Times, serif', 'Calibri, Carlito, Arial, sans-serif', 'Figtree Variable, Figtree, Arial, sans-serif']

/**
 * Richtlijnen van tijdschriften (v0.33.0): lettertype, lettergrootte in punten bij de kolombreedte, en die breedte.
 * Controleer altijd de actuele auteursrichtlijnen; deze waarden zijn een startpunt (zie ADR 0025).
 */
export const JOURNALS: Record<string, { font: string; pt: number; widthCm: number }> = {
  nature: { font: FONTS[0]!, pt: 7, widthCm: 8.9 },
  cell: { font: FONTS[0]!, pt: 7, widthCm: 8.5 },
  plos: { font: FONTS[0]!, pt: 10, widthCm: 19.05 },
  apa: { font: FONTS[0]!, pt: 10, widthCm: 15 },
}

/** Een gearceerd x-gebied (bijvoorbeeld de log-fase) of een hulplijn bij een vaste x of y. */
export interface Shade {
  id: string
  from: number
  to: number
  label: string
}
export interface Guide {
  id: string
  axis: 'x' | 'y'
  value: number
  label: string
}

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
  /** Sterretjes: Welch tegen de eerste staaf, of Tukey (gecorrigeerd voor alle paren). */
  starsMethod?: 'welch' | 'tukey' | 'letters'
  /** Aantal klassen van een histogram; null kiest met de regel van Sturges. */
  bins: number | null
  axes: { x: AxisSettings; y: AxisSettings }
  title: string
  caption: string
  xTitle: string | null
  yTitle: string | null
  annotations?: Annotation[]
  extra?: ExtraSeries[]
  /** Staafdiagram: gestapeld in plaats van naast elkaar, en liggend (v0.32.0). */
  bar?: { stacked: boolean; horizontal: boolean }
  /** Reeksen op een tweede y-as rechts (spreidings- en lijndiagram). */
  y2?: string[]
  /** Gebroken y-as: het stuk tussen deze twee waarden valt weg. */
  yBreak?: [number, number] | null
  /** Foutbalken uit een kolom met ± waarden, voor de eerste y-reeks en voor x (v0.33.0). */
  errorCols?: { x: string | null; y: string | null }
  shades?: Shade[]
  guides?: Guide[]
  /** Eigen kleur per reeks (sleutel: de reeks, `c:` of `g:`). */
  colors?: Record<string, string>
  palette?: PaletteName
  font?: string | null
  fontSize?: number | null
  /** Gekozen tijdschriftstijl en de bijbehorende exportbreedte. */
  journal?: string | null
  exportWidthCm?: number | null
  /** Ingezoomd stukje in de hoek (v0.48.0): x-bereik en eventueel y-bereik. */
  inset?: { x: [number, number]; y?: [number, number] | null } | null
  /** Foto met schaalbalk en gelbanden (v0.49.0). */
  photo?: Photo | null
  /** Alt-tekst, voor schermlezers en in Word (v0.50.0). Leeg: de voorgestelde tekst. */
  alt?: string
  /** Met en zonder uitgesloten punten naast elkaar (v0.50.0). */
  compare?: boolean
}

export interface BuildOptions {
  locale: string
  words: { count: string; value: string; quantiles?: string; withAll?: string; withoutExcluded?: string }
  /** Alle datasets van het project, voor reeksen uit een andere dataset. */
  datasets?: Dataset[]
}

/** Een pijl of tekst in de grafiek: bij het punt (x, y), met de tekst dx, dy pixels ernaast. */
export interface Annotation {
  id: string
  x: number
  y: number
  text: string
  arrow: boolean
  dx: number
  dy: number
}

/** Een reeks uit een andere dataset in dezelfde grafiek. */
export interface ExtraSeries {
  datasetId: string
  x: string
  y: string
}

/** Een stijl is een vaste set standaardinstellingen voor één bestemming. */
export const STYLES: Record<StyleName, { width: number; height: number; font: string; fontSize: number; titleSize: number; stroke: number; point: number; color: string; grid: boolean; dataLabels: (type: ChartType) => boolean }> = {
  report: { width: 460, height: 300, font: 'Arial, Helvetica, sans-serif', fontSize: 11, titleSize: 13, stroke: 1.5, point: 36, color: '#111827', grid: false, dataLabels: () => false },
  presentation: { width: 640, height: 400, font: 'Figtree Variable, Figtree, Arial, sans-serif', fontSize: 16, titleSize: 20, stroke: 3, point: 120, color: '#0F766E', grid: true, dataLabels: (t) => t === 'bar' },
  screen: { width: 520, height: 320, font: 'Figtree Variable, Figtree, Arial, sans-serif', fontSize: 12, titleSize: 14, stroke: 2, point: 60, color: '#0F766E', grid: true, dataLabels: () => false },
}

const TREND = '#C2410C'
/** Vormen en streepjes, zodat reeksen ook zonder kleur te onderscheiden zijn. */
const SHAPES = ['circle', 'square', 'triangle-up', 'diamond', 'cross', 'triangle-down', 'triangle-left', 'triangle-right']
const DASHES = [[1, 0], [6, 3], [2, 2], [8, 3, 2, 3], [4, 4], [10, 2]]

export function styleDefaults(style: StyleName, type: ChartType): Toggles {
  const trend = type === 'scatter'
  return { grid: STYLES[style].grid, legend: true, axisTitles: true, units: true, errorBars: true, dataLabels: STYLES[style].dataLabels(type) || type === 'pie', trendline: trend, equation: trend, band: false, significance: false, excluded: true, points: false }
}

/** De stijl met eigen lettertype, lettergrootte en kleur van de eerste reeks erin verwerkt. */
export function effectiveStyle(chart: Chart) {
  const st = STYLES[chart.style] ?? STYLES.report
  const size = chart.fontSize && chart.fontSize >= 4 && chart.fontSize <= 40 ? chart.fontSize : null
  return { ...st, font: chart.font || st.font, ...(size ? { fontSize: size, titleSize: size + 2 } : {}) }
}

/**
 * Tijdschriftstijl: verslagstijl zonder raster (de andere vakjes blijven), het lettertype en een lettergrootte in pixels die bij de
 * kolombreedte van het tijdschrift het gevraagde aantal punten geeft.
 */
export function applyJournal(chart: Chart, key: string) {
  const j = JOURNALS[key]
  if (!j) return
  // De verslagstijl zonder raster; de vakjes die al aan staan, blijven aan.
  chart.style = 'report'
  chart.show.grid = false
  chart.font = j.font
  // Pixels per punt bij export op de kolombreedte: breedte in pixels / breedte in punten (1 cm = 72/2,54 pt).
  chart.fontSize = Math.round(((j.pt * STYLES.report.width) / ((j.widthCm * 72) / 2.54)) * 2) / 2
  chart.journal = key
  chart.exportWidthCm = j.widthCm
}

/**
 * Dezelfde grafiek voor een andere dataset (v0.33.0): alle instellingen, met de reeksen gezocht op naam.
 * Reeksen die de andere dataset niet heeft, vallen weg; aantekeningen en reeksen uit andere datasets ook.
 */
export function chartForDataset(template: Chart, ds: Dataset, from: Dataset, name: string): Chart {
  const c = normalizeChart(JSON.parse(JSON.stringify(template)) as Chart)
  const map = (ref: string | null) => {
    if (!ref) return null
    const label = refLabel(from, ref, false).trim().toLowerCase()
    const hit = seriesOptions(ds).find((o) => refLabel(ds, o.value, false).trim().toLowerCase() === label)
    return hit?.value ?? null
  }
  const list = (refs: string[] | undefined) => (refs ?? []).map(map).filter((v): v is string => !!v)
  c.id = newId()
  c.datasetId = ds.id
  c.name = name
  c.x = map(c.x)
  c.y = list(c.y)
  c.y2 = list(c.y2)
  if (c.errorCols) c.errorCols = { x: map(c.errorCols.x), y: map(c.errorCols.y) }
  if (c.colors) c.colors = Object.fromEntries(Object.entries(c.colors).flatMap(([k, v]) => (map(k) ? [[map(k)!, v]] : [])))
  c.annotations = []
  c.extra = []
  c.trend = { ...c.trend, range: null }
  return c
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
  chart.show.points ??= false
  chart.show.band ??= false
  if (old.errorBars !== 'sd' && old.errorBars !== 'sem' && old.errorBars !== 'ci95') old.errorBars = 'sd'
  chart.axes ??= { x: noAxis(), y: noAxis() }
  chart.trend ??= { type: 'linear', degree: 2, period: 2 }
  chart.expNotation ??= 'caret'
  chart.starsMethod ??= 'welch'
  return chart
}

/** Een waarde als letterlijke tekst in een Vega-expressie. JSON laat U+2028 en U+2029 staan; Vega leest die als regeleinde en stopt. */
export function exprLiteral(v: unknown) {
  return JSON.stringify(v).replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')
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
    if (g) label = { name: g.name, unit: groupUnit(ds, id) }
  } else label = ds.columns.find((x) => x.id === id)
  if (!label) return ''
  return withUnit ? headerLabel(label) : label.name
}

/** Hoeveel reeksen een grafiek wil: forest plot 3 (schatting, onder, boven), contour 2 (y en z), radar alle, Venn 2 of 3 lijsten. */
/**
 * Kolommen herkend aan hun naam (v0.51.1): bij een vulkaanplot de fold change en de p-waarde,
 * bij een forest plot schatting, ondergrens en bovengrens. Null als de namen niets zeggen.
 */
export function namedPicks(type: ChartType, options: { value: string; kind: string; label?: string }[]): { x?: string; y: string[] } | null {
  const num = options.filter((o) => o.kind === 'number')
  const find = (re: RegExp, not: string[] = []) => num.find((o) => re.test(o.label ?? '') && !not.includes(o.value))?.value
  // Een los woord: geen letter ervoor of erna (zo telt ‘p’ in ‘pH’ niet).
  const word = (alts: string) => new RegExp(`(?<![a-z])(${alts})(?![a-z])`, 'i')
  if (type === 'volcano') {
    const x = find(/fold|log2|log₂|lfc/i) ?? find(word('fc'))
    const y = find(word('p|p-?waarde|p-?value|padj|q|fdr'), x ? [x] : [])
    return x && y ? { x, y: [y] } : null
  }
  if (type === 'forest') {
    const lo = find(/onder|lower|2[,.]5 ?%/i) ?? find(word('lo'))
    const hi = find(/boven|upper|97[,.]5 ?%/i, lo ? [lo] : []) ?? find(word('hi'), lo ? [lo] : [])
    const est = find(/schat|estim|effect|ratio|verschil|diff|gemiddeld|mean/i, [lo ?? '', hi ?? '']) ?? find(word('or|rr|hr'), [lo ?? '', hi ?? ''])
    return est && lo && hi ? { y: [est, lo, hi] } : null
  }
  return null
}

export function defaultY(type: ChartType, options: { value: string; kind: string; label?: string }[], x: string | null, y: string | null): string[] {
  const named = namedPicks(type, options)
  if (named) return named.y
  const numeric = options.filter((o) => o.kind === 'number' && o.value !== x).map((o) => o.value)
  const start = y && y !== x ? [y, ...numeric.filter((v) => v !== y)] : numeric
  if (type === 'forest') return start.slice(0, 3)
  if (type === 'contour' || type === 'surface') return start.slice(0, 2)
  if (type === 'radar') return start.slice(0, 8)
  if (type === 'venn') {
    // Bij drie of meer tekstkolommen is de eerste meestal de naam van de rij, geen lijst.
    const texts = options.filter((o) => o.kind === 'text').map((o) => o.value)
    const lists = texts.length >= 3 ? texts.slice(1) : texts
    return lists.length >= 2 ? lists.slice(0, 3) : [...lists, ...numeric].slice(0, 3)
  }
  return y ? [y] : []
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
  const x = TEXT_X.includes(type) && text ? text : (x0 ?? numeric.find((v) => v !== y) ?? null)
  const named = namedPicks(type, options)
  if (named) return { ...newChart(ds, 'scatter', name, style), type, x: named.x ?? x, y: named.y, show: styleDefaults(style, type) }
  if (type === 'map') {
    // Kaart: lengtegraad op x, breedtegraad als eerste reeks, herkend aan de kolomnaam.
    const named = (re: RegExp) => numeric.find((v) => re.test(refLabel(ds, v, false)))
    const lon = named(/lon|lengte|long|lng|oost|east/i) ?? numeric[0] ?? null
    const lat = named(/lat|breedte|noord|north/i) ?? numeric.find((v) => v !== lon) ?? null
    const rest = numeric.find((v) => v !== lon && v !== lat)
    return { ...newChart(ds, 'scatter', name, style), type, x: lon, y: [lat, rest].filter((v): v is string => !!v), show: styleDefaults(style, type) }
  }
  return {
    id: newId(),
    datasetId: ds.id,
    name,
    type,
    x,
    y: defaultY(type, options, x, y),
    style,
    show: styleDefaults(style, type),
    errorBars: 'sd',
    origin: false,
    // Een groeicurve (tijd en OD) begint met een exponentiële lijn.
    trend: { type: defaultTrendType(ds, x, y), degree: 2, period: 2 },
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
  /** Foutbalk in x-richting (v0.33.0). */
  xlo?: number
  xhi?: number
  series: string
  label: string
  /** Rijnummer in de dataset. */
  row: number
  /** Dataset van een extra reeks (anders die van de grafiek). */
  ds?: string
}

/** Per rij een punt: de waarde van een kolom, of het gemiddelde met foutbalk van een groep. */
function points(ds: Dataset, chart: Chart, xRef: SeriesRef, numericX: boolean, locale: string, times?: (number | null)[]): Point[] {
  const out: Point[] = []
  const xs = times ?? ds.rows.map((r) => {
    const cell = 'column' in xRef ? (r[xRef.column] ?? '') : ''
    return numericX ? ('column' in xRef ? parseNumber(cell) : null) : cell.trim() || null
  })
  const spreadOf = (s: { sd: number | null; sem: number | null; n: number }) => (chart.errorBars === 'sem' ? s.sem : chart.errorBars === 'ci95' ? (s.sem === null ? null : s.sem * tCritical(s.n - 1)) : s.sd)
  const xStats = 'group' in xRef ? rowStats(ds, xRef.group) : null
  // Foutbalken uit een kolom met ± waarden (v0.33.0): voor x, en voor de eerste y-reeks.
  const errCol = (ref: string | null | undefined) => {
    const r = ref ? resolveRef(ds, ref) : null
    return r && 'column' in r ? ds.rows.map((row) => parseNumber(row[r.column] ?? '')) : null
  }
  const xErr = numericLike(xs, xStats) ? errCol(chart.errorCols?.x) : null
  const yErr = errCol(chart.errorCols?.y)
  for (const value of chart.y) {
    const ref = resolveRef(ds, value)
    if (!ref) continue
    const series = refLabel(ds, value, chart.show.units)
    const stats = 'group' in ref ? rowStats(ds, ref.group) : null
    ds.rows.forEach((r, i) => {
      const x = xStats ? xStats[i]!.mean : xs[i]
      if (x === null || x === undefined) return
      const xs2 = xStats ? spreadOf(xStats[i]!) : xErr?.[i] != null ? Math.abs(xErr[i]!) : null
      const xe = typeof x === 'number' && xs2 !== null && xs2 !== undefined ? { xlo: x - xs2, xhi: x + xs2 } : {}
      if (stats) {
        const s = stats[i]!
        if (s.mean === null) return
        const spread = spreadOf(s)
        out.push({ x, y: s.mean, ...(spread !== null ? { lo: s.mean - spread, hi: s.mean + spread } : {}), ...xe, series, label: significant(s.mean, 3, locale), row: i })
      } else {
        const y = parseNumber(r[(ref as { column: number }).column] ?? '')
        const e = value === chart.y[0] && yErr?.[i] != null ? Math.abs(yErr[i]!) : null
        if (y !== null) out.push({ x, y, ...(e !== null ? { lo: y - e, hi: y + e } : {}), ...xe, series, label: significant(y, 3, locale), row: i })
      }
    })
  }
  return out
}

function numericLike(xs: (number | string | null)[], stats: unknown) {
  return !!stats || xs.some((v) => typeof v === 'number')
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

/** Een lege grafiek: de editor toont dan dat er te weinig gegevens zijn (v0.51.1). */
const EMPTY = { data: { values: [] }, mark: 'point', usermeta: { empty: true } }
export const isEmptySpec = (spec: unknown) => !!(spec as { usermeta?: { empty?: boolean } }).usermeta?.empty

/** Dataset waarin uitgesloten cellen weer meetellen: voor ‘met en zonder uitgesloten punten’ (167). */
export function includeAll(ds: Dataset): Dataset {
  return { ...ds, rows: ds.rows.map((r) => r.map((c) => (isExcluded(c) ? cellText(c) : c))) }
}
export const hasExcluded = (ds: Dataset) => ds.rows.some((r) => r.some(isExcluded))

/** Zet een dataset en grafiekinstellingen om in een Vega-Lite-definitie. De enige plek die Vega-Lite kent. */
export function buildSpec(ds: Dataset, original: Chart, opts: BuildOptions): TopLevelSpec {
  // Met en zonder uitgesloten punten naast elkaar (v0.50.0): twee keer dezelfde grafiek, links alles meegeteld.
  if (original.compare && hasExcluded(ds)) {
    const one = { ...original, compare: false, title: '' }
    const strip = (s: TopLevelSpec, text: string) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { $schema, config, ...rest } = s as any
      void $schema
      return { config, spec: { ...rest, title: { text, anchor: 'start', fontWeight: 600 } } }
    }
    const a = strip(buildSpec(includeAll(ds), { ...one, show: { ...one.show, excluded: false } }, opts), opts.words.withAll ?? 'Alle punten')
    const b = strip(buildSpec(ds, { ...one, show: { ...one.show, excluded: false } }, opts), opts.words.withoutExcluded ?? 'Zonder uitgesloten punten')
    return { $schema: 'https://vega.github.io/schema/vega-lite/v6.json', ...(original.title ? { title: { text: original.title } } : {}), hconcat: [a.spec, b.spec], config: a.config } as TopLevelSpec
  }
  // Een kopie aanvullen: een ander tabblad met een oudere versie kan een grafiek zonder nieuwe velden bewaren.
  const chart = normalizeChart({ ...original })
  // De kolom op de x-as is geen reeks op de y-as.
  if (!NO_X.includes(chart.type)) chart.y = chart.y.filter((y) => y !== chart.x)
  const y2 = chart.type === 'scatter' || chart.type === 'line' ? (chart.y2 ?? []).filter((v) => v !== chart.x && !chart.y.includes(v) && resolveRef(ds, v)) : []
  const st = effectiveStyle(chart)
  const show = chart.show
  const pal = PALETTES[chart.palette ?? 'okabe'] ?? PALETTES.okabe
  const extras = (chart.type === 'scatter' || chart.type === 'line' ? chart.extra ?? [] : []).filter((e) => opts.datasets?.some((d) => d.id === e.datasetId))
  const multi = chart.y.length + extras.length + y2.length > 1
  const leftMulti = chart.y.length + extras.length > 1
  const legend = show.legend && multi ? {} : null
  // Kleuren op volgorde van de reeksen, met eigen kleuren waar gekozen.
  const refs = [...chart.y, ...extras.map((e) => `${e.datasetId}|${e.y}`), ...y2]
  const domain = refs.map((r) => {
    if (!r.includes('|')) return refLabel(ds, r, show.units)
    const [dsId, y] = r.split('|') as [string, string]
    const other = opts.datasets?.find((d) => d.id === dsId)
    return other ? `${other.name}: ${refLabel(other, y, show.units)}` : ''
  })
  const range = refs.map((r, i) => chart.colors?.[r] ?? pal[i % pal.length]!)
  const color = multi ? { field: 'series', type: 'nominal' as const, title: null, scale: { domain, range }, sort: null, legend } : { value: chart.colors?.[chart.y[0] ?? ''] ?? (chart.palette && chart.palette !== 'okabe' ? pal[0]! : st.color) }
  const shape = multi ? { shape: { field: 'series', type: 'nominal' as const, title: null, scale: { domain, range: SHAPES }, sort: null, legend } } : {}
  const title = (custom: string | null, auto: string) => (show.axisTitles ? (custom ?? auto) : null)
  const clip = chart.axes.x.min !== null || chart.axes.x.max !== null || chart.axes.y.min !== null || chart.axes.y.max !== null
  // Punten worden niet afgeknipt maar weggelaten buiten een zelf gekozen bereik: een punt precies op de
  // asrand (x = 0 bij een minimum van 0) blijft zo heel in plaats van half afgesneden.
  const bounds = (field: string, a: AxisSettings) => [a.min !== null ? `datum.${field} >= ${a.min}` : '', a.max !== null ? `datum.${field} <= ${a.max}` : ''].filter(Boolean)
  const keepIn = (useX: boolean) => {
    const tests = [...(useX ? bounds('x', chart.axes.x) : []), ...bounds('y', chart.axes.y)]
    return tests.length ? { transform: [{ filter: tests.join(' && ') }] } : {}
  }
  const base = {
    $schema: 'https://vega.github.io/schema/vega-lite/v6.json',
    width: st.width,
    height: st.height,
    ...(chart.title ? { title: { text: chart.title } } : {}),
    config: {
      font: st.font,
      view: { stroke: null },
      title: { fontSize: st.titleSize, fontWeight: 600, anchor: 'start' as const, font: st.font },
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

  if (chart.type === 'pie') return pieSpec(ds, chart, base, st, opts)
  if (chart.type === 'violin' || chart.type === 'beeswarm') return distributionSpec(ds, chart, base, st, opts, title, multi)
  if (chart.type === 'photo') {
    if (!chart.photo) return { ...base, ...EMPTY } as TopLevelSpec
    const p = photoSpec(chart.photo, base.width, st.fontSize, opts.locale)
    return { ...base, ...p, config: { ...base.config, ...p.config }, layer: [...p.layer, ...annotationLayers(chart.annotations ?? [], st, true, true)] } as TopLevelSpec
  }
  if (chart.type === 'map') {
    const m = mapSpec(ds, chart.x, chart.y, { label: (r) => refLabel(ds, r, show.units), width: base.width, height: base.height, point: st.point, fontSize: st.fontSize, dataLabels: show.dataLabels, locale: opts.locale })
    return { ...base, ...(m ?? EMPTY) } as TopLevelSpec
  }
  if ((SPECIAL_TYPES as string[]).includes(chart.type)) {
    const sp = specialSpec(chart.type as SpecialType, {
      ds, x: chart.x, y: chart.y, label: (r) => refLabel(ds, r, show.units), title, xTitle: chart.xTitle, yTitle: chart.yTitle, palette: pal, color: chart.colors?.[chart.y[0] ?? ''] ?? (chart.palette && chart.palette !== 'okabe' ? pal[0]! : st.color),
      point: st.point, stroke: st.stroke, width: base.width, height: base.height, fontSize: st.fontSize, dataLabels: show.dataLabels, legend: show.legend,
      quantiles: opts.words.quantiles ?? (opts.locale === 'en' ? 'Theoretical quantiles (normal)' : 'Theoretische kwantielen (normaal)'),
    })
    return { ...base, ...(sp ?? EMPTY) } as TopLevelSpec
  }

  const xRef = resolveRef(ds, chart.x)
  // Een tekstkolom met kloktijden of datums wordt een echte tijdas (ADR 0017); trendlijnen en
  // aantekeningen werken alleen met getallen, gebruik daarvoor de verstreken tijd.
  const xCells = xRef && 'column' in xRef && ds.columns[xRef.column]?.kind === 'text' ? ds.rows.map((r) => cellText(r[xRef.column] ?? '')) : null
  const temporalX = chart.type !== 'bar' && !!xCells && isTimeColumn(xCells)
  const numericX = chart.type !== 'bar' && !temporalX
  const all = xRef ? points(ds, chart, xRef, numericX || temporalX, opts.locale, temporalX ? columnTimes(xCells!) : undefined) : []
  // Reeksen uit andere datasets: elk met een eigen x en y, de naam van de dataset ervoor.
  if (numericX)
    for (const e of extras) {
      const other = opts.datasets?.find((d) => d.id === e.datasetId)
      const ex = other && resolveRef(other, e.x)
      if (!other || !ex || !resolveRef(other, e.y)) continue
      const sub = { ...chart, y: [e.y], show: { ...chart.show, units: chart.show.units } }
      for (const p of points(other, sub, ex, true, opts.locale)) all.push({ ...p, series: `${other.name}: ${p.series}`, ds: other.id })
    }
  let data = all
  if (chart.axes.y.log) data = data.filter((p) => p.y > 0)
  if (numericX && chart.axes.x.log) data = data.filter((p) => (p.x as number) > 0)
  const timeAxis = temporalX ? { format: timeFormat(xCells!.flatMap((c) => parseDateTime(c) ?? [])), formatType: 'utc', labelAngle: 0 } : null
  const xEnc = temporalX
    ? { field: 'x', type: 'temporal' as const, title: title(chart.xTitle, refLabel(ds, chart.x, show.units)), scale: { type: 'utc' as const, nice: false }, axis: timeAxis }
    : numericX
    ? { field: 'x', type: 'quantitative' as const, title: title(chart.xTitle, refLabel(ds, chart.x, show.units)), scale: scale(chart.axes.x) }
    : { field: 'x', type: 'nominal' as const, title: title(chart.xTitle, refLabel(ds, chart.x, show.units)), sort: null, axis: { labelAngle: 0 } }
  const stacked = chart.type === 'bar' && !!chart.bar?.stacked && multi
  const horizontal = chart.type === 'bar' && !!chart.bar?.horizontal
  const yEnc = { field: 'y', type: 'quantitative' as const, title: title(chart.yTitle, leftMulti ? opts.words.value : refLabel(ds, chart.y[0] ?? null, show.units)), scale: scale(chart.axes.y), ...(stacked ? { stack: 'zero' as const } : {}) }
  const offset = multi && chart.type === 'bar' && !stacked ? { xOffset: { field: 'series', sort: null } } : {}
  const layer: object[] = []

  if (chart.type === 'bar') layer.push({ mark: { type: 'bar', clip }, encoding: { x: xEnc, y: yEnc, color, ...offset } })
  // Losse herhalingen als punten op de staven (niet bij gestapelde staven).
  if (chart.type === 'bar' && show.points && !stacked && xRef) {
    const reps = chart.y.flatMap((value) => {
      const ref = resolveRef(ds, value)
      if (!ref || !('group' in ref)) return []
      const series = refLabel(ds, value, show.units)
      return data.flatMap((p) => (p.series === series ? rowValues(ds, ds.rows[p.row]!, ref.group).map((y) => ({ x: p.x, y, series })) : []))
    })
    if (reps.length)
      layer.push({
        data: { values: chart.axes.y.log ? reps.filter((r) => r.y > 0) : reps },
        mark: { type: 'point', filled: true, size: Math.max(14, st.point / 2), fill: '#FFFFFF', stroke: '#111827', strokeWidth: 1, opacity: 1 },
        ...keepIn(false),
        encoding: { x: xEnc, y: { field: 'y', type: 'quantitative', scale: yEnc.scale }, ...offset },
      })
  }
  if (chart.type === 'line') {
    const dash = multi ? { strokeDash: { field: 'series', type: 'nominal', scale: { range: DASHES }, sort: null, legend } } : {}
    layer.push({ mark: { type: 'line', strokeWidth: st.stroke, clip }, encoding: { x: xEnc, y: yEnc, color, ...dash } })
  }
  if (chart.type === 'scatter' || chart.type === 'line') {
    layer.push({ mark: { type: 'point', filled: true, size: st.point, opacity: 1 }, ...keepIn(numericX), encoding: { x: xEnc, y: yEnc, color, ...shape } })
  }

  if (show.excluded && numericX && xRef) {
    let ex = excludedPoints(ds, chart, xRef)
    if (chart.axes.y.log) ex = ex.filter((p) => p.y > 0)
    if (chart.axes.x.log) ex = ex.filter((p) => p.x > 0)
    if (ex.length) {
      layer.push({
        data: { values: ex },
        mark: { type: 'point', filled: false, shape: 'circle', size: st.point, color: '#9CA3AF', strokeWidth: 1.2 },
        ...keepIn(true),
        encoding: { x: { field: 'x', type: 'quantitative' }, y: { field: 'y', type: 'quantitative' } },
      })
    }
  }

  if (show.errorBars && !stacked && data.some((p) => p.lo !== undefined)) {
    layer.push({
      mark: { type: 'errorbar', ticks: { size: Math.max(6, st.point / 8) }, color: '#374151', thickness: Math.max(1, st.stroke / 1.5), clip },
      encoding: { x: xEnc, y: { field: 'lo', type: 'quantitative', title: yEnc.title, scale: yEnc.scale }, y2: { field: 'hi' }, ...offset },
    })
  }

  if (show.errorBars && numericX && data.some((p) => p.xlo !== undefined)) {
    layer.push({
      mark: { type: 'errorbar', ticks: { size: Math.max(6, st.point / 8) }, color: '#374151', thickness: Math.max(1, st.stroke / 1.5), clip },
      encoding: { y: yEnc, x: { field: 'xlo', type: 'quantitative', title: xEnc.title, scale: (xEnc as { scale?: object }).scale }, x2: { field: 'xhi' } },
    })
  }

  if (show.dataLabels && !stacked) {
    layer.push({
      mark: { type: 'text', baseline: 'bottom', dy: chart.type === 'bar' ? -3 : -8, color: '#111827', clip },
      encoding: { x: xEnc, y: yEnc, text: { field: 'label' }, ...offset },
    })
  }

  // Sterretjes: elke staaf tegen de eerste. Welch zonder correctie, of Tukey over alle staven (ADR 0004 en 0012).
  const group = chart.y.length === 1 && chart.y[0]!.startsWith('g:') ? chart.y[0]!.slice(2) : null
  if (show.significance && chart.type === 'bar' && !stacked && group && data.length > 1) {
    const groups = data.map((p) => rowValues(ds, ds.rows[p.row]!, group))
    const hsd = chart.starsMethod === 'tukey' ? tukeyHsd(groups) : null
    // Letters na Tukey (v0.51.0): elke staaf een letter; dezelfde letter is geen significant verschil.
    const letters = chart.starsMethod === 'letters' ? tukeyLetters(groups) : null
    const marks = letters ? data.map((p, k) => ({ x: p.x, y: show.errorBars && p.hi !== undefined ? p.hi : p.y, stars: letters[k]! })) : data.slice(1).flatMap((p, k) => {
      const p0 = chart.starsMethod === 'tukey' ? hsd?.pairs.find((x) => x.i === 0 && x.j === k + 1)?.p : tTestIndependent(groups[k + 1]!, groups[0]!, true)?.p
      return p0 !== undefined ? [{ x: p.x, y: show.errorBars && p.hi !== undefined ? p.hi : p.y, stars: stars(p0) }] : []
    })
    layer.push({
      data: { values: marks },
      mark: { type: 'text', baseline: 'bottom', dy: -4, fontWeight: 600, color: '#111827', clip },
      encoding: { x: xEnc, y: { field: 'y', type: 'quantitative', scale: yEnc.scale }, text: { field: 'stars' } },
    })
  }

  if (show.trendline && numericX) {
    // `_k` zegt bij klikken welk onderdeel het is (zie pick.ts).
    const lines: { x: number; y: number; series: string; _k: 'trend' }[] = []
    const labels: string[] = []
    const bands: { x: number; lo: number; hi: number; series: string }[] = []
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
        for (const p of fit.points) if ((!logX || p.x > 0) && (!logY || p.y > 0)) lines.push({ ...p, series, _k: 'trend' })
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
          if (Number.isFinite(y) && (!logY || y > 0)) lines.push({ x, y, series, _k: 'trend' })
        }
      }
      if (show.band && !logX && !logY) {
        const [blo, bhi] = fit.range
        const at = Array.from({ length: 61 }, (_, i) => blo + ((bhi - blo) * i) / 60)
        for (const b of trendBand(fit, pts.map((p) => p.x as number), pts.map((p) => p.y), at) ?? []) bands.push({ ...b, series })
      }
      const formula = trendFormula(fit, true, { locale: opts.locale, exp: chart.expNotation })
      const text = [formula?.text, fit.r2 === null ? null : `R² = ${significant(fit.r2, 5, opts.locale)}`].filter((v): v is string => !!v)
      labels.push(...text.map((l) => (multi ? `${series}: ${l}` : l)))
    }
    if (bands.length)
      layer.unshift({
        data: { values: bands },
        mark: { type: 'area', opacity: 0.15, clip, ...(multi ? {} : { color: TREND }) },
        encoding: { x: { field: 'x', type: 'quantitative' }, y: { field: 'lo', type: 'quantitative' }, y2: { field: 'hi' }, ...(multi ? { color, detail: { field: 'series' } } : {}) },
      })
    if (lines.length) {
      layer.push({
        data: { values: lines },
        mark: { type: 'line', strokeDash: [6, 4], strokeWidth: st.stroke, clip, ...(multi ? {} : { color: TREND }) },
        encoding: { x: { field: 'x', type: 'quantitative' }, y: { field: 'y', type: 'quantitative' }, ...(multi ? { color, detail: { field: 'series' } } : {}) },
      })
      if (show.equation && labels.length) {
        layer.push({
          data: { values: [{ _k: 'eq' }] },
          mark: { type: 'text', align: 'left', baseline: 'top', x: 12, y: 8, lineHeight: st.fontSize + 4, color: '#111827' },
          encoding: { text: { value: labels } },
        })
      }
    }
  }

  if (numericX) layer.push(...annotationLayers(chart.annotations ?? [], st, clip))
  layer.unshift(...shadeLayers(chart, numericX, st))
  layer.push(...guideLayers(chart, numericX, st))

  if (horizontal) return { ...base, data: { values: data }, layer: layer.map(swapXY) } as TopLevelSpec

  // Tweede y-as rechts: eigen schaal, dezelfde kleuren en legenda.
  if (y2.length && xRef) {
    const right = points(ds, { ...chart, y: y2 }, xRef, numericX || temporalX, opts.locale, temporalX ? columnTimes(xCells!) : undefined).filter((p) => !(chart.axes.y.log && p.y <= 0))
    const yRight = { field: 'y', type: 'quantitative' as const, title: title(null, y2.length > 1 ? opts.words.value : refLabel(ds, y2[0]!, show.units)), axis: { orient: 'right' as const, grid: false } }
    const rightLayers: object[] = []
    if (chart.type === 'line') rightLayers.push({ mark: { type: 'line', strokeWidth: st.stroke, strokeDash: [6, 3] }, encoding: { x: xEnc, y: yRight, color } })
    rightLayers.push({ mark: { type: 'point', filled: false, size: st.point, opacity: 1, strokeWidth: 1.5 }, encoding: { x: xEnc, y: yRight, color, ...shape } })
    if (show.errorBars && right.some((p) => p.lo !== undefined))
      rightLayers.push({ mark: { type: 'errorbar', ticks: { size: Math.max(6, st.point / 8) }, color: '#374151', thickness: Math.max(1, st.stroke / 1.5) }, encoding: { x: xEnc, y: { field: 'lo', type: 'quantitative', title: yRight.title, axis: yRight.axis }, y2: { field: 'hi' } } })
    return { ...base, layer: [{ data: { values: data }, layer }, { data: { values: right }, layer: rightLayers }], resolve: { scale: { y: 'independent' } } } as TopLevelSpec
  }

  // Ingezoomd stukje in de hoek (v0.48.0), alleen bij getallen op beide assen zonder log-schaal.
  if (chart.inset && numericX && (chart.type === 'scatter' || chart.type === 'line') && !chart.axes.x.log && !chart.axes.y.log)
    layer.push(...insetLayers(data.map((p) => ({ x: p.x as number, y: p.y, series: p.series })), chart.inset, color, st.point))
  const spec = { ...base, data: { values: data }, layer }
  const brk = chart.yBreak
  if (brk && brk[0] < brk[1] && (chart.type !== 'bar' || !stacked) && !chart.axes.y.log) {
    const ys = data.flatMap((p) => [p.y, p.lo ?? p.y, p.hi ?? p.y])
    const lo = chart.axes.y.min ?? Math.min(chart.type === 'bar' ? 0 : Infinity, ...ys)
    const hi = chart.axes.y.max ?? Math.max(...ys)
    if (ys.length && lo < brk[0] && hi > brk[1]) return breakAxis(spec, [lo, brk[0]], [brk[1], hi + (hi - brk[1]) * 0.05], st) as TopLevelSpec
  }
  return spec as TopLevelSpec
}

/** Gearceerde x-gebieden met een label bovenin (alleen bij een getallen-x-as). */
function shadeLayers(chart: Chart, numericX: boolean, st: ReturnType<typeof effectiveStyle>): object[] {
  const shades = (chart.shades ?? []).filter((s) => numericX && s.from < s.to && (!chart.axes.x.log || s.from > 0))
  if (!shades.length) return []
  return [
    { data: { values: shades }, mark: { type: 'rect', color: '#9CA3AF', opacity: 0.18, clip: true }, encoding: { x: { field: 'from', type: 'quantitative' }, x2: { field: 'to' } } },
    { data: { values: shades }, mark: { type: 'text', y: 2, baseline: 'top', color: '#374151', fontSize: st.fontSize - 1, clip: true }, encoding: { x: { field: 'mid', type: 'quantitative' }, text: { field: 'label' } }, transform: [{ calculate: '(datum.from + datum.to) / 2', as: 'mid' }] },
  ]
}

/** Hulplijnen bij een vaste x of y, gestreept, met het label aan het eind. */
function guideLayers(chart: Chart, numericX: boolean, st: ReturnType<typeof effectiveStyle>): object[] {
  const ok = (g: Guide) => (g.axis === 'y' ? !chart.axes.y.log || g.value > 0 : numericX && (!chart.axes.x.log || g.value > 0))
  const ys = (chart.guides ?? []).filter((g) => g.axis === 'y' && ok(g))
  const xs = (chart.guides ?? []).filter((g) => g.axis === 'x' && ok(g))
  const out: object[] = []
  const rule = { type: 'rule', color: '#6B7280', strokeDash: [4, 3], strokeWidth: 1, clip: true }
  if (ys.length)
    out.push(
      { data: { values: ys }, mark: rule, encoding: { y: { field: 'value', type: 'quantitative' } } },
      { data: { values: ys }, mark: { type: 'text', x: 'width', align: 'right', baseline: 'bottom', dy: -2, color: '#374151', fontSize: st.fontSize - 1 }, encoding: { y: { field: 'value', type: 'quantitative' }, text: { field: 'label' } } },
    )
  if (xs.length)
    out.push(
      { data: { values: xs }, mark: rule, encoding: { x: { field: 'value', type: 'quantitative' } } },
      { data: { values: xs }, mark: { type: 'text', y: 2, align: 'left', baseline: 'top', dx: 3, color: '#374151', fontSize: st.fontSize - 1 }, encoding: { x: { field: 'value', type: 'quantitative' }, text: { field: 'label' } } },
    )
  return out
}

/** Liggende staven: x en y (en alles wat erbij hoort) omwisselen. */
function swapXY(layer: object): object {
  const l = JSON.parse(JSON.stringify(layer)) as { mark: Record<string, unknown>; encoding?: Record<string, unknown> }
  if (l.encoding) {
    const e = l.encoding
    const out: Record<string, unknown> = {}
    const swap: Record<string, string> = { x: 'y', y: 'x', x2: 'y2', y2: 'x2', xOffset: 'yOffset', yOffset: 'xOffset' }
    for (const [k, v] of Object.entries(e)) out[swap[k] ?? k] = v
    l.encoding = out
  }
  if (l.mark.type === 'text') {
    const dy = (l.mark.dy as number | undefined) ?? 0
    delete l.mark.dy
    Object.assign(l.mark, { dx: -dy + 2, baseline: 'middle', align: 'left' })
  }
  return l
}

/**
 * Gebroken y-as: twee panelen onder elkaar met dezelfde x-as. Het bovenste toont [top], het onderste [bottom];
 * schuine streepjes markeren de breuk.
 */
function breakAxis(spec: { layer: object[]; width: number; height: number } & Record<string, unknown>, bottom: [number, number], top: [number, number], st: (typeof STYLES)[StyleName]) {
  const { layer, width, height, ...rest } = spec
  const panel = (domain: [number, number], isTop: boolean) =>
    layer.flatMap((l) => {
      const c = JSON.parse(JSON.stringify(l)) as { mark: Record<string, unknown>; encoding?: Record<string, Record<string, unknown> | undefined> }
      const e = c.encoding
      if (!e?.y) return isTop ? [] : [c] // vaste tekst (vergelijking) alleen onderaan
      c.mark.clip = true
      e.y = { ...e.y, scale: { ...((e.y.scale as object) ?? {}), domain, nice: false, zero: false } }
      if (isTop) {
        e.y.title = null
        if (e.x) e.x = { ...e.x, axis: null }
      }
      return [c]
    })
  const mark = (y: number) => ({ data: { values: [{}] }, mark: { type: 'text', text: '//', x: 0, y, align: 'center', baseline: 'middle', fontSize: st.fontSize + 2, color: '#374151' } })
  const hTop = Math.round(height * 0.35)
  return {
    ...rest,
    vconcat: [
      { width, height: hTop, layer: [...panel(top, true), mark(hTop)] },
      { width, height: height - hTop - 8, layer: [...panel(bottom, false), mark(0)] },
    ],
    spacing: 8,
    resolve: { scale: { x: 'shared', y: 'independent' } },
  }
}

type Base = Record<string, unknown> & { width: number; height: number }

/** Taartdiagram: de x-kolom geeft de stukken, de eerste y-reeks de grootte. Negatieve en lege waarden vallen weg. */
function pieSpec(ds: Dataset, chart: Chart, base: Base, st: (typeof STYLES)[StyleName], opts: BuildOptions): TopLevelSpec {
  const xRef = resolveRef(ds, chart.x)
  const yRef = resolveRef(ds, chart.y[0] ?? null)
  const rows: { label: string; value: number; i: number }[] = []
  if (xRef && 'column' in xRef && yRef)
    ds.rows.forEach((r, i) => {
      const label = cellText(r[xRef.column] ?? '').trim()
      const value = 'column' in yRef ? parseNumber(r[yRef.column] ?? '') : (rowStats(ds, yRef.group)[i]?.mean ?? null)
      if (label && value !== null && value > 0) rows.push({ label, value, i })
    })
  const total = rows.reduce((s, r) => s + r.value, 0)
  const data = rows.map((r) => ({ ...r, pct: `${significant((100 * r.value) / total, 3, opts.locale)}%` }))
  const size = Math.min(base.width, base.height)
  const outer = size / 2 - (chart.show.dataLabels ? st.fontSize * 2.2 : 4)
  const theta = { field: 'value', type: 'quantitative', stack: true }
  const color = { field: 'label', type: 'nominal', title: null, sort: null, scale: { range: PALETTES[chart.palette ?? 'okabe'] ?? PALETTES.okabe }, legend: chart.show.legend ? {} : null }
  return {
    ...base,
    width: size,
    height: size,
    data: { values: data },
    layer: [
      { mark: { type: 'arc', outerRadius: outer, stroke: '#FFFFFF', strokeWidth: 1 }, encoding: { theta, color, order: { field: 'i' } } },
      ...(chart.show.dataLabels ? [{ mark: { type: 'text', radius: outer + st.fontSize * 1.1, color: '#111827' }, encoding: { theta, order: { field: 'i' }, text: { field: 'pct' } } }] : []),
    ],
  } as unknown as TopLevelSpec
}

/** Vioolplot of beeswarm: elke reeks een categorie op de x-as, alle waarden (bij een groep alle herhalingen). */
function distributionSpec(ds: Dataset, chart: Chart, base: Base, st: (typeof STYLES)[StyleName], opts: BuildOptions, title: (custom: string | null, auto: string) => string | null, multi: boolean): TopLevelSpec {
  const names = chart.y.map((v) => refLabel(ds, v, chart.show.units))
  const sets = chart.y.map((v) => values(ds, v).filter((x) => !chart.axes.y.log || x > 0))
  const k = Math.max(1, names.length)
  // Categorieën op een getallenas 0, 1, 2 … met de namen als labels (de namen staan als JSON-tekst in de expressie).
  const xEnc = { field: 'x', type: 'quantitative', scale: { domain: [-0.5, k - 0.5], nice: false, zero: false }, axis: { values: names.map((_, i) => i), labelExpr: `${exprLiteral(names)}[datum.value]`, grid: false, labelAngle: 0, tickCount: k }, title: chart.show.axisTitles ? chart.xTitle : null }
  const yTitle = title(chart.yTitle, multi ? opts.words.value : (names[0] ?? ''))
  const yScale = scale(chart.axes.y)
  const layer: object[] = []
  if (chart.type === 'violin') {
    const shapes = violins(sets)
    const outline = shapes.flatMap((sh, i) => (sh ? sh.outline.map((o) => ({ series: names[i], v: o.v, lo: i - o.half, hi: i + o.half })) : []))
    const box = shapes.flatMap((sh, i) => (sh ? [{ x: i, q1: sh.q1, q3: sh.q3, median: sh.median }] : []))
    layer.push(
      { data: { values: outline }, mark: { type: 'area', orient: 'horizontal', color: st.color, opacity: 0.25, stroke: st.color, strokeWidth: Math.max(1, st.stroke / 1.5) }, encoding: { y: { field: 'v', type: 'quantitative', title: yTitle, scale: yScale }, x: { ...xEnc, field: 'lo' }, x2: { field: 'hi' }, detail: { field: 'series' } } },
      { data: { values: box }, mark: { type: 'rule', color: '#111827', strokeWidth: Math.max(3, st.stroke * 2.5) }, encoding: { x: xEnc, y: { field: 'q1', type: 'quantitative', scale: yScale, title: yTitle }, y2: { field: 'q3' } } },
      { data: { values: box }, mark: { type: 'point', filled: true, color: '#FFFFFF', stroke: '#111827', strokeWidth: 1, size: Math.max(20, st.point / 2), opacity: 1 }, encoding: { x: xEnc, y: { field: 'median', type: 'quantitative', scale: yScale } } },
    )
  } else {
    const all = sets.flat()
    const domain: [number, number] = [chart.axes.y.min ?? Math.min(...all), chart.axes.y.max ?? Math.max(...all)]
    const size = Math.sqrt(st.point) + 1
    const pts = sets.flatMap((v, i) => {
      const off = beeswarm(v, domain, base.height, base.width / k, size)
      return v.map((y, j) => ({ x: i + off[j]!, y, series: names[i] }))
    })
    const medians = sets.flatMap((v, i) => {
      const o = [...v].sort((a, b) => a - b)
      const h = o.length >> 1
      return o.length ? [{ x: i - 0.3, x2: i + 0.3, y: o.length % 2 ? o[h]! : (o[h - 1]! + o[h]!) / 2 }] : []
    })
    layer.push(
      { data: { values: pts }, mark: { type: 'point', filled: true, size: st.point, opacity: 0.9, color: st.color }, encoding: { x: xEnc, y: { field: 'y', type: 'quantitative', title: yTitle, scale: yScale } } },
      { data: { values: medians }, mark: { type: 'rule', color: '#111827', strokeWidth: Math.max(1.5, st.stroke) }, encoding: { x: { field: 'x', type: 'quantitative', scale: xEnc.scale }, x2: { field: 'x2' }, y: { field: 'y', type: 'quantitative', scale: yScale } } },
    )
  }
  return { ...base, layer } as unknown as TopLevelSpec
}

/** Tekst bij een punt, met een pijl van de tekst naar het punt (in pixels, zodat hij niet meeschaalt). */
function annotationLayers(notes: Annotation[], st: (typeof STYLES)[StyleName], clip: boolean, light = false): object[] {
  // Op een foto wit met een donkere rand: leesbaar op een lichte en een donkere ondergrond.
  const ink = light ? '#FFFFFF' : '#111827'
  return notes.flatMap((n) => {
    const datum = { x: n.x, y: n.y, text: n.text, _k: 'note', id: n.id }
    const enc = { x: { field: 'x', type: 'quantitative' }, y: { field: 'y', type: 'quantitative' } }
    const len = Math.hypot(n.dx, n.dy) || 1
    // De lijn begint net naast de tekst en eindigt net voor het punt.
    const start = Math.max(0, 1 - (st.fontSize * 0.9) / len)
    const end = Math.min(1, (st.point ** 0.5 * 0.6 + 2) / len)
    const angle = (Math.atan2(-n.dx, n.dy) * 180) / Math.PI
    const out: object[] = [
      {
        data: { values: [datum] },
        mark: { type: 'text', dx: n.dx, dy: n.dy, color: ink, fontWeight: 500, clip, ...(light ? { stroke: '#111827', strokeWidth: 0.35 } : {}) },
        encoding: { ...enc, text: { field: 'text' } },
      },
    ]
    if (n.arrow && len > 1) {
      out.push(
        {
          data: { values: [datum] },
          mark: { type: 'rule', color: ink, strokeWidth: 1.2, xOffset: n.dx * start, yOffset: n.dy * start, x2Offset: n.dx * end, y2Offset: n.dy * end, clip },
          encoding: { ...enc, x2: { field: 'x' }, y2: { field: 'y' } },
        },
        {
          data: { values: [datum] },
          mark: { type: 'point', shape: 'triangle-up', filled: true, color: ink, size: 40, angle, xOffset: n.dx * end, yOffset: n.dy * end, opacity: 1, clip },
          encoding: enc,
        },
      )
    }
    return out
  })
}

/** Neemt de opmaak van een andere grafiek over: stijl, vakjes, foutbalken, trendlijn, log-assen en taal. Niet de kolommen en teksten. */
export function copyStyle(target: Chart, source: Chart) {
  const s = normalizeChart(JSON.parse(JSON.stringify(source)) as Chart)
  target.style = s.style
  target.show = { ...s.show }
  target.errorBars = s.errorBars
  target.origin = s.origin
  target.trend = { ...s.trend, range: null }
  target.expNotation = s.expNotation
  target.starsMethod = s.starsMethod
  normalizeChart(target)
  target.axes.x.log = s.axes.x.log
  target.axes.y.log = s.axes.y.log
  target.bar = s.bar ? { ...s.bar } : undefined
  target.palette = s.palette
  target.font = s.font ?? null
  target.fontSize = s.fontSize ?? null
  target.journal = s.journal ?? null
  target.exportWidthCm = s.exportWidthCm ?? null
  target.lang = s.lang ?? null
  target.decimal = s.decimal ?? null
}
