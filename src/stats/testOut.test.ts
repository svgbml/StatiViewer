import { describe, expect, it } from 'vitest'
import { datasetFromRows } from '../data/dataset'
import { DUTCH_TEST, assumptions, formatP, newTest, runTest, testRows } from './testOut'

const ds = datasetFromRows(
  'Groei',
  [
    ['Plant', 'Licht (cm)', 'Donker (cm)', 'Half (cm)', 'Rood', 'Groen'],
    ['1', '5,1', '6,2', '4,1', '20', '15'],
    ['2', '4,9', '6,8', '4,6', '30', '35'],
    ['3', '5,6', '5,9', '4,0', '10', '25'],
    ['4', '5,8', '7,1', '4,9', '', ''],
    ['5', '6,0', '6,5', '4,4', '', ''],
    ['6', '5,3', 'kapot', '4,2', '', ''],
    ['7', '', '', '4,8', '', ''],
  ],
  true,
)
const col = (i: number) => `c:${ds.columns[i]!.id}`

describe('p-waarde tonen', () => {
  it('schrijft heel kleine p-waarden als kleiner dan 0,001', () => {
    expect(formatP(0.0000014, 'nl')).toBe('< 0,001')
    expect(formatP(0.0047, 'nl')).toBe('0,005')
    expect(formatP(0.0047, 'en')).toBe('0.005')
  })
})

describe('toets uitvoeren op een dataset', () => {
  it('Welch t-toets op twee kolommen, lege en foute cellen overgeslagen', () => {
    const test = { ...newTest(ds, 'ttest', 'Toets 1'), series: [col(1), col(2)] }
    const r = runTest(ds, test, 'nl', DUTCH_TEST)!
    expect(r.table.headers).toEqual(['Toets', 'Toetsgrootheid', 'df', 'p'])
    expect(r.table.rows[0]).toEqual(['Welch t-toets', 't = −3,84', '8,18', '0,005'])
    expect(r.sentence).toBe('Het gemiddelde van Licht (5,45; n = 6) verschilt significant van dat van Donker (6,50; n = 5): t(8,18) = −3,84, p = 0,005.')
    // SciPy 1.18.1: ttest_ind(equal_var=False).confidence_interval() = (−1,678; −0,422); Cohen's d (gepoold) = −2,351.
    expect(r.effectSentence).toBe("Het verschil is −1,05 (95%-BI −1,68 tot −0,42). Effectgrootte: Cohen's d = −2,35 (groot).")
    expect(r.effect!.value).toBeCloseTo(-2.3511391182155417, 10)
    expect(r.minN).toBe(5)
  })

  it('toetsentabel met effectgrootte en Holm-correctie', () => {
    const tests = [
      { ...newTest(ds, 'ttest', 'A'), series: [col(1), col(2)] },
      { ...newTest(ds, 'ttest', 'B'), series: [col(1), col(3)] },
    ]
    const rows = testRows(ds, tests, 'nl', DUTCH_TEST, 'holm')
    const ps = tests.map((t) => runTest(ds, t, 'nl', DUTCH_TEST)!.p)
    // Holm bij twee toetsen: de kleinste p maal 2, de grootste p maal 1 (maar niet kleiner dan de vorige).
    const lo = Math.min(1, 2 * Math.min(...ps))
    const hi = Math.max(lo, Math.max(...ps))
    const order = ps[0]! < ps[1]! ? [0, 1] : [1, 0]
    expect(rows[order[0]!]!.pAdj).toBe(formatP(lo, 'nl'))
    expect(rows[order[1]!]!.pAdj).toBe(formatP(hi, 'nl'))
    expect(rows[0]!.effect).toBe("Cohen's d = −2,35")
  })

  it('Student t-toets als Welch uit staat', () => {
    const test = { ...newTest(ds, 'ttest', 'Toets 1'), series: [col(1), col(2)], welch: false }
    expect(runTest(ds, test, 'nl', DUTCH_TEST)!.table.rows[0]!.slice(0, 3)).toEqual(['Student t-toets', 't = −3,88', '9'])
  })

  it('ANOVA over drie kolommen', () => {
    const test = { ...newTest(ds, 'anova', 'Toets 1'), series: [col(1), col(2), col(3)] }
    const r = runTest(ds, test, 'en', DUTCH_TEST)!
    expect(r.table.rows[0]).toEqual(['One-way ANOVA', 'F = 37.41', '2; 15', '< 0.001'])
  })

  it('chi-kwadraattoets op tellingen, alleen volledige rijen', () => {
    const test = { ...newTest(ds, 'chisq', 'Toets 1'), series: [col(4), col(5)] }
    const r = runTest(ds, test, 'nl', DUTCH_TEST)!
    expect(r.table.rows[0]).toEqual(['Chi-kwadraattoets', 'χ² = 5,93', '2', '0,051'])
    expect(r.sentence).toContain('niet significant')
  })

  it('zegt wat er mist als de toets niet kan', () => {
    const test = { ...newTest(ds, 'ttest', 'Toets 1'), series: [col(1)] }
    expect(runTest(ds, test, 'nl', DUTCH_TEST)).toBeNull()
  })
})

