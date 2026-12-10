import { fixed } from '../format'
import { backCalculate, calibrate } from '../stats/calibration'
import { type Weighting, weightedBackCalc, weightedRegression } from '../stats/methodcomp'
import { describe, resolveRef, rowValues } from '../stats/stats'
import { type Column, type Dataset, parseNumber } from './dataset'
import { isIndependent, quantityOf } from './quantity'
import { ExprError, evalNode, parseExpr, refsOf } from './expr'
import { elapsed, timeUnit } from './time'

/**
 * Een berekende kolom. `of` is een reeks: `c:<kolom-id>` of `g:<groep-id>` (dan het gemiddelde per rij).
 * De uitkomst wordt als tekst in de cellen gezet, zodat grafieken, toetsen en export er gewoon mee werken.
 */
export type Formula =
  | { op: 'mean' | 'sd'; of: string }
  | { op: 'blank'; of: string; /** Kolom met een blanco per rij; leeg = de blancorij(en). */ blank?: string }
  | { op: 'log10' | 'ln'; of: string }
  | { op: 'times' | 'divide'; of: string; factor?: number; by?: string }
  | { op: 'percent'; of: string }
  | { op: 'convert'; of: string; from: string; to: string; molarMass?: number }
  | { op: 'u'; of: string }
  /** Terugrekenen met de standaardreeks: x = concentratie, y = signaal van de standaarden; `of` is het gemeten signaal. */
  | { op: 'backCalc'; of: string; x: string; y: string; origin?: boolean; range?: [number, number] | null; /** Verdunning van het monster: vast, of per rij uit kolom `by` (v0.43.0). Onder 1 is het een fractie. */ factor?: number; by?: string; /** Gewogen lijn (v0.45.0). */ weight?: Weighting }
  /** Verstreken tijd sinds de eerste rij, uit een kolom met kloktijden of datums; de eenheid is die van de kolom zelf (ADR 0017). */
  | { op: 'elapsed'; of: string }
  /** Vrije formule (ADR 0020), met verwijzingen als `{c:id}` en `{g:id}`. */
  | { op: 'expr'; expr: string }
  /** Per rij over de herhalingen: variatiecoëfficiënt (SD / gemiddelde · 100) of geometrisch gemiddelde. */
  | { op: 'cv' | 'geomean'; of: string }
  /** Cumulatieve som en verschil met de vorige rij. */
  | { op: 'cumsum' | 'diff'; of: string }
  /** Afgeleide dy/dx, oppervlakte onder de curve (cumulatief, trapeziumregel) en lineair interpoleren van lege cellen. */
  | { op: 'derivative' | 'auc' | 'interp'; of: string; x: string }
  /** Normaliseren: min–max naar 0–1, ten opzichte van de eerste waarde, of van het maximum. */
  | { op: 'normalize'; of: string; mode: 'minmax' | 'first' | 'max' }

export type FormulaOp = Formula['op']

interface Result {
  v: (number | null)[]
  /** Onzekerheid per rij (als standaardafwijking), of null als die onbekend is. */
  u: (number | null)[]
  /** Decimalen als er geen onzekerheid is om op af te ronden. */
  decimals: number
}

const BLANK = /^(blanco|blank|blanc|nulmonster|reagent blank)/i
const CONTROL = /^(controle|control|ctrl|neg\.?\s*controle|negative control|onbehandeld|untreated)/i

function decimalsIn(ds: Dataset, ref: string) {
  const r = resolveRef(ds, ref)
  if (!r) return 0
  const idx = 'column' in r ? [r.column] : ds.columns.flatMap((c, i) => (c.group === r.group ? [i] : []))
  let max = 0
  for (const row of ds.rows)
    for (const i of idx) {
      const s = (row[i] ?? '').trim()
      if (parseNumber(s) === null) continue
      const sep = Math.max(s.lastIndexOf(','), s.lastIndexOf('.'))
      if (sep >= 0 && !/e/i.test(s)) max = Math.max(max, s.length - sep - 1)
    }
  return max
}

