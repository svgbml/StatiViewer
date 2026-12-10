import { type Dataset, cellText } from '../data/dataset'
import { describe, pairs, resolveRef, series } from '../stats/stats'
import { type Chart, type ChartType, NO_X, refLabel } from './builder'

/**
 * Grafiekadvies en toegankelijkheid (v0.50.0, ADR 0042): welke grafiek past bij de gegevens en waarom,
 * een voorgestelde alt-tekst, en de vergelijking met en zonder uitgesloten punten.
 * Alles komt terug als sleutels met waarden; de component zet ze in de taal van de grafiek.
 */

export interface Advice {
  type: ChartType
  /** Sleutel onder `advice.reasons`. */
  reason: string
  params?: Record<string, string | number>
}
export interface Verdict {
  /** Sleutel onder `advice.warnings`, of null als de huidige grafiek goed past. */
  warning: string | null
  params?: Record<string, string | number>
  better: Advice[]
}

const isText = (ds: Dataset, ref: string | null) => {
  const r = ref ? resolveRef(ds, ref) : null
  return !!r && 'column' in r && ds.columns[r.column]?.kind === 'text'
}
const values = (ds: Dataset, ref: string) => {
  const r = resolveRef(ds, ref)
  if (!r) return []
  if ('group' in r) return ds.rows.flatMap((row) => ds.columns.flatMap((c, j) => (c.group === r.group ? [row[j] ?? ''] : []))).map((c) => Number(cellText(c).replace(',', '.'))).filter(Number.isFinite)
  return series(ds, r).filter((v): v is number => v !== null)
}
/** Aantal herhalingen per categorie: bij een groep het aantal kolommen, anders 1. */
const replicates = (ds: Dataset, ref: string) => {
  const r = resolveRef(ds, ref)
  return r && 'group' in r ? ds.columns.filter((c) => c.group === r.group).length : 1
}

/** Wat past bij deze gegevens, met een reden. De volgorde is de voorkeur. */
export function chartAdvice(ds: Dataset, chart: Chart): Verdict {
  const y = chart.y[0] ?? null
  const textX = isText(ds, chart.x)
  const out: Advice[] = []
  const n = y ? values(ds, y).length : 0
  const reps = y ? replicates(ds, y) : 1
  const xr = resolveRef(ds, chart.x)
  const cats = textX && xr && 'column' in xr ? new Set(ds.rows.map((r) => cellText(r[xr.column] ?? '').trim()).filter(Boolean)).size : 0
  const timeX = chart.x ? /tijd|time|dag|day|uur|hour|min|jaar|year|datum|date|week/i.test(refLabel(ds, chart.x, false)) : false
  if (y && !textX && chart.x && !NO_X.includes(chart.type)) {
    if (timeX) out.push({ type: 'line', reason: 'time' })
    out.push({ type: 'scatter', reason: 'twoNumbers' })
  }
  if (y && textX) {
    if (reps > 1 && reps <= 10) out.push({ type: 'beeswarm', reason: 'fewReps', params: { n: reps } })
    if (reps > 10) out.push({ type: 'boxplot', reason: 'manyReps', params: { n: reps } })
    out.push({ type: 'bar', reason: 'categories' })
    if (cats >= 2 && cats <= 5 && values(ds, y).every((v) => v >= 0) && reps === 1) out.push({ type: 'pie', reason: 'parts', params: { k: cats } })
  }
  if (y && (NO_X.includes(chart.type) || !chart.x)) {
    if (n >= 20) out.push({ type: 'histogram', reason: 'distribution', params: { n } })
    if (n >= 8) out.push({ type: 'qq', reason: 'normality' })
    if (n < 20) out.push({ type: 'beeswarm', reason: 'fewPoints', params: { n } })
  }
  const better = out.filter((a, i) => a.type !== chart.type && out.findIndex((b) => b.type === a.type) === i)
  // Waarschuwingen bij de grafiek zoals hij nu is.
  let warning: string | null = null
  let params: Record<string, string | number> | undefined
  if (chart.type === 'pie' && cats > 5) [warning, params] = ['pieSlices', { k: cats }]
  else if (chart.type === 'pie' && reps > 1) warning = 'pieMeans'
  else if (chart.type === 'bar' && reps > 1 && reps <= 5 && !chart.show.points) [warning, params] = ['barFewReps', { n: reps }]
  else if (chart.type === 'line' && textX) warning = 'lineCategories'
  else if (chart.type === 'surface') warning = 'surface3d'
  else if (chart.type === 'histogram' && n > 0 && n < 15) [warning, params] = ['histFew', { n }]
  else if (chart.type === 'violin' && reps > 0 && n / Math.max(1, chart.y.length) < 15) warning = 'violinFew'
  return { warning, params, better: better.slice(0, 3) }
}

