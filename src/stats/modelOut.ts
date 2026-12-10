import { type Dataset, parseNumber } from '../data/dataset'
import { ExprError, parseModel } from '../data/expr'
import { fixed, significant } from '../format'
import type { BuiltTable } from '../tables/table'
import { type Coefficient, bootstrap, kaplanMeier, logRank, logisticRegression, multipleRegression, nonlinearFit } from './models'
import { resolveRef, series as seriesValues } from './stats'
import { refLabel } from '../charts/builder'
import { type Linkage, corrMatrix, cutTree, dendrogram, hclust, mixedModel, pca, suggestK } from './multivar'

/** Modellen in het statistiekpaneel (v0.31.0, ADR 0023). De keuzes worden bij de dataset bewaard. */
export type ModelKind = 'multiple' | 'nonlinear' | 'logistic' | 'survival' | 'bootstrap' | 'mixed' | 'pca' | 'cluster' | 'corrmatrix' | 'scattermatrix'
export const MODEL_KINDS: ModelKind[] = ['multiple', 'mixed', 'nonlinear', 'logistic', 'survival', 'bootstrap', 'pca', 'cluster', 'corrmatrix', 'scattermatrix']
/** Soorten voor veel variabelen (v0.47.0): ze nemen alleen een rij reeksen. */
export const MULTI_KINDS: ModelKind[] = ['pca', 'cluster', 'corrmatrix', 'scattermatrix']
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
  /** Clusteranalyse (v0.47.0): koppeling en aantal clusters (leeg = bij de grootste sprong). */
  linkage?: Linkage
  clusters?: number | null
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

  if (m.kind === 'mixed') return mixedReport(ds, m, locale, t, num, p, pText, ci)
  if (MULTI_KINDS.includes(m.kind)) return multiReport(ds, m, locale, t, num, p)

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

/** Een naam per rij: de eerste tekstcel, anders het rijnummer. */
function rowLabels(ds: Dataset) {
  const i = ds.columns.findIndex((c) => c.kind === 'text' && !c.group)
  return ds.rows.map((r, k) => (i >= 0 && (r[i] ?? '').trim() ? r[i]!.trim() : String(k + 1)))
}

function mixedReport(ds: Dataset, m: ModelSettings, locale: string, t: T, num: (v: number) => string, p: (v: number) => string, pText: (v: number) => string, ci: (c: [number, number]) => string): ModelReport | null {
  const groups = columnCells(ds, m.group)
  const ys = valuesOf(ds, m.y)
  const xcols = m.xs.map((x) => valuesOf(ds, x))
  if (!groups || !ys || xcols.some((c) => !c)) return null
  const y: number[] = []
  const X: number[][] = []
  const g: string[] = []
  ds.rows.forEach((_, i) => {
    const row = xcols.map((c) => c![i])
    if (ys[i] === null || ys[i] === undefined || !groups[i] || row.some((v) => v === null || v === undefined)) return
    y.push(ys[i]!)
    X.push(row as number[])
    g.push(groups[i]!)
  })
  const r = mixedModel(y, X, g, m.xs.map((x) => nameOf(ds, x)), t('model.intercept'))
  if (!r) return null
  const rows = r.coefficients.map((c) => [c.name, num(c.estimate), num(c.se), ci(c.ci), p(c.p)])
  rows.push([t('model.groupVar', { group: nameOf(ds, m.group) }), num(r.groupVar), '', '', ''], [t('model.residualVar'), num(r.residualVar), '', '', ''])
  return {
    table: table([t('model.term'), t('model.estimate'), t('model.se'), t('model.ci'), 'p'], rows),
    sentence: t('model.mixedSentence', { y: nameOf(ds, m.y), group: nameOf(ds, m.group), n: r.n, k: r.groups, sb: num(Math.sqrt(r.groupVar)), s: num(Math.sqrt(r.residualVar)), icc: fixed(100 * r.icc, 0, locale) }),
    warning: r.groups < 5 ? t('model.fewGroups', { k: r.groups }) : r.groupVar === 0 ? t('model.noGroupVar') : null,
    plot: null,
  }
}

