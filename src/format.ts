import { parseNumber } from './data/dataset'

/** Het aantal decimalen zoals de gebruiker het getal intypte. */
export function decimalsOf(text: string) {
  if (parseNumber(text) === null) return 0
  const s = text.trim()
  if (/e/i.test(s)) return 3
  const sep = Math.max(s.lastIndexOf(','), s.lastIndexOf('.'))
  if (sep < 0) return 0
  return s.length - sep - 1
}

/** Het grootste aantal decimalen in deze kolommen, zonder de lijst uit te pakken (grote datasets). */
export function maxDecimals(rows: string[][], indexes: number[]) {
  let max = 0
  for (const r of rows) for (const i of indexes) max = Math.max(max, decimalsOf(r[i] ?? ''))
  return max
}

export function fixed(v: number | null | undefined, decimals: number, locale: string) {
  if (v === null || v === undefined || !Number.isFinite(v)) return ''
  return new Intl.NumberFormat(locale, { minimumFractionDigits: decimals, maximumFractionDigits: decimals, useGrouping: false }).format(v)
}

export function significant(v: number | null | undefined, digits: number, locale: string) {
  if (v === null || v === undefined || !Number.isFinite(v)) return ''
  return new Intl.NumberFormat(locale, { maximumSignificantDigits: digits, useGrouping: false }).format(v)
}
