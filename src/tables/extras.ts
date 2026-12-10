import { tukeyHsd } from '../stats/nonparam'
import type { BuiltTable, TableStyle } from './table'

/**
 * Meer aan tabellen (v0.51.0, ADR 0043): letters na Tukey, cellen kleuren op hun waarde,
 * een lange tabel in twee helften naast elkaar, en de tabel als SVG-afbeelding.
 */

/**
 * Letters na een meervoudige vergelijking (compact letter display) met het insert-absorb-algoritme
 * van Piepho (2004), zoals `multcompLetters` in R. Groepen met een gemeenschappelijke letter
 * verschillen niet significant. `order` is de volgorde waarin de letters worden uitgedeeld
 * (de groep met het hoogste gemiddelde krijgt een a).
 */
export function letterDisplay(k: number, differs: (i: number, j: number) => boolean, order: number[] = [...Array(k).keys()]): string[] {
  let cols: boolean[][] = [Array<boolean>(k).fill(true)]
  for (let i = 0; i < k; i++)
    for (let j = i + 1; j < k; j++) {
      if (!differs(i, j)) continue
      const next: boolean[][] = []
      for (const c of cols) {
        if (c[i] && c[j]) {
          const a = [...c]
          const b = [...c]
          a[i] = false
          b[j] = false
          next.push(a, b)
        } else next.push(c)
      }
      // Absorberen: dubbele kolommen en kolommen die geheel in een andere vallen, zijn overbodig.
      const uniq = next.filter((c, x) => next.findIndex((d) => d.every((v, g) => v === c[g])) === x)
      cols = uniq.filter((c, x) => !uniq.some((d, y) => y !== x && c.every((v, g) => !v || d[g])))
    }
  // Letters uitdelen op volgorde van de eerste groep in `order` die in de kolom zit.
  const rank = (c: boolean[]) => order.findIndex((g) => c[g])
  cols.sort((a, b) => rank(a) - rank(b) || order.filter((g) => b[g]).length - order.filter((g) => a[g]).length)
  const letter = (n: number) => (n < 26 ? String.fromCharCode(97 + n) : String.fromCharCode(97 + Math.floor(n / 26) - 1) + String.fromCharCode(97 + (n % 26)))
  return Array.from({ length: k }, (_, g) => cols.flatMap((c, n) => (c[g] ? [letter(n)] : [])).join(''))
}

/** Letters na Tukey HSD (α = 0,05): a voor het hoogste gemiddelde. Null bij te weinig gegevens. */
export function tukeyLetters(groups: number[][], alpha = 0.05): string[] | null {
  const hsd = tukeyHsd(groups)
  if (!hsd) return null
  const means = groups.map((g) => g.reduce((a, b) => a + b, 0) / g.length)
  const order = means.map((m, i) => ({ m, i })).sort((a, b) => b.m - a.m).map((x) => x.i)
  const p = (i: number, j: number) => hsd.pairs.find((x) => (x.i === i && x.j === j) || (x.i === j && x.j === i))?.p ?? 1
  return letterDisplay(groups.length, (i, j) => p(i, j) < alpha, order)
}

/** Lichte kleuren van wit naar blauw; zwarte tekst blijft overal goed leesbaar (contrast ≥ 7:1). */
const RAMP = ['FFFFFF', 'EFF5FB', 'DEEBF7', 'C6DBEF', 'ADCDE8', '9ECAE1']
/** Opvulkleur per cel: per kolom of over de hele tabel van laag naar hoog. Null: geen kleur. */
export function heatFills(values: (number | null)[][], mode: 'columns' | 'table'): (string | null)[][] {
  const width = Math.max(0, ...values.map((r) => r.length))
  const range = (vs: number[]) => (vs.length ? [Math.min(...vs), Math.max(...vs)] : [0, 0])
  const all = range(values.flat().filter((v): v is number => v !== null))
  const per = Array.from({ length: width }, (_, j) => range(values.map((r) => r[j]).filter((v): v is number => v !== null && v !== undefined)))
  return values.map((r) =>
    r.map((v, j) => {
      if (v === null) return null
      const [lo, hi] = mode === 'table' ? all : per[j]!
      if (!(hi! > lo!)) return null
      return RAMP[Math.round(((v - lo!) / (hi! - lo!)) * (RAMP.length - 1))]!
    }),
  )
}

