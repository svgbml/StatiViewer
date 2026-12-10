import { jStat } from './dist'

/**
 * Kritieke waarden van Dixons Q-toets (r10, tweezijdig) voor n = 3 tot en met 10,
 * uit Rorabacher, Anal. Chem. 1991, 63, 139–146 (tabel 1).
 */
export const DIXON_Q: Record<90 | 95 | 99, number[]> = {
  90: [0.941, 0.765, 0.642, 0.56, 0.507, 0.468, 0.437, 0.412],
  95: [0.97, 0.829, 0.71, 0.625, 0.568, 0.526, 0.493, 0.466],
  99: [0.994, 0.926, 0.821, 0.74, 0.68, 0.634, 0.598, 0.568],
}

export interface OutlierResult {
  test: 'dixon' | 'grubbs'
  /** Index van de verdachte waarde in de invoer. */
  index: number
  value: number
  stat: number
  critical: number
  outlier: boolean
}

/** Dixons Q-toets: Q = gat / spreiding voor de laagste of hoogste waarde (n = 3 tot en met 10). */
export function dixon(values: number[], confidence: 90 | 95 | 99 = 95): OutlierResult | null {
  const n = values.length
  if (n < 3 || n > 10) return null
  const order = values.map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v)
  const range = order[n - 1]!.v - order[0]!.v
  if (range === 0) return null
  const qLow = (order[1]!.v - order[0]!.v) / range
  const qHigh = (order[n - 1]!.v - order[n - 2]!.v) / range
  const high = qHigh >= qLow
  const suspect = high ? order[n - 1]! : order[0]!
  const stat = high ? qHigh : qLow
  const critical = DIXON_Q[confidence][n - 3]!
  return { test: 'dixon', index: suspect.i, value: suspect.v, stat, critical, outlier: stat > critical }
}

/** Grubbs-toets (tweezijdig): G = max|x − x̄| / s, met de kritieke waarde uit de t-verdeling. */
export function grubbs(values: number[], alpha = 0.05): OutlierResult | null {
  const n = values.length
  if (n < 3) return null
  const mean = values.reduce((a, b) => a + b, 0) / n
  const s = Math.sqrt(values.reduce((a, v) => a + (v - mean) ** 2, 0) / (n - 1))
  if (s === 0) return null
  let index = 0
  values.forEach((v, i) => Math.abs(v - mean) > Math.abs(values[index]! - mean) && (index = i))
  const stat = Math.abs(values[index]! - mean) / s
  const t = jStat.studentt.inv(1 - alpha / (2 * n), n - 2)
  const critical = ((n - 1) / Math.sqrt(n)) * Math.sqrt((t * t) / (n - 2 + t * t))
  return { test: 'grubbs', index, value: values[index]!, stat, critical, outlier: stat > critical }
}

/** De toets die bij n past: Dixon tot en met 10 waarden, daarboven Grubbs. */
export function outlierTest(values: number[]) {
  return values.length <= 10 ? dixon(values) : grubbs(values)
}

// ---- Meer methoden (v0.29.0, ADR 0021) ----

export type OutlierMethod = 'auto' | 'iqr' | 'mad' | 'esd'
export const OUTLIER_METHODS: OutlierMethod[] = ['auto', 'iqr', 'mad', 'esd']

export interface Flag {
  index: number
  value: number
  stat: number
  critical: number
  /** Bij de boxplotregel: de grenzen. */
  lo?: number
  hi?: number
}

/** Kwartiel met lineaire interpolatie, zoals numpy.percentile (methode 'linear') en Excel KWARTIEL.INC. */
export function quantile(sorted: number[], q: number) {
  const pos = (sorted.length - 1) * q
  const lo = Math.floor(pos)
  const hi = Math.ceil(pos)
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (pos - lo)
}

/** Boxplotregel van Tukey: buiten Q1 − k·IQR of Q3 + k·IQR (k = 1,5). */
export function iqrOutliers(values: number[], k = 1.5): Flag[] {
  if (values.length < 4) return []
  const s = [...values].sort((a, b) => a - b)
  const q1 = quantile(s, 0.25)
  const q3 = quantile(s, 0.75)
  const lo = q1 - k * (q3 - q1)
  const hi = q3 + k * (q3 - q1)
  return values.flatMap((v, index) => (v < lo || v > hi ? [{ index, value: v, stat: v, critical: v < lo ? lo : hi, lo, hi }] : []))
}

