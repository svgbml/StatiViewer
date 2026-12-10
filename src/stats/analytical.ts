import { jStat } from './dist'
import { regression } from './stats'

/**
 * Analytische chemie (v0.44.0, ADR 0036): pieken in een spectrum, standaardadditie, terugvinding en
 * een validatierapport. Nagerekend met SciPy en de functies van Excel (analytical.test.ts).
 */

const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length
const sd = (v: number[]) => (v.length < 2 ? null : Math.sqrt(v.reduce((a, x) => a + (x - mean(v)) ** 2, 0) / (v.length - 1)))

// ---- Pieken ----

export interface Peak {
  x: number
  y: number
  /** Hoogte boven het hoogste van de twee dalen ernaast (zoals scipy.signal.peak_prominences). */
  prominence: number
}

/**
 * Lokale maxima met een prominentie van minstens `minProminence` maal het bereik van y. Een vlakke top
 * telt één keer, in het midden. De x van elke piek is verfijnd met een parabool door de top en de buren.
 */
export function findPeaks(xs: number[], ys: number[], minProminence = 0.05): Peak[] {
  const pts = xs.map((x, i) => ({ x, y: ys[i]! })).filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y)).sort((a, b) => a.x - b.x)
  const n = pts.length
  if (n < 3) return []
  const range = Math.max(...pts.map((p) => p.y)) - Math.min(...pts.map((p) => p.y))
  if (!(range > 0)) return []
  const out: Peak[] = []
  for (let i = 1; i < n - 1; i++) {
    if (!(pts[i]!.y > pts[i - 1]!.y)) continue
    // Een vlakke top: loop door tot de waarde daalt.
    let j = i
    while (j + 1 < n && pts[j + 1]!.y === pts[i]!.y) j++
    if (j + 1 >= n || !(pts[j + 1]!.y < pts[i]!.y)) {
      i = j
      continue
    }
    const top = pts[i]!.y
    let left = top
    for (let k = i - 1; k >= 0 && pts[k]!.y <= top; k--) left = Math.min(left, pts[k]!.y)
    let right = top
    for (let k = j + 1; k < n && pts[k]!.y <= top; k++) right = Math.min(right, pts[k]!.y)
    const prominence = top - Math.max(left, right)
    if (prominence >= minProminence * range) {
      const mid = Math.floor((i + j) / 2)
      out.push({ ...refine(pts[mid - 1]!, pts[mid]!, pts[mid + 1]!), prominence })
    }
    i = j
  }
  return out
}

function refine(a: { x: number; y: number }, b: { x: number; y: number }, c: { x: number; y: number }) {
  const den = (a.x - b.x) * (a.x - c.x) * (b.x - c.x)
  if (den === 0) return { x: b.x, y: b.y }
  const P = (c.x * (b.y - a.y) + b.x * (a.y - c.y) + a.x * (c.y - b.y)) / den
  const Q = (c.x * c.x * (a.y - b.y) + b.x * b.x * (c.y - a.y) + a.x * a.x * (b.y - c.y)) / den
  if (!(P < 0)) return { x: b.x, y: b.y }
  const x = -Q / (2 * P)
  return x >= a.x && x <= c.x ? { x, y: b.y + P * (x - b.x) ** 2 + (2 * P * b.x + Q) * (x - b.x) } : { x: b.x, y: b.y }
}

// ---- Standaardadditie ----

/**
 * Methode van standaardadditie: signaal tegen toegevoegde concentratie. De concentratie in de gemeten
 * oplossing is snijpunt / helling (waar de lijn de x-as snijdt, maar dan positief), met de standaardfout
 * volgens Miller & Miller: s = s(y/x)/a · √(1/n + ȳ² / (a²·Σ(x − x̄)²)).
 */