/** De rijen met de blanco: een tekstcel `blanco`, anders concentratie (of dosis) 0. */
export function blankRows(ds: Dataset) {
  const text = ds.rows.flatMap((row, r) => (ds.columns.some((c, i) => c.kind === 'text' && BLANK.test((row[i] ?? '').trim())) ? [r] : []))
  if (text.length) return text
  const setting = ds.columns.findIndex((c) => c.kind === 'number' && !c.formula && isIndependent(quantityOf(c)))
  if (setting < 0) return []
  return ds.rows.flatMap((row, r) => (parseNumber(row[setting] ?? '') === 0 ? [r] : []))
}

export function controlRows(ds: Dataset) {
  return ds.rows.flatMap((row, r) => (ds.columns.some((c, i) => c.kind === 'text' && CONTROL.test((row[i] ?? '').trim())) ? [r] : []))
}

/** Gemiddelde en onzekerheid van een reeks over een paar rijen (bijvoorbeeld de blanco's). */
function over(res: Result, rows: number[]) {
  const vals = rows.map((r) => res.v[r]).filter((v): v is number => v !== null && v !== undefined)
  if (!vals.length) return null
  const d = describe(vals)
  // Eén blanco: zijn eigen onzekerheid. Meer: de spreiding ertussen, of de eigen onzekerheid als die groter is.
  const own = rows.map((r) => res.u[r]).find((u) => u !== null && u !== undefined) ?? null
  const u = vals.length > 1 ? Math.max(d.sd ?? 0, own ?? 0) : own
  return { v: d.mean!, u }
}

const MASS: Record<string, number> = { g: 1, mg: 1e-3, µg: 1e-6, ug: 1e-6, ng: 1e-9 }
const VOL: Record<string, number> = { l: 1, dl: 0.1, ml: 1e-3, µl: 1e-6, ul: 1e-6 }
const MOL: Record<string, number> = { mol: 1, mmol: 1e-3, µmol: 1e-6, umol: 1e-6, nmol: 1e-9 }
const MOLAR: Record<string, number> = { M: 1, mM: 1e-3, µM: 1e-6, uM: 1e-6, nM: 1e-9 }

/** Een concentratie-eenheid als factor naar g/L of mol/L. */
export function concentrationUnit(unit: string): { kind: 'mass' | 'mol'; factor: number } | null {
  const u = unit.trim()
  if (MOLAR[u] !== undefined) return { kind: 'mol', factor: MOLAR[u]! }
  if (/^ppm$/i.test(u)) return { kind: 'mass', factor: 1e-3 }
  if (/^ppb$/i.test(u)) return { kind: 'mass', factor: 1e-6 }
  const m = u.match(/^([a-zµ]+)\s*\/\s*([a-zµ]+)$/i)
  if (!m) return null
  const top = m[1]!
  const bottom = VOL[m[2]!.toLowerCase()]
  if (bottom === undefined) return null
  if (MASS[top] !== undefined) return { kind: 'mass', factor: MASS[top]! / bottom }
  if (MOL[top.toLowerCase()] !== undefined) return { kind: 'mol', factor: MOL[top.toLowerCase()]! / bottom }
  return null
}

/** Factor om van de ene naar de andere concentratie-eenheid te gaan, of null als dat niet kan. */
export function conversionFactor(from: string, to: string, molarMass?: number) {
  const a = concentrationUnit(from)
  const b = concentrationUnit(to)
  if (!a || !b) return null
  let f = a.factor / b.factor
  if (a.kind !== b.kind) {
    if (!molarMass || molarMass <= 0) return null
    f = a.kind === 'mass' ? f / molarMass : f * molarMass
  }
  return f
}

function refResult(ds: Dataset, ref: string, seen: Set<string>): Result {
  const r = resolveRef(ds, ref)
  const empty: Result = { v: ds.rows.map(() => null), u: ds.rows.map(() => null), decimals: 0 }
  if (!r) return empty
  if ('group' in r) {
    const stats = ds.rows.map((row) => describe(rowValues(ds, row, r.group)))
    return { v: stats.map((s) => s.mean), u: stats.map((s) => s.sd), decimals: decimalsIn(ds, ref) + 1 }
  }
  const col = ds.columns[r.column]!
  if (col.formula) return evaluate(ds, col, seen)
  return { v: ds.rows.map((row) => parseNumber(row[r.column] ?? '')), u: ds.rows.map(() => null), decimals: decimalsIn(ds, ref) }
}

