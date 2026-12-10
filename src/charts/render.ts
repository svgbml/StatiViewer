import { View, parse } from 'vega'
import { type TopLevelSpec, compile } from 'vega-lite'

/** Getalnotatie per uitvoertaal: decimale komma of punt. */
export function numberLocale(locale: string) {
  return locale === 'nl'
    ? { decimal: ',', thousands: '.', grouping: [3], currency: ['€ ', ''] }
    : { decimal: '.', thousands: ',', grouping: [3], currency: ['$', ''] }
}

type Node = Record<string, unknown>
const PARTS = { axis: ['axis', 'labels', 'title', 'domain', 'ticks'], legend: ['legend', 'title', 'labels', 'symbols', 'entries'], title: ['title', 'subtitle'] }

/** Vega laat assen, legenda's en titels geen muis ontvangen; zet dat aan zodat klikken werkt. */
export function makeGuidesInteractive(node: Node) {
  const on = (guide: Node, parts: string[]) => {
    let encode = (guide.encode ??= {}) as Record<string, Node>
    // Oude vorm ({ enter, update } direct onder encode) eerst onder het eerste onderdeel zetten.
    if ('enter' in encode || 'update' in encode) encode = guide.encode = { [parts[0] as string]: encode }
    for (const part of parts) encode[part] = { ...encode[part], interactive: true }
  }
  for (const a of (node.axes as Node[] | undefined) ?? []) if (a.labels !== false || a.title) on(a, PARTS.axis)
  for (const l of (node.legends as Node[] | undefined) ?? []) on(l, PARTS.legend)
  if (node.title) {
    if (typeof node.title === 'string') node.title = { text: node.title }
    on(node.title as Node, PARTS.title)
  }
  for (const m of (node.marks as Node[] | undefined) ?? []) if (m.type === 'group') makeGuidesInteractive(m)
  return node
}

/** Het aantal rijen in alle `data.values` van een spec (ook in lagen en panelen). */
export function valueCount(spec: unknown): number {
  if (!spec || typeof spec !== 'object') return 0
  if (Array.isArray(spec)) return spec.reduce((n: number, x) => n + valueCount(x), 0)
  let n = 0
  for (const [k, v] of Object.entries(spec)) {
    if (k === 'values' && Array.isArray(v)) n += v.length
    else if (k === 'datasets' && v && typeof v === 'object') n += Object.values(v).reduce((m: number, x) => m + (Array.isArray(x) ? x.length : 0), 0)
    else if (typeof v === 'object') n += valueCount(v)
  }
  return n
}
/** Vanaf zoveel punten tekent het scherm op canvas: duizenden SVG-elementen maken elke wijziging op de pagina traag (v0.55.1). */
export const CANVAS_FROM = 3000

export async function render(el: HTMLElement, spec: TopLevelSpec, locale: string) {
  const view = new View(parse(makeGuidesInteractive(compile(spec).spec as never) as never), {
    renderer: valueCount(spec) > CANVAS_FROM ? 'canvas' : 'svg',
    container: el,
    hover: false,
    // Vega leest hier de definities zelf ({ number, time }); de typedefinitie zegt iets anders.
    locale: { number: numberLocale(locale) } as never,
  })
  await view.runAsync()
  return view
}

/** Een grafiek als PNG (met resolutie) of SVG, op een breedte in centimeters. */
export async function exportChart(spec: TopLevelSpec, locale: string, format: 'png' | 'svg', widthCm: number, dpi: number) {
  const { scaleFor, setPngDpi, sizeSvg } = await import('../export/image')
  const view = await render(document.createElement('div'), spec, locale)
  try {
    if (format === 'svg') return new Blob([sizeSvg(await view.toSVG(), widthCm)], { type: 'image/svg+xml' })
    const pixelWidth = (await view.toCanvas(1)).width
    const canvas = await view.toCanvas(scaleFor(pixelWidth, widthCm, dpi))
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG'))), 'image/png'))
    return new Blob([setPngDpi(new Uint8Array(await blob.arrayBuffer()), dpi) as BlobPart], { type: 'image/png' })
  } finally {
    view.finalize()
  }
}

/** Het domein van de x- en y-schaal zoals Vega het voor de hele grafiek kiest (voor een animatie op vaste assen). */
export async function measureDomains(spec: TopLevelSpec, locale: string) {
  const view = await render(document.createElement('div'), spec, locale)
  try {
    const get = (name: string) => {
      try {
        return (view.scale(name)?.domain() as unknown[] | undefined)?.map((v) => (v instanceof Date ? v.getTime() : v)) ?? null
      } catch {
        return null
      }
    }
    return { x: get('x'), y: get('y') }
  } finally {
    view.finalize()
  }
}

/** Tekent elk beeld op een wit vlak van dezelfde grootte, `scale` keer zo scherp. */
export async function renderFrames(specs: TopLevelSpec[], locale: string, scale: number) {
  const canvases = []
  for (const spec of specs) {
    const view = await render(document.createElement('div'), spec, locale)
    try {
      canvases.push(await view.toCanvas(scale))
    } finally {
      view.finalize()
    }
  }
  const width = Math.max(...canvases.map((c) => c.width))
  const height = Math.max(...canvases.map((c) => c.height))
  return canvases.map((c) => {
    const out = document.createElement('canvas')
    out.width = width
    out.height = height
    const ctx = out.getContext('2d')!
    ctx.fillStyle = '#FFFFFF'
    ctx.fillRect(0, 0, width, height)
    ctx.drawImage(c, 0, 0)
    return { data: ctx.getImageData(0, 0, width, height).data, width, height }
  })
}
