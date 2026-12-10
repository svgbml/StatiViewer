import type { TopLevelSpec } from 'vega-lite'

import { type BuildOptions, buildSpec, normalizeChart } from '../charts/builder'
import { buildFigureSpec, figurePanels } from '../charts/figure'
import { schemaSvg } from '../charts/schema'
import { cellText } from '../data/dataset'
import { calcView } from '../data/checks'
import { type Lang } from '../i18n'
import { outputLocales } from '../output'
import type { Project } from '../projects'
import { DUTCH_TEST, type TestWords, runTest, testRows } from '../stats/testOut'
import { type BuiltTable, DUTCH, type RenderOptions, type Words, buildTable } from '../tables/table'
import { citation, methodsParagraphs } from './methods'
import { resultsParagraphs } from './results'

/**
 * Het verslag als een rij blokken, los van het bestandsformaat (v0.35.0, ADR 0027). Word, PDF, LaTeX,
 * PowerPoint, afdrukken en de poster gebruiken allemaal deze rij, zodat de nummers van tabellen en
 * figuren overal gelijk zijn, ook in de editors van de site.
 */

/** Woorden in één uitvoertaal. */
export interface ReportWords {
  table: Words
  test: TestWords
  chart: BuildOptions['words']
  /** "Tabel {n}." en "Figuur {n}." */
  tablePrefix: (n: number) => string
  figurePrefix: (n: number) => string
  results: string
  notes: string
  data: string
  made: (date: string) => string
  methods: string
  appendix: string
  references: string
  /** Verslagopzet (v0.52.0). */
  introduction?: string
  introHint?: string
  discussion?: string
  discussionHint?: string
}

export interface ReportOptions {
  /** Taal van de site; een uitvoer zonder eigen taal volgt die. */
  site: string
  words: (lang: Lang) => ReportWords
  notes: boolean
  /** Ook de ingevoerde gegevens als tabel (in de bijlage, zodat de andere nummers gelijk blijven). */
  data: boolean
  /** Een voorstel voor de methodensectie en een verwijzing naar StatiViewer. */
  methods?: boolean
  date?: Date
  version?: string
  /** Alleen de nummers: geen grafieken, schema's en tabellen opbouwen. */
  light?: boolean
  /**
   * Verslagopzet (v0.52.0): inleiding en discussie als lege secties, de resultaten in lopende tekst
   * en de ruwe gegevens altijd als bijlage.
   */
  outline?: boolean
}

export type ImageSource = { spec: TopLevelSpec; locale: string } | { svg: string }

export type Block =
  | { kind: 'title'; text: string; sub: string }
  | { kind: 'heading'; text: string }
  | { kind: 'text'; text: string; bold?: boolean; italic?: boolean }
  | { kind: 'table'; id: string; number: number; prefix: string; caption: string; table: BuiltTable; render: RenderOptions }
  | { kind: 'image'; id: string; number: number; prefix: string; caption: string; source: ImageSource; /** Alt-tekst (v0.50.0). */ alt?: string }

export interface Report {
  title: string
  lang: Lang
  blocks: Block[]
}

const EMPTY: BuiltTable = { keys: [], headers: [], rows: [], values: [], align: [], decimals: [] }
const langOf = (site: string): Lang => (site === 'en' ? 'en' : 'nl')

