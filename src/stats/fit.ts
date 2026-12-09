import { levenbergMarquardt } from './nonlinear'
import { regression } from './stats'

export type TrendType = 'linear' | 'exponential' | 'expOffset' | 'logarithmic' | 'power' | 'polynomial' | 'movingAverage' | 'logistic4' | 'michaelisMenten'
export const TREND_TYPES: TrendType[] = ['linear', 'exponential', 'expOffset', 'logarithmic', 'power', 'polynomial', 'movingAverage', 'logistic4', 'michaelisMenten']

export interface TrendSettings {
  type: TrendType
  /** Graad van een polynoom, 2 tot 6. */
  degree: number
  /** Aantal punten van een voortschrijdend gemiddelde. */
  period: number
  /** Door de oorsprong (alleen lineair en polynoom). */
  origin: boolean
}

export const defaultTrend = (): TrendSettings => ({ type: 'linear', degree: 2, period: 2, origin: false })

export interface Fit {
  type: TrendType
  /** Coëfficiënten in de volgorde a, b, c, ... van de algemene formule. */
  coef: number[]
  r2: number | null
  n: number
  /** Punten die niet mee konden doen (bijvoorbeeld y ≤ 0 bij een exponentiële lijn). */
  skipped: number
  degree: number
  origin: boolean
  /** Alleen bij een voortschrijdend gemiddelde: de punten van de lijn. */
  points?: { x: number; y: number }[]
  range: [number, number]
}

/** Lost A·c = b op met Gauss-eliminatie en pivotering. */
export function solve(A: number[][], b: number[]) {
  const n = b.length
  const M = A.map((row, i) => [...row, b[i]!])
  for (let i = 0; i < n; i++) {
    let p = i
    for (let r = i + 1; r < n; r++) if (Math.abs(M[r]![i]!) > Math.abs(M[p]![i]!)) p = r
    if (Math.abs(M[p]![i]!) < 1e-300) return null
    ;[M[i], M[p]] = [M[p]!, M[i]!]
    for (let r = i + 1; r < n; r++) {
      const f = M[r]![i]! / M[i]![i]!
      for (let c = i; c <= n; c++) M[r]![c]! -= f * M[i]![c]!
    }
  }
  const x = Array<number>(n).fill(0)
  for (let i = n - 1; i >= 0; i--) {
    let s = M[i]![n]!
    for (let c = i + 1; c < n; c++) s -= M[i]![c]! * x[c]!
    x[i] = s / M[i]![i]!
  }
  return x
}

/** Kleinste kwadraten voor een polynoom; geeft coëfficiënten van de hoogste macht naar de laagste. */
function polyfit(x: number[], y: number[], degree: number, origin: boolean) {
  // Schalen houdt x⁶ bij grote x binnen bereik; daarna terugrekenen.
  const s = x.reduce((m, v) => Math.max(m, Math.abs(v)), 0) || 1
  const powers = Array.from({ length: degree + 1 }, (_, k) => degree - k).filter((p) => !origin || p > 0)
  const rows = x.map((v) => powers.map((p) => (v / s) ** p))
  const A = powers.map((_, i) => powers.map((_, j) => rows.reduce((acc, r) => acc + r[i]! * r[j]!, 0)))
  const b = powers.map((_, i) => rows.reduce((acc, r, k) => acc + r[i]! * y[k]!, 0))
  const c = solve(A, b)
  if (!c) return null
  const coef = powers.map((p, i) => c[i]! / s ** p)
  return origin ? [...coef, 0] : coef
}

const polyValue = (coef: number[], x: number) => coef.reduce((acc, c) => acc * x + c, 0)

function r2Of(y: number[], yhat: number[], origin: boolean) {
  const my = y.reduce((a, b) => a + b, 0) / y.length
  const ssRes = y.reduce((a, v, i) => a + (v - yhat[i]!) ** 2, 0)
  const ssTot = y.reduce((a, v) => a + (origin ? v * v : (v - my) ** 2), 0)
  return ssTot === 0 ? 1 : 1 - ssRes / ssTot
}