/** Rekent een berekende kolom uit, met de onzekerheid volgens de regels voor foutenvoortplanting. */
export function evaluate(ds: Dataset, col: Column, seen = new Set<string>()): Result {
  const f = col.formula
  const none: Result = { v: ds.rows.map(() => null), u: ds.rows.map(() => null), decimals: 0 }
  // Een kolom die (via andere kolommen) naar zichzelf verwijst, geeft niets.
  if (!f || seen.has(col.id)) return none
  seen = new Set(seen).add(col.id)
  if (f.op === 'elapsed') {
    const i = ds.columns.findIndex((c) => c.id === f.of.slice(2))
    if (i < 0) return none
    const unit = timeUnit(col.unit)
    return { v: elapsed(ds.rows.map((r) => r[i] ?? ''), unit), u: ds.rows.map(() => null), decimals: { s: 0, min: 1, h: 2, d: 3 }[unit] }
  }
  if (f.op === 'expr') return evaluateExpr(ds, f.expr, seen)
  if (f.op === 'cv' || f.op === 'geomean') {
    const r = resolveRef(ds, f.of)
    if (!r) return none
    const rows = ds.rows.map((row) => ('group' in r ? rowValues(ds, row, r.group) : [parseNumber(row[r.column] ?? '')].filter((v): v is number => v !== null)))
    if (f.op === 'cv')
      return {
        v: rows.map((vals) => {
          const d = describe(vals)
          return d.sd === null || !d.mean ? null : (100 * d.sd) / Math.abs(d.mean)
        }),
        u: ds.rows.map(() => null),
        decimals: 1,
      }
    return { v: rows.map((vals) => geometricMean(vals)), u: ds.rows.map(() => null), decimals: decimalsIn(ds, f.of) + 1 }
  }
  const x = refResult(ds, f.of, seen)
  const map = (fn: (v: number, u: number | null, i: number) => [number | null, number | null]) => {
    const v: (number | null)[] = []
    const u: (number | null)[] = []
    x.v.forEach((xv, i) => {
      if (xv === null || xv === undefined) {
        v.push(null)
        u.push(null)
        return
      }
      const [a, b] = fn(xv, x.u[i] ?? null, i)
      v.push(a !== null && Number.isFinite(a) ? a : null)
      u.push(b !== null && Number.isFinite(b) ? b : null)
    })
    return { v, u }
  }
  switch (f.op) {
    case 'mean':
      return { ...x, decimals: x.decimals }
    case 'sd':
      return { v: x.u, u: ds.rows.map(() => null), decimals: x.decimals }
    case 'u':
      return { v: x.u, u: ds.rows.map(() => null), decimals: x.decimals }
    case 'blank': {
      const b = f.blank ? refResult(ds, f.blank, seen) : null
      const fixedBlank = b ? null : over(x, blankRows(ds))
      if (!b && !fixedBlank) return none
      return {
        ...map((v, u, i) => {
          const bv = b ? b.v[i] : fixedBlank!.v
          const bu = b ? b.u[i] : fixedBlank!.u
          if (bv === null || bv === undefined) return [null, null]
          return [v - bv, u === null && (bu ?? null) === null ? null : Math.hypot(u ?? 0, bu ?? 0)]
        }),
        decimals: Math.max(x.decimals, b?.decimals ?? 0),
      }
    }
    case 'log10':
    case 'ln': {
      const k = f.op === 'log10' ? Math.LN10 : 1
      return { ...map((v, u) => (v > 0 ? [Math.log(v) / k, u === null ? null : u / (v * k)] : [null, null])), decimals: 3 }
    }
    case 'times':
    case 'divide': {
      const by = f.by ? refResult(ds, f.by, seen) : null
      const out = map((v, u, i) => {
        const k = by ? by.v[i] : (f.factor ?? null)
        if (k === null || k === undefined || (f.op === 'divide' && k === 0)) return [null, null]
        const m = f.op === 'times' ? k : 1 / k
        return [v * m, u === null ? null : Math.abs(u * m)]
      })
      // Een verhouding (piekoppervlak / interne standaard) is veel kleiner dan de teller: houd minstens 4 significante cijfers (v0.44.0).
      const mags = out.v.filter((v): v is number => v !== null && v !== 0).map(Math.abs).sort((a, b) => a - b)
      const median = mags.length ? mags[Math.floor((mags.length - 1) / 2)]! : 0
      const sig = median > 0 ? Math.max(0, 3 - Math.floor(Math.log10(median))) : 0
      return { ...out, decimals: Math.min(8, Math.max(x.decimals, sig)) }
    }
    case 'percent': {
      const c = over(x, controlRows(ds))
      if (!c || c.v === 0) return none
      return { ...map((v, u) => [(100 * v) / c.v, u === null ? null : Math.abs((100 * u) / c.v)]), decimals: 1 }
    }
    case 'backCalc': {
      const xr = resolveRef(ds, f.x)
      const yr = resolveRef(ds, f.y)
      const cal = xr && yr ? calibrate(ds, xr, yr, f.origin ?? false, f.range) : null
      if (!cal) return none
      // Een monster met herhalingen: m = het aantal herhalingen in die rij.
      const ofRef = resolveRef(ds, f.of)
      const m = (i: number) => (ofRef && 'group' in ofRef ? Math.max(1, rowValues(ds, ds.rows[i]!, ofRef.group).length) : 1)
      const by = f.by ? refResult(ds, f.by, seen) : null
      const factor = (i: number) => {
        const k = by ? by.v[i] : (f.factor ?? 1)
        return k === null || k === undefined || !(k > 0) ? null : k < 1 ? 1 / k : k
      }
      const wfit = f.weight ? weightedRegression(cal.residuals.map((p) => p.x), cal.residuals.map((p) => p.y), f.weight) : null
      if (f.weight && !wfit) return none
      return {
        ...map((v, _u, i) => {
          const r = wfit ? weightedBackCalc(wfit, f.weight!, v, m(i)) : backCalculate(cal, v, m(i))
          const k = factor(i)
          return r && k !== null ? [r.x * k, r.se === null ? null : r.se * k] : [null, null]
        }),
        decimals: Math.max(decimalsIn(ds, f.x), 2),
      }
    }
    case 'cumsum': {
      // Onzekerheid van een som: √(Σ u²) over de rijen tot en met deze.
      let sum = 0
      let uu = 0
      let anyU = false
      const v: (number | null)[] = []
      const u: (number | null)[] = []
      x.v.forEach((xv, i) => {
        if (xv === null || xv === undefined) {
          v.push(null)
          u.push(null)
          return
        }
        sum += xv
        const xu = x.u[i]
        if (xu !== null && xu !== undefined) {
          uu += xu ** 2
          anyU = true
        }
        v.push(sum)
        u.push(anyU ? Math.sqrt(uu) : null)
      })
      return { v, u, decimals: x.decimals }
    }
    case 'diff': {
      // Verschil met de vorige rij met een waarde; lege cellen ertussen worden overgeslagen.
      let prev: { v: number; u: number | null } | null = null
      const v: (number | null)[] = []
      const u: (number | null)[] = []
      x.v.forEach((xv, i) => {
        if (xv === null || xv === undefined) {
          v.push(null)
          u.push(null)
          return
        }
        const xu = x.u[i] ?? null
        v.push(prev ? xv - prev.v : null)
        u.push(prev && (xu !== null || prev.u !== null) ? Math.hypot(xu ?? 0, prev.u ?? 0) : null)
        prev = { v: xv, u: xu }
      })
      return { v, u, decimals: x.decimals }
    }
    case 'derivative':
    case 'auc':
    case 'interp': {
      const xs = refResult(ds, f.x, seen)
      const pts = x.v.flatMap((y, i) => (y !== null && y !== undefined && xs.v[i] !== null && xs.v[i] !== undefined ? [{ i, x: xs.v[i]!, y }] : []))
      const v: (number | null)[] = ds.rows.map(() => null)
      if (f.op === 'interp') {
        const known = [...pts].sort((a, b) => a.x - b.x)
        ds.rows.forEach((_, i) => {
          if (x.v[i] !== null && x.v[i] !== undefined) v[i] = x.v[i]!
          else if (xs.v[i] !== null && xs.v[i] !== undefined) v[i] = interpolate(known, xs.v[i]!)
        })
        return { v, u: ds.rows.map(() => null), decimals: x.decimals }
      }
      if (pts.length < 2) return none
      if (f.op === 'derivative') {
        // Zoals numpy.gradient met x-waarden: tweede orde in het midden, eerste orde aan de randen.
        const d = gradient(pts.map((p) => p.x), pts.map((p) => p.y))
        pts.forEach((p, k) => (v[p.i] = d[k]!))
        const span = Math.max(...pts.map((p) => p.x)) - Math.min(...pts.map((p) => p.x))
        return { v, u: ds.rows.map(() => null), decimals: Math.max(0, x.decimals + Math.ceil(Math.log10(Math.max(span, 1e-12) / pts.length))) + 1 }
      }
      // Oppervlakte onder de curve van de eerste rij tot en met deze rij (trapeziumregel), in rijvolgorde.
      let area = 0
      pts.forEach((p, k) => {
        if (k > 0) area += ((p.x - pts[k - 1]!.x) * (p.y + pts[k - 1]!.y)) / 2
        v[p.i] = area
      })
      return { v, u: ds.rows.map(() => null), decimals: Math.max(x.decimals, xs.decimals) + 1 }
    }
    case 'normalize': {
      const vals = x.v.filter((v): v is number => v !== null && v !== undefined)
      if (!vals.length) return none
      const min = Math.min(...vals)
      const max = Math.max(...vals)
      const ref = f.mode === 'first' ? vals[0]! : max
      if (f.mode === 'minmax') {
        if (max === min) return none
        return { ...map((v, u) => [(v - min) / (max - min), u === null ? null : u / (max - min)]), decimals: 3 }
      }
      if (ref === 0) return none
      return { ...map((v, u) => [v / ref, u === null ? null : Math.abs(u / ref)]), decimals: 3 }
    }
    case 'convert': {
      const k = conversionFactor(f.from, f.to, f.molarMass)
      if (k === null) return none
      const shift = Math.ceil(-Math.log10(k) - 1e-9)
      return { ...map((v, u) => [v * k, u === null ? null : u * k]), decimals: Math.max(0, x.decimals + shift) }
    }
  }
}

