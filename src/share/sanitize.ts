import { CHART_TYPES, FONTS, PALETTES, type Chart, type ChartType, newChart } from '../charts/builder'
import { type Figure, newFigure } from '../charts/figure'
import type { Dataset } from '../data/dataset'
import { QUANTITIES } from '../data/quantity'
import { CENSORED_MODES } from '../data/checks'
import { TREND_TYPES } from '../stats/fit'
import { BOOT_STATS, MODEL_KINDS, defaultModel } from '../stats/modelOut'
import { SERIES_KINDS } from '../stats/series'
import { WEIGHTINGS } from '../stats/methodcomp'
import { TEST_KINDS, type TestOut, newTest } from '../stats/testOut'
import { type TableOut, newTable } from '../tables/table'

/**
 * Controle per veld voor wat uit een projectbestand of deellink komt (ADR 0031). Een veld met het verkeerde
 * type (een getal waar een lijst hoort, een object waar tekst hoort) zou de site laten vastlopen, en omdat
 * het project bewaard wordt ook na herladen. Elk bekend veld wordt gecontroleerd; een fout veld krijgt de
 * standaardwaarde of vervalt, onbekende velden vervallen.
 */

type Check<T = unknown> = (v: unknown) => T | undefined
type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)

const ID = 300
const MAX_IDS = 2_000
const TEXT = 5_000
export const str =
  (max = TEXT): Check<string> =>
  (v) =>
    typeof v === 'string' ? v.slice(0, max) : undefined
export const num =
  (lo = -Number.MAX_VALUE, hi = Number.MAX_VALUE, int = false): Check<number> =>
  (v) =>
    typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi && (!int || Number.isInteger(v)) ? v : undefined
export const bool: Check<boolean> = (v) => (typeof v === 'boolean' ? v : undefined)
export const oneOf =
  <T>(list: readonly T[]): Check<T> =>
  (v) =>
    list.find((x) => x === v)
export const nullable =
  <T>(c: Check<T>): Check<T | null> =>
  (v) =>
    v === null ? null : c(v)
export const arr =
  <T>(c: Check<T>, max = 10_000): Check<T[]> =>
  (v) =>
    Array.isArray(v) ? v.slice(0, max).map(c).filter((x): x is T => x !== undefined) : undefined
export const pair: Check<[number, number]> = (v) => {
  if (!Array.isArray(v) || v.length !== 2) return undefined
  const a = num()(v[0])
  const b = num()(v[1])
  return a === undefined || b === undefined ? undefined : [a, b]
}
export const record =
  <T>(c: Check<T>, max = 2_000): Check<Record<string, T>> =>
  (v) => {
    if (!isObj(v)) return undefined
    const out: Record<string, T> = {}
    for (const [k, x] of Object.entries(v).slice(0, max)) {
      const y = c(x)
      if (y !== undefined) out[k.slice(0, ID)] = y
    }
    return out
  }
/** Een object met bekende velden. Fout of ontbrekend: de standaardwaarde, anders vervalt het veld. Ontbreekt een verplicht veld, dan vervalt het hele object. */
export function obj<T>(shape: Record<string, Check>, defaults: Obj = {}, required: string[] = []): Check<T> {
  return (v) => {
    if (!isObj(v)) return undefined
    const out: Obj = {}
    for (const [k, c] of Object.entries(shape)) {
      const y = c(v[k])
      if (y !== undefined) out[k] = y
      else if (k in defaults) out[k] = structuredClone(defaults[k])
    }
    return required.every((k) => k in out) ? (out as T) : undefined
  }
}
/** Neemt de gecontroleerde velden over op een nieuw gemaakt sjabloon (dat de standaardwaarden geeft). */
function onto<T extends object>(template: T, v: Obj, shape: Record<string, Check>): T {
  const out = template as Obj
  for (const [k, c] of Object.entries(shape)) {
    const y = c(v[k])
    if (y !== undefined) out[k] = y
  }
  return template
}

/** Alleen kleuren als #rgb, #rrggbb of #rrggbbaa: niets dat als CSS of url() gelezen kan worden. */
const color: Check<string> = (v) => (typeof v === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(v) ? v : undefined)
/** Een lettertype uit de lijst of een eenvoudige naam (letters, cijfers, spatie, komma, streepje). */
const font: Check<string> = (v) => (typeof v === 'string' && (FONTS.includes(v) || /^[\p{L}\p{N} ,-]{1,100}$/u.test(v)) ? v : undefined)
const out = { lang: nullable(oneOf(['nl', 'en'] as const)), decimal: nullable(oneOf([',', '.'] as const)) }
const ids = (max = 200) => arr(str(ID), max)

