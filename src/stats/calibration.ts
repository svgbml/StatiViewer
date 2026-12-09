import type { TopLevelSpec } from 'vega-lite'
import type { Dataset } from '../data/dataset'
import { type Regression, type SeriesRef, regression, series } from './stats'

/** Een standaardreeks (ijklijn): een lineaire lijn door de standaarden, met LOD en LOQ. */
export interface Calibration {
  fit: Regression
  n: number
  /** Standaardfout van de residuen, s(y/x) = √(SSres / (n − 2)); bij een lijn door de oorsprong n − 1. */
  sy: number | null
  /** Detectiegrens 3,3·σ/a en bepalingsgrens 10·σ/a, met σ = s(y/x). */
  lod: number | null
  loq: number | null
  xRange: [number, number]
  yRange: [number, number]
  xMean: number
  yMean: number
  sxx: number
  /** Per standaard: x, y, de waarde op de lijn en het residu. */
  residuals: { row: number; x: number; y: number; fitted: number; res: number }[]
}

/** Past de lijn op de rijen met zowel een x (concentratie) als een y (signaal). */
export function calibrate(ds: Dataset, xRef: SeriesRef, yRef: SeriesRef, origin = false, range?: [number, number] | null): Calibration | null {
  const xs = series(ds, xRef)
  const ys = series(ds, yRef)
  const rows = xs.flatMap((x, i) => (x !== null && ys[i] !== null && ys[i] !== undefined && (!range || (x >= range[0] && x <= range[1])) ? [i] : []))
  const x = rows.map((i) => xs[i]!)
  const y = rows.map((i) => ys[i]!)
  const fit = regression(x, y, origin)
  if (!fit) return null
  const n = x.length
  const residuals = rows.map((row, k) => {
    const fitted = fit.intercept + fit.slope * x[k]!
    return { row, x: x[k]!, y: y[k]!, fitted, res: y[k]! - fitted }
  })
  const ss = residuals.reduce((a, r) => a + r.res ** 2, 0)
  const dof = n - (origin ? 1 : 2)
  const sy = dof > 0 ? Math.sqrt(ss / dof) : null
  const xMean = x.reduce((a, b) => a + b, 0) / n
  const yMean = y.reduce((a, b) => a + b, 0) / n
  const sxx = origin ? x.reduce((a, v) => a + v * v, 0) : x.reduce((a, v) => a + (v - xMean) ** 2, 0)
  const slope = Math.abs(fit.slope)
  return {
    fit,
    n,
    sy,
    lod: sy === null || slope === 0 ? null : (3.3 * sy) / slope,
    loq: sy === null || slope === 0 ? null : (10 * sy) / slope,
    xRange: [Math.min(...x), Math.max(...x)],
    yRange: [Math.min(...y), Math.max(...y)],
    xMean,
    yMean,
    sxx,
    residuals,
  }
}

/**
 * Rekent een gemeten signaal terug naar een concentratie, met de standaardfout daarvan
 * (Miller & Miller): s(x₀) = s(y/x)/a · √(1/m + 1/n + (y₀ − ȳ)² / (a²·Sxx)), met m het aantal herhalingen van het monster.
 */
export function backCalculate(c: Calibration, y0: number, m = 1) {
  const a = c.fit.slope
  if (a === 0) return null
  const x = (y0 - c.fit.intercept) / a
  const se =
    c.sy === null
      ? null
      : c.fit.throughOrigin
        ? (c.sy / Math.abs(a)) * Math.sqrt(1 / m + y0 ** 2 / (a ** 2 * c.sxx))
        : (c.sy / Math.abs(a)) * Math.sqrt(1 / m + 1 / c.n + (y0 - c.yMean) ** 2 / (a ** 2 * c.sxx))
  // Buiten het gemeten bereik van de standaarden is niet bekend of de lijn nog recht is.
  const eps = 1e-9 * Math.max(1, Math.abs(c.xRange[1]))
  const outside = x < c.xRange[0] - eps || x > c.xRange[1] + eps
  const belowLoq = c.loq !== null && x < c.loq
  return { x, se, outside, belowLoq }
}

/** Rijen met een signaal maar zonder concentratie: de onbekende monsters. */
export function unknownRows(ds: Dataset, xRef: SeriesRef, yRef: SeriesRef) {
  const xs = series(ds, xRef)
  const ys = series(ds, yRef)
  return ys.flatMap((y, i) => (y !== null && xs[i] === null ? [i] : []))
}

/** Een residuenplot: residu tegen concentratie, met een lijn op nul. */
export function residualSpec(c: Calibration, xTitle: string, yTitle: string): TopLevelSpec {
  return {
    $schema: 'https://vega.github.io/schema/vega-lite/v6.json',
    width: 360,
    height: 160,
    config: { font: 'Figtree Variable, Figtree, Arial, sans-serif', view: { stroke: null }, axis: { gridColor: '#E5E7EB', labelColor: '#374151', titleColor: '#111827', titleFontWeight: 500 } },
    layer: [
      { data: { values: [{ y: 0 }] }, mark: { type: 'rule', color: '#9CA3AF', strokeDash: [4, 3] }, encoding: { y: { field: 'y', type: 'quantitative' } } },
      {
        data: { values: c.residuals.map((r) => ({ x: r.x, res: r.res })) },
        mark: { type: 'point', filled: true, size: 50, color: '#0F766E', opacity: 1 },
        encoding: { x: { field: 'x', type: 'quantitative', title: xTitle }, y: { field: 'res', type: 'quantitative', title: yTitle } },
      },
    ],
  } as TopLevelSpec
}
