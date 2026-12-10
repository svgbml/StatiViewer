import { jStat } from './dist'
import { anova } from './tests'

/**
 * Voorwaarden, rangtoetsen, Tukey en correlatie. Elke functie rekent zoals SciPy standaard doet
 * (zie de vergelijkingen in nonparam.test.ts); waar we afwijken staat het erbij.
 */

const sum = (v: number[]) => v.reduce((s, x) => s + x, 0)
const mean = (v: number[]) => sum(v) / v.length
const normSf = (z: number) => 1 - jStat.normal.cdf(z, 0, 1)

function median(v: number[]) {
  const s = [...v].sort((a, b) => a - b)
  const h = s.length >> 1
  return s.length % 2 ? s[h]! : (s[h - 1]! + s[h]!) / 2
}

/** Rangen (1..n), gelijke waarden krijgen het gemiddelde; plus de som van t³ − t over de knopen. */
export function rank(v: number[]): { ranks: number[]; ties: number } {
  const order = v.map((x, i) => [x, i] as const).sort((a, b) => a[0] - b[0])
  const ranks = new Array<number>(v.length)
  let ties = 0
  for (let i = 0; i < order.length; ) {
    let j = i
    while (j + 1 < order.length && order[j + 1]![0] === order[i]![0]) j++
    const r = (i + j) / 2 + 1
    for (let k = i; k <= j; k++) ranks[order[k]![1]] = r
    const t = j - i + 1
    ties += t ** 3 - t
    i = j + 1
  }
  return { ranks, ties }
}

// ---------- Shapiro-Wilk (Royston 1995, algoritme AS R94, zoals swilk in SciPy) ----------

function poly(c: number[], x: number) {
  let r = c[0]!
  if (c.length > 1) {
    let p = x * c[c.length - 1]!
    for (let j = c.length - 2; j > 0; j--) p = (p + c[j]!) * x
    r += p
  }
  return r
}

export interface ShapiroResult {
  W: number
  p: number
  n: number
}

export function shapiroWilk(values: number[]): ShapiroResult | null {
  const x = [...values].sort((a, b) => a - b)
  const n = x.length
  if (n < 3 || n > 5000) return null
  if (!(x[n - 1]! - x[0]! > 1e-12 * Math.max(1, Math.abs(x[0]!)))) return null
  const half = n >> 1
  const a = new Array<number>(half + 1).fill(0)
  if (n === 3) a[1] = Math.SQRT1_2
  else {
    const m: number[] = [0]
    let summ2 = 0
    for (let i = 1; i <= half; i++) {
      m[i] = jStat.normal.inv((i - 0.375) / (n + 0.25), 0, 1)
      summ2 += m[i]! ** 2
    }
    summ2 *= 2
    const ssumm2 = Math.sqrt(summ2)
    const rsn = 1 / Math.sqrt(n)
    const a1 = poly([0, 0.221157, -0.147981, -2.07119, 4.434685, -2.706056], rsn) - m[1]! / ssumm2
    let i1: number
    let fac: number
    if (n > 5) {
      i1 = 3
      const a2 = -m[2]! / ssumm2 + poly([0, 0.042981, -0.293762, -1.752461, 5.682633, -3.582633], rsn)
      fac = Math.sqrt((summ2 - 2 * m[1]! ** 2 - 2 * m[2]! ** 2) / (1 - 2 * a1 ** 2 - 2 * a2 ** 2))
      a[2] = a2
    } else {
      i1 = 2
      fac = Math.sqrt((summ2 - 2 * m[1]! ** 2) / (1 - 2 * a1 ** 2))
    }
    a[1] = a1
    for (let i = i1; i <= half; i++) a[i] = -m[i]! / fac
  }
  // W = (Σ a_i (x_(n+1−i) − x_(i)))² / Σ (x − x̄)²
  const xm = mean(x)
  const ss = sum(x.map((v) => (v - xm) ** 2))
  let b = 0
  for (let i = 1; i <= half; i++) b += a[i]! * (x[n - i]! - x[i - 1]!)
  const W = Math.min(1, (b * b) / ss)

  let p: number
  if (n === 3) p = Math.max(0, (6 / Math.PI) * (Math.asin(Math.sqrt(W)) - Math.PI / 3))
  else {
    let w1 = Math.log(1 - W)
    let mu: number
    let s: number
    if (n <= 11) {
      const gamma = poly([-2.273, 0.459], n)
      if (w1 >= gamma) return { W, p: 1e-99, n }
      w1 = -Math.log(gamma - w1)
      mu = poly([0.544, -0.39978, 0.025054, -6.714e-4], n)
      s = Math.exp(poly([1.3822, -0.77857, 0.062767, -0.0020322], n))
    } else {
      const ln = Math.log(n)
      mu = poly([-1.5861, -0.31082, -0.083751, 0.0038915], ln)
      s = Math.exp(poly([-0.4803, -0.082676, 0.0030302], ln))
    }
    p = normSf((w1 - mu) / s)
  }
  return { W, p, n }
}

