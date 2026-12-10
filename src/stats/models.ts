import { jStat } from './dist'

/**
 * Modellen (v0.31.0, ADR 0023): meervoudige lineaire regressie, niet-lineaire regressie met een eigen formule,
 * logistische regressie, overlevingscurve (Kaplan-Meier) met log-ranktoets en bootstrap-intervallen.
 */

const mean = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length
const Z975 = 1.959963984540054

/** Inverse van een symmetrische matrix via Gauss-Jordan met pivotering; null als hij (bijna) singulier is. */
export function invert(A: number[][]): number[][] | null {
  const n = A.length
  const M = A.map((r, i) => [...r, ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))])
  const scale = Math.max(...A.map((r) => Math.max(...r.map(Math.abs))), 1e-300)
  for (let c = 0; c < n; c++) {
    let best = c
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r]![c]!) > Math.abs(M[best]![c]!)) best = r
    if (Math.abs(M[best]![c]!) < 1e-12 * scale) return null
    ;[M[c], M[best]] = [M[best]!, M[c]!]
    const piv = M[c]![c]!
    for (let j = 0; j < 2 * n; j++) M[c]![j]! /= piv
    for (let r = 0; r < n; r++) {
      if (r === c) continue
      const f = M[r]![c]!
      if (f) for (let j = 0; j < 2 * n; j++) M[r]![j]! -= f * M[c]![j]!
    }
  }
  return M.map((r) => r.slice(n))
}

const xtx = (X: number[][], w?: number[]) => {
  const p = X[0]!.length
  return Array.from({ length: p }, (_, i) => Array.from({ length: p }, (_, j) => X.reduce((s, r, k) => s + (w ? w[k]! : 1) * r[i]! * r[j]!, 0)))
}
const mulVec = (A: number[][], v: number[]) => A.map((r) => r.reduce((s, a, j) => s + a * v[j]!, 0))

export interface Coefficient {
  name: string
  estimate: number
  se: number
  /** t bij lineaire en niet-lineaire regressie, z bij logistische regressie. */
  stat: number
  p: number
  ci: [number, number]
}

export interface MultipleRegression {
  coefficients: Coefficient[]
  n: number
  r2: number
  adjR2: number
  F: number
  df1: number
  df2: number
  pF: number
  /** Standaardfout van de residuen (s). */
  s: number
}

/** Meervoudige lineaire regressie y = b₀ + b₁x₁ + … met kleinste kwadraten, zoals statsmodels OLS. */
export function multipleRegression(xs: number[][], y: number[], names: string[], intercept = 'Constante'): MultipleRegression | null {
  const n = y.length
  const k = names.length
  if (!k || xs.length !== n) return null
  const X = xs.map((r) => [1, ...r])
  const p = k + 1
  const df2 = n - p
  if (df2 < 1) return null
  const inv = invert(xtx(X))
  if (!inv) return null
  const beta = mulVec(inv, Array.from({ length: p }, (_, i) => X.reduce((s, r, j) => s + r[i]! * y[j]!, 0)))
  const fitted = X.map((r) => r.reduce((s, v, i) => s + v * beta[i]!, 0))
  const sse = y.reduce((s, v, i) => s + (v - fitted[i]!) ** 2, 0)
  const my = mean(y)
  const sst = y.reduce((s, v) => s + (v - my) ** 2, 0)
  if (!(sst > 0)) return null
  const s2 = sse / df2
  const t = jStat.studentt.inv(0.975, df2)
  const coefficients = beta.map((b, i) => {
    const se = Math.sqrt(s2 * inv[i]![i]!)
    const stat = b / se
    return { name: i ? names[i - 1]! : intercept, estimate: b, se, stat, p: 2 * (1 - jStat.studentt.cdf(Math.abs(stat), df2)), ci: [b - t * se, b + t * se] as [number, number] }
  })
  const r2 = 1 - sse / sst
  const F = (sst - sse) / k / s2
  return { coefficients, n, r2, adjR2: 1 - ((1 - r2) * (n - 1)) / df2, F, df1: k, df2, pF: 1 - jStat.centralF.cdf(F, k, df2), s: Math.sqrt(s2) }
}

export interface NonlinearFit {
  coefficients: Coefficient[]
  n: number
  sse: number
  r2: number
  s: number
  df: number
  iterations: number
  converged: boolean
}

/**
 * Niet-lineaire kleinste kwadraten met Levenberg-Marquardt en een numerieke Jacobiaan; intervallen uit
 * s²(JᵀJ)⁻¹ met t(n − p), zoals scipy.optimize.curve_fit.
 */
