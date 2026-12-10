import { jStat } from './dist'
import { regression } from './stats'

/**
 * Regressie en methodevergelijking (v0.45.0, ADR 0037): of een rechte lijn past (Mandel en lack-of-fit),
 * gewogen regressie, Deming, Passing-Bablok en een equivalentietoets (TOST).
 */

const sum = (v: number[]) => v.reduce((a, b) => a + b, 0)
const mean = (v: number[]) => sum(v) / v.length
const median = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2
}
const fP = (f: number, d1: number, d2: number) => 1 - jStat.centralF.cdf(f, d1, d2)

/** Kleinste kwadraten voor y = c0 + c1·x + c2·x² (normaalvergelijkingen, gecentreerd voor de nauwkeurigheid). */
function quadSS(x: number[], y: number[]) {
  const xm = mean(x)
  const u = x.map((v) => v - xm)
  const S = (p: number) => sum(u.map((v) => v ** p))
  const Sy = (p: number) => sum(u.map((v, i) => v ** p * y[i]!))
  const A = [
    [x.length, S(1), S(2)],
    [S(1), S(2), S(3)],
    [S(2), S(3), S(4)],
  ]
  const b = [Sy(0), Sy(1), Sy(2)]
  // Gauss met pivot; 3 × 3.
  const M = A.map((r, i) => [...r, b[i]!])
  for (let c = 0; c < 3; c++) {
    let p = c
    for (let r = c + 1; r < 3; r++) if (Math.abs(M[r]![c]!) > Math.abs(M[p]![c]!)) p = r
    ;[M[c], M[p]] = [M[p]!, M[c]!]
    if (Math.abs(M[c]![c]!) < 1e-300) return null
    for (let r = 0; r < 3; r++) {
      if (r === c) continue
      const k = M[r]![c]! / M[c]![c]!
      for (let j = c; j < 4; j++) M[r]![j]! -= k * M[c]![j]!
    }
  }
  const coef = M.map((r, i) => r[3]! / r[i]!)
  return sum(u.map((v, i) => (y[i]! - (coef[0]! + coef[1]! * v + coef[2]! * v * v)) ** 2))
}

function linSS(x: number[], y: number[]) {
  const r = regression(x, y)
  return r ? sum(x.map((v, i) => (y[i]! - (r.intercept + r.slope * v)) ** 2)) : null
}

/**
 * Mandel-toets (DIN 38402-51, ISO 8466-1): past een tweedegraads lijn significant beter dan een rechte?
 * F = (SS_lin − SS_kwad) / (SS_kwad / (n − 3)), met 1 en n − 3 vrijheidsgraden.
 */
export function mandel(x: number[], y: number[]) {
  const n = x.length
  if (n < 4 || new Set(x).size < 3) return null
  const lin = linSS(x, y)
  const quad = quadSS(x, y)
  if (lin === null || quad === null) return null
  if (quad <= 1e-300 * Math.max(1, lin)) return { f: Infinity, p: 0, df: n - 3 }
  const f = Math.max(0, (lin - quad) / (quad / (n - 3)))
  return { f, p: fP(f, 1, n - 3), df: n - 3 }
}

/**
 * Lack-of-fit-toets: met herhalingen per concentratie de afwijking van de lijn vergelijken met de
 * spreiding tussen de herhalingen (zuivere fout). F = (SS_LOF / (k − 2)) / (SS_PE / (n − k)).
 */
export function lackOfFit(x: number[], y: number[]) {
  const levels = new Map<number, number[]>()
  x.forEach((v, i) => levels.set(v, [...(levels.get(v) ?? []), y[i]!]))
  const n = x.length
  const k = levels.size
  if (k < 3 || n <= k) return null
  const pe = sum([...levels.values()].map((g) => sum(g.map((v) => (v - mean(g)) ** 2))))
  const res = linSS(x, y)
  if (res === null || !(pe > 0)) return null
  const lof = Math.max(0, res - pe)
  const f = lof / (k - 2) / (pe / (n - k))
  return { f, p: fP(f, k - 2, n - k), df1: k - 2, df2: n - k }
}

