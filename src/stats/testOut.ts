import { type Dataset, newId, parseNumber } from '../data/dataset'
import { fixed, maxDecimals } from '../format'
import type { OutputSettings } from '../output'
import type { BuiltTable, TestRow } from '../tables/table'
import { groupValues, resolveRef, series as seriesValues } from './stats'
import { kruskal, levene, mannWhitney, pearson, shapiroWilk, spearman, tukeyHsd, wilcoxon } from './nonparam'
import { anova, chiSquare, tTestIndependent, tTestPaired } from './tests'
import { type Correction, type Effect, adjustP, chiEffect, cohenD, cohenDz, correlationEffect, differenceCi, epsilonSquared, etaSquared, meanCi, rankBiserial, rankBiserialPaired } from './effect'

export type TestKind = 'ttest' | 'paired' | 'anova' | 'chisq' | 'mannwhitney' | 'wilcoxon' | 'kruskal' | 'pearson' | 'spearman'
export const TEST_KINDS: TestKind[] = ['ttest', 'paired', 'anova', 'mannwhitney', 'wilcoxon', 'kruskal', 'pearson', 'spearman', 'chisq']
/** Toetsen op twee reeksen; de rest neemt er twee of meer. */
export const TWO_SERIES: TestKind[] = ['ttest', 'paired', 'mannwhitney', 'wilcoxon', 'pearson', 'spearman']
/** Toetsen op paren uit dezelfde rij. */
export const PAIRED: TestKind[] = ['paired', 'wilcoxon', 'pearson', 'spearman']

/** Een toets hoort bij precies één dataset. Reeksen zijn `c:<kolom-id>` of `g:<groep-id>`. */
export interface TestOut extends OutputSettings {
  id: string
  datasetId: string
  name: string
  kind: TestKind
  series: string[]
  /** Welch (geen gelijke varianties aangenomen) of Student. */
  welch: boolean
  /** Tukey na de ANOVA (bij drie of meer groepen). */
  posthoc?: boolean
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
  mannwhitney: string
  wilcoxon: string
  kruskal: string
  pearson: string
  spearman: string
  mwSentence: string
  wxSentence: string
  kwSentence: string
  corrSentence: string
  positive: string
  negative: string
  tukey: string
  comparison: string
  difference: string
  ci: string
  tukeySome: string
  tukeyNone: string
  effect: string
  effectSentence: string
  diffCiSentence: string
  corrCiSentence: string
  sizes: Record<'negligible' | 'small' | 'medium' | 'large', string>
  effectNames: Record<Effect['kind'], string>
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
  mannwhitney: 'Mann-Whitney U-toets',
  wilcoxon: 'Wilcoxon-rangtekentoets',
  kruskal: 'Kruskal-Wallis-toets',
  pearson: 'Pearson-correlatie',
  spearman: 'Spearman-rangcorrelatie',
  mwSentence: 'De waarden van {a} (mediaan {ma}; n = {na}) verschillen {sig} van die van {b} (mediaan {mb}; n = {nb}): U = {U}, {p}.',
  wxSentence: 'Het verschil tussen {a} en {b} (mediaan van de verschillen {d}; n = {n} paren) is {sig}: T = {T}, {p}.',
  kwSentence: 'De waarden van {groups} verschillen {sig}: H({df}) = {H}, {p}.',
  corrSentence: 'Tussen {a} en {b} is een {sig} {dir} verband: {stat} = {r}, n = {n}, {p}.',
  positive: 'positief',
  negative: 'negatief',
  tukey: 'Tukey-toets',
  comparison: 'Vergelijking',
  difference: 'Verschil',
  ci: '95%-BI',
  tukeySome: 'Volgens de Tukey-toets verschillen deze paren significant (p < 0,05): {pairs}.',
  tukeyNone: 'Volgens de Tukey-toets verschilt geen enkel paar significant (p ≥ 0,05).',
  effect: 'Effectgrootte',
  effectSentence: 'Effectgrootte: {name} = {value} ({size}).',
  diffCiSentence: 'Het verschil is {d} (95%-BI {lo} tot {hi}).',
  corrCiSentence: '95%-BI van {stat}: {lo} tot {hi}.',
  sizes: { negligible: 'verwaarloosbaar', small: 'klein', medium: 'middelgroot', large: 'groot' },
  effectNames: { d: "Cohen's d", dz: "Cohen's d_z", eta2: 'η²', eps2: 'ε²', rrb: 'r (rangbiserieel)', r: 'r', V: 'Cramérs V', w: 'Cohens w' },
}

