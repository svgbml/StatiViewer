import { jStat } from './dist'
import { solve } from './fit'

/**
 * Meer toetsen (v0.30.0, ADR 0022): twee-weg ANOVA, ANOVA met herhaalde metingen, hellingen vergelijken
 * (ANCOVA), Fisher's exact test en Bland-Altman.
 */

const mean = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length
const fP = (F: number, d1: number, d2: number) => (Number.isFinite(F) && F >= 0 ? 1 - jStat.centralF.cdf(F, d1, d2) : NaN)

/** Kleinste kwadraten via de normaalvergelijkingen; geeft de som van de gekwadrateerde residuen. */
export function olsSse(X: number[][], y: number[]): { beta: number[]; sse: number } | null {
  const p = X[0]?.length ?? 0
  if (!p || X.length < p) return null
  const A = Array.from({ length: p }, (_, i) => Array.from({ length: p }, (_, j) => X.reduce((s, r) => s + r[i]! * r[j]!, 0)))
  const b = Array.from({ length: p }, (_, i) => X.reduce((s, r, k) => s + r[i]! * y[k]!, 0))
  const beta = solve(A, b)
  if (!beta || !beta.every(Number.isFinite)) return null
  const sse = X.reduce((s, r, k) => s + (y[k]! - r.reduce((a, v, i) => a + v * beta[i]!, 0)) ** 2, 0)
  return { beta, sse }
}

/** Dummy-variabelen voor een factor (eerste niveau als referentie). */
function dummies(levels: string[], value: string) {
  return levels.slice(1).map((l) => (l === value ? 1 : 0))
}

export interface AnovaRow {
  source: 'A' | 'B' | 'AB' | 'error'
  ss: number
  df: number
  F: number | null
  p: number | null
  /** Partiële η² = SS / (SS + SS fout). */
  np2: number | null
}

/**
 * Twee-weg ANOVA met Type II-kwadratensommen, zoals statsmodels anova_lm(typ=2). Met één meting per cel is
 * er geen interactie te schatten; dan zonder interactie (additief model).
 */
export function twoWayAnova(y: number[], a: string[], b: string[]): { rows: AnovaRow[]; interaction: boolean; levelsA: string[]; levelsB: string[] } | null {
  const n = y.length
  const la = [...new Set(a)]
  const lb = [...new Set(b)]
  if (la.length < 2 || lb.length < 2) return null
  // Elke combinatie moet voorkomen.
  const cells = new Map<string, number>()
  a.forEach((x, i) => cells.set(`${x}\u0000${b[i]}`, (cells.get(`${x}\u0000${b[i]}`) ?? 0) + 1))
  if (cells.size < la.length * lb.length) return null
  const interaction = n > la.length * lb.length
  const row = (i: number, parts: ('A' | 'B' | 'AB')[]) => {
    const r = [1]
    const da = dummies(la, a[i]!)
    const db = dummies(lb, b[i]!)
    if (parts.includes('A')) r.push(...da)
    if (parts.includes('B')) r.push(...db)
    if (parts.includes('AB')) for (const x of da) for (const z of db) r.push(x * z)
    return r
  }
  const sse = (parts: ('A' | 'B' | 'AB')[]) => olsSse(y.map((_, i) => row(i, parts)), y)?.sse ?? null
  const sA = sse(['A'])
  const sB = sse(['B'])
  const sAB = sse(['A', 'B'])
  const sFull = interaction ? sse(['A', 'B', 'AB']) : sAB
  if (sA === null || sB === null || sAB === null || sFull === null) return null
  const dfA = la.length - 1
  const dfB = lb.length - 1
  const dfAB = dfA * dfB
  const dfE = n - 1 - dfA - dfB - (interaction ? dfAB : 0)
  if (dfE < 1 || !(sFull > 0)) return null
  const mse = sFull / dfE
  const mk = (source: AnovaRow['source'], ss: number, df: number): AnovaRow => {
    const F = ss / df / mse
    return { source, ss, df, F, p: fP(F, df, dfE), np2: ss / (ss + sFull) }
  }
  const rows = [mk('A', sB - sAB, dfA), mk('B', sA - sAB, dfB)]
  if (interaction) rows.push(mk('AB', sAB - sFull, dfAB))
  rows.push({ source: 'error', ss: sFull, df: dfE, F: null, p: null, np2: null })
  return { rows, interaction, levelsA: la, levelsB: lb }
}