export function geometricMean(vals: number[]) {
  if (!vals.length || vals.some((v) => !(v > 0))) return null
  return Math.exp(vals.reduce((a, v) => a + Math.log(v), 0) / vals.length)
}

/** Lineair interpoleren tussen de omliggende punten (gesorteerd op x); buiten het bereik null, zoals niet extrapoleren. */
export function interpolate(pts: { x: number; y: number }[], at: number) {
  if (!pts.length || at < pts[0]!.x || at > pts[pts.length - 1]!.x) return null
  for (let k = 0; k < pts.length; k++) {
    const p = pts[k]!
    if (p.x === at) return p.y
    const q = pts[k + 1]
    if (q && at > p.x && at < q.x) return p.y + ((q.y - p.y) * (at - p.x)) / (q.x - p.x)
  }
  return null
}

/** Numerieke afgeleide zoals numpy.gradient(y, x) met ongelijke stappen. */
export function gradient(x: number[], y: number[]) {
  const n = x.length
  const d: number[] = []
  for (let i = 0; i < n; i++) {
    if (i === 0) d.push((y[1]! - y[0]!) / (x[1]! - x[0]!))
    else if (i === n - 1) d.push((y[n - 1]! - y[n - 2]!) / (x[n - 1]! - x[n - 2]!))
    else {
      const h1 = x[i]! - x[i - 1]!
      const h2 = x[i + 1]! - x[i]!
      d.push((-h2 / (h1 * (h1 + h2))) * y[i - 1]! + ((h2 - h1) / (h1 * h2)) * y[i]! + (h1 / (h2 * (h1 + h2))) * y[i + 1]!)
    }
  }
  return d.map((v) => (Number.isFinite(v) ? v : NaN))
}