export function newTest(ds: Dataset, kind: TestKind, name: string): TestOut {
  const numeric = [...ds.columns.filter((c) => c.kind === 'number' && !c.group).map((c) => `c:${c.id}`), ...ds.groups.map((g) => `g:${g.id}`)]
  const want = kind === 'anova' || kind === 'kruskal' ? 3 : 2
  return { id: newId(), datasetId: ds.id, name, kind, series: numeric.slice(0, Math.min(want, numeric.length)), welch: true, posthoc: true, caption: '' }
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
  /** Effectgrootte en betrouwbaarheidsinterval, als zin in de uitvoertaal (v0.29.0). */
  effectSentence: string
  effect: Effect | null
  /** De kleinste groep (of het aantal paren): voor een waarschuwing bij weinig metingen. */
  minN: number
  p: number
  warning: string | null
  /** Paarsgewijze vergelijkingen na de ANOVA. */
  posthoc?: { table: BuiltTable; sentence: string }
}

/** Paren uit dezelfde rij waar beide reeksen een getal hebben. */
function pairs(ds: Dataset, s: string[]) {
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
  return [a, b] as const
}

function median(v: number[]) {
  const s = [...v].sort((x, y) => x - y)
  const h = s.length >> 1
  return s.length % 2 ? s[h]! : (s[h - 1]! + s[h]!) / 2
}

