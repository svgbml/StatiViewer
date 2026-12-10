import { type Column, type Dataset, cellText, headerLabel, newColumn, newId, parseNumber } from './dataset'
import { describe } from '../stats/stats'
import { fixed } from '../format'

/**
 * Datasets combineren en ordenen (v0.25.0, ADR 0017). Elke functie maakt een nieuwe dataset en laat de
 * oude staan: zo is er altijd een weg terug, ook zonder ongedaan maken.
 */

/** Een kopie met nieuwe id's; berekende kolommen verwijzen naar de nieuwe kolommen. */
export function duplicateDataset(ds: Dataset, name: string): Dataset {
  const ids = new Map<string, string>()
  for (const c of ds.columns) ids.set(c.id, newId())
  for (const g of ds.groups) ids.set(g.id, newId())
  const remap = (ref: unknown) =>
    typeof ref !== 'string'
      ? ref
      : /^[cg]:/.test(ref)
        ? `${ref.slice(0, 2)}${ids.get(ref.slice(2)) ?? ref.slice(2)}`
        : // Een vrije formule (ADR 0020) bevat verwijzingen als {c:id}.
          ref.replace(/\{([cg]):([^}]+)\}/g, (_, k: string, id: string) => `{${k}:${ids.get(id) ?? id}}`)
  const copy = JSON.parse(JSON.stringify(ds)) as Dataset
  copy.id = newId()
  copy.name = name
  copy.groups = copy.groups.map((g) => ({ ...g, id: ids.get(g.id)! }))
  copy.columns = copy.columns.map((c) => {
    const col: Column = { ...c, id: ids.get(c.id)!, group: c.group ? ids.get(c.group)! : null }
    if (col.formula) col.formula = Object.fromEntries(Object.entries(col.formula).map(([k, v]) => [k, remap(v)])) as Column['formula']
    return col
  })
  if (copy.regression) copy.regression = { ...copy.regression, x: remap(copy.regression.x) as string | null, y: remap(copy.regression.y) as string | null }
  if (copy.cells) copy.cells = Object.fromEntries(Object.entries(copy.cells).map(([k, v]) => [k.replace(/:(.*)$/, (_, id: string) => `:${ids.get(id) ?? id}`), v]))
  delete copy.currentOutput
  return copy
}

const sameColumn = (a: Column, b: Column) => headerLabel(a).toLowerCase() === headerLabel(b).toLowerCase()

/**
 * Onder elkaar: kolommen met dezelfde naam en eenheid komen samen, andere komen erbij. Met `source` krijgt
 * de nieuwe dataset een eerste kolom met de naam van de dataset waar elke rij vandaan komt.
 */
export function stackDatasets(list: Dataset[], name: string, source?: string): Dataset {
  const columns: Column[] = []
  const groups: Dataset['groups'] = []
  const groupIds = new Map<string, string>()
  const place = list.map((ds) =>
    ds.columns.map((c) => {
      let i = columns.findIndex((x) => sameColumn(x, c) && !x.formula)
      if (i < 0) {
        let group: string | null = null
        if (c.group) {
          const g = ds.groups.find((x) => x.id === c.group)!
          const key = g.name.toLowerCase()
          if (!groupIds.has(key)) {
            const id = newId()
            groupIds.set(key, id)
            groups.push({ id, name: g.name })
          }
          group = groupIds.get(key)!
        }
        columns.push({ ...newColumn(c.name, c.unit, c.kind), group, ...(c.quantity ? { quantity: c.quantity } : {}) })
        i = columns.length - 1
      } else if (c.kind === 'text') columns[i]!.kind = 'text'
      return i
    }),
  )
  const rows = list.flatMap((ds, k) =>
    ds.rows.map((r) => {
      const out = Array<string>(columns.length).fill('')
      place[k]!.forEach((i, j) => (out[i] = r[j] ?? ''))
      return out
    }),
  )
  const ds: Dataset = { id: newId(), name, columns, groups, rows }
  if (source) {
    ds.columns.unshift(newColumn(source, '', 'text'))
    let k = 0
    for (const [n, d] of list.entries()) for (let j = 0; j < d.rows.length; j++) ds.rows[k++]!.unshift(list[n]!.name)
  }
  return ds
}

/**
 * Naast elkaar. Met een sleutelkolom in beide datasets (zelfde naam) worden rijen met dezelfde waarde
 * samengevoegd, zoals VERT.ZOEKEN; zonder sleutel rij voor rij.
 */
