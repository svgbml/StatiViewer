import { describe, expect, it } from 'vitest'
import { datasetFromRows } from '../data/dataset'
import { type TestKind, DUTCH_TEST, TEST_KINDS, newTest, runTest } from '../stats/testOut'
import { checkAnswer, describeSteps, show, testSteps } from './steps'

/**
 * Tussenstappen (v0.37.0). Referenties: NumPy 2.5.3, SciPy 1.18.1 en statsmodels 0.15.0
 * (ttest_ind, anova_lm, kruskal, chi2_contingency, expected_freq, fisher_exact, hypergeom.pmf, pearsonr, spearmanr).
 */
const make = (rows: string[][]) => datasetFromRows('Test', rows, true)
const col = (ds: ReturnType<typeof make>, i: number) => `c:${ds.columns[i]!.id}`
const test = (ds: ReturnType<typeof make>, kind: TestKind, cols: number[], extra = {}) => ({ ...newTest(ds, kind, 'T'), series: cols.map((i) => col(ds, i)), ...extra })
const stepOf = (w: NonNullable<ReturnType<typeof testSteps>>, key: string, at = 0) => w.steps.filter((s) => s.key === key)[at]!

describe('getallen in een stap', () => {
  it('vier significante cijfers, gehele getallen heel, echt minteken', () => {
    expect(show(2.3333333, 'nl')).toBe('2,333')
    expect(show(-0.0123456, 'nl')).toBe('−0,01235')
    expect(show(12345.678, 'nl')).toBe('12345,7')
    expect(show(12, 'en')).toBe('12')
    expect(show(-3, 'nl')).toBe('−3')
  })
})

describe('beschrijvende statistiek met tussenstappen', () => {
  it('gemiddelde, kwadratensom, SD, SEM en mediaan zoals NumPy', () => {
    const w = describeSteps([2.1, 2.4, 1.9, 2.8, 2.6, 2.2], 'nl')!
    const q = Object.fromEntries(w.questions.map((x) => [x.id, x.truth]))
    expect(q.mean).toBeCloseTo(2.3333333333333335, 12)
    expect(q.sd).toBeCloseTo(0.33266599866332397, 12)
    expect(q.sem).toBeCloseTo(0.13581032524975575, 12)
    expect(q.median).toBeCloseTo(2.3, 12)
    expect(w.steps.find((s) => s.key === 'ss')!.filled).toMatch(/= 0,5533$/)
    expect(w.steps.find((s) => s.key === 'mean')!.filled).toBe('14 / 6 = 2,333')
    expect(w.steps.find((s) => s.key === 'medianEven')!.filled).toBe('(2,2 + 2,4) / 2 = 2,3')
  })
  it('lange reeksen worden ingekort', () => {
    const w = describeSteps([1, 2, 3, 4, 5, 6, 7, 8, 9], 'nl')!
    expect(w.steps[0]!.filled).toBe('1 + 2 + 3 + … + 8 + 9 = 45')
    expect(w.steps.find((s) => s.key === 'medianOdd')!.filled).toBe('5')
  })
  it('te weinig waarden', () => expect(describeSteps([3], 'nl')).toBeNull())
})

