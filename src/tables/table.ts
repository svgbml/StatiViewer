import { type Dataset, cellText, groupUnit, headerLabel, looksCensored, newId, parseNumber } from '../data/dataset'
import { original } from '../data/checks'
import { maxDecimals } from '../format'
import type { OutputSettings } from '../output'
import { describe, groupValues, rowStats, rowValues } from '../stats/stats'
import { heatFills, tukeyLetters, twoHalves } from './extras'

export type TableKind = 'data' | 'means' | 'summary' | 'tests'
/** Practicum: lichtblauwe kop, grijze zebrarijen, één rand (ADR 0015). APA: drie lijnen. Plain: geen lijnen. */
export type TableStyle = 'practicum' | 'apa' | 'plain'
export const TABLE_STYLES: TableStyle[] = ['practicum', 'apa', 'plain']

/** Een kopje boven meerdere kolommen, van kolom `from` tot en met `to` (sleutels). */
export interface Span {
  label: string
  from: string
  to: string
}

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
  style?: TableStyle
  /** Een totaalrij onderaan met de som van elke getalkolom. */
  total?: boolean
  /** Gemiddelde ± SD in één cel (bij gemiddelden). */
  meanSd?: boolean
  /** Gelijke cellen onder elkaar in de eerste kolom samenvoegen. */
  merge?: boolean
  /** Een lijn na de eerste kolom. */
  firstLine?: boolean
  /** Eenheden in de cellen (1 µl) in plaats van in de kop (Volume (µl)). */
  unitsInCells?: boolean
  /** Kopjes over kolommen; leeg betekent automatisch uit de groepen herhalingen. */
  spans?: Span[] | null
  /** Kolommen waarvan de cellen cursief staan (gennamen). Leeg: automatisch bij een kolom Gen of Gene. */
  italic?: string[] | null
  /** Twee kolommen samengevoegd tot één, met een scheidingsteken. */
  joins?: { a: string; b: string; sep: string }[]
  /** Een tekstkolom gesplitst op een scheidingsteken. */
  splits?: { key: string; sep: string }[]
  /** Toetsentabel: een kolom met p na correctie voor meerdere toetsen (ADR 0021). */
  correction?: 'holm' | 'bonferroni'
  /** Letters na Tukey achter de gemiddelden (v0.51.0). */
  letters?: boolean
  /** Voetnoten, één per regel. */
  notes?: string
  /** Cellen kleuren op hun waarde: per kolom of over de hele tabel. */
  heat?: 'columns' | 'table' | null
  /** Een lange tabel in twee helften naast elkaar. */
  halves?: boolean
}

export interface Words {
  mean: string
  sd: string
  n: string
  median: string
  min: string
  max: string
  allReplicates: string
  /** Voor de totaalrij en de toetsentabel; ontbreekt het, dan Nederlands. */
  total?: string
  test?: string
  comparison?: string
  statistic?: string
  effect?: string
  /** Voetnoot bij letters na Tukey. */
  lettersNote?: string
}

export const DUTCH: Words = { mean: 'Gemiddelde', sd: 'SD', n: 'n', median: 'Mediaan', min: 'Min.', max: 'Max.', allReplicates: '{name}, alle herhalingen', total: 'Totaal', test: 'Toets', comparison: 'Vergelijking', statistic: 'Toetsgrootheid', lettersNote: 'Gemiddelden met een gemeenschappelijke letter verschillen niet significant (Tukey HSD, α = 0,05).' }

export interface BuiltTable {
  keys: string[]
  headers: string[]
  rows: string[][]
  /** Dezelfde cellen als getal (afgerond), of null voor tekst en lege cellen. */
  values: (number | null)[][]
  align: ('left' | 'right')[]
  decimals: (number | null)[]
  /** Kopjes boven de kolommen (indexen, inclusief). */
  spans?: { label: string; from: number; to: number }[]
  /** Totaalrij; de eerste cel is het woord Totaal. */
  totalRow?: string[]
  /** Cursieve kolommen. */
  italic?: boolean[]
  /** Opvulkleur per cel (hex zonder #), of null (v0.51.0). */
  fills?: (string | null)[][]
  /** Twee helften naast elkaar: de tweede helft begint bij deze kolom. */
  halfAt?: number
  /** Voetnoten onder de tabel. */
  notes?: string[]
}

