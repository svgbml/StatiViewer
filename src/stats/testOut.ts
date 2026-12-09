import { type Dataset, newId, parseNumber } from '../data/dataset'
import { fixed, maxDecimals } from '../format'
import type { OutputSettings } from '../output'
import type { BuiltTable } from '../tables/table'
import { groupValues, resolveRef, series as seriesValues } from './stats'
import { anova, chiSquare, tTestIndependent, tTestPaired } from './tests'

export type TestKind = 'ttest' | 'paired' | 'anova' | 'chisq'

/** Een toets hoort bij precies één dataset. Reeksen zijn `c:<kolom-id>` of `g:<groep-id>`. */
export interface TestOut extends OutputSettings {
  id: string
  datasetId: string
  name: string
  kind: TestKind
  series: string[]
  /** Welch (geen gelijke varianties aangenomen) of Student. */
  welch: boolean
  caption: string
}

/** Woorden in de uitvoertaal; {x} wordt ingevuld. */
export interface TestWords {
  test: string
  statistic: string
  welch: string
  student: string
  paired: string
  anova: string
  chisq: string
  significant: string
  notSignificant: string
  ttestSentence: string
  pairedSentence: string
  anovaSentence: string
  chisqSentence: string
  lowExpected: string
  and: string
}

export const DUTCH_TEST: TestWords = {
  test: 'Toets',
  statistic: 'Toetsgrootheid',
  welch: 'Welch t-toets',
  student: 'Student t-toets',
  paired: 'Gepaarde t-toets',
  anova: 'One-way ANOVA',
  chisq: 'Chi-kwadraattoets',
  significant: 'significant',
  notSignificant: 'niet significant',
  ttestSentence: 'Het gemiddelde van {a} ({ma}; n = {na}) verschilt {sig} van dat van {b} ({mb}; n = {nb}): t({df}) = {t}, {p}.',
  pairedSentence: 'Het gemiddelde verschil tussen {a} en {b} ({d}; n = {n} paren) is {sig}: t({df}) = {t}, {p}.',
  anovaSentence: 'De gemiddelden van {groups} verschillen {sig}: F({df1}, {df2}) = {F}, {p}.',
  chisqSentence: 'De verdeling van de tellingen verschilt {sig} van wat bij toeval te verwachten is: χ²({df}) = {chi}, {p}.',
  lowExpected: 'Let op: een of meer verwachte aantallen zijn kleiner dan 5, dan is de chi-kwadraattoets minder betrouwbaar.',
  and: 'en',
}

export function newTest(ds: Dataset, kind: TestKind, name: string): TestOut {
  const numeric = [...ds.columns.filter((c) => c.kind === 'number' && !c.group).map((c) => `c:${c.id}`), ...ds.groups.map((g) => `g:${g.id}`)]
  const want = kind === 'anova' ? 3 : 2
  return { id: newId(), datasetId: ds.id, name, kind, series: numeric.slice(0, Math.min(want, numeric.length)), welch: true, caption: '' }
}

export function formatP(p: number, locale: string) {
  return p < 0.001 ? `< ${fixed(0.001, 3, locale)}` : fixed(p, 3, locale)
}

function fill(template: string, values: Record<string, string>) {
  return template.replace(/\{(\w+)\}/g, (_, k: string) => values[k] ?? '')
}

/** Naam zonder eenheid: voor in een zin. */
function seriesName(ds: Dataset, value: string) {
  const id = value.slice(2)
  if (value.startsWith('g:')) return ds.groups.find((g) => g.id === id)?.name ?? ''
  return ds.columns.find((c) => c.id === id)?.name ?? ''
}

function values(ds: Dataset, value: string): number[] {
  const ref = resolveRef(ds, value)
  if (!ref) return []
  if ('group' in ref) return groupValues(ds, ref.group)
  return ds.rows.map((r) => parseNumber(r[ref.column] ?? '')).filter((v): v is number => v !== null)
}

function decimalsFor(ds: Dataset, value: string) {
  const id = value.slice(2)
  const idx = ds.columns.flatMap((c, i) => ((value.startsWith('g:') ? c.group === id : c.id === id) ? [i] : []))
  return maxDecimals(ds.rows, idx) + 1
}

const minus = (text: string) => text.replace(/^-/, '−')

export interface TestReport {
  table: BuiltTable
  sentence: string
  warning: string | null
}

