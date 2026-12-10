import { type Dataset, newId, parseNumber } from '../data/dataset'
import { fixed, maxDecimals } from '../format'
import type { OutputSettings } from '../output'
import type { BuiltTable, TestRow } from '../tables/table'
import { groupValues, resolveRef, rowValues, series as seriesValues } from './stats'
import { kruskal, levene, mannWhitney, pearson, shapiroWilk, spearman, tukeyHsd, wilcoxon } from './nonparam'
import { anova, chiSquare, tTestIndependent, tTestPaired } from './tests'
import { blandAltman, compareSlopes, fisherExact, rmAnova, twoWayAnova } from './tests2'
import { goodnessOfFit, hardyWeinberg, parseRatio, permutationTest } from './moretests'
import { type Correction, type Effect, adjustP, effect as makeEffect, chiEffect, cohenD, cohenDz, correlationEffect, differenceCi, epsilonSquared, etaSquared, meanCi, rankBiserial, rankBiserialPaired } from './effect'

export type TestKind = 'ttest' | 'paired' | 'anova' | 'chisq' | 'mannwhitney' | 'wilcoxon' | 'kruskal' | 'pearson' | 'spearman' | 'anova2' | 'rmanova' | 'ancova' | 'fisher' | 'blandaltman' | 'permutation'
export const TEST_KINDS: TestKind[] = ['ttest', 'paired', 'anova', 'anova2', 'rmanova', 'mannwhitney', 'permutation', 'wilcoxon', 'kruskal', 'pearson', 'spearman', 'ancova', 'chisq', 'fisher', 'blandaltman']
/** Toetsen op twee reeksen; de rest neemt er twee of meer. */
export const TWO_SERIES: TestKind[] = ['ttest', 'paired', 'mannwhitney', 'permutation', 'wilcoxon', 'pearson', 'spearman', 'fisher', 'blandaltman']
/** Toetsen op één reeks met waarden; de groepen komen uit twee factorkolommen. */
export const ONE_SERIES: TestKind[] = ['anova2']
/** Toetsen die alleen losse kolommen nemen, geen groepen herhalingen. */
export const COLUMNS_ONLY: TestKind[] = ['chisq', 'fisher']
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
  /** Twee-weg ANOVA: de twee kolommen met de factoren (kolom-id's); de waarden staan in series[0]. */
  factors?: string[]
  /** Chi-kwadraat op één reeks tellingen (v0.46.0): een verwachte verhouding als ‘9:3:3:1’, of ‘hw’ voor Hardy-Weinberg. */
  expected?: string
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
  anova2: string
  rmanova: string
  ancova: string
  fisher: string
  blandaltman: string
  source: string
  interaction: string
  residual: string
  anova2Part: string
  anova2Sentence: string
  noInteraction: string
  rmSentence: string
  rmGG: string
  slopesRow: string
  levelRow: string
  slopesSentence: string
  levelSentence: string
  fisherSentence: string
  baBias: string
  baLower: string
  baUpper: string
  value: string
  baSentence: string
  baTrend: string
  baMean: string
  baDiff: string
  gofSentence: string
  hwSentence: string
  permutation: string
  permSentence: string
  permExact: string
  permRandom: string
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
  effectNames: { d: "Cohen's d", dz: "Cohen's d_z", eta2: 'η²', eps2: 'ε²', rrb: 'r (rangbiserieel)', r: 'r', V: 'Cramérs V', w: 'Cohens w', np2: 'partiële η²', or: 'odds ratio' },
  anova2: 'Twee-weg ANOVA',
  rmanova: 'ANOVA met herhaalde metingen',
  ancova: 'Hellingen vergelijken (ANCOVA)',
  fisher: "Fisher's exact test",
  blandaltman: 'Bland-Altman',
  source: 'Bron',
  interaction: 'Interactie {a} × {b}',
  residual: 'Rest',
  anova2Part: '{name} is {sig}: F({df1}, {df2}) = {F}, {p}',
  anova2Sentence: 'Twee-weg ANOVA op {y}. {parts}.',
  noInteraction: 'Er is maar één meting per combinatie van {a} en {b}, dus de interactie is niet te schatten. De toets gaat ervan uit dat er geen interactie is.',
  rmSentence: 'De gemiddelden van {groups} (n = {n}, steeds dezelfde monsters) verschillen {sig}: F({df1}, {df2}) = {F}, {p}.',
  rmGG: 'Vrijheidsgraden en p zijn gecorrigeerd met Greenhouse-Geisser (ε = {eps}).',
  slopesRow: 'Hellingen ({x} × reeks)',
  levelRow: 'Hoogte (reeks)',
  slopesSentence: 'De hellingen van {groups} ({slopes}) verschillen {sig}: F({df1}, {df2}) = {F}, {p}.',
  levelSentence: 'Bij gelijke hellingen liggen de lijnen {sig} verschillend hoog: F({df1}, {df2}) = {F}, {p}.',
  fisherSentence: 'De verdeling over de twee kolommen verschilt {sig} tussen de twee rijen (n = {n}): {p}, odds ratio = {or}.',
  baBias: 'Gemiddeld verschil (bias)',
  baLower: 'Ondergrens van overeenstemming',
  baUpper: 'Bovengrens van overeenstemming',
  value: 'Waarde',
  baSentence: 'Het gemiddelde verschil tussen {a} en {b} (bias) is {bias} (95%-BI {lo} tot {hi}; n = {n} paren). De grenzen van overeenstemming (bias ± 1,96 · SD) zijn {lower} en {upper}.',
  baTrend: 'Het verschil hangt {sig} af van de grootte van de meting (helling {slope}, {p}).',
  baMean: 'Gemiddelde van {a} en {b}',
  baDiff: 'Verschil {a} − {b}',
  gofSentence: 'De tellingen wijken {sig} af van de verwachte verhouding {ratio}: χ²({df}) = {chi}, {p}.',
  hwSentence: 'De genotypen wijken {sig} af van het Hardy-Weinberg-evenwicht (allelfrequentie p = {pa}): χ²(1) = {chi}, {p}.',
  permutation: 'Permutatietoets',
  permSentence: 'Het gemiddelde van {a} (n = {na}) verschilt {sig} van dat van {b} (n = {nb}): verschil = {d}, permutatietoets {p} ({how}).',
  permExact: 'alle {k} verdelingen',
  permRandom: '{k} willekeurige verdelingen',
}