export function nonlinearFit(f: (x: number, p: number[]) => number, xs: number[], ys: number[], start: number[], names: string[]): NonlinearFit | null {
  const n = xs.length
  const k = start.length
  if (n <= k || !k) return null
  const sseOf = (p: number[]) => {
    let s = 0
    for (let i = 0; i < n; i++) {
      const r = ys[i]! - f(xs[i]!, p)
      s += r * r
    }
    return s
  }
  const jac = (p: number[]) =>
    xs.map((x) => {
      const f0 = f(x, p)
      return p.map((v, j) => {
        const h = 1e-7 * Math.max(Math.abs(v), 1e-3)
        const q = [...p]
        q[j] = v + h
        return (f(x, q) - f0) / h
      })
    })
  let p = [...start]
  let sse = sseOf(p)
  if (!Number.isFinite(sse)) return null
  let lambda = 1e-3
  let iterations = 0
  let converged = false
  for (; iterations < 500; iterations++) {
    const J = jac(p)
    if (J.some((r) => r.some((v) => !Number.isFinite(v)))) return null
    const r = xs.map((x, i) => ys[i]! - f(x, p))
    const A = xtx(J)
    const g = p.map((_, j) => J.reduce((s, row, i) => s + row[j]! * r[i]!, 0))
    let improved = false
    for (let tries = 0; tries < 30; tries++) {
      const M = A.map((row, i) => row.map((v, j) => (i === j ? v * (1 + lambda) + 1e-15 : v)))
      const inv = invert(M)
      if (inv) {
        const step = mulVec(inv, g)
        const q = p.map((v, j) => v + step[j]!)
        const s2 = sseOf(q)
        if (Number.isFinite(s2) && s2 <= sse) {
          const rel = (sse - s2) / Math.max(sse, 1e-300)
          const small = step.every((d, j) => Math.abs(d) <= 1e-10 * (Math.abs(q[j]!) + 1e-10))
          p = q
          sse = s2
          lambda = Math.max(lambda / 10, 1e-12)
          improved = true
          if (rel < 1e-14 || small) converged = true
          break
        }
      }
      lambda *= 10
    }
    if (!improved) {
      converged = true
      break
    }
    if (converged) break
  }
  const df = n - k
  const J = jac(p)
  const inv = invert(xtx(J))
  if (!inv) return null
  const s2 = sse / df
  const t = jStat.studentt.inv(0.975, df)
  const my = mean(ys)
  const sst = ys.reduce((s, v) => s + (v - my) ** 2, 0)
  const coefficients = p.map((b, i) => {
    const se = Math.sqrt(s2 * inv[i]![i]!)
    const stat = b / se
    return { name: names[i]!, estimate: b, se, stat, p: 2 * (1 - jStat.studentt.cdf(Math.abs(stat), df)), ci: [b - t * se, b + t * se] as [number, number] }
  })
  return { coefficients, n, sse, r2: sst > 0 ? 1 - sse / sst : NaN, s: Math.sqrt(s2), df, iterations, converged }
}

export interface LogisticRegression {
  coefficients: (Coefficient & { or: number; orCi: [number, number] })[]
  n: number
  events: number
  /** Log-likelihood van het model en van het model met alleen de constante. */
  llf: number
  llnull: number
  /** McFadden: 1 − llf / llnull. */
  pseudoR2: number
  lr: number
  df: number
  pLr: number
  converged: boolean
  /** De uitkomst is (bijna) perfect te voorspellen; schattingen en intervallen kloppen dan niet. */
  separation: boolean
}