/** Een toets voor de toetsentabel: al uitgerekend door de aanroeper (zie testOut.ts). */
export interface TestRow {
  name: string
  comparison: string
  statistic: string
  df: string
  p: string
  effect?: string
  /** p na correctie voor meerdere toetsen. */
  pAdj?: string
}

export function newTable(ds: Dataset, kind: TableKind, name: string): TableOut {
  return { id: newId(), datasetId: ds.id, name, kind, columns: null, decimals: {}, caption: '', style: 'practicum' }
}

interface ColumnDef {
  key: string
  label: string
  /** Naam en eenheid apart, voor eenheden in de cellen. */
  name: string
  unit: string
  numeric: boolean
  /** Standaard aantal decimalen. */
  decimals: number
  /** Waarde per rij (niet bij een samenvatting). */
  cell?: (row: number) => number | string | null
  /** De groep herhalingen waar de kolom bij hoort (voor automatische kopjes). */
  group?: string
}

function inputDecimals(ds: Dataset, indexes: number[]) {
  return maxDecimals(ds.rows, indexes)
}

const STATS = ['n', 'mean', 'sd', 'median', 'min', 'max'] as const
const TEST_COLS = ['test', 'comparison', 'statistic', 'df', 'p', 'pAdj', 'effect'] as const

export function tableColumns(ds: Dataset, kind: TableKind, words: Words = DUTCH, table?: Pick<TableOut, 'correction'>): ColumnDef[] {
  if (kind === 'summary') return STATS.map((s) => ({ key: s, label: words[s], name: words[s], unit: '', numeric: true, decimals: 0 }))
  if (kind === 'tests') {
    const method = table?.correction === 'bonferroni' ? 'Bonferroni' : 'Holm'
    const label = { test: words.test ?? 'Toets', comparison: words.comparison ?? 'Vergelijking', statistic: words.statistic ?? 'Toetsgrootheid', df: 'df', p: 'p', pAdj: `p (${method})`, effect: words.effect ?? 'Effectgrootte' }
    return TEST_COLS.filter((k) => k !== 'pAdj' || table?.correction).map((k) => ({ key: k, label: label[k], name: label[k], unit: '', numeric: k === 'df' || k === 'p' || k === 'pAdj', decimals: 0 }))
  }
  const out: ColumnDef[] = []
  ds.columns.forEach((c, i) => {
    const numeric = c.kind === 'number'
    if (kind === 'data' || !c.group) {
      out.push({
        key: `c:${c.id}`,
        label: headerLabel(c),
        name: c.name,
        unit: c.unit,
        numeric,
        decimals: inputDecimals(ds, [i]),
        cell: (r) => {
          // Zoals ingevoerd: `<0,05` blijft `<0,05`, ook als hij meerekent als 0,025 (ADR 0032).
          const entered = original(ds).rows[r]?.[i] ?? ''
          if (kind === 'data' && numeric && looksCensored(entered)) return cellText(entered).trim()
          return numeric ? parseNumber(ds.rows[r]?.[i] ?? '') : (ds.rows[r]?.[i] ?? '')
        },
        group: kind === 'data' ? (c.group ?? undefined) : undefined,
      })
    }
    const last = c.group && !ds.columns.slice(i + 1).some((d) => d.group === c.group)
    if (kind === 'means' && last) {
      const g = ds.groups.find((x) => x.id === c.group)!
      const stats = rowStats(ds, g.id)
      const dec = inputDecimals(ds, ds.columns.flatMap((d, j) => (d.group === g.id ? [j] : []))) + 1
      const unit = c.unit
      out.push(
        { key: `g:${g.id}:mean`, label: headerLabel({ name: `${g.name}: ${words.mean.toLowerCase()}`, unit }), name: words.mean, unit, numeric: true, decimals: dec, cell: (r) => stats[r]?.mean ?? null, group: g.id },
        { key: `g:${g.id}:sd`, label: headerLabel({ name: `${g.name}: ${words.sd}`, unit }), name: words.sd, unit, numeric: true, decimals: dec, cell: (r) => stats[r]?.sd ?? null, group: g.id },
        { key: `g:${g.id}:n`, label: `${g.name}: ${words.n}`, name: words.n, unit: '', numeric: true, decimals: 0, cell: (r) => stats[r]?.n ?? null, group: g.id },
      )
    }
  })
  return out
}