export function buildReport(project: Project, o: ReportOptions): Report {
  const site = o.site
  const lang = langOf(site)
  const siteWords = o.words(lang)
  const date = o.date ?? new Date()
  const dateText = date.toLocaleDateString(site, { day: 'numeric', month: 'long', year: 'numeric' })
  const blocks: Block[] = [{ kind: 'title', text: project.name, sub: siteWords.made(dateText) }]
  let tableNo = 0
  let figureNo = 0
  const table = (id: string, w: ReportWords, caption: string, t: BuiltTable, render: RenderOptions): Block => ({ kind: 'table', id, number: ++tableNo, prefix: w.tablePrefix(tableNo), caption, table: t, render })
  const image = (id: string, w: ReportWords, caption: string, source: ImageSource): Block => ({ kind: 'image', id, number: ++figureNo, prefix: w.figurePrefix(figureNo), caption, source })

  const outline = !!o.outline && !o.light
  const results = outline ? resultsParagraphs(project, site) : new Map<string, string[]>()
  if (outline) blocks.push({ kind: 'heading', text: siteWords.introduction ?? '' }, { kind: 'text', text: siteWords.introHint ?? '', italic: true })

  // Methode: eerst de schema's, dan het voorstel voor de tekst.
  const schemas = project.schemas ?? []
  if (schemas.length || o.methods || outline) blocks.push({ kind: 'heading', text: siteWords.methods })
  for (const s of schemas) if (s.steps.length) blocks.push(image(s.id, siteWords, s.caption || s.name, { svg: o.light ? '' : schemaSvg(s) }))
  if (o.methods) for (const p of methodsParagraphs(project, lang, o.version ?? '', date.getFullYear())) blocks.push({ kind: 'text', text: p })

  for (const ds of project.datasets.map(calcView)) {
    blocks.push({ kind: 'heading', text: `${siteWords.results}: ${ds.name}` })
    for (const p of results.get(ds.id) ?? []) blocks.push({ kind: 'text', text: p })
    if (o.notes && ds.notes?.trim()) {
      blocks.push({ kind: 'text', text: siteWords.notes, bold: true })
      for (const line of ds.notes.trim().split(/\r?\n/)) blocks.push({ kind: 'text', text: line })
    }
    for (const tab of (project.tables ?? []).filter((x) => x.datasetId === ds.id)) {
      const loc = outputLocales(site, tab)
      const w = o.words(loc.words)
      const tests = tab.kind === 'tests' && !o.light ? testRows(ds, (project.tests ?? []).filter((x) => x.datasetId === ds.id), loc.numbers, w.test, tab.correction) : []
      const built = o.light ? EMPTY : buildTable(ds, tab, loc.numbers, w.table, tests)
      blocks.push(table(tab.id, w, tab.caption || tab.name, built, { style: tab.style ?? 'apa', merge: !!tab.merge, firstLine: !!tab.firstLine }))
    }
    for (const chart of (project.charts ?? []).filter((x) => x.datasetId === ds.id)) {
      const c = normalizeChart({ ...chart })
      const loc = outputLocales(site, c)
      const w = o.words(loc.words)
      const spec = o.light ? ({} as TopLevelSpec) : buildSpec(ds, c, { locale: loc.numbers, words: w.chart, datasets: project.datasets.map(calcView) })
      blocks.push({ ...image(c.id, w, c.caption || c.name, { spec, locale: loc.numbers }), alt: c.alt?.trim() || undefined } as Block)
    }
    for (const test of (project.tests ?? []).filter((x) => x.datasetId === ds.id)) {
      const loc = outputLocales(site, test)
      const w = o.words(loc.words)
      const r = runTest(ds, test, loc.numbers, w.test)
      if (!r) continue
      blocks.push(table(test.id, w, test.caption || test.name, r.table, { style: 'practicum' }))
      // In de opzet staat deze zin al in de lopende tekst bovenaan.
      if (!outline) blocks.push({ kind: 'text', text: [r.sentence, r.effectSentence].filter(Boolean).join(' ') })
      if (r.warning) blocks.push({ kind: 'text', text: r.warning, italic: true })
      if (r.posthoc) {
        blocks.push(table(`${test.id}#posthoc`, w, w.test.tukey, r.posthoc.table, { style: 'practicum' }))
        if (!outline) blocks.push({ kind: 'text', text: r.posthoc.sentence })
      }
    }
  }

  for (const fig of project.figures ?? []) {
    if (!figurePanels(fig, project.charts ?? [], project.datasets).length) continue
    const loc = outputLocales(site, fig)
    const w = o.words(loc.words)
    const spec = o.light ? ({} as TopLevelSpec) : buildFigureSpec(fig, project.charts ?? [], project.datasets.map(calcView), { locale: loc.numbers, words: w.chart, datasets: project.datasets.map(calcView) })
    if (spec) blocks.push(image(fig.id, w, fig.caption || fig.name, { spec, locale: loc.numbers }))
  }

  if (outline) blocks.push({ kind: 'heading', text: siteWords.discussion ?? '' }, { kind: 'text', text: siteWords.discussionHint ?? '', italic: true })

  // Bijlage met de gegevens: achteraan, zodat de nummers hierboven niet verschuiven.
  const withData = o.data || outline ? project.datasets.filter((ds) => ds.rows.some((r) => r.some((c) => c.trim()))) : []
  if (withData.length) blocks.push({ kind: 'heading', text: siteWords.appendix })
  for (const ds of withData) {
    const t: BuiltTable = {
      keys: ds.columns.map((c) => c.id),
      headers: ds.columns.map((c) => (c.unit ? `${c.name} (${c.unit})` : c.name)),
      rows: ds.rows.filter((r) => r.some((c) => c.trim())).map((r) => r.map(cellText)),
      values: [],
      align: ds.columns.map((c) => (c.kind === 'number' ? 'right' : 'left')),
      decimals: [],
    }
    blocks.push(table(`data:${ds.id}`, siteWords, `${siteWords.data}: ${ds.name}`, t, {}))
  }

  if (o.methods) blocks.push({ kind: 'heading', text: siteWords.references }, { kind: 'text', text: citation(lang, o.version ?? '', date.getFullYear()).apa })
  return { title: project.name, lang, blocks }
}

const PLAIN: ReportWords = {
  table: DUTCH,
  test: DUTCH_TEST,
  chart: { count: '', value: '' },
  tablePrefix: (n) => `Tabel ${n}.`,
  figurePrefix: (n) => `Figuur ${n}.`,
  results: '',
  notes: '',
  data: '',
  made: () => '',
  methods: '',
  appendix: '',
  references: '',
}

/** Het nummer van elke tabel, grafiek, figuur en elk schema in het verslag, op id. */
export function reportNumbers(project: Project) {
  const out = new Map<string, { kind: 'table' | 'figure'; n: number }>()
  for (const b of buildReport(project, { site: 'nl', words: () => PLAIN, notes: false, data: false, light: true }).blocks)
    if (b.kind === 'table') out.set(b.id, { kind: 'table', n: b.number })
    else if (b.kind === 'image') out.set(b.id, { kind: 'figure', n: b.number })
  return out
}
