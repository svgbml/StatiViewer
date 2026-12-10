import { describe, expect, it } from 'vitest'
import { reactive } from 'vue'
import { calcView, censoredValue, checkDataset, limitsOf, original, parseCensored } from './checks'
import { type Dataset, datasetFromRows, setExcluded } from './dataset'
import { groupValues } from '../stats/stats'

const bradford = (cell = '1,146') =>
  datasetFromRows(
    'Bradford',
    [
      ['BSA (µg/ml)', 'A595 1 (AU)', 'A595 2 (AU)', 'A595 3 (AU)'],
      ['1000', '1,170', '1,158', cell],
      ['900', '1,099', '1,123', '1,114'],
      ['800', '1,053', '1,067', '1,074'],
    ],
    true,
  )
const kinds = (ds: Dataset) => checkDataset(ds).map((c) => c.kind)

describe('vergeten of verschoven komma (111)', () => {
  it('vindt een herhaling die 1000 keer zo groot is, met de verbetering in dezelfde schrijfwijze', () => {
    const [c] = checkDataset(bradford('1146'))
    expect(c).toMatchObject({ kind: 'decimal', row: 0, column: 3, factor: 1000, among: 'replicates', fix: '1,146' })
  })

  it('vindt ook een waarde die 100 keer te klein is', () => {
    const [c] = checkDataset(bradford('0,01146'))
    expect(c).toMatchObject({ kind: 'decimal', factor: 0.01, fix: '1,146' })
  })

  it('vergelijkt een kolom zonder herhalingen met de buren', () => {
    const ds = datasetFromRows('pH', [['Monster', 'pH'], ['a', '7,1'], ['b', '7,3'], ['c', '72'], ['d', '7,0'], ['e', '7,2']], true)
    const c = checkDataset(ds).find((x) => x.kind === 'decimal')
    expect(c).toMatchObject({ row: 2, column: 1, factor: 10, among: 'neighbours', fix: '7,2' })
  })

  it('laat een verdunningsreeks en een groeicurve met rust', () => {
    expect(kinds(datasetFromRows('v', [['Verdunning', 'Kolonies'], ['1', '3000'], ['10', '300'], ['100', '30'], ['1000', '3']], true))).not.toContain('decimal')
    expect(kinds(datasetFromRows('g', [['Tijd (h)', 'OD600'], ['0', '0,05'], ['1', '0,1'], ['2', '0,2'], ['3', '0,4'], ['4', '0,8']], true))).not.toContain('decimal')
  })

  it('negeert een weggeklikte controle', () => {
    const ds = bradford('1146')
    ds.ignoredChecks = [checkDataset(ds)[0]!.key]
    expect(checkDataset(ds)).toEqual([])
  })
})

describe('eenheden (112)', () => {
  it('ziet een eenheid in de cel en stelt het getal zonder eenheid voor', () => {
    const ds = datasetFromRows('c', [['Monster', 'c (mg/L)'], ['a', '5,2'], ['b', '4,8 mg/L'], ['c', '5,0']], true)
    expect(checkDataset(ds).find((c) => c.kind === 'unitInCell')).toMatchObject({ row: 1, column: 1, unit: 'mg/L', fix: '4,8', converted: false })
  })

  it('rekent een andere concentratie-eenheid om', () => {
    const ds = datasetFromRows('c', [['Monster', 'c (mg/L)'], ['a', '5,2'], ['b', '4800 µg/l'], ['c', '5,0']], true)
    expect(checkDataset(ds).find((c) => c.kind === 'unitInCell')).toMatchObject({ unit: 'µg/l', fix: '4,8', converted: true })
  })

  it('waarschuwt als herhalingen verschillende eenheden hebben', () => {
    const ds = datasetFromRows('a', [['c (mg/L)', 'Abs 1 (AU)', 'Abs 2 (mAU)'], ['1', '0,1', '100']], true)
    ds.groups = [{ id: 'g', name: 'Abs' }]
    ds.columns[1]!.group = ds.columns[2]!.group = 'g'
    const c = checkDataset(ds).find((x) => x.kind === 'unitMix')
    expect(c).toMatchObject({ units: ['AU', 'mAU'] })
  })
})

