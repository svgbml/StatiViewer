import { type Dataset, parseNumber } from '../data/dataset'
import { quantityOf } from '../data/quantity'
import { elapsed, isTimeColumn } from '../data/time'
import { fitTrend } from './fit'
import { levenbergMarquardt } from './nonlinear'
import { regression, type SeriesRef, series } from './stats'

/**
 * Eiwitten en enzymen (v0.43.0, ADR 0035): linearisaties naast Michaelis-Menten, het type remming,
 * binding (Kd en Bmax), Arrhenius, beginsnelheden van een kinetische meting, enzymactiviteit en een
 * zuiveringstabel. De fits zijn nagerekend met SciPy (enzyme.test.ts).
 */

const R = 8.314462618 // J/(mol·K)

// ---- Linearisaties (Lineweaver-Burk staat in series.ts) ----

export interface Linearised {
  vmax: number
  km: number
  r2: number
  n: number
}

function linearised(s: number[], v: number[], tx: (s: number, v: number) => number, ty: (s: number, v: number) => number, out: (slope: number, intercept: number) => [number, number]): Linearised | null {
  const keep = s.map((x, i) => x > 0 && v[i]! > 0)
  const xs = s.flatMap((x, i) => (keep[i] ? [tx(x, v[i]!)] : []))
  const ys = s.flatMap((x, i) => (keep[i] ? [ty(x, v[i]!)] : []))
  const r = xs.length >= 3 ? regression(xs, ys) : null
  if (!r) return null
  const [vmax, km] = out(r.slope, r.intercept)
  return Number.isFinite(vmax) && Number.isFinite(km) && vmax > 0 ? { vmax, km, r2: r.r2, n: xs.length } : null
}

/** Hanes-Woolf: [S]/v tegen [S]; helling 1/Vmax, snijpunt Km/Vmax. Het minst gevoelig voor ruis van de drie. */
export const hanes = (s: number[], v: number[]) => linearised(s, v, (x) => x, (x, y) => x / y, (a, b) => [1 / a, b / a])
/** Eadie-Hofstee: v tegen v/[S]; helling −Km, snijpunt Vmax. */
export const eadieHofstee = (s: number[], v: number[]) => linearised(s, v, (x, y) => y / x, (_, y) => y, (a, b) => [b, -a])

/** De punten van een linearisatie, om als dataset te tekenen. */
export function linearisedPoints(s: number[], v: number[]) {
  return s.flatMap((x, i) => (x > 0 && v[i]! > 0 ? [{ s: x, v: v[i]!, invS: 1 / x, invV: 1 / v[i]!, sOverV: x / v[i]!, vOverS: v[i]! / x }] : []))
}

// ---- Type remming ----

export type InhibitionModel = 'competitive' | 'noncompetitive' | 'uncompetitive' | 'mixed'
export const INHIBITION_MODELS: InhibitionModel[] = ['competitive', 'noncompetitive', 'uncompetitive', 'mixed']

export interface InhibitionFit {
  model: InhibitionModel
  vmax: number
  km: number
  ki: number
  /** Alleen bij gemengde remming: Ki van het ES-complex is α·Ki. */
  alpha: number | null
  ss: number
  aicc: number
  /** Akaike-gewicht: hoe waarschijnlijk dit het beste model van de vier is. */
  weight: number
}

const rate = (m: InhibitionModel, vmax: number, km: number, ki: number, alpha: number, s: number, i: number) => {
  switch (m) {
    case 'competitive':
      return (vmax * s) / (km * (1 + i / ki) + s)
    case 'noncompetitive':
      return (vmax * s) / ((km + s) * (1 + i / ki))
    case 'uncompetitive':
      return (vmax * s) / (km + s * (1 + i / ki))
    case 'mixed':
      return (vmax * s) / (km * (1 + i / ki) + s * (1 + i / (alpha * ki)))
  }
}

/**
 * Past de vier modellen tegelijk op alle reeksen (globaal, gedeelde Vmax, Km en Ki), zoals GraphPad
 * Prism dat doet, en kiest met AICc. Km, Ki en α worden als logaritme geschat, zodat ze positief blijven.
 */