export function joinDatasets(a: Dataset, b: Dataset, name: string, key?: string): Dataset {
  const ka = key ? a.columns.findIndex((c) => c.id === key) : -1
  const kb = ka >= 0 ? b.columns.findIndex((c) => sameColumn(c, a.columns[ka]!)) : -1
  const copyCols = (ds: Dataset, skip: number) => {
    const g = new Map(ds.groups.map((x) => [x.id, { id: newId(), name: x.name }]))
    return {
      cols: ds.columns.flatMap((c, i) => (i === skip ? [] : [{ ...newColumn(c.name, c.unit, c.kind), group: c.group ? g.get(c.group)!.id : null }])),
      groups: [...g.values()].filter((x) => ds.columns.some((c, i) => i !== skip && c.group && g.get(c.group)!.id === x.id)),
    }
  }
  const left = copyCols(a, -1)
  const right = copyCols(b, kb)
  const columns = [...left.cols, ...right.cols]
  const groups = [...left.groups, ...right.groups]
  const without = (r: string[], skip: number) => r.filter((_, i) => i !== skip)
  let rows: string[][]
  if (ka >= 0 && kb >= 0) {
    const norm = (v: string) => cellText(v).trim().toLowerCase()
    const used = new Set<number>()
    rows = a.rows.map((r) => {
      const j = b.rows.findIndex((x, n) => !used.has(n) && norm(x[kb] ?? '') === norm(r[ka] ?? '') && norm(r[ka] ?? '') !== '')
      if (j >= 0) used.add(j)
      return [...r.map((c) => c ?? ''), ...(j >= 0 ? without(b.rows[j]!, kb) : Array<string>(b.columns.length - 1).fill(''))]
    })
    // Rijen die alleen in b staan, onderaan.
    b.rows.forEach((x, n) => {
      if (used.has(n) || !norm(x[kb] ?? '')) return
      const row = Array<string>(a.columns.length).fill('')
      row[ka] = x[kb] ?? ''
      rows.push([...row, ...without(x, kb)])
    })
  } else {
    const n = Math.max(a.rows.length, b.rows.length)
    rows = Array.from({ length: n }, (_, i) => [...(a.rows[i] ?? Array<string>(a.columns.length).fill('')), ...(b.rows[i] ?? Array<string>(b.columns.length).fill(''))])
  }
  return { id: newId(), name, columns, groups, rows: rows.map((r) => r.map((c) => c ?? '')) }
}

/**
 * Breed naar lang: de gekozen kolommen worden twee kolommen, één met de kolomnaam en één met de waarde.
 * De andere kolommen worden per rij herhaald. Lege waarden komen niet mee.
 */
export function wideToLong(ds: Dataset, valueColumns: string[], nameLabel: string, valueLabel: string, name: string): Dataset {
  const idx = ds.columns.flatMap((c, i) => (valueColumns.includes(c.id) ? [i] : []))
  const keep = ds.columns.flatMap((c, i) => (idx.includes(i) ? [] : [i]))
  const units = new Set(idx.map((i) => ds.columns[i]!.unit))
  const unit = units.size === 1 ? [...units][0]! : ''
  const numeric = idx.every((i) => ds.columns[i]!.kind === 'number')
  const columns = [...keep.map((i) => ({ ...newColumn(ds.columns[i]!.name, ds.columns[i]!.unit, ds.columns[i]!.kind) })), newColumn(nameLabel, '', 'text'), newColumn(valueLabel, unit, numeric ? 'number' : 'text')]
  const rows = ds.rows.flatMap((r) =>
    idx.flatMap((i) => {
      const v = r[i] ?? ''
      return cellText(v).trim() ? [[...keep.map((k) => r[k] ?? ''), ds.columns[i]!.name, v]] : []
    }),
  )
  return { id: newId(), name, columns, groups: [], rows }
}

/**
 * Lang naar breed: elke waarde in `keyColumn` wordt een kolom met de waarden uit `valueColumn`. Rijen met
 * dezelfde waarden in de overige kolommen worden één rij. Komt dezelfde combinatie vaker voor, dan krijgt
 * elke herhaling een eigen rij, zodat er niets verloren gaat.
 */
export function longToWide(ds: Dataset, keyColumn: string, valueColumn: string, name: string): Dataset {
  const k = ds.columns.findIndex((c) => c.id === keyColumn)
  const v = ds.columns.findIndex((c) => c.id === valueColumn)
  if (k < 0 || v < 0 || k === v) return duplicateDataset(ds, name)
  const ids = ds.columns.flatMap((_, i) => (i === k || i === v ? [] : [i]))
  const keys: string[] = []
  for (const r of ds.rows) {
    const key = cellText(r[k] ?? '').trim()
    if (key && !keys.includes(key)) keys.push(key)
  }
  const valueCol = ds.columns[v]!
  const columns = [...ids.map((i) => newColumn(ds.columns[i]!.name, ds.columns[i]!.unit, ds.columns[i]!.kind)), ...keys.map((key) => newColumn(key, valueCol.unit, valueCol.kind))]
  const rows: string[][] = []
  const index = new Map<string, number[]>()
  for (const r of ds.rows) {
    const key = cellText(r[k] ?? '').trim()
    if (!key) continue
    const id = ids.map((i) => r[i] ?? '').join('\u0000')
    const list = index.get(id) ?? []
    let at = list.find((n) => !rows[n]![ids.length + keys.indexOf(key)])
    if (at === undefined) {
      at = rows.length
      rows.push([...ids.map((i) => r[i] ?? ''), ...keys.map(() => '')])
      list.push(at)
      index.set(id, list)
    }
    rows[at]![ids.length + keys.indexOf(key)] = r[v] ?? ''
  }
  return { id: newId(), name, columns, groups: [], rows }
}

