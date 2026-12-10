import { type Dataset, parseNumber } from '../data/dataset'
import { CQ, SAMPLE, TARGET } from '../data/instruments'

/**
 * Relatieve expressie uit qPCR (v0.41.0, ADR 0033): de ΔΔCt-methode (Livak en Schmittgen 2001) en,
 * met een efficiëntie per gen, de methode van Pfaffl (2001). Bij meer referentiegenen telt het
 * gemiddelde van hun log-verhoudingen (het geometrisch gemiddelde, zoals bij geNorm).
 */

export interface QpcrSettings {
  /** Referentiegenen (huishoudgenen), op naam. */
  reference: string[]
  /** Het controlemonster (kalibrator). */
  control: string
  /** Efficiëntie per gen in procent (100 % = verdubbeling per cyclus); leeg is 100 %. */
  efficiency?: Record<string, number>
}

export interface QpcrColumns {
  sample: number
  target: number
  cq: number
  task: number
}

/** Kolommen met monster, gen en Cq, zoals uit een qPCR-export of zelf getypt. */
export function qpcrColumns(ds: Dataset): QpcrColumns | null {
  const find = (re: RegExp) => ds.columns.findIndex((c) => re.test(c.name.trim()))
  const sample = find(SAMPLE)
  const target = find(TARGET)
  const cq = find(CQ)
  if (sample < 0 || target < 0 || cq < 0 || ds.columns[cq]!.kind !== 'number') return null
  return { sample, target, cq, task: find(/^(task|content|taak)$/i) }
}

/** Geen echte monsters: no-template controls, standaarden en negatieve controles. */
const NOT_SAMPLE = /^(ntc|std|standard|standaard|neg|negative|nrt|nac|no template)/i

export interface Replicates {
  values: number[]
  mean: number
  sd: number
}

/** Cq-waarden per monster en gen (technische herhalingen). */
export function qpcrData(ds: Dataset, cols: QpcrColumns) {
  const map = new Map<string, Map<string, number[]>>()
  const samples: string[] = []
  const targets: string[] = []
  for (const r of ds.rows) {
    const s = (r[cols.sample] ?? '').trim()
    const g = (r[cols.target] ?? '').trim()
    const cq = parseNumber(r[cols.cq] ?? '')
    if (!s || !g) continue
    if (cols.task >= 0 && NOT_SAMPLE.test((r[cols.task] ?? '').trim())) continue
    if (!samples.includes(s)) samples.push(s)
    if (!targets.includes(g)) targets.push(g)
    if (cq === null) continue
    const bySample = map.get(s) ?? new Map<string, number[]>()
    map.set(s, bySample)
    bySample.set(g, [...(bySample.get(g) ?? []), cq])
  }
  const reps = (s: string, g: string): Replicates | null => {
    const v = map.get(s)?.get(g)
    if (!v?.length) return null
    const mean = v.reduce((a, b) => a + b, 0) / v.length
    const sd = v.length > 1 ? Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / (v.length - 1)) : 0
    return { values: v, mean, sd }
  }
  return { samples, targets, reps }
}

export interface QpcrResult {
  sample: string
  target: string
  n: number
  cq: number
  sd: number
  /** Gemiddelde Cq van de referentiegenen in dit monster. */
  refCq: number
  dct: number
  ddct: number
  /** Relatieve expressie ten opzichte van het controlemonster. */
  fold: number
  /** Bereik uit de SD van ΔCt: fold · 2^(∓SD). */
  low: number
  high: number
  /** Technische herhalingen die meer dan 0,5 cyclus uiteenlopen. */
  spread: boolean
}

/** Een efficiëntie in procent als versterkingsfactor per cyclus: 100 % geeft 2. */
export const amplification = (pct: number | undefined) => 1 + (pct ?? 100) / 100

/** Efficiëntie uit de helling van een standaardreeks (Cq tegen log10 hoeveelheid): E = 10^(−1/helling) − 1. */
export const efficiencyFromSlope = (slope: number) => (10 ** (-1 / slope) - 1) * 100

export function relativeExpression(ds: Dataset, cols: QpcrColumns, s: QpcrSettings): QpcrResult[] {
  const { samples, targets, reps } = qpcrData(ds, cols)
  const refs = s.reference.filter((g) => targets.includes(g))
  if (!refs.length || !samples.includes(s.control)) return []
  const log2E = (g: string) => Math.log2(amplification(s.efficiency?.[g]))
  const refOf = (sample: string) => {
    const r = refs.map((g) => reps(sample, g))
    if (r.some((x) => !x)) return null
    const k = r.length
    return {
      cq: r.reduce((a, x) => a + x!.mean, 0) / k,
      variance: r.reduce((a, x) => a + x!.sd ** 2, 0) / k ** 2,
      byGene: new Map(refs.map((g, i) => [g, r[i]!.mean])),
    }
  }
  const ctrlRef = refOf(s.control)
  if (!ctrlRef) return []
  const out: QpcrResult[] = []
  for (const g of targets.filter((x) => !refs.includes(x))) {
    const ctrl = reps(s.control, g)
    if (!ctrl) continue
    for (const sample of samples) {
      const t = reps(sample, g)
      const ref = refOf(sample)
      if (!t || !ref) continue
      const dct = t.mean - ref.cq
      const ddct = dct - (ctrl.mean - ctrlRef.cq)
      // Pfaffl: E_doel^(Cq controle − Cq monster) gedeeld door het geometrisch gemiddelde van de referenties.
      const log2Ref = refs.reduce((a, r) => a + (ctrlRef.byGene.get(r)! - ref.byGene.get(r)!) * log2E(r), 0) / refs.length
      const log2Fold = (ctrl.mean - t.mean) * log2E(g) - log2Ref
      const sd = Math.sqrt(t.sd ** 2 + ref.variance)
      const fold = 2 ** log2Fold
      out.push({ sample, target: g, n: t.values.length, cq: t.mean, sd: t.sd, refCq: ref.cq, dct, ddct, fold, low: fold * 2 ** -sd, high: fold * 2 ** sd, spread: Math.max(...t.values) - Math.min(...t.values) > 0.5 })
    }
  }
  return out
}

/** Een gen dat in elk monster ongeveer even hoog zit, is een goede kandidaat als referentie. */
export function guessReference(ds: Dataset, cols: QpcrColumns): string | null {
  const { targets } = qpcrData(ds, cols)
  const known = targets.find((g) => /^(gapdh|actb|β-?actin|b-?actin|18s|rplp0|hprt1?|tbp|b2m|ubc|ywhaz|ef1a|eef1a1|rpl13a|pgk1|ppia|sdha|hmbs|tubulin|tuba1a)$/i.test(g))
  return known ?? null
}
