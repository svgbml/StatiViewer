import { describe, expect, it } from 'vitest'
import { type Dataset, datasetFromRows, insertColumn } from './dataset'
import { blankRows, conversionFactor, decimalsForU, evaluate, recompute } from './formula'
import { suggestFormula } from './suggest'

function curve() {
  return datasetFromRows(
    'IJklijn',
    [
      ['Concentratie (mg/L)', 'Abs 1', 'Abs 2', 'Abs 3'],
      ['0', '0,050', '0,052', '0,048'],
      ['1', '0,150', '0,155', '0,145'],
      ['2', '0,250', '0,252', '0,248'],
    ],
    true,
  )
}

/** Voegt rechts een kolom toe met deze naam en eenheid, zoals de gebruiker in het kolomvenster doet. */
function addNamed(ds: Dataset, name: string, unit = '') {
  insertColumn(ds, ds.columns.length)
  const col = ds.columns[ds.columns.length - 1]!
  Object.assign(col, { name, unit, group: null })
  return ds.columns.length - 1
}

describe('voorstellen op basis van de kolomnaam', () => {
  it('stelt het gemiddelde van de herhalingen voor bij Gemiddelde', () => {
    const ds = curve()
    const i = addNamed(ds, 'Gemiddelde')
    expect(suggestFormula(ds, i)).toEqual({ op: 'mean', of: `g:${ds.groups[0]!.id}` })
  })

  it('stelt SD voor bij SD', () => {
    const ds = curve()
    const i = addNamed(ds, 'SD')
    expect(suggestFormula(ds, i)).toEqual({ op: 'sd', of: `g:${ds.groups[0]!.id}` })
  })

  it('stelt min de blanco voor bij Abs - blanco, met de rij met concentratie 0', () => {
    const ds = curve()
    const i = addNamed(ds, 'Abs - blanco')
    expect(blankRows(ds)).toEqual([0])
    expect(suggestFormula(ds, i)).toEqual({ op: 'blank', of: `g:${ds.groups[0]!.id}` })
  })

  it('gebruikt een kolom Blanco als die er is', () => {
    const ds = datasetFromRows('d', [['Abs', 'Blanco'], ['0,5', '0,1']], true)
    const i = addNamed(ds, 'Gecorrigeerd')
    expect(suggestFormula(ds, i)).toEqual({ op: 'blank', of: `c:${ds.columns[0]!.id}`, blank: `c:${ds.columns[1]!.id}` })
  })

  it('herkent een blancorij aan de naam in een tekstkolom', () => {
    const ds = datasetFromRows('d', [['Monster', 'Abs'], ['A', '0,5'], ['Blanco', '0,1'], ['B', '0,7']], true)
    expect(blankRows(ds)).toEqual([1])
  })

  it('stelt log voor bij log(...) en neemt de genoemde kolom', () => {
    const ds = curve()
    const i = addNamed(ds, 'log(Concentratie)')
    expect(suggestFormula(ds, i)).toEqual({ op: 'log10', of: `c:${ds.columns[0]!.id}` })
  })

  it('leest een verdunningsfactor uit de naam', () => {
    const ds = curve()
    const i = addNamed(ds, 'Onverdund (x10)')
    expect(suggestFormula(ds, i)).toMatchObject({ op: 'times', factor: 10 })
  })

  it('stelt omrekenen voor bij dezelfde naam met een andere eenheid', () => {
    const ds = curve()
    const i = addNamed(ds, 'Concentratie', 'µM')
    expect(suggestFormula(ds, i)).toEqual({ op: 'convert', of: `c:${ds.columns[0]!.id}`, from: 'mg/L', to: 'µM' })
  })

  it('stelt niets voor bij een gewone naam', () => {
    const ds = curve()
    expect(suggestFormula(ds, addNamed(ds, 'Kolom 9'))).toBeNull()
  })
})

