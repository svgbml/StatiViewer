import { type CellObject, SSF, read, utils, write } from 'xlsx'
import { type Dataset, cellText as visibleText, headerLabel, parseNumber } from './dataset'

export interface Sheet {
  name: string
  rows: string[][]
}

/** Leest alle tabbladen van een Excelbestand. Getallen krijgen het gekozen decimaalteken. */
export function readWorkbook(data: ArrayBuffer, decimal: ',' | '.'): Sheet[] {
  const wb = read(data, { cellDates: false, cellNF: true })
  return wb.SheetNames.map((name) => {
    const sheet = wb.Sheets[name]!
    if (!sheet['!ref']) return { name, rows: [] }
    const range = utils.decode_range(sheet['!ref'])
    const rows: string[][] = []
    for (let r = range.s.r; r <= range.e.r; r++) {
      const row: string[] = []
      for (let c = range.s.c; c <= range.e.c; c++) row.push(cellText(sheet[utils.encode_cell({ r, c })], decimal))
      rows.push(row)
    }
    return { name, rows }
  })
}

const pad = (n: number) => String(n).padStart(2, '0')

function cellText(cell: CellObject | undefined, decimal: ',' | '.') {
  if (!cell || cell.v === undefined || cell.v === null) return ''
  if (cell.t === 'n' && typeof cell.v === 'number') {
    const fmt = typeof cell.z === 'string' ? cell.z : ''
    if (fmt && SSF.is_date(fmt)) return dateText(cell.v, fmt)
    // Rekenruis uit formules (0,30000000000000004) wegronden op 15 significante cijfers, zoals Excel toont.
    const text = String(Number(cell.v.toPrecision(15)))
    return decimal === ',' ? text.replace('.', ',') : text
  }
  if (cell.t === 'e') return cell.w ?? ''
  return String(cell.v)
}

/** Datums als 2024-03-15, tijden als 13:30, verstreken tijd als 36:00:00. Rekent zonder tijdzone. */
function dateText(v: number, fmt: string) {
  if (/\[[hms]+\]/i.test(fmt)) {
    const seconds = Math.round(v * 86400)
    return `${Math.floor(seconds / 3600)}:${pad(Math.floor((seconds % 3600) / 60))}:${pad(seconds % 60)}`
  }
  const d = SSF.parse_date_code(v)
  const time = `${pad(d.H)}:${pad(d.M)}${d.S ? ':' + pad(d.S) : ''}`
  if (v < 1) return time
  const date = `${d.y}-${pad(d.m)}-${pad(d.d)}`
  return d.H || d.M || d.S ? `${date} ${time}` : date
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
    r.map((raw, i) => {
      // Uitgesloten waarden gaan als gewoon getal mee: Excel kent het uitsluitteken niet.
      const cell = visibleText(raw)
      if (cell.trim() === '') return null
      if (ds.columns[i]?.kind === 'number') return parseNumber(cell) ?? cell
      return cell
    }),
  )
  return utils.aoa_to_sheet([ds.columns.map(headerLabel), ...body])
}

/** Excel weigert \ / ? * [ ] :, een apostrof aan begin of eind, en de naam History. */
export function safeSheetName(name: string) {
  const s =
    name
      .replace(/[\\/?*[\]:]/g, ' ')
      .replace(/^'+|'+$/g, '')
      .slice(0, 31)
      .trim() || 'Dataset'
  return s.toLowerCase() === 'history' ? 'History 1' : s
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
