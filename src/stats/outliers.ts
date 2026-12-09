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
