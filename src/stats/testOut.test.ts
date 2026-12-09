import { describe, expect, it } from 'vitest'
import { datasetFromRows } from '../data/dataset'
import { DUTCH_TEST, formatP, newTest, runTest } from './testOut'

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
