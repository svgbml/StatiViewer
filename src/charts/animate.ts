import type { TopLevelSpec } from 'vega-lite'
import type { Dataset } from '../data/dataset'
import { type Chart, normalizeChart } from './builder'

/**
 * Animatie van een tijdreeks (v0.34.0, ADR 0026): de rijen komen één voor één (of in stappen) in beeld,
 * op vaste assen. Trendlijn, band, vergelijking en aantekeningen verschijnen pas in het laatste beeld,
 * omdat een fit op de eerste paar punten niets zegt en kan mislukken.
 */

/** Alleen spreidings- en lijndiagrammen, zonder gebroken of tweede y-as. */
export function canAnimate(chart: Chart) {
  return (chart.type === 'scatter' || chart.type === 'line') && !!chart.x && !chart.yBreak && !(chart.y2 ?? []).length
}

/** Het aantal rijen tot en met de laatste rij met een x-waarde. */
export function animationRows(ds: Dataset, chart: Chart) {
  const ref = chart.x ?? ''
  const col = ref.startsWith('c:') ? ds.columns.findIndex((c) => c.id === ref.slice(2)) : -1
  if (col < 0) return ds.rows.length
  for (let r = ds.rows.length - 1; r >= 0; r--) if ((ds.rows[r]![col] ?? '').trim()) return r + 1
  return 0
}

/** Hoeveel rijen elk beeld toont: oplopend tot n, met hoogstens `max` beelden. */
export function frameSizes(n: number, max = 40): number[] {
  if (n <= 0) return []
  const count = Math.min(n, Math.max(2, max))
  const out = new Set<number>()
  for (let i = 1; i <= count; i++) out.add(Math.max(1, Math.round((i * n) / count)))
  return [...out]
}

/** De dataset en grafiek van één beeld met de eerste `k` rijen. */
export function frameInput(ds: Dataset, original: Chart, k: number, last: boolean): { ds: Dataset; chart: Chart } {
  const chart = normalizeChart(JSON.parse(JSON.stringify(original)) as Chart)
  if (!last) {
    chart.show = { ...chart.show, trendline: false, band: false, equation: false }
    chart.annotations = []
  }
  const frameDs: Dataset = { ...ds, rows: ds.rows.slice(0, k), hiddenRows: ds.hiddenRows?.filter((r) => r < k) }
  return { ds: frameDs, chart }
}

type Node = Record<string, unknown>
/** Zet het domein van elke x- en y-codering vast, zodat de assen tussen de beelden niet verspringen. */
export function pinDomains(spec: TopLevelSpec, x: unknown[] | null, y: unknown[] | null): TopLevelSpec {
  const copy = JSON.parse(JSON.stringify(spec)) as Node
  const walk = (node: Node) => {
    const enc = node.encoding as Record<string, Node> | undefined
    if (enc)
      for (const [ch, dom] of [['x', x], ['y', y]] as const) {
        const e = enc[ch]
        if (dom && e && ('field' in e || 'datum' in e) && e.type !== 'nominal' && e.type !== 'ordinal') e.scale = { ...((e.scale as Node) ?? {}), domain: dom, nice: false, zero: false }
      }
    for (const key of ['layer', 'vconcat', 'hconcat', 'concat'])
      for (const child of (node[key] as Node[] | undefined) ?? []) walk(child)
  }
  walk(copy)
  return copy as unknown as TopLevelSpec
}

/** Zet getekende beelden om in een GIF die blijft herhalen; het laatste beeld blijft `hold` ms staan. */
export async function framesToGif(frames: { data: Uint8ClampedArray; width: number; height: number }[], delay: number, hold: number) {
  const { GIFEncoder, quantize, applyPalette } = await import('gifenc')
  const gif = GIFEncoder()
  // Eén palet uit het laatste beeld: daar staan alle kleuren in, en de kleuren knipperen niet.
  const last = frames[frames.length - 1]!
  const palette = quantize(last.data, 256)
  frames.forEach((f, i) => {
    gif.writeFrame(applyPalette(f.data, palette), f.width, f.height, { palette, delay: i === frames.length - 1 ? hold : delay, ...(i === 0 ? { repeat: 0 } : {}) })
  })
  gif.finish()
  return gif.bytes()
}
