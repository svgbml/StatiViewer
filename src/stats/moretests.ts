import { jStat } from './dist'

/**
 * Meer toetsen en maten (v0.46.0, ADR 0038): verwachte verhoudingen, Hardy-Weinberg, de permutatietoets,
 * mediaan ± MAD, een onzekerheidsbudget en de resultaten van een hele klas samen.
 */

const sum = (v: number[]) => v.reduce((a, b) => a + b, 0)
const mean = (v: number[]) => sum(v) / v.length

/** ‘9:3:3:1’ of ‘1 : 2 : 1’ → [9, 3, 3, 1]; komma's als decimaalteken mogen. Geen geldige verhouding: null. */
export function parseRatio(s: string): number[] | null {
  const parts = s.split(':').map((p) => Number(p.trim().replace(',', '.')))
  return parts.length >= 2 && parts.every((v) => Number.isFinite(v) && v > 0) ? parts : null
}

export interface GoodnessResult {
  chi2: number
  df: number
  p: number
  n: number
  expected: number[]
  lowExpected: boolean
}

/** Chi-kwadraattoets op een verwachte verhouding (Mendel: 3:1, 9:3:3:1). df = k − 1. */
export function goodnessOfFit(observed: number[], ratio: number[]): GoodnessResult | null {
  const k = observed.length
  if (k < 2 || ratio.length !== k || observed.some((v) => !(v >= 0))) return null
  const n = sum(observed)
  if (!(n > 0)) return null
  const r = sum(ratio)
  const expected = ratio.map((v) => (n * v) / r)
  const chi2 = sum(observed.map((o, i) => (o - expected[i]!) ** 2 / expected[i]!))
  return { chi2, df: k - 1, p: 1 - jStat.chisquare.cdf(chi2, k - 1), n, expected, lowExpected: expected.some((e) => e < 5) }
}

/**
 * Hardy-Weinberg: genotypen AA, Aa, aa in die volgorde. De allelfrequentie p komt uit de data zelf, dus
 * kost één vrijheidsgraad extra: df = 3 − 1 − 1 = 1.
 */
export function hardyWeinberg(aa: number, ab: number, bb: number) {
  const n = aa + ab + bb
  if (!(n > 0) || [aa, ab, bb].some((v) => !(v >= 0))) return null
  const p = (2 * aa + ab) / (2 * n)
  const q = 1 - p
  if (p === 0 || q === 0) return null
  const expected = [p * p * n, 2 * p * q * n, q * q * n]
  const chi2 = sum([aa, ab, bb].map((o, i) => (o - expected[i]!) ** 2 / expected[i]!))
  return { chi2, df: 1, p: 1 - jStat.chisquare.cdf(chi2, 1), n, alleleP: p, expected, lowExpected: expected.some((e) => e < 5) }
}

/** Een vaste reeks pseudo-toevalsgetallen (mulberry32), zodat dezelfde data dezelfde p geeft. */
function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const lnChoose = (n: number, k: number) => jStat.gammaln(n + 1) - jStat.gammaln(k + 1) - jStat.gammaln(n - k + 1)

/**
 * Permutatietoets voor het verschil in gemiddelde van twee onafhankelijke groepen. Alle verdelingen van de
 * waarden over de groepen als dat er hoogstens 200 000 zijn, anders 20 000 willekeurige (met vast zaad).
 * Tweezijdig zoals SciPy: 2 · de kleinste eenzijdige p, hoogstens 1.
 */
export function permutationTest(a: number[], b: number[], maxExact = 200_000, resamples = 20_000) {
  const na = a.length
  const nb = b.length
  if (na < 2 || nb < 2) return null
  const all = [...a, ...b]
  const N = all.length
  const total = sum(all)
  const stat = (sa: number) => sa / na - (total - sa) / nb
  const observed = mean(a) - mean(b)
  const tol = 1e-12 * Math.max(1, Math.abs(observed))
  let less = 0
  let greater = 0
  let count = 0
  const exact = Math.exp(lnChoose(N, na)) <= maxExact
  if (exact) {
    // Alle deelverzamelingen van na indexen, als oplopende rij.
    const idx = Array.from({ length: na }, (_, i) => i)
    for (;;) {
      const s = stat(idx.reduce((t, i) => t + all[i]!, 0))
      if (s <= observed + tol) less++
      if (s >= observed - tol) greater++
      count++
      let i = na - 1
      while (i >= 0 && idx[i] === N - na + i) i--
      if (i < 0) break
      idx[i]!++
      for (let j = i + 1; j < na; j++) idx[j] = idx[j - 1]! + 1
    }
  } else {
    const r = rng(20_260_101)
    const pool = [...all]
    for (let k = 0; k < resamples; k++) {
      // Fisher-Yates, alleen de eerste na plaatsen.
      for (let i = 0; i < na; i++) {
        const j = i + Math.floor(r() * (N - i))
        ;[pool[i], pool[j]] = [pool[j]!, pool[i]!]
      }
      const s = stat(pool.slice(0, na).reduce((t, v) => t + v, 0))
      if (s <= observed + tol) less++
      if (s >= observed - tol) greater++
    }
    // Zoals SciPy: de waargenomen verdeling telt zelf mee.
    less++
    greater++
    count = resamples + 1
  }
  const p = Math.min(1, 2 * Math.min(less, greater) / count)
  return { diff: observed, p, exact, permutations: exact ? count : resamples, na, nb }
}