function multiReport(ds: Dataset, m: ModelSettings, locale: string, t: T, num: (v: number) => string, p: (v: number) => string): ModelReport | null {
  const names = m.xs.map((x) => nameOf(ds, x))
  const labels = rowLabels(ds)
  const base = { $schema: 'https://vega.github.io/schema/vega-lite/v6.json', background: '#FFFFFF', config: PLOT_CONFIG }
  if (m.xs.length < 2) return null

  if (m.kind === 'corrmatrix') {
    const cols = m.xs.map((x) => valuesOf(ds, x))
    if (cols.some((c) => !c)) return null
    const r = corrMatrix(cols as (number | null)[][])
    const cell = (v: { r: number; p: number }) => (Number.isFinite(v.r) ? `${num(v.r)}${v.p < 0.05 ? '*' : ''}` : '–')
    const pairs = names.flatMap((a, i) => names.slice(i + 1).map((b, j) => ({ a, b, ...r[i]![i + 1 + j]! }))).filter((q) => Number.isFinite(q.r))
    const strongest = pairs.sort((x, y) => Math.abs(y.r) - Math.abs(x.r))[0]
    const fx = (v: number) => fixed(v, 2, locale).replace(/^-/, '−')
    return {
      table: table(['', ...names], names.map((a, i) => [a, ...names.map((_, j) => (j === i ? '1' : cell(r[i]![j]!)))])),
      sentence: strongest ? t('model.corrSentence', { k: names.length, a: strongest.a, b: strongest.b, r: fx(strongest.r), p: strongest.p < 0.001 ? `p ${p(strongest.p)}` : `p = ${p(strongest.p)}`, n: strongest.n }) : '',
      warning: null,
      plot: {
        ...base,
        width: Math.min(460, 70 * names.length),
        height: Math.min(460, 70 * names.length),
        data: { values: names.flatMap((a, i) => names.map((b, j) => ({ a, b, r: r[i]![j]!.r, label: Number.isFinite(r[i]![j]!.r) ? fx(r[i]![j]!.r) : '' }))) },
        encoding: { x: { field: 'a', type: 'nominal', sort: names, title: null, axis: { labelAngle: -40 } }, y: { field: 'b', type: 'nominal', sort: names, title: null } },
        layer: [
          { mark: 'rect', encoding: { color: { field: 'r', type: 'quantitative', title: 'r', scale: { domain: [-1, 1], scheme: 'redblue' } } } },
          { mark: { type: 'text', fontSize: 11 }, encoding: { text: { field: 'label' }, color: { condition: { test: 'abs(datum.r) > 0.6', value: '#FFFFFF' }, value: '#111827' } } },
        ],
      },
    }
  }

  const rows = complete(ds, m.xs)
  const idx = (() => {
    const cols = m.xs.map((x) => valuesOf(ds, x))
    return ds.rows.flatMap((_, i) => (cols.every((c) => c && c[i] !== null && c[i] !== undefined) ? [i] : []))
  })()
  if (!rows || rows.length < 3) return null
  const names2 = idx.map((i) => labels[i]!)

  if (m.kind === 'scattermatrix') {
    const k = Math.min(names.length, 6)
    const data = rows.map((r) => Object.fromEntries(r.slice(0, k).map((v, j) => [`v${j}`, v])))
    const size = Math.max(90, Math.floor(460 / k))
    const cellSpec = (i: number, j: number) =>
      i === j
        ? { width: size, height: size, mark: { type: 'text', fontSize: 12, fontWeight: 600 }, data: { values: [{ t: names[i] }] }, encoding: { text: { field: 't' } } }
        : { width: size, height: size, data: { values: data }, mark: { type: 'point', filled: true, size: 18, color: '#111827', opacity: 0.7 }, encoding: { x: { field: `v${j}`, type: 'quantitative', scale: { zero: false }, title: i === k - 1 ? names[j] : null }, y: { field: `v${i}`, type: 'quantitative', scale: { zero: false }, title: j === 0 ? names[i] : null } } }
    return {
      table: table([], []),
      sentence: t('model.scatterSentence', { k, n: rows.length }),
      warning: names.length > 6 ? t('model.scatterMax') : null,
      plot: { ...base, vconcat: Array.from({ length: k }, (_, i) => ({ hconcat: Array.from({ length: k }, (_, j) => cellSpec(i, j)) })), config: { ...PLOT_CONFIG, concat: { spacing: 6 } } },
    }
  }

  if (m.kind === 'pca') {
    const r = pca(rows)
    if (!r) return { table: table([], []), sentence: '', warning: t('model.noSpread'), plot: null }
    const k = r.eigenvalues.length
    const pcs = Array.from({ length: k }, (_, i) => `PC${i + 1}`)
    const pct = (v: number) => fixed(100 * v, 1, locale)
    const body = [
      [t('model.eigenvalue'), ...r.eigenvalues.map(num)],
      [t('model.explained'), ...r.explained.map(pct)],
      [t('model.cumulative'), ...r.cumulative.map(pct)],
      ...names.map((n, j) => [n, ...r.loadings.map((vec) => num(vec[j]!))]),
    ]
    const keep = r.eigenvalues.filter((v) => v >= 1).length
    const maxScore = Math.max(...r.scores.flatMap((s) => [Math.abs(s[0]!), Math.abs(s[1] ?? 0)]), 1e-9)
    const scale = (0.9 * maxScore) / Math.max(...r.loadings[0]!.map((v, j) => Math.hypot(v, r.loadings[1]?.[j] ?? 0)), 1e-9)
    const arrows = names.map((n, j) => ({ name: n, x0: 0, y0: 0, x: r.loadings[0]![j]! * scale, y: (r.loadings[1]?.[j] ?? 0) * scale }))
    const title = (i: number) => `PC${i + 1} (${pct(r.explained[i]!)} %)`
    return {
      table: table(['', ...pcs], body),
      sentence: t('model.pcaSentence', { k: names.length, n: r.n, pc1: pct(r.explained[0]!), pc12: pct(r.cumulative[Math.min(1, k - 1)]!), keep }),
      warning: rows.length < 3 * names.length ? t('model.pcaFew', { n: rows.length, k: names.length }) : null,
      plot: {
        ...base,
        width: 420,
        height: 340,
        layer: [
          { data: { values: [{ z: 0 }] }, mark: { type: 'rule', color: '#D1D5DB' }, encoding: { x: { datum: 0, type: 'quantitative' } } },
          { data: { values: [{ z: 0 }] }, mark: { type: 'rule', color: '#D1D5DB' }, encoding: { y: { datum: 0, type: 'quantitative' } } },
          { data: { values: r.scores.map((s, i) => ({ x: s[0], y: s[1] ?? 0, label: names2[i] })) }, mark: { type: 'point', filled: true, size: 40, color: '#111827' }, encoding: { x: { field: 'x', type: 'quantitative', title: title(0) }, y: { field: 'y', type: 'quantitative', title: k > 1 ? title(1) : 'PC2' }, tooltip: { field: 'label' } } },
          { data: { values: r.scores.map((s, i) => ({ x: s[0], y: s[1] ?? 0, label: names2[i] })) }, mark: { type: 'text', dx: 6, align: 'left', fontSize: 9, color: '#6B7280' }, encoding: { x: { field: 'x', type: 'quantitative' }, y: { field: 'y', type: 'quantitative' }, text: { field: 'label' } } },
          { data: { values: arrows }, mark: { type: 'rule', color: '#B91C1C', strokeWidth: 1.5 }, encoding: { x: { field: 'x0', type: 'quantitative' }, y: { field: 'y0', type: 'quantitative' }, x2: { field: 'x' }, y2: { field: 'y' } } },
          { data: { values: arrows }, mark: { type: 'text', color: '#B91C1C', fontSize: 11, fontWeight: 600, dy: -6 }, encoding: { x: { field: 'x', type: 'quantitative' }, y: { field: 'y', type: 'quantitative' }, text: { field: 'name' } } },
        ],
      },
    }
  }

  // Clusteranalyse
  const tree = hclust(rows, m.linkage ?? 'ward')
  if (!tree) return { table: table([], []), sentence: '', warning: t('model.noSpread'), plot: null }
  const k = m.clusters && m.clusters >= 2 && m.clusters < rows.length ? m.clusters : suggestK(tree)
  const labelsK = cutTree(tree, k)
  const dg = dendrogram(tree)
  const sizes = Array.from({ length: k }, (_, c) => labelsK.filter((l) => l === c + 1).length)
  const leaves = dg.order.map((leaf, i) => ({ y: i, label: names2[leaf], cluster: String(labelsK[leaf]) }))
  return {
    table: table([t('model.sample'), t('model.cluster')], idx.map((_, i) => [names2[i]!, String(labelsK[i])])),
    sentence: t('model.clusterSentence', { n: rows.length, k, sizes: sizes.join(', '), vars: names.length, how: t(`model.linkages.${m.linkage ?? 'ward'}`), auto: m.clusters ? '' : t('model.clusterAuto') }),
    warning: null,
    plot: {
      ...base,
      width: 420,
      height: Math.max(160, 14 * rows.length),
      layer: [
        { data: { values: dg.segments.map((s) => ({ x: s.y, x2: s.y2, y: s.x, y2: s.x2 })) }, mark: { type: 'rule', color: '#111827' }, encoding: { x: { field: 'x', type: 'quantitative', title: t('model.height') }, x2: { field: 'x2' }, y: { field: 'y', type: 'quantitative', axis: null, scale: { domain: [-0.5, rows.length - 0.5] } }, y2: { field: 'y2' } } },
        { data: { values: leaves }, mark: { type: 'text', align: 'right', dx: -4, fontSize: 10 }, encoding: { x: { datum: 0, type: 'quantitative' }, y: { field: 'y', type: 'quantitative' }, text: { field: 'label' }, color: { field: 'cluster', type: 'nominal', title: t('model.cluster') } } },
      ],
    },
  }
}

/** Het clusternummer per rij (leeg als de rij niet meedoet), voor een nieuwe kolom. */
export function clusterColumn(ds: Dataset, m: ModelSettings): string[] | null {
  const cols = m.xs.map((x) => valuesOf(ds, x))
  if (m.xs.length < 2 || cols.some((c) => !c)) return null
  const idx = ds.rows.flatMap((_, i) => (cols.every((c) => c![i] !== null && c![i] !== undefined) ? [i] : []))
  const tree = hclust(idx.map((i) => cols.map((c) => c![i]!)), m.linkage ?? 'ward')
  if (!tree) return null
  const k = m.clusters && m.clusters >= 2 && m.clusters < idx.length ? m.clusters : suggestK(tree)
  const lab = cutTree(tree, k)
  const out = ds.rows.map(() => '')
  idx.forEach((i, j) => (out[i] = String(lab[j])))
  return out
}
