import { type Dataset, headerLabel, newId, parseNumber } from '../data/dataset'
import { decimalsOf, fixed } from '../format'
import type { OutputSettings } from '../output'
import { describe, groupValues, rowStats } from '../stats/stats'

export type TableKind = 'data' | 'means' | 'summary'

/** Een tabel hoort bij precies één dataset. */
export interface TableOut extends OutputSettings {
  id: string
  datasetId: string
  name: string
  kind: TableKind
  /** Gekozen kolommen; null is alles. */
  columns: string[] | null
  /** Decimalen per kolom; ontbreekt een kolom, dan volgt het de invoer. */
  decimals: Record<string, number>
  caption: string
}

export interface Words {
  mean: string
  sd: string
  n: string
  median: string
  min: string
  max: string
  allReplicates: string
}

export const DUTCH: Words = { mean: 'Gemiddelde', sd: 'SD', n: 'n', median: 'Mediaan', min: 'Min.', max: 'Max.', allReplicates: '{name} (alle herhalingen)' }

export interface BuiltTable {
  keys: string[]
  headers: string[]
  rows: string[][]
  /** Dezelfde cellen als getal (afgerond), of null voor tekst en lege cellen. */
  values: (number | null)[][]
  align: ('left' | 'right')[]
  decimals: (number | null)[]
}

export function newTable(ds: Dataset, kind: TableKind, name: string): TableOut {
  return { id: newId(), datasetId: ds.id, name, kind, columns: null, decimals: {}, caption: '' }
}

interface ColumnDef {
  key: string
  label: string
  numeric: boolean
  /** Standaard aantal decimalen. */
  decimals: number
  /** Waarde per rij (niet bij een samenvatting). */
  cell?: (row: number) => number | string | null
}

function inputDecimals(ds: Dataset, indexes: number[]) {
  return Math.max(0, ...ds.rows.flatMap((r) => indexes.map((i) => decimalsOf(r[i] ?? ''))))
}

const STATS = ['n', 'mean', 'sd', 'median', 'min', 'max'] as const

export function tableColumns(ds: Dataset, kind: TableKind, words: Words = DUTCH): ColumnDef[] {
  if (kind === 'summary') return STATS.map((s) => ({ key: s, label: words[s], numeric: true, decimals: 0 }))
  const out: ColumnDef[] = []
  ds.columns.forEach((c, i) => {
    const numeric = c.kind === 'number'
    if (kind === 'data' || !c.group) {
      out.push({
        key: `c:${c.id}`,
        label: headerLabel(c),
        numeric,
        decimals: inputDecimals(ds, [i]),
        cell: (r) => (numeric ? parseNumber(ds.rows[r]?.[i] ?? '') : (ds.rows[r]?.[i] ?? '')),
      })
    }
    const last = c.group && !ds.columns.slice(i + 1).some((d) => d.group === c.group)
    if (kind === 'means' && last) {
      const g = ds.groups.find((x) => x.id === c.group)!
      const stats = rowStats(ds, g.id)
      const dec = inputDecimals(ds, ds.columns.flatMap((d, j) => (d.group === g.id ? [j] : []))) + 1
      out.push(
        { key: `g:${g.id}:mean`, label: `${g.name}: ${words.mean.toLowerCase()}`, numeric: true, decimals: dec, cell: (r) => stats[r]?.mean ?? null },
        { key: `g:${g.id}:sd`, label: `${g.name}: ${words.sd}`, numeric: true, decimals: dec, cell: (r) => stats[r]?.sd ?? null },
        { key: `g:${g.id}:n`, label: `${g.name}: ${words.n}`, numeric: true, decimals: 0, cell: (r) => stats[r]?.n ?? null },
      )
    }
  })
  return out
}

function round(v: number, decimals: number) {
  return Number(v.toFixed(decimals))
}

