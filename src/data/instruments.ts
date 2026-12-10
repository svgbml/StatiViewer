import { parseNumber } from './dataset'

/**
 * Exports van apparaten herkennen (v0.41.0, ADR 0033): qPCR (Bio-Rad CFX, QuantStudio), HPLC en GC
 * (piektabellen van Shimadzu, Agilent en dergelijke) en Results-tabellen van ImageJ en Fiji. Het
 * resultaat is een nette tabel met een kopregel; wat eromheen stond gaat naar de notities.
 */

export type InstrumentKind = 'qpcr' | 'peaks' | 'imagej'
export interface InstrumentTable {
  kind: InstrumentKind
  /** Kopregel plus rijen, klaar voor `datasetFromRows`. */
  rows: string[][]
  /** Wat de gebruiker moet weten, zoals wells zonder Cq. */
  notes: string[]
  /** Aantal Undetermined of NaN (qPCR). */
  undetermined: number
}

export interface InstrumentWords {
  well: string
  sample: string
  target: string
  task: string
  retention: string
  undetermined: (wells: string) => string
  otherTables: (n: number) => string
}

const norm = (s: string | undefined) => (s ?? '').trim().replace(/\s+/g, ' ')
const findCol = (header: string[], re: RegExp) => header.findIndex((h) => re.test(norm(h)))

// ---- qPCR ----

/** Cq, Ct, CT of Cт (QuantStudio schrijft soms een Cyrillische т), maar niet Cq Mean of Ct SD. */
export const CQ = /^(c[qt]|cт|crt|c[qt] ?value)$/i
export const SAMPLE = /^(sample( name)?|monster(naam)?)$/i
export const TARGET = /^(target( name)?|gene?|detector( name)?|doel(gen)?)$/i
const WELL = /^(well position|well|positie)$/i
const TASK = /^(task|content|taak)$/i
const OMIT = /^omit$/i
/** Geen versterking: dan staat er geen getal maar een woord. */
const NO_CQ = /^(undetermined|undet\.?|nan|n\/a|no ct|no cq|-+)$/i

function qpcr(rows: string[][], w: InstrumentWords): InstrumentTable | null {
  for (let i = 0; i < rows.length; i++) {
    const h = rows[i]!
    const cq = findCol(h, CQ)
    const sample = findCol(h, SAMPLE)
    const target = findCol(h, TARGET)
    if (cq < 0 || sample < 0 || target < 0) continue
    // QuantStudio heeft Well (1, 2, ...) en Well Position (A1, A2, ...); de positie is wat je zoekt.
    const pos = findCol(h, /^well position$/i)
    const well = pos >= 0 ? pos : findCol(h, WELL)
    const task = findCol(h, TASK)
    const omit = findCol(h, OMIT)
    const out: string[][] = [[...(well >= 0 ? [w.well] : []), w.sample, w.target, ...(task >= 0 ? [w.task] : []), 'Cq']]
    const missing: string[] = []
    for (let j = i + 1; j < rows.length; j++) {
      const r = rows[j]!
      const first = norm(r.find((c) => c.trim()))
      if (/^[[#*]/.test(first)) break
      if (!norm(r[sample]) && !norm(r[target]) && !norm(r[cq])) break
      if (omit >= 0 && /^true$/i.test(norm(r[omit]))) continue
      let v = norm(r[cq])
      if (NO_CQ.test(v) || (v && parseNumber(v) === null)) {
        missing.push(well >= 0 ? norm(r[well]) : String(j - i))
        v = ''
      }
      out.push([...(well >= 0 ? [norm(r[well])] : []), norm(r[sample]), norm(r[target]), ...(task >= 0 ? [norm(r[task])] : []), v])
    }
    if (out.length < 3) continue
    const notes = missing.length ? [w.undetermined(missing.join(', '))] : []
    return { kind: 'qpcr', rows: out, notes, undetermined: missing.length }
  }
  return null
}

// ---- HPLC en GC ----

const RT = /^(r\.? ?time|ret\.? ?time|rettime|retention ?time|retentietijd|rt|tr)( ?[[(](min|s|sec)[\])])?$/i
const AREA = /^(area|oppervlak(te)?|piekoppervlak)( ?[[(].*[\])])?$/i

function peaks(rows: string[][], w: InstrumentWords): InstrumentTable | null {
  const tables: { from: number; to: number; rt: number }[] = []
  for (let i = 0; i < rows.length; i++) {
    const h = rows[i]!
    const rt = findCol(h, RT)
    if (rt < 0 || findCol(h, AREA) < 0) continue
    let j = i + 1
    while (j < rows.length && parseNumber(rows[j]![rt] ?? '') !== null) j++
    if (j - i - 1 >= 1) tables.push({ from: i, to: j, rt })
    i = j - 1
  }
  const t = tables[0]
  if (!t) return null
  const block = rows.slice(t.from, t.to)
  const used = block[0]!.map((_, c) => block.some((r) => norm(r[c])))
  const header = block[0]!.map((h, c) => {
    if (c === t.rt) return `${w.retention} (${/\bs(ec)?\b/i.test(h) ? 's' : 'min'})`
    const name = norm(h)
    if (/^area ?%$|^%area$/i.test(name)) return `${name.replace(/ ?%$|^%/, '')} (%)`
    return name
  })
  const out = [header, ...block.slice(1)].map((r) => r.filter((_, c) => used[c]).map(norm))
  // Een titel als [Peak Table(Detector A)] boven de tabel.
  const title = [1, 2, 3].map((k) => norm(rows[t.from - k]?.find((c) => c.trim()))).find((x) => /^\[.*\]$/.test(x))
  const notes = [...(title ? [title.slice(1, -1)] : []), ...(tables.length > 1 ? [w.otherTables(tables.length - 1)] : [])]
  return { kind: 'peaks', rows: out, notes, undetermined: 0 }
}

// ---- ImageJ en Fiji ----

const IMAGEJ = /^(label|area|mean|stddev|mode|min|max|x|y|xm|ym|perim\.|bx|by|width|height|major|minor|angle|circ\.|feret|intden|rawintden|slice|ar|round|solidity|%area|length|minthr|maxthr|median|skew|kurt|ch|frame)$/i

function imagej(rows: string[][]): InstrumentTable | null {
  const h = rows[0]
  if (!h || norm(h[0]) !== '' || h.length < 2) return null
  const known = h.slice(1).filter((c) => IMAGEJ.test(norm(c))).length
  if (known < 2 || known < (h.length - 1) / 2) return null
  // De eerste kolom is een rijnummer: 1, 2, 3, ...
  const body = rows.slice(1).filter((r) => r.some((c) => c.trim()))
  if (!body.length || !body.every((r, i) => norm(r[0]) === String(i + 1))) return null
  return { kind: 'imagej', rows: [h.slice(1).map(norm), ...body.map((r) => r.slice(1).map(norm))], notes: [], undetermined: 0 }
}

/** De eerste herkende export, of null als het een gewone tabel is. */
export function detectInstrument(rows: string[][], w: InstrumentWords): InstrumentTable | null {
  return qpcr(rows, w) ?? peaks(rows, w) ?? imagej(rows)
}