/**
 * Buigt de reeks af, dan het grootste bereik vanaf de laagste concentratie waarin de Mandel-toets niet
 * meer significant is (p ≥ 0,05), met minstens vier verschillende concentraties.
 */
export function linearRange(x: number[], y: number[]) {
  const levels = [...new Set(x)].sort((a, b) => a - b)
  for (let top = levels.length - 1; top >= 3; top--) {
    const hi = levels[top]!
    const keep = x.flatMap((v, i) => (v <= hi ? [i] : []))
    const m = mandel(keep.map((i) => x[i]!), keep.map((i) => y[i]!))
    if (m && m.p >= 0.05) return { range: [levels[0]!, hi] as [number, number], dropped: levels.length - 1 - top }
  }
  return null
}

// ---- Gewogen regressie ----

export type Weighting = '1/x' | '1/x2'
export const WEIGHTINGS: Weighting[] = ['1/x', '1/x2']

/**
 * Gewogen kleinste kwadraten met gewichten 1/x of 1/x², genormaliseerd tot Σw = n (Miller & Miller).
 * Punten met x ≤ 0 (de blanco) vallen weg, want hun gewicht is oneindig.
 */
export function weightedRegression(x: number[], y: number[], weighting: Weighting) {
  const keep = x.flatMap((v, i) => (v > 0 && Number.isFinite(y[i]!) ? [i] : []))
  const n = keep.length
  if (n < 3) return null
  const xs = keep.map((i) => x[i]!)
  const ys = keep.map((i) => y[i]!)
  const raw = xs.map((v) => (weighting === '1/x' ? 1 / v : 1 / (v * v)))
  const scale = n / sum(raw)
  const w = raw.map((v) => v * scale)
  const xw = sum(xs.map((v, i) => w[i]! * v)) / n
  const yw = sum(ys.map((v, i) => w[i]! * v)) / n
  const sxx = sum(xs.map((v, i) => w[i]! * (v - xw) ** 2))
  const sxy = sum(xs.map((v, i) => w[i]! * (v - xw) * (ys[i]! - yw)))
  if (!(sxx > 0)) return null
  const slope = sxy / sxx
  const intercept = yw - slope * xw
  const ss = sum(xs.map((v, i) => w[i]! * (ys[i]! - intercept - slope * v) ** 2))
  const syy = sum(ys.map((v, i) => w[i]! * (v - yw) ** 2))
  const sy = Math.sqrt(ss / (n - 2))
  return { slope, intercept, r2: syy > 0 ? 1 - ss / syy : 1, sy, slopeSe: sy / Math.sqrt(sxx), interceptSe: sy * Math.sqrt(1 / n + (xw * xw) / sxx), n, xw, yw, sxx, scale, dropped: x.length - n }
}

/** Terugrekenen met een gewogen lijn (Miller & Miller 5.15); het gewicht van het monster volgt uit zijn eigen x. */
export function weightedBackCalc(r: NonNullable<ReturnType<typeof weightedRegression>>, weighting: Weighting, y0: number, m = 1) {
  const x = (y0 - r.intercept) / r.slope
  if (!(x > 0)) return { x, se: null }
  const w0 = (weighting === '1/x' ? 1 / x : 1 / (x * x)) * r.scale
  const se = (r.sy / Math.abs(r.slope)) * Math.sqrt(1 / (m * w0) + 1 / r.n + (y0 - r.yw) ** 2 / (r.slope ** 2 * r.sxx))
  return { x, se }
}

// ---- Methodevergelijking ----

/**
 * Deming-regressie: beide methoden hebben meetfout. λ = σ²(y) / σ²(x), standaard 1 (orthogonale regressie).
 * Het 95%-interval van helling en snijpunt komt uit een jackknife (zoals het R-pakket mcr), met t(n − 1).
 */
