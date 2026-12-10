import { concentrationUnit } from '../data/formula'

/**
 * Rekenhulpen voor het practicum (v0.27.0, ADR 0019). Alles is een zuivere functie: getallen erin,
 * getallen eruit, null als het niet kan. De weergave en afronding doet de component.
 */

const VOLUME: Record<string, number> = { L: 1, dL: 0.1, mL: 1e-3, µL: 1e-6, nL: 1e-9 }
export const VOLUME_UNITS = Object.keys(VOLUME)
export const CONC_UNITS = ['mol/L', 'mmol/L', 'µmol/L', 'M', 'mM', 'µM', 'nM', 'g/L', 'mg/mL', 'mg/L', 'µg/mL', 'ng/µL', '%']

/** Liter per eenheid; null bij een onbekende eenheid. */
export const litres = (unit: string) => VOLUME[unit] ?? null

const ok = (...v: (number | null | undefined)[]) => v.every((x) => x !== null && x !== undefined && Number.isFinite(x))

// ---- C1·V1 = C2·V2 ----

export interface Dilution {
  c1: number | null
  v1: number | null
  c2: number | null
  v2: number | null
}

/**
 * Vult de ene ontbrekende waarde in. C1 en C2 in dezelfde eenheid, V1 en V2 ook. Geeft ook het volume
 * oplosmiddel dat erbij moet (V2 − V1), of null als er niet precies één waarde ontbreekt of het niet kan.
 */
export function solveDilution(d: Dilution): (Dilution & { solvent: number; factor: number }) | null {
  const missing = (['c1', 'v1', 'c2', 'v2'] as const).filter((k) => d[k] === null)
  if (missing.length !== 1) return null
  const { c1, v1, c2, v2 } = d
  const out = { ...d }
  switch (missing[0]) {
    case 'c1':
      out.c1 = (c2! * v2!) / v1!
      break
    case 'v1':
      out.v1 = (c2! * v2!) / c1!
      break
    case 'c2':
      out.c2 = (c1! * v1!) / v2!
      break
    case 'v2':
      out.v2 = (c1! * v1!) / c2!
      break
  }
  if (!ok(out.c1, out.v1, out.c2, out.v2) || out.c1! <= 0 || out.v1! <= 0 || out.c2! <= 0 || out.v2! <= 0) return null
  if (out.c2! > out.c1! + 1e-12 || out.v1! > out.v2! + 1e-12) return null
  return { ...out, solvent: out.v2! - out.v1!, factor: out.c1! / out.c2! }
}

/**
 * Een verdunningsreeks: per buis T van de vorige plus D verdunningsvloeistof, met factor f = (T + D)/T en
 * T + D = het volume per buis. Buis 0 is de stock.
 */
export function serialDilution(stock: number, factor: number, steps: number, volume: number) {
  if (!(stock > 0) || !(factor > 1) || !(volume > 0) || !Number.isInteger(steps) || steps < 1 || steps > 50) return null
  const transfer = volume / factor
  return {
    transfer,
    diluent: volume - transfer,
    tubes: Array.from({ length: steps + 1 }, (_, i) => ({ tube: i, conc: stock / factor ** i, dilution: factor ** i })),
  }
}

// ---- Een oplossing maken ----

/**
 * Hoeveel stof je afweegt voor een oplossing: concentratie × volume, en bij een molaire concentratie
 * × molaire massa. % is massa per volume (g per 100 mL). De zuiverheid (in %) rekent de afgewogen
 * stof terug naar zuivere stof.
 */
export function solutionMass(conc: number, unit: string, volume: number, volumeUnit: string, molarMass: number | null, purity = 100) {
  const l = litres(volumeUnit)
  if (l === null || !(conc > 0) || !(volume > 0) || !(purity > 0) || purity > 100) return null
  let gPerL: number
  if (unit === '%') gPerL = conc * 10
  else {
    const u = concentrationUnit(unit)
    if (!u) return null
    if (u.kind === 'mol') {
      if (!molarMass || molarMass <= 0) return null
      gPerL = conc * u.factor * molarMass
    } else gPerL = conc * u.factor
  }
  const grams = (gPerL * volume * l) / (purity / 100)
  return { grams, mg: grams * 1000, gPerL, mol: molarMass ? (gPerL * volume * l) / molarMass : null }
}

// ---- Lambert-Beer ----

export interface BeerLambert {
  /** Absorbantie (zonder eenheid). */
  a: number | null
  /** Molaire extinctiecoëfficiënt in L·mol⁻¹·cm⁻¹. */
  epsilon: number | null
  /** Weglengte in cm. */
  l: number | null
  /** Concentratie in mol/L. */
  c: number | null
}

/** A = ε·l·c: vult de ene ontbrekende waarde in. */
export function solveBeerLambert(v: BeerLambert): BeerLambert | null {
  const missing = (['a', 'epsilon', 'l', 'c'] as const).filter((k) => v[k] === null)
  if (missing.length !== 1) return null
  const out = { ...v }
  const { a, epsilon, l, c } = v
  if (missing[0] === 'a') out.a = epsilon! * l! * c!
  else if (missing[0] === 'epsilon') out.epsilon = a! / (l! * c!)
  else if (missing[0] === 'l') out.l = a! / (epsilon! * c!)
  else out.c = a! / (epsilon! * l!)
  if (!ok(out.a, out.epsilon, out.l, out.c) || out.epsilon! <= 0 || out.l! <= 0 || out.c! < 0) return null
  return out
}

