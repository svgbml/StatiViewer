import regularUrl from '../assets/fonts/LiberationSerif-Regular.ttf?url'
import boldUrl from '../assets/fonts/LiberationSerif-Bold.ttf?url'
import italicUrl from '../assets/fonts/LiberationSerif-Italic.ttf?url'
import type { ImageSource, Report } from './report'
import type { PdfFonts } from './pdf'

/** Een grafiek of schema als PNG op een breedte in cm, in de browser. */
export async function renderSource(source: ImageSource, widthCm: number, dpi = 300): Promise<Uint8Array | null> {
  try {
    if ('spec' in source) {
      const { exportChart } = await import('../charts/render')
      return new Uint8Array(await (await exportChart(source.spec, source.locale, 'png', widthCm, dpi)).arrayBuffer())
    }
    const [{ svgToPng }, { setPngDpi }] = await Promise.all([import('../charts/schema'), import('./image')])
    const width = Number(/width="(\d+(\.\d+)?)"/.exec(source.svg)?.[1] ?? 600)
    // Een schema niet groter dan zijn eigen maat (96 px per inch), zodat de letters niet opgeblazen worden.
    const cm = Math.min(widthCm, (width / 96) * 2.54)
    const blob = await svgToPng(source.svg, ((cm / 2.54) * dpi) / width)
    return setPngDpi(new Uint8Array(await blob.arrayBuffer()), dpi)
  } catch (e) {
    console.error(e)
    return null
  }
}

export async function renderAll(report: Report, widthCm: number, dpi = 300) {
  const out = new Map<string, Uint8Array | null>()
  for (const b of report.blocks) if (b.kind === 'image') out.set(b.id, await renderSource(b.source, widthCm, dpi))
  return out
}

/** Liberation Serif (OFL, zie src/assets/fonts/OFL.txt), alleen geladen voor een PDF. */
export async function loadPdfFonts(): Promise<PdfFonts> {
  const get = async (url: string) => new Uint8Array(await (await fetch(url)).arrayBuffer())
  const [regular, bold, italic] = await Promise.all([get(regularUrl), get(boldUrl), get(italicUrl)])
  return { regular, bold, italic }
}
