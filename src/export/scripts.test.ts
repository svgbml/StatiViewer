import { describe, expect, it } from 'vitest'
import { datasetFromRows } from '../data/dataset'
import type { Project } from '../projects'
import { newTest } from '../stats/testOut'
import { analysisScript } from './scripts'

/**
 * Het Python-script is bij het bouwen van v0.53.0 gedraaid met NumPy, pandas en SciPy op een project met dertien
 * toetsen en een ijklijn: alle p-waarden en R² kwamen tot op 1e-11 overeen met de site (ADR 0045).
 * Hier staat vast hoe het script eruitziet.
 */
function project(): Project {
  const ds = datasetFromRows('Proef', [['Naam', 'A1', 'A2', 'B1', 'B2', 'Conc (mg/ml)', 'Abs'], ['x', '5,1', '⊘9,9', '6,2', '6,0', '0', '0,012'], ['y "z"', '4,9', '5,2', '6,8', '6,5', '0,5', '0,281']], true)
  ds.groups = [{ id: 'gA', name: 'A' }, { id: 'gB', name: 'B' }]
  ds.columns.forEach((c, i) => (c.group = i >= 1 && i <= 2 ? 'gA' : i >= 3 && i <= 4 ? 'gB' : null))
  ds.regression = { x: `c:${ds.columns[5]!.id}`, y: `c:${ds.columns[6]!.id}`, origin: false }
  const t = { ...newTest(ds, 'ttest', 'Toets 1'), series: ['g:gA', 'g:gB'], welch: true }
  const r = { ...newTest(ds, 'rmanova', 'Toets 2'), series: ['g:gA', 'g:gB'] }
  return { id: 'p', name: 'Proef', createdAt: 0, updatedAt: 0, datasets: [ds], tests: [t, r] }
}

describe('R- en Python-script (v0.53.0)', () => {
  it('Python: gegevens met punt, uitgesloten leeg, toets zoals in de site', () => {
    const s = analysisScript(project(), 'python', 'nl', 'v0.53.0')
    expect(s).toContain('"Naam","A1","A2","B1","B2","Conc","Abs"\n"x",5.1,,6.2,6,0,0.012\n"y ""z""",4.9,5.2,6.8,6.5,0.5,0.281')
    expect(s).toContain('a, b = values(d, *["A1", "A2"]), values(d, *["B1", "B2"])\nprint(stats.ttest_ind(a, b, equal_var=False))')
    expect(s).toContain('x, y = paired_rows(d, ["Conc"], ["Abs"])\nfit = stats.linregress(x, y)')
    expect(s).toContain('# Toets 2: staat nog niet in dit script')
  })

  it('R: dezelfde stappen met base R', () => {
    const s = analysisScript(project(), 'r', 'en', 'v0.53.0')
    expect(s).toContain('read.csv(text = "\\"Naam\\",')
    expect(s).toContain('print(t.test(a, b, var.equal = FALSE))')
    expect(s).toContain('fit <- lm(y ~ x, data = data.frame(x = p$x, y = p$y))')
    expect(s).toContain('# Toets 2: is not in this script yet')
  })
})
