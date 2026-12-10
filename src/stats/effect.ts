import { jStat } from './dist'

/**
 * Betere statistiek (v0.29.0, ADR 0021): effectgroottes, betrouwbaarheidsintervallen, power en
 * correctie voor meerdere toetsen. Grenzen voor klein, middel en groot volgen Cohen (1988).
 */

const mean = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length
const variance = (v: number[]) => {
  const m = mean(v)
  return v.reduce((s, x) => s + (x - m) ** 2, 0) / (v.length - 1)
}

export type EffectKind = 'd' | 'dz' | 'eta2' | 'eps2' | 'rrb' | 'r' | 'V' | 'w' | 'np2' | 'or'
export type EffectSize = 'negligible' | 'small' | 'medium' | 'large'

export interface Effect {
  kind: EffectKind
  value: number
  size: EffectSize
  /** 95%-betrouwbaarheidsinterval, waar dat er is. */
  ci?: [number, number]
}

/**
 * Klein, middel, groot volgens Cohen; bij Cramérs V afhankelijk van het kleinste aantal categorieën. Een odds
 * ratio onder 1 telt als 1/OR, met de grenzen 1,68, 3,47 en 6,71 (Chen, Cohen en Chen, 2010).
 */
export function effectSize(kind: EffectKind, value: number, dfStar = 1): EffectSize {
  if (kind === 'or') {
    if (Number.isNaN(value) || value < 0) return 'negligible'
    const v = value < 1 ? 1 / value : value
    return v >= 6.71 ? 'large' : v >= 3.47 ? 'medium' : v >= 1.68 ? 'small' : 'negligible'
  }
  const v = Math.abs(value)
  const [s, m, l] =
    kind === 'd' || kind === 'dz' ? [0.2, 0.5, 0.8] : kind === 'eta2' || kind === 'eps2' || kind === 'np2' ? [0.01, 0.06, 0.14] : kind === 'V' ? [0.1, 0.3, 0.5].map((x) => x / Math.sqrt(dfStar)) : [0.1, 0.3, 0.5]
  return v >= l! ? 'large' : v >= m! ? 'medium' : v >= s! ? 'small' : 'negligible'
}
export const effect = (kind: EffectKind, value: number, ci?: [number, number], dfStar = 1): Effect => ({ kind, value, size: effectSize(kind, value, dfStar), ...(ci ? { ci } : {}) })

/** Cohen's d met de gepoolde SD (ook als de toets Welch is: de effectgrootte hangt niet van de toets af). */
export function cohenD(a: number[], b: number[]): Effect | null {
  if (a.length < 2 || b.length < 2) return null
  const sp = Math.sqrt(((a.length - 1) * variance(a) + (b.length - 1) * variance(b)) / (a.length + b.length - 2))
  if (!(sp > 0)) return null
  return effect('d', (mean(a) - mean(b)) / sp)
}

/** Cohen's d_z bij paren: gemiddeld verschil gedeeld door de SD van de verschillen. */
export function cohenDz(diffs: number[]): Effect | null {
  if (diffs.length < 2) return null
  const s = Math.sqrt(variance(diffs))
  if (!(s > 0)) return null
  return effect('dz', mean(diffs) / s)
}

/** η² = SS tussen / SS totaal bij een one-way ANOVA. */
export function etaSquared(groups: number[][]): Effect | null {
  const used = groups.filter((g) => g.length)
  const all = used.flat()
  if (used.length < 2 || all.length < 3) return null
  const grand = mean(all)
  const ssT = all.reduce((s, x) => s + (x - grand) ** 2, 0)
  if (!(ssT > 0)) return null
  const ssB = used.reduce((s, g) => s + g.length * (mean(g) - grand) ** 2, 0)
  return effect('eta2', ssB / ssT)
}

/** ε² = H / (n − 1) bij Kruskal-Wallis (Tomczak en Tomczak, 2014). */
export const epsilonSquared = (H: number, n: number): Effect => effect('eps2', H / (n - 1))

