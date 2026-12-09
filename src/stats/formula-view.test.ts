import { describe, expect, it } from 'vitest'
import { type Fit, defaultTrend, fitTrend } from './fit'
import { coefficients, trendFormula } from './formula-view'

// Coëfficiënten uit fit.test.ts (NumPy 2.5.5 en SciPy 1.18.1); hier gaat het alleen om de schrijfwijze.
const x = [0, 1, 2, 3, 4, 5, 6, 7]
const y = [0.052, 0.071, 0.118, 0.19, 0.33, 0.52, 0.88, 1.42]
const fit = (type: Fit['type'], extra = {}) => fitTrend(x, y, { ...defaultTrend(), type, ...extra })!
const nl = { locale: 'nl' }
const fake = (f: Partial<Fit>): Fit => ({ type: 'linear', coef: [], r2: 1, n: 3, skipped: 0, degree: 2, origin: false, range: [0, 1], ...f })

describe('formules als tekst', () => {
  it('lineair, met het minteken in de som', () => {
    expect(trendFormula(fake({ coef: [0.04997, -0.0013] }), true, nl)!.text).toBe('y = 0,04997x − 0,0013')
    expect(trendFormula(fake({ coef: [2, 1] }), false, nl)!.text).toBe('y = ax + b')
    expect(trendFormula(fake({ coef: [2, 0], origin: true }), true, nl)!.text).toBe('y = 2x')
  })

  it('exponentieel als e^(…) of exp(…), naar keuze', () => {
    const f = fit('exponential')
    expect(trendFormula(f, false, nl)!.text).toBe('y = a·eᵇˣ')
    expect(trendFormula(f, true, nl)!.text).toBe('y = 0,04666·e^(0,485x)')
    expect(trendFormula(f, true, { ...nl, exp: 'exp' })!.text).toBe('y = 0,04666·exp(0,485x)')
    expect(trendFormula(f, true, { locale: 'en' })!.text).toBe('y = 0.04666·e^(0.485x)')
  })

  it('negatieve exponent en verschuiving', () => {
    expect(trendFormula(fake({ type: 'expOffset', coef: [2, -0.5, 0.1] }), true, nl)!.text).toBe('y = 2·e^(−0,5x) + 0,1')
    expect(trendFormula(fake({ type: 'expOffset', coef: [2, -0.5, 0.1] }), false, nl)!.text).toBe('y = a·eᵇˣ + c')
  })

  it('polynoom met Unicode-machten en logaritmisch', () => {
    const p = fit('polynomial', { degree: 2 })
    expect(trendFormula(p, false, nl)!.text).toBe('y = ax² + bx + c')
    expect(trendFormula(p, true, nl)!.text).toBe('y = 0,04012x² − 0,1027x + 0,1049')
    expect(trendFormula(fit('polynomial', { degree: 3 }), false, nl)!.text).toBe('y = ax³ + bx² + cx + d')
    expect(trendFormula(fake({ type: 'logarithmic', coef: [1.5, -2] }), true, nl)!.text).toBe('y = 1,5·ln(x) − 2')
  })

  it('macht: y = a·xᵇ', () => {
    expect(trendFormula(fake({ type: 'power', coef: [2.1, 0.5] }), false, nl)!.text).toBe('y = axᵇ')
    expect(trendFormula(fake({ type: 'power', coef: [2.1, 0.5] }), true, nl)!.text).toBe('y = 2,1x^(0,5)')
    expect(trendFormula(fake({ type: 'power', coef: [2.1, 2] }), true, nl)!.text).toBe('y = 2,1x²')
    expect(trendFormula(fake({ type: 'power', coef: [2.1, -1.5] }), true, nl)!.text).toBe('y = 2,1x^(−1,5)')
  })

  it('een voortschrijdend gemiddelde heeft geen formule', () => {
    expect(trendFormula(fit('movingAverage'), true, nl)).toBeNull()
  })
})

describe('MathML en LaTeX', () => {
  it('schrijft een macht als msup en een komma in LaTeX tussen accolades', () => {
    const f = fit('exponential')
    const v = trendFormula(f, true, nl)!
    expect(v.mathml).toMatch(/^<math xmlns="http:\/\/www.w3.org\/1998\/Math\/MathML" display="block">/)
    expect(v.mathml).toContain('<msup><mi>e</mi><mrow><mn>0,485</mn><mo>&#x2062;</mo><mi>x</mi></mrow></msup>')
    expect(v.latex).toBe('y = 0{,}04666 \\cdot e^{0{,}485x}')
  })

  it('zet negatieve termen met een minteken', () => {
    const v = trendFormula(fake({ coef: [3, -1] }), true, nl)!
    expect(v.mathml).toContain('<mn>3</mn><mo>&#x2062;</mo><mi>x</mi><mo>−</mo><mn>1</mn>')
    expect(v.latex).toBe('y = 3x - 1')
  })
})

describe('coëfficiënten los', () => {
  it('geeft a, b, c met hun waarde', () => {
    expect(coefficients(fit('polynomial', { degree: 2 })).map((c) => c.name)).toEqual(['a', 'b', 'c'])
    expect(coefficients(fit('exponential'))[1]!.value).toBeCloseTo(0.48497488476049183, 12)
    expect(coefficients(fake({ coef: [2, 0], origin: true }))).toEqual([{ name: 'a', value: 2 }])
    expect(coefficients(fit('polynomial', { degree: 2, origin: true })).map((c) => c.name)).toEqual(['a', 'b'])
    expect(coefficients(fit('polynomial', { degree: 6 })).map((c) => c.name)).toEqual(['a', 'b', 'c', 'd', 'f', 'g', 'h'])
  })
})
