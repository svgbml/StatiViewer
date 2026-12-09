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