/** Rangbiseriële correlatie bij Mann-Whitney: 2·U₁ / (n₁·n₂) − 1; positief als de eerste groep hoger ligt. */
export const rankBiserial = (U1: number, n1: number, n2: number): Effect => effect('rrb', (2 * U1) / (n1 * n2) - 1)

/** Rangbiseriële correlatie bij paren (Kerby, 2014): (W⁺ − W⁻) / (W⁺ + W⁻). */
export const rankBiserialPaired = (plus: number, minus: number): Effect => effect('rrb', plus + minus > 0 ? (plus - minus) / (plus + minus) : 0)

/** Correlatie met een 95%-BI via de Fisher-transformatie (zoals scipy.stats.pearsonr(...).confidence_interval()). */
export function correlationEffect(r: number, n: number, withCi = true): Effect {
  if (!withCi || n <= 3 || Math.abs(r) >= 1) return effect('r', r)
  const z = Math.atanh(r)
  const h = jStat.normal.inv(0.975, 0, 1) / Math.sqrt(n - 3)
  return effect('r', r, [Math.tanh(z - h), Math.tanh(z + h)])
}

/** Cramérs V bij een kruistabel, Cohens w bij één kolom tellingen. */
export function chiEffect(chi2: number, n: number, rows: number, cols: number): Effect {
  if (cols === 1) return effect('w', Math.sqrt(chi2 / n))
  const k = Math.min(rows, cols) - 1
  return effect('V', Math.sqrt(chi2 / (n * k)), undefined, k)
}

// ---- Betrouwbaarheidsintervallen ----

export const tQuantile = (df: number, level = 0.95) => jStat.studentt.inv(1 - (1 - level) / 2, df)

/** 95%-BI van een gemiddelde: x̄ ± t · s/√n. */
export function meanCi(v: number[], level = 0.95): [number, number] | null {
  if (v.length < 2) return null
  const h = tQuantile(v.length - 1, level) * Math.sqrt(variance(v) / v.length)
  return [mean(v) - h, mean(v) + h]
}

/** 95%-BI van het verschil van twee gemiddelden, Welch of gepoold, zoals de t-toets zelf. */
export function differenceCi(a: number[], b: number[], welch = true, level = 0.95): [number, number] | null {
  if (a.length < 2 || b.length < 2) return null
  const va = variance(a) / a.length
  const vb = variance(b) / b.length
  let se: number
  let df: number
  if (welch) {
    se = Math.sqrt(va + vb)
    df = (va + vb) ** 2 / (va ** 2 / (a.length - 1) + vb ** 2 / (b.length - 1))
  } else {
    df = a.length + b.length - 2
    se = Math.sqrt((((a.length - 1) * variance(a) + (b.length - 1) * variance(b)) / df) * (1 / a.length + 1 / b.length))
  }
  if (!(se > 0)) return null
  const d = mean(a) - mean(b)
  const h = tQuantile(df, level) * se
  return [d - h, d + h]
}

// ---- Meerdere toetsen ----

export type Correction = 'bonferroni' | 'holm'

/** Gecorrigeerde p-waarden, zoals statsmodels.stats.multitest.multipletests. */
export function adjustP(ps: number[], method: Correction): number[] {
  const m = ps.length
  if (method === 'bonferroni') return ps.map((p) => Math.min(1, p * m))
  // Holm: stapsgewijs; de gecorrigeerde waarde neemt nooit af in de volgorde van de p-waarden.
  const order = ps.map((p, i) => ({ p, i })).sort((a, b) => a.p - b.p)
  const out = new Array<number>(m)
  let run = 0
  order.forEach(({ p, i }, k) => {
    run = Math.max(run, Math.min(1, (m - k) * p))
    out[i] = run
  })
  return out
}

// ---- Power en steekproefgrootte ----

export type PowerDesign = 'two' | 'paired' | 'correlation'

