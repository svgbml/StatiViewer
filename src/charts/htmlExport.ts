import { type TopLevelSpec, compile } from 'vega-lite'
// Vega als losse tekst, zodat het HTML-bestand zonder internet werkt. Alleen geladen bij deze export.
import vegaJs from '../../node_modules/vega/build/vega.min.js?raw'
import { chartHtml, interactiveSpec } from '../export/html'
import { numberLocale } from './render'

export function exportHtml(spec: TopLevelSpec, o: { title: string; caption: string; locale: string; lang: string; zoom: boolean; hint: string }) {
  let vegaSpec: unknown
  try {
    vegaSpec = compile(interactiveSpec(spec, o.zoom)).spec
  } catch {
    // Lukt inzoomen bij deze grafiek niet, dan alleen de tooltips.
    vegaSpec = compile(interactiveSpec(spec, false)).spec
  }
  const html = chartHtml({ title: o.title, caption: o.caption, vegaSpec, numberLocale: numberLocale(o.locale), vegaJs, lang: o.lang, hint: o.hint })
  return new Blob([html], { type: 'text/html' })
}
