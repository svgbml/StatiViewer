import { type Dataset, parseNumber } from '../data/dataset'
import { ExprError, parseModel } from '../data/expr'
import { fixed, significant } from '../format'
import type { BuiltTable } from '../tables/table'
import { type Coefficient, bootstrap, kaplanMeier, logRank, logisticRegression, multipleRegression, nonlinearFit } from './models'
import { resolveRef, series as seriesValues } from './stats'
import { refLabel } from '../charts/builder'

/** Modellen in het statistiekpaneel (v0.31.0, ADR 0023). De keuzes worden bij de dataset bewaard. */
export type ModelKind = 'multiple' | 'nonlinear' | 'logistic' | 'survival' | 'bootstrap'
export const MODEL_KINDS: ModelKind[] = ['multiple', 'nonlinear', 'logistic', 'survival', 'bootstrap']
export type BootStat = 'mean' | 'median' | 'sd' | 'meanDiff' | 'medianDiff'
export const BOOT_STATS: BootStat[] = ['mean', 'median', 'sd', 'meanDiff', 'medianDiff']

export interface ModelSettings {
  kind: ModelKind
  /** Afhankelijke reeks (meervoudig, logistisch) of y (niet-lineair). */
  y: string | null
  /** Onafhankelijke reeksen; bij niet-lineair alleen de eerste (x). */
  xs: string[]
  formula: string
  /** Startwaarden per parameter, als tekst zoals getypt. */
  start: Record<string, string>
  time: string | null
  event: string | null
  /** Kolom met de groep (overleving), of leeg. */
  group: string | null
  stat: BootStat
  /** Reeksen voor de bootstrap: één, of twee bij een verschil. */
  samples: string[]
}

export const defaultModel = (): ModelSettings => ({ kind: 'multiple', y: null, xs: [], formula: 'a*exp(-b*x)+c', start: {}, time: null, event: null, group: null, stat: 'mean', samples: [] })

/** Veelgebruikte formules, met startwaarden uit de gegevens. */
export const PRESETS: { key: string; formula: string; start: (x: number[], y: number[]) => Record<string, number> }[] = [
  { key: 'mm', formula: 'Vmax*x/(Km+x)', start: (x, y) => ({ Vmax: Math.max(...y), Km: median(x) }) },
  { key: 'hill', formula: 'Vmax*x^n/(K^n+x^n)', start: (x, y) => ({ Vmax: Math.max(...y), K: median(x), n: 1 }) },
  { key: 'decay', formula: 'a*exp(-k*x)+c', start: (x, y) => ({ a: y[0]! - y[y.length - 1]!, k: 1 / Math.max(median(x), 1e-9), c: y[y.length - 1]! }) },
  { key: 'growth', formula: 'K/(1+exp(-r*(x-x0)))', start: (x, y) => ({ K: Math.max(...y), r: 4 / Math.max(Math.max(...x) - Math.min(...x), 1e-9), x0: median(x) }) },
  { key: 'gauss', formula: 'A*exp(-(x-mu)^2/(2*s^2))', start: (x, y) => ({ A: Math.max(...y), mu: x[y.indexOf(Math.max(...y))]!, s: (Math.max(...x) - Math.min(...x)) / 4 || 1 }) },
]

function median(v: number[]) {
  const s = [...v].sort((a, b) => a - b)
  const h = s.length >> 1
  return s.length ? (s.length % 2 ? s[h]! : (s[h - 1]! + s[h]!) / 2) : NaN
}
const mean = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length
const sd = (v: number[]) => {
  const m = mean(v)
  return Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / (v.length - 1))
}

type T = (key: string, values?: Record<string, unknown>) => string

export interface ModelReport {
  table: BuiltTable
  sentence: string
  warning: string | null
  /** Vega-Lite-spec voor een grafiek bij het model. */
  plot: Record<string, unknown> | null
}

