import { read, utils, write } from 'xlsx'
import { type Dataset, headerLabel, parseNumber } from './dataset'

export interface Sheet {
  name: string
  rows: string[][]
}

/** Leest alle tabbladen van een Excelbestand. Getallen krijgen het gekozen decimaalteken. */
export function readWorkbook(data: ArrayBuffer, decimal: ',' | '.'): Sheet[] {
  const wb = read(data, { cellDates: true })
  return wb.SheetNames.map((name) => {
    const raw = utils.sheet_to_json<unknown[]>(wb.Sheets[name]!, { header: 1, raw: true, defval: '', blankrows: true })
    return { name, rows: raw.map((r) => r.map((v) => cellText(v, decimal))) }
  })
}

function cellText(v: unknown, decimal: ',' | '.') {
  if (typeof v === 'number') return decimal === ',' ? String(v).replace('.', ',') : String(v)
  if (v instanceof Date) return v.toISOString().slice(0, 10)
  return String(v ?? '')
}

/** Een Excelbestand met de dataset; getalkolommen als echte getallen. */
export function writeWorkbook(ds: Dataset): ArrayBuffer {
  return writeDatasetsWorkbook([ds])
}

/** Reservekopie: alle datasets in één Excelbestand, één tabblad per dataset. */
export function writeDatasetsWorkbook(datasets: Dataset[]): ArrayBuffer {
  const wb = utils.book_new()
  for (const ds of datasets) {
    const base = safeSheetName(ds.name)
    let name = base
    for (let i = 2; wb.SheetNames.some((n) => n.toLowerCase() === name.toLowerCase()); i++) name = `${base.slice(0, 31 - String(i).length - 1)} ${i}`
    utils.book_append_sheet(wb, sheetFor(ds), name)
  }
  return write(wb, { type: 'array', bookType: 'xlsx' })
}

function sheetFor(ds: Dataset) {
  const body = ds.rows.map((r) =>
    r.map((cell, i) => {
      if (cell.trim() === '') return null
      if (ds.columns[i]?.kind === 'number') return parseNumber(cell) ?? cell
      return cell
    }),
  )
  return utils.aoa_to_sheet([ds.columns.map(headerLabel), ...body])
}

function safeSheetName(name: string) {
  return name.replace(/[\/?*[\]:]/g, ' ').slice(0, 31).trim() || 'Dataset'
}

/** Een opgemaakte tabel als Excelbestand: getallen als getal met het gekozen aantal decimalen. */
export function writeTableWorkbook(t: { headers: string[]; rows: string[][]; values: (number | null)[][]; decimals: (number | null)[] }, name: string): ArrayBuffer {
  const aoa = [t.headers, ...t.rows.map((r, i) => r.map((text, j) => t.values[i]?.[j] ?? (text === '' ? null : text)))]
  const sheet = utils.aoa_to_sheet(aoa)
  t.values.forEach((row, i) =>
    row.forEach((v, j) => {
      const cell = sheet[utils.encode_cell({ r: i + 1, c: j })]
      const dec = t.decimals[j]
      if (v !== null && cell && dec !== null && dec !== undefined) cell.z = dec > 0 ? `0.${'0'.repeat(dec)}` : '0'
    }),
  )
  const wb = utils.book_new()
  utils.book_append_sheet(wb, sheet, safeSheetName(name))
  return write(wb, { type: 'array', bookType: 'xlsx' })
}