function round(v: number, decimals: number) {
  return Number(v.toFixed(decimals))
}

/** Een getal met vaste decimalen; vanaf 10 000 met duizendtalscheiding (33.951.588), zoals in de handleiding. */
export function tableNumber(v: number | null | undefined, decimals: number, locale: string) {
  if (v === null || v === undefined || !Number.isFinite(v)) return ''
  return new Intl.NumberFormat(locale, { minimumFractionDigits: decimals, maximumFractionDigits: decimals, useGrouping: Math.abs(v) >= 10000 }).format(v).replace(/^-/, '−')
}

const isGeneColumn = (name: string) => /^(gen|gene|genen|genes|gennaam|gene name|gene symbol)$/i.test(name.trim())

export function buildTable(ds: Dataset, table: TableOut, locale: string, words: Words = DUTCH, tests: TestRow[] = []): BuiltTable {
  let t = buildCore(ds, table, locale, words, tests)
  const notes: string[] = []
  // Letters na Tukey achter het gemiddelde van elke groep herhalingen (v0.51.0).
  if (table.letters && table.kind === 'means') {
    let any = false
    for (const g of ds.groups) {
      const col = t.keys.findIndex((k) => k === `g:${g.id}:mean` || k === `g:${g.id}:meanSd`)
      if (col < 0) continue
      const idx = ds.rows.flatMap((r, i) => (rowValues(ds, r, g.id).length ? [i] : []))
      const letters = idx.length >= 2 ? tukeyLetters(idx.map((i) => rowValues(ds, ds.rows[i]!, g.id))) : null
      if (!letters) continue
      any = true
      t = { ...t, rows: t.rows.map((r, i) => (idx.includes(i) ? r.map((c, j) => (j === col && c ? `${c} ${letters[idx.indexOf(i)]}` : c)) : r)) }
    }
    if (any) notes.push(words.lettersNote ?? DUTCH.lettersNote!)
  }
  notes.push(...(table.notes ?? '').split(String.fromCharCode(10)).map((s) => s.trim()).filter(Boolean))
  if (notes.length) t = { ...t, notes }
  if (table.heat) t = { ...t, fills: heatFills(t.values, table.heat) }
  if (table.halves && (table.kind === 'data' || table.kind === 'means')) t = twoHalves(t)
  return t
}

