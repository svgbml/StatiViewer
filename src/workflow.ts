import { ref } from 'vue'
import { type Chart, newChart, seriesOptions } from './charts/builder'
import { type Dataset, parseNumber } from './data/dataset'
import { isIndependent, quantityOf } from './data/quantity'
import type { Project } from './projects'
import { type TestOut, newTest } from './stats/testOut'
import { type TableOut, newTable } from './tables/table'

/**
 * Sneller werken (v0.55.0, ADR 0047): een voorstel na het plakken, twee versies vergelijken en een
 * herinnering voor een reservekopie. Alles zonder scherm, zodat het te testen is.
 */

// ---------- Voorstel na het plakken (193) ----------

export type SetupKind = 'line' | 'groups' | 'single'
export interface Setup {
  kind: SetupKind
  chart: Chart
  table: TableOut
  test: TestOut | null
  /** Rechte lijn in de statistiek van de dataset (bij een standaardreeks). */
  regression: { x: string; y: string } | null
}

export interface SetupNames {
  chart: string
  table: string
  test: string
}

const hasData = (ds: Dataset) => ds.rows.some((r) => r.some((c) => c.trim()))

/** Een kolom die steeds oploopt of steeds afloopt (0, 250, 500 …) is een x-reeks, geen meting. */
function steady(ds: Dataset, index: number) {
  const v = ds.rows.map((r) => parseNumber(r[index] ?? '')).filter((x): x is number => x !== null)
  if (v.length < 3) return false
  const d = v.slice(1).map((x, i) => x - v[i]!)
  return d.every((x) => x > 0) || d.every((x) => x < 0)
}

/**
 * Wat past bij deze gegevens: een onafhankelijke x (concentratie, tijd) met metingen wordt een
 * spreidingsdiagram met rechte lijn; groepen of losse meetkolommen worden een staafdiagram met een toets;
 * één meetkolom wordt een histogram.
 */
export function suggestSetup(ds: Dataset, names: SetupNames): Setup | null {
  if (!hasData(ds)) return null
  const numeric = seriesOptions(ds).filter((o) => o.kind === 'number').map((o) => o.value)
  if (!numeric.length) return null
  const scatter = newChart(ds, 'scatter', names.chart)
  const xCol = scatter.x?.startsWith('c:') ? ds.columns.find((c) => c.id === scatter.x!.slice(2)) : undefined
  const independentX = !!xCol && xCol.kind === 'number' && isIndependent(quantityOf(xCol))
  const y = scatter.y[0]

  const xSeries = !!xCol && xCol.kind === 'number' && !ds.groups.length && steady(ds, ds.columns.indexOf(xCol))
  if (scatter.x && y && (independentX || (numeric.length === 2 && xSeries))) {
    scatter.show.trendline = true
    scatter.trend = { ...scatter.trend, type: 'linear' }
    return { kind: 'line', chart: scatter, table: newTable(ds, 'data', names.table), test: null, regression: { x: scatter.x, y } }
  }

  const series = numeric.filter((v) => !(independentX && v === scatter.x))
  if (series.length >= 2) {
    const bar = newChart(ds, 'bar', names.chart)
    const kind = series.length === 2 ? 'ttest' : 'anova'
    const test = { ...newTest(ds, kind, names.test), series: series.slice(0, kind === 'ttest' ? 2 : 8) }
    return { kind: 'groups', chart: bar, table: newTable(ds, ds.groups.length ? 'means' : 'summary', names.table), test, regression: null }
  }
  return { kind: 'single', chart: newChart(ds, 'histogram', names.chart), table: newTable(ds, 'summary', names.table), test: null, regression: null }
}

/** Neemt het voorstel over in het project; de grafiek komt open te staan. */
export function applySetup(project: Project, ds: Dataset, s: Setup) {
  ;(project.charts ??= []).push(s.chart)
  ;(project.tables ??= []).push(s.table)
  if (s.test) (project.tests ??= []).push(s.test)
  if (s.regression && !ds.regression) ds.regression = { ...s.regression, origin: false }
  ds.currentOutput = s.chart.id
  ds.setupSeen = true
}

// ---------- Twee versies vergelijken (196) ----------

export type Change =
  | { kind: 'datasetAdded' | 'datasetRemoved'; name: string }
  | { kind: 'datasetRenamed'; from: string; to: string }
  | { kind: 'cells'; dataset: string; changed: number; examples: { row: number; column: string; from: string; to: string }[] }
  | { kind: 'rows'; dataset: string; from: number; to: number }
  | { kind: 'columnAdded' | 'columnRemoved'; dataset: string; name: string }
  | { kind: 'outputAdded' | 'outputRemoved' | 'outputChanged'; type: 'charts' | 'tables' | 'tests' | 'figures' | 'schemas'; name: string }