export function inhibition(points: { s: number; i: number; v: number }[]): InhibitionFit[] | null {
  const pts = points.filter((p) => p.s > 0 && p.i >= 0 && Number.isFinite(p.v))
  const levels = new Set(pts.map((p) => p.i))
  if (!levels.has(0) || levels.size < 2 || pts.length < 6) return null
  const n = pts.length
  const idx = pts.map((_, k) => k)
  const y = pts.map((p) => p.v)
  const base = fitTrend(pts.filter((p) => p.i === 0).map((p) => p.s), pts.filter((p) => p.i === 0).map((p) => p.v), { type: 'michaelisMenten', degree: 2, period: 2, origin: false })
  const v0 = base?.coef[0] ?? Math.max(...y)
  const km0 = base?.coef[1] ?? pts.reduce((a, p) => a + p.s, 0) / n
  const iMax = Math.max(...levels)
  const fits: Omit<InhibitionFit, 'weight'>[] = []
  for (const model of INHIBITION_MODELS) {
    const k = model === 'mixed' ? 4 : 3
    if (n <= k + 1) continue
    const f = (p: number[], j: number) => rate(model, p[0]!, Math.exp(p[1]!), Math.exp(p[2]!), Math.exp(p[3] ?? 0), pts[j]!.s, pts[j]!.i)
    let best: { p: number[]; ss: number } | null = null
    for (const ki of [iMax, iMax / 4, iMax * 4])
      for (const a of model === 'mixed' ? [1, 0.2, 5] : [0]) {
        const p0 = [v0, Math.log(km0), Math.log(ki), ...(model === 'mixed' ? [Math.log(a)] : [])]
        const r = levenbergMarquardt(f, idx, y, p0)
        if (r && Number.isFinite(r.ss) && (!best || r.ss < best.ss - 1e-12 * best.ss)) best = r
      }
    if (!best || !(best.p[0]! > 0)) continue
    const ss = Math.max(best.ss, 1e-300)
    const aicc = n * Math.log(ss / n) + 2 * k + (2 * k * (k + 1)) / (n - k - 1)
    fits.push({ model, vmax: best.p[0]!, km: Math.exp(best.p[1]!), ki: Math.exp(best.p[2]!), alpha: model === 'mixed' ? Math.exp(best.p[3]!) : null, ss, aicc })
  }
  if (!fits.length) return null
  const min = Math.min(...fits.map((x) => x.aicc))
  const w = fits.map((x) => Math.exp(-(x.aicc - min) / 2))
  const sum = w.reduce((a, b) => a + b, 0)
  return fits.map((x, j) => ({ ...x, weight: w[j]! / sum })).sort((a, b) => a.aicc - b.aicc)
}

