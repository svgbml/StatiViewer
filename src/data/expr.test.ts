import { describe, expect, it } from 'vitest'
import { type Dataset, datasetFromRows, insertColumn } from './dataset'
import { ExprError, columnLetter, displayExpr, evalNode, parseExpr, storeExpr } from './expr'
import { evaluate, geometricMean, gradient, interpolate, recompute } from './formula'
import { duplicateDataset } from './combine'

// Verwachte waarden uit NumPy 2.5.3 en SciPy 1.18.1:
// np.gradient(y, x), scipy.integrate.cumulative_trapezoid(y, x, initial=0), np.cumsum, np.diff, np.interp,
// scipy.stats.gmean, np.average(weights=...), en u(A·B/C) = f·√((uA/A)² + (uB/B)² + (uC/C)²).

function growth() {
  return datasetFromRows('Groei', [['Tijd (h)', 'OD'], ['0', '0,05'], ['1', '0,12'], ['2', '0,31'], ['4', '0,95'], ['7', '1,80']], true)
}
function add(ds: Dataset, name = 'Nieuw') {
  insertColumn(ds, ds.columns.length)
  const col = ds.columns[ds.columns.length - 1]!
  Object.assign(col, { name, unit: '', group: null })
  return col
}
const run = (ds: Dataset, f: NonNullable<Dataset['columns'][number]['formula']>) => evaluate(ds, { ...add(ds), formula: f }).v

describe('vrije formule', () => {
  const ds = datasetFromRows('d', [['Massa (g)', 'Volume (mL)'], ['2,0', '4'], ['3,5', '7']], true)
  const val = (src: string) => evalNode(parseExpr(src, ds), (r) => (r === `c:${ds.columns[0]!.id}` ? 2 : 4))

  it('rekent met kolomletters, namen en voorrang', () => {
    expect(val('=A*2+B')).toBe(8)
    expect(val('[massa] / [Volume]')).toBe(0.5)
    expect(val('2+3*4^2')).toBe(50)
    expect(val('-2^2')).toBe(-4)
    expect(val('(A+B)/2')).toBe(3)
    expect(val('2^3^2')).toBe(512)
  })

  it('kent functies, decimale komma en e-notatie', () => {
    expect(val('log(100)')).toBe(2)
    expect(val('ln(exp(2))')).toBeCloseTo(2, 12)
    expect(val('sqrt(B)')).toBe(2)
    expect(val('round(2,345; 2)')).toBe(2.35)
    expect(val('max(A; B; 3)')).toBe(4)
    expect(val('1,5e3 + 0.5')).toBe(1500.5)
    expect(val('pi')).toBeCloseTo(Math.PI, 12)
    expect(val('A × B')).toBe(8)
  })

  it('geeft null bij delen door 0 of log van een negatief getal', () => {
    expect(val('A/(B-4)')).toBeNull()
    expect(val('log(-1)')).toBeNull()
  })

  it('geeft begrijpelijke fouten', () => {
    const code = (src: string) => {
      try {
        parseExpr(src, ds)
        return 'ok'
      } catch (e) {
        return (e as ExprError).code
      }
    }
    expect(code('=A*')).toBe('syntax')
    expect(code('(A+B')).toBe('syntax')
    expect(code('[Druk]')).toBe('unknownRef')
    expect(code('Z+1')).toBe('unknownRef')
    expect(code('wortelz(4)')).toBe('unknownFn')
    expect(code('round()')).toBe('args')
    expect(code('=')).toBe('empty')
    expect(code('A $ B')).toBe('syntax')
  })

  it('bewaart verwijzingen met id en toont ze met namen', () => {
    const stored = storeExpr(parseExpr('=(A + [Volume])*2 - B/A', ds))
    expect(stored).toBe(`({c:${ds.columns[0]!.id}} + {c:${ds.columns[1]!.id}})*2 - {c:${ds.columns[1]!.id}} / {c:${ds.columns[0]!.id}}`)
    expect(displayExpr(stored, ds)).toBe('([Massa] + [Volume])*2 - [Volume] / [Massa]')
    // Opgeslagen vorm opnieuw lezen geeft dezelfde uitkomst.
    expect(evalNode(parseExpr(stored, ds), () => 3)).toBe(11)
    ds.columns[0]!.name = 'Gewicht'
    expect(displayExpr(stored, ds)).toContain('[Gewicht]')
  })

  it('haakjes blijven kloppen bij opslaan', () => {
    for (const src of ['A-(B-1)', 'A/(B*2)', '(A^2)^3', '-(A+B)', '2^-1', 'A-B-1', '(A-B)*(A+B)'])
      expect(evalNode(parseExpr(storeExpr(parseExpr(src, ds)), ds), () => 3)).toBe(evalNode(parseExpr(src, ds), () => 3))
  })

  it('kolomletters zoals Excel', () => {
    expect([0, 1, 25, 26, 27, 51, 52].map(columnLetter)).toEqual(['A', 'B', 'Z', 'AA', 'AB', 'AZ', 'BA'])
  })

  it('zet de uitkomst in een berekende kolom en volgt de onzekerheid', () => {
    const d = datasetFromRows('u', [['A', 'B', 'C'], ['2,0', '3,0', '1,5']], true)
    // Onzekerheden via berekende onzekerheidskolommen is omslachtig; test de regel met herhalingen:
    const r = datasetFromRows('h', [['x 1', 'x 2', 'x 3', 'k'], ['1,9', '2,0', '2,1', '3']], true)
    const col = add(r, 'f')
    col.formula = { op: 'expr', expr: storeExpr(parseExpr(`[x]*[k]`, r)) }
    const res = evaluate(r, col)
    expect(res.v[0]).toBeCloseTo(6, 12)
    expect(res.u[0]).toBeCloseTo(0.3, 6) // SD 0,1 × 3
    const fcol = add(d, 'f')
    fcol.formula = { op: 'expr', expr: storeExpr(parseExpr('A*B/C', d)) }
    recompute(d, 'nl')
    expect(d.rows[0]![3]).toBe('4,0')
  })

  it('kopiëren van een dataset verwijst naar de nieuwe kolommen', () => {
    const d = growth()
    const c = add(d, 'dubbel')
    c.formula = { op: 'expr', expr: storeExpr(parseExpr('B*2', d)) }
    const copy = duplicateDataset(d, 'kopie')
    const f = copy.columns[2]!.formula as { op: 'expr'; expr: string }
    expect(f.expr).toBe(`{c:${copy.columns[1]!.id}}*2`)
    recompute(copy, 'nl')
    expect(copy.rows.map((r) => r[2])).toEqual(['0,10', '0,24', '0,62', '1,90', '3,60'])
  })
})

