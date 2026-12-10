import type { ChartType } from '../charts/builder'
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

const KINDS: Record<Exclude<TestdataKind, 'groups'>, Kind> = {
  // Lambert-Beer: rechte lijn met een kleine blanco.
  linear: { x: (i) => i * 2, y: (x) => 0.004 + 0.1 * x, floor: 0.003, decimals: 3, xDecimals: 0 },
  // Bradford buigt af bij hoge concentraties (zoals in de browsertest van v0.38.3).
  bradford: { x: (i, n) => (n - 1 - i) * 100, y: (x) => 0.452 + 1.15 * (1 - Math.exp(-x / 1050)), floor: 0.008, decimals: 3, xDecimals: 0 },
  // Logistische groei met een lag-fase.
  growth: { x: (i) => i * 0.5, y: (t) => 0.05 + 1.4 / (1 + Math.exp(-1.6 * (t - 3.5))), floor: 0.004, decimals: 3, xDecimals: 1 },
  // 4PL met EC50 = 1 µM over een verdunningsreeks.
  dose: { x: (i, n) => 1e-3 * 10 ** ((i * 4) / Math.max(1, n - 1)), y: (x) => 5 + 95 / (1 + (1 / x) ** 1.2), floor: 1.5, decimals: 1, xDecimals: 4 },
  // Michaelis-Menten met Vmax = 2,4 en Km = 1,8 mM.
  enzyme: { x: (i) => [0.25, 0.5, 1, 2, 4, 8, 16, 32][i] ?? 2 ** (i - 2), y: (s) => (2.4 * s) / (1.8 + s), floor: 0.02, decimals: 3, xDecimals: 2 },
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

export function testdataDataset(o: TestdataOptions, name: string, locale: string): Dataset {
  const lang = locale === 'en' ? 'en' : 'nl'
  const comma = lang === 'nl'
  const r = rng(o.seed)
  const points = Math.round(clamp(o.points, 2, 200))
  const reps = Math.round(clamp(o.replicates, 1, 12))
  const cv = clamp(o.noise, 0, 100) / 100
  const [xh, yh] = HEADERS[lang][o.kind]

  if (o.kind === 'groups') {
    // Drie groepen, lang formaat: één rij per meting. Behandeld ligt 20 % hoger, hoge dosis 45 %.
    const means = [10, 12, 14.5]
    const rows = [[xh, yh]]
    GROUPS[lang].forEach((g, k) => {
      for (let i = 0; i < points; i++) rows.push([g, fmt(Math.max(0, means[k]! * (1 + cv * gauss(r))), 2, comma)])
    })
    return datasetFromRows(name, rows, true)
  }

  const k = KINDS[o.kind]
  const header = [xh, ...(reps === 1 ? [yh] : Array.from({ length: reps }, (_, j) => `${yh.replace(/ \(.*\)$/, '')} ${j + 1}${yh.match(/ \(.*\)$/)?.[0] ?? ''}`))]
  const rows = [header]
  for (let i = 0; i < points; i++) {
    const x = k.x(i, points)
    const mean = k.y(x)
    const cells = Array.from({ length: reps }, () => fmt(mean + Math.hypot(mean * cv, k.floor * (cv > 0 ? 1 : 0)) * gauss(r), k.decimals, comma))
    rows.push([fmt(x, k.xDecimals, comma).replace(/([.,]\d*?)0+$/, '$1').replace(/[.,]$/, ''), ...cells])
  }
  return datasetFromRows(name, rows, true)
}