export interface AltFacts {
  /** Sleutel onder `alt.kinds`. */
  kind: string
  params: Record<string, string | number>
}

/** De feiten voor een alt-tekst: wat staat waar, hoeveel punten en wat er opvalt. */
export function altFacts(ds: Dataset, chart: Chart, fmt: (v: number) => string): AltFacts {
  const label = (r: string | null) => refLabel(ds, r, true)
  const y = chart.y[0] ?? null
  const ys = chart.y.map((r) => refLabel(ds, r, true)).join(', ')
  const xr = resolveRef(ds, chart.x)
  const yr = resolveRef(ds, y)
  if ((chart.type === 'scatter' || chart.type === 'line') && xr && yr && !isText(ds, chart.x)) {
    const { x, y: yv } = pairs(ds, xr, yr)
    if (x.length >= 2) {
      const n = x.length
      const mx = x.reduce((a, b) => a + b, 0) / n
      const my = yv.reduce((a, b) => a + b, 0) / n
      const sxy = x.reduce((a, v, i) => a + (v - mx) * (yv[i]! - my), 0)
      const sxx = x.reduce((a, v) => a + (v - mx) ** 2, 0)
      const syy = yv.reduce((a, v) => a + (v - my) ** 2, 0)
      const r = sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : 0
      const iMin = x.indexOf(Math.min(...x))
      const iMax = x.indexOf(Math.max(...x))
      const trend = Math.abs(r) < 0.3 ? 'flat' : r > 0 ? 'up' : 'down'
      return { kind: `xy_${trend}`, params: { type: chart.type, y: ys, x: label(chart.x), n, y0: fmt(yv[iMin]!), x0: fmt(x[iMin]!), y1: fmt(yv[iMax]!), x1: fmt(x[iMax]!), r: fmt(Number(r.toFixed(2))) } }
    }
  }
  if ((chart.type === 'bar' || chart.type === 'pie') && xr && 'column' in xr && yr) {
    const cats = ds.rows.map((row) => cellText(row[xr.column] ?? '').trim())
    const v = series(ds, yr)
    const items = cats.flatMap((c, i) => (c && v[i] !== null && v[i] !== undefined ? [{ c, v: v[i]! }] : []))
    if (items.length) {
      const hi = items.reduce((a, b) => (b.v > a.v ? b : a))
      const lo = items.reduce((a, b) => (b.v < a.v ? b : a))
      return { kind: chart.type === 'pie' ? 'pie' : 'bar', params: { y: ys, x: label(chart.x), k: items.length, hi: hi.c, hiV: fmt(hi.v), lo: lo.c, loV: fmt(lo.v) } }
    }
  }
  if (y && NO_X.includes(chart.type) && chart.type !== 'photo' && chart.type !== 'venn') {
    const parts = chart.y.map((r) => {
      const s = describe(values(ds, r))
      return s.n ? `${refLabel(ds, r, true)}: n = ${s.n}, ${fmt(Number(s.median!.toPrecision(3)))} (${fmt(s.min!)}–${fmt(s.max!)})` : ''
    })
    return { kind: 'distribution', params: { type: chart.type, list: parts.filter(Boolean).join('; ') } }
  }
  return { kind: 'generic', params: { type: chart.type, y: ys, x: label(chart.x) } }
}

/** Een eenvoudige gegevenstabel voor schermlezers (hoogstens `max` rijen). */
export function dataTable(ds: Dataset, chart: Chart, max = 50) {
  const refs = [...(chart.x && !NO_X.includes(chart.type) ? [chart.x] : []), ...chart.y]
  const cols = refs.map((r) => ({ head: refLabel(ds, r, true), ref: resolveRef(ds, r) }))
  const rows = ds.rows.slice(0, max).map((row, i) =>
    cols.map(({ ref }) => {
      if (!ref) return ''
      if ('column' in ref) return cellText(row[ref.column] ?? '')
      return series(ds, ref)[i]?.toString() ?? ''
    }),
  )
  return { head: cols.map((c) => c.head), rows, more: Math.max(0, ds.rows.length - max) }
}