function buildCore(ds: Dataset, table: TableOut, locale: string, words: Words, tests: TestRow[]): BuiltTable {
  const all = tableColumns(ds, table.kind, words, table)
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
      series.push({ label: words.allReplicates.replace('{name}', headerLabel({ name: g.name, unit: groupUnit(ds, g.id) })), values: groupValues(ds, g.id), decimals: inputDecimals(ds, idx) })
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
          return tableNumber(v, dec, locale)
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

  if (table.kind === 'tests') {
    return {
      keys: cols.map((c) => c.key),
      headers: cols.map((c) => c.label),
      rows: tests.map((t) => cols.map((c) => (c.key === 'test' ? t.name : (t[c.key as keyof TestRow] ?? '')))),
      values: tests.map(() => cols.map(() => null)),
      align: cols.map((c) => (c.numeric || c.key === 'statistic' || c.key === 'effect' ? 'right' : 'left')),
      decimals: cols.map(() => null),
    }
  }

  // Gegevens of gemiddelden: per kolom tekst, getal en uitlijning; daarna samenvoegen, splitsen en kopjes.
  interface Out {
    key: string
    header: string
    cells: string[]
    nums: (number | null)[]
    align: 'left' | 'right'
    decimals: number | null
    group?: string
    numeric: boolean
  }
  const unitsInCells = !!table.unitsInCells
  const withUnit = (text: string, unit: string) => (unitsInCells && unit && text ? `${text} ${unit}` : text)
  let out: Out[] = cols.map((c) => {
    const nums: (number | null)[] = []
    const cells = ds.rows.map((_, r) => {
      const v = c.cell!(r)
      if (typeof v === 'number') {
        nums.push(round(v, decimalsFor(c)))
        return withUnit(tableNumber(v, decimalsFor(c), locale), c.unit)
      }
      nums.push(null)
      return v ?? ''
    })
    const header = unitsInCells && c.unit ? c.label.replace(` (${c.unit})`, '') : c.label
    return { key: c.key, header, cells, nums, align: c.numeric ? 'right' : 'left', decimals: c.numeric ? decimalsFor(c) : null, group: c.group, numeric: c.numeric }
  })

  // Gemiddelde ± SD in één cel.
  if (table.kind === 'means' && table.meanSd) {
    const merged: Out[] = []
    for (const o of out) {
      if (o.key.endsWith(':sd') && merged.length && merged[merged.length - 1]!.key === o.key.replace(/:sd$/, ':mean')) {
        const m = merged[merged.length - 1]!
        m.cells = m.cells.map((v, i) => (v && o.cells[i] ? `${v} ± ${o.cells[i]}` : v))
        m.header = m.header.replace(words.mean.toLowerCase(), `${words.mean.toLowerCase()} ± ${words.sd}`)
        m.key = m.key.replace(/:mean$/, ':meanSd')
        m.numeric = false
        continue
      }
      merged.push(o)
    }
    out = merged
  }

  for (const j of table.joins ?? []) {
    const ia = out.findIndex((o) => o.key === j.a)
    const ib = out.findIndex((o) => o.key === j.b)
    if (ia < 0 || ib < 0 || ia === ib) continue
    const a = out[ia]!
    const b = out[ib]!
    a.cells = a.cells.map((v, i) => [v, b.cells[i]].filter(Boolean).join(j.sep))
    a.header = `${a.header}${j.sep}${b.header}`
    a.key = `${a.key}+${b.key}`
    a.numeric = false
    a.nums = a.nums.map(() => null)
    out.splice(ib, 1)
  }

  for (const sp of table.splits ?? []) {
    const i = out.findIndex((o) => o.key === sp.key)
    if (i < 0 || !sp.sep) continue
    const o = out[i]!
    const parts = o.cells.map((v) => v.split(sp.sep).map((x) => x.trim()))
    const width = Math.max(1, ...parts.map((p) => p.length))
    const pieces: Out[] = Array.from({ length: width }, (_, k) => {
      const cells = parts.map((p) => p[k] ?? '')
      const numeric = cells.every((c) => !c || parseNumber(c) !== null) && cells.some(Boolean)
      return { key: `${o.key}#${k}`, header: `${o.header} ${k + 1}`, cells, nums: cells.map((c) => (numeric ? parseNumber(c) : null)), align: numeric ? 'right' : 'left', decimals: null, numeric }
    })
    out.splice(i, 1, ...pieces)
  }

  // Kopjes: zelf gekozen, of automatisch uit de groepen (dan zonder groepsnaam in de kop eronder).
  let spans: BuiltTable['spans']
  if (table.spans?.length) {
    spans = table.spans.flatMap((s) => {
      const from = out.findIndex((o) => o.key === s.from)
      const to = out.findIndex((o) => o.key === s.to)
      return from >= 0 && to >= from ? [{ label: s.label, from, to }] : []
    })
  } else if (table.spans === undefined || table.spans === null) {
    spans = []
    out.forEach((o, i) => {
      if (!o.group) return
      const g = ds.groups.find((x) => x.id === o.group)
      const last = spans![spans!.length - 1]
      if (last && last.to === i - 1 && out[i - 1]!.group === o.group) last.to = i
      else spans!.push({ label: g?.name ?? '', from: i, to: i })
    })
    spans = spans.filter((s) => s.to > s.from)
    // Eén letter (n, p) is een symbool: niet als hoofdletter schrijven.
    const cap = (h: string) => (h.length > 1 ? h.charAt(0).toUpperCase() + h.slice(1) : h)
    for (const s of spans) for (let i = s.from; i <= s.to; i++) if (out[i]!.header.startsWith(`${s.label}: `)) out[i]!.header = cap(out[i]!.header.slice(s.label.length + 2))
  }

  let totalRow: string[] | undefined
  if (table.total) {
    totalRow = out.map((o, i) => {
      if (i === 0 && !o.numeric) return words.total ?? 'Totaal'
      if (!o.numeric) return ''
      const vals = o.nums.filter((v): v is number => v !== null)
      if (!vals.length) return ''
      const dec = o.decimals ?? 0
      return withUnit(tableNumber(vals.reduce((a, b) => a + b, 0), dec, locale), cols.find((c) => c.key === o.key)?.unit ?? '')
    })
    if (out[0]?.numeric) totalRow[0] = words.total ?? 'Totaal'
  }

  const italicKeys = table.italic ?? cols.filter((c) => !c.numeric && isGeneColumn(c.name)).map((c) => c.key)
  return {
    keys: out.map((o) => o.key),
    headers: out.map((o) => o.header),
    rows: ds.rows.map((_, r) => out.map((o) => o.cells[r]!)),
    values: ds.rows.map((_, r) => out.map((o) => o.nums[r] ?? null)),
    align: out.map((o) => o.align),
    decimals: out.map((o) => o.decimals),
    ...(spans?.length ? { spans } : {}),
    ...(totalRow ? { totalRow } : {}),
    italic: out.map((o) => italicKeys.includes(o.key)),
  }
}

