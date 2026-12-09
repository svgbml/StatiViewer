import type { TopLevelSpec } from 'vega-lite'
import { type Dataset, newId } from '../data/dataset'
import type { OutputSettings } from '../output'
import { type BuildOptions, type Chart, STYLES, buildSpec, normalizeChart } from './builder'

/** Een figuur: meerdere grafieken als panelen, eventueel uit verschillende datasets. */
export interface Figure extends OutputSettings {
  id: string
  name: string
  /** Ids van grafieken, in de volgorde van de panelen. */
  panels: string[]
  /** Aantal panelen naast elkaar. */
  columns: number
  letters: boolean
  caption: string
}

export function newFigure(name: string, panels: string[] = []): Figure {
  // Standaard twee naast elkaar; bij één paneel kapt buildFigureSpec dat af op één.
  return { id: newId(), name, panels, columns: 2, letters: true, caption: '' }
}

export function panelLetter(i: number) {
  return String.fromCharCode(65 + (i % 26))
}

/** De grafieken die nog bestaan, met hun dataset, in de volgorde van de figuur. */
export function figurePanels(figure: Figure, charts: Chart[], datasets: Dataset[]) {
  return figure.panels.flatMap((id) => {
    const chart = charts.find((c) => c.id === id)
    const ds = chart && datasets.find((d) => d.id === chart.datasetId)
    return chart && ds ? [{ chart, ds }] : []
  })
}

/** Zet de panelen naast en onder elkaar in één Vega-Lite-definitie, met letters A, B, C. */
export function buildFigureSpec(figure: Figure, charts: Chart[], datasets: Dataset[], opts: BuildOptions): TopLevelSpec | null {
  const panels = figurePanels(figure, charts, datasets)
  if (!panels.length) return null
  const first = normalizeChart({ ...panels[0]!.chart })
  // De opmaak (lettergrootte, lettertype) komt van het eerste paneel.
  let config: unknown
  const specs = panels.map(({ chart, ds }, i) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { $schema, config: own, title, ...rest } = buildSpec(ds, chart, opts) as any
    void $schema
    config ??= own
    const text0 = typeof title?.text === 'string' ? title.text : ''
    const text = figure.letters ? (text0 ? `${panelLetter(i)}   ${text0}` : panelLetter(i)) : text0
    return text ? { ...rest, title: { text, anchor: 'start', fontWeight: 700 } } : rest
  })
  return {
    $schema: 'https://vega.github.io/schema/vega-lite/v6.json',
    columns: Math.max(1, Math.min(figure.columns, specs.length)),
    concat: specs,
    spacing: STYLES[first.style].fontSize * 2,
    config,
  } as TopLevelSpec
}