const INHIBITOR = /remmer|inhibit|^\[?I\]?(\s|\(|$)/i
const ZERO = /zonder|without|geen|controle|control|blanco/i

/**
 * De metingen met en zonder remmer uit een dataset. Twee vormen:
 * - lang: een kolom met de remmerconcentratie per rij (naam met ‘remmer’, ‘inhibitor’ of [I]);
 * - breed: een snelheidskolom per remmerconcentratie, met het getal in de naam (‘v (3 mM)’), of ‘zonder’ voor 0.
 */
export function inhibitionData(ds: Dataset, x: SeriesRef, y: SeriesRef): { points: { s: number; i: number; v: number }[]; form: 'long' | 'wide'; column: string } | null {
  if (!('column' in x)) return null
  const xs = series(ds, x)
  const yCol = 'column' in y ? y.column : -1
  const long = ds.columns.findIndex((c, j) => j !== x.column && j !== yCol && c.kind === 'number' && !c.group && INHIBITOR.test(c.name.trim()))
  if (long >= 0 && yCol >= 0) {
    const ys = series(ds, y)
    const points = ds.rows.flatMap((r, k) => {
      const i = parseNumber(r[long] ?? '')
      return xs[k] !== null && ys[k] !== null && i !== null ? [{ s: xs[k]!, i, v: ys[k]! }] : []
    })
    return { points, form: 'long', column: ds.columns[long]!.name }
  }
  const wide = ds.columns.flatMap((c, j) => {
    if (j === x.column || c.kind !== 'number' || (quantityOf(c) !== 'rate' && !/^v(\s|[(_\d]|$)/i.test(c.name.trim()))) return []
    // Bij ‘v (3 mM)’ staat het getal in wat de site als eenheid leest.
    const m = `${c.name} ${c.unit}`.match(/(\d+(?:[.,]\d+)?)/)
    const level = m ? Number(m[1]!.replace(',', '.')) : ZERO.test(c.name) ? 0 : null
    return level === null ? [] : [{ j, level }]
  })
  if (wide.length < 2 || !wide.some((w) => w.level === 0)) return null
  const points = wide.flatMap((w) => ds.rows.flatMap((r, k) => {
    const v = parseNumber(r[w.j] ?? '')
    return xs[k] !== null && v !== null ? [{ s: xs[k]!, i: w.level, v }] : []
  }))
  return { points, form: 'wide', column: '' }
}

// ---- Binding ----

/**
 * Specifieke binding aan één soort plaats: B = Bmax·L / (Kd + L), dezelfde vorm als Michaelis-Menten.
 * De Scatchard-plot (B/L tegen B) staat ernaast ter vergelijking.
 */
export function binding(l: number[], b: number[]) {
  const fit = fitTrend(l, b, { type: 'michaelisMenten', degree: 2, period: 2, origin: false })
  if (!fit) return null
  const keep = l.map((x, i) => x > 0 && b[i]! > 0)
  const sx = b.filter((_, i) => keep[i])
  const sy = l.flatMap((x, i) => (keep[i] ? [b[i]! / x] : []))
  const s = sx.length >= 3 ? regression(sx, sy) : null
  return {
    bmax: fit.coef[0]!,
    kd: fit.coef[1]!,
    r2: fit.r2,
    n: fit.n,
    scatchard: s && s.slope < 0 ? { kd: -1 / s.slope, bmax: -s.intercept / s.slope, r2: s.r2 } : null,
    /** Bij de hoogste concentratie: welk deel van Bmax is bereikt. Onder 80 % is Bmax onzeker. */
    saturation: Math.max(...b) / fit.coef[0]!,
  }
}

// ---- Arrhenius ----

/** ln k tegen 1/T: Ea = −helling·R. Temperatuur in °C (of in K als `kelvin`). */
export function arrhenius(t: number[], k: number[], kelvin = false) {
  const keep = t.map((x, i) => k[i]! > 0 && (kelvin ? x : x + 273.15) > 0)
  const xs = t.flatMap((x, i) => (keep[i] ? [1 / (kelvin ? x : x + 273.15)] : []))
  const ys = k.flatMap((v, i) => (keep[i] ? [Math.log(v)] : []))
  const r = xs.length >= 3 ? regression(xs, ys) : null
  if (!r) return null
  const ea = (-r.slope * R) / 1000
  const meanT = xs.length / xs.reduce((a, b) => a + b, 0)
  return {
    /** Activeringsenergie in kJ/mol. */
    ea,
    a: Math.exp(r.intercept),
    r2: r.r2,
    n: xs.length,
    /** Q10 rond de gemiddelde temperatuur: hoeveel keer sneller bij 10 °C warmer. */
    q10: Math.exp((10 * ea * 1000) / (R * meanT * meanT)),
    points: xs.map((x, i) => ({ invT: x, lnK: ys[i]! })),
  }
}

// ---- Beginsnelheid per put ----

export type RateMethod = 'first' | 'steepest'

/**
 * De beginsnelheid van één kinetische meting: de helling over de eerste n punten, of over de n
 * opeenvolgende punten met de steilste helling (na een aanloopfase). Lege cellen tellen niet mee.
 */
export function initialRate(t: (number | null)[], a: (number | null)[], points: number, method: RateMethod = 'first') {
  const pts = t.flatMap((x, i) => (x !== null && a[i] !== null && a[i] !== undefined ? [{ t: x, a: a[i]! }] : [])).sort((p, q) => p.t - q.t)
  const n = Math.max(2, Math.round(points))
  if (pts.length < n) return null
  let best: { slope: number; r2: number; from: number } | null = null
  const starts = method === 'first' ? [0] : Array.from({ length: pts.length - n + 1 }, (_, i) => i)
  for (const from of starts) {
    const w = pts.slice(from, from + n)
    const r = regression(w.map((p) => p.t), w.map((p) => p.a))
    if (!r) continue
    // Bij een gelijke helling wint het vroegste stuk.
    if (!best || Math.abs(r.slope) > Math.abs(best.slope) * (1 + 1e-9)) best = { slope: r.slope, r2: r.r2, from }
  }
  return best ? { ...best, t0: pts[best.from]!.t, t1: pts[best.from + n - 1]!.t, n } : null
}

/**
 * Een kinetische platereadermeting: de eerste kolom is de tijd (getallen of kloktijden), de andere
 * kolommen zijn putten. Kloktijden worden minuten sinds de eerste meting. Minstens drie putten.
 */
export function kineticPlate(ds: Dataset) {
  const first = ds.columns[0]
  if (!first || first.group) return null
  const cells = ds.rows.map((r) => r[0] ?? '')
  let time: (number | null)[]
  let unit: string
  if (first.kind === 'number' && quantityOf(first) === 'time') {
    time = cells.map(parseNumber)
    unit = first.unit
  } else if (isTimeColumn(cells)) {
    time = elapsed(cells, 'min')
    unit = 'min'
  } else return null
  const wells = ds.columns.flatMap((c, j) => (j > 0 && c.kind === 'number' ? [{ j, name: c.name, unit: c.unit }] : []))
  return wells.length >= 3 && time.filter((v) => v !== null).length >= 3 ? { time, unit, wells } : null
}

/** De beginsnelheid van elke put, met dezelfde instelling voor de hele plaat. */
export function plateRates(ds: Dataset, points: number, method: RateMethod) {
  const k = kineticPlate(ds)
  if (!k) return null
  return k.wells.map((w) => ({ name: w.name, unit: w.unit, r: initialRate(k.time, ds.rows.map((r) => parseNumber(r[w.j] ?? '')), points, method) }))
}

// ---- Enzymactiviteit ----

/**
 * Activiteit uit de verandering in absorbantie: ΔA/min / (ε·l) is de concentratieverandering in mM per
 * minuut (= µmol/mL/min). Maal het volume in de cuvet, gedeeld door het volume enzym, maal de
 * verdunning: U per mL enzymoplossing. 1 U = 1 µmol substraat per minuut.
 */
export function enzymeActivity(o: { dA: number; blank?: number; epsilon: number; path: number; total: number; enzyme: number; dilution?: number; protein?: number | null }) {
  if (!(o.epsilon > 0) || !(o.path > 0) || !(o.total > 0) || !(o.enzyme > 0) || o.enzyme > o.total) return null
  const dA = Math.abs(o.dA - (o.blank ?? 0))
  const perMl = ((dA * o.total) / (o.epsilon * o.path * o.enzyme)) * (o.dilution ?? 1)
  return {
    /** µmol/min in de cuvet. */
    inCuvette: (dA * o.total) / (o.epsilon * o.path),
    perMl,
    perMg: o.protein && o.protein > 0 ? perMl / o.protein : null,
  }
}

// ---- Zuiveringstabel ----

export interface PurificationStep {
  name: string
  /** Volume in mL. */
  volume: number
  /** Eiwit in mg/mL. */
  protein: number
  /** Activiteit in U/mL. */
  activity: number
}

/** Per stap totaal eiwit, totale activiteit, specifieke activiteit, opbrengst en zuiveringsfactor ten opzichte van de eerste stap. */
export function purification(steps: PurificationStep[]) {
  const ok = steps.filter((s) => s.volume > 0 && s.protein > 0 && s.activity >= 0)
  if (!ok.length) return null
  const first = ok[0]!
  const totalP0 = first.volume * first.protein
  const totalA0 = first.volume * first.activity
  const spec0 = totalA0 / totalP0
  return ok.map((s) => {
    const totalProtein = s.volume * s.protein
    const totalActivity = s.volume * s.activity
    const specific = totalActivity / totalProtein
    return { name: s.name, totalProtein, totalActivity, specific, yield: totalA0 > 0 ? (totalActivity / totalA0) * 100 : null, fold: spec0 > 0 ? specific / spec0 : null }
  })
}