/** Wat er tussen `before` en `after` veranderd is, op naam en op id (zodat hernoemen geen nieuw iets is). */
export function diffProjects(before: Project, after: Project): Change[] {
  const out: Change[] = []
  const old = new Map(before.datasets.map((d) => [d.id, d]))
  for (const d of after.datasets) {
    const o = old.get(d.id)
    if (!o) {
      out.push({ kind: 'datasetAdded', name: d.name })
      continue
    }
    if (o.name !== d.name) out.push({ kind: 'datasetRenamed', from: o.name, to: d.name })
    const oldCols = new Map(o.columns.map((c, i) => [c.id, i]))
    const newCols = new Set(d.columns.map((c) => c.id))
    for (const c of d.columns) if (!oldCols.has(c.id)) out.push({ kind: 'columnAdded', dataset: d.name, name: c.name })
    for (const c of o.columns) if (!newCols.has(c.id)) out.push({ kind: 'columnRemoved', dataset: d.name, name: c.name })
    if (o.rows.length !== d.rows.length) out.push({ kind: 'rows', dataset: d.name, from: o.rows.length, to: d.rows.length })
    // Cellen in kolommen die in beide versies bestaan; berekende kolommen tellen niet mee (die volgen vanzelf).
    let changed = 0
    const examples: { row: number; column: string; from: string; to: string }[] = []
    const rows = Math.min(o.rows.length, d.rows.length)
    d.columns.forEach((c, j) => {
      const i = oldCols.get(c.id)
      if (i === undefined || c.formula) return
      for (let r = 0; r < rows; r++) {
        const a = o.rows[r]?.[i] ?? ''
        const b = d.rows[r]?.[j] ?? ''
        if (a === b) continue
        changed++
        if (examples.length < 5) examples.push({ row: r + 1, column: c.name, from: a, to: b })
      }
    })
    if (changed) out.push({ kind: 'cells', dataset: d.name, changed, examples })
  }
  const now = new Set(after.datasets.map((d) => d.id))
  for (const d of before.datasets) if (!now.has(d.id)) out.push({ kind: 'datasetRemoved', name: d.name })

  for (const type of ['charts', 'tables', 'tests', 'figures', 'schemas'] as const) {
    const a = new Map(((before[type] ?? []) as { id: string; name: string }[]).map((x) => [x.id, x]))
    const b = (after[type] ?? []) as { id: string; name: string }[]
    for (const x of b) {
      const y = a.get(x.id)
      if (!y) out.push({ kind: 'outputAdded', type, name: x.name })
      else if (JSON.stringify(y) !== JSON.stringify(x)) out.push({ kind: 'outputChanged', type, name: x.name })
    }
    const ids = new Set(b.map((x) => x.id))
    for (const y of a.values()) if (!ids.has(y.id)) out.push({ kind: 'outputRemoved', type, name: y.name })
  }
  return out
}

// ---------- Herinnering voor een reservekopie (199) ----------

export const REMIND_AFTER = 7 * 24 * 3600_000
export const SNOOZE = 3 * 24 * 3600_000
const key = (id: string) => `stativiewer-backup:${id}`

interface BackupState {
  at?: number
  snoozeUntil?: number
}
function read(id: string): BackupState {
  try {
    return JSON.parse(localStorage.getItem(key(id)) ?? '{}') as BackupState
  } catch {
    return {}
  }
}
function write(id: string, s: BackupState) {
  try {
    localStorage.setItem(key(id), JSON.stringify(s))
  } catch {
    // Opslag vol of uitgeschakeld: dan maar geen herinnering.
  }
}

/** Telt op bij elke reservekopie, zodat een open herinnering verdwijnt. */
export const backupMade = ref(0)
/** Een reservekopie (projectbestand of Excel) is gemaakt. */
export function markBackup(id: string, now = Date.now()) {
  write(id, { at: now })
  backupMade.value++
}
export function snoozeBackup(id: string, now = Date.now()) {
  write(id, { ...read(id), snoozeUntil: now + SNOOZE })
}

/** Dagen sinds de laatste reservekopie (of sinds het begin), als er een herinnering hoort; anders null. */
export function backupReminder(p: Project, now = Date.now()): number | null {
  const s = read(p.id)
  const since = s.at ?? p.createdAt
  if (s.snoozeUntil && now < s.snoozeUntil) return null
  if (p.updatedAt <= since) return null
  if (!p.datasets.some(hasData)) return null
  return now - since >= REMIND_AFTER ? Math.floor((now - since) / (24 * 3600_000)) : null
}
