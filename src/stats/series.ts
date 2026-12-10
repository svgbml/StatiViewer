import type { Dataset } from '../data/dataset'
import { isGrowthCurve, refQuantity } from '../data/quantity'
import type { TrendType } from './fit'
import { regression } from './stats'

/**
 * Soorten meetreeksen die de site herkent aan de grootheden van x en y, met de berekening die erbij hoort
 * (ADR 0014). Een standaardreeks en een groeicurve hebben al een eigen kaart.
 */
export type SeriesKind = 'dilution' | 'doseResponse' | 'kinetics' | 'enzyme' | 'binding' | 'addition' | 'methods' | 'titration' | 'spectrum' | 'temperature' | 'ladder'
export const SERIES_KINDS: SeriesKind[] = ['dilution', 'doseResponse', 'kinetics', 'enzyme', 'binding', 'addition', 'methods', 'titration', 'spectrum', 'temperature', 'ladder']

export function detectSeries(ds: Dataset, x: string | null | undefined, y: string | null | undefined): SeriesKind | null {
  const qx = refQuantity(ds, x)
  const qy = refQuantity(ds, y)
  // Standaardadditie: de naam van x zegt het; bij een pH op y is het een titratie.
  const xCol = x ? ds.columns.find((c) => c.id === x.slice(2)) : undefined
  const volumeUnit = /^[mµu]?l$/i.test(xCol?.unit.trim() ?? '')
  if (xCol && /standaardadditie|standard addition|toegevoegd|added|spike/i.test(xCol.name) && qy !== 'ph' && !volumeUnit) return 'addition'
  // Twee methoden die hetzelfde meten: zelfde grootheid en eenheid, of ‘methode’/‘referentie’ in beide namen (v0.45.0).
  const yCol = y ? ds.columns.find((c) => (y.startsWith('g:') ? c.group === y.slice(2) : c.id === y.slice(2))) : undefined
  const method = /method|referentie|reference/i
  if (xCol && yCol && ((qx !== null && qx === qy && qx !== 'time' && qx !== 'label' && xCol.unit.trim() !== '' && xCol.unit.trim().toLowerCase() === yCol.unit.trim().toLowerCase()) || (method.test(xCol.name) && method.test(yCol.name)))) return 'methods'
  if ((qx === 'distance' && qy === 'size') || (qx === 'size' && qy === 'distance')) return 'ladder'
  if (qx === 'dilution') return 'dilution'
  if (qx === 'volume' && qy === 'ph') return 'titration'
  if (qx === 'wavelength') return 'spectrum'
  if (qx === 'temperature') return 'temperature'
  if (qx === 'concentration' && qy === 'rate') return 'enzyme'
  // Binding: de naam van y zegt het (gebonden, bound), want de grootheid is vaak een signaal of een massa.
  const yName = y ? ds.columns.find((c) => (y.startsWith('g:') ? c.group === y.slice(2) : c.id === y.slice(2)))?.name ?? '' : ''
  if ((qx === 'concentration' || /ligand/i.test(ds.columns.find((c) => c.id === x?.slice(2))?.name ?? '')) && /gebonden|bound|binding|^B(\s|\(|$)/i.test(yName)) return 'binding'
  if (qx === 'dose' || (qx === 'concentration' && qy === 'percentage')) return 'doseResponse'
  if (qx === 'time' && (qy === 'concentration' || qy === 'absorbance')) return 'kinetics'
  return null
}

const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length
function sd(v: number[]) {
  if (v.length < 2) return null
  const m = mean(v)
  return Math.sqrt(v.reduce((a, x) => a + (x - m) ** 2, 0) / (v.length - 1))
}

// ---------- Verdunningsreeks ----------

export interface DilutionResult {
  /** Per punt: verdunningsfactor (≥ 1), gemeten waarde en de waarde in het onverdunde monster. */
  rows: { factor: number; y: number; original: number; used: boolean }[]
  mean: number | null
  sd: number | null
  n: number
  /** Helling van log(gemeten) tegen log(1/factor); 1 betekent evenredig met de verdunning. */
  slope: number | null
  r2: number | null
  /** Tellingen (kolonies): alleen platen met 30 tot 300 tellen mee. */
  counts: boolean
}

/**
 * Een factor wordt geschreven als 10, 100 (verdund 10×) of als 0,1, 10⁻² (de fractie). Kleiner dan 1 is een fractie.
 * Bij tellingen gelden alleen platen met 30 tot 300 kolonies (de gebruikelijke telbare grenzen).
 */
export function dilution(x: number[], y: number[], counts = false): DilutionResult | null {
  const rows = x.flatMap((v, i) => {
    if (!(v > 0)) return []
    const factor = v < 1 ? 1 / v : v
    const val = y[i]!
    return [{ factor, y: val, original: val * factor, used: counts ? val >= 30 && val <= 300 : val > 0 }]
  })
  if (rows.length < 1) return null
  const used = rows.filter((r) => r.used).map((r) => r.original)
  const logs = rows.filter((r) => r.y > 0)
  const reg = logs.length >= 2 ? regression(logs.map((r) => Math.log10(1 / r.factor)), logs.map((r) => Math.log10(r.y))) : null
  return { rows, mean: used.length ? mean(used) : null, sd: sd(used), n: used.length, slope: reg?.slope ?? null, r2: reg?.r2 ?? null, counts }
}

// ---------- Kinetiek: orde bepalen ----------

export interface KineticsFit {
  order: 0 | 1 | 2
  /** Snelheidsconstante k (positief bij afname). */
  k: number
  /** Beginwaarde uit de fit. */
  a0: number
  r2: number
  halfLife: number | null
}

/** Nulde orde: [A] tegen t; eerste: ln[A] tegen t; tweede: 1/[A] tegen t. De beste R² wint (ADR 0014). */
export function kinetics(t: number[], a: number[]): { fits: KineticsFit[]; best: KineticsFit } | null {
  const fits: KineticsFit[] = []
  const zero = regression(t, a)
  if (zero) fits.push({ order: 0, k: -zero.slope, a0: zero.intercept, r2: zero.r2, halfLife: zero.slope < 0 ? zero.intercept / (2 * -zero.slope) : null })
  const pos = a.map((v, i) => [t[i]!, v] as const).filter(([, v]) => v > 0)
  if (pos.length >= 2) {
    const first = regression(pos.map((p) => p[0]), pos.map((p) => Math.log(p[1])))
    if (first) fits.push({ order: 1, k: -first.slope, a0: Math.exp(first.intercept), r2: first.r2, halfLife: first.slope < 0 ? Math.LN2 / -first.slope : null })
    const second = regression(pos.map((p) => p[0]), pos.map((p) => 1 / p[1]))
    if (second) fits.push({ order: 2, k: second.slope, a0: 1 / second.intercept, r2: second.r2, halfLife: second.slope > 0 && second.intercept > 0 ? second.intercept / second.slope : null })
  }
  if (!fits.length) return null
  const best = fits.reduce((b, f) => (f.r2 > b.r2 ? f : b))
  return { fits, best }
}

// ---------- Enzymkinetiek: Lineweaver-Burk ter vergelijking ----------

/** 1/v tegen 1/[S]: Vmax = 1/snijpunt, Km = helling·Vmax. Rijen met [S] of v = 0 vallen weg. */
export function lineweaverBurk(s: number[], v: number[]) {
  const keep = s.map((x, i) => x > 0 && v[i]! > 0)
  const xs = s.filter((_, i) => keep[i]).map((x) => 1 / x)
  const ys = v.filter((_, i) => keep[i]).map((x) => 1 / x)
  const r = xs.length >= 2 ? regression(xs, ys) : null
  if (!r || !(r.intercept > 0)) return null
  const vmax = 1 / r.intercept
  return { vmax, km: r.slope * vmax, r2: r.r2, n: xs.length }
}

// ---------- Titratie ----------

export interface TitrationResult {
  /** Volume bij het equivalentiepunt: midden van de steilste stap. */
  veq: number
  phEq: number
  /** Grootste dpH/dV. */
  slope: number
  /** pH bij het halve equivalentievolume: de pKa van een zwak zuur of base. */
  halfPh: number | null
  /** Eerste afgeleide per stap, voor een grafiek. */
  derivative: { v: number; d: number }[]
}

function interpolate(xs: number[], ys: number[], x: number) {
  if (x < xs[0]! || x > xs[xs.length - 1]!) return null
  for (let i = 1; i < xs.length; i++)
    if (x <= xs[i]!) {
      const w = xs[i]! === xs[i - 1]! ? 0 : (x - xs[i - 1]!) / (xs[i]! - xs[i - 1]!)
      return ys[i - 1]! + w * (ys[i]! - ys[i - 1]!)
    }
  return ys[ys.length - 1]!
}

/** Het equivalentiepunt waar de pH het snelst verandert (eerste afgeleide), zoals op school met de hand. */
export function titration(vol: number[], ph: number[]): TitrationResult | null {
  const pts = vol.map((v, i) => ({ v, p: ph[i]! })).sort((a, b) => a.v - b.v)
  const v = pts.map((q) => q.v)
  const p = pts.map((q) => q.p)
  const derivative: { v: number; d: number }[] = []
  for (let i = 1; i < v.length; i++) if (v[i]! > v[i - 1]!) derivative.push({ v: (v[i]! + v[i - 1]!) / 2, d: (p[i]! - p[i - 1]!) / (v[i]! - v[i - 1]!) })
  if (derivative.length < 2) return null
  const top = derivative.reduce((b, d) => (Math.abs(d.d) > Math.abs(b.d) ? d : b))
  const phEq = interpolate(v, p, top.v)!
  return { veq: top.v, phEq, slope: top.d, halfPh: interpolate(v, p, top.v / 2), derivative }
}

// ---------- Piek: spectrum en temperatuuroptimum ----------

export interface PeakResult {
  /** x van het hoogste punt. */
  xMax: number
  yMax: number
  /** Verfijnd met een parabool door het hoogste punt en zijn buren (als die er zijn). */
  xPeak: number
  yPeak: number
  refined: boolean
}

/** Het maximum, verfijnd met de top van een parabool door het hoogste punt en de punten ernaast. */
export function peak(xs: number[], ys: number[]): PeakResult | null {
  const pts = xs.map((x, i) => ({ x, y: ys[i]! })).sort((a, b) => a.x - b.x)
  if (pts.length < 1) return null
  let i = 0
  pts.forEach((q, k) => q.y > pts[i]!.y && (i = k))
  const top = pts[i]!
  const base = { xMax: top.x, yMax: top.y, xPeak: top.x, yPeak: top.y, refined: false }
  if (i === 0 || i === pts.length - 1) return base
  const [a, b, c] = [pts[i - 1]!, top, pts[i + 1]!]
  // Parabool y = p x² + q x + r door drie punten (Lagrange).
  const den = (a.x - b.x) * (a.x - c.x) * (b.x - c.x)
  if (den === 0) return base
  const P = (c.x * (b.y - a.y) + b.x * (a.y - c.y) + a.x * (c.y - b.y)) / den
  const Q = (c.x * c.x * (a.y - b.y) + b.x * b.x * (c.y - a.y) + a.x * a.x * (b.y - c.y)) / den
  const R = (b.x * c.x * (b.x - c.x) * a.y + c.x * a.x * (c.x - a.x) * b.y + a.x * b.x * (a.x - b.x) * c.y) / den
  if (!(P < 0)) return base
  const xp = -Q / (2 * P)
  return { ...base, xPeak: xp, yPeak: P * xp * xp + Q * xp + R, refined: true }
}

/** Relatieve activiteit per punt (procent van het hoogste punt), zoals bij een temperatuurreeks. */
export function relative(ys: number[]) {
  const max = Math.max(...ys)
  return max > 0 ? ys.map((y) => (100 * y) / max) : ys.map(() => null)
}

// ---------- DNA-ladder ----------

export interface LadderResult {
  /** log10(grootte) = slope · afstand + intercept */
  slope: number
  intercept: number
  r2: number
  n: number
  /** Rijen met een afstand maar zonder grootte: de berekende grootte. */
  unknowns: { row: number; distance: number; size: number; outside: boolean }[]
}

/** Semi-log: de logaritme van de fragmentgrootte daalt lineair met de afgelegde afstand. */
export function ladder(rows: { row: number; distance: number | null; size: number | null }[]): LadderResult | null {
  const known = rows.filter((r) => r.distance !== null && r.size !== null && r.size > 0)
  const reg = known.length >= 2 ? regression(known.map((r) => r.distance!), known.map((r) => Math.log10(r.size!))) : null
  if (!reg) return null
  const lo = Math.min(...known.map((r) => r.distance!))
  const hi = Math.max(...known.map((r) => r.distance!))
  const unknowns = rows
    .filter((r) => r.distance !== null && r.size === null)
    .map((r) => ({ row: r.row, distance: r.distance!, size: 10 ** (reg.slope * r.distance! + reg.intercept), outside: r.distance! < lo || r.distance! > hi }))
  return { slope: reg.slope, intercept: reg.intercept, r2: reg.r2, n: known.length, unknowns }
}

/** De trendlijn waarmee een reeks begint: exponentieel bij groei en een DNA-ladder, 4PL bij dosis-respons, Michaelis-Menten bij enzymen. */
export function defaultTrendType(ds: Dataset, x: string | null | undefined, y: string | null | undefined): TrendType {
  if (isGrowthCurve(ds, x, y)) return 'exponential'
  const kind = detectSeries(ds, x, y)
  // Een ladder met de grootte op y: y = a·e^(bx) is precies de rechte lijn van log(grootte) tegen de afstand.
  if (kind === 'ladder' && refQuantity(ds, y) === 'size') return 'exponential'
  return kind === 'doseResponse' ? 'logistic4' : kind === 'enzyme' ? 'michaelisMenten' : 'linear'
}
