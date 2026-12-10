import { describe, expect, it } from 'vitest'
import { MIX_PRESETS, masterMix, reactionYield, recovery, relativeError, serialDilution, solutionMass, solveBeerLambert, solveDilution } from './helpers'

// Voorbeelden zoals in practicumhandleidingen (BSA-reeks, NaCl-oplossing, NADH bij 340 nm, aspirinesynthese).
describe('C1·V1 = C2·V2', () => {
  it('10 mL van 0,2 mg/mL uit een stock van 1 mg/mL: 2 mL stock en 8 mL water', () => {
    const r = solveDilution({ c1: 1, v1: null, c2: 0.2, v2: 10 })!
    expect(r.v1).toBeCloseTo(2, 10)
    expect(r.solvent).toBeCloseTo(8, 10)
    expect(r.factor).toBeCloseTo(5, 10)
  })
  it('elke onbekende, en geen antwoord als het niet kan', () => {
    expect(solveDilution({ c1: null, v1: 2, c2: 0.2, v2: 10 })!.c1).toBeCloseTo(1)
    expect(solveDilution({ c1: 1, v1: 2, c2: null, v2: 10 })!.c2).toBeCloseTo(0.2)
    expect(solveDilution({ c1: 1, v1: 2, c2: 0.2, v2: null })!.v2).toBeCloseTo(10)
    expect(solveDilution({ c1: 0.1, v1: null, c2: 1, v2: 10 })).toBeNull() // verdunnen maakt niet sterker
    expect(solveDilution({ c1: 1, v1: null, c2: null, v2: 10 })).toBeNull()
  })
  it('een tienvoudige verdunningsreeks van 10⁸ kve/mL in buizen van 1 mL', () => {
    const r = serialDilution(1e8, 10, 6, 1)!
    expect(r.transfer).toBeCloseTo(0.1)
    expect(r.diluent).toBeCloseTo(0.9)
    expect(r.tubes[6]!.conc).toBeCloseTo(100)
    expect(r.tubes[3]!.dilution).toBe(1000)
  })
})

describe('een oplossing maken', () => {
  it('250 mL 0,1 M NaCl (58,44 g/mol): 1,461 g', () => {
    expect(solutionMass(0.1, 'M', 250, 'mL', 58.44)!.grams).toBeCloseTo(1.461, 3)
  })
  it('500 mL 0,9% (m/v) NaCl: 4,5 g; 100 mL 50 mM Tris van 99%: 0,6118 g', () => {
    expect(solutionMass(0.9, '%', 500, 'mL', null)!.grams).toBeCloseTo(4.5, 10)
    expect(solutionMass(50, 'mM', 100, 'mL', 121.14, 99)!.grams).toBeCloseTo(0.61182, 4)
  })
  it('mg/mL zonder molaire massa, en geen antwoord bij mol zonder molaire massa', () => {
    expect(solutionMass(2, 'mg/mL', 50, 'mL', null)!.mg).toBeCloseTo(100, 10)
    expect(solutionMass(1, 'mM', 50, 'mL', null)).toBeNull()
  })
})

describe('Lambert-Beer', () => {
  it('NADH bij 340 nm (ε = 6220 L/(mol·cm)), A = 0,311 in 1 cm: 5,0·10⁻⁵ mol/L', () => {
    expect(solveBeerLambert({ a: 0.311, epsilon: 6220, l: 1, c: null })!.c).toBeCloseTo(5e-5, 10)
    expect(solveBeerLambert({ a: null, epsilon: 6220, l: 1, c: 5e-5 })!.a).toBeCloseTo(0.311, 10)
    expect(solveBeerLambert({ a: 0.311, epsilon: null, l: 1, c: 5e-5 })!.epsilon).toBeCloseTo(6220, 6)
    expect(solveBeerLambert({ a: 0.311, epsilon: 6220, l: null, c: 5e-5 })!.l).toBeCloseTo(1, 10)
  })
})

describe('rendement en fouten', () => {
  it('aspirine uit 2,0 g salicylzuur (138,12 g/mol → 180,16 g/mol), 1,8 g gekregen: 69,0%', () => {
    const r = reactionYield(2.0, 138.12, 1, 180.16, 1.8)!
    expect(r.theoretical).toBeCloseTo(2.6087, 4)
    expect(r.percent).toBeCloseTo(69.0, 1)
  })
  it('terugwinning en relatieve fout', () => {
    expect(recovery(9.6, 10)).toBeCloseTo(96, 10)
    expect(recovery(12.1, 10, 2.5)).toBeCloseTo(96, 10)
    const e = relativeError(9.7, 9.81)!
    expect(e.absolute).toBeCloseTo(-0.11, 10)
    expect(e.relative).toBeCloseTo(-1.1213, 4)
    expect(relativeError(1, 0)).toBeNull()
  })
})

describe('reactiemix', () => {
  it('PCR voor 10 monsters plus 10%: water vult aan tot 25 µL, template apart', () => {
    const m = masterMix({ ...MIX_PRESETS.pcr, samples: 10, extra: 10, extraPercent: true })!
    expect(m.reactions).toBeCloseTo(11, 10)
    const water = m.rows.find((r) => r.name === 'Water')!
    expect(water.per).toBeCloseTo(18.875, 10)
    expect(water.mix).toBeCloseTo(207.625, 10)
    expect(m.rows.find((r) => r.name === 'Template-DNA')!.mix).toBeNull()
    expect(m.perTube).toBeCloseTo(24, 10)
    expect(m.mixTotal).toBeCloseTo(264, 10)
    expect(m.perTotal).toBeCloseTo(25, 10)
  })
  it('sequencing voor 8 monsters plus 1 extra, en te veel volume kan niet', () => {
    const m = masterMix({ ...MIX_PRESETS.sequencing, samples: 8, extra: 1, extraPercent: false })!
    expect(m.reactions).toBe(9)
    expect(m.rows.find((r) => r.name === 'Water')!.per).toBeCloseTo(4.5, 10)
    expect(masterMix({ ...MIX_PRESETS.sequencing, total: 4, samples: 8, extra: 1, extraPercent: false })).toBeNull()
  })
})
