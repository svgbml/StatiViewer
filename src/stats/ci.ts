import { type Fit, logistic4, predict, solve } from './fit'
import { tQuantile } from './effect'

/**
 * 95%-betrouwbaarheidsintervallen voor de coëfficiënten van een trendlijn (v0.29.0, ADR 0021).
 *
 * De covariantie is s² · (JᵀJ)⁻¹ met J de afgeleiden van het model naar de parameters, op de schaal waarop
 * de lijn is gefit. Voor een rechte lijn en een polynoom is dat precies de kleinste-kwadratenformule (zoals
 * statsmodels OLS); voor een niet-lineair model is het de gebruikelijke benadering (zoals scipy.optimize.curve_fit).
 * Exponentieel en macht worden net als in Excel op de logaritmische schaal gefit; daar wordt het interval
 * berekend en daarna terugomgezet, zodat het interval voor a scheef is.
 */
export interface CoefCi {
  lo: number
  hi: number
  se: number
}

interface Model {
  x: number[]
  y: number[]
  q: number[]
  g: (q: number[], x: number) => number
  /** Van de parameter op de fitschaal naar de coëfficiënt. */
  back: ((v: number) => number)[]
}

const id = (v: number) => v

function model(fit: Fit, xs: number[], ys: number[]): Model | null {
  const keep = xs.map((x, i) => {
    const y = ys[i]!
    if (fit.type === 'exponential') return y > 0
    if (fit.type === 'logarithmic') return x > 0
    if (fit.type === 'power') return x > 0 && y > 0
    return true
  })
  const x = xs.filter((_, i) => keep[i])
  const y = ys.filter((_, i) => keep[i])
  const c = fit.coef
  switch (fit.type) {
    case 'linear':
      if (fit.origin) return { x, y, q: [c[0]!], g: (q, v) => q[0]! * v, back: [id] }
      return { x, y, q: [c[0]!, c[1]!], g: (q, v) => q[0]! * v + q[1]!, back: [id, id] }
    case 'exponential':
      return { x, y: y.map(Math.log), q: [Math.log(c[0]!), c[1]!], g: (q, v) => q[0]! + q[1]! * v, back: [Math.exp, id] }
    case 'logarithmic':
      return { x: x.map(Math.log), y, q: [c[0]!, c[1]!], g: (q, v) => q[0]! * v + q[1]!, back: [id, id] }
    case 'power':
      return { x: x.map(Math.log), y: y.map(Math.log), q: [Math.log(c[0]!), c[1]!], g: (q, v) => q[0]! + q[1]! * v, back: [Math.exp, id] }
    case 'polynomial': {
      const free = fit.origin ? c.slice(0, -1) : c
      const deg = c.length - 1
      return { x, y, q: free, g: (q, v) => q.reduce((acc, k, i) => acc + k * v ** (deg - i), 0), back: free.map(() => id) }
    }
    case 'expOffset':
      return { x, y, q: [...c], g: (q, v) => q[0]! * Math.exp(q[1]! * v) + q[2]!, back: [id, id, id] }
    case 'logistic4':
      return { x, y, q: [...c], g: (q, v) => logistic4(q[0]!, q[1]!, q[2]!, q[3]!, v), back: [id, id, id, id] }
    case 'michaelisMenten':
      return { x, y, q: [...c], g: (q, v) => (q[0]! * v) / (q[1]! + v), back: [id, id] }
    default:
      return null
  }
}

/** Inverse van een kleine symmetrische matrix via oplossen per kolom; null als hij singulier is. */
function inverse(A: number[][]) {
  const n = A.length
  const cols: number[][] = []
  for (let j = 0; j < n; j++) {
    const e = Array.from({ length: n }, (_, i) => (i === j ? 1 : 0))
    const c = solve(A, e)
    if (!c || !c.every(Number.isFinite)) return null
    cols.push(c)
  }
  return Array.from({ length: n }, (_, i) => cols.map((c) => c[i]!))
}

/** Interval per coëfficiënt in de volgorde van fit.coef; null als het niet kan (te weinig punten, of geen spreiding). */
export function coefficientCi(fit: Fit, xs: number[], ys: number[], level = 0.95): (CoefCi | null)[] | null {
  const m = model(fit, xs, ys)
  if (!m) return null
  const n = m.x.length
  const p = m.q.length
  const df = n - p
  if (df < 1) return null
  const res = m.x.map((v, i) => m.y[i]! - m.g(m.q, v))
  const s2 = res.reduce((a, r) => a + r * r, 0) / df
  // Jacobiaan met centrale verschillen; bij lineaire modellen exact (op afronding na).
  const J = m.x.map((v) =>
    m.q.map((qk, k) => {
      const h = 1e-6 * Math.max(Math.abs(qk), 1e-3)
      const up = [...m.q]
      const dn = [...m.q]
      up[k] = qk + h
      dn[k] = qk - h
      return (m.g(up, v) - m.g(dn, v)) / (2 * h)
    }),
  )
  const JtJ = Array.from({ length: p }, (_, a) => Array.from({ length: p }, (_, b) => J.reduce((s, row) => s + row[a]! * row[b]!, 0)))
  const cov = inverse(JtJ)
  if (!cov) return null
  const t = tQuantile(df, level)
  const out = m.q.map((q, k) => {
    const se = Math.sqrt(s2 * cov[k]![k]!)
    if (!Number.isFinite(se)) return null
    const a = m.back[k]!(q - t * se)
    const b = m.back[k]!(q + t * se)
    return { lo: Math.min(a, b), hi: Math.max(a, b), se }
  })
  // Een polynoom door de oorsprong heeft een vaste laatste coëfficiënt 0, zonder interval.
  return fit.type === 'polynomial' && fit.origin ? [...out, null] : out
}

/**
 * 95%-betrouwbaarheidsband rond een rechte lijn of polynoom (v0.33.0): ŷ ± t·√(s²·xᵀ(XᵀX)⁻¹x), het interval
 * voor de gemiddelde y bij x, zoals statsmodels get_prediction().conf_int(). Andere trendlijnen: null.
 */
export function trendBand(fit: Fit, xs: number[], ys: number[], at: number[], level = 0.95): { x: number; lo: number; hi: number }[] | null {
  if (fit.type !== 'linear' && fit.type !== 'polynomial') return null
  const degree = fit.type === 'linear' ? 1 : fit.degree
  const row = (x: number) => Array.from({ length: degree + (fit.origin ? 0 : 1) }, (_, i) => x ** (i + (fit.origin ? 1 : 0)))
  const X = xs.map(row)
  const p = X[0]?.length ?? 0
  const df = xs.length - p
  if (df < 1) return null
  const inv = inverse(X[0]!.map((_, i) => X[0]!.map((_, j) => X.reduce((s, r) => s + r[i]! * r[j]!, 0))))
  if (!inv) return null
  const yhat = (x: number) => predict(fit, x)
  const s2 = xs.reduce((s, x, i) => s + (ys[i]! - yhat(x)) ** 2, 0) / df
  const t = tQuantile(df, level)
  return at.map((x) => {
    const r = row(x)
    const v = r.reduce((s, a, i) => s + a * r.reduce((q, b, j) => q + inv[i]![j]! * b, 0), 0)
    const h = t * Math.sqrt(Math.max(0, s2 * v))
    const y = yhat(x)
    return { x, lo: y - h, hi: y + h }
  })
}
