import type { ChartType } from '../charts/builder'
import { type Dataset, datasetFromRows } from './dataset'

export type TemplateId = 'standard' | 'growth' | 'groups'

const HEADERS: Record<'nl' | 'en', Record<TemplateId, string[]>> = {
  nl: {
    standard: ['Concentratie (mg/L)', 'Abs 1', 'Abs 2', 'Abs 3'],
    growth: ['Tijd (h)', 'OD600 1', 'OD600 2', 'OD600 3'],
    groups: ['Behandeling', 'Meting 1', 'Meting 2', 'Meting 3'],
  },
  en: {
    standard: ['Concentration (mg/L)', 'Abs 1', 'Abs 2', 'Abs 3'],
    growth: ['Time (h)', 'OD600 1', 'OD600 2', 'OD600 3'],
    groups: ['Treatment', 'Measurement 1', 'Measurement 2', 'Measurement 3'],
  },
}
const GROUP_NAMES = { nl: ['Controle', 'Behandeld'], en: ['Control', 'Treated'] }
const ROWS: Record<TemplateId, number> = { standard: 6, growth: 8, groups: 2 }

export const TEMPLATE_CHART: Record<TemplateId, ChartType> = { standard: 'scatter', growth: 'line', groups: 'bar' }

/** Een lege dataset met de kolommen, eenheden en herhalingen al goed ingesteld. */
export function templateDataset(id: TemplateId, name: string, locale: string): Dataset {
  const lang = locale === 'en' ? 'en' : 'nl'
  const header = HEADERS[lang][id]
  const rows = Array.from({ length: ROWS[id] }, (_, i) => header.map((_, j) => (id === 'groups' && j === 0 ? GROUP_NAMES[lang][i]! : '')))
  // Alleen de kopregel inlezen: lege rijen zouden worden weggehaald.
  const ds = datasetFromRows(name, [header], true)
  ds.rows = rows
  ds.columns[0]!.kind = id === 'groups' ? 'text' : 'number'
  return ds
}
