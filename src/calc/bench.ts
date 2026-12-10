/**
 * Rekenhulpen voor het practicum (v0.42.0, ADR 0034): telkamer, standaardreeks uit een stock,
 * primers, molaire massa, buffers, Rf-waarden en eenheden omrekenen. Elke functie is getest tegen
 * een voorbeeld uit een handleiding of naslagwerk (zie bench.test.ts).
 */

/** De rekenhulpen van deze versie, als tabbladen in het rekenvenster. */
export const BENCH_TOOLS = ['standards', 'cells', 'primer', 'molar', 'buffer', 'rf', 'convert', 'activity', 'purification', 'recovery', 'validation', 'budget', 'class'] as const
export type BenchTool = (typeof BENCH_TOOLS)[number]

// ---- Celtelling met een telkamer ----

/** Telkamers en hun diepte in mm. Neubauer (improved) en Bürker zijn 0,1 mm diep, Fuchs-Rosenthal 0,2 mm. */
export const CHAMBERS = { neubauer: 0.1, burker: 0.1, fuchs: 0.2 } as const
export type Chamber = keyof typeof CHAMBERS
/** Oppervlak van een geteld vak in mm²: een groot vak (1 × 1 mm), een middelgroot (0,2 × 0,2 mm) of een klein (0,05 × 0,05 mm). */
export const SQUARES = { large: 1, medium: 0.04, small: 0.0025 } as const
export type Square = keyof typeof SQUARES

export function cellCount(o: { chamber: Chamber; square: Square; counts: number[]; dead?: number[]; dilution: number }) {
  const n = o.counts.length
  if (!n || o.counts.some((c) => !(c >= 0)) || !(o.dilution >= 1)) return null
  const mean = o.counts.reduce((a, b) => a + b, 0) / n
  // Volume van één vak in mL: oppervlak (mm²) × diepte (mm) is mm³ = µL; /1000 is mL.
  const volume = (SQUARES[o.square] * CHAMBERS[o.chamber]) / 1000
  const perMl = (mean / volume) * o.dilution
  const deadMean = o.dead?.length ? o.dead.reduce((a, b) => a + b, 0) / o.dead.length : null
  return {
    mean,
    perMl,
    /** Vermenigvuldigingsfactor van het gemiddelde naar cellen per mL, zonder verdunning (10⁴ voor een groot vak). */
    factor: 1 / volume,
    total: o.counts.reduce((a, b) => a + b, 0),
    /** Levende cellen als percentage van alle cellen (trypaanblauw). */
    viability: deadMean === null ? null : (mean / (mean + deadMean)) * 100,
    /** Bij minder dan 100 getelde cellen is de telling onnauwkeurig (Poisson: ±10 % pas bij 100). */
    fewCounted: o.counts.reduce((a, b) => a + b, 0) < 100,
  }
}

// ---- Standaardreeks uit één stock ----

/** Per buis: hoeveel stock en hoeveel verdunner voor een eindconcentratie en eindvolume (C₁V₁ = C₂V₂). */
export function standardSeries(stock: number, targets: number[], volume: number) {
  if (!(stock > 0) || !(volume > 0) || !targets.length) return null
  const tubes = targets.map((c) => {
    if (!(c >= 0) || c > stock * (1 + 1e-12)) return { conc: c, stock: null, diluent: null }
    const v = (c * volume) / stock
    return { conc: c, stock: v, diluent: volume - v }
  })
  const ok = tubes.filter((t) => t.stock !== null)
  return { tubes, stockTotal: ok.reduce((a, t) => a + t.stock!, 0), diluentTotal: ok.reduce((a, t) => a + t.diluent!, 0) }
}

// ---- Primers ----