/** Naam van een reeks zonder eenheid. */
function nameOf(ds: Dataset, ref: string | null) {
  if (!ref) return ''
  const id = ref.slice(2)
  return ref.startsWith('g:') ? (ds.groups.find((g) => g.id === id)?.name ?? '') : (ds.columns.find((c) => c.id === id)?.name ?? '')
}
const valuesOf = (ds: Dataset, ref: string | null) => {
  const r = ref ? resolveRef(ds, ref) : null
  return r ? seriesValues(ds, r) : null
}
/** Rijen waar alle reeksen een getal hebben. */
function complete(ds: Dataset, refs: (string | null)[]) {
  const cols = refs.map((r) => valuesOf(ds, r))
  if (cols.some((c) => !c)) return null
  return ds.rows.map((_, i) => cols.map((c) => c![i])).filter((r): r is number[] => r.every((v) => v !== null && v !== undefined))
}
function columnCells(ds: Dataset, ref: string | null) {
  const i = ref?.startsWith('c:') ? ds.columns.findIndex((c) => c.id === ref.slice(2)) : -1
  return i < 0 ? null : ds.rows.map((r) => (r[i] ?? '').trim())
}

const table = (headers: string[], rows: string[][], firstLeft = true): BuiltTable => ({
  keys: headers.map((_, i) => `k${i}`),
  headers,
  rows,
  values: rows.map((r) => r.map(() => null)),
  align: headers.map((_, i) => (i === 0 && firstLeft ? 'left' : 'right')),
  decimals: headers.map(() => null),
})

const PLOT_CONFIG = { font: 'Arial, Helvetica, sans-serif', view: { stroke: null }, axis: { grid: false, domainColor: '#374151', tickColor: '#374151', labelColor: '#374151', titleColor: '#111827', titleFontWeight: 500, labelFontSize: 11, titleFontSize: 12 }, legend: { labelFontSize: 11, titleFontSize: 11 } }

