import type { ChartType } from '../charts/builder'
import { regression } from '../stats/stats'
import { anova } from '../stats/tests'
import { type Dataset, datasetFromRows } from './dataset'

/**
 * Testdata om mee te oefenen (116, ADR 0032): een bekende kromme plus ruis. Met hetzelfde zaadgetal
 * komt er precies dezelfde dataset uit, zodat een docent en een student hetzelfde zien.
 */
export const TESTDATA_KINDS = ['linear', 'bradford', 'growth', 'dose', 'enzyme', 'groups'] as const
export type TestdataKind = (typeof TESTDATA_KINDS)[number]

export interface TestdataOptions {
  kind: TestdataKind
  /** Aantal punten (rijen); bij groepen het aantal metingen per groep. */
  points: number
  replicates: number
  /** Ruis als variatiecoëfficiënt in procent. */
  noise: number
  seed: number
  /** Elke code een andere opgave: dan komen de kromme en de ruis ook uit het zaadgetal. */
  vary?: boolean
}

export const TESTDATA_DEFAULTS: Record<TestdataKind, Omit<TestdataOptions, 'kind' | 'seed'>> = {
  linear: { points: 7, replicates: 3, noise: 2 },
  bradford: { points: 11, replicates: 3, noise: 1.5 },
  growth: { points: 13, replicates: 3, noise: 4 },
  dose: { points: 9, replicates: 3, noise: 5 },
  enzyme: { points: 8, replicates: 3, noise: 4 },
  groups: { points: 6, replicates: 1, noise: 10 },
}

export const TESTDATA_CHART: Record<TestdataKind, ChartType> = { linear: 'scatter', bradford: 'scatter', growth: 'line', dose: 'scatter', enzyme: 'scatter', groups: 'bar' }

/** Mulberry32: klein, snel en overal hetzelfde. */
function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
function gauss(r: () => number) {
  const u = Math.max(r(), 1e-12)
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r())
}

interface Kind {
  x: (i: number, n: number) => number
  y: (x: number) => number
  /** Ruis die altijd blijft, ook bij een signaal van 0 (zoals de blanco). */
  floor: number
  decimals: number
  xDecimals: number
}

type CurveKind = Exclude<TestdataKind, 'groups'>
export type TestdataParams = Record<string, number>

/** De kromme van elke soort; zonder ‘andere opgave’ zijn dit de vaste waarden van v0.40.0. */
export const TESTDATA_PARAMS: Record<TestdataKind, TestdataParams> = {
  linear: { slope: 0.1, blank: 0.004 },
  bradford: { blank: 0.452, top: 1.15, k: 1050 },
  growth: { start: 0.05, max: 1.4, rate: 1.6, lag: 3.5 },
  dose: { bottom: 5, top: 100, ec50: 1, hill: 1.2 },
  enzyme: { vmax: 2.4, km: 1.8 },
  groups: { control: 10, treated: 12, high: 14.5 },
}

const KINDS: Record<CurveKind, (p: TestdataParams) => Kind> = {
  // Lambert-Beer: rechte lijn met een kleine blanco.
  linear: (p) => ({ x: (i) => i * 2, y: (x) => p.blank! + p.slope! * x, floor: 0.003, decimals: 3, xDecimals: 0 }),
  // Bradford buigt af bij hoge concentraties (zoals in de browsertest van v0.38.3).
  bradford: (p) => ({ x: (i, n) => (n - 1 - i) * 100, y: (x) => p.blank! + p.top! * (1 - Math.exp(-x / p.k!)), floor: 0.008, decimals: 3, xDecimals: 0 }),
  // Logistische groei met een lag-fase.
  growth: (p) => ({ x: (i) => i * 0.5, y: (t) => p.start! + p.max! / (1 + Math.exp(-p.rate! * (t - p.lag!))), floor: 0.004, decimals: 3, xDecimals: 1 }),
  // 4PL over een verdunningsreeks.
  dose: (p) => ({ x: (i, n) => 1e-3 * 10 ** ((i * 4) / Math.max(1, n - 1)), y: (x) => p.bottom! + (p.top! - p.bottom!) / (1 + (p.ec50! / x) ** p.hill!), floor: 1.5, decimals: 1, xDecimals: 4 }),
  // Michaelis-Menten.
  enzyme: (p) => ({ x: (i) => [0.25, 0.5, 1, 2, 4, 8, 16, 32][i] ?? 2 ** (i - 2), y: (s) => (p.vmax! * s) / (p.km! + s), floor: 0.02, decimals: 3, xDecimals: 2 }),
}