export function standardAddition(added: number[], signal: number[]) {
  const r = regression(added, signal)
  if (!r || !(r.slope > 0) || !(r.intercept > 0) || r.n < 3) return null
  const n = r.n
  const xm = mean(added)
  const ym = mean(signal)
  const sxx = added.reduce((a, x) => a + (x - xm) ** 2, 0)
  const ss = added.reduce((a, x, i) => a + (signal[i]! - (r.intercept + r.slope * x)) ** 2, 0)
  const sy = Math.sqrt(ss / (n - 2))
  const c = r.intercept / r.slope
  const se = (sy / r.slope) * Math.sqrt(1 / n + ym ** 2 / (r.slope ** 2 * sxx))
  const t = jStat.studentt.inv(0.975, n - 2)
  return { c, se, ci: [c - t * se, c + t * se] as [number, number], slope: r.slope, intercept: r.intercept, r2: r.r2, sy, n }
}

// ---- Terugvinding ----

/** Terugvinding van een gespiket monster: (gespiket − ongespiket) / toegevoegd · 100 %, per herhaling van het gespikete monster. */
export function recovery(spiked: number[], unspiked: number[], added: number) {
  if (!spiked.length || !unspiked.length || !(added > 0)) return null
  const base = mean(unspiked)
  const each = spiked.map((s) => ((s - base) / added) * 100)
  return { base, each, mean: mean(each), sd: sd(each), n: each.length }
}

// ---- Validatierapport ----

export interface ValidationInput {
  standards: { x: number; y: number }[]
  /** Herhaalde bepalingen van hetzelfde monster (concentraties). */
  replicates: number[]
  /** Bekende waarde (gecertificeerd referentiemateriaal of gespiket), voor de juistheid. */
  reference?: number | null
}

/**
 * Lineariteit, herhaalbaarheid, juistheid, LOD en LOQ in één keer, met dezelfde formules als Excel:
 * HELLING, SNIJPUNT, R.KWADRAAT, STAND.FOUT.YX (s(y/x)), STDEV en T.TEST tegen een vaste waarde.
 */
export function validation(v: ValidationInput) {
  const xs = v.standards.map((p) => p.x)
  const ys = v.standards.map((p) => p.y)
  const r = xs.length >= 3 ? regression(xs, ys) : null
  let linearity = null
  if (r) {
    const n = r.n
    const ss = xs.reduce((a, x, i) => a + (ys[i]! - (r.intercept + r.slope * x)) ** 2, 0)
    const sy = Math.sqrt(ss / (n - 2))
    linearity = { n, slope: r.slope, intercept: r.intercept, slopeSe: r.slopeSe, interceptSe: r.interceptSe, r2: r.r2, r: Math.sign(r.slope) * Math.sqrt(r.r2), sy, lod: (3.3 * sy) / Math.abs(r.slope), loq: (10 * sy) / Math.abs(r.slope), range: [Math.min(...xs), Math.max(...xs)] as [number, number] }
  }
  const reps = v.replicates.filter(Number.isFinite)
  let precision = null
  let trueness = null
  if (reps.length >= 2) {
    const m = mean(reps)
    const s = sd(reps)!
    const n = reps.length
    const t = jStat.studentt.inv(0.975, n - 1)
    precision = { n, mean: m, sd: s, rsd: (s / Math.abs(m)) * 100, ci: [m - (t * s) / Math.sqrt(n), m + (t * s) / Math.sqrt(n)] as [number, number] }
    const ref = v.reference
    if (ref !== null && ref !== undefined && Number.isFinite(ref) && ref !== 0) {
      const tStat = s > 0 ? (m - ref) / (s / Math.sqrt(n)) : null
      trueness = { reference: ref, bias: m - ref, biasPct: ((m - ref) / ref) * 100, recovery: (m / ref) * 100, t: tStat, p: tStat === null ? null : 2 * (1 - jStat.studentt.cdf(Math.abs(tStat), n - 1)) }
    }
  }
  return { linearity, precision, trueness }
}