export function newTest(ds: Dataset, kind: TestKind, name: string): TestOut {
  const numeric = [...ds.columns.filter((c) => c.kind === 'number' && !c.group).map((c) => `c:${c.id}`), ...ds.groups.map((g) => `g:${g.id}`)]
  const want = kind === 'anova2' ? 1 : kind === 'anova' || kind === 'kruskal' || kind === 'rmanova' || kind === 'ancova' ? 3 : 2
  const test: TestOut = { id: newId(), datasetId: ds.id, name, kind, series: numeric.slice(0, Math.min(want, numeric.length)), welch: true, posthoc: true, caption: '' }
  if (kind === 'anova2') test.factors = defaultFactors(ds, test.series[0])
  return test
}

/** Twee kolommen om op in te delen: eerst tekstkolommen, dan kolommen met weinig verschillende getallen. */
export function defaultFactors(ds: Dataset, value?: string) {
  const free = ds.columns.filter((c) => !c.group && `c:${c.id}` !== value)
  const few = (c: (typeof free)[number]) => new Set(ds.rows.map((r) => (r[ds.columns.indexOf(c)] ?? '').trim()).filter(Boolean)).size
  const text = free.filter((c) => c.kind === 'text')
  const levels = free.filter((c) => c.kind === 'number' && few(c) >= 2 && few(c) <= Math.max(2, ds.rows.length / 2))
  return [...text, ...levels].slice(0, 2).map((c) => c.id)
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

/** De getallen waarmee een toets rekent; runTest en de tussenstappen (v0.37.0) gebruiken dezelfde. */
export type TestInput =
  | { type: 'two'; a: number[]; b: number[] }
  | { type: 'pairs'; a: number[]; b: number[] }
  | { type: 'groups'; groups: number[][] }
  | { type: 'rm'; data: number[][] }
  | { type: 'factorial'; y: number[]; A: string[]; B: string[]; factorNames: [string, string] }
  | { type: 'slopes'; groups: { x: number[]; y: number[] }[] }
  | { type: 'counts'; counts: number[][] }

/** Namen van de gekozen reeksen (zonder eenheid), in dezelfde volgorde als de invoer. */
export function testSeriesNames(ds: Dataset, test: TestOut) {
  return test.series.filter((v) => resolveRef(ds, v)).map((v) => seriesName(ds, v))
}

export function testInput(ds: Dataset, test: TestOut): TestInput | null {
  const s = test.series.filter((v) => resolveRef(ds, v))
  switch (test.kind) {
    case 'ttest':
    case 'mannwhitney':
    case 'permutation':
      return s.length === 2 ? { type: 'two', a: values(ds, s[0]!), b: values(ds, s[1]!) } : null
    case 'paired':
    case 'wilcoxon':
    case 'pearson':
    case 'spearman':
    case 'blandaltman': {
      if (s.length !== 2) return null
      const [a, b] = pairs(ds, s)
      return { type: 'pairs', a, b }
    }
    case 'anova':
    case 'kruskal':
      return s.length >= 2 ? { type: 'groups', groups: s.map((v) => values(ds, v)) } : null
    case 'rmanova': {
      if (s.length < 2) return null
      const cols = s.map((v) => seriesValues(ds, resolveRef(ds, v)!))
      return { type: 'rm', data: ds.rows.map((_, i) => cols.map((c) => c[i])).filter((r): r is number[] => r.every((v) => v !== null && v !== undefined)) }
    }
    case 'anova2': {
      const value = s[0]
      const ref = value ? resolveRef(ds, value) : null
      const fi = (test.factors ?? []).map((id) => ds.columns.findIndex((c) => c.id === id))
      if (!ref || fi.length !== 2 || fi.some((i) => i < 0) || fi[0] === fi[1]) return null
      const y: number[] = []
      const A: string[] = []
      const B: string[] = []
      ds.rows.forEach((row) => {
        const a = (row[fi[0]!] ?? '').trim()
        const b = (row[fi[1]!] ?? '').trim()
        if (!a || !b) return
        const vals = 'group' in ref ? rowValues(ds, row, ref.group) : [parseNumber(row[ref.column] ?? '')].filter((v): v is number => v !== null)
        vals.forEach((v) => (y.push(v), A.push(a), B.push(b)))
      })
      return { type: 'factorial', y, A, B, factorNames: [ds.columns[fi[0]!]!.name, ds.columns[fi[1]!]!.name] }
    }
    case 'ancova': {
      if (s.length < 3) return null
      const x = seriesValues(ds, resolveRef(ds, s[0]!)!)
      const groups = s.slice(1).map((v) => {
        const ys = seriesValues(ds, resolveRef(ds, v)!)
        const g = { x: [] as number[], y: [] as number[] }
        x.forEach((xv, i) => {
          const yv = ys[i]
          if (xv !== null && yv !== null && yv !== undefined) (g.x.push(xv), g.y.push(yv))
        })
        return g
      })
      return { type: 'slopes', groups }
    }
    case 'chisq':
    case 'fisher': {
      if (s.length < 1 || s.some((v) => v.startsWith('g:'))) return null
      if (test.kind === 'fisher' && s.length !== 2) return null
      const cols = s.map((v) => resolveRef(ds, v) as { column: number })
      return { type: 'counts', counts: ds.rows.map((row) => cols.map((c) => parseNumber(row[c.column] ?? ''))).filter((r): r is number[] => r.every((v) => v !== null)) }
    }
  }
}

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
  /** Meer regels voor de toetsentabel (twee-weg ANOVA, ANCOVA, Bland-Altman); anders de eerste tabelrij. */
  summary?: { name: string; statistic: string; df: string; p: number }[]
  /** Bland-Altman-plot. */
  plot?: { points: { mean: number; diff: number }[]; bias: number; lower: number; upper: number; xTitle: string; yTitle: string }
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
    const dec = e.kind === 'd' || e.kind === 'dz' || e.kind === 'or' ? 2 : 3
    parts.push(fill(w.effectSentence, { name: w.effectNames[e.kind], value: minus(fixed(e.value, dec, locale)), size: w.sizes[e.size] }))
    if (e.ci) parts.push(fill(w.corrCiSentence, { stat: w.effectNames[e.kind], lo: minus(fixed(e.ci[0], 3, locale)), hi: minus(fixed(e.ci[1], 3, locale)) }))
  }
  return parts.join(' ')
}