describe('toetsen met tussenstappen', () => {
  const two = make([
    ['A', 'B'],
    ['5,1', '6,2'],
    ['4,9', '6,8'],
    ['5,6', '5,9'],
    ['5,8', '7,1'],
    ['6,0', ''],
  ])

  it('Welch: SE en df zoals SciPy', () => {
    const w = testSteps(two, test(two, 'ttest', [0, 1]), 'en')!
    expect(stepOf(w, 'seWelch').filled).toMatch(/= 0\.3441$/)
    expect(w.questions[0]!.truth).toBeCloseTo(-2.9643147879673943, 10)
    expect(w.questions[1]!.truth).toBeCloseTo(5.975795966562799, 10)
    expect(w.steps.at(-1)!.filled).toBe('p = 0.025')
  })
  it('Student: gepoolde variantie en SE zoals SciPy', () => {
    const w = testSteps(two, test(two, 'ttest', [0, 1], { welch: false }), 'en')!
    expect(stepOf(w, 'pooled').filled).toMatch(/= 0\.2526$/)
    expect(stepOf(w, 'seStudent').filled).toMatch(/= 0\.3371$/)
    expect(stepOf(w, 'df').filled).toBe('5 + 4 − 2 = 7')
    expect(w.questions[0]!.truth).toBeCloseTo(-3.025532375276485, 10)
  })

  const three = make([
    ['G1', 'G2', 'G3'],
    ['4,2', '5,9', '5,0'],
    ['4,8', '6,1', '5,3'],
    ['5,1', '5,5', '4,9'],
    ['4,5', '6,4', '5,6'],
    ['', '6,0', ''],
  ])
  it('ANOVA: SSB, SSW en F zoals statsmodels anova_lm', () => {
    const w = testSteps(three, test(three, 'anova', [0, 1, 2]), 'en')!
    expect(stepOf(w, 'ssb').filled).toMatch(/= 4\.03$/)
    expect(stepOf(w, 'ssw').filled).toMatch(/= 1\.178$/)
    expect(stepOf(w, 'F').filled).toMatch(/= 17\.1$/)
    expect(w.questions.map((q) => q.truth)).toEqual([expect.closeTo(17.103957, 5), 2, 10])
  })
  it('Kruskal-Wallis: rangsommen en H zoals SciPy', () => {
    const w = testSteps(three, test(three, 'kruskal', [0, 1, 2]), 'en')!
    expect(w.steps.filter((s) => s.key === 'rankSum').map((s) => s.filled)).toEqual(['12', '54', '25'])
    expect(w.questions[0]!.truth).toBeCloseTo(9.128571428571433, 10)
  })

  it('ANCOVA: SSE van de drie modellen zoals statsmodels (ssr)', () => {
    const ds = make([
      ['x', 'y1', 'y2'],
      ['0', '1,0', '0,8'],
      ['1', '2,1', '1,5'],
      ['2', '2,9', '2,4'],
      ['3', '4,2', '2,9'],
      ['4', '5,1', '3,8'],
    ])
    const w = testSteps(ds, test(ds, 'ancova', [0, 1, 2]), 'en')!
    expect(stepOf(w, 'sseSep').filled).toBe('0.075')
    expect(stepOf(w, 'sseCommon').filled).toMatch(/= 0\.4955$/)
    expect(stepOf(w, 'sseLine').filled).toBe('2.017')
    expect(stepOf(w, 'fSlopes').filled).toMatch(/= 33\.64$/)
    expect(stepOf(w, 'fLevel').filled).toMatch(/= 21\.49$/)
  })

  const ct = make([
    ['Ja', 'Nee'],
    ['12', '5'],
    ['7', '14'],
  ])
  it('chi-kwadraat: verwachte aantallen zoals expected_freq', () => {
    const w = testSteps(ct, test(ct, 'chisq', [0, 1]), 'en')!
    expect(stepOf(w, 'expected').filled).toBe('17 · 19 / 38 = 8.5;  17 · 19 / 38 = 8.5;  21 · 19 / 38 = 10.5;  21 · 19 / 38 = 10.5')
    expect(w.questions[0]!.truth).toBeCloseTo(5.215686274509804, 10)
  })
  it('Fisher: kans op de tabel zoals hypergeom.pmf en de odds ratio', () => {
    const w = testSteps(ct, test(ct, 'fisher', [0, 1]), 'en')!
    expect(stepOf(w, 'pTable').filled).toMatch(/= 0\.02036$/)
    expect(w.questions[0]!.truth).toBeCloseTo(4.8, 10)
  })

  const xy = make([
    ['x', 'y'],
    ['1,2', '2,0'],
    ['2,3', '2,8'],
    ['2,9', '3,9'],
    ['4,1', '4,2'],
    ['5,2', '6,1'],
    ['6,3', '6,0'],
  ])
  it('Pearson en Spearman zoals SciPy', () => {
    expect(testSteps(xy, test(xy, 'pearson', [0, 1]), 'en')!.questions[0]!.truth).toBeCloseTo(0.9678871708611474, 10)
    const s = testSteps(xy, test(xy, 'spearman', [0, 1]), 'en')!
    expect(s.questions[0]!.truth).toBeCloseTo(0.942857142857143, 10)
    expect(stepOf(s, 'rankY').filled).toBe('1; 2; 3; 4; 6; 5')
  })

  it('elke toets heeft stappen en vragen, met dezelfde uitkomst en p als de toets zelf', () => {
    const big = make([
      ['A', 'B', 'C', 'Soort', 'Dag'],
      ['5,1', '6,2', '4,1', 'x', '1'],
      ['4,9', '6,8', '4,6', 'x', '2'],
      ['5,6', '5,9', '4,0', 'y', '1'],
      ['5,8', '7,1', '4,9', 'y', '2'],
      ['6,0', '6,5', '4,4', 'x', '1'],
      ['5,3', '6,0', '4,2', 'y', '2'],
    ])
    const choose: Record<TestKind, number[]> = { ttest: [0, 1], paired: [0, 1], anova: [0, 1, 2], anova2: [0], rmanova: [0, 1, 2], mannwhitney: [0, 1], wilcoxon: [0, 1], kruskal: [0, 1, 2], pearson: [0, 1], spearman: [0, 1], ancova: [0, 1, 2], chisq: [0, 1], fisher: [0, 1], blandaltman: [0, 1], permutation: [0, 1] }
    const counts = make([
      ['Ja', 'Nee'],
      ['12', '5'],
      ['7', '14'],
    ])
    for (const kind of TEST_KINDS) {
      const ds = kind === 'chisq' || kind === 'fisher' ? counts : big
      const t = test(ds, kind, choose[kind], kind === 'anova2' ? { factors: [ds.columns[3]!.id, ds.columns[4]!.id] } : {})
      const w = testSteps(ds, t, 'nl')
      expect(w, kind).not.toBeNull()
      expect(w!.steps.length, kind).toBeGreaterThan(2)
      expect(w!.questions.length, kind).toBeGreaterThan(0)
      expect(w!.p, kind).toBe(runTest(ds, t, 'nl', DUTCH_TEST)!.p)
    }
  })
  it('geen stappen als de toets niet kan', () => {
    expect(testSteps(two, test(two, 'ttest', [0]), 'nl')).toBeNull()
  })
})

describe('antwoord nakijken', () => {
  it('goed afgerond en precies genoeg', () => {
    expect(checkAnswer('2,33', 2.3333)).toBe('right')
    expect(checkAnswer('2.333', 2.3333)).toBe('right')
    expect(checkAnswer('−2,96', -2.9643)).toBe('right')
    expect(checkAnswer('10', 10)).toBe('right')
  })
  it('goed afgerond maar te grof', () => expect(checkAnswer('2', 2.3333)).toBe('precision'))
  it('afgerond op hele getallen bij een groot getal', () => expect(checkAnswer('10', 10.46)).toBe('precision'))
  it('bijna: een afrondfout tussendoor', () => expect(checkAnswer('2,35', 2.3333)).toBe('close'))
  it('fout of geen getal', () => {
    expect(checkAnswer('3,1', 2.3333)).toBe('wrong')
    expect(checkAnswer('abc', 2.3333)).toBe('invalid')
    expect(checkAnswer('', 2.3333)).toBe('invalid')
  })
})