/** Afronden op drie significante cijfers, zodat het antwoordblad nette getallen heeft. */
const sig = (v: number, n = 3) => Number(v.toPrecision(n))

/**
 * Per code een andere opgave: de kromme én de ruis komen uit de code, binnen grenzen waarin de proef nog
 * herkenbaar is. Een eigen generator, zodat de ruis zelf dezelfde reeks blijft volgen.
 */
const VARY: Record<TestdataKind, (u: () => number) => { params: TestdataParams; noise: number }> = {
  linear: (u) => ({ params: { slope: sig(0.02 + 0.23 * u()), blank: sig(0.02 * u(), 2) }, noise: sig(0.5 + 11.5 * u() ** 2, 2) }),
  bradford: (u) => ({ params: { blank: sig(0.4 + 0.1 * u()), top: sig(0.9 + 0.5 * u()), k: Math.round(700 + 700 * u()) }, noise: sig(0.5 + 4.5 * u() ** 2, 2) }),
  growth: (u) => ({ params: { start: sig(0.03 + 0.05 * u(), 2), max: sig(0.9 + 0.9 * u()), rate: sig(1 + 1.4 * u()), lag: sig(2.5 + 2 * u(), 2) }, noise: sig(1 + 7 * u() ** 2, 2) }),
  dose: (u) => ({ params: { bottom: sig(10 * u(), 2), top: sig(85 + 15 * u()), ec50: sig(10 ** (-1 + 1.7 * u())), hill: sig(0.7 + 1.3 * u(), 2) }, noise: sig(2 + 8 * u() ** 2, 2) }),
  enzyme: (u) => ({ params: { vmax: sig(0.8 + 4.2 * u()), km: sig(0.5 + 5.5 * u()) }, noise: sig(1 + 7 * u() ** 2, 2) }),
  groups: (u) => {
    const control = sig(8 + 12 * u())
    // Soms geen effect of zelfs een daling: dan hoort de toets dat ook te laten zien.
    return { params: { control, treated: sig(control * (0.9 + 0.45 * u())), high: sig(control * (0.9 + 0.7 * u())) }, noise: sig(5 + 15 * u(), 2) }
  },
}

/** De kromme en ruis voor deze opties. */
export function testdataSetup(o: TestdataOptions): { params: TestdataParams; noise: number } {
  if (!o.vary) return { params: TESTDATA_PARAMS[o.kind], noise: o.noise }
  return VARY[o.kind](rng((o.seed ^ 0x5bd1e995) >>> 0))
}

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
/** Een code van zes tekens zonder letters die op cijfers lijken (geen O, 0, I of 1). */
export function newCode(random = Math.random) {
  return Array.from({ length: 6 }, () => CODE_CHARS[Math.floor(random() * CODE_CHARS.length)]).join('')
}
/** Code naar zaadgetal. Alleen cijfers blijft hetzelfde getal, zodat oude zaadgetallen blijven werken. */
export function codeSeed(code: string) {
  const c = code.trim().toUpperCase()
  if (/^\d{1,9}$/.test(c)) return Number(c)
  let h = 0x811c9dc5
  for (const ch of c) h = Math.imul(h ^ ch.codePointAt(0)!, 0x01000193) >>> 0
  return h
}

const HEADERS: Record<'nl' | 'en', Record<TestdataKind, [string, string]>> = {
  nl: {
    linear: ['Concentratie (mg/L)', 'Abs'],
    bradford: ['BSA (µg/ml)', 'A595'],
    growth: ['Tijd (h)', 'OD600'],
    dose: ['Dosis (µM)', 'Respons (%)'],
    enzyme: ['[S] (mM)', 'v0 (µmol/min)'],
    groups: ['Behandeling', 'Meting'],
  },
  en: {
    linear: ['Concentration (mg/L)', 'Abs'],
    bradford: ['BSA (µg/ml)', 'A595'],
    growth: ['Time (h)', 'OD600'],
    dose: ['Dose (µM)', 'Response (%)'],
    enzyme: ['[S] (mM)', 'v0 (µmol/min)'],
    groups: ['Treatment', 'Measurement'],
  },
}
const GROUPS = { nl: ['Controle', 'Behandeld', 'Hoge dosis'], en: ['Control', 'Treated', 'High dose'] }

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const fmt = (v: number, d: number, comma: boolean) => {
  const s = v.toFixed(d)
  return comma ? s.replace('.', ',') : s
}