describe('woorden', () => {
  it('de Nederlandse woorden in de code zijn gelijk aan die in de vertaling', async () => {
    const nl = (await import('../locales/nl.json')).default
    expect(nl.test.words).toEqual(DUTCH_TEST)
  })
})

describe('nieuwe toetsen in de uitvoer (v0.19.0)', () => {
  // SciPy 1.18.1: tukey_hsd, mannwhitneyu, kruskal, pearsonr op dezelfde kolommen (scratch: ref_out19.py).
  it('ANOVA met Tukey-tabel bij drie groepen', () => {
    const test = { ...newTest(ds, 'anova', 'Toets 1'), series: [col(1), col(2), col(3)] }
    const r = runTest(ds, test, 'nl', DUTCH_TEST)!
    expect(r.posthoc).toBeDefined()
    expect(r.posthoc!.table.rows.map((x) => x[0])).toEqual(['Licht − Donker', 'Licht − Half', 'Donker − Half'])
    expect(r.posthoc!.table.rows.map((x) => x[3])).toEqual(REF.tukey)
    expect(runTest(ds, { ...test, posthoc: false }, 'nl', DUTCH_TEST)!.posthoc).toBeUndefined()
  })
  it('Mann-Whitney, Kruskal-Wallis, Pearson en Spearman', () => {
    const mw = runTest(ds, { ...newTest(ds, 'mannwhitney', 'T'), series: [col(1), col(2)] }, 'nl', DUTCH_TEST)!
    expect(mw.table.rows[0]!.slice(1)).toEqual(REF.mw)
    const kw = runTest(ds, { ...newTest(ds, 'kruskal', 'T'), series: [col(1), col(2), col(3)] }, 'nl', DUTCH_TEST)!
    expect(kw.table.rows[0]!.slice(1)).toEqual(REF.kw)
    const pe = runTest(ds, { ...newTest(ds, 'pearson', 'T'), series: [col(1), col(3)] }, 'nl', DUTCH_TEST)!
    expect(pe.table.rows[0]!.slice(1)).toEqual(REF.pearson)
    expect(pe.sentence).toContain('verband')
  })
  it('controleert de voorwaarden en stelt de rangtoets voor', () => {
    const a = assumptions(ds, { ...newTest(ds, 'anova', 'T'), series: [col(1), col(2), col(3)] })!
    expect(a.alternative).toBe('kruskal')
    expect(a.checks.map((c) => c.kind)).toEqual(['normal', 'normal', 'normal', 'variance'])
    // Welch neemt geen gelijke varianties aan: geen Levene.
    const w = assumptions(ds, { ...newTest(ds, 'ttest', 'T'), series: [col(1), col(2)] })!
    expect(w.checks.every((c) => c.kind === 'normal')).toBe(true)
    expect(assumptions(ds, { ...newTest(ds, 'kruskal', 'T'), series: [col(1), col(2)] })).toBeNull()
  })
})

// tukey 0,002005 / 0,001227 / 9,75e−7; U = 1, p = 0,008658; H = 14,4633, p = 0,000723; r = 0,19544, p = 0,71057.
const REF = {
  tukey: ['0,002', '0,001', '< 0,001'],
  mw: ['U = 1', '', '0,009'],
  kw: ['H = 14,46', '2', '< 0,001'],
  pearson: ['r = 0,195', '4', '0,711'],
}