/** Logistische regressie met iteratief herwogen kleinste kwadraten (Newton-Raphson), zoals statsmodels Logit. */
export function logisticRegression(xs: number[][], y: number[], names: string[], intercept = 'Constante'): LogisticRegression | null {
  const n = y.length
  const k = names.length
  if (!k || xs.length !== n || y.some((v) => v !== 0 && v !== 1)) return null
  const events = y.reduce((s, v) => s + v, 0)
  if (events === 0 || events === n || n <= k + 1) return null
  const X = xs.map((r) => [1, ...r])
  const p = k + 1
  let beta = Array.from({ length: p }, (_, i) => (i === 0 ? Math.log(events / (n - events)) : 0))
  const sig = (z: number) => (z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z)))
  const ll = (b: number[]) =>
    X.reduce((s, r, i) => {
      const z = r.reduce((a, v, j) => a + v * b[j]!, 0)
      // log(1 + e^z) stabiel uitgerekend
      const soft = z > 0 ? z + Math.log1p(Math.exp(-z)) : Math.log1p(Math.exp(z))
      return s + y[i]! * z - soft
    }, 0)
  let llf = ll(beta)
  let converged = false
  let inv: number[][] | null = null
  for (let it = 0; it < 100; it++) {
    const mu = X.map((r) => sig(r.reduce((a, v, j) => a + v * beta[j]!, 0)))
    const w = mu.map((m) => m * (1 - m))
    inv = invert(xtx(X, w))
    if (!inv) break
    const g = beta.map((_, j) => X.reduce((s, r, i) => s + r[j]! * (y[i]! - mu[i]!), 0))
    const step = mulVec(inv, g)
    let t = 1
    let next = beta.map((b, j) => b + step[j]!)
    let llNext = ll(next)
    while (!(llNext >= llf - 1e-12) && t > 1e-6) {
      t /= 2
      next = beta.map((b, j) => b + t * step[j]!)
      llNext = ll(next)
    }
    const change = Math.abs(llNext - llf)
    beta = next
    llf = llNext
    if (change < 1e-10 && step.every((d) => Math.abs(d * t) < 1e-8 * (1 + Math.max(...beta.map(Math.abs))))) {
      converged = true
      break
    }
  }
  const mu = X.map((r) => sig(r.reduce((a, v, j) => a + v * beta[j]!, 0)))
  inv = invert(xtx(X, mu.map((m) => m * (1 - m))))
  if (!inv) return null
  const llnull = events * Math.log(events / n) + (n - events) * Math.log(1 - events / n)
  const separation = mu.every((m, i) => Math.abs(m - y[i]!) < 1e-6) || beta.some((b) => Math.abs(b) > 30)
  const coefficients = beta.map((b, i) => {
    const se = Math.sqrt(inv![i]![i]!)
    const stat = b / se
    const ci: [number, number] = [b - Z975 * se, b + Z975 * se]
    return { name: i ? names[i - 1]! : intercept, estimate: b, se, stat, p: 2 * (1 - jStat.normal.cdf(Math.abs(stat), 0, 1)), ci, or: Math.exp(b), orCi: [Math.exp(ci[0]), Math.exp(ci[1])] as [number, number] }
  })
  const lr = 2 * (llf - llnull)
  return { coefficients, n, events, llf, llnull, pseudoR2: 1 - llf / llnull, lr, df: k, pLr: 1 - jStat.chisquare.cdf(Math.max(lr, 0), k), converged, separation }
}

export interface SurvivalStep {
  time: number
  atRisk: number
  events: number
  censored: number
  survival: number
  se: number
  ci: [number, number]
}

export interface KaplanMeier {
  steps: SurvivalStep[]
  n: number
  events: number
  /** Kleinste tijd waarop de overleving 0,5 of lager is; null als die niet bereikt wordt. */
  median: number | null
}

/**
 * Kaplan-Meier met de standaardfout van Greenwood en een 95%-BI op de log-schaal (R survfit conf.type = "log",
 * statsmodels SurvfuncRight.conf_int(transform="log")). Event 1 = gebeurd, 0 = gecensureerd.
 */
export function kaplanMeier(time: number[], event: number[]): KaplanMeier | null {
  const n = time.length
  if (!n || event.length !== n || event.some((e) => e !== 0 && e !== 1) || time.some((t) => !(t >= 0))) return null
  const times = [...new Set(time)].sort((a, b) => a - b)
  let atRisk = n
  let S = 1
  let green = 0
  const steps: SurvivalStep[] = []
  for (const t of times) {
    const d = time.reduce((s, v, i) => s + (v === t && event[i] === 1 ? 1 : 0), 0)
    const c = time.reduce((s, v, i) => s + (v === t && event[i] === 0 ? 1 : 0), 0)
    if (d > 0) {
      S *= 1 - d / atRisk
      if (atRisk > d) green += d / (atRisk * (atRisk - d))
      else green = Infinity
    }
    const seLog = Math.sqrt(green)
    const ci: [number, number] = S > 0 && Number.isFinite(seLog) ? [S * Math.exp(-Z975 * seLog), Math.min(1, S * Math.exp(Z975 * seLog))] : [0, 0]
    steps.push({ time: t, atRisk, events: d, censored: c, survival: S, se: S * seLog || 0, ci })
    atRisk -= d + c
  }
  const med = steps.find((s) => s.events > 0 && s.survival <= 0.5)
  return { steps, n, events: event.reduce((s, e) => s + e, 0), median: med ? med.time : null }
}