/** y = a·e^(bx) + c: bij een vaste b is het lineair in a en c, dus zoeken we alleen b. */
function fitExpOffset(x: number[], y: number[]) {
  const linear = (b: number) => {
    const e = x.map((v) => Math.exp(b * v))
    if (e.some((v) => !Number.isFinite(v))) return null
    const n = x.length
    const se = e.reduce((a, v) => a + v, 0)
    const see = e.reduce((a, v) => a + v * v, 0)
    const sy = y.reduce((a, v) => a + v, 0)
    const sey = e.reduce((a, v, i) => a + v * y[i]!, 0)
    const det = n * see - se * se
    if (Math.abs(det) < 1e-300) return null
    const a = (n * sey - se * sy) / det
    const c = (sy - a * se) / n
    const ss = y.reduce((acc, v, i) => acc + (v - a * e[i]! - c) ** 2, 0)
    return { a, b, c, ss }
  }
  const span = Math.max(...x) - Math.min(...x) || 1
  let best: ReturnType<typeof linear> = null
  // Grof zoeken over groei en verval, daarna verfijnen met de gulden snede.
  for (const sign of [1, -1])
    for (let k = -4; k <= 3; k += 0.05) {
      const r = linear((sign * 10 ** k) / span)
      if (r && (!best || r.ss < best.ss)) best = r
    }
  if (!best) return null
  let lo = best.b * 0.8
  let hi = best.b * 1.25
  if (lo > hi) [lo, hi] = [hi, lo]
  const g = (Math.sqrt(5) - 1) / 2
  for (let i = 0; i < 200 && hi - lo > 1e-14 * Math.max(1, Math.abs(hi)); i++) {
    const m1 = hi - g * (hi - lo)
    const m2 = lo + g * (hi - lo)
    const f1 = linear(m1)?.ss ?? Infinity
    const f2 = linear(m2)?.ss ?? Infinity
    if (f1 < f2) hi = m2
    else lo = m1
  }
  const r = linear((lo + hi) / 2)
  return r && r.ss <= best.ss ? r : best
}

/** 4PL: y = d + (a − d) / (1 + (x/c)^b). a bij x = 0, d bij grote x, c het midden (EC50), b de helling (Hill). */
export const logistic4 = (a: number, b: number, c: number, d: number, x: number) => d + (a - d) / (1 + (x / c) ** b)

function fitLogistic4(x: number[], y: number[]) {
  if (x.some((v) => v < 0)) return null
  const order = x.map((v, i) => i).sort((i, j) => x[i]! - x[j]!)
  const a0 = y[order[0]!]!
  const d0 = y[order[order.length - 1]!]!
  const mid = (a0 + d0) / 2
  const pos = order.filter((i) => x[i]! > 0)
  if (pos.length < 2) return null
  const c0 = x[pos.reduce((best, i) => (Math.abs(y[i]! - mid) < Math.abs(y[best]! - mid) ? i : best), pos[0]!)]!
  // Intern ln c, zodat c positief blijft.
  const f = (p: number[], v: number) => logistic4(p[0]!, p[1]!, Math.exp(p[2]!), p[3]!, v)
  let best: { p: number[]; ss: number } | null = null
  for (const b0 of [1, 0.5, 2, 4])
    for (const cf of [1, 0.3, 3]) {
      const r = levenbergMarquardt(f, x, y, [a0, b0, Math.log(c0 * cf), d0])
      if (r && Number.isFinite(r.ss) && (!best || r.ss < best.ss - 1e-12 * best.ss)) best = r
    }
  if (!best) return null
  let [a, b, lc, d] = best.p as [number, number, number, number]
  // Een negatieve helling is dezelfde kromme met a en d omgewisseld.
  if (b < 0) [a, d, b] = [d, a, -b]
  return [a, b, Math.exp(lc), d]
}

