import { describe, expect, it } from 'vitest'
import { datasetFromRows } from './dataset'
import { detectQuantity, looksLikeSetting, nextInSeries, refRole } from './quantity'

const q = (name: string, unit = '', kind: 'number' | 'text' = 'number') => detectQuantity({ name, unit, kind })

describe('grootheid herkennen', () => {
  it('kleine v is snelheid, hoofdletter V is volume (v0.43.0)', () => {
    expect(q('v', 'µM/min')).toBe('rate')
    expect(q('v')).toBe('rate')
    expect(q('v0')).toBe('rate')
    expect(q('V', 'mL')).toBe('volume')
    expect(q('V')).toBe('volume')
  })

  it('herkent concentraties aan naam en eenheid', () => {
    expect(q('Concentratie')).toBe('concentration')
    expect(q('c')).toBe('concentration')
    expect(q('[NaCl]')).toBe('concentration')
    expect(q('Standaard', 'mg/L')).toBe('concentration')
    expect(q('x', 'µg/mL')).toBe('concentration')
    expect(q('x', 'mM')).toBe('concentration')
    expect(q('x', 'mol/L')).toBe('concentration')
  })

  it('onderscheidt tijd (t) en temperatuur (T)', () => {
    expect(q('t')).toBe('time')
    expect(q('Tijd')).toBe('time')
    expect(q('T')).toBe('temperature')
    expect(q('Temperatuur')).toBe('temperature')
    expect(q('x', 'min')).toBe('time')
    expect(q('x', '°C')).toBe('temperature')
  })

  it('herkent gemeten grootheden', () => {
    expect(q('Abs')).toBe('absorbance')
    expect(q('Absorbantie')).toBe('absorbance')
    expect(q('A595')).toBe('absorbance')
    expect(q('OD600')).toBe('od')
    expect(q('pH')).toBe('ph')
    expect(q('Massa', 'g')).toBe('mass')
    expect(q('Meting 1')).toBe('signal')
  })

  it('herkent namen van monsters in tekstkolommen', () => {
    expect(q('Monster', '', 'text')).toBe('label')
    expect(q('Opmerking', '', 'text')).toBeNull()
  })

  it('weet niets van een kolom zonder naam of eenheid', () => {
    expect(q('Kolom 1')).toBeNull()
  })
})

describe('reeksen die je zelf instelt', () => {
  // De standaardreeks uit de testronde: geen namen, alleen getallen.
  const ds = datasetFromRows(
    'd',
    [['1000', '1,08'], ['750', '1,06'], ['500', '1,05'], ['400', '1,03'], ['300', '1,02'], ['200', '1,01'], ['100', '1'], ['50', '0,995']],
    false,
  )

  it('ziet een nette, ronde reeks als iets wat je instelt en metingen niet', () => {
    expect(looksLikeSetting(ds, 0)).toBe(true)
    expect(looksLikeSetting(ds, 1)).toBe(false)
  })

  it('geeft de reeks de x-rol en de metingen de y-rol', () => {
    expect(refRole(ds, `c:${ds.columns[0]!.id}`)).toBe('independent')
    expect(refRole(ds, `c:${ds.columns[1]!.id}`)).toBeNull()
  })
})

describe('reeks aanvullen', () => {
  it('vult gelijke stappen aan', () => {
    expect(nextInSeries(['0', '50', '100'])).toBe('150')
    expect(nextInSeries(['0,5', '1', '1,5'])).toBe('2')
    expect(nextInSeries(['0,1', '0,2', '0,3'])).toBe('0,4')
  })

  it('vult een verdunningsreeks aan', () => {
    expect(nextInSeries(['1000', '500', '250'])).toBe('125')
    expect(nextInSeries(['1', '10', '100'])).toBe('1000')
    expect(nextInSeries(['250', '125', '62,5'])).toBe('31,25')
  })

  it('kijkt alleen naar de laatste drie getallen en slaat lege cellen onderaan over', () => {
    expect(nextInSeries(['7', '0', '5', '10', '', ''])).toBe('15')
  })

  it('stelt niets voor zonder duidelijk patroon', () => {
    expect(nextInSeries(['1', '2'])).toBeNull()
    expect(nextInSeries(['1', '2', '4,5'])).toBeNull()
    expect(nextInSeries(['1', 'x', '2', '3'])).toBeNull()
    expect(nextInSeries(['5', '5', '5'])).toBeNull()
  })

  it('stelt geen negatief getal voor na een reeks zonder negatieve getallen', () => {
    expect(nextInSeries(['200', '100', '0'])).toBeNull()
    expect(nextInSeries(['250', '150', '50'])).toBeNull()
    expect(nextInSeries(['-10', '-5', '0'])).toBe('5')
    expect(nextInSeries(['10', '0', '-10'])).toBe('-20')
  })
})