function escape(text: string) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/** rs-nummers worden een link naar dbSNP; verder alleen tekst. */
const RS = /^rs\d{1,12}$/
function cellHtml(text: string, italic: boolean) {
  const t = escape(text)
  const inner = RS.test(text.trim()) ? `<a href="https://www.ncbi.nlm.nih.gov/snp/${text.trim()}" target="_blank" rel="noopener noreferrer">${t}</a>` : t
  return italic ? `<i>${inner}</i>` : inner
}

export interface RenderOptions {
  style?: TableStyle
  merge?: boolean
  firstLine?: boolean
}

/** Kleuren en lijnen per stijl, gedeeld met de Word-export. */
export const STYLE_COLORS = { head: 'DDEBF7', zebra: 'F2F2F2', border: '808080' }

/** Rijspan per cel in de eerste kolom: gelijke cellen onder elkaar worden één cel. */
export function mergeSpans(rows: string[][]) {
  const span = rows.map(() => 1)
  for (let i = 0; i < rows.length; ) {
    let j = i + 1
    while (j < rows.length && rows[j]![0] && rows[j]![0] === rows[i]![0]) j++
    span[i] = j - i
    for (let k = i + 1; k < j; k++) span[k] = 0
    i = j
  }
  return span
}

/** HTML die Word en Excel als echte tabel plakken, in de gekozen stijl. De site toont precies deze HTML. */
export function toHtml(t: BuiltTable, prefix: string, caption: string, o: RenderOptions = {}) {
  const style = o.style ?? 'apa'
  const line = (w: number, c = '#000') => `${w}pt solid ${c}`
  const grey = `#${STYLE_COLORS.border}`
  const pad = style === 'practicum' ? 'padding:3pt 8pt;' : 'padding:2pt 8pt;'
  const first = (i: number) => (o.firstLine && i === 0 ? `border-right:${line(0.75, grey)};` : '')
  const half = (i: number) => (t.halfAt && i === t.halfAt ? `border-left:${line(0.75, grey)};` : '')
  const cell = (tag: 'th' | 'td', html: string, i: number, extra = '', attrs = '') => `<${tag}${attrs} style="text-align:${t.align[i]};${pad}${first(i)}${half(i)}${extra}">${html}</${tag}>`

  const headStyle = style === 'practicum' ? `background:#${STYLE_COLORS.head};font-weight:bold;` : style === 'apa' ? `font-weight:normal;border-bottom:${line(0.75)};` : 'font-weight:bold;'
  let spanRow = ''
  if (t.spans?.length) {
    const cells: string[] = []
    for (let i = 0; i < t.headers.length; ) {
      const s = t.spans.find((x) => x.from === i)
      if (s) {
        const under = style === 'apa' ? `border-bottom:${line(0.75)};` : ''
        cells.push(`<th colspan="${s.to - s.from + 1}" style="text-align:center;${pad}${headStyle.replace(/border-bottom:[^;]*;/, '')}${under}${o.firstLine && s.from === 0 ? `border-right:${line(0.75, grey)};` : ''}">${escape(s.label)}</th>`)
        i = s.to + 1
      } else {
        cells.push(cell('th', '', i, headStyle.replace(/border-bottom:[^;]*;/, '')))
        i++
      }
    }
    spanRow = `<tr>${cells.join('')}</tr>`
  }
  const head = `<tr>${t.headers.map((h, i) => cell('th', escape(h), i, headStyle)).join('')}</tr>`
  const spans = o.merge ? mergeSpans(t.rows) : t.rows.map(() => 1)
  const body = t.rows
    .map((r, ri) => {
      const zebra = style === 'practicum' && ri % 2 === 1 ? `background:#${STYLE_COLORS.zebra};` : ''
      const last = style === 'apa' && ri === t.rows.length - 1 && !t.totalRow ? `border-bottom:${line(1.5)};` : ''
      const cells = r.flatMap((c, i) => {
        if (i === 0 && spans[ri] === 0) return []
        const rs = i === 0 && spans[ri]! > 1 ? ` rowspan="${spans[ri]}"` : ''
        const fill = t.fills?.[ri]?.[i] ? `background:#${t.fills[ri]![i]};` : zebra
        return [cell('td', cellHtml(c, !!t.italic?.[i]), i, `${fill}${last}${rs ? 'vertical-align:middle;' : ''}`, rs)]
      })
      return `<tr>${cells.join('')}</tr>`
    })
    .join('')
  const total = t.totalRow
    ? `<tr>${t.totalRow.map((c, i) => cell('td', escape(c), i, `font-weight:bold;border-top:${line(style === 'plain' ? 0.75 : 1)};${style === 'apa' ? `border-bottom:${line(1.5)};` : ''}`)).join('')}</tr>`
    : ''
  const title = prefix || caption ? `<p><b>${escape(prefix)}</b>${caption ? ' ' + escape(caption) : ''}</p>` : ''
  const tableStyle =
    style === 'practicum' ? `border-collapse:collapse;border:${line(0.75, grey)}` : style === 'apa' ? `border-collapse:collapse;border-top:${line(1.5)};border-bottom:${line(1.5)}` : 'border-collapse:collapse'
  const notes = t.notes?.length ? t.notes.map((n) => `<p style="margin:2pt 0 0;font-size:9pt">${escape(n)}</p>`).join('') : ''
  return `${title}<table style="${tableStyle}"><thead>${spanRow}${head}</thead><tbody>${body}${total}</tbody></table>${notes}`
}

export function toPlainText(t: BuiltTable) {
  return [t.headers, ...t.rows, ...(t.totalRow ? [t.totalRow] : []), ...(t.notes ?? []).map((n) => [n])].map((r) => r.join('\t')).join('\n')
}

function csvCell(text: string) {
  return /[;"\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export function toTableCsv(t: BuiltTable) {
  return String.fromCharCode(0xfeff) + [t.headers, ...t.rows, ...(t.totalRow ? [t.totalRow] : [])].map((r) => r.map(csvCell).join(';') + '\r\n').join('')
}