/**
 * Power van een tweezijdige toets bij effectgrootte `es` (d, d_z of r) en n (per groep bij twee groepen).
 * t-toetsen met de niet-centrale t-verdeling, zoals statsmodels TTestIndPower en TTestPower; correlatie
 * met de Fisher-benadering.
 */
export function power(design: PowerDesign, es: number, n: number, alpha = 0.05): number | null {
  if (!(n >= 2) || !Number.isFinite(es) || !(alpha > 0 && alpha < 1)) return null
  if (design === 'correlation') {
    if (n <= 3 || Math.abs(es) >= 1) return null
    const z = Math.abs(Math.atanh(es)) * Math.sqrt(n - 3)
    const c = jStat.normal.inv(1 - alpha / 2, 0, 1)
    return 1 - jStat.normal.cdf(c - z, 0, 1) + jStat.normal.cdf(-c - z, 0, 1)
  }
  const df = design === 'two' ? 2 * n - 2 : n - 1
  if (df < 1) return null
  const ncp = design === 'two' ? Math.abs(es) * Math.sqrt(n / 2) : Math.abs(es) * Math.sqrt(n)
  const c = jStat.studentt.inv(1 - alpha / 2, df)
  return 1 - nctCdf(c, df, ncp) + nctCdf(-c, df, ncp)
}

/** Kleinste n (per groep bij twee groepen) voor de gewenste power; null als het boven de 100 000 uitkomt. */
export function sampleSize(design: PowerDesign, es: number, target = 0.8, alpha = 0.05): number | null {
  if (!(target > 0 && target < 1) || !es) return null
  let lo = design === 'correlation' ? 4 : 2
  if ((power(design, es, lo, alpha) ?? 0) >= target) return lo
  let hi = lo
  while ((power(design, es, hi, alpha) ?? 0) < target) {
    hi *= 2
    if (hi > 100000) return null
  }
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2)
    if ((power(design, es, mid, alpha) ?? 0) >= target) hi = mid
    else lo = mid
  }
  return hi
}

/**
 * Verdelingsfunctie van de niet-centrale t (algoritme AS 243, Lenth 1989), nauwkeuriger dan die van jStat.
 */
export function nctCdf(t: number, df: number, delta: number): number {
  if (t < 0) return 1 - nctCdf(-t, df, -delta)
  const errmax = 1e-12
  const itrmax = 2000
  const lambda = delta * delta
  const x = (t * t) / (t * t + df)
  let tnc: number
  if (x > 0) {
    let p = 0.5 * Math.exp(-0.5 * lambda)
    let q = Math.sqrt(2 / Math.PI) * p * delta
    let s = 0.5 - p
    if (s < 1e-7) s = -0.5 * Math.expm1(-0.5 * lambda)
    let a = 0.5
    const b = 0.5 * df
    const rxb = (1 - x) ** b
    const albeta = 0.5 * Math.log(Math.PI) + lnGamma(b) - lnGamma(0.5 + b)
    let xodd = jStat.ibeta(x, a, b)
    let godd = 2 * rxb * Math.exp(a * Math.log(x) - albeta)
    tnc = b * x
    let xeven = tnc < 1e-300 ? 0 : 1 - rxb
    let geven = tnc * rxb
    tnc = p * xodd + q * xeven
    for (let it = 1; it <= itrmax; it++) {
      a += 1
      xodd -= godd
      xeven -= geven
      godd *= (x * (a + b - 1)) / a
      geven *= (x * (a + b - 0.5)) / (a + 0.5)
      p *= lambda / (2 * it)
      q *= lambda / (2 * it + 1)
      s -= p
      tnc += p * xodd + q * xeven
      if (Math.abs(2 * s * (xodd - godd)) < errmax) break
    }
  } else tnc = 0
  tnc += jStat.normal.cdf(-delta, 0, 1)
  return Math.min(1, Math.max(0, tnc))
}

function lnGamma(z: number) {
  return jStat.gammaln(z)
}