const COMPLEMENT: Record<string, string> = { A: 'T', T: 'A', G: 'C', C: 'G' }
/** SantaLucia (1998), unified: ΔH (kcal/mol) en ΔS (cal/(K·mol)) per buurpaar, in 1 M NaCl. */
const NN: Record<string, [number, number]> = {
  AA: [-7.9, -22.2], TT: [-7.9, -22.2], AT: [-7.2, -20.4], TA: [-7.2, -21.3],
  CA: [-8.5, -22.7], TG: [-8.5, -22.7], GT: [-8.4, -22.4], AC: [-8.4, -22.4],
  CT: [-7.8, -21.0], AG: [-7.8, -21.0], GA: [-8.2, -22.2], TC: [-8.2, -22.2],
  CG: [-10.6, -27.2], GC: [-9.8, -24.4], GG: [-8.0, -19.9], CC: [-8.0, -19.9],
}

export function primerInfo(text: string, o: { sodium?: number; primer?: number } = {}) {
  // 5'-ATG…-3' mag: cijfers, aanhalingstekens, streepjes en spaties vallen weg.
  const seq = text.toUpperCase().replace(/[\s\d'’-]/g, '')
  if (!seq) return null
  const bad = [...new Set(seq.replace(/[ACGT]/g, ''))]
  if (bad.length) return { ok: false as const, seq, bad }
  const n = seq.length
  const count = (b: string) => seq.split(b).length - 1
  const gc = count('G') + count('C')
  const at = n - gc
  // Wallace: alleen voor korte primers (tot ongeveer 14 nt).
  const wallace = 2 * at + 4 * gc
  // Basisformule zonder zout (Marmur en Doty, zoals OligoCalc): voor 14 nt en langer.
  const basic = 64.9 + (41 * (gc - 16.4)) / n
  // Nearest neighbour (SantaLucia 1998) met zoutcorrectie op de entropie; primer in overmaat.
  const na = (o.sodium ?? 50) / 1000
  const ct = (o.primer ?? 250) * 1e-9
  let dh = 0
  let ds = 0
  for (let i = 0; i < n - 1; i++) {
    const [h, s] = NN[seq.slice(i, i + 2)]!
    dh += h
    ds += s
  }
  for (const end of [seq[0]!, seq[n - 1]!]) {
    if (end === 'A' || end === 'T') (dh += 2.3), (ds += 4.1)
    else (dh += 0.1), (ds += -2.8)
  }
  const reverse = [...seq].reverse().map((b) => COMPLEMENT[b]).join('')
  if (reverse === seq) ds += -1.4
  ds += 0.368 * (n - 1) * Math.log(na)
  const nn = n > 1 ? (1000 * dh) / (ds + 1.987 * Math.log(ct)) - 273.15 : null
  // Molaire massa van een ongemodificeerd enkelstrengs oligo (OligoCalc, watervrij).
  const mw = count('A') * 313.21 + count('T') * 304.2 + count('C') * 289.18 + count('G') * 329.21 - 61.96
  return { ok: true as const, seq, bad: [] as string[], length: n, gc: (gc / n) * 100, wallace, basic, nn, mw, reverse, gcClamp: /[GC]$/.test(seq) }
}

// ---- Molaire massa ----

/** Standaard atoommassa's (IUPAC 2021, afgekort op de gangbare decimalen). */
const ATOMIC: Record<string, number> = {
  H: 1.008, He: 4.0026, Li: 6.94, Be: 9.0122, B: 10.81, C: 12.011, N: 14.007, O: 15.999, F: 18.998, Ne: 20.18,
  Na: 22.99, Mg: 24.305, Al: 26.982, Si: 28.085, P: 30.974, S: 32.06, Cl: 35.45, Ar: 39.95, K: 39.098, Ca: 40.078,
  Sc: 44.956, Ti: 47.867, V: 50.942, Cr: 51.996, Mn: 54.938, Fe: 55.845, Co: 58.933, Ni: 58.693, Cu: 63.546, Zn: 65.38,
  Ga: 69.723, Ge: 72.63, As: 74.922, Se: 78.971, Br: 79.904, Kr: 83.798, Rb: 85.468, Sr: 87.62, Y: 88.906, Zr: 91.224,
  Nb: 92.906, Mo: 95.95, Ru: 101.07, Rh: 102.91, Pd: 106.42, Ag: 107.87, Cd: 112.41, In: 114.82, Sn: 118.71, Sb: 121.76,
  Te: 127.6, I: 126.9, Xe: 131.29, Cs: 132.91, Ba: 137.33, La: 138.91, Ce: 140.12, Pr: 140.91, Nd: 144.24, Sm: 150.36,
  Eu: 151.96, Gd: 157.25, Tb: 158.93, Dy: 162.5, Ho: 164.93, Er: 167.26, Tm: 168.93, Yb: 173.05, Lu: 174.97, Hf: 178.49,
  Ta: 180.95, W: 183.84, Re: 186.21, Os: 190.23, Ir: 192.22, Pt: 195.08, Au: 196.97, Hg: 200.59, Tl: 204.38, Pb: 207.2,
  Bi: 208.98, Th: 232.04, U: 238.03,
}

/** C6H12O6, Ca(OH)2, CuSO4·5H2O, [Fe(CN)6]3-, ook met subscript-cijfers. */
export function molarMass(formula: string): { mass: number; atoms: Record<string, number> } | { error: string } {
  const text = formula
    .replace(/[₀-₉]/g, (c) => String(c.charCodeAt(0) - 0x2080))
    .replace(/\^?\d*[+-]$|[⁺⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+$/, '')
    .replace(/\s/g, '')
  if (!text) return { error: '' }
  const total: Record<string, number> = {}
  // Een hydraat of adduct: delen gescheiden door · . * met elk een eigen aantal vooraan.
  for (const part of text.split(/[·.*•]/)) {
    const m = part.match(/^(\d+(?:[.,]\d+)?)?(.*)$/)!
    const k = m[1] ? Number(m[1].replace(',', '.')) : 1
    const parsed = parseGroup(m[2]!)
    if ('error' in parsed) return parsed
    for (const [el, c] of Object.entries(parsed.atoms)) total[el] = (total[el] ?? 0) + c * k
  }
  if (!Object.keys(total).length) return { error: '' }
  return { mass: Object.entries(total).reduce((a, [el, c]) => a + ATOMIC[el]! * c, 0), atoms: total }
}

function parseGroup(s: string): { atoms: Record<string, number> } | { error: string } {
  const stack: Record<string, number>[] = [{}]
  let i = 0
  const num = () => {
    const m = s.slice(i).match(/^\d+/)
    if (!m) return 1
    i += m[0].length
    return Number(m[0])
  }
  while (i < s.length) {
    const ch = s[i]!
    if (ch === '(' || ch === '[') {
      stack.push({})
      i++
    } else if (ch === ')' || ch === ']') {
      i++
      const k = num()
      const inner = stack.pop()
      if (!inner || !stack.length) return { error: ch }
      const top = stack[stack.length - 1]!
      for (const [el, c] of Object.entries(inner)) top[el] = (top[el] ?? 0) + c * k
    } else {
      const m = s.slice(i).match(/^[A-Z][a-z]?/)
      if (!m || ATOMIC[m[0]] === undefined) return { error: s.slice(i, i + 2).replace(/[^A-Za-z].*/, '') || ch }
      i += m[0].length
      const top = stack[stack.length - 1]!
      top[m[0]] = (top[m[0]] ?? 0) + num()
    }
  }
  return stack.length === 1 ? { atoms: stack[0]! } : { error: '(' }
}

// ---- Buffers ----

/** pKa bij 25 °C (Good et al. 1966; CRC Handbook). Controleer de waarde voor je eigen temperatuur. */
export const BUFFERS: { id: string; pka: number }[] = [
  { id: 'citrate1', pka: 3.13 },
  { id: 'acetate', pka: 4.76 },
  { id: 'citrate3', pka: 6.4 },
  { id: 'mes', pka: 6.1 },
  { id: 'bicarbonate', pka: 6.35 },
  { id: 'pipes', pka: 6.76 },
  { id: 'mops', pka: 7.2 },
  { id: 'phosphate', pka: 7.2 },
  { id: 'hepes', pka: 7.48 },
  { id: 'tris', pka: 8.06 },
  { id: 'borate', pka: 9.24 },
  { id: 'ammonia', pka: 9.25 },
  { id: 'glycine', pka: 9.78 },
  { id: 'carbonate', pka: 10.33 },
]

/**
 * Henderson-Hasselbalch: pH = pKa + log([A⁻]/[HA]). Geeft de concentraties van zuur en base bij een
 * totale concentratie, en als stocks bekend zijn de volumes, of met molaire massa's de massa's.
 */
export function buffer(o: { pka: number; ph: number; total: number; volume: number; acidStock?: number | null; baseStock?: number | null; acidMass?: number | null; baseMass?: number | null }) {
  if (!(o.total > 0) || !(o.volume > 0) || !Number.isFinite(o.pka) || !Number.isFinite(o.ph)) return null
  const ratio = 10 ** (o.ph - o.pka)
  const acid = o.total / (1 + ratio)
  const base = o.total - acid
  const vol = (c: number, stock?: number | null) => (stock && stock > 0 ? (c * o.volume) / stock : null)
  const mass = (c: number, m?: number | null) => (m && m > 0 ? c * o.volume * m : null)
  const acidVolume = vol(acid, o.acidStock)
  const baseVolume = vol(base, o.baseStock)
  return {
    ratio,
    acid,
    base,
    acidVolume,
    baseVolume,
    water: acidVolume !== null && baseVolume !== null ? o.volume - acidVolume - baseVolume : null,
    acidGrams: mass(acid, o.acidMass),
    baseGrams: mass(base, o.baseMass),
    /** Buiten pKa ± 1 buffert de oplossing slecht. */
    weak: Math.abs(o.ph - o.pka) > 1,
  }
}

// ---- Rf-waarden ----

export function rfValues(front: number, spots: number[], references: { name: string; rf: number }[] = [], tolerance = 0.05) {
  if (!(front > 0)) return null
  return spots.map((d) => {
    const rf = d / front
    const match = references.filter((r) => Math.abs(r.rf - rf) <= tolerance).sort((a, b) => Math.abs(a.rf - rf) - Math.abs(b.rf - rf))[0]
    return { distance: d, rf, ok: d >= 0 && d <= front, match: match?.name ?? null }
  })
}

// ---- Eenheden omrekenen ----

const NA = 6.02214076e23
const EV = 1.602176634e-19
/** Per grootheid: de factor naar de SI-eenheid. Temperatuur gaat apart. */
export const UNITS = {
  pressure: { Pa: 1, hPa: 100, kPa: 1e3, MPa: 1e6, bar: 1e5, mbar: 100, atm: 101325, mmHg: 133.322387415, Torr: 101325 / 760, psi: 6894.757293168 },
  energy: { J: 1, kJ: 1e3, MJ: 1e6, cal: 4.184, kcal: 4184, Wh: 3600, kWh: 3.6e6, eV: EV },
  molarEnergy: { 'J/mol': 1, 'kJ/mol': 1e3, 'kcal/mol': 4184, eV: EV * NA },
  temperature: { '°C': 1, K: 1, '°F': 1 },
} as const
export type Quantity = keyof typeof UNITS

export function convert(q: Quantity, value: number, from: string, to: string): number | null {
  if (!Number.isFinite(value)) return null
  if (q === 'temperature') {
    const k = from === 'K' ? value : from === '°F' ? ((value - 32) * 5) / 9 + 273.15 : value + 273.15
    if (k < 0) return null
    return to === 'K' ? k : to === '°F' ? ((k - 273.15) * 9) / 5 + 32 : k - 273.15
  }
  const table = UNITS[q] as Record<string, number>
  const a = table[from]
  const b = table[to]
  return a === undefined || b === undefined ? null : (value * a) / b
}