/**
 * Een vrije formule per rij. De onzekerheid volgt uit de onzekerheden van de verwijzingen met de
 * eerste-orde-regel u² = Σ (∂f/∂xᵢ · uᵢ)², met de afgeleiden numeriek bepaald.
 */
function evaluateExpr(ds: Dataset, expr: string, seen: Set<string>): Result {
  const none: Result = { v: ds.rows.map(() => null), u: ds.rows.map(() => null), decimals: 0 }
  let node
  try {
    node = parseExpr(expr, ds)
  } catch (e) {
    if (e instanceof ExprError) return none
    throw e
  }
  const refs = [...refsOf(node)]
  const res = new Map(refs.map((r) => [r, refResult(ds, r, seen)]))
  const v: (number | null)[] = []
  const u: (number | null)[] = []
  ds.rows.forEach((_, i) => {
    const vals = new Map(refs.map((r) => [r, res.get(r)!.v[i] ?? null]))
    const val = evalNode(node, (r) => vals.get(r) ?? null)
    v.push(val)
    if (val === null) return u.push(null)
    let sum = 0
    let any = false
    for (const r of refs) {
      const ur = res.get(r)!.u[i]
      const xr = vals.get(r)
      if (ur === null || ur === undefined || xr === null || xr === undefined || ur === 0) continue
      const h = Math.max(Math.abs(xr) * 1e-6, 1e-9)
      const up = evalNode(node, (q) => (q === r ? xr + h : (vals.get(q) ?? null)))
      const dn = evalNode(node, (q) => (q === r ? xr - h : (vals.get(q) ?? null)))
      if (up === null || dn === null) continue
      sum += (((up - dn) / (2 * h)) * ur) ** 2
      any = true
    }
    u.push(any ? Math.sqrt(sum) : null)
  })
  // Zonder onzekerheid: de decimalen van de invoer, maar minstens 2 significante cijfers bij de mediaan.
  const inDec = Math.max(0, ...refs.map((r) => res.get(r)!.decimals))
  const abs = v.filter((x): x is number => x !== null && x !== 0).map(Math.abs).sort((a, b) => a - b)
  const med = abs.length ? abs[Math.floor((abs.length - 1) / 2)]! : 1
  const sig = Math.max(0, 1 - Math.floor(Math.log10(med)))
  return { v, u, decimals: Math.min(Math.max(inDec, sig), 8) }
}

