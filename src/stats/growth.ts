import { regression } from './stats'

/** Groeisnelheid μ (= b van y = a·e^(bx)) en verdubbelingstijd t_d = ln 2 / μ. */
export function growthRate(b: number) {
  return { mu: b, td: b > 0 ? Math.LN2 / b : null, generationsPerUnit: b > 0 ? b / Math.LN2 : null }
}

export interface Phase {
  /** Indexen in de op x gesorteerde punten, tot en met. */
  from: number
  to: number
  /** Het x-bereik van de exponentiële fase. */
  lo: number
  hi: number
  slope: number
  r2: number
}

/**
 * Zoekt de exponentiële (log-)fase: de langste reeks opeenvolgende punten waarop ln(y) een rechte lijn is
 * (R² ≥ 0,99) met een helling van minstens 85% van de steilste helling over drie punten,
 * en waarin elke stap tussen twee buren minstens 60% van die steilste helling stijgt (geen vlakke stukken).
 * Punten ervoor zijn de lag-fase, punten erna de stationaire fase.
 */
export function detectPhase(xs: number[], ys: number[]): Phase | null {
  const pts = xs.map((x, i) => ({ x, y: ys[i]! })).filter((p) => p.y > 0).sort((a, b) => a.x - b.x)
  const n = pts.length
  if (n < 3) return null
  const lx = pts.map((p) => p.x)
  const ly = pts.map((p) => Math.log(p.y))
  const fit = (i: number, j: number) => regression(lx.slice(i, j + 1), ly.slice(i, j + 1))
  let max = 0
  for (let i = 0; i + 2 < n; i++) {
    const r = fit(i, i + 2)
    if (r && r.r2 >= 0.95) max = Math.max(max, r.slope)
  }
  if (!(max > 0)) return null
  const step = lx.map((x, i) => (i + 1 < n && lx[i + 1]! > x ? (ly[i + 1]! - ly[i]!) / (lx[i + 1]! - x) : -Infinity))
  let best: Phase | null = null
  for (let i = 0; i < n; i++)
    for (let j = i + 2; j < n; j++) {
      if (step.slice(i, j).some((s) => s < 0.6 * max)) break
      const r = fit(i, j)
      if (!r || r.r2 < 0.99 || r.slope < 0.85 * max) continue
      const len = j - i
      const bestLen = best ? best.to - best.from : -1
      if (len > bestLen || (len === bestLen && r.slope > best!.slope)) best = { from: i, to: j, lo: lx[i]!, hi: lx[j]!, slope: r.slope, r2: r.r2 }
    }
  return best
}
