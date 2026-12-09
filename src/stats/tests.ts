import jStatModule from 'jstat'

// jStat levert de kansverdelingen (t, F, chi-kwadraat); de toetsgrootheden rekenen we zelf.
const { jStat } = jStatModule as unknown as { jStat: JStat }

interface JStat {
  studentt: { cdf(x: number, df: number): number; inv(p: number, df: number): number }
  centralF: { cdf(x: number, df1: number, df2: number): number }
  chisquare: { cdf(x: number, df: number): number }
}

function mean(v: number[]) {
  return v.reduce((s, x) => s + x, 0) / v.length
}
function variance(v: number[]) {
  const m = mean(v)
  return v.reduce((s, x) => s + (x - m) ** 2, 0) / (v.length - 1)
}

/** Tweezijdige p-waarde bij een t-waarde. */
function pFromT(t: number, df: number) {
  return 2 * (1 - jStat.studentt.cdf(Math.abs(t), df))
}

export interface TResult {
  t: number
  df: number
  p: number
  /** Verschil van de gemiddelden (eerste min tweede). */
  difference: number
}

/** t-toets voor twee onafhankelijke groepen; standaard Welch (geen gelijke varianties aangenomen). */
export function tTestIndependent(a: number[], b: number[], welch = true): TResult | null {
  if (a.length < 2 || b.length < 2) return null
  const va = variance(a) / a.length
  const vb = variance(b) / b.length
  const difference = mean(a) - mean(b)
  let se: number
  let df: number
  if (welch) {
    se = Math.sqrt(va + vb)
    df = (va + vb) ** 2 / (va ** 2 / (a.length - 1) + vb ** 2 / (b.length - 1))
  } else {
    df = a.length + b.length - 2
    const pooled = ((a.length - 1) * variance(a) + (b.length - 1) * variance(b)) / df
    se = Math.sqrt(pooled * (1 / a.length + 1 / b.length))
  }
  if (!(se > 0)) return null
  const t = difference / se
  return { t, df, p: pFromT(t, df), difference }
}

/** Gepaarde t-toets op paren (zelfde rij). */
export function tTestPaired(a: number[], b: number[]): TResult | null {
  const d = a.map((x, i) => x - b[i]!)
  if (d.length < 2) return null
  const se = Math.sqrt(variance(d) / d.length)
  if (!(se > 0)) return null
  const t = mean(d) / se
  const df = d.length - 1
  return { t, df, p: pFromT(t, df), difference: mean(d) }
}

export interface AnovaResult {
  F: number
  dfBetween: number
  dfWithin: number
  p: number
}

export function anova(groups: number[][]): AnovaResult | null {
  const used = groups.filter((g) => g.length > 0)
  const n = used.reduce((s, g) => s + g.length, 0)
  const k = used.length
  if (k < 2 || n - k < 1) return null
  const grand = used.reduce((s, g) => s + g.reduce((t, x) => t + x, 0), 0) / n
  const ssBetween = used.reduce((s, g) => s + g.length * (mean(g) - grand) ** 2, 0)
  const ssWithin = used.reduce((s, g) => s + g.reduce((t, x) => t + (x - mean(g)) ** 2, 0), 0)
  const dfBetween = k - 1
  const dfWithin = n - k
  if (!(ssWithin > 0)) return null
  const F = ssBetween / dfBetween / (ssWithin / dfWithin)
  return { F, dfBetween, dfWithin, p: 1 - jStat.centralF.cdf(F, dfBetween, dfWithin) }
}

export interface ChiResult {
  chi2: number
  df: number
  p: number
  /** Een of meer verwachte aantallen onder 5: de toets is dan minder betrouwbaar. */
  lowExpected: boolean
}

/**
 * Chi-kwadraattoets. Met één kolom: tegen een gelijke verdeling over de rijen.
 * Met meer kolommen: onafhankelijkheid in een kruistabel, zonder Yates-correctie.
 */
export function chiSquare(table: number[][]): ChiResult | null {
  const rows = table.length
  const cols = table[0]?.length ?? 0
  if (rows < 2 || cols < 1 || table.some((r) => r.length !== cols || r.some((v) => v < 0))) return null
  const total = table.reduce((s, r) => s + r.reduce((t, v) => t + v, 0), 0)
  if (!(total > 0)) return null
  let chi2 = 0
  let lowExpected = false
  let df: number
  if (cols === 1) {
    const expected = total / rows
    for (const r of table) chi2 += (r[0]! - expected) ** 2 / expected
    lowExpected = expected < 5
    df = rows - 1
  } else {
    const rowSums = table.map((r) => r.reduce((t, v) => t + v, 0))
    const colSums = Array.from({ length: cols }, (_, j) => table.reduce((s, r) => s + r[j]!, 0))
    if (rowSums.some((s) => s === 0) || colSums.some((s) => s === 0)) return null
    table.forEach((r, i) =>
      r.forEach((v, j) => {
        const expected = (rowSums[i]! * colSums[j]!) / total
        if (expected < 5) lowExpected = true
        chi2 += (v - expected) ** 2 / expected
      }),
    )
    df = (rows - 1) * (cols - 1)
  }
  return { chi2, df, p: 1 - jStat.chisquare.cdf(chi2, df), lowExpected }
}

/** De t-waarde voor een tweezijdig 95%-betrouwbaarheidsinterval. */
export function tCritical(df: number) {
  return jStat.studentt.inv(0.975, df)
}

export function stars(p: number) {
  return p < 0.001 ? '***' : p < 0.01 ? '**' : p < 0.05 ? '*' : 'ns'
}