/** Decimalen bij een onzekerheid: één significant cijfer, twee als dat cijfer een 1 of 2 is. */
export function decimalsForU(u: number) {
  if (!(u > 0) || !Number.isFinite(u)) return null
  const exp = Math.floor(Math.log10(u))
  const lead = Math.floor(u / 10 ** exp)
  return Math.max(0, -exp + (lead <= 2 ? 1 : 0))
}

/** Eén aantal decimalen per kolom, afgerond op de mediane onzekerheid; een onzekerheidskolom op zichzelf. */
export function formulaDecimals(col: Column, res: Result) {
  const roundOnSelf = col.formula?.op === 'u' || col.formula?.op === 'sd'
  const us = (roundOnSelf ? res.v : res.u).filter((u): u is number => u !== null && u > 0).sort((a, b) => a - b)
  return (us.length ? decimalsForU(us[Math.floor((us.length - 1) / 2)]!) : null) ?? Math.min(res.decimals, 8)
}

/** Zet de uitkomsten van alle berekende kolommen in de cellen, afgerond op de onzekerheid. */
export function recompute(ds: Dataset, locale: string) {
  const fmtLocale = ds.rows.some((r) => r.some((c) => /\d,\d/.test(c))) ? 'nl' : ds.rows.some((r) => r.some((c) => /\d\.\d/.test(c))) ? 'en' : locale
  ds.columns.forEach((col, i) => {
    if (!col.formula) return
    const res = evaluate(ds, col)
    const dec = formulaDecimals(col, res)
    ds.rows.forEach((row, r) => {
      const v = res.v[r]
      const text = v === null || v === undefined ? '' : fixed(v, dec, fmtLocale)
      if (row[i] !== text) row[i] = text
    })
  })
}
