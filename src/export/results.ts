import { normalizeChart, refLabel } from '../charts/builder'
import { calcView } from '../data/checks'
import type { Dataset } from '../data/dataset'
import { decimalsOf, significant } from '../format'
import type { Lang } from '../i18n'
import en from '../locales/en.json'
import nl from '../locales/nl.json'
import { outputLocales } from '../output'
import type { Project } from '../projects'
import { calibrate } from '../stats/calibration'
import { resolveRef } from '../stats/stats'
import { runTest } from '../stats/testOut'
import { tableColumns } from '../tables/table'
import { reportNumbers } from './report'

/**
 * Het verslag schrijven (v0.52.0, ADR 0044): een voorstel voor de resultaten in lopende tekst en een
 * controlelijst. Beide lezen alleen het project; de student past de tekst zelf aan.
 */

type RW = typeof nl.results
const words = (lang: Lang): RW => (lang === 'en' ? en : nl).results
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ''))
function list(items: string[], and: string) {
  if (items.length <= 1) return items.join('')
  return `${items.slice(0, -1).join(', ')} ${and} ${items[items.length - 1]}`
}

/** Per dataset (op id) de alinea's voor de resultatensectie, met de nummers van tabellen en figuren. */
export function resultsParagraphs(project: Project, site: string): Map<string, string[]> {
  const lang: Lang = site === 'en' ? 'en' : 'nl'
  const w = words(lang)
  const numbers = reportNumbers(project)
  const ref = (id: string) => {
    const n = numbers.get(id)
    return n ? fill(n.kind === 'table' ? w.table : w.figure, { n: n.n }) : ''
  }
  const out = new Map<string, string[]>()
  for (const ds of project.datasets.map(calcView)) {
    const parts: string[] = []
    const ids = [...(project.tables ?? []), ...(project.charts ?? [])].filter((x) => x.datasetId === ds.id).map((x) => x.id)
    const testIds = (project.tests ?? []).filter((x) => x.datasetId === ds.id).map((x) => x.id)
    const refs = [...ids, ...testIds].map(ref).filter(Boolean)
    if (refs.length) parts.push(fill(refs.length === 1 ? w.shownOne : w.shownMany, { name: ds.name, list: list(refs, w.and) }))

    // De ijklijn of regressielijn, als die er is.
    const r = ds.regression
    const xr = r?.x ? resolveRef(ds, r.x) : null
    const yr = r?.y ? resolveRef(ds, r.y) : null
    if (r && xr && yr && (!r.type || r.type === 'linear')) {
      const c = calibrate(ds, xr, yr, r.origin, r.range)
      if (c) {
        const loc = outputLocales(site, {})
        const num = (v: number) => significant(v, 4, loc.numbers).replace(/^-/, '−')
        const b = c.fit.intercept
        const eq = c.fit.throughOrigin ? `y = ${num(c.fit.slope)}·x` : `y = ${num(c.fit.slope)}·x ${b < 0 ? '−' : '+'} ${num(Math.abs(b))}`
        parts.push(fill(w.line, { y: refLabel(ds, r.y), x: refLabel(ds, r.x), eq, r2: significant(c.fit.r2, 4, loc.numbers), n: c.n }))
      }
    }

    // De toetsen, met hun zin uit de toetsuitvoer en de tabel erbij.
    for (const test of (project.tests ?? []).filter((x) => x.datasetId === ds.id)) {
      const loc = outputLocales(site, test)
      const res = runTest(ds, test, loc.numbers, (loc.words === 'en' ? en : nl).test.words)
      if (!res) continue
      const sentence = [res.sentence, res.effectSentence, res.posthoc?.sentence].filter(Boolean).join(' ')
      const t = ref(test.id)
      parts.push(t ? `${sentence.replace(/\.$/, '')} (${t}).` : sentence)
    }
    if (parts.length) out.set(ds.id, parts)
  }
  return out
}

