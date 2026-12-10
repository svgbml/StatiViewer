/**
 * Rekenwerk voor de vioolplot en de beeswarm (v0.32.0, ADR 0024). Los van Vega-Lite, zodat het te toetsen is.
 */

const mean = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length

/** Bandbreedte volgens Scott, zoals scipy.stats.gaussian_kde: n^(−1/5) · SD (n − 1). */
export function scottBandwidth(v: number[]) {
  const m = mean(v)
  const sd = Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / (v.length - 1))
  return sd * v.length ** (-1 / 5)
}

/** Gaussische kerndichtheidsschatting op de punten `at`. */
export function kde(v: number[], at: number[], bw = scottBandwidth(v)) {
  const c = 1 / (v.length * bw * Math.sqrt(2 * Math.PI))
  return at.map((x) => c * v.reduce((s, y) => s + Math.exp(-0.5 * ((x - y) / bw) ** 2), 0))
}

export interface ViolinShape {
  /** Punten langs de waarde-as met de halve breedte (0 tot 0,45 van een categorie). */
  outline: { v: number; half: number }[]
  q1: number
  median: number
  q3: number
}

function quantile(sorted: number[], q: number) {
  const h = (sorted.length - 1) * q
  const lo = Math.floor(h)
  return sorted[lo]! + (h - lo) * ((sorted[lo + 1] ?? sorted[lo]!) - sorted[lo]!)
}

/**
 * Violen voor een of meer reeksen. De dichtheid loopt van de kleinste tot de grootste waarde (geen staart
 * erbuiten) en alle violen gebruiken dezelfde schaal, zodat een bredere viool echt meer waarden bij elkaar heeft.
 */
export function violins(series: number[][], steps = 60): (ViolinShape | null)[] {
  const dens = series.map((v) => {
    if (v.length < 2) return null
    const lo = Math.min(...v)
    const hi = Math.max(...v)
    const bw = scottBandwidth(v)
    if (!(hi > lo) || !(bw > 0)) return null
    const at = Array.from({ length: steps + 1 }, (_, i) => lo + ((hi - lo) * i) / steps)
    return { at, d: kde(v, at, bw), sorted: [...v].sort((a, b) => a - b) }
  })
  const max = Math.max(...dens.flatMap((x) => (x ? x.d : [])), 0)
  return dens.map((x) =>
    x && max > 0
      ? { outline: x.at.map((v, i) => ({ v, half: (0.45 * x.d[i]!) / max })), q1: quantile(x.sorted, 0.25), median: quantile(x.sorted, 0.5), q3: quantile(x.sorted, 0.75) }
      : null,
  )
}

/**
 * Beeswarm: elk punt krijgt een zijwaartse verschuiving zodat punten elkaar niet overlappen. Werkt in pixels:
 * `height` is de hoogte van de grafiek, `band` de breedte van één categorie en `size` de diameter van een punt.
 * Geeft per waarde (in de oorspronkelijke volgorde) de verschuiving als deel van een categorie.
 */
export function beeswarm(values: number[], domain: [number, number], height: number, band: number, size: number): number[] {
  const span = domain[1] - domain[0] || 1
  const order = values.map((v, i) => ({ y: ((v - domain[0]) / span) * height, i })).sort((a, b) => a.y - b.y)
  const placed: { x: number; y: number }[] = []
  const out = Array(values.length).fill(0) as number[]
  const limit = band * 0.45
  for (const p of order) {
    const near = placed.filter((q) => Math.abs(q.y - p.y) < size)
    let best = 0
    // Probeer 0, +1, −1, +2, −2 … punten opzij; neem de eerste plek zonder overlap.
    for (let k = 0; k < 400; k++) {
      const x = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (size / 2)
      if (Math.abs(x) > limit) {
        best = Math.sign(x) * limit
        break
      }
      if (near.every((q) => Math.hypot(q.x - x, q.y - p.y) >= size - 1e-9)) {
        best = x
        break
      }
    }
    placed.push({ x: best, y: p.y })
    out[p.i] = best / band + 0 // geen −0
  }
  return out
}
