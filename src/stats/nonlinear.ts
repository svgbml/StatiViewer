import { solve } from './fit'

export interface LmResult {
  p: number[]
  /** Som van de gekwadrateerde residuen. */
  ss: number
  iterations: number
}

/**
 * Kleinste kwadraten voor een niet-lineair model met de methode van Levenberg-Marquardt
 * (zoals scipy.optimize.curve_fit zonder grenzen). De afgeleiden worden numeriek benaderd.
 */
export function levenbergMarquardt(f: (p: number[], x: number) => number, x: number[], y: number[], p0: number[], maxIter = 500): LmResult | null {
  const m = p0.length
  const resid = (p: number[]) => x.map((v, i) => y[i]! - f(p, v))
  const sumsq = (r: number[]) => r.reduce((a, v) => a + v * v, 0)
  let p = [...p0]
  let r = resid(p)
  let ss = sumsq(r)
  if (!Number.isFinite(ss)) return null
  let lambda = 1e-3
  let it = 0
  for (; it < maxIter; it++) {
    // Jacobiaan van het model (centrale verschillen).
    const J = x.map(() => new Array<number>(m).fill(0))
    for (let k = 0; k < m; k++) {
      const h = 1e-6 * Math.max(Math.abs(p[k]!), 1e-3)
      const up = [...p]
      const down = [...p]
      up[k]! += h
      down[k]! -= h
      x.forEach((v, i) => (J[i]![k] = (f(up, v) - f(down, v)) / (2 * h)))
    }
    const JtJ = Array.from({ length: m }, (_, a) => Array.from({ length: m }, (_, b) => J.reduce((s, row) => s + row[a]! * row[b]!, 0)))
    const Jtr = Array.from({ length: m }, (_, a) => J.reduce((s, row, i) => s + row[a]! * r[i]!, 0))
    let improved = false
    for (let tries = 0; tries < 30; tries++) {
      const A = JtJ.map((row, a) => row.map((v, b) => (a === b ? v * (1 + lambda) + 1e-300 : v)))
      const d = solve(A, Jtr)
      if (d && d.every(Number.isFinite)) {
        const next = p.map((v, k) => v + d[k]!)
        const rn = resid(next)
        const sn = sumsq(rn)
        if (Number.isFinite(sn) && sn <= ss) {
          const small = ss - sn <= 1e-15 * Math.max(ss, 1e-300) && d.every((v, k) => Math.abs(v) <= 1e-10 * (Math.abs(p[k]!) + 1e-10))
          p = next
          r = rn
          const done = small || ss - sn <= 1e-14 * ss
          ss = sn
          lambda = Math.max(lambda / 10, 1e-12)
          improved = true
          if (done) return { p, ss, iterations: it + 1 }
          break
        }
      }
      lambda *= 10
    }
    if (!improved) break
  }
  return { p, ss, iterations: it }
}