// ---- Rendement, terugwinning en fouten ----

/**
 * Rendement van een reactie: de theoretische opbrengst uit de beperkende stof, en het percentage dat je
 * echt kreeg. `ratio` is mol product per mol uitgangsstof (uit de reactievergelijking).
 */
export function reactionYield(massReactant: number, molarMassReactant: number, ratio: number, molarMassProduct: number, actual: number) {
  if (![massReactant, molarMassReactant, ratio, molarMassProduct].every((x) => x > 0) || !(actual >= 0)) return null
  const mol = massReactant / molarMassReactant
  const theoretical = mol * ratio * molarMassProduct
  return { mol, theoretical, percent: (actual / theoretical) * 100 }
}

/** Terugwinning (recovery): wat je terugvindt als percentage van wat je toevoegde, na aftrek van wat er al in zat. */
export function recovery(found: number, added: number, background = 0) {
  if (!(added > 0) || !Number.isFinite(found) || !Number.isFinite(background)) return null
  return ((found - background) / added) * 100
}

/** Absolute en relatieve fout ten opzichte van een ware of literatuurwaarde, met teken (positief = te hoog). */
export function relativeError(measured: number, reference: number) {
  if (!Number.isFinite(measured) || !Number.isFinite(reference) || reference === 0) return null
  const absolute = measured - reference
  return { absolute, relative: (absolute / Math.abs(reference)) * 100 }
}

// ---- Reactiemix ----

export interface MixComponent {
  name: string
  /** Stockconcentratie als tekst (10×, 10 mM); alleen voor de tabel. */
  stock: string
  /** Eindconcentratie als tekst; alleen voor de tabel. */
  final: string
  /** µL per reactie; null bij het aanvullen met water. */
  volume: number | null
}

export interface Mix {
  components: MixComponent[]
  /** Volume per reactie in µL; het water vult aan. */
  total: number
  samples: number
  /** Extra reacties voor pipetteerverlies: een aantal, of een percentage. */
  extra: number
  extraPercent: boolean
  /** Component dat per monster apart gaat (template): niet in de mastermix. */
  separate: string[]
}

/**
 * Een mastermix voor n monsters plus extra: per component het volume per reactie en voor de mix. Het
 * component zonder volume (water) vult elke reactie aan tot het totaal.
 */
export function masterMix(m: Mix) {
  if (!(m.total > 0) || !Number.isInteger(m.samples) || m.samples < 1 || !(m.extra >= 0)) return null
  const n = m.extraPercent ? m.samples * (1 + m.extra / 100) : m.samples + m.extra
  const fixed = m.components.filter((c) => c.volume !== null).reduce((a, c) => a + c.volume!, 0)
  const fill = m.total - fixed
  if (fill < -1e-9) return null
  const rows = m.components.map((c) => {
    const per = c.volume ?? fill
    const separate = m.separate.includes(c.name)
    return { ...c, per, mix: separate ? null : per * n }
  })
  const inMix = rows.filter((r) => r.mix !== null)
  return {
    reactions: n,
    rows,
    perTotal: rows.reduce((a, r) => a + r.per, 0),
    mixTotal: inMix.reduce((a, r) => a + r.mix!, 0),
    /** Hoeveel mastermix er per buis gaat. */
    perTube: inMix.reduce((a, r) => a + r.per, 0),
  }
}

/** Voorbeelden; altijd nakijken met de eigen handleiding. */
export const MIX_PRESETS: Record<'pcr' | 'sequencing', Omit<Mix, 'samples' | 'extra' | 'extraPercent'>> = {
  pcr: {
    total: 25,
    components: [
      { name: '10× PCR-buffer', stock: '10×', final: '1×', volume: 2.5 },
      { name: 'dNTP-mix', stock: '10 mM', final: '0,2 mM', volume: 0.5 },
      { name: 'Forward primer', stock: '10 µM', final: '0,4 µM', volume: 1 },
      { name: 'Reverse primer', stock: '10 µM', final: '0,4 µM', volume: 1 },
      { name: 'Taq-polymerase', stock: '5 U/µL', final: '0,025 U/µL', volume: 0.125 },
      { name: 'Template-DNA', stock: '', final: '', volume: 1 },
      { name: 'Water', stock: '', final: '', volume: null },
    ],
    separate: ['Template-DNA'],
  },
  sequencing: {
    total: 10,
    components: [
      { name: 'BigDye Terminator v3.1', stock: '2,5×', final: '0,25×', volume: 1 },
      { name: '5× sequencingbuffer', stock: '5×', final: '0,75×', volume: 1.5 },
      { name: 'Primer', stock: '3,2 µM', final: '0,32 µM', volume: 1 },
      { name: 'Template (PCR-product)', stock: '', final: '', volume: 2 },
      { name: 'Water', stock: '', final: '', volume: null },
    ],
    separate: ['Template (PCR-product)'],
  },
}