/** Een lange tabel in twee helften naast elkaar: de eerste helft links, de rest rechts. */
export function twoHalves(t: BuiltTable): BuiltTable {
  const n = t.rows.length
  if (n < 2) return t
  const h = Math.ceil(n / 2)
  const w = t.headers.length
  const pad = <T,>(row: T[] | undefined, empty: T) => row ?? Array<T>(w).fill(empty)
  const join = <T,>(rows: T[][], empty: T) => Array.from({ length: h }, (_, i) => [...rows[i]!, ...pad(rows[h + i], empty)])
  return {
    ...t,
    keys: [...t.keys, ...t.keys.map((k) => `${k}#2`)],
    headers: [...t.headers, ...t.headers],
    rows: join(t.rows, ''),
    values: join(t.values, null),
    align: [...t.align, ...t.align],
    decimals: [...t.decimals, ...t.decimals],
    ...(t.spans ? { spans: [...t.spans, ...t.spans.map((s) => ({ ...s, from: s.from + w, to: s.to + w }))] } : {}),
    ...(t.italic ? { italic: [...t.italic, ...t.italic] } : {}),
    ...(t.fills ? { fills: join(t.fills, null) } : {}),
    totalRow: undefined,
    halfAt: w,
  }
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/**
 * De tabel als SVG (171), in dezelfde stijl als de HTML. `measure` geeft de breedte van een tekst in px;
 * in de browser met een canvas, anders een schatting.
 */
export function tableSvg(t: BuiltTable, title: string, caption: string, style: TableStyle = 'apa', measure: (text: string, bold: boolean) => number = (s, b) => s.length * 7.2 * (b ? 1.07 : 1), fontSize = 13) {
  const padX = 8
  const rowH = Math.round(fontSize * 1.75)
  const rowsAll = [...t.rows, ...(t.totalRow ? [t.totalRow] : [])]
  const widths = t.headers.map((h, i) => Math.ceil(Math.max(measure(h, style !== 'apa'), ...rowsAll.map((r) => measure(r[i] ?? '', false))) + 2 * padX))
  const spanH = t.spans?.length ? rowH : 0
  const x0 = 1
  const xs = widths.reduce<number[]>((a, w, i) => [...a, a[i]! + w], [x0])
  const W = xs[xs.length - 1]! + 1
  const titleLines = title || caption ? 1 : 0
  const top = titleLines ? rowH + 4 : 1
  const notes = t.notes ?? []
  const H = top + spanH + rowH * (1 + rowsAll.length) + (notes.length ? 6 + notes.length * rowH * 0.85 : 0) + 2
  const out: string[] = [`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${Math.ceil(H)}" viewBox="0 0 ${W} ${Math.ceil(H)}" font-family="Times New Roman, Times, serif" font-size="${fontSize}">`, `<rect width="100%" height="100%" fill="#FFFFFF"/>`]
  if (titleLines) out.push(`<text x="${x0}" y="${rowH * 0.7}" fill="#111827"><tspan font-weight="700">${esc(title)}</tspan>${caption ? ` ${esc(caption)}` : ''}</text>`)
  const text = (s: string, i: number, y: number, bold: boolean, italic = false) => {
    const right = t.align[i] === 'right'
    const x = right ? xs[i + 1]! - padX : xs[i]! + padX
    return `<text x="${x}" y="${y + rowH * 0.66}" text-anchor="${right ? 'end' : 'start'}"${bold ? ' font-weight="700"' : ''}${italic ? ' font-style="italic"' : ''} fill="#111827">${esc(s)}</text>`
  }
  const line = (y: number, w: number, from = x0, to = W - 1, color = '#000') => out.push(`<line x1="${from}" x2="${to}" y1="${y}" y2="${y}" stroke="${color}" stroke-width="${w}"/>`)
  let y = top
  const headFill = style === 'practicum' ? '#DDEBF7' : null
  if (headFill) out.push(`<rect x="${x0}" y="${y}" width="${W - 2}" height="${spanH + rowH}" fill="${headFill}"/>`)
  if (style === 'apa') line(y, 1.5)
  if (t.spans?.length) {
    for (const s of t.spans) {
      out.push(`<text x="${(xs[s.from]! + xs[s.to + 1]!) / 2}" y="${y + rowH * 0.66}" text-anchor="middle"${style !== 'apa' ? ' font-weight="700"' : ''} fill="#111827">${esc(s.label)}</text>`)
      if (style === 'apa') line(y + rowH - 1, 0.75, xs[s.from]! + padX / 2, xs[s.to + 1]! - padX / 2)
    }
    y += rowH
  }
  t.headers.forEach((h, i) => out.push(text(h, i, y, style !== 'apa')))
  y += rowH
  if (style === 'apa') line(y, 0.75)
  t.rows.forEach((r, ri) => {
    const zebra = style === 'practicum' && ri % 2 === 1
    if (zebra) out.push(`<rect x="${x0}" y="${y}" width="${W - 2}" height="${rowH}" fill="#F2F2F2"/>`)
    r.forEach((_, i) => {
      const f = t.fills?.[ri]?.[i]
      if (f) out.push(`<rect x="${xs[i]}" y="${y}" width="${widths[i]}" height="${rowH}" fill="#${f}"/>`)
    })
    r.forEach((c, i) => out.push(text(c, i, y, false, !!t.italic?.[i])))
    y += rowH
  })
  if (t.totalRow) {
    line(y, style === 'apa' ? 0.75 : 1)
    t.totalRow.forEach((c, i) => out.push(text(c, i, y, true)))
    y += rowH
  }
  if (style === 'apa') line(y, 1.5)
  const tableTop = top
  if (style === 'practicum') out.push(`<rect x="${x0}" y="${tableTop}" width="${W - 2}" height="${y - tableTop}" fill="none" stroke="#808080" stroke-width="0.75"/>`)
  if (t.halfAt) out.push(`<line x1="${xs[t.halfAt]}" x2="${xs[t.halfAt]}" y1="${tableTop}" y2="${y}" stroke="#808080" stroke-width="0.75"/>`)
  y += 6
  for (const n of notes) {
    out.push(`<text x="${x0}" y="${y + rowH * 0.6}" font-size="${Math.round(fontSize * 0.85)}" fill="#374151">${esc(n)}</text>`)
    y += rowH * 0.85
  }
  out.push('</svg>')
  return out.join('')
}
