import { describe, expect, it } from 'vitest'
import { read, utils } from 'xlsx'
import { datasetFromRows } from '../data/dataset'
import type { Project } from '../projects'
import { writeFormulaWorkbook } from './excelFormulas'

/**
 * Bij het bouwen van v0.53.0 is dit werkboek doorgerekend met de Python-bibliotheek `formulas` (rekent als Excel):
 * elke formulecel gaf precies de waarde van de site (ADR 0045). Hier staan de formules zelf vast.
 */
function project(): Project {
  const ds = datasetFromRows('Bradford', [['Monster', 'Conc', 'A1', 'A2', 'Verdunning'], ['S0', '0', '0,012', '0,010', ''], ['S1', '0,5', '0,281', '⊘0,400', ''], ['S2', '1', '0,551', '0,548', ''], ['X', '', '0,300', '0,310', '0,1']], true)
  ds.groups = [{ id: 'g', name: 'Abs' }]
  ds.columns.forEach((c, i) => (c.group = i === 2 || i === 3 ? 'g' : null))
  const add = (name: string, formula: object) => ds.columns.push({ id: name, name, unit: '', kind: 'number', group: null, formula } as never)
  add('Gem', { op: 'mean', of: 'g:g' })
  add('Conc terug', { op: 'backCalc', of: 'c:Gem', x: `c:${ds.columns[1]!.id}`, y: 'c:Gem', by: `c:${ds.columns[4]!.id}` })
  add('Vrij', { op: 'expr', expr: '{c:Gem}*2' })
  ds.rows.forEach((r) => r.push('', '', ''))
  ds.regression = { x: `c:${ds.columns[1]!.id}`, y: 'c:Gem', origin: false }
  return { id: 'p', name: 'P', createdAt: 0, updatedAt: 0, datasets: [ds] }
}

describe('Excel met formules (v0.53.0)', () => {
  const wb = read(writeFormulaWorkbook(project(), 'nl'), { cellNF: true })
  const data = wb.Sheets.Bradford!
  const stats = wb.Sheets['Bradford statistiek']!

  it('berekende kolommen als formule, met de waarde van de site erbij', () => {
    expect(data.F2!.f).toBe('IF(COUNT(C2,D2)<1,"",AVERAGE(C2,D2))')
    expect(data.F3!.v).toBeCloseTo(0.281, 10)
    // Getoond met de decimalen van de site.
    expect(data.F3!.z).toBe('0.0000')
    expect(data.G5!.f).toBe('IF(COUNT(F5,E5)<2,"",(F5-INTERCEPT($F$2:$F$5,$B$2:$B$5))/SLOPE($F$2:$F$5,$B$2:$B$5)*IF(E5<1,1/E5,E5))')
    // Een vrije formule rekent de site zelf: de waarde staat er, zonder formule.
    expect(data.H2!.f).toBeUndefined()
    expect(data.H2!.v).toBeCloseTo(0.022, 10)
  })

  it('uitgesloten waarden als tekst, zodat Excel ze overslaat', () => {
    expect(data.D3).toMatchObject({ t: 's', v: '⊘0,400' })
  })

  it('statistiek en de rechte lijn als formules', () => {
    const rows = utils.sheet_to_json<string[]>(stats, { header: 1 })
    expect(rows[0]).toEqual(['Reeks', 'n', 'Gemiddelde', 'SD', 'Minimum', 'Maximum'])
    expect(stats.C2!.f).toBe("AVERAGE('Bradford'!$C$2:$C$5,'Bradford'!$D$2:$D$5)")
    expect(Object.values(stats).some((c) => (c as { f?: string }).f === "SLOPE('Bradford'!$F$2:$F$5,'Bradford'!$B$2:$B$5)")).toBe(true)
  })
})