// ---------- Levene (Brown-Forsythe: afwijking van de mediaan, zoals SciPy standaard) ----------

export interface LeveneResult {
  W: number
  df1: number
  df2: number
  p: number
}

export function levene(groups: number[][]): LeveneResult | null {
  const used = groups.filter((g) => g.length > 0)
  if (used.length < 2) return null
  const z = used.map((g) => {
    const m = median(g)
    return g.map((v) => Math.abs(v - m))
  })
  const r = anova(z)
  return r ? { W: r.F, df1: r.dfBetween, df2: r.dfWithin, p: r.p } : null
}

// ---------- Mann-Whitney U ----------

export interface RankResult {
  /** U voor de eerste groep (zoals SciPy), of T bij Wilcoxon, H bij Kruskal-Wallis. */
  statistic: number
  p: number
  exact: boolean
  /** z bij de normale benadering. */
  z?: number
}

/** P(U ≤ u) voor alle u bij groepen van m en n zonder knopen. */
function uDistribution(m: number, n: number) {
  // f[i][u]: kans voor (i, j) bij de huidige j; recursie P(i,j)(u) = i/(i+j)·P(i−1,j)(u−j) + j/(i+j)·P(i,j−1)(u).
  let prev: number[][] = Array.from({ length: m + 1 }, (_, i) => (i === 0 ? [1] : [1]))
  for (let j = 1; j <= n; j++) {
    const cur: number[][] = [[1]]
    for (let i = 1; i <= m; i++) {
      const size = i * j + 1
      const row = new Array<number>(size).fill(0)
      const left = cur[i - 1]!
      const up = prev[i]!
      for (let u = 0; u < size; u++) {
        const a = u - j >= 0 && u - j < left.length ? left[u - j]! : 0
        const b = u < up.length ? up[u]! : 0
        row[u] = (i / (i + j)) * a + (j / (i + j)) * b
      }
      cur.push(row)
    }
    prev = cur
  }
  return prev[m]!
}

export function mannWhitney(a: number[], b: number[]): RankResult | null {
  const n1 = a.length
  const n2 = b.length
  if (n1 < 1 || n2 < 1 || n1 + n2 < 3) return null
  const { ranks, ties } = rank([...a, ...b])
  const R1 = sum(ranks.slice(0, n1))
  const U1 = R1 - (n1 * (n1 + 1)) / 2
  const U2 = n1 * n2 - U1
  const U = Math.max(U1, U2)
  // SciPy 'auto': exact als een groep hoogstens 8 waarden heeft en er geen gelijke waarden zijn.
  if ((n1 <= 8 || n2 <= 8) && ties === 0) {
    const f = uDistribution(Math.min(n1, n2), Math.max(n1, n2))
    let sf = 0
    for (let u = Math.round(U); u < f.length; u++) sf += f[u]!
    return { statistic: U1, p: Math.min(1, 2 * sf), exact: true }
  }
  const N = n1 + n2
  const mu = (n1 * n2) / 2
  const s = Math.sqrt(((n1 * n2) / 12) * (N + 1 - ties / (N * (N - 1))))
  if (!(s > 0)) return null
  const z = (U - mu - 0.5) / s
  return { statistic: U1, p: Math.min(1, 2 * normSf(z)), exact: false, z }
}

// ---------- Wilcoxon-rangtekentoets ----------