export function runModel(ds: Dataset, m: ModelSettings, locale: string, t: T): ModelReport | null {
  const minus = (s: string) => s.replace(/^-/, '−')
  const num = (v: number) => (Number.isFinite(v) ? minus(significant(v, 4, locale)) : '–')
  const p = (v: number) => (v < 0.001 ? `< ${fixed(0.001, 3, locale)}` : fixed(v, 3, locale))
  const pText = (v: number) => (v < 0.001 ? `p ${p(v)}` : `p = ${p(v)}`)
  const ci = (c: [number, number]) => `${num(c[0])}; ${num(c[1])}`
  const coefRows = (cs: Coefficient[]) => cs.map((c) => [c.name, num(c.estimate), num(c.se), ci(c.ci), p(c.p)])

  if (m.kind === 'multiple') {
    const rows = complete(ds, [m.y, ...m.xs])
    if (!rows || !m.xs.length) return null
    const r = multipleRegression(rows.map((x) => x.slice(1)), rows.map((x) => x[0]!), m.xs.map((x) => nameOf(ds, x)), t('model.intercept'))
    if (!r) return null
    return {
      table: table([t('model.term'), t('model.estimate'), t('model.se'), t('model.ci'), 'p'], coefRows(r.coefficients)),
      sentence: t('model.multipleSentence', { y: nameOf(ds, m.y), n: r.n, r2: fixed(r.r2, 3, locale), adj: fixed(r.adjR2, 3, locale), df1: r.df1, df2: r.df2, F: fixed(r.F, 2, locale), p: pText(r.pF) }),
      warning: r.n < 5 * (m.xs.length + 1) ? t('model.fewRows', { n: r.n, k: m.xs.length + 1 }) : null,
      plot: null,
    }
  }

  if (m.kind === 'nonlinear') {
    const rows = complete(ds, [m.xs[0] ?? null, m.y])
    if (!rows || rows.length < 3) return null
    let model
    try {
      model = parseModel(m.formula)
    } catch (e) {
      const code = e instanceof ExprError ? e.code : 'syntax'
      return { table: table([], []), sentence: '', warning: t(`model.formulaErrors.${code}`, { detail: e instanceof ExprError ? e.detail : '' }), plot: null }
    }
    const xs = rows.map((r) => r[0]!)
    const ys = rows.map((r) => r[1]!)
    const start = model.params.map((name) => parseNumber(m.start[name] ?? '') ?? 1)
    const r = nonlinearFit(model.f, xs, ys, start, model.params)
    if (!r) return { table: table([], []), sentence: '', warning: t('model.noFit'), plot: null }
    const lo = Math.min(...xs)
    const hi = Math.max(...xs)
    const est = r.coefficients.map((c) => c.estimate)
    const curve = Array.from({ length: 121 }, (_, i) => lo + ((hi - lo) * i) / 120).map((x) => ({ x, y: model.f(x, est) })).filter((d) => Number.isFinite(d.y))
    return {
      table: table([t('model.parameter'), t('model.estimate'), t('model.se'), t('model.ci'), 'p'], coefRows(r.coefficients)),
      sentence: t('model.nonlinearSentence', { formula: m.formula, n: r.n, r2: fixed(r.r2, 4, locale), s: num(r.s), df: r.df }),
      warning: r.converged ? null : t('model.notConverged'),
      plot: {
        $schema: 'https://vega.github.io/schema/vega-lite/v6.json',
        width: 460,
        height: 280,
        background: '#FFFFFF',
        layer: [
          { data: { values: xs.map((x, i) => ({ x, y: ys[i] })) }, mark: { type: 'point', filled: true, size: 40, color: '#111827' }, encoding: { x: { field: 'x', type: 'quantitative', title: refLabel(ds, m.xs[0]!), scale: { zero: false } }, y: { field: 'y', type: 'quantitative', title: refLabel(ds, m.y) } } },
          { data: { values: curve }, mark: { type: 'line', color: '#111827', strokeWidth: 1.5 }, encoding: { x: { field: 'x', type: 'quantitative' }, y: { field: 'y', type: 'quantitative' } } },
        ],
        config: PLOT_CONFIG,
      },
    }
  }

  if (m.kind === 'logistic') {
    const cells = columnCells(ds, m.y)
    const xcols = m.xs.map((x) => valuesOf(ds, x))
    if (!cells || !m.xs.length || xcols.some((c) => !c)) return null
    const filled = [...new Set(cells.filter(Boolean))]
    const numeric = filled.every((v) => v === '0' || v === '1')
    if (filled.length !== 2 && !(numeric && filled.length <= 2)) return { table: table([], []), sentence: '', warning: t('model.twoValues'), plot: null }
    const one = numeric ? '1' : [...filled].sort((a, b) => a.localeCompare(b))[1]!
    const X: number[][] = []
    const y: number[] = []
    cells.forEach((c, i) => {
      const row = xcols.map((col) => col![i])
      if (!c || row.some((v) => v === null || v === undefined)) return
      X.push(row as number[])
      y.push(c === one ? 1 : 0)
    })
    const r = logisticRegression(X, y, m.xs.map((x) => nameOf(ds, x)), t('model.intercept'))
    if (!r) return null
    return {
      table: table([t('model.term'), 'B', t('model.se'), 'p', t('model.or'), t('model.orCi')], r.coefficients.map((c, i) => [c.name, num(c.estimate), num(c.se), p(c.p), i ? num(c.or) : '', i ? ci(c.orCi) : ''])),
      sentence: t('model.logisticSentence', { y: nameOf(ds, m.y), one, n: r.n, events: r.events, chi: fixed(r.lr, 2, locale), df: r.df, p: pText(r.pLr), r2: fixed(r.pseudoR2, 3, locale) }),
      warning: r.separation ? t('model.separation') : r.converged ? null : t('model.notConverged'),
      plot: null,
    }
  }

  if (m.kind === 'survival') {
    const times = valuesOf(ds, m.time)
    const events = valuesOf(ds, m.event)
    if (!times || !events) return null
    const groups = m.group ? columnCells(ds, m.group) : null
    const data = ds.rows.flatMap((_, i) => {
      const tm = times[i]
      const ev = events[i]
      if (tm === null || tm === undefined || (ev !== 0 && ev !== 1)) return []
      const g = groups ? groups[i]! : ''
      if (groups && !g) return []
      return [{ t: tm, e: ev, g }]
    })
    const levels = [...new Set(data.map((d) => d.g))]
    const fits = levels.map((g) => ({ g, km: kaplanMeier(data.filter((d) => d.g === g).map((d) => d.t), data.filter((d) => d.g === g).map((d) => d.e)) }))
    if (!fits.length || fits.some((f) => !f.km)) return null
    const label = (g: string) => g || t('model.all')
    const grouped = !!m.group
    const rows = fits.flatMap(({ g, km }) =>
      km!.steps.filter((s) => s.events > 0).map((s) => [...(grouped ? [label(g)] : []), num(s.time), String(s.atRisk), String(s.events), fixed(s.survival, 3, locale), s.survival > 0 ? `${fixed(s.ci[0], 3, locale)}; ${fixed(s.ci[1], 3, locale)}` : '–']),
    )
    const medians = fits.map(({ g, km }) => t('model.medianOf', { group: label(g), median: km!.median === null ? t('model.notReached') : num(km!.median) })).join('; ')
    let sentence = t('model.survivalSentence', { n: data.length, events: data.filter((d) => d.e === 1).length, medians })
    if (levels.length >= 2) {
      const lr = logRank(levels.map((g) => ({ time: data.filter((d) => d.g === g).map((d) => d.t), event: data.filter((d) => d.g === g).map((d) => d.e) })))
      if (lr) sentence += ` ${t('model.logRankSentence', { sig: t(lr.p < 0.05 ? 'model.sig' : 'model.ns'), df: lr.df, chi: fixed(lr.chi2, 2, locale), p: pText(lr.p) })}`
    }
    // Trapjes: begin op 1, een punt bij elke tijd; gecensureerde tijden krijgen een streepje.
    const line = fits.flatMap(({ g, km }) => [{ time: 0, s: 1, group: label(g) }, ...km!.steps.map((s) => ({ time: s.time, s: s.survival, group: label(g) }))])
    const censored = fits.flatMap(({ g, km }) => km!.steps.filter((s) => s.censored > 0).map((s) => ({ time: s.time, s: s.survival, group: label(g) })))
    const many = levels.length > 1
    const color = many ? { color: { field: 'group', type: 'nominal', title: nameOf(ds, m.group) } } : {}
    return {
      table: table([...(grouped ? [t('model.group')] : []), t('model.time'), t('model.atRisk'), t('model.events'), t('model.survival'), t('model.ci')], rows),
      sentence,
      warning: null,
      plot: {
        $schema: 'https://vega.github.io/schema/vega-lite/v6.json',
        width: 460,
        height: 280,
        background: '#FFFFFF',
        layer: [
          { data: { values: line }, mark: { type: 'line', interpolate: 'step-after', strokeWidth: 1.5, ...(many ? {} : { color: '#111827' }) }, encoding: { x: { field: 'time', type: 'quantitative', title: refLabel(ds, m.time) }, y: { field: 's', type: 'quantitative', title: t('model.survival'), scale: { domain: [0, 1] } }, ...color } },
          { data: { values: censored }, mark: { type: 'tick', thickness: 1.5, size: 10, orient: 'vertical', ...(many ? {} : { color: '#111827' }) }, encoding: { x: { field: 'time', type: 'quantitative' }, y: { field: 's', type: 'quantitative' }, ...color } },
        ],
        config: PLOT_CONFIG,
      },
    }
  }

  // Bootstrap
  const two = m.stat === 'meanDiff' || m.stat === 'medianDiff'
  const refs = m.samples.slice(0, two ? 2 : 1)
  if (refs.length !== (two ? 2 : 1)) return null
  const samples = refs.map((r) => (valuesOf(ds, r) ?? []).filter((v): v is number => v !== null))
  const f: Record<BootStat, (s: number[][]) => number> = {
    mean: (s) => mean(s[0]!),
    median: (s) => median(s[0]!),
    sd: (s) => sd(s[0]!),
    meanDiff: (s) => mean(s[0]!) - mean(s[1]!),
    medianDiff: (s) => median(s[0]!) - median(s[1]!),
  }
  const r = bootstrap(samples, f[m.stat], 2000, 1)
  if (!r) return null
  const what = t(`model.stats.${m.stat}`)
  const of = refs.map((x) => nameOf(ds, x)).join(' − ')
  return {
    table: table([t('model.statistic'), t('model.estimate'), t('model.bootSe'), t('model.percentile'), t('model.bca')], [[`${what} (${of})`, num(r.estimate), num(r.se), ci(r.percentile), ci(r.bca)]]),
    sentence: t('model.bootSentence', { what, of, est: num(r.estimate), lo: num(r.bca[0]), hi: num(r.bca[1]), B: r.B, n: samples.map((s) => s.length).join(` ${t('model.and')} `) }),
    warning: samples.some((s) => s.length < 10) ? t('model.bootFew') : null,
    plot: null,
  }
}