interface Generated {
  rows: string[][]
  /** De getallen zoals ze in de tabel staan, voor het antwoordblad. */
  xy: [number, number][]
  groups: number[][]
}

function generate(o: TestdataOptions, locale: string): Generated {
  const lang = locale === 'en' ? 'en' : 'nl'
  const comma = lang === 'nl'
  const r = rng(o.seed)
  const points = Math.round(clamp(o.points, 2, 200))
  const reps = Math.round(clamp(o.replicates, 1, 12))
  const setup = testdataSetup(o)
  const p = setup.params
  const cv = clamp(setup.noise, 0, 100) / 100
  const [xh, yh] = HEADERS[lang][o.kind]
  const xy: [number, number][] = []

  if (o.kind === 'groups') {
    // Drie groepen, lang formaat: één rij per meting.
    const means = [p.control!, p.treated!, p.high!]
    const rows = [[xh, yh]]
    const groups: number[][] = [[], [], []]
    GROUPS[lang].forEach((g, k) => {
      for (let i = 0; i < points; i++) {
        const v = Number(Math.max(0, means[k]! * (1 + cv * gauss(r))).toFixed(2))
        groups[k]!.push(v)
        rows.push([g, fmt(v, 2, comma)])
      }
    })
    return { rows, xy, groups }
  }

  const k = KINDS[o.kind](p)
  const header = [xh, ...(reps === 1 ? [yh] : Array.from({ length: reps }, (_, j) => `${yh.replace(/ \(.*\)$/, '')} ${j + 1}${yh.match(/ \(.*\)$/)?.[0] ?? ''}`))]
  const rows = [header]
  for (let i = 0; i < points; i++) {
    const x = k.x(i, points)
    const mean = k.y(x)
    const ys = Array.from({ length: reps }, () => Number((mean + Math.hypot(mean * cv, k.floor * (cv > 0 ? 1 : 0)) * gauss(r)).toFixed(k.decimals)))
    const xr = Number(x.toFixed(k.xDecimals))
    for (const y of ys) xy.push([xr, y])
    rows.push([fmt(x, k.xDecimals, comma).replace(/([.,]\d*?)0+$/, '$1').replace(/[.,]$/, ''), ...ys.map((y) => fmt(y, k.decimals, comma))])
  }
  return { rows, xy, groups: [] }
}

export function testdataDataset(o: TestdataOptions, name: string, locale: string): Dataset {
  return datasetFromRows(name, generate(o, locale).rows, true)
}

export interface TestdataKey {
  params: TestdataParams
  /** Ruis als variatiecoëfficiënt in procent. */
  noise: number
  /** Rechte lijn: de fit door alle punten. */
  fit?: { slope: number; intercept: number; r2: number }
  /** Kromme: R² van de echte kromme op deze getallen. */
  r2?: number
  /** Groepen: de gemiddelden in de tabel en de p van een one-way ANOVA. */
  means?: number[]
  p?: number
}

/** Het antwoordblad bij deze opties: waarmee de data gemaakt zijn en wat eruit hoort te komen. */
export function testdataKey(o: TestdataOptions): TestdataKey {
  const { params, noise } = testdataSetup(o)
  const g = generate(o, 'nl')
  if (o.kind === 'groups') {
    const means = g.groups.map((v) => v.reduce((a, b) => a + b, 0) / v.length)
    return { params, noise, means, p: anova(g.groups)?.p }
  }
  const xs = g.xy.map(([x]) => x)
  const ys = g.xy.map(([, y]) => y)
  if (o.kind === 'linear') {
    const res = regression(xs, ys)
    return { params, noise, fit: res ? { slope: res.slope, intercept: res.intercept, r2: res.r2 } : undefined }
  }
  const f = KINDS[o.kind](params).y
  const mean = ys.reduce((a, b) => a + b, 0) / ys.length
  const ssTot = ys.reduce((a, y) => a + (y - mean) ** 2, 0)
  const ssRes = g.xy.reduce((a, [x, y]) => a + (y - f(x)) ** 2, 0)
  return { params, noise, r2: ssTot > 0 ? 1 - ssRes / ssTot : undefined }
}