export function deming(x: number[], y: number[], lambda = 1) {
  const fit = (xs: number[], ys: number[]) => {
    const xm = mean(xs)
    const ym = mean(ys)
    const sxx = sum(xs.map((v) => (v - xm) ** 2))
    const syy = sum(ys.map((v) => (v - ym) ** 2))
    const sxy = sum(xs.map((v, i) => (v - xm) * (ys[i]! - ym)))
    if (sxy === 0) return null
    const d = syy - lambda * sxx
    const b = (d + Math.sqrt(d * d + 4 * lambda * sxy * sxy)) / (2 * sxy)
    return { slope: b, intercept: ym - b * xm }
  }
  const n = x.length
  const all = n >= 3 ? fit(x, y) : null
  if (!all) return null
  const jack = x.map((_, i) => fit(x.filter((_, j) => j !== i), y.filter((_, j) => j !== i)))
  if (jack.some((j) => !j)) return { ...all, slopeCi: null, interceptCi: null }
  const ci = (key: 'slope' | 'intercept') => {
    const pseudo = jack.map((j) => n * all[key] - (n - 1) * j![key])
    const m = mean(pseudo)
    const se = Math.sqrt(sum(pseudo.map((p) => (p - m) ** 2)) / (n - 1) / n)
    const t = jStat.studentt.inv(0.975, n - 1)
    return [all[key] - t * se, all[key] + t * se] as [number, number]
  }
  return { ...all, slopeCi: ci('slope'), interceptCi: ci('intercept') }
}

/**
 * Passing-Bablok (1983): de helling is de verschoven mediaan van alle paarsgewijze hellingen, zonder
 * aannames over de verdeling van de fouten en ongevoelig voor uitschieters. Het 95%-interval volgt
 * de rangnummers uit het oorspronkelijke artikel.
 */
export function passingBablok(x: number[], y: number[]) {
  const n = x.length
  if (n < 3) return null
  const s: number[] = []
  for (let i = 0; i < n - 1; i++)
    for (let j = i + 1; j < n; j++) {
      const dx = x[j]! - x[i]!
      const dy = y[j]! - y[i]!
      if (dx === 0 && dy === 0) continue
      const v = dx === 0 ? (dy > 0 ? Infinity : -Infinity) : dy / dx
      if (v === -1) continue
      s.push(v)
    }
  s.sort((a, b) => a - b)
  const N = s.length
  if (!N) return null
  const K = s.filter((v) => v < -1).length
  // 1-geteld zoals in het artikel; s[i − 1] in JavaScript.
  const at = (i: number) => s[Math.min(N, Math.max(1, i)) - 1]!
  const slope = N % 2 ? at((N + 1) / 2 + K) : (at(N / 2 + K) + at(N / 2 + 1 + K)) / 2
  const C = jStat.normal.inv(0.975, 0, 1) * Math.sqrt((n * (n - 1) * (2 * n + 5)) / 18)
  const M1 = Math.round((N - C) / 2)
  const M2 = N - M1 + 1
  const slopeCi: [number, number] = [at(M1 + K), at(M2 + K)]
  const intercept = median(y.map((v, i) => v - slope * x[i]!))
  const interceptCi: [number, number] = [median(y.map((v, i) => v - slopeCi[1] * x[i]!)), median(y.map((v, i) => v - slopeCi[0] * x[i]!))]
  return { slope, intercept, slopeCi, interceptCi, n }
}

/**
 * Equivalentietoets (TOST) voor gepaarde metingen: is het gemiddelde verschil y − x binnen ±marge?
 * Twee eenzijdige t-toetsen; p = de grootste van de twee. Gelijkwaardig als het 90%-interval binnen de marges valt.
 */
export function tostPaired(x: number[], y: number[], margin: number) {
  const d = x.map((v, i) => y[i]! - v)
  const n = d.length
  if (n < 2 || !(margin > 0)) return null
  const m = mean(d)
  const s = Math.sqrt(sum(d.map((v) => (v - m) ** 2)) / (n - 1))
  if (!(s > 0)) return null
  const se = s / Math.sqrt(n)
  const tLow = (m + margin) / se
  const tHigh = (m - margin) / se
  const pLow = 1 - jStat.studentt.cdf(tLow, n - 1)
  const pHigh = jStat.studentt.cdf(tHigh, n - 1)
  const t90 = jStat.studentt.inv(0.95, n - 1)
  const p = Math.max(pLow, pHigh)
  return { mean: m, sd: s, n, tLow, tHigh, pLow, pHigh, p, ci90: [m - t90 * se, m + t90 * se] as [number, number], equivalent: p < 0.05 }
}