/** Effectgrootte als korte tekst voor de toetsentabel: d = 0,85. */
export function effectCell(e: Effect | null, w: TestWords, locale: string) {
  if (!e) return ''
  const dec = e.kind === 'd' || e.kind === 'dz' || e.kind === 'or' ? 2 : 3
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

  const custom = (keys: string[], headers: string[], rows: string[][], align: ('left' | 'right')[]): BuiltTable => ({
    keys,
    headers,
    rows,
    values: rows.map((r) => r.map(() => null)),
    align,
    decimals: keys.map(() => null),
  })
  const f3 = (v: number) => minus(fixed(v, 3, locale))

  if (test.kind === 'anova2') {
    const value = s[0]
    const inp = testInput(ds, test)
    if (inp?.type !== 'factorial') return null
    const { y, A, B } = inp
    const r = twoWayAnova(y, A, B)
    if (!r) return null
    const [na, nb] = inp.factorNames
    const names: Record<string, string> = { A: na!, B: nb!, AB: fill(w.interaction, { a: na!, b: nb! }), error: w.residual }
    const err = r.rows.find((x) => x.source === 'error')!
    const tests = r.rows.filter((x) => x.source !== 'error')
    const parts = tests.map((x) => fill(w.anova2Part, { name: names[x.source]!, sig: sig(x.p!), df1: String(x.df), df2: String(err.df), F: f2(x.F!), p: pText(x.p!) }))
    const cells = new Map<string, number>()
    A.forEach((a, i) => cells.set(`${a}\u0000${B[i]}`, (cells.get(`${a}\u0000${B[i]}`) ?? 0) + 1))
    return {
      table: custom(
        ['source', 'stat', 'df', 'p', 'effect'],
        [w.source, w.statistic, 'df', 'p', w.effectNames.np2],
        r.rows.map((x) => (x.source === 'error' ? [names.error!, '', String(x.df), '', ''] : [names[x.source]!, `F = ${f2(x.F!)}`, `${x.df}; ${err.df}`, formatP(x.p!, locale), f3(x.np2!)])),
        ['left', 'right', 'right', 'right', 'right'],
      ),
      sentence: fill(w.anova2Sentence, { y: seriesName(ds, value!), parts: parts.join('; ') }),
      effectSentence: '',
      effect: null,
      minN: Math.min(...cells.values()),
      p: tests[0]!.p!,
      warning: r.interaction ? null : fill(w.noInteraction, { a: na!, b: nb! }),
      summary: tests.map((x) => ({ name: `${w.anova2}: ${names[x.source]}`, statistic: `F = ${f2(x.F!)}`, df: `${x.df}; ${err.df}`, p: x.p! })),
    }
  }

  if (test.kind === 'rmanova') {
    const inp = testInput(ds, test)
    if (inp?.type !== 'rm') return null
    const r = rmAnova(inp.data)
    if (!r) return null
    const corrected = r.epsilon < 0.9995
    const dfText = (v: number) => (corrected ? fixed(v * r.epsilon, 2, locale) : String(v))
    const sentence = fill(w.rmSentence, { groups: listNames(s.map((v) => seriesName(ds, v)), w.and), n: String(r.n), sig: sig(r.pGG), df1: dfText(r.df1), df2: dfText(r.df2), F: f2(r.F), p: pText(r.pGG) })
    return {
      table: table(w.rmanova, `F = ${f2(r.F)}`, `${dfText(r.df1)}; ${dfText(r.df2)}`, r.pGG),
      sentence: corrected ? `${sentence} ${fill(w.rmGG, { eps: fixed(r.epsilon, 3, locale) })}` : sentence,
      effectSentence: effectWords(makeEffect('np2', r.np2), w, locale),
      effect: makeEffect('np2', r.np2),
      minN: r.n,
      p: r.pGG,
      warning: null,
    }
  }

  if (test.kind === 'ancova') {
    const inp = testInput(ds, test)
    if (inp?.type !== 'slopes') return null
    const groups = inp.groups
    const r = compareSlopes(groups)
    if (!r) return null
    const xName = seriesName(ds, s[0]!)
    const names = s.slice(1).map((v) => seriesName(ds, v))
    const slopes = r.slopes.map((g, i) => `${names[i]}: ${minus(fixed(g.slope, 4, locale))}`).join('; ')
    let sentence = fill(w.slopesSentence, { groups: listNames(names, w.and), slopes, sig: sig(r.p), df1: String(r.df1), df2: String(r.df2), F: f2(r.F), p: pText(r.p) })
    if (r.p >= 0.05) sentence += ` ${fill(w.levelSentence, { sig: sig(r.pi), df1: String(r.df1i), df2: String(r.df2i), F: f2(r.Fi), p: pText(r.pi) })}`
    const slopeRow = fill(w.slopesRow, { x: xName })
    return {
      table: custom(
        ['source', 'stat', 'df', 'p'],
        [w.source, w.statistic, 'df', 'p'],
        [
          [slopeRow, `F = ${f2(r.F)}`, `${r.df1}; ${r.df2}`, formatP(r.p, locale)],
          [w.levelRow, `F = ${f2(r.Fi)}`, `${r.df1i}; ${r.df2i}`, formatP(r.pi, locale)],
        ],
        ['left', 'right', 'right', 'right'],
      ),
      sentence,
      effectSentence: '',
      effect: null,
      minN: Math.min(...groups.map((g) => g.x.length)),
      p: r.p,
      warning: null,
      summary: [
        { name: `${w.ancova}: ${slopeRow}`, statistic: `F = ${f2(r.F)}`, df: `${r.df1}; ${r.df2}`, p: r.p },
        { name: `${w.ancova}: ${w.levelRow}`, statistic: `F = ${f2(r.Fi)}`, df: `${r.df1i}; ${r.df2i}`, p: r.pi },
      ],
    }
  }

  if (test.kind === 'fisher') {
    const inp = testInput(ds, test)
    if (inp?.type !== 'counts') return null
    const counts = inp.counts
    if (counts.length !== 2) return null
    const r = fisherExact(counts as [[number, number], [number, number]])
    if (!r) return null
    const effect = makeEffect('or', r.oddsRatio)
    const orText = Number.isFinite(r.oddsRatio) ? fixed(r.oddsRatio, 2, locale) : '∞'
    return {
      table: table(w.fisher, `OR = ${orText}`, '', r.p),
      sentence: fill(w.fisherSentence, { sig: sig(r.p), n: String(r.n), p: pText(r.p), or: orText }),
      effectSentence: Number.isFinite(r.oddsRatio) ? effectWords(effect, w, locale) : '',
      effect: Number.isFinite(r.oddsRatio) ? effect : null,
      minN: r.n,
      p: r.p,
      warning: null,
    }
  }

  if (test.kind === 'blandaltman') {
    if (s.length !== 2) return null
    const [a, b] = pairs(ds, s)
    const r = blandAltman(a, b)
    if (!r) return null
    const d = decimalsFor(ds, s[0]!)
    const num = (v: number) => minus(fixed(v, d, locale))
    const ci = (c: [number, number]) => `${num(c[0])}; ${num(c[1])}`
    const [na, nb] = [seriesName(ds, s[0]!), seriesName(ds, s[1]!)]
    const pBias = tTestPaired(a, b)?.p ?? 1
    return {
      table: custom(
        ['what', 'value', 'ci'],
        ['', w.value, w.ci],
        [
          [w.baBias, num(r.bias), ci(r.biasCi)],
          [w.baLower, num(r.lower), ci(r.lowerCi)],
          [w.baUpper, num(r.upper), ci(r.upperCi)],
        ],
        ['left', 'right', 'right'],
      ),
      sentence: `${fill(w.baSentence, { a: na, b: nb, bias: num(r.bias), lo: num(r.biasCi[0]), hi: num(r.biasCi[1]), n: String(r.n), lower: num(r.lower), upper: num(r.upper) })} ${fill(w.baTrend, { sig: sig(r.trend.p), slope: minus(fixed(r.trend.slope, 3, locale)), p: pText(r.trend.p) })}`,
      effectSentence: '',
      effect: null,
      minN: r.n,
      p: pBias,
      warning: null,
      summary: [{ name: w.blandaltman, statistic: `bias = ${num(r.bias)}`, df: String(r.n - 1), p: pBias }],
      plot: { points: r.points, bias: r.bias, lower: r.lower, upper: r.upper, xTitle: fill(w.baMean, { a: na, b: nb }), yTitle: fill(w.baDiff, { a: na, b: nb }) },
    }
  }

  if (test.kind === 'permutation') {
    if (s.length !== 2) return null
    const [a, b] = [values(ds, s[0]!), values(ds, s[1]!)]
    const r = permutationTest(a, b)
    if (!r) return null
    const d = minus(fixed(r.diff, decimalsFor(ds, s[0]!), locale))
    const how = fill(r.exact ? w.permExact : w.permRandom, { k: r.permutations.toLocaleString(locale === 'en' ? 'en' : 'nl') })
    const effect = cohenD(a, b)
    return {
      table: table(w.permutation, `Δ = ${d}`, '', r.p),
      sentence: fill(w.permSentence, { a: seriesName(ds, s[0]!), na: String(a.length), b: seriesName(ds, s[1]!), nb: String(b.length), sig: sig(r.p), d, p: pText(r.p), how }),
      effectSentence: effectWords(effect, w, locale),
      effect,
      minN: Math.min(a.length, b.length),
      p: r.p,
      warning: null,
    }
  }

  // Chi-kwadraat: elke kolom een categorie, elke volledige rij een groep tellingen.
  const inp = testInput(ds, test)
  if (inp?.type !== 'counts') return null
  const counts = inp.counts
  const gof = goodnessFor(counts, test.expected)
  if (gof) {
    const r = gof.r
    const sentence = gof.hw
      ? fill(w.hwSentence, { sig: sig(r.p), pa: fixed(gof.hw.alleleP, 3, locale), chi: f2(r.chi2), p: pText(r.p) })
      : fill(w.gofSentence, { sig: sig(r.p), ratio: test.expected!.replace(/\s+/g, ''), df: df(r.df), chi: f2(r.chi2), p: pText(r.p) })
    return { effectSentence: '', effect: null, minN: r.n, p: r.p, table: table(w.chisq, `χ² = ${f2(r.chi2)}`, df(r.df), r.p), sentence, warning: r.lowExpected ? w.lowExpected : null }
  }
  const cols = counts[0] ?? []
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

/**
 * Chi-kwadraat op één reeks tellingen met een verwachte verhouding of Hardy-Weinberg (v0.46.0). De tellingen
 * staan in één kolom (een rij per categorie) of in één rij (een kolom per categorie).
 */
export function goodnessFor(counts: number[][], expected: string | undefined) {
  if (!expected?.trim()) return null
  const v = (counts[0]?.length ?? 0) === 1 ? counts.map((r) => r[0]!) : counts.length === 1 ? counts[0]! : null
  if (!v) return null
  if (expected.trim().toLowerCase() === 'hw') {
    const hw = v.length === 3 ? hardyWeinberg(v[0]!, v[1]!, v[2]!) : null
    return hw ? { r: hw, hw, observed: v } : null
  }
  const ratio = parseRatio(expected)
  const r = ratio ? goodnessOfFit(v, ratio) : null
  return r ? { r, hw: null, observed: v } : null
}

/** Eén rij per toets voor de toetsentabel (v0.23.0): naam, wat vergeleken is, toetsgrootheid, df, p, effectgrootte
 * en eventueel p na correctie voor alle toetsen in de tabel samen (v0.29.0). */
export function testRows(ds: Dataset, tests: TestOut[], locale: string, w: TestWords, correction?: Correction): TestRow[] {
  const done = tests.flatMap((test) => {
    const r = runTest(ds, test, locale, w)
    const row = r?.table.rows[0]
    if (!r || !row) return []
    const names = test.series.filter((v) => resolveRef(ds, v)).map((v) => seriesName(ds, v))
    const comparison = listNames(names, w.and)
    if (r.summary)
      return r.summary.map((x) => ({ p: x.p, row: { name: x.name, comparison, statistic: x.statistic, df: x.df, p: formatP(x.p, locale), effect: '' } as TestRow }))
    return [{ p: r.p, row: { name: row[0]!, comparison, statistic: row[1]!, df: row[2]!, p: row[3]!, effect: effectCell(r.effect, w, locale) } as TestRow }]
  })
  if (correction) {
    const adj = adjustP(done.map((d) => d.p), correction)
    done.forEach((d, i) => (d.row.pAdj = formatP(adj[i]!, locale)))
  }
  return done.map((d) => d.row)
}

/** Vega-Lite-spec voor de Bland-Altman-plot: verschil tegen gemiddelde, met de bias en de grenzen van overeenstemming. */
export function blandAltmanSpec(plot: NonNullable<TestReport['plot']>, labels: { bias: string; lower: string; upper: string }) {
  const lines = [
    { y: plot.bias, label: labels.bias, dash: [1, 0] },
    { y: plot.lower, label: labels.lower, dash: [6, 4] },
    { y: plot.upper, label: labels.upper, dash: [6, 4] },
  ]
  const font = 'Arial, Helvetica, sans-serif'
  return {
    $schema: 'https://vega.github.io/schema/vega-lite/v6.json',
    width: 460,
    height: 300,
    background: '#FFFFFF',
    layer: [
      {
        data: { values: plot.points },
        mark: { type: 'point', filled: true, size: 40, color: '#111827' },
        encoding: {
          x: { field: 'mean', type: 'quantitative', title: plot.xTitle, scale: { zero: false, nice: true }, axis: { tickCount: 6 } },
          y: { field: 'diff', type: 'quantitative', title: plot.yTitle },
        },
      },
      {
        data: { values: lines },
        mark: { type: 'rule', color: '#374151' },
        encoding: { y: { field: 'y', type: 'quantitative' }, strokeDash: { field: 'dash', type: 'nominal', scale: null, legend: null } },
      },
      {
        data: { values: lines },
        mark: { type: 'text', align: 'right', baseline: 'bottom', dy: -2, x: 'width', color: '#374151' },
        encoding: { y: { field: 'y', type: 'quantitative' }, text: { field: 'label' } },
      },
    ],
    config: { font, view: { stroke: null }, axis: { grid: false, domainColor: '#374151', tickColor: '#374151', labelColor: '#374151', titleColor: '#111827', titleFontWeight: 500, labelFontSize: 11, titleFontSize: 12 }, text: { fontSize: 11 } },
  }
}
