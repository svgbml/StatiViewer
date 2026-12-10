import type { Lang } from '../i18n'
import en from '../locales/en.json'
import nl from '../locales/nl.json'
import type { Project } from '../projects'

/**
 * Een voorstel voor de methodensectie (v0.35.0, ADR 0027): wat de site weet over hoe de gegevens zijn
 * verwerkt (foutbalken, toetsen, correcties, trendlijnen, modellen, uitgesloten waarden), in gewone zinnen.
 * Het blijft een voorstel: de werkwijze in het lab staat niet in de site en moet de student zelf schrijven.
 */

export const SITE_URL = 'https://svgbml.github.io/StatiViewer/'

type MW = typeof nl.methods
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ''))
/** "a", "a en b", "a, b en c". */
function list(items: string[], and: string) {
  if (items.length <= 1) return items.join('')
  return `${items.slice(0, -1).join(', ')} ${and} ${items[items.length - 1]}`
}

export function citation(lang: Lang, version: string, year: number) {
  const w: MW = (lang === 'en' ? en : nl).methods
  const v = version.replace(/^v/, '')
  return {
    apa: fill(w.citation, { version: v, year, url: SITE_URL }),
    inText: `(StatiViewer, ${year})`,
    bibtex: `@misc{stativiewer,\n  title = {StatiViewer},\n  note = {${w.versionWord} ${v}, ${w.softwareWord}},\n  year = {${year}},\n  howpublished = {\\url{${SITE_URL}}}\n}\n`,
  }
}

export function methodsParagraphs(project: Project, lang: Lang, version: string, year: number): string[] {
  const w: MW = (lang === 'en' ? en : nl).methods
  const out: string[] = []
  const charts = project.charts ?? []
  const tests = project.tests ?? []

  // Gemiddelde ± spreiding, als er grafieken met foutbalken of tabellen met gemiddelden zijn.
  const errs = [...new Set(charts.filter((c) => c.show?.errorBars && ['bar', 'scatter', 'line'].includes(c.type) && (c.y ?? []).some((y) => y.startsWith('g:')) && !c.errorCols?.y).map((c) => c.errorBars))]
  const means = (project.tables ?? []).some((t) => t.kind === 'means')
  if (errs.length || means) {
    const sizes = new Set(project.datasets.flatMap((d) => d.groups.map((g) => d.columns.filter((c) => c.group === g.id).length)))
    const n = sizes.size === 1 ? [...sizes][0]! : 0
    const err = list((errs.length ? errs : ['sd']).map((e) => w.errs[e as keyof MW['errs']]), w.or)
    out.push(fill(n > 1 ? w.dataMeanN : w.dataMean, { err, n }))
  }

  // Toetsen, elke soort één keer.
  const kinds: string[] = []
  for (const t of tests) {
    const key = t.kind === 'ttest' ? (t.welch ? 'ttestWelch' : 'ttestStudent') : t.kind === 'anova' && t.posthoc !== false && t.series.length >= 3 ? 'anovaTukey' : t.kind === 'chisq' && t.expected?.trim() ? (t.expected.trim().toLowerCase() === 'hw' ? 'hardyWeinberg' : 'chisqRatio') : t.kind
    const text = w.tests[key as keyof MW['tests']]
    if (text && !kinds.includes(text)) kinds.push(text)
  }
  if (kinds.length) {
    out.push(fill(w.testsUsed, { list: list(kinds, w.and) }))
    out.push(w.alpha)
  }
  const corrections = [...new Set((project.tables ?? []).filter((t) => t.kind === 'tests' && t.correction).map((t) => (t.correction === 'bonferroni' ? 'Bonferroni' : 'Holm')))]
  if (corrections.length) out.push(fill(w.correction, { method: list(corrections, w.or) }))

  // Trendlijnen en ijklijnen.
  const fits: string[] = []
  const moving: string[] = []
  const addFit = (type: string, degree?: number, period?: number) => {
    const text = fill(w.trends[type as keyof MW['trends']] ?? '', { degree: degree ?? 2, period: period ?? 2 })
    const target = type === 'movingAverage' ? moving : fits
    if (text && !target.includes(text)) target.push(text)
  }
  for (const c of charts) if (c.show?.trendline && (c.type === 'scatter' || c.type === 'line') && c.trend) addFit(c.trend.type, c.trend.degree, c.trend.period)
  for (const d of project.datasets) if (d.regression?.x && d.regression.y) addFit(d.regression.type ?? 'linear', d.regression.degree, d.regression.period)
  if (fits.length) out.push(fill(w.fits, { list: list(fits, w.and) }))
  if (moving.length) out.push(fill(w.moving, { list: list(moving, w.and) }))
  if (charts.some((c) => c.show?.band && c.show?.trendline && (c.trend?.type === 'linear' || c.trend?.type === 'polynomial'))) out.push(w.band)

  // Modellen.
  const models = [...new Set(project.datasets.map((d) => d.model?.kind).filter((k): k is NonNullable<typeof k> => !!k && project.datasets.some((d) => d.model?.kind === k && (d.model.y || d.model.samples?.length || d.model.time || d.model.xs.length >= 2))))]
  if (models.length) out.push(fill(w.modelsUsed, { list: list(models.map((k) => w.models[k]), w.and) }))

  // Uitschieters en uitgesloten waarden.
  const methods = [...new Set(project.datasets.map((d) => d.outlierMethod).filter((m): m is 'iqr' | 'mad' | 'esd' | 'auto' => !!m))]
  if (methods.length) out.push(fill(w.outliers, { method: list(methods.map((m) => w.outlierMethods[m]), w.or) }))
  const excluded = project.datasets.reduce((a, d) => a + d.rows.reduce((b, r) => b + r.filter((c) => c.startsWith('⊘')).length, 0), 0)
  if (excluded) out.push(fill(excluded === 1 ? w.excludedOne : w.excludedMany, { n: excluded }))

  out.push(fill(w.software, { version: version.replace(/^v/, ''), year }))
  return out
}