/** Alles als één tekst, om te kopiëren. */
export function resultsText(project: Project, site: string) {
  const all = resultsParagraphs(project, site)
  return project.datasets.flatMap((d) => (all.has(d.id) ? [all.get(d.id)!.join(' ')] : [])).join('\n\n')
}

export type CheckKey = 'captions' | 'units' | 'alt' | 'decimals' | 'tableDecimals' | 'twice'
export interface ReportCheck {
  key: CheckKey
  ok: boolean
  /** Namen van wat er nog aan schort. */
  items: string[]
}

/** Typen met assen waarop een eenheid hoort. */
const AXES = ['scatter', 'line', 'bar', 'boxplot', 'violin', 'beeswarm', 'histogram']

function hasUnit(title: string) {
  return /[([]|\/|\bin\b/.test(title)
}

/** Een meetkolom met wisselend aantal decimalen: vaak een weggevallen nul (0,30 → 0,3). */
function unevenColumns(ds: Dataset) {
  return ds.columns.flatMap((c, i) => {
    if (c.kind !== 'number' || c.formula) return []
    const decs = new Set(ds.rows.map((r) => r[i] ?? '').filter((v) => v.trim() && !v.startsWith('⊘')).map(decimalsOf))
    return decs.size > 1 && Math.max(...decs) - Math.min(...decs) >= 1 && Math.max(...decs) > 0 ? [`${ds.name}: ${c.name}`] : []
  })
}

/** De controlelijst voor het verslag: bijschriften, eenheden op de assen, alt-teksten, decimalen en dubbele figuren. */
export function reportChecks(project: Project): ReportCheck[] {
  const charts = project.charts ?? []
  const named = [...(project.tables ?? []), ...charts, ...(project.figures ?? [])]
  const captions = named.filter((x) => !x.caption?.trim()).map((x) => x.name)

  const units: string[] = []
  for (const raw of charts) {
    const c = normalizeChart({ ...raw })
    const ds = project.datasets.find((d) => d.id === c.datasetId)
    if (!ds || !AXES.includes(c.type)) continue
    const y = c.yTitle?.trim() || (c.y.length === 1 ? refLabel(ds, c.y[0]!) : '')
    if (y && !hasUnit(y) && c.type !== 'histogram') units.push(`${c.name} (y)`)
    const numericX = (c.type === 'scatter' || c.type === 'line') && ds.columns.find((col) => `c:${col.id}` === c.x)?.kind === 'number'
    const x = c.type === 'histogram' ? c.xTitle?.trim() || refLabel(ds, c.y[0] ?? null) : numericX ? c.xTitle?.trim() || refLabel(ds, c.x) : ''
    if (x && !hasUnit(x)) units.push(`${c.name} (x)`)
  }

  const alt = charts.filter((c) => !c.alt?.trim()).map((c) => c.name)
  const decimals = project.datasets.flatMap(unevenColumns)
  const tableDecimals = (project.tables ?? []).flatMap((t) => {
    const ds = project.datasets.find((d) => d.id === t.datasetId)
    if (!ds) return []
    // Een gemiddelde krijgt standaard al één decimaal meer dan de metingen; daarboven is het schijnnauwkeurigheid.
    return tableColumns(ds, t.kind).some((c) => c.numeric && t.decimals[c.key] !== undefined && t.decimals[c.key]! > c.decimals + (t.kind === 'means' ? 0 : 1)) ? [t.name] : []
  })
  // Een grafiek die los én in een figuur staat, krijgt in het verslag twee nummers.
  const inFigure = new Set((project.figures ?? []).flatMap((f) => f.panels))
  const twice = charts.filter((c) => inFigure.has(c.id)).map((c) => c.name)

  const check = (key: CheckKey, items: string[]): ReportCheck => ({ key, ok: !items.length, items })
  return [check('captions', captions), check('units', units), check('decimals', decimals), check('tableDecimals', tableDecimals), check('twice', twice), check('alt', alt)]
}