export interface RmAnovaResult {
  F: number
  df1: number
  df2: number
  p: number
  /** Greenhouse-Geisser. */
  epsilon: number
  pGG: number
  np2: number
  n: number
  k: number
}

/** ANOVA met herhaalde metingen: elke rij een proefpersoon of monster, elke kolom een conditie (alleen volledige rijen). */
export function rmAnova(data: number[][]): RmAnovaResult | null {
  const n = data.length
  const k = data[0]?.length ?? 0
  if (n < 2 || k < 2 || data.some((r) => r.length !== k)) return null
  const grand = mean(data.flat())
  const colMeans = Array.from({ length: k }, (_, j) => mean(data.map((r) => r[j]!)))
  const rowMeans = data.map(mean)
  const ssCond = n * colMeans.reduce((s, m) => s + (m - grand) ** 2, 0)
  const ssSubj = k * rowMeans.reduce((s, m) => s + (m - grand) ** 2, 0)
  const ssTot = data.flat().reduce((s, v) => s + (v - grand) ** 2, 0)
  const ssErr = ssTot - ssCond - ssSubj
  const df1 = k - 1
  const df2 = (k - 1) * (n - 1)
  if (!(ssErr > 1e-12 * ssTot)) return null
  const F = ssCond / df1 / (ssErr / df2)
  // Greenhouse-Geisser: ε = tr(S')² / ((k − 1) · tr(S'²)) met S' de dubbel gecentreerde covariantiematrix.
  const S = Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => data.reduce((s, r) => s + (r[i]! - colMeans[i]!) * (r[j]! - colMeans[j]!), 0) / (n - 1)))
  const rm = S.map(mean)
  const all = mean(rm)
  const Sc = S.map((r, i) => r.map((v, j) => v - rm[i]! - rm[j]! + all))
  const tr = Sc.reduce((s, r, i) => s + r[i]!, 0)
  const tr2 = Sc.reduce((s, r) => s + r.reduce((a, v) => a + v * v, 0), 0)
  const epsilon = Math.min(1, Math.max(1 / (k - 1), (tr * tr) / ((k - 1) * tr2)))
  return { F, df1, df2, p: fP(F, df1, df2), epsilon, pGG: fP(F, df1 * epsilon, df2 * epsilon), np2: ssCond / (ssCond + ssErr), n, k }
}

export interface SlopesResult {
  slopes: { slope: number; intercept: number; n: number }[]
  /** Toets op gelijke hellingen (de interactie x × groep). */
  F: number
  df1: number
  df2: number
  p: number
  /** Bij gelijke hellingen: verschillen de lijnen in hoogte (ANCOVA)? */
  Fi: number
  df1i: number
  df2i: number
  pi: number
}

/**
 * Hellingen van twee of meer rechte lijnen vergelijken (ANCOVA), zoals statsmodels anova_lm(typ=2) voor
 * y ~ x * C(groep) (de interactie) en y ~ x + C(groep) (de groep).
 */
export function compareSlopes(groups: { x: number[]; y: number[] }[]): SlopesResult | null {
  const k = groups.length
  if (k < 2 || groups.some((g) => g.x.length < 3)) return null
  const x: number[] = []
  const y: number[] = []
  const g: number[] = []
  groups.forEach((gr, i) => gr.x.forEach((v, j) => (x.push(v), y.push(gr.y[j]!), g.push(i))))
  const n = x.length
  const d = (i: number) => Array.from({ length: k - 1 }, (_, j) => (g[i] === j + 1 ? 1 : 0))
  const full = olsSse(x.map((v, i) => [1, v, ...d(i), ...d(i).map((z) => z * v)]), y)
  const add = olsSse(x.map((v, i) => [1, v, ...d(i)]), y)
  const line = olsSse(x.map((v) => [1, v]), y)
  if (!full || !add || !line) return null
  const df2 = n - 2 * k
  const df2i = n - k - 1
  if (df2 < 1 || !(full.sse > 0)) return null
  const F = (add.sse - full.sse) / (k - 1) / (full.sse / df2)
  const Fi = (line.sse - add.sse) / (k - 1) / (add.sse / df2i)
  const slopes = groups.map((gr) => {
    const r = olsSse(gr.x.map((v) => [1, v]), gr.y)!
    return { slope: r.beta[1]!, intercept: r.beta[0]!, n: gr.x.length }
  })
  return { slopes, F, df1: k - 1, df2, p: fP(F, k - 1, df2), Fi, df1i: k - 1, df2i, pi: fP(Fi, k - 1, df2i) }
}