/** Een foto: alleen een data-URL van een gewone afbeelding (geen SVG, die scripts kan bevatten), hoogstens 12 MB. */
const photoSrc: Check<string> = (v) => (typeof v === 'string' && v.length <= 12_000_000 && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v) ? v : undefined)
const photo = obj(
  { src: photoSrc, width: num(1, 20_000), height: num(1, 20_000), realWidth: nullable(num(0)), unit: str(20), bar: nullable(num(0)), bands: arr(obj({ x: num(), y: num(), size: nullable(num(0)) }, { size: null }, ['x', 'y']), 500) },
  { realWidth: null, unit: 'µm', bar: null, bands: [] },
  ['src', 'width', 'height'],
)
const axis = obj({ min: nullable(num()), max: nullable(num()), log: bool }, { min: null, max: null, log: false })
const TOGGLES = ['grid', 'legend', 'axisTitles', 'units', 'errorBars', 'dataLabels', 'trendline', 'equation', 'significance', 'excluded', 'points', 'band']

export function checkChart(v: Obj, ds: Dataset): Chart {
  const type = oneOf<ChartType>(CHART_TYPES)(v.type) ?? 'scatter'
  const t = newChart(ds, type, str(200)(v.name) ?? 'Grafiek')
  t.id = v.id as string
  // Oudere bestanden (voor de vakjes in `show`): trendlijn, vergelijking en foutbalken stonden los.
  if (!isObj(v.show)) {
    if (typeof v.trendline === 'boolean') t.show.trendline = v.trendline
    if (typeof v.equation === 'boolean') t.show.equation = v.equation
    if (v.errorBars === 'none') t.show.errorBars = false
  }
  return onto(t, v, {
    ...out,
    x: nullable(str(ID)),
    y: ids(50),
    style: oneOf(['report', 'presentation', 'screen']),
    show: obj(Object.fromEntries(TOGGLES.map((k) => [k, bool])), t.show as unknown as Obj),
    errorBars: oneOf(['sd', 'sem', 'ci95']),
    origin: bool,
    trend: obj({ type: oneOf(TREND_TYPES), degree: num(1, 10, true), period: num(1, 10_000, true), range: nullable(pair) }, t.trend as unknown as Obj),
    expNotation: oneOf(['caret', 'exp']),
    starsMethod: oneOf(['welch', 'tukey', 'letters']),
    bins: nullable(num(1, 1_000, true)),
    axes: obj({ x: axis, y: axis }, t.axes as unknown as Obj),
    title: str(1_000),
    caption: str(),
    xTitle: nullable(str(1_000)),
    yTitle: nullable(str(1_000)),
    annotations: arr(obj({ id: str(ID), x: num(), y: num(), text: str(1_000), arrow: bool, dx: num(-10_000, 10_000), dy: num(-10_000, 10_000) }, { text: '', arrow: false, dx: 0, dy: 0 }, ['id', 'x', 'y']), 200),
    extra: arr(obj({ datasetId: str(ID), x: str(ID), y: str(ID) }, {}, ['datasetId', 'x', 'y']), 50),
    bar: obj({ stacked: bool, horizontal: bool }, { stacked: false, horizontal: false }),
    y2: ids(50),
    yBreak: nullable(pair),
    errorCols: obj({ x: nullable(str(ID)), y: nullable(str(ID)) }, { x: null, y: null }),
    shades: arr(obj({ id: str(ID), from: num(), to: num(), label: str(500) }, { label: '' }, ['id', 'from', 'to']), 100),
    guides: arr(obj({ id: str(ID), axis: oneOf(['x', 'y']), value: num(), label: str(500) }, { label: '' }, ['id', 'axis', 'value']), 100),
    colors: record(color, 200),
    palette: oneOf(Object.keys(PALETTES)),
    font: nullable(font),
    fontSize: nullable(num(4, 96)),
    journal: nullable(str(100)),
    exportWidthCm: nullable(num(1, 200)),
    inset: nullable(obj({ x: pair, y: nullable(pair) }, { y: null }, ['x'])),
    photo: nullable(photo),
    alt: str(5_000),
    compare: bool,
  })
}