/** Log-ranktoets op twee of meer groepen, zoals R survdiff en statsmodels survdiff. */
export function logRank(groups: { time: number[]; event: number[] }[]): { chi2: number; df: number; p: number; observed: number[]; expected: number[] } | null {
  const k = groups.length
  if (k < 2 || groups.some((g) => !g.time.length)) return null
  const all = groups.flatMap((g, gi) => g.time.map((t, i) => ({ t, e: g.event[i]!, g: gi })))
  const times = [...new Set(all.filter((x) => x.e === 1).map((x) => x.t))].sort((a, b) => a - b)
  const O = Array(k).fill(0) as number[]
  const E = Array(k).fill(0) as number[]
  const V = Array.from({ length: k }, () => Array(k).fill(0) as number[])
  for (const t of times) {
    const nj = groups.map((_, gi) => all.filter((x) => x.g === gi && x.t >= t).length)
    const dj = groups.map((_, gi) => all.filter((x) => x.g === gi && x.t === t && x.e === 1).length)
    const N = nj.reduce((s, v) => s + v, 0)
    const D = dj.reduce((s, v) => s + v, 0)
    for (let i = 0; i < k; i++) {
      O[i]! += dj[i]!
      E[i]! += (D * nj[i]!) / N
      if (N > 1)
        for (let j = 0; j < k; j++) V[i]![j]! += ((D * (N - D)) / (N * N * (N - 1))) * nj[i]! * ((i === j ? N : 0) - nj[j]!)
    }
  }
  // Toets met k − 1 groepen (de laatste is overbodig): (O − E)ᵀ V⁻¹ (O − E).
  const diff = O.slice(0, k - 1).map((o, i) => o - E[i]!)
  const inv = invert(V.slice(0, k - 1).map((r) => r.slice(0, k - 1)))
  if (!inv) return null
  const chi2 = diff.reduce((s, d, i) => s + d * inv[i]!.reduce((a, v, j) => a + v * diff[j]!, 0), 0)
  return { chi2, df: k - 1, p: 1 - jStat.chisquare.cdf(chi2, k - 1), observed: O, expected: E }
}

/** Kleine, voorspelbare toevalsgenerator (mulberry32): dezelfde seed geeft steeds dezelfde bootstrap. */
export function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export interface Bootstrap {
  estimate: number
  /** Percentielinterval. */
  percentile: [number, number]
  /** Bias-gecorrigeerd en versneld (BCa), zoals scipy.stats.bootstrap. */
  bca: [number, number]
  se: number
  B: number
}

function quantileSorted(s: number[], q: number) {
  const h = (s.length - 1) * q
  const lo = Math.floor(h)
  return s[lo]! + (h - lo) * ((s[Math.min(lo + 1, s.length - 1)] ?? s[lo]!) - s[lo]!)
}

/**
 * Bootstrap-interval voor een statistiek op een of meer onafhankelijke steekproeven (elk apart hertrokken).
 * Geeft ook de verdeling terug via `draws`, zodat de uitkomst te controleren is.
 */
export function bootstrap(samples: number[][], stat: (s: number[][]) => number, B = 2000, seed = 1, draws?: number[][][]): Bootstrap | null {
  if (!samples.length || samples.some((s) => s.length < 2)) return null
  const est = stat(samples)
  if (!Number.isFinite(est)) return null
  const rand = rng(seed)
  const theta: number[] = []
  for (let b = 0; b < B; b++) {
    const idx = samples.map((s) => s.map(() => Math.floor(rand() * s.length)))
    draws?.push(idx)
    const v = stat(samples.map((s, i) => idx[i]!.map((j) => s[j]!)))
    if (Number.isFinite(v)) theta.push(v)
  }
  if (theta.length < B / 2) return null
  const sorted = [...theta].sort((a, b) => a - b)
  const percentile: [number, number] = [quantileSorted(sorted, 0.025), quantileSorted(sorted, 0.975)]
  const m = mean(theta)
  const se = Math.sqrt(theta.reduce((s, v) => s + (v - m) ** 2, 0) / (theta.length - 1))
  // BCa zoals scipy.stats.bootstrap (Efron en Tibshirani, 1993, 14.3): z0 uit het aandeel onder de schatting
  // (gelijke waarden tellen half), a uit de jackknife per steekproef.
  const frac = (theta.filter((v) => v < est).length + theta.filter((v) => v <= est).length) / (2 * theta.length)
  const z0 = jStat.normal.inv(Math.min(Math.max(frac, 1e-10), 1 - 1e-10), 0, 1)
  let num = 0
  let den = 0
  samples.forEach((s, i) => {
    const jack = s.map((_, j) => stat(samples.map((t, k) => (k === i ? t.filter((_, x) => x !== j) : t))))
    const n = jack.length
    const jm = mean(jack)
    const U = jack.map((v) => (n - 1) * (jm - v))
    num += U.reduce((a, u) => a + u ** 3, 0) / n ** 3
    den += U.reduce((a, u) => a + u ** 2, 0) / n ** 2
  })
  const a = den > 0 ? num / (6 * den ** 1.5) : 0
  const adj = (alpha: number) => {
    const z = jStat.normal.inv(alpha, 0, 1)
    return jStat.normal.cdf(z0 + (z0 + z) / (1 - a * (z0 + z)), 0, 1)
  }
  const bca: [number, number] = [quantileSorted(sorted, adj(0.025)), quantileSorted(sorted, adj(0.975))]
  return { estimate: est, percentile, bca, se, B: theta.length }
}