/** Voert de toets uit en geeft een tabel (toets, toetsgrootheid, df, p) en een zin voor het verslag. */
export function runTest(ds: Dataset, test: TestOut, locale: string, w: TestWords): TestReport | null {
  const s = test.series.filter((v) => resolveRef(ds, v))
  const f2 = (v: number) => minus(fixed(v, 2, locale))
  const df = (v: number) => (Number.isInteger(v) ? String(v) : fixed(v, 2, locale))
  const pText = (p: number) => (p < 0.001 ? `p ${formatP(p, locale)}` : `p = ${formatP(p, locale)}`)
  const sig = (p: number) => (p < 0.05 ? w.significant : w.notSignificant)
  const table = (name: string, stat: string, dfText: string, p: number): BuiltTable => ({
    keys: ['test', 'stat', 'df', 'p'],
    headers: [w.test, w.statistic, 'df', 'p'],
    rows: [[name, stat, dfText, formatP(p, locale)]],
    values: [[null, null, null, null]],
    align: ['left', 'right', 'right', 'right'],
    decimals: [null, null, null, null],
  })

  if (test.kind === 'ttest') {
    if (s.length !== 2) return null
    const [a, b] = [values(ds, s[0]!), values(ds, s[1]!)]
    const r = tTestIndependent(a, b, test.welch)
    if (!r) return null
    const mean = (v: number[], ref: string) => fixed(v.reduce((x, y) => x + y, 0) / v.length, decimalsFor(ds, ref), locale)
    return {
      table: table(test.welch ? w.welch : w.student, `t = ${f2(r.t)}`, df(r.df), r.p),
      sentence: fill(w.ttestSentence, { a: seriesName(ds, s[0]!), ma: mean(a, s[0]!), na: String(a.length), b: seriesName(ds, s[1]!), mb: mean(b, s[1]!), nb: String(b.length), sig: sig(r.p), df: df(r.df), t: f2(r.t), p: pText(r.p) }),
      warning: null,
    }
  }

  if (test.kind === 'paired') {
    if (s.length !== 2) return null
    const xs = seriesValues(ds, resolveRef(ds, s[0]!)!)
    const ys = seriesValues(ds, resolveRef(ds, s[1]!)!)
    const a: number[] = []
    const b: number[] = []
    xs.forEach((x, i) => {
      const y = ys[i]
      if (x !== null && y !== null && y !== undefined) {
        a.push(x)
        b.push(y)
      }
    })
    const r = tTestPaired(a, b)
    if (!r) return null
    return {
      table: table(w.paired, `t = ${f2(r.t)}`, df(r.df), r.p),
      sentence: fill(w.pairedSentence, { a: seriesName(ds, s[0]!), b: seriesName(ds, s[1]!), d: minus(fixed(r.difference, decimalsFor(ds, s[0]!), locale)), n: String(a.length), sig: sig(r.p), df: df(r.df), t: f2(r.t), p: pText(r.p) }),
      warning: null,
    }
  }

  if (test.kind === 'anova') {
    if (s.length < 2) return null
    const r = anova(s.map((v) => values(ds, v)))
    if (!r) return null
    const names = s.map((v) => seriesName(ds, v))
    const groups = names.length > 1 ? `${names.slice(0, -1).join(', ')} ${w.and} ${names[names.length - 1]}` : names[0]!
    return {
      table: table(w.anova, `F = ${f2(r.F)}`, `${r.dfBetween}; ${r.dfWithin}`, r.p),
      sentence: fill(w.anovaSentence, { groups, sig: sig(r.p), df1: String(r.dfBetween), df2: String(r.dfWithin), F: f2(r.F), p: pText(r.p) }),
      warning: null,
    }
  }

  // Chi-kwadraat: elke kolom een categorie, elke volledige rij een groep tellingen.
  if (s.length < 1 || s.some((v) => v.startsWith('g:'))) return null
  const cols = s.map((v) => resolveRef(ds, v) as { column: number })
  const counts = ds.rows
    .map((row) => cols.map((c) => parseNumber(row[c.column] ?? '')))
    .filter((r): r is number[] => r.every((v) => v !== null))
  const r = chiSquare(counts)
  if (!r) return null
  return {
    table: table(w.chisq, `χ² = ${f2(r.chi2)}`, df(r.df), r.p),
    sentence: fill(w.chisqSentence, { sig: sig(r.p), df: df(r.df), chi: f2(r.chi2), p: pText(r.p) }),
    warning: r.lowExpected ? w.lowExpected : null,
  }
}