/** Gemodificeerde z-score van Iglewicz en Hoaglin (1993): 0,6745·(x − mediaan)/MAD, uitschieter boven 3,5. */
export function madOutliers(values: number[], limit = 3.5): Flag[] {
  if (values.length < 3) return []
  const s = [...values].sort((a, b) => a - b)
  const med = quantile(s, 0.5)
  const dev = values.map((v) => Math.abs(v - med)).sort((a, b) => a - b)
  const mad = quantile(dev, 0.5)
  if (!(mad > 0)) return []
  return values.flatMap((v, index) => {
    const m = (0.6745 * (v - med)) / mad
    return Math.abs(m) > limit ? [{ index, value: v, stat: Math.abs(m), critical: limit }] : []
  })
}

/**
 * Generalized ESD van Rosner (1983) voor hoogstens `max` uitschieters: steeds de verste waarde weghalen,
 * R_i vergelijken met λ_i, en het aantal is de grootste i met R_i > λ_i.
 */
export function generalizedEsd(values: number[], max = Math.min(10, Math.floor((values.length - 1) / 2)), alpha = 0.05): Flag[] {
  const n = values.length
  if (n < 3 || max < 1) return []
  const left = values.map((v, i) => ({ v, i }))
  const steps: Flag[] = []
  let count = 0
  for (let i = 1; i <= max; i++) {
    const m = left.reduce((a, x) => a + x.v, 0) / left.length
    const s = Math.sqrt(left.reduce((a, x) => a + (x.v - m) ** 2, 0) / (left.length - 1))
    if (!(s > 0)) break
    let far = 0
    left.forEach((x, k) => Math.abs(x.v - m) > Math.abs(left[far]!.v - m) && (far = k))
    const R = Math.abs(left[far]!.v - m) / s
    const p = 1 - alpha / (2 * (n - i + 1))
    const t = jStat.studentt.inv(p, n - i - 1)
    const lambda = ((n - i) * t) / Math.sqrt((n - i - 1 + t * t) * (n - i + 1))
    steps.push({ index: left[far]!.i, value: left[far]!.v, stat: R, critical: lambda })
    if (R > lambda) count = i
    left.splice(far, 1)
  }
  return steps.slice(0, count)
}

/** Uitschieters met een gekozen methode; 'auto' is Dixon tot 10 waarden en daarboven Grubbs (v0.17.0). */
export function flagOutliers(values: number[], method: OutlierMethod): Flag[] {
  if (method === 'iqr') return iqrOutliers(values)
  if (method === 'mad') return madOutliers(values)
  if (method === 'esd') return generalizedEsd(values)
  const r = outlierTest(values)
  return r?.outlier ? [{ index: r.index, value: r.value, stat: r.stat, critical: r.critical }] : []
}

export interface PointDiagnostic {
  index: number
  /** Extern gestudentiseerd residu. */
  studentized: number
  /** p na Bonferroni-correctie voor het aantal punten (zoals statsmodels outlier_test). */
  pBonf: number
  cook: number
  leverage: number
}

/**
 * Residuen rond een rechte lijn: extern gestudentiseerde residuen met een Bonferroni-p, en Cook's distance.
 * Zoals statsmodels OLS(...).get_influence() en outlier_test(method='bonf').
 */
export function regressionDiagnostics(x: number[], y: number[]): PointDiagnostic[] | null {
  const n = x.length
  if (n < 4) return null
  const mx = x.reduce((a, v) => a + v, 0) / n
  const sxx = x.reduce((a, v) => a + (v - mx) ** 2, 0)
  if (!(sxx > 0)) return null
  const my = y.reduce((a, v) => a + v, 0) / n
  const b = x.reduce((a, v, i) => a + (v - mx) * (y[i]! - my), 0) / sxx
  const a0 = my - b * mx
  const e = y.map((v, i) => v - (a0 + b * x[i]!))
  const p = 2
  const sse = e.reduce((s, r) => s + r * r, 0)
  const mse = sse / (n - p)
  if (!(mse > 0)) return null
  return x.map((xi, i) => {
    const h = 1 / n + (xi - mx) ** 2 / sxx
    const r = e[i]! / Math.sqrt(mse * (1 - h))
    // Zonder punt i: s²(i) = (SSE − e²/(1 − h)) / (n − p − 1).
    const s2i = (sse - e[i]! ** 2 / (1 - h)) / (n - p - 1)
    const t = e[i]! / Math.sqrt(s2i * (1 - h))
    const pt = 2 * (1 - jStat.studentt.cdf(Math.abs(t), n - p - 1))
    return { index: i, studentized: t, pBonf: Math.min(1, pt * n), cook: ((r * r) / p) * (h / (1 - h)), leverage: h }
  })
}