// ---- Filteren ----

export type FilterOp = 'eq' | 'ne' | 'lt' | 'le' | 'gt' | 'ge' | 'contains' | 'empty' | 'filled'
export const FILTER_OPS: FilterOp[] = ['eq', 'ne', 'lt', 'le', 'gt', 'ge', 'contains', 'empty', 'filled']

export interface Condition {
  column: string
  op: FilterOp
  value: string
}

/** Klopt de voorwaarde voor deze cel? Getallen vergelijken als getal, tekst zonder hoofdlettergevoeligheid. */
export function matches(cell: string, c: Condition) {
  const text = cellText(cell).trim()
  if (c.op === 'empty') return !text
  if (c.op === 'filled') return !!text
  const a = parseNumber(text)
  const b = parseNumber(c.value)
  const lower = (s: string) => s.trim().toLowerCase()
  if (c.op === 'contains') return lower(text).includes(lower(c.value))
  if (a !== null && b !== null) {
    switch (c.op) {
      case 'eq': return a === b
      case 'ne': return a !== b
      case 'lt': return a < b
      case 'le': return a <= b
      case 'gt': return a > b
      case 'ge': return a >= b
    }
  }
  if (c.op === 'eq') return lower(text) === lower(c.value)
  if (c.op === 'ne') return lower(text) !== lower(c.value)
  const cmp = lower(text).localeCompare(lower(c.value), undefined, { numeric: true })
  if (!text) return false
  return c.op === 'lt' ? cmp < 0 : c.op === 'le' ? cmp <= 0 : c.op === 'gt' ? cmp > 0 : cmp >= 0
}

/** Rijen die aan alle voorwaarden voldoen, als nieuwe dataset. */
export function filterDataset(ds: Dataset, conditions: Condition[], name: string): Dataset {
  const copy = duplicateDataset(ds, name)
  const cols = conditions.map((c) => ds.columns.findIndex((x) => x.id === c.column))
  const keep = ds.rows.map((r) => conditions.every((c, i) => cols[i]! < 0 || matches(r[cols[i]!] ?? '', c)))
  copy.rows = copy.rows.filter((_, i) => keep[i])
  delete copy.cells
  delete copy.hiddenRows
  return copy
}

/**
 * Groeperen op een tekstkolom: één rij per waarde, met per getalkolom het gemiddelde, de SD en n.
 * De volgorde is die van de eerste keer dat een waarde voorkomt.
 */
export function groupBy(ds: Dataset, column: string, words: { mean: string; sd: string; n: string }, name: string, locale = 'nl'): Dataset {
  const k = ds.columns.findIndex((c) => c.id === column)
  const nums = ds.columns.flatMap((c, i) => (i !== k && c.kind === 'number' ? [i] : []))
  const keys: string[] = []
  const rowsOf = new Map<string, number[]>()
  ds.rows.forEach((r, i) => {
    const key = cellText(r[k] ?? '').trim()
    if (!key) return
    if (!rowsOf.has(key)) {
      keys.push(key)
      rowsOf.set(key, [])
    }
    rowsOf.get(key)!.push(i)
  })
  const keyCol = ds.columns[k]!
  const columns = [newColumn(keyCol.name, keyCol.unit, 'text')]
  for (const i of nums) {
    const c = ds.columns[i]!
    columns.push(newColumn(`${c.name}: ${words.mean.toLowerCase()}`, c.unit), newColumn(`${c.name}: ${words.sd}`, c.unit), newColumn(`${c.name}: ${words.n}`, ''))
  }
  const decimals = (i: number) => Math.max(0, ...ds.rows.map((r) => (cellText(r[i] ?? '').split(/[.,]/)[1] ?? '').length)) + 1
  const rows = keys.map((key) => [
    key,
    ...nums.flatMap((i) => {
      const s = describe(rowsOf.get(key)!.map((r) => parseNumber(ds.rows[r]![i] ?? '')).filter((v): v is number => v !== null))
      const d = decimals(i)
      return [s.mean === null ? '' : fixed(s.mean, d, locale), s.sd === null ? '' : fixed(s.sd, d, locale), String(s.n)]
    }),
  ])
  return { id: newId(), name, columns, groups: [], rows }
}
