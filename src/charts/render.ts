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

/** Vega laat assen, legenda's en titels geen muis ontvangen; zet dat aan zodat dubbelklikken werkt. */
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

export async function render(el: HTMLElement, spec: TopLevelSpec, locale: string) {
  const view = new View(parse(makeGuidesInteractive(compile(spec).spec as never) as never), {
    renderer: 'svg',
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