describe('meer toetsen in het toetsenblok (v0.30.0)', () => {
  it('twee-weg ANOVA met twee tekstkolommen als factoren, rijen in de toetsentabel', () => {
    const y = ['5,1', '4,9', '5,6', '6,2', '6,8', '6,5', '4,1', '4,6', '4,0', '5,0', '5,3', '4,8', '5,6']
    const A = ['L', 'L', 'L', 'L', 'L', 'L', 'D', 'D', 'D', 'D', 'D', 'D', 'D']
    const B = ['x', 'x', 'x', 'y', 'y', 'y', 'x', 'x', 'x', 'y', 'y', 'y', 'y']
    const d = datasetFromRows('Twee', [['Licht', 'Stam', 'Lengte'], ...y.map((v, i) => [A[i]!, B[i]!, v])], true)
    const t = newTest(d, 'anova2', 'T')
    expect(t.series).toEqual([`c:${d.columns[2]!.id}`])
    expect(t.factors).toEqual([d.columns[0]!.id, d.columns[1]!.id])
    const r = runTest(d, t, 'nl', DUTCH_TEST)!
    // statsmodels 0.15.0, anova_lm(typ=2): F = 38,24 / 35,07 / 0,91.
    expect(r.table.rows.map((x) => x[1])).toEqual(['F = 38,24', 'F = 35,07', 'F = 0,91', ''])
    expect(r.table.rows[2]![0]).toBe('Interactie Licht × Stam')
    expect(r.sentence).toContain('Licht is significant: F(1, 9) = 38,24, p < 0,001')
    const rows = testRows(d, [t], 'nl', DUTCH_TEST)
    expect(rows.map((x) => x.name)).toEqual(['Twee-weg ANOVA: Licht', 'Twee-weg ANOVA: Stam', 'Twee-weg ANOVA: Interactie Licht × Stam'])
  })

  it('ANOVA met herhaalde metingen met partiële η²', () => {
    const data = [[10, 12, 15], [9, 11, 13], [11, 14, 14], [8, 9, 12], [10, 13, 16], [12, 12, 15]]
    const d = datasetFromRows('RM', [['Begin', 'Midden', 'Eind'], ...data.map((r) => r.map(String))], true)
    const r = runTest(d, newTest(d, 'rmanova', 'T'), 'nl', DUTCH_TEST)!
    expect(r.table.rows[0]![1]).toBe('F = 37,38')
    expect(r.effect!.kind).toBe('np2')
    expect(r.effect!.value).toBeCloseTo(0.882022, 5)
    expect(r.sentence).toContain('Greenhouse-Geisser (ε = 0,998)')
  })

  it('ANCOVA: eerste reeks x, de rest y', () => {
    const d = datasetFromRows('Std', [['Conc', 'Reeks A', 'Reeks B'], ['0', '0,02', '0,01'], ['1', '0,21', '0,25'], ['2', '0,39', '0,47'], ['3', '0,62', '0,70'], ['4', '0,79', '0,95'], ['5', '1,01', '1,18']], true)
    const r = runTest(d, newTest(d, 'ancova', 'T'), 'nl', DUTCH_TEST)!
    expect(r.table.rows[0]).toEqual(['Hellingen (Conc × reeks)', 'F = 83,70', '1; 8', '< 0,001'])
    expect(r.sentence).toContain('verschillen significant')
  })

  it("Fisher's exact test op twee kolommen en twee rijen", () => {
    const d = datasetFromRows('F', [['Groei', 'Geen groei'], ['8', '2'], ['1', '5']], true)
    const r = runTest(d, newTest(d, 'fisher', 'T'), 'nl', DUTCH_TEST)!
    expect(r.table.rows[0]).toEqual(["Fisher's exact test", 'OR = 20,00', '', '0,035'])
    expect(r.effect).toMatchObject({ kind: 'or', size: 'large' })
    const three = datasetFromRows('F', [['A', 'B'], ['8', '2'], ['1', '5'], ['3', '3']], true)
    expect(runTest(three, newTest(three, 'fisher', 'T'), 'nl', DUTCH_TEST)).toBeNull()
  })

  it('Bland-Altman met plot', () => {
    const a = ['10,2', '12,5', '9,8', '15,1', '11,3', '13,7', '8,9', '14,2']
    const b = ['10,0', '12,9', '9,5', '15,6', '11,0', '14,3', '8,7', '14,9']
    const d = datasetFromRows('BA', [['Methode A', 'Methode B'], ...a.map((v, i) => [v, b[i]!])], true)
    const r = runTest(d, newTest(d, 'blandaltman', 'T'), 'nl', DUTCH_TEST)!
    expect(r.table.rows[0]).toEqual(['Gemiddeld verschil (bias)', '−0,15', '−0,52; 0,22'])
    expect(r.table.rows[1]![1]).toBe('−1,01')
    expect(r.plot!.points).toHaveLength(8)
    expect(r.sentence).toContain('Het verschil hangt significant af van de grootte van de meting')
  })
})
