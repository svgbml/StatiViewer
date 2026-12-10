import { describe, expect, it } from 'vitest'

import { datasetFromRows } from '../data/dataset'
import { fitTrend, inverseTrend, predict } from './fit'
import { trendFormula } from './formula-view'
import { detectSeries, dilution, kinetics, ladder, lineweaverBurk, peak, relative, titration } from './series'

// Verwachte waarden uit SciPy 1.18.1 en NumPy 2.5.3 (scratch: ref_series.py): curve_fit, linregress, polyfit, interp.
const trend = (type: 'logistic4' | 'michaelisMenten') => ({ type, degree: 2, period: 2, origin: false })

describe('herkennen van reeksen', () => {
  const kind = (header: string[]) => {
    const ds = datasetFromRows('d', [header, ['1', '2'], ['2', '3'], ['3', '4']], true)
    return detectSeries(ds, `c:${ds.columns[0]!.id}`, `c:${ds.columns[1]!.id}`)
  }
  it('aan de grootheden van x en y', () => {
    expect(kind(['Verdunningsfactor', 'Kolonies'])).toBe('dilution')
    expect(kind(['Dosis (mg/kg)', 'Overleving (%)'])).toBe('doseResponse')
    expect(kind(['Concentratie (µM)', 'Remming (%)'])).toBe('doseResponse')
    expect(kind(['Tijd (min)', 'Concentratie (mM)'])).toBe('kinetics')
    expect(kind(['[S] (mM)', 'Snelheid (µmol/min)'])).toBe('enzyme')
    expect(kind(['Volume NaOH (mL)', 'pH'])).toBe('titration')
    expect(kind(['Golflengte (nm)', 'Absorbantie'])).toBe('spectrum')
    expect(kind(['Temperatuur (°C)', 'Activiteit (U/min)'])).toBe('temperature')
    expect(kind(['Afstand (cm)', 'Grootte (bp)'])).toBe('ladder')
    expect(kind(['Concentratie (mg/L)', 'Absorbantie'])).toBeNull()
    expect(kind(['[S] (mM)', 'v (µM/min)'])).toBe('enzyme')
    expect(kind(['Ligand (nM)', 'Gebonden (fmol)'])).toBe('binding')
    expect(kind(['Toegevoegd (mg/L)', 'Absorbantie'])).toBe('addition')
    expect(kind(['Toegevoegd (mL)', 'pH'])).toBe('titration')
    expect(kind(['Methode A (mg/L)', 'Methode B (mg/L)'])).toBe('methods')
    expect(kind(['Referentie', 'Nieuwe methode'])).toBe('methods')
    expect(kind(['Concentratie (mg/L)', 'Concentratie (mg/L)'])).toBe('methods')
  })
})

describe('dosis-respons (4PL)', () => {
  const x = [0.01, 0.03, 0.1, 0.3, 1, 3, 10, 30, 100]
  const y = [98.5, 97.1, 93.0, 80.2, 52.3, 24.8, 9.6, 4.1, 2.2]
  it('zoals curve_fit', () => {
    const f = fitTrend(x, y, trend('logistic4'))!
    const [a, b, c, d] = f.coef
    expect(a).toBeCloseTo(99.02212982962797, 3)
    expect(b).toBeCloseTo(1.1251011437770995, 4)
    expect(c).toBeCloseTo(1.068862227864088, 4)
    expect(d).toBeCloseTo(1.8756903312075288, 3)
    expect(f.r2).toBeCloseTo(0.9999660350115633, 6)
    // Terugrekenen in het midden geeft de EC50.
    expect(inverseTrend(f, (a! + d!) / 2).x).toBeCloseTo(c!, 8)
    expect(predict(f, c!)).toBeCloseTo((a! + d!) / 2, 8)
  })
  it('formule als tekst en MathML', () => {
    const f = fitTrend(x, y, trend('logistic4'))!
    expect(trendFormula(f, false, { locale: 'nl' })!.text).toBe('y = d + (a − d)/(1 + (x/c)ᵇ)')
    expect(trendFormula(f, true, { locale: 'nl' })!.text).toBe('y = 1,876 + 97,15/(1 + (x/1,069)^(1,125))')
    expect(trendFormula(f, false, { locale: 'nl' })!.mathml).toContain('<mfrac>')
    expect(trendFormula(f, false, { locale: 'nl' })!.latex).toBe('y = d + \\frac{\\left(a - d\\right)}{1 + \\left(\\frac{x}{c}\\right)^{b}}')
  })
})

describe('Michaelis-Menten', () => {
  const S = [0.5, 1, 2, 4, 8, 16, 32]
  const v = [0.11, 0.19, 0.3, 0.42, 0.52, 0.59, 0.63]
  it('niet-lineair zoals curve_fit, en Lineweaver-Burk zoals linregress', () => {
    const f = fitTrend(S, v, trend('michaelisMenten'))!
    expect(f.coef[0]).toBeCloseTo(0.683088118018144, 5)
    expect(f.coef[1]).toBeCloseTo(2.547798615360101, 4)
    expect(f.r2).toBeCloseTo(0.9998769612850895, 6)
    expect(trendFormula(f, false, { locale: 'nl' })!.text).toBe('y = ax/(b + x)')
    const lb = lineweaverBurk(S, v)!
    expect(lb.vmax).toBeCloseTo(0.6919117113543684, 8)
    expect(lb.km).toBeCloseTo(2.642426954948109, 8)
    expect(lb.r2).toBeCloseTo(0.9999662472531103, 8)
  })
})

