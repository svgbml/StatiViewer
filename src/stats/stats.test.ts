import { describe as groep, expect, it } from 'vitest'
import { datasetFromRows } from '../data/dataset'
import { describe, inverse, pairs, regression, rowStats, series } from './stats'

/** Referentiewaarden uit SciPy 1.18 / NumPy 2.5 (ddof=1, linregress). */
const REF = {
  oneven: { values: [4.2, 5.1, 3.9, 6.0, 5.5], n: 5, mean: 4.94, sd: 0.8792041856133307, sem: 0.39319206502674997, median: 5.1, min: 3.9, max: 6.0 },
  even: { values: [12, 15, 11, 18, 14, 13], n: 6, mean: 13.833333333333334, sd: 2.48327740429189, sem: 1.0137937550497034, median: 13.5, min: 11, max: 18 },
  groot: { values: [1e6 + 0.1, 1e6 + 0.2, 1e6 + 0.3], n: 3, mean: 1000000.2, sd: 0.1000000000349246, sem: 0.057735026939126306, median: 1000000.2, min: 1e6 + 0.1, max: 1e6 + 0.3 },
  negatief: { values: [-0.5, 0.25, -1.75, 2.0], n: 4, mean: 0, sd: 1.567907310185565, sem: 0.7839536550927825, median: -0.125, min: -1.75, max: 2 },
}

const REG = {
  ijklijn: {
    x: [0, 2, 4, 6, 8, 10],
    y: [0.002, 0.101, 0.199, 0.302, 0.401, 0.501],
    slope: 0.04997142857142858, intercept: 0.00114285714285714, r2: 0.9999660031283664,
    slopeSe: 0.00014568627181610336, interceptSe: 0.0008821741849023375,
    originSlope: 0.05012727272727272, originR2: 0.9999847391814282,
  },
  ruis: {
    x: [1, 2, 3, 4, 5, 6, 7, 8],
    y: [2.1, 3.9, 6.2, 7.8, 10.1, 12.2, 13.8, 16.1],
    slope: 1.9976190476190478, intercept: 0.0357142857142847, r2: 0.9988392866011386,
    slopeSe: 0.02780044426688687, interceptSe: 0.14038536208104183,
    originSlope: 2.003921568627451, originR2: 0.9997597476872125,
  },
}

function close(actual: number | null | undefined, expected: number) {
  expect(actual).not.toBeNull()
  expect(Math.abs(actual! - expected)).toBeLessThanOrEqual(1e-9 * Math.max(1, Math.abs(expected)))
}

groep('beschrijvende statistiek', () => {
  it.each(Object.entries(REF))('%s klopt met SciPy', (_, ref) => {
    const d = describe(ref.values)
    expect(d.n).toBe(ref.n)
    for (const k of ['mean', 'sd', 'sem', 'median', 'min', 'max'] as const) close(d[k], ref[k])
  })

  it('geeft geen SD bij één waarde en niets zonder waarden', () => {
    expect(describe([3])).toMatchObject({ n: 1, mean: 3, sd: null, sem: null, median: 3 })
    expect(describe([])).toEqual({ n: 0, mean: null, sd: null, sem: null, median: null, min: null, max: null })
  })
})

groep('lineaire regressie', () => {
  it.each(Object.entries(REG))('%s met vrij snijpunt klopt met SciPy', (_, ref) => {
    const r = regression(ref.x, ref.y)!
    expect(r.n).toBe(ref.x.length)
    close(r.slope, ref.slope)
    close(r.intercept, ref.intercept)
    close(r.r2, ref.r2)
    close(r.slopeSe, ref.slopeSe)
    close(r.interceptSe, ref.interceptSe)
  })

  it.each(Object.entries(REG))('%s door de oorsprong klopt met NumPy (R² zoals Excel)', (_, ref) => {
    const r = regression(ref.x, ref.y, true)!
    close(r.slope, ref.originSlope)
    expect(r.intercept).toBe(0)
    close(r.r2, ref.originR2)
  })

  it('kan niet rekenen met minder dan twee punten of zonder spreiding in x', () => {
    expect(regression([1], [2])).toBeNull()
    expect(regression([2, 2, 2], [1, 2, 3])).toBeNull()
  })

  it('rekent een onbekende x terug uit de lijn', () => {
    const r = regression(REG.ijklijn.x, REG.ijklijn.y)!
    close(inverse(r, 0.25), (0.25 - REG.ijklijn.intercept) / REG.ijklijn.slope)
    close(inverse(regression(REG.ijklijn.x, REG.ijklijn.y, true)!, 0.25), 0.25 / REG.ijklijn.originSlope)
  })
})

groep('statistiek uit een dataset', () => {
  const ds = datasetFromRows(
    'IJklijn',
    [
      ['Conc (mg/L)', 'Meting 1', 'Meting 2', 'Meting 3'],
      ['0', '0,002', '0,004', '0,001'],
      ['2', '0,101', '', '0,104'],
      ['4', 'fout', '', '0,195'],
      ['', '', '', ''],
      ['x', '0,3', '0,3', '0,3'],
    ],
    true,
  )
  const groepId = ds.groups[0]!.id

  it('rekent per rij over de herhalingen en slaat lege en foute cellen over', () => {
    const rijen = rowStats(ds, groepId)
    close(rijen[0]!.mean, (0.002 + 0.004 + 0.001) / 3)
    expect(rijen[0]!.n).toBe(3)
    close(rijen[1]!.mean, 0.1025)
    expect(rijen[1]!.n).toBe(2)
    expect(rijen[2]).toMatchObject({ n: 1, mean: 0.195, sd: null })
    expect(rijen[3]).toMatchObject({ n: 0, mean: null })
  })

  it('geeft per rij de waarde van een kolom of het gemiddelde van een groep', () => {
    expect(series(ds, { column: 0 })).toEqual([0, 2, 4, null, null])
    expect(series(ds, { group: groepId })[2]).toBe(0.195)
  })

  it('neemt voor regressie alleen rijen met een x én een y', () => {
    const p = pairs(ds, { column: 0 }, { group: groepId })
    expect(p.x).toEqual([0, 2, 4])
    expect(p.y).toHaveLength(3)
  })
})