export function buildTable(ds: Dataset, table: TableOut, locale: string, words: Words = DUTCH): BuiltTable {
  const all = tableColumns(ds, table.kind, words)
  const cols = table.columns ? all.filter((c) => table.columns!.includes(c.key)) : all
  const decimalsFor = (c: ColumnDef) => table.decimals[c.key] ?? c.decimals

  if (table.kind === 'summary') {
    const series: { label: string; values: number[]; decimals: number }[] = []
    ds.columns.forEach((c, i) => {
      if (c.kind !== 'number' || c.group) return
      const values = ds.rows.map((r) => parseNumber(r[i] ?? '')).filter((v): v is number => v !== null)
      series.push({ label: headerLabel(c), values, decimals: inputDecimals(ds, [i]) })
    })
    for (const g of ds.groups) {
      const idx = ds.columns.flatMap((c, i) => (c.group === g.id ? [i] : []))
      series.push({ label: words.allReplicates.replace('{name}', g.name), values: groupValues(ds, g.id), decimals: inputDecimals(ds, idx) })
    }
    const values: (number | null)[][] = []
    const rows = series.map((s) => {
      const d = describe(s.values)
      const nums: (number | null)[] = [null]
      const row = [
        s.label,
        ...cols.map((c) => {
          const v = d[c.key as (typeof STATS)[number]]
          const dec = table.decimals[c.key] ?? (c.key === 'n' ? 0 : c.key === 'min' || c.key === 'max' ? s.decimals : s.decimals + 1)
          nums.push(v === null ? null : round(v, dec))
          return fixed(v, dec, locale)
        }),
      ]
      values.push(nums)
      return row
    })
    return {
      keys: ['', ...cols.map((c) => c.key)],
      headers: ['', ...cols.map((c) => c.label)],
      rows,
      values,
      align: ['left', ...cols.map(() => 'right' as const)],
      decimals: [null, ...cols.map((c) => table.decimals[c.key] ?? null)],
    }
  }

  const values: (number | null)[][] = []
  const rows = ds.rows.map((_, r) => {
    const nums: (number | null)[] = []
    const row = cols.map((c) => {
      const v = c.cell!(r)
      if (typeof v === 'number') {
        nums.push(round(v, decimalsFor(c)))
        return fixed(v, decimalsFor(c), locale)
      }
      nums.push(null)
      return v ?? ''
    })
    values.push(nums)
    return row
  })
  return {
    keys: cols.map((c) => c.key),
    headers: cols.map((c) => c.label),
    rows,
    values,
    align: cols.map((c) => (c.numeric ? 'right' : 'left')),
    decimals: cols.map((c) => (c.numeric ? decimalsFor(c) : null)),
  }
}

function escape(text: string) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

/** HTML die Word als echte tabel plakt, met lijnen boven, onder en onder de kop. */
export function toHtml(t: BuiltTable, prefix: string, caption: string) {
  const cell = (tag: 'th' | 'td', text: string, i: number, extra = '') =>
    `<${tag} style="text-align:${t.align[i]};padding:2pt 8pt;${extra}">${escape(text)}</${tag}>`
  const head = `<tr>${t.headers.map((h, i) => cell('th', h, i, 'font-weight:normal;border-bottom:1px solid #000;')).join('')}</tr>`
  const body = t.rows.map((r) => `<tr>${r.map((c, i) => cell('td', c, i)).join('')}</tr>`).join('')
  const title = `<p><b>${escape(prefix)}</b>${caption ? ' ' + escape(caption) : ''}</p>`
  return `${title}<table style="border-collapse:collapse;border-top:1.5px solid #000;border-bottom:1.5px solid #000"><thead>${head}</thead><tbody>${body}</tbody></table>`
}

export function toPlainText(t: BuiltTable) {
  return [t.headers, ...t.rows].map((r) => r.join('\t')).join('\n')
}

function csvCell(text: string) {
  return /[;"\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export function toTableCsv(t: BuiltTable) {
  return '﻿' + [t.headers, ...t.rows].map((r) => r.map(csvCell).join(';') + '\r\n').join('')
}
