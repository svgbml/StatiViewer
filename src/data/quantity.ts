import { type Column, type Dataset, parseNumber } from './dataset'

/** Wat een kolom meet. Bepaalt welke as hij krijgt en welke berekeningen de site voorstelt. */
export const QUANTITIES = [
  // Onafhankelijk: wat je zelf instelt. Gaat op de x-as.
  'concentration',
  'dose',
  'dilution',
  'time',
  'volume',
  'wavelength',
  'temperature',
  'distance',
  // Afhankelijk: wat je meet. Gaat op de y-as.
  'absorbance',
  'od',
  'fluorescence',
  'area',
  'ph',
  'mass',
  'count',
  'percentage',
  'rate',
  'size',
  'signal',
  // Tekst: namen van monsters, groepen of behandelingen.
  'label',
] as const
export type Quantity = (typeof QUANTITIES)[number]

const INDEPENDENT = new Set<Quantity>(['concentration', 'dose', 'dilution', 'time', 'volume', 'wavelength', 'temperature', 'distance'])

export function isIndependent(q: Quantity | null) {
  return q !== null && INDEPENDENT.has(q)
}

/** Herkenning uit de naam (Nederlands en Engels) en de eenheid. De volgorde telt: de eerste die past, wint. */
const RULES: { q: Quantity; name?: RegExp; unit?: RegExp }[] = [
  { q: 'dilution', name: /verdunning|dilution|verdunningsfactor/i },
  { q: 'concentration', name: /concentr|^c$|^c\s*[(_]|^conc\b|^\[.+\]$|molariteit|molarity/i, unit: /^([mnµu]?mol\s*\/\s*[mdµu]?[lL]|[mnµup]?M|[mnµu]?g\s*\/\s*[mdµu]?[lL]|ppm|ppb|%\s*\(?[wvm]\s*\/\s*[wv]\)?)$/ },
  { q: 'dose', name: /dosis|dose|dosering/i, unit: /^[mµu]?g\s*\/\s*kg$/i },
  // Hoofdletter T is temperatuur, kleine t is tijd.
  { q: 'temperature', name: /^T(\s*[(_]|$)/ },
  { q: 'temperature', name: /temperatu|^temp\b/i, unit: /^(°\s*[CF]|K|graden)$/ },
  { q: 'time', name: /^(t|tijd|time|dag|day|uur|hour|minuten?|minutes?|seconden?|seconds?)\b|^t\s*[(_]|incubatietijd|reactietijd/i, unit: /^(s|sec|min|h|u|uur|dag(en)?|d|days?|hours?|minutes?|weken|weeks?)$/i },
  { q: 'wavelength', name: /golflengte|wavelength|λ|lambda/i, unit: /^nm$/i },
  // Hoofdletter V is volume, kleine v is snelheid (zoals T en t).
  { q: 'volume', name: /volume|titrant|toegevoegd|added/i, unit: /^[mµu]?l$/i },
  { q: 'volume', name: /^V\b/ },
  { q: 'distance', name: /afstand|distance|migratie|migration|lengte|length/i, unit: /^[mc]?m$/i },
  { q: 'od', name: /^od\s*\d*|optische dichtheid|optical density/i },
  { q: 'absorbance', name: /absorb|extinctie|^abs\b|^a\s*\d{3}|^a$|^e\s*\d{3}/i, unit: /^(a\.?u\.?|abs)$/i },
  { q: 'fluorescence', name: /fluoresc|^rfu\b/i, unit: /^rfu$/i },
  { q: 'area', name: /oppervlak|piekopp|peak area|^area\b/i, unit: /^(mau\s*[*·]\s*s|pa\s*[*·]\s*s)$/i },
  { q: 'ph', name: /^ph$/i },
  { q: 'mass', name: /massa|mass|gewicht|weight/i, unit: /^[mµuk]?g$/ },
  { q: 'count', name: /aantal|count|kolonies|colonies|cfu|kve/i, unit: /^(cfu|kve)(\s*\/\s*[mµu]?l)?$/i },
  { q: 'percentage', name: /percent|procent|opbrengst|yield|rendement|overleving|survival|remming|inhibition/i, unit: /^%$/ },
  { q: 'rate', name: /snelheid|rate|velocity|activiteit|activity|^v[0₀]$/i, unit: /\/\s*(s|min|h)$/i },
  { q: 'rate', name: /^v$/ },
  { q: 'size', name: /^(grootte|size|fragment)/i, unit: /^(bp|kb|kbp|kda|da)$/i },
  { q: 'signal', name: /^(meting|measurement|signaal|signal|waarde|value|respons|response|intensiteit|intensity)/i },
  { q: 'label', name: /^(monster|sample|naam|name|stam|strain|behandeling|treatment|groep|group|conditie|condition|soort|species|label)/i },
]

/** De grootheid uit naam en eenheid, of null als de site het niet weet. */
export function detectQuantity(col: Pick<Column, 'name' | 'unit' | 'kind'>): Quantity | null {
  const name = col.name.trim()
  const unit = col.unit.trim()
  if (col.kind === 'text') return RULES.find((r) => r.q === 'label')!.name!.test(name) ? 'label' : null
  for (const r of RULES) if (r.name?.test(name) && r.q !== 'label') return r.q
  for (const r of RULES) if (unit && r.unit?.test(unit)) return r.q
  return null
}

/** De grootheid die geldt: zelf gekozen, anders herkend. */
export function quantityOf(col: Column): Quantity | null {
  return col.quantity ?? detectQuantity(col)
}

function significantDigits(cell: string) {
  const digits = cell.replace(/^[^\d]*/, '').replace(/[eE].*$/, '').replace(/[.,]/g, '').replace(/^0+/, '').replace(/0+$/, '')
  return digits.length
}

/**
 * Zonder naam of eenheid: lijkt de kolom op een reeks die je zelf instelt (0, 50, 100 of 1000, 500, 250)?
 * Zulke kolommen lopen netjes op of af en hebben ronde getallen; metingen niet.
 */
export function looksLikeSetting(ds: Dataset, index: number) {
  const cells = ds.rows.map((r) => (r[index] ?? '').trim()).filter((c) => c && parseNumber(c) !== null)
  const values = cells.map((c) => parseNumber(c)!)
  if (values.length < 3) return false
  const up = values.every((v, i) => i === 0 || v > values[i - 1]!)
  const down = values.every((v, i) => i === 0 || v < values[i - 1]!)
  return (up || down) && cells.every((c) => significantDigits(c) <= 2)
}

/** De rol van een reeks (`c:` of `g:`) in een grafiek. */
export function refRole(ds: Dataset, ref: string): 'independent' | 'dependent' | 'label' | null {
  const cols = ref.startsWith('g:') ? ds.columns.filter((c) => c.group === ref.slice(2)) : ds.columns.filter((c) => c.id === ref.slice(2))
  const col = cols[0]
  if (!col) return null
  const q = quantityOf(col)
  if (q === 'label') return 'label'
  if (q) return isIndependent(q) ? 'independent' : 'dependent'
  if (ref.startsWith('g:')) return 'dependent' // herhalingen zijn metingen
  if (col.kind === 'number' && looksLikeSetting(ds, ds.columns.indexOf(col))) return 'independent'
  return null
}

/** Volgorde waarin onafhankelijke grootheden de x-as krijgen. */
const X_ORDER: Quantity[] = ['concentration', 'dose', 'dilution', 'time', 'volume', 'wavelength', 'temperature', 'distance']

export function xPriority(ds: Dataset, ref: string) {
  const col = ref.startsWith('g:') ? ds.columns.find((c) => c.group === ref.slice(2)) : ds.columns.find((c) => c.id === ref.slice(2))
  const q = col ? quantityOf(col) : null
  const i = q ? X_ORDER.indexOf(q) : -1
  return i === -1 ? X_ORDER.length : i
}

/**
 * Het volgende getal van een reeks onderaan een kolom: gelijke stappen (0, 50, 100 → 150)
 * of een vaste factor (1000, 500, 250 → 125). Geeft het getal in dezelfde schrijfwijze, of null.
 */
export function nextInSeries(cells: string[]): string | null {
  const tail: string[] = []
  for (let i = cells.length - 1; i >= 0 && tail.length < 3; i--) {
    const c = (cells[i] ?? '').trim()
    if (!c) {
      if (tail.length) break
      continue
    }
    if (parseNumber(c) === null) break
    tail.unshift(c)
  }
  if (tail.length < 3) return null
  const [a, b, c] = tail.map((x) => parseNumber(x)!) as [number, number, number]
  const close = (x: number, y: number) => Math.abs(x - y) <= 1e-9 * Math.max(1, Math.abs(x), Math.abs(y))
  let next: number | null = null
  if (b !== a && close(b - a, c - b)) next = c + (c - b)
  else if (a !== 0 && b !== 0 && b !== a && close(b / a, c / b)) next = c * (c / b)
  if (next === null || !Number.isFinite(next)) return null
  // Een reeks zonder negatieve getallen (concentraties, volumes) gaat niet onder nul.
  if (next < 0 && Math.min(a, b, c) >= 0) return null
  const comma = tail.some((x) => x.includes(','))
  const text = String(Number(next.toPrecision(12)))
  return comma ? text.replace('.', ',') : text
}

/** De grootheid van een reeks (`c:` of `g:`): bij een groep die van de eerste kolom. */
export function refQuantity(ds: Dataset, ref: string | null | undefined): Quantity | null {
  if (!ref) return null
  const col = ref.startsWith('g:') ? ds.columns.find((c) => c.group === ref.slice(2)) : ds.columns.find((c) => c.id === ref.slice(2))
  return col ? quantityOf(col) : null
}

/** Een groeicurve: tijd op x en optische dichtheid (of een telling) op y. */
export function isGrowthCurve(ds: Dataset, x: string | null | undefined, y: string | null | undefined) {
  const qy = refQuantity(ds, y)
  return refQuantity(ds, x) === 'time' && (qy === 'od' || qy === 'count')
}