describe('berekenen', () => {
  it('zet gemiddelde en blancocorrectie in de cellen, met één aantal decimalen per kolom', () => {
    const ds = curve()
    const g = `g:${ds.groups[0]!.id}`
    ds.columns[addNamed(ds, 'Gemiddelde')]!.formula = { op: 'mean', of: g }
    ds.columns[addNamed(ds, 'Abs - blanco')]!.formula = { op: 'blank', of: g }
    recompute(ds, 'nl')
    // SD's 0,002, 0,005 en 0,002: mediaan 0,002, dus vier decimalen voor de hele kolom.
    expect(ds.rows.map((r) => r[4])).toEqual(['0,0500', '0,1500', '0,2500'])
    // Blanco 0,050 ± 0,002 eraf; onzekerheden √(u² + 0,002²), mediaan ≈ 0,0028.
    expect(ds.rows.map((r) => r[5])).toEqual(['0,0000', '0,1000', '0,2000'])
  })

  it('pakt de foutenvoortplanting goed aan bij min de blanco', () => {
    const ds = curve()
    const col = ds.columns[addNamed(ds, 'x')]!
    col.formula = { op: 'blank', of: `g:${ds.groups[0]!.id}` }
    const r = evaluate(ds, col)
    expect(r.v[1]).toBeCloseTo(0.1, 12)
    expect(r.u[1]).toBeCloseTo(Math.hypot(0.005, 0.002), 12)
  })

  it('rekent log10 uit met onzekerheid u / (x · ln 10)', () => {
    const ds = curve()
    const mean = ds.columns[addNamed(ds, 'm')]!
    mean.formula = { op: 'mean', of: `g:${ds.groups[0]!.id}` }
    const log = ds.columns[addNamed(ds, 'l')]!
    log.formula = { op: 'log10', of: `c:${mean.id}` }
    const r = evaluate(ds, log)
    expect(r.v[1]).toBeCloseTo(Math.log10(0.15), 12)
    expect(r.u[1]).toBeCloseTo(0.005 / (0.15 * Math.LN10), 12)
  })

  it('rekent procent van de controle uit', () => {
    const ds = datasetFromRows('d', [['Behandeling', 'Groei'], ['Controle', '2'], ['Stof A', '1'], ['Stof B', '3']], true)
    const col = ds.columns[addNamed(ds, '% van controle')]!
    col.formula = { op: 'percent', of: `c:${ds.columns[1]!.id}` }
    expect(evaluate(ds, col).v).toEqual([100, 50, 150])
  })

  it('rekent eenheden om, ook van massa naar mol met de molaire massa', () => {
    expect(conversionFactor('mg/L', 'µg/mL')).toBeCloseTo(1, 12)
    expect(conversionFactor('g/L', 'mg/mL')).toBeCloseTo(1, 12)
    expect(conversionFactor('mM', 'µmol/L')).toBeCloseTo(1000, 9)
    expect(conversionFactor('mg/L', 'µM', 180.16)).toBeCloseTo(1000 / 180.16, 9)
    expect(conversionFactor('mM', 'mg/L', 58.44)).toBeCloseTo(58.44, 9)
    expect(conversionFactor('mg/L', 'µM')).toBeNull()
  })

  it('geeft niets bij een kolom die naar zichzelf verwijst', () => {
    const ds = curve()
    const col = ds.columns[addNamed(ds, 'x')]!
    col.formula = { op: 'log10', of: `c:${col.id}` }
    expect(evaluate(ds, col).v.every((v) => v === null)).toBe(true)
  })

  it('rondt een onzekerheid af op één cijfer, of twee bij een 1 of 2', () => {
    expect(decimalsForU(0.005)).toBe(3)
    expect(decimalsForU(0.0023)).toBe(4)
    expect(decimalsForU(0.15)).toBe(2)
    expect(decimalsForU(3)).toBe(0)
    expect(decimalsForU(0)).toBeNull()
  })
})

describe('verhouding met een interne standaard (v0.44.0)', () => {
  it('houdt minstens 4 significante cijfers bij delen door een kolom', () => {
    const ds = datasetFromRows('d', [['Piekoppervlak', 'Interne standaard'], ['1020', '5100'], ['5100', '4800']], true)
    ds.columns.push({ id: 'r', name: 'Verhouding', unit: '', kind: 'number', group: null, formula: { op: 'divide', of: `c:${ds.columns[0]!.id}`, by: `c:${ds.columns[1]!.id}` } })
    ds.rows.forEach((r) => r.push(''))
    recompute(ds, 'nl')
    expect(ds.rows.map((r) => r[2])).toEqual(['0,2000', '1,0625'])
  })
})

describe('verstreken tijd (v0.25.0)', () => {
  it('rekent uren of minuten sinds de eerste rij, in de eenheid van de kolom', () => {
    const ds = datasetFromRows('Groei', [['Tijd', 'OD'], ['8:00', '0,05'], ['8:45', '0,07'], ['10:30', '0,12']], true)
    insertColumn(ds, 1)
    Object.assign(ds.columns[1]!, { name: 'Verstreken', unit: 'h', formula: { op: 'elapsed', of: `c:${ds.columns[0]!.id}` } })
    recompute(ds, 'nl')
    expect(ds.rows.map((r) => r[1])).toEqual(['0,00', '0,75', '2,50'])
    ds.columns[1]!.unit = 'min'
    recompute(ds, 'nl')
    expect(ds.rows.map((r) => r[1])).toEqual(['0,0', '45,0', '150,0'])
  })
})
