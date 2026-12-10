import { jStat } from '../stats/dist'
import { regression } from '../stats/stats'
import { tTestIndependent } from '../stats/tests'

/**
 * Leren door te doen (v0.54.0, ADR 0046): de rekenkant van de drie oefeningen. De onderdelen tonen
 * alleen wat hier uitkomt, en de uitkomsten komen uit dezelfde functies als de rest van de site.
 */

// ---------- Punten verslepen (188) ----------

export interface Pt {
  x: number
  y: number
}

/** Een standaardreeks met wat ruis: de beginstand van de oefening. */
export const START_POINTS: Pt[] = [
  { x: 1, y: 2.1 },
  { x: 2, y: 3.9 },
  { x: 3, y: 6.2 },
  { x: 4, y: 7.8 },
  { x: 5, y: 10.3 },
  { x: 6, y: 11.7 },
  { x: 7, y: 14.2 },
  { x: 8, y: 15.9 },
]

/** Helling, snijpunt, R² en de p-waarde van de helling (t-toets op helling = 0, df = n − 2). */
export function lineStats(points: Pt[]) {
  const fit = regression(
    points.map((p) => p.x),
    points.map((p) => p.y),
  )
  if (!fit) return null
  const df = points.length - 2
  const t = fit.slopeSe && fit.slopeSe > 0 ? fit.slope / fit.slopeSe : fit.slope === 0 ? 0 : Infinity
  const p = Number.isFinite(t) ? Math.min(1, 2 * (1 - jStat.studentt.cdf(Math.abs(t), df))) : 0
  return { slope: fit.slope, intercept: fit.intercept, r2: fit.r2, t, df, p }
}

// ---------- Fouten zoeken (190) ----------

/** Een plek in de slechte grafiek waar de student op kan wijzen. */
export interface Spot {
  id: 'title' | 'yTitle' | 'yScale' | 'bars' | 'legend' | 'xAxis'
  /** Staat hier een fout? */
  wrong: boolean
}

export const SPOTS: Spot[] = [
  { id: 'title', wrong: true },
  { id: 'yTitle', wrong: true },
  { id: 'yScale', wrong: true },
  { id: 'bars', wrong: true },
  { id: 'legend', wrong: true },
  { id: 'xAxis', wrong: false },
]

/** De staven van de slechte grafiek: gemiddelden van tien planten (PlantGrowth uit R). */
export const BAD_BARS = [
  { name: 'ctrl', mean: 5.032, color: '#E11D48' },
  { name: 'trt1', mean: 4.661, color: '#16A34A' },
  { name: 'trt2', mean: 5.526, color: '#F59E0B' },
]
/** De y-as begint niet bij nul: zo lijkt het verschil van 19 % tussen trt1 en trt2 ruim zes keer zo groot. */
export const BAD_Y_FROM = 4.5
export const BAD_Y_TO = 5.6

export function score(found: Set<Spot['id']>) {
  const wrong = SPOTS.filter((s) => s.wrong)
  return { found: wrong.filter((s) => found.has(s.id)).length, total: wrong.length }
}

// ---------- Een p-waarde opbouwen (192) ----------

/** PlantGrowth uit R: gewicht (g) van tien planten zonder en met behandeling 2. */
export const P_GROUPS = {
  a: [4.17, 5.58, 5.18, 6.11, 4.5, 4.61, 5.17, 4.53, 5.33, 5.14],
  b: [6.31, 5.12, 5.54, 5.5, 5.37, 5.29, 4.92, 6.15, 5.8, 5.26],
}

const mean = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length
const variance = (v: number[]) => {
  const m = mean(v)
  return v.reduce((s, x) => s + (x - m) ** 2, 0) / (v.length - 1)
}

/**
 * De stappen van de t-toets volgens Welch, met groep b verschoven over `shift` (de schuif in de
 * oefening): verschil, standaardfout, t, vrijheidsgraden en p.
 */
export function pSteps(a: number[], b0: number[], shift = 0) {
  const b = b0.map((x) => x + shift)
  const diff = mean(b) - mean(a)
  const va = variance(a) / a.length
  const vb = variance(b) / b.length
  const se = Math.sqrt(va + vb)
  const t = diff / se
  const df = (va + vb) ** 2 / (va ** 2 / (a.length - 1) + vb ** 2 / (b.length - 1))
  const p = Math.min(1, 2 * (1 - jStat.studentt.cdf(Math.abs(t), df)))
  // Ter controle: de toets van de site geeft dezelfde t en p.
  const check = tTestIndependent(b, a, true)
  return { meanA: mean(a), meanB: mean(b), sdA: Math.sqrt(variance(a)), sdB: Math.sqrt(variance(b)), nA: a.length, nB: b.length, diff, se, t, df, p, siteP: check?.p ?? null }
}

/** Punten van de t-verdeling voor de tekening: dichtheid van −4 tot 4. */
export function tCurve(df: number, from = -4.5, to = 4.5, steps = 120) {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const x = from + ((to - from) * i) / steps
    return { x, y: jStat.studentt.pdf(x, df) }
  })
}