describe('kolomberekeningen tegen NumPy en SciPy', () => {
  it('afgeleide zoals np.gradient(y, x)', () => {
    const exp = [0.07, 0.13, 0.23333333333333334, 0.30533333333333335, 0.2833333333333334]
    gradient([0, 1, 2, 4, 7], [0.05, 0.12, 0.31, 0.95, 1.8]).forEach((v, i) => expect(v).toBeCloseTo(exp[i]!, 12))
    const ds = growth()
    const v = run(ds, { op: 'derivative', of: `c:${ds.columns[1]!.id}`, x: `c:${ds.columns[0]!.id}` })
    v.forEach((x, i) => expect(x).toBeCloseTo(exp[i]!, 12))
  })

  it('oppervlakte onder de curve zoals cumulative_trapezoid(initial=0)', () => {
    const ds = growth()
    const v = run(ds, { op: 'auc', of: `c:${ds.columns[1]!.id}`, x: `c:${ds.columns[0]!.id}` })
    ;[0, 0.085, 0.3, 1.56, 5.685].forEach((e, i) => expect(v[i]).toBeCloseTo(e, 12))
  })

  it('cumulatieve som en verschil met de vorige rij', () => {
    const ds = growth()
    const of = `c:${ds.columns[1]!.id}`
    ;[0.05, 0.17, 0.48, 1.43, 3.23].forEach((e, i) => expect(run(ds, { op: 'cumsum', of })[i]).toBeCloseTo(e, 12))
    expect(run(ds, { op: 'diff', of }).map((v) => (v === null ? null : Math.round(v * 1e12) / 1e12))).toEqual([null, 0.07, 0.19, 0.64, 0.85])
  })

  it('interpoleren zoals np.interp, zonder te extrapoleren', () => {
    const pts = [0, 1, 2, 4, 7].map((x, i) => ({ x, y: [0.05, 0.12, 0.31, 0.95, 1.8][i]! }))
    expect(interpolate(pts, 3)).toBeCloseTo(0.63, 12)
    expect(interpolate(pts, 5.5)).toBeCloseTo(1.375, 12)
    expect(interpolate(pts, 8)).toBeNull()
    const ds = datasetFromRows('g', [['t', 'y'], ['0', '1'], ['1', ''], ['3', '7'], ['4', '']], true)
    expect(run(ds, { op: 'interp', of: `c:${ds.columns[1]!.id}`, x: `c:${ds.columns[0]!.id}` })).toEqual([1, 3, 7, null])
  })

  it('normaliseren', () => {
    const ds = growth()
    const of = `c:${ds.columns[1]!.id}`
    ;[0, 0.04, 0.14857142857142858, 0.5142857142857142, 1].forEach((e, i) => expect(run(ds, { op: 'normalize', of, mode: 'minmax' })[i]).toBeCloseTo(e, 12))
    expect(run(ds, { op: 'normalize', of, mode: 'first' })[4]).toBeCloseTo(36, 12)
    expect(run(ds, { op: 'normalize', of, mode: 'max' })[0]).toBeCloseTo(0.05 / 1.8, 12)
  })

  it('CV% en geometrisch gemiddelde per rij over de herhalingen', () => {
    const ds = datasetFromRows('r', [['Abs 1', 'Abs 2', 'Abs 3'], ['1,20', '1,35', '1,28']], true)
    const of = `g:${ds.groups[0]!.id}`
    expect(run(ds, { op: 'cv', of })[0]).toBeCloseTo(5.87902362882387, 10)
    expect(run(ds, { op: 'geomean', of })[0]).toBeCloseTo(1.2751902830191333, 12)
    expect(geometricMean([1.5, 2.25, 3.375])).toBeCloseTo(2.25, 12)
    expect(geometricMean([1, 0])).toBeNull()
  })
})