/** Michaelis-Menten: y = a·x / (b + x), met a = Vmax en b = Km. */
function fitMichaelis(x: number[], y: number[]) {
  const f = (p: number[], v: number) => (p[0]! * v) / (p[1]! + v)
  const ymax = Math.max(...y)
  const half = x.filter((v, i) => y[i]! >= ymax / 2)
  const km0 = half.length ? Math.min(...half) : x.reduce((a, v) => a + v, 0) / x.length
  let best: { p: number[]; ss: number } | null = null
  for (const s of [1, 0.5, 2])
    for (const k of [1, 0.3, 3]) {
      const r = levenbergMarquardt(f, x, y, [ymax * s, Math.max(km0 * k, 1e-12)])
      if (r && Number.isFinite(r.ss) && r.p[1]! > 0 && (!best || r.ss < best.ss - 1e-12 * best.ss)) best = r
    }
  return best ? best.p : null
}

/** Past een trendlijn op de punten, zoals Excel dat doet (ook R² zoals Excel). */
export function fitTrend(xs: number[], ys: number[], s: TrendSettings): Fit | null {
  const type = s.type
  const keep = xs.map((x, i) => {
    const y = ys[i]!
    if (type === 'exponential') return y > 0
    if (type === 'logarithmic') return x > 0
    if (type === 'power') return x > 0 && y > 0
    return true
  })
  const x = xs.filter((_, i) => keep[i])
  const y = ys.filter((_, i) => keep[i])
  const skipped = xs.length - x.length
  const n = x.length
  if (n < 2) return null
  const range: [number, number] = [Math.min(...x), Math.max(...x)]
  const base = { type, n, skipped, degree: s.degree, origin: false, range }

  switch (type) {
    case 'linear': {
      const r = regression(x, y, s.origin)
      return r && { ...base, origin: s.origin, coef: [r.slope, r.intercept], r2: r.r2 }
    }
    case 'exponential': {
      // Excel: lineaire regressie van ln y op x; R² op die schaal.
      const r = regression(x, y.map(Math.log))
      return r && { ...base, coef: [Math.exp(r.intercept), r.slope], r2: r.r2 }
    }
    case 'logarithmic': {
      const r = regression(x.map(Math.log), y)
      return r && { ...base, coef: [r.slope, r.intercept], r2: r.r2 }
    }
    case 'power': {
      const r = regression(x.map(Math.log), y.map(Math.log))
      return r && { ...base, coef: [Math.exp(r.intercept), r.slope], r2: r.r2 }
    }
    case 'expOffset': {
      if (n < 4) return null
      const r = fitExpOffset(x, y)
      if (!r) return null
      return { ...base, coef: [r.a, r.b, r.c], r2: r2Of(y, x.map((v) => r.a * Math.exp(r.b * v) + r.c), false) }
    }
    case 'polynomial': {
      const degree = Math.min(6, Math.max(2, Math.round(s.degree)))
      if (n < degree + (s.origin ? 0 : 1)) return null
      const coef = polyfit(x, y, degree, s.origin)
      if (!coef) return null
      return { ...base, degree, origin: s.origin, coef, r2: r2Of(y, x.map((v) => polyValue(coef, v)), s.origin) }
    }
    case 'logistic4': {
      if (n < 5) return null
      const coef = fitLogistic4(x, y)
      if (!coef) return null
      const [a, b, c, d] = coef as [number, number, number, number]
      return { ...base, coef, r2: r2Of(y, x.map((v) => logistic4(a, b, c, d, v)), false) }
    }
    case 'michaelisMenten': {
      if (n < 3 || x.some((v) => v < 0)) return null
      const coef = fitMichaelis(x, y)
      if (!coef) return null
      return { ...base, coef, r2: r2Of(y, x.map((v) => (coef[0]! * v) / (coef[1]! + v)), false) }
    }
    case 'movingAverage': {
      const period = Math.max(2, Math.round(s.period))
      const pts = x.map((v, i) => ({ x: v, y: y[i]! })).sort((a, b) => a.x - b.x)
      if (pts.length < period) return null
      const points = pts.slice(period - 1).map((p, i) => ({ x: p.x, y: pts.slice(i, i + period).reduce((a, q) => a + q.y, 0) / period }))
      return { ...base, coef: [], r2: null, points }
    }
  }
}

