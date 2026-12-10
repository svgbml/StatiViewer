import type { TopLevelSpec } from 'vega-lite'

/**
 * Een grafiek als los HTML-bestand dat zonder internet werkt (v0.34.0, ADR 0026): Vega zit erin,
 * met de waarde bij elk punt als je de muis erop houdt, en bij spreidings- en lijndiagrammen
 * inzoomen met scrollen en verschuiven met slepen.
 */

type Node = Record<string, unknown>

/** Voegt tooltips toe, en bij `zoom` inzoomen en schuiven op de eerste laag met punten of een lijn. */
export function interactiveSpec(spec: TopLevelSpec, zoom: boolean): TopLevelSpec {
  const copy = JSON.parse(JSON.stringify(spec)) as Node
  const config = (copy.config ??= {}) as Node
  config.mark = { ...((config.mark as Node) ?? {}), tooltip: true }
  if (zoom) {
    // Bij inzoomen blijven punten en lijnen binnen het grafiekvlak; de grafiek zet clip soms zelf uit.
    const clipAll = (node: Node) => {
      if (typeof node.mark === 'string') node.mark = { type: node.mark, clip: true }
      else if (node.mark) node.mark = { ...(node.mark as Node), clip: true }
      for (const child of (node.layer as Node[] | undefined) ?? []) clipAll(child)
    }
    clipAll(copy)
    const find = (node: Node): Node | null => {
      const mark = node.mark
      const type = typeof mark === 'string' ? mark : (mark as Node | undefined)?.type
      if ((type === 'point' || type === 'line' || type === 'circle') && node.encoding) return node
      for (const child of (node.layer as Node[] | undefined) ?? []) {
        const hit = find(child)
        if (hit) return hit
      }
      return null
    }
    const target = find(copy)
    if (target) target.params = [...((target.params as Node[] | undefined) ?? []), { name: 'zoom', select: 'interval', bind: 'scales' }]
  }
  return copy as unknown as TopLevelSpec
}

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
/** JSON in een script-blok: `<` als <, zodat de tekst het blok nooit kan sluiten. */
export const scriptJson = (v: unknown) => JSON.stringify(v).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')

export function chartHtml(o: { title: string; caption: string; vegaSpec: unknown; numberLocale: unknown; vegaJs: string; lang: string; hint: string }) {
  const js = o.vegaJs.replace(/<\/script/gi, '<\\/script')
  return `<!DOCTYPE html>
<html lang="${o.lang === 'en' ? 'en' : 'nl'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(o.title)}</title>
<style>body{font-family:Arial,Helvetica,sans-serif;margin:24px;color:#111827}#chart svg{max-width:100%;height:auto}p{font-size:14px;max-width:60em}.hint{color:#6B7280;font-size:12px}</style>
</head>
<body>
<div id="chart"></div>
${o.caption ? `<p>${escapeHtml(o.caption)}</p>` : ''}
<p class="hint">${escapeHtml(o.hint)}</p>
<script>${js}</script>
<script>
new vega.View(vega.parse(${scriptJson(o.vegaSpec)}), { renderer: 'svg', container: '#chart', hover: true, locale: { number: ${scriptJson(o.numberLocale)} } }).runAsync();
</script>
</body>
</html>
`
}
