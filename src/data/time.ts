/**
 * Datums en kloktijden in cellen (v0.25.0, ADR 0017). Een cel blijft tekst; deze functies lezen er een
 * tijdstip uit, in UTC zodat zomertijd geen uur verschil geeft.
 *
 * Herkend: `9:15`, `09:15:30`, `9-12-2026`, `9/12/2026`, `2026-12-09`, en een datum met een tijd erachter
 * (`9-12-2026 09:15`, `2026-12-09T09:15`). Een datum met streepjes of schuine strepen is dag-maand-jaar,
 * zoals in Nederland; alleen het ISO-formaat begint met het jaar.
 */

export interface TimeValue {
  /** Milliseconden sinds 1970 (UTC). Zonder datum: sinds middernacht. */
  ms: number
  hasDate: boolean
  hasTime: boolean
}

const TIME = /^(\d{1,2}):(\d{2})(?::(\d{2})(?:[.,](\d{1,3}))?)?$/
const DMY = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/
const YMD = /^(\d{4})-(\d{1,2})-(\d{1,2})$/

function time(text: string) {
  const m = text.match(TIME)
  if (!m) return null
  const [h, min, s] = [Number(m[1]), Number(m[2]), Number(m[3] ?? 0)]
  if (h > 24 || min > 59 || s > 59 || (h === 24 && (min || s))) return null
  return ((h * 60 + min) * 60 + s) * 1000 + Number((m[4] ?? '').padEnd(3, '0') || 0)
}

function date(text: string) {
  let y: number, mo: number, d: number
  const a = text.match(YMD)
  const b = text.match(DMY)
  if (a) [y, mo, d] = [Number(a[1]), Number(a[2]), Number(a[3])]
  else if (b) [d, mo, y] = [Number(b[1]), Number(b[2]), Number(b[3])]
  else return null
  const ms = Date.UTC(y, mo - 1, d)
  const back = new Date(ms)
  // 31-2-2026 bestaat niet.
  return back.getUTCFullYear() === y && back.getUTCMonth() === mo - 1 && back.getUTCDate() === d ? ms : null
}

export function parseDateTime(text: string): TimeValue | null {
  const s = text.trim()
  if (!s) return null
  const t = time(s)
  if (t !== null) return { ms: t, hasDate: false, hasTime: true }
  const parts = s.split(/[ T]+/)
  const d = date(parts[0]!)
  if (d === null || parts.length > 2) return null
  if (parts.length === 1) return { ms: d, hasDate: true, hasTime: false }
  const tt = time(parts[1]!)
  return tt === null ? null : { ms: d + tt, hasDate: true, hasTime: true }
}

/** Een kolom met tijden: minstens twee gevulde cellen, en elke gevulde cel is een datum of tijd. */
export function isTimeColumn(cells: string[]) {
  const filled = cells.map((c) => c.trim()).filter(Boolean)
  return filled.length >= 2 && filled.every((c) => parseDateTime(c) !== null)
}

const DAY = 86_400_000

/**
 * Tijdstippen per rij. Kloktijden zonder datum lopen over middernacht door: een tijd die kleiner is dan
 * de vorige hoort bij de volgende dag (23:30, 00:15 is 45 minuten later).
 */
export function columnTimes(cells: string[]): (number | null)[] {
  let day = 0
  let prev: number | null = null
  return cells.map((c) => {
    const v = parseDateTime(c)
    if (!v) return null
    if (v.hasDate) return v.ms
    if (prev !== null && v.ms + day < prev) day += DAY
    prev = v.ms + day
    return prev
  })
}

export const TIME_UNITS = { s: 1000, min: 60_000, h: 3_600_000, d: DAY } as const
export type TimeUnit = keyof typeof TIME_UNITS

/** De tijdseenheid uit een kolomeenheid (h, uur, min, s, dag); onbekend wordt uren. */
export function timeUnit(unit: string): TimeUnit {
  const u = unit.trim().toLowerCase()
  if (/^(s|sec|seconde[n]?|seconds?)$/.test(u)) return 's'
  if (/^(min|minuut|minuten|minutes?)$/.test(u)) return 'min'
  if (/^(d|dag|dagen|days?)$/.test(u)) return 'd'
  return 'h'
}

/** Verstreken tijd sinds de eerste gevulde cel, in de gekozen eenheid. */
export function elapsed(cells: string[], unit: TimeUnit): (number | null)[] {
  const t = columnTimes(cells)
  const start = t.find((v) => v !== null)
  return t.map((v) => (v === null || start === undefined ? null : (v - start!) / TIME_UNITS[unit]))
}

/** Hoe een tijdas zijn labels schrijft (d3-tijdnotatie, UTC). */
export function timeFormat(values: TimeValue[]) {
  const dates = values.some((v) => v.hasDate)
  const times = values.some((v) => v.hasTime)
  if (!dates) return '%H:%M'
  const days = new Set(values.map((v) => Math.floor(v.ms / DAY))).size
  if (!times) return '%-d-%-m-%Y'
  return days > 1 ? '%-d-%-m %H:%M' : '%H:%M'
}