export function predict(f: Fit, x: number): number {
  const [a = 0, b = 0, c = 0] = f.coef
  switch (f.type) {
    case 'linear':
      return a * x + b
    case 'exponential':
      return a * Math.exp(b * x)
    case 'expOffset':
      return a * Math.exp(b * x) + c
    case 'logarithmic':
      return a * Math.log(x) + b
    case 'power':
      return a * x ** b
    case 'polynomial':
      return polyValue(f.coef, x)
    case 'logistic4':
      return logistic4(a, b, c, f.coef[3] ?? 0, x)
    case 'michaelisMenten':
      return (a * x) / (b + x)
    case 'movingAverage': {
      const p = f.points ?? []
      const i = p.findIndex((q) => q.x >= x)
      if (i <= 0) return p[0]?.y ?? NaN
      const l = p[i - 1]!
      const r = p[i]!
      return l.y + ((r.y - l.y) * (x - l.x)) / (r.x - l.x)
    }
  }
}

/** De oplossingen van p·x² + q·x + r = 0 (de abc-formule). */
export function abc(p: number, q: number, r: number): number[] {
  if (p === 0) return q === 0 ? [] : [-r / q]
  const d = q * q - 4 * p * r
  if (d < 0) return []
  if (d === 0) return [-q / (2 * p)]
  const s = Math.sqrt(d)
  return [(-q - s) / (2 * p), (-q + s) / (2 * p)].sort((u, v) => u - v)
}

/**
 * Rekent x terug bij een gemeten y. Bij meer oplossingen kiest de site die binnen het meetbereik
 * (of het dichtst erbij); `roots` geeft ze allemaal, bijvoorbeeld voor de abc-formule.
 */
export function inverseTrend(f: Fit, y: number): { x: number | null; roots: number[] } {
  const [a = 0, b = 0, c = 0] = f.coef
  let roots: number[] = []
  switch (f.type) {
    case 'linear':
      roots = a === 0 ? [] : [(y - b) / a]
      break
    case 'exponential':
      roots = a !== 0 && b !== 0 && y / a > 0 ? [Math.log(y / a) / b] : []
      break
    case 'expOffset':
      roots = a !== 0 && b !== 0 && (y - c) / a > 0 ? [Math.log((y - c) / a) / b] : []
      break
    case 'logarithmic':
      roots = a === 0 ? [] : [Math.exp((y - b) / a)]
      break
    case 'power':
      roots = a !== 0 && b !== 0 && y / a > 0 ? [(y / a) ** (1 / b)] : []
      break
    case 'polynomial':
      if (f.degree === 2) roots = abc(a, b, c - y)
      else {
        // Hogere graad: tekenwisselingen zoeken in en rond het meetbereik, dan halveren.
        const [lo, hi] = f.range
        const w = hi - lo || 1
        const g = (x: number) => polyValue(f.coef, x) - y
        const steps = 2000
        for (let i = 0; i < steps; i++) {
          let l = lo - w / 2 + (2 * w * i) / steps
          let r = lo - w / 2 + (2 * w * (i + 1)) / steps
          if (g(l) === 0) roots.push(l)
          if (g(l) * g(r) >= 0) continue
          for (let k = 0; k < 100; k++) {
            const m = (l + r) / 2
            if (g(l) * g(m) <= 0) r = m
            else l = m
          }
          roots.push((l + r) / 2)
        }
      }
      break
    case 'logistic4': {
      const d = f.coef[3] ?? 0
      const q = (a - d) / (y - d) - 1
      roots = q > 0 && b !== 0 ? [c * q ** (1 / b)] : []
      break
    }
    case 'michaelisMenten':
      roots = y < a && a !== 0 ? [(b * y) / (a - y)] : []
      break
    case 'movingAverage':
      roots = []
  }
  roots = roots.filter(Number.isFinite)
  if (!roots.length) return { x: null, roots }
  const [lo, hi] = f.range
  const inside = roots.filter((r) => r >= lo - 1e-9 * Math.abs(lo || 1) && r <= hi + 1e-9 * Math.abs(hi || 1))
  const mid = (lo + hi) / 2
  const pick = (inside.length ? inside : roots).reduce((best, r) => (Math.abs(r - mid) < Math.abs(best - mid) ? r : best))
  return { x: pick, roots }
}