export function wilcoxon(a: number[], b: number[]): (RankResult & { n: number; zeros: number; plus: number; minus: number }) | null {
  const all = a.map((x, i) => x - b[i]!)
  const d = all.filter((v) => v !== 0)
  const zeros = all.length - d.length
  const n = d.length
  if (n < 1) return null
  const { ranks, ties } = rank(d.map(Math.abs))
  const plus = sum(ranks.filter((_, i) => d[i]! > 0))
  const minus = (n * (n + 1)) / 2 - plus
  const T = Math.min(plus, minus)
  // SciPy 'auto': tot en met 50 verschillen exact (met gelijke waarden via alle tekenwisselingen).
  // Rangen kunnen op ,5 eindigen; verdubbeld zijn het gehele getallen.
  if (n <= 50) {
    const w = ranks.map((r) => Math.round(r * 2))
    const max = sum(w)
    let f = new Array<number>(max + 1).fill(0)
    f[0] = 1
    for (const k of w) {
      const next = f.map((v) => v / 2)
      for (let t = k; t <= max; t++) next[t]! += f[t - k]! / 2
      f = next
    }
    let cdf = 0
    for (let t = 0; t <= Math.round(T * 2); t++) cdf += f[t]!
    return { statistic: T, p: Math.min(1, 2 * cdf), exact: true, n, zeros, plus, minus }
  }
  const mn = (n * (n + 1)) / 4
  const se = Math.sqrt((n * (n + 1) * (2 * n + 1)) / 24 - ties / 48)
  if (!(se > 0)) return null
  const z = (T - mn) / se
  return { statistic: T, p: Math.min(1, 2 * normSf(Math.abs(z))), exact: false, z, n, zeros, plus, minus }
}

// ---------- Kruskal-Wallis ----------

export function kruskal(groups: number[][]): (RankResult & { df: number }) | null {
  const used = groups.filter((g) => g.length > 0)
  if (used.length < 2) return null
  const all = used.flat()
  const N = all.length
  const { ranks, ties } = rank(all)
  let H = 0
  let at = 0
  for (const g of used) {
    const R = sum(ranks.slice(at, at + g.length))
    H += (R * R) / g.length
    at += g.length
  }
  H = (12 / (N * (N + 1))) * H - 3 * (N + 1)
  const c = 1 - ties / (N ** 3 - N)
  if (!(c > 0)) return null
  H /= c
  const df = used.length - 1
  return { statistic: H, p: 1 - jStat.chisquare.cdf(H, df), exact: false, df }
}

// ---------- Tukey HSD na ANOVA ----------

export interface TukeyPair {
  i: number
  j: number
  /** Gemiddelde van i min dat van j. */
  diff: number
  lo: number
  hi: number
  p: number
}

export function tukeyHsd(groups: number[][]): { pairs: TukeyPair[]; df: number; mse: number } | null {
  const k = groups.length
  if (k < 2 || groups.some((g) => g.length < 1)) return null
  const N = sum(groups.map((g) => g.length))
  const df = N - k
  if (df < 1) return null
  const means = groups.map(mean)
  const mse = sum(groups.map((g, i) => sum(g.map((v) => (v - means[i]!) ** 2)))) / df
  if (!(mse > 0)) return null
  const q95 = jStat.tukey.inv(0.95, k, df)
  const pairs: TukeyPair[] = []
  for (let i = 0; i < k; i++)
    for (let j = i + 1; j < k; j++) {
      const se = Math.sqrt((mse / 2) * (1 / groups[i]!.length + 1 / groups[j]!.length))
      const diff = means[i]! - means[j]!
      const q = Math.abs(diff) / se
      pairs.push({ i, j, diff, lo: diff - q95 * se, hi: diff + q95 * se, p: Math.min(1, Math.max(0, 1 - jStat.tukey.cdf(q, k, df))) })
    }
  return { pairs, df, mse }
}

// ---------- Correlatie ----------

export interface CorrelationResult {
  r: number
  n: number
  p: number
}

function pearsonRaw(x: number[], y: number[]): CorrelationResult | null {
  const n = x.length
  if (n < 3 || y.length !== n) return null
  const mx = mean(x)
  const my = mean(y)
  let sxy = 0
  let sxx = 0
  let syy = 0
  for (let i = 0; i < n; i++) {
    sxy += (x[i]! - mx) * (y[i]! - my)
    sxx += (x[i]! - mx) ** 2
    syy += (y[i]! - my) ** 2
  }
  if (!(sxx > 0 && syy > 0)) return null
  const r = Math.max(-1, Math.min(1, sxy / Math.sqrt(sxx * syy)))
  const df = n - 2
  const p = Math.abs(r) === 1 ? 0 : 2 * (1 - jStat.studentt.cdf(Math.abs(r) * Math.sqrt(df / (1 - r * r)), df))
  return { r, n, p }
}

export const pearson = pearsonRaw

/** Spearman: Pearson op de rangen; p via de t-verdeling met n − 2 vrijheidsgraden (zoals SciPy). */
export function spearman(x: number[], y: number[]): CorrelationResult | null {
  if (x.length !== y.length) return null
  return pearsonRaw(rank(x).ranks, rank(y).ranks)
}