function listNames(names: string[], and: string) {
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} ${and} ${names[names.length - 1]}` : (names[0] ?? '')
}

/** Effectgrootte en eventueel een interval als zin, in de uitvoertaal. */
function effectWords(e: Effect | null, w: TestWords, locale: string, ci?: { lo: number; hi: number; d: number; decimals: number } | null) {
  const parts: string[] = []
  if (ci) parts.push(fill(w.diffCiSentence, { d: minus(fixed(ci.d, ci.decimals, locale)), lo: minus(fixed(ci.lo, ci.decimals, locale)), hi: minus(fixed(ci.hi, ci.decimals, locale)) }))
  if (e) {
    const dec = e.kind === 'eta2' || e.kind === 'eps2' || e.kind === 'r' || e.kind === 'rrb' || e.kind === 'V' || e.kind === 'w' ? 3 : 2
    parts.push(fill(w.effectSentence, { name: w.effectNames[e.kind], value: minus(fixed(e.value, dec, locale)), size: w.sizes[e.size] }))
    if (e.ci) parts.push(fill(w.corrCiSentence, { stat: w.effectNames[e.kind], lo: minus(fixed(e.ci[0], 3, locale)), hi: minus(fixed(e.ci[1], 3, locale)) }))
  }
  return parts.join(' ')
}

/** Effectgrootte als korte tekst voor de toetsentabel: d = 0,85. */
export function effectCell(e: Effect | null, w: TestWords, locale: string) {
  if (!e) return ''
  const dec = e.kind === 'd' || e.kind === 'dz' ? 2 : 3
  return `${w.effectNames[e.kind]} = ${minus(fixed(e.value, dec, locale))}`
}

export interface Check {
  kind: 'normal' | 'variance'
  /** Naam van de reeks (bij normaliteit), of leeg bij gelijke varianties. */
  name: string
  stat: number
  p: number
  n: number
}

export interface Assumptions {
  checks: Check[]
  /** Er is een voorwaarde geschonden (p < 0,05). */
  violated: boolean
  /** De rangtoets die dan beter past; de site stelt hem alleen voor. */
  alternative: TestKind | null
  /** Groepen te klein (minder dan 3) om normaliteit te toetsen. */
  tooSmall: boolean
}

/** Normaliteit (Shapiro-Wilk) en gelijke varianties (Levene) voor de toetsen die ze aannemen. */
export function assumptions(ds: Dataset, test: TestOut): Assumptions | null {
  const s = test.series.filter((v) => resolveRef(ds, v))
  const alt: Partial<Record<TestKind, TestKind>> = { ttest: 'mannwhitney', paired: 'wilcoxon', anova: 'kruskal', pearson: 'spearman' }
  const alternative = alt[test.kind] ?? null
  if (!alternative || s.length < 2) return null
  const checks: Check[] = []
  let tooSmall = false
  const normal = (name: string, v: number[]) => {
    const r = shapiroWilk(v)
    if (r) checks.push({ kind: 'normal', name, stat: r.W, p: r.p, n: r.n })
    else if (v.length < 3) tooSmall = true
  }
  if (test.kind === 'paired') {
    const [a, b] = pairs(ds, s)
    normal(`${seriesName(ds, s[0]!)} − ${seriesName(ds, s[1]!)}`, a.map((x, i) => x - b[i]!))
  } else if (test.kind === 'pearson') {
    const [a, b] = pairs(ds, s)
    normal(seriesName(ds, s[0]!), a)
    normal(seriesName(ds, s[1]!), b)
  } else {
    const groups = s.map((v) => values(ds, v))
    s.forEach((v, i) => normal(seriesName(ds, v), groups[i]!))
    // Welch neemt geen gelijke varianties aan; dan hoeft Levene niet.
    if (!(test.kind === 'ttest' && test.welch)) {
      const r = levene(groups)
      if (r) checks.push({ kind: 'variance', name: '', stat: r.W, p: r.p, n: groups.flat().length })
    }
  }
  return { checks, violated: checks.some((c) => c.p < 0.05), alternative, tooSmall }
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
    const ci = differenceCi(a, b, test.welch)
    const effect = cohenD(a, b)
    return {
      table: table(test.welch ? w.welch : w.student, `t = ${f2(r.t)}`, df(r.df), r.p),
      sentence: fill(w.ttestSentence, { a: seriesName(ds, s[0]!), ma: mean(a, s[0]!), na: String(a.length), b: seriesName(ds, s[1]!), mb: mean(b, s[1]!), nb: String(b.length), sig: sig(r.p), df: df(r.df), t: f2(r.t), p: pText(r.p) }),
      effectSentence: effectWords(effect, w, locale, ci && { d: r.difference, lo: ci[0], hi: ci[1], decimals: decimalsFor(ds, s[0]!) }),
      effect,
      minN: Math.min(a.length, b.length),
      p: r.p,
      warning: null,
    }
  }

  if (test.kind === 'paired') {
    if (s.length !== 2) return null
    const [a, b] = pairs(ds, s)
    const r = tTestPaired(a, b)
    if (!r) return null
    const diffs = a.map((x, i) => x - b[i]!)
    const ci = meanCi(diffs)
    const effect = cohenDz(diffs)
    return {
      table: table(w.paired, `t = ${f2(r.t)}`, df(r.df), r.p),
      sentence: fill(w.pairedSentence, { a: seriesName(ds, s[0]!), b: seriesName(ds, s[1]!), d: minus(fixed(r.difference, decimalsFor(ds, s[0]!), locale)), n: String(a.length), sig: sig(r.p), df: df(r.df), t: f2(r.t), p: pText(r.p) }),
      effectSentence: effectWords(effect, w, locale, ci && { d: r.difference, lo: ci[0], hi: ci[1], decimals: decimalsFor(ds, s[0]!) }),
      effect,
      minN: a.length,
      p: r.p,
      warning: null,
    }
  }

  if (test.kind === 'anova') {
    if (s.length < 2) return null
    const gv = s.map((v) => values(ds, v))
    const r = anova(gv)
    if (!r) return null
    const names = s.map((v) => seriesName(ds, v))
    const groups = listNames(names, w.and)
    const effect = etaSquared(gv)
    const report: TestReport = {
      table: table(w.anova, `F = ${f2(r.F)}`, `${r.dfBetween}; ${r.dfWithin}`, r.p),
      sentence: fill(w.anovaSentence, { groups, sig: sig(r.p), df1: String(r.dfBetween), df2: String(r.dfWithin), F: f2(r.F), p: pText(r.p) }),
      effectSentence: effectWords(effect, w, locale),
      effect,
      minN: Math.min(...gv.map((g) => g.length)),
      p: r.p,
      warning: null,
    }
    const hsd = test.posthoc !== false && s.length >= 3 ? tukeyHsd(s.map((v) => values(ds, v))) : null
    if (hsd) {
      const d = Math.max(...s.map((v) => decimalsFor(ds, v)))
      const num = (v: number) => minus(fixed(v, d, locale))
      const significantPairs = hsd.pairs.filter((x) => x.p < 0.05).map((x) => `${names[x.i]} ${w.and} ${names[x.j]}`)
      report.posthoc = {
        table: {
          keys: ['pair', 'diff', 'ci', 'p'],
          headers: [w.comparison, w.difference, w.ci, 'p'],
          rows: hsd.pairs.map((x) => [`${names[x.i]} − ${names[x.j]}`, num(x.diff), `${num(x.lo)}; ${num(x.hi)}`, formatP(x.p, locale)]),
          values: hsd.pairs.map(() => [null, null, null, null]),
          align: ['left', 'right', 'right', 'right'],
          decimals: [null, null, null, null],
        },
        sentence: significantPairs.length ? fill(w.tukeySome, { pairs: significantPairs.join('; ') }) : w.tukeyNone,
      }
    }
    return report
  }

  if (test.kind === 'mannwhitney') {
    if (s.length !== 2) return null
    const [a, b] = [values(ds, s[0]!), values(ds, s[1]!)]
    const r = mannWhitney(a, b)
    if (!r) return null
    const med = (v: number[], ref: string) => fixed(median(v), decimalsFor(ds, ref) - 1, locale)
    const u = Number.isInteger(r.statistic) ? String(r.statistic) : fixed(r.statistic, 1, locale)
    const effect = rankBiserial(r.statistic, a.length, b.length)
    return {
      table: table(w.mannwhitney, `U = ${u}`, '', r.p),
      sentence: fill(w.mwSentence, { a: seriesName(ds, s[0]!), ma: med(a, s[0]!), na: String(a.length), b: seriesName(ds, s[1]!), mb: med(b, s[1]!), nb: String(b.length), sig: sig(r.p), U: u, p: pText(r.p) }),
      effectSentence: effectWords(effect, w, locale),
      effect,
      minN: Math.min(a.length, b.length),
      p: r.p,
      warning: null,
    }
  }

  if (test.kind === 'wilcoxon') {
    if (s.length !== 2) return null
    const [a, b] = pairs(ds, s)
    const r = wilcoxon(a, b)
    if (!r) return null
    const T = Number.isInteger(r.statistic) ? String(r.statistic) : fixed(r.statistic, 1, locale)
    const effect = rankBiserialPaired(r.plus, r.minus)
    return {
      effectSentence: effectWords(effect, w, locale),
      effect,
      minN: a.length,
      p: r.p,
      table: table(w.wilcoxon, `T = ${T}`, '', r.p),
      sentence: fill(w.wxSentence, { a: seriesName(ds, s[0]!), b: seriesName(ds, s[1]!), d: minus(fixed(median(a.map((x, i) => x - b[i]!)), decimalsFor(ds, s[0]!) - 1, locale)), n: String(a.length), sig: sig(r.p), T, p: pText(r.p) }),
      warning: null,
    }
  }

  if (test.kind === 'kruskal') {
    if (s.length < 2) return null
    const gv = s.map((v) => values(ds, v))
    const r = kruskal(gv)
    if (!r) return null
    const effect = epsilonSquared(r.statistic, gv.flat().length)
    return {
      effectSentence: effectWords(effect, w, locale),
      effect,
      minN: Math.min(...gv.map((g) => g.length)),
      p: r.p,
      table: table(w.kruskal, `H = ${f2(r.statistic)}`, String(r.df), r.p),
      sentence: fill(w.kwSentence, { groups: listNames(s.map((v) => seriesName(ds, v)), w.and), sig: sig(r.p), df: String(r.df), H: f2(r.statistic), p: pText(r.p) }),
      warning: null,
    }
  }

  if (test.kind === 'pearson' || test.kind === 'spearman') {
    if (s.length !== 2) return null
    const [a, b] = pairs(ds, s)
    const r = test.kind === 'pearson' ? pearson(a, b) : spearman(a, b)
    if (!r) return null
    const stat = test.kind === 'pearson' ? 'r' : 'ρ'
    const rText = minus(fixed(r.r, 3, locale))
    const effect = correlationEffect(r.r, r.n, test.kind === 'pearson')
    return {
      effectSentence: effectWords(effect, w, locale),
      effect,
      minN: r.n,
      p: r.p,
      table: table(test.kind === 'pearson' ? w.pearson : w.spearman, `${stat} = ${rText}`, String(r.n - 2), r.p),
      sentence: fill(w.corrSentence, { a: seriesName(ds, s[0]!), b: seriesName(ds, s[1]!), sig: sig(r.p), dir: r.r >= 0 ? w.positive : w.negative, stat, r: rText, n: String(r.n), p: pText(r.p) }),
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
  const effect = chiEffect(r.chi2, r.n, counts.length, cols.length)
  return {
    effectSentence: effectWords(effect, w, locale),
    effect,
    minN: r.n,
    p: r.p,
    table: table(w.chisq, `χ² = ${f2(r.chi2)}`, df(r.df), r.p),
    sentence: fill(w.chisqSentence, { sig: sig(r.p), df: df(r.df), chi: f2(r.chi2), p: pText(r.p) }),
    warning: r.lowExpected ? w.lowExpected : null,
  }
}

/** Eén rij per toets voor de toetsentabel (v0.23.0): naam, wat vergeleken is, toetsgrootheid, df, p, effectgrootte
 * en eventueel p na correctie voor alle toetsen in de tabel samen (v0.29.0). */
export function testRows(ds: Dataset, tests: TestOut[], locale: string, w: TestWords, correction?: Correction): TestRow[] {
  const done = tests.flatMap((test) => {
    const r = runTest(ds, test, locale, w)
    const row = r?.table.rows[0]
    if (!r || !row) return []
    const names = test.series.filter((v) => resolveRef(ds, v)).map((v) => seriesName(ds, v))
    return [{ r, row: { name: row[0]!, comparison: listNames(names, w.and), statistic: row[1]!, df: row[2]!, p: row[3]!, effect: effectCell(r.effect, w, locale) } as TestRow }]
  })
  if (correction) {
    const adj = adjustP(done.map((d) => d.r.p), correction)
    done.forEach((d, i) => (d.row.pAdj = formatP(adj[i]!, locale)))
  }
  return done.map((d) => d.row)
}