export function checkTable(v: Obj, ds: Dataset): TableOut {
  const kind = oneOf(['data', 'means', 'summary', 'tests'] as const)(v.kind) ?? 'data'
  const t = newTable(ds, kind, str(200)(v.name) ?? 'Tabel')
  t.id = v.id as string
  return onto(t, v, {
    ...out,
    columns: nullable(ids(MAX_IDS)),
    decimals: record(num(0, 15, true), MAX_IDS),
    caption: str(),
    style: oneOf(['practicum', 'apa', 'plain']),
    total: bool,
    meanSd: bool,
    merge: bool,
    firstLine: bool,
    unitsInCells: bool,
    letters: bool,
    notes: str(5_000),
    heat: nullable(oneOf(['columns', 'table'] as const)),
    halves: bool,
    spans: nullable(arr(obj({ label: str(500), from: str(ID), to: str(ID) }, { label: '' }, ['from', 'to']), 100)),
    italic: nullable(ids(MAX_IDS)),
    joins: arr(obj({ a: str(ID), b: str(ID), sep: str(20) }, { sep: ' ' }, ['a', 'b']), 100),
    splits: arr(obj({ key: str(ID), sep: str(20) }, {}, ['key', 'sep']), 100),
    correction: oneOf(['holm', 'bonferroni']),
  })
}
export function checkTest(v: Obj, ds: Dataset): TestOut {
  const kind = oneOf(TEST_KINDS)(v.kind) ?? 'ttest'
  const t = newTest(ds, kind, str(200)(v.name) ?? 'Toets')
  t.id = v.id as string
  return onto(t, v, { ...out, series: ids(), welch: bool, posthoc: bool, factors: ids(10), expected: str(50), caption: str() })
}

export function checkFigure(v: Obj): Figure {
  const t = newFigure(str(200)(v.name) ?? 'Figuur')
  t.id = v.id as string
  return onto(t, v, { ...out, panels: ids(50), columns: num(1, 6, true), letters: bool, caption: str() })
}

const OPS = ['mean', 'sd', 'blank', 'log10', 'ln', 'times', 'divide', 'percent', 'convert', 'u', 'backCalc', 'elapsed', 'expr', 'cv', 'geomean', 'cumsum', 'diff', 'derivative', 'auc', 'interp'] as const
const formulaShape = obj<Obj>(
  { op: oneOf(OPS), of: str(ID), blank: str(ID), factor: num(), by: str(ID), from: str(50), to: str(50), molarMass: num(0), x: str(ID), y: str(ID), origin: bool, range: nullable(pair), expr: str(2_000), weight: oneOf(WEIGHTINGS) },
  {},
  ['op'],
)
/** Een berekende kolom: alleen als de velden die bij de bewerking horen er zijn. */
export const formula: Check = (v) => {
  const f = formulaShape(v)
  if (!f) return undefined
  const need = f.op === 'expr' ? ['expr'] : f.op === 'convert' ? ['of', 'from', 'to'] : f.op === 'backCalc' ? ['of', 'x', 'y'] : f.op === 'derivative' || f.op === 'auc' || f.op === 'interp' ? ['of', 'x'] : ['of']
  return need.every((k) => k in f) ? f : undefined
}
export const quantity = oneOf(QUANTITIES)

const model = obj(
  { kind: oneOf(MODEL_KINDS), y: nullable(str(ID)), xs: ids(50), formula: str(500), start: record(str(50), 50), time: nullable(str(ID)), event: nullable(str(ID)), group: nullable(str(ID)), stat: oneOf(BOOT_STATS), samples: ids(10), linkage: oneOf(['ward', 'average', 'complete'] as const), clusters: nullable(num(2, 50, true)) },
  defaultModel() as unknown as Obj,
)
const regression = obj(
  { x: nullable(str(ID)), y: nullable(str(ID)), origin: bool, type: oneOf(TREND_TYPES), degree: num(1, 10, true), period: num(1, 10_000, true), range: nullable(pair), series: nullable(oneOf([...SERIES_KINDS, 'none'] as const)), weight: nullable(oneOf(WEIGHTINGS)) },
  { x: null, y: null, origin: false },
)
/** De instellingen van een dataset naast kolommen en cellen. */
export const datasetSettings: Record<string, Check> = { showStats: bool, regression, outlierMethod: oneOf(['auto', 'iqr', 'mad', 'esd']), model, censored: oneOf(CENSORED_MODES), ignoredChecks: arr(str(ID), 2_000), qpcr: obj({ reference: arr(str(ID), 100), control: str(ID), efficiency: record(num(0, 200)) }, {}, ['reference', 'control']) }
/** Een bewaarde plaatindeling (v0.41.0). */
export const plateLayout = obj(
  {
    id: str(ID),
    name: str(200),
    rows: num(1, 16, true),
    cols: num(1, 24, true),
    layout: record(obj({ role: oneOf(['standard', 'blank', 'sample', 'empty']), conc: num(), name: str(200) }, {}, ['role']), 384),
  },
  {},
  ['id', 'name', 'rows', 'cols', 'layout'],
)
/** Grenzen en detectiegrenzen van een kolom (v0.40.0). */
export const columnLimits = obj({ min: nullable(num()), max: nullable(num()) }, {})