/** Geschaalde MAD: 1,4826 · mediaan(|x − mediaan|). Bij een normale verdeling gelijk aan de SD. */
export function mad(values: number[]) {
  if (values.length < 2) return null
  const med = (v: number[]) => {
    const s = [...v].sort((x, y) => x - y)
    const m = s.length >> 1
    return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2
  }
  const m = med(values)
  return 1.482602218505602 * med(values.map((v) => Math.abs(v - m)))
}

export interface BudgetRow {
  name: string
  x: number
  u: number
  /** Gevoeligheidscoëfficiënt ∂f/∂x. */
  c: number
  /** Bijdrage |c · u| aan de onzekerheid van de uitkomst. */
  contribution: number
  /** Aandeel in u², van 0 tot 1. */
  share: number
}

/**
 * Onzekerheidsbudget (GUM): u_c² = Σ (∂f/∂xᵢ · uᵢ)², met de afgeleiden numeriek bepaald. Per bron het aandeel
 * in u_c², gesorteerd van groot naar klein.
 */
export function uncertaintyBudget(f: (vals: Record<string, number>) => number | null, inputs: { name: string; x: number; u: number }[]) {
  const vals = Object.fromEntries(inputs.map((i) => [i.name, i.x]))
  const y = f(vals)
  if (y === null || !Number.isFinite(y)) return null
  const rows: BudgetRow[] = []
  for (const inp of inputs) {
    const h = Math.max(Math.abs(inp.x) * 1e-6, 1e-12)
    const up = f({ ...vals, [inp.name]: inp.x + h })
    const dn = f({ ...vals, [inp.name]: inp.x - h })
    if (up === null || dn === null) return null
    const c = (up - dn) / (2 * h)
    rows.push({ name: inp.name, x: inp.x, u: inp.u, c, contribution: Math.abs(c * inp.u), share: 0 })
  }
  const u2 = sum(rows.map((r) => r.contribution ** 2))
  rows.forEach((r) => (r.share = u2 > 0 ? r.contribution ** 2 / u2 : 0))
  rows.sort((a, b) => b.share - a.share)
  return { y, u: Math.sqrt(u2), rows }
}

/**
 * De resultaten van een hele klas samen (ISO 5725-2). Elke groep heeft een of meer metingen.
 * - Gemiddelde over de groepen met een 95%-interval uit de spreiding van de groepsgemiddelden.
 * - Met herhalingen ook de herhaalbaarheid s_r (binnen groepen), de spreiding tussen groepen s_L en de
 *   reproduceerbaarheid s_R = √(s_r² + s_L²), plus een one-way ANOVA.
 */
export function classResults(groups: number[][]) {
  const g = groups.filter((v) => v.length > 0)
  const k = g.length
  if (k < 2) return null
  const means = g.map(mean)
  const grand = mean(means)
  const sdMeans = Math.sqrt(sum(means.map((m) => (m - grand) ** 2)) / (k - 1))
  const t = jStat.studentt.inv(0.975, k - 1)
  const se = sdMeans / Math.sqrt(k)
  const base = { k, n: sum(g.map((v) => v.length)), means, grand, sdMeans, ci: [grand - t * se, grand + t * se] as [number, number] }
  const N = base.n
  if (N - k < 1) return { ...base, anova: null }
  const all = mean(g.flat())
  const ssb = sum(g.map((v, i) => v.length * (means[i]! - all) ** 2))
  const ssw = sum(g.map((v, i) => sum(v.map((x) => (x - means[i]!) ** 2))))
  const msb = ssb / (k - 1)
  const msw = ssw / (N - k)
  const F = msw > 0 ? msb / msw : Infinity
  const p = msw > 0 ? 1 - jStat.centralF.cdf(F, k - 1, N - k) : 0
  // n₀ voor ongelijke groepen (ISO 5725-2, 7.4.5).
  const n0 = (N - sum(g.map((v) => v.length ** 2)) / N) / (k - 1)
  const sr = Math.sqrt(msw)
  const sL = Math.sqrt(Math.max(0, (msb - msw) / n0))
  return { ...base, anova: { F, p, df1: k - 1, df2: N - k, sr, sL, sR: Math.sqrt(sr * sr + sL * sL), n0 } }
}