function lnChoose(n: number, k: number) {
  return jStat.gammaln(n + 1) - jStat.gammaln(k + 1) - jStat.gammaln(n - k + 1)
}

/** Fisher's exact test op een 2×2-tabel, tweezijdig zoals scipy.stats.fisher_exact, met de odds ratio. */
export function fisherExact(t: [[number, number], [number, number]]): { p: number; oddsRatio: number; n: number } | null {
  const [[a, b], [c, d]] = t
  if ([a, b, c, d].some((v) => !Number.isInteger(v) || v < 0)) return null
  const r1 = a + b
  const c1 = a + c
  const n = a + b + c + d
  if (!n || !r1 || !c1 || r1 === n || c1 === n) return null
  const lp = (x: number) => lnChoose(c1, x) + lnChoose(n - c1, r1 - x) - lnChoose(n, r1)
  const obs = lp(a)
  let p = 0
  for (let x = Math.max(0, r1 + c1 - n); x <= Math.min(r1, c1); x++) {
    const v = lp(x)
    if (v <= obs + 1e-7 * Math.abs(obs) + 1e-12) p += Math.exp(v)
  }
  const oddsRatio = b * c === 0 ? (a * d === 0 ? NaN : Infinity) : (a * d) / (b * c)
  return { p: Math.min(1, p), oddsRatio, n }
}

export interface BlandAltman {
  n: number
  bias: number
  sd: number
  biasCi: [number, number]
  /** Grenzen van overeenstemming: bias ± 1,96·SD, met hun 95%-BI (Bland en Altman, 1999). */
  lower: number
  upper: number
  lowerCi: [number, number]
  upperCi: [number, number]
  /** Proportionele bias: helling van het verschil tegen het gemiddelde, met p. */
  trend: { slope: number; p: number }
  points: { mean: number; diff: number }[]
}

export function blandAltman(a: number[], b: number[]): BlandAltman | null {
  const n = a.length
  if (n < 3 || b.length !== n) return null
  const diff = a.map((v, i) => v - b[i]!)
  const avg = a.map((v, i) => (v + b[i]!) / 2)
  const bias = mean(diff)
  const sd = Math.sqrt(diff.reduce((s, v) => s + (v - bias) ** 2, 0) / (n - 1))
  if (!(sd > 0)) return null
  const t = jStat.studentt.inv(0.975, n - 1)
  const z = 1.959963984540054
  const seB = sd / Math.sqrt(n)
  const seL = sd * Math.sqrt(3 / n)
  const lower = bias - z * sd
  const upper = bias + z * sd
  const mx = mean(avg)
  const sxx = avg.reduce((s, v) => s + (v - mx) ** 2, 0)
  const slope = sxx > 0 ? avg.reduce((s, v, i) => s + (v - mx) * (diff[i]! - bias), 0) / sxx : 0
  const res = diff.map((v, i) => v - (bias + slope * (avg[i]! - mx)))
  const se = sxx > 0 && n > 2 ? Math.sqrt(res.reduce((s, r) => s + r * r, 0) / (n - 2) / sxx) : NaN
  const tt = slope / se
  const pt = Number.isFinite(tt) ? 2 * (1 - jStat.studentt.cdf(Math.abs(tt), n - 2)) : 1
  return {
    n,
    bias,
    sd,
    biasCi: [bias - t * seB, bias + t * seB],
    lower,
    upper,
    lowerCi: [lower - t * seL, lower + t * seL],
    upperCi: [upper - t * seL, upper + t * seL],
    trend: { slope, p: pt },
    points: avg.map((m, i) => ({ mean: m, diff: diff[i]! })),
  }
}