describe('grenzen (113)', () => {
  it('geeft een pH buiten 0 tot 14 een waarschuwing, zonder iets te weigeren', () => {
    const ds = datasetFromRows('p', [['Monster', 'pH'], ['zuur', '-0,4'], ['gewoon', '7'], ['loog', '14,2']], true)
    const c = checkDataset(ds).filter((x) => x.kind === 'limit')
    expect(c.map((x) => 'row' in x && x.row)).toEqual([0, 2])
    expect(ds.rows[0]![1]).toBe('-0,4')
  })

  it('gebruikt eigen grenzen in plaats van de standaard', () => {
    const ds = datasetFromRows('p', [['Monster', 'pH'], ['a', '-0,4'], ['b', '7']], true)
    ds.columns[1]!.limits = { min: -1, max: 6 }
    expect(limitsOf(ds.columns[1]!)).toEqual({ min: -1, max: 6, custom: true })
    expect(checkDataset(ds).filter((x) => x.kind === 'limit').map((x) => 'row' in x && x.row)).toEqual([1])
  })

  it('heeft geen grenzen voor een absorbantie (die mag na blanco-aftrek negatief zijn)', () => {
    expect(limitsOf(bradford().columns[1]!)).toEqual({ min: null, max: null, custom: false })
  })
})

describe('onder de detectiegrens (114)', () => {
  it('leest <0,05, < LOD, <LOQ en n.d.', () => {
    const col = { lod: 0.02, loq: 0.06 }
    expect(parseCensored('<0,05')).toEqual({ bound: 0.05, word: null })
    expect(parseCensored('< LOD', col)).toEqual({ bound: 0.02, word: 'lod' })
    expect(parseCensored('<LOQ', col)).toEqual({ bound: 0.06, word: 'loq' })
    expect(parseCensored('n.d.', col)).toEqual({ bound: 0.02, word: 'lod' })
    expect(parseCensored('<LOD')).toEqual({ bound: null, word: 'lod' })
    expect(parseCensored('<a')).toBeNull()
    expect(parseCensored('0,05')).toBeNull()
  })

  it('rekent met de gekozen waarde', () => {
    const col = datasetFromRows('x', [['c (mg/L)'], ['1']], true).columns[0]!
    expect(censoredValue('<0,08', col, 'omit')).toBeNull()
    expect(censoredValue('<0,08', col, 'half')).toBeCloseTo(0.04)
    expect(censoredValue('<0,08', col, 'sqrt2')).toBeCloseTo(0.08 / Math.SQRT2)
    expect(censoredValue('<0,08', col, 'lod')).toBeCloseTo(0.08)
    expect(censoredValue('<0,08', col, 'zero')).toBe(0)
  })

  it('telt per kolom hoeveel waarden onder de grens liggen', () => {
    const ds = datasetFromRows('n', [['Monster', 'Nitraat (mg/L)'], ['a', '<0,05'], ['b', '1,2'], ['c', '<LOD']], true)
    expect(checkDataset(ds).find((c) => c.kind === 'censored')).toMatchObject({ column: 1, n: 2, unknown: 1 })
  })

  it('de rekenweergave vult de waarde in, laat de dataset zelf ongemoeid en volgt wijzigingen', () => {
    const ds = reactive(datasetFromRows('n', [['Meting 1', 'Meting 2', 'Meting 3'], ['<0,08', '0,10', '0,12']], true)) as Dataset
    expect(calcView(ds)).toBe(original(ds))
    ds.censored = 'half'
    const view = calcView(ds)
    expect(groupValues(view, ds.groups[0]!.id)).toEqual([0.04, 0.1, 0.12])
    expect(ds.rows[0]![0]).toBe('<0,08')
    ds.rows[0]![1] = '0,20'
    expect(groupValues(view, ds.groups[0]!.id)).toEqual([0.04, 0.2, 0.12])
    view.showStats = true
    expect(ds.showStats).toBe(true)
    setExcluded(original(view).rows[0]!, 2, true)
    expect(groupValues(view, ds.groups[0]!.id)).toEqual([0.04, 0.2])
  })
})
