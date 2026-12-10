import { newChart } from './charts/builder'
import type { Dataset } from './data/dataset'
import type { Project } from './projects'
import { newTest } from './stats/testOut'
import { newTable } from './tables/table'

type T = (key: string, values?: Record<string, unknown>) => string

/** Nieuwe grafiek, tabel of toets bij een dataset; gedeeld door de uitvoerkolom en het opdrachtenmenu. */
export function addChart(project: Project, ds: Dataset, t: T) {
  const chart = newChart(ds, 'scatter', t('chart.defaultName', { n: (project.charts?.length ?? 0) + 1 }))
  ;(project.charts ??= []).push(chart)
  ds.currentOutput = chart.id
  return chart
}
export function addTable(project: Project, ds: Dataset, t: T) {
  const table = newTable(ds, ds.groups.length ? 'means' : 'data', t('table.defaultName', { n: (project.tables?.length ?? 0) + 1 }))
  ;(project.tables ??= []).push(table)
  ds.currentOutput = table.id
  return table
}
export function addTest(project: Project, ds: Dataset, t: T) {
  const test = newTest(ds, 'ttest', t('test.defaultName', { n: (project.tests?.length ?? 0) + 1 }))
  ;(project.tests ??= []).push(test)
  ds.currentOutput = test.id
  return test
}