describe('kinetiek', () => {
  it('kiest de orde met de hoogste R²', () => {
    const r = kinetics([0, 5, 10, 15, 20, 30], [1.0, 0.78, 0.61, 0.47, 0.37, 0.22])!
    expect(r.fits.map((f) => f.r2)).toEqual([expect.closeTo(0.9508552993104427, 8), expect.closeTo(0.999871922456586, 8), expect.closeTo(0.9443575628743637, 8)])
    expect(r.best.order).toBe(1)
    expect(r.best.k).toBeCloseTo(0.05040688446808342, 10)
    expect(r.best.halfLife).toBeCloseTo(Math.LN2 / 0.05040688446808342, 10)
    expect(r.fits[2]!.k).toBeCloseTo(0.11629734544279365, 10)
  })
})

describe('titratie', () => {
  it('equivalentiepunt bij de steilste stap, pKa bij het halve volume', () => {
    const r = titration([0, 5, 10, 15, 20, 22, 24, 24.5, 25, 25.5, 26, 28, 30], [2.9, 4.1, 4.5, 4.9, 5.4, 5.7, 6.3, 6.6, 8.7, 10.9, 11.3, 11.8, 12.0])!
    expect(r.veq).toBeCloseTo(25.25, 10)
    expect(r.slope).toBeCloseTo(4.4, 10)
    expect(r.phEq).toBeCloseTo(9.8, 10)
    expect(r.halfPh).toBeCloseTo(4.71, 10)
  })
})

describe('piek: spectrum en temperatuur', () => {
  it('λmax met een parabool door de top', () => {
    const r = peak([500, 520, 540, 560, 580, 600, 620], [0.21, 0.35, 0.52, 0.61, 0.58, 0.4, 0.22])!
    expect(r.xMax).toBe(560)
    expect(r.xPeak).toBeCloseTo(565.0000000000027, 8)
    expect(r.yPeak).toBeCloseTo(0.6137500000000173, 10)
  })
  it('geen verfijning als de top aan de rand ligt', () => {
    expect(peak([20, 30, 40], [1, 2, 3])!.refined).toBe(false)
    expect(relative([2, 4, 1])).toEqual([50, 100, 25])
  })
})

describe('DNA-ladder', () => {
  it('semi-log fit en de grootte van onbekende banden', () => {
    const rows = [1.2, 1.8, 2.5, 3.3, 4.2, 5.0].map((d, i) => ({ row: i, distance: d, size: [10000, 5000, 2500, 1000, 500, 250][i]! }))
    const r = ladder([...rows, { row: 6, distance: 3.0, size: null }, { row: 7, distance: 6.0, size: null }])!
    expect(r.slope).toBeCloseTo(-0.4209455054485612, 10)
    expect(r.intercept).toBeCloseTo(4.4618065206817015, 10)
    expect(r.r2).toBeCloseTo(0.9951595124343031, 10)
    expect(r.unknowns[0]!.size).toBeCloseTo(1581.138830084186, 6)
    expect(r.unknowns.map((u) => u.outside)).toEqual([false, true])
  })
})

describe('verdunningsreeks', () => {
  it('rekent terug naar het onverdunde monster; bij tellingen alleen 30 tot 300', () => {
    const r = dilution([1e-4, 1e-5, 1e-6], [520, 87, 9], true)!
    expect(r.rows.map((x) => x.original)).toEqual([expect.closeTo(5.2e6, 3), expect.closeTo(8.7e6, 3), expect.closeTo(9e6, 3)])
    expect(r.rows.map((x) => x.used)).toEqual([false, true, false])
    expect(r.mean).toBeCloseTo(8.7e6, 3)
    expect(r.slope).toBeCloseTo(0.8808804170977371, 10)
    expect(r.r2).toBeCloseTo(0.9953399913913691, 10)
    // Factoren als 10, 100 betekenen hetzelfde als 0,1 en 0,01.
    expect(dilution([10, 100], [0.5, 0.05])!.rows.map((x) => x.original)).toEqual([expect.closeTo(5, 10), expect.closeTo(5, 10)])
  })
})

describe('standaard trendlijn per reeks', () => {
  it('4PL, Michaelis-Menten, exponentieel bij groei en ladder', async () => {
    const { defaultTrendType } = await import('./series')
    const type = (header: string[]) => {
      const ds = datasetFromRows('d', [header, ['1', '2'], ['2', '3']], true)
      return defaultTrendType(ds, `c:${ds.columns[0]!.id}`, `c:${ds.columns[1]!.id}`)
    }
    expect(type(['Dosis (mg/kg)', 'Overleving (%)'])).toBe('logistic4')
    expect(type(['[S] (mM)', 'Snelheid (µmol/min)'])).toBe('michaelisMenten')
    expect(type(['Tijd (h)', 'OD600'])).toBe('exponential')
    expect(type(['Afstand (cm)', 'Grootte (bp)'])).toBe('exponential')
    expect(type(['Concentratie (mg/L)', 'Absorbantie'])).toBe('linear')
  })
})
