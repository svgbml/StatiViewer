import { View, parse } from 'vega'
import { type TopLevelSpec, compile } from 'vega-lite'

/** Getalnotatie per uitvoertaal: decimale komma of punt. */
export function numberLocale(locale: string) {
  return locale === 'nl'
    ? { decimal: ',', thousands: '.', grouping: [3], currency: ['€ ', ''] }
    : { decimal: '.', thousands: ',', grouping: [3], currency: ['$', ''] }
}

export async function render(el: HTMLElement, spec: TopLevelSpec, locale: string) {
  const view = new View(parse(compile(spec).spec), {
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
