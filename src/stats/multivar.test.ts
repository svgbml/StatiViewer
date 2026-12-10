import { describe, expect, it } from 'vitest'
import { corrMatrix, cutTree, dendrogram, hclust, mixedModel, pca, suggestK } from './multivar'

// Verwachte waarden uit NumPy (eigh), SciPy (linkage, pearsonr) en statsmodels (MixedLM, REML); scratch: ref047.py.
const X = [
  [5.1, 3.5, 1.4, 0.2], [4.9, 3.0, 1.4, 0.2], [4.7, 3.2, 1.3, 0.2], [7.0, 3.2, 4.7, 1.4], [6.4, 3.2, 4.5, 1.5],
  [6.9, 3.1, 4.9, 1.5], [6.3, 3.3, 6.0, 2.5], [5.8, 2.7, 5.1, 1.9], [7.1, 3.0, 5.9, 2.1], [5.0, 3.6, 1.4, 0.2],
]

describe('PCA zoals prcomp(scale. = TRUE)', () => {
  it('eigenwaarden, ladingen en scores', () => {
    const r = pca(X)!
    ;[3.03469751, 0.77620339, 0.18835681, 0.00074228].forEach((v, i) => expect(r.eigenvalues[i]).toBeCloseTo(v, 7))
    ;[0.51495999, -0.32807548, 0.56784272, 0.55203019].forEach((v, i) => expect(r.loadings[0]![i]).toBeCloseTo(v, 7))
    ;[-2.09050147, -1.56259883, -1.95520545].forEach((v, i) => expect(r.scores[i]![0]).toBeCloseTo(v, 7))
    expect(r.cumulative[3]).toBeCloseTo(1, 12)
  })
})

describe('clusteranalyse zoals scipy linkage', () => {
  it('Ward en gemiddelde koppeling', () => {
    const w = hclust(X, 'ward')!
    ;[0.40288823, 0.42965574, 0.73492971, 0.80729327, 1.44851687, 1.79163504, 2.50167901, 2.64883449, 7.20266295].forEach((v, i) => expect(w.merges[i]!.height).toBeCloseTo(v, 7))
    // scipy fcluster(…, 3, 'maxclust') = [1 1 1 2 2 2 2 3 2 1]: dezelfde indeling, nummers op volgorde van voorkomen.
    expect(cutTree(w, 3)).toEqual([1, 1, 1, 2, 2, 2, 2, 3, 2, 1])
    expect(suggestK(w)).toBe(2)
    const a = hclust(X, 'average')!
    ;[0.40288823, 0.42965574, 0.67155105, 0.80729327, 1.21526596, 1.5334735, 1.77953222, 2.18004474, 3.53811881].forEach((v, i) => expect(a.merges[i]!.height).toBeCloseTo(v, 7))
    const d = dendrogram(w)
    expect(d.order).toHaveLength(10)
    expect(d.segments).toHaveLength(27)
  })
})

it('correlatiematrix zoals pearsonr', () => {
  const m = corrMatrix([X.map((r) => r[0]!), X.map((r) => r[2]!)])
  expect(m[0]![1]!.r).toBeCloseTo(0.8895712029877549, 12)
  expect(m[0]![1]!.p).toBeCloseTo(0.0005682816420183354, 10)
  expect(m[1]![0]!.r).toBe(m[0]![1]!.r)
})

describe('gemengd model zoals statsmodels MixedLM (REML)', () => {
  const y = [3.608, 3.489, 4.884, 5.486, 2.409, 3.257, 3.696, 4.854, 2.727, 4.365, 4.545, 5.229, 3.344, 4.066, 4.789, 5.722, 2.396, 3.052, 4.092, 4.66]
  const x = [1, 2, 3, 4, 1, 2, 3, 4, 1, 2, 3, 4, 1, 2, 3, 4, 1, 2, 3, 4]
  const day = x.map((_, i) => `d${Math.floor(i / 4) + 1}`)
  it('willekeurig intercept per dag', () => {
    const r = mixedModel(y, x.map((v) => [v]), day, ['x'], 'Intercept')!
    expect(r.coefficients[0]!.estimate).toBeCloseTo(2.1246, 4)
    expect(r.coefficients[1]!.estimate).toBeCloseTo(0.76356, 5)
    expect(r.coefficients[0]!.se).toBeCloseTo(0.24058366, 4)
    expect(r.coefficients[1]!.se).toBeCloseTo(0.05290089, 5)
    expect(r.groupVar).toBeCloseTo(0.18445857, 4)
    expect(r.residualVar).toBeCloseTo(0.06996261, 5)
    expect(r.reml).toBeCloseTo(-9.602748, 3)
  })
  it('geen spreiding tussen de dagen: σ²_b = 0, zoals statsmodels', () => {
    const r = mixedModel(y, y.map(() => []), day, [], 'Intercept')!
    expect(r.coefficients[0]!.estimate).toBeCloseTo(4.0335, 10)
    expect(r.groupVar).toBe(0)
    expect(r.residualVar).toBeCloseTo(0.98875552, 7)
  })
})

describe('in de modelkaart', async () => {
  const { datasetFromRows } = await import('../data/dataset')
  const { runModel, defaultModel, clusterColumn } = await import('./modelOut')
  const { compile } = await import('vega-lite')
  const ds = datasetFromRows('Planten', [['Plant', 'A', 'B', 'C', 'D', 'Dag'], ...X.map((r, i) => [`P${i + 1}`, ...r.map((v) => String(v).replace('.', ',')), `d${(i % 3) + 1}`])], true)
  const ref = (i: number) => `c:${ds.columns[i]!.id}`
  const t = (k: string, v?: Record<string, unknown>) => `${k}${v ? JSON.stringify(v) : ''}`
  for (const kind of ['pca', 'cluster', 'corrmatrix', 'scattermatrix', 'mixed'] as const)
    it(`${kind}: tabel of grafiek, en de grafiek compileert`, () => {
      const m = { ...defaultModel(), kind, xs: kind === 'mixed' ? [ref(1)] : [1, 2, 3, 4].map(ref), y: kind === 'mixed' ? ref(3) : null, group: kind === 'mixed' ? ref(5) : null }
      const r = runModel(ds, m, 'nl', t)!
      expect(r, kind).not.toBeNull()
      expect(r.table.rows.length || r.plot).toBeTruthy()
      if (r.plot) expect(() => compile(r.plot as never)).not.toThrow()
    })
  it('clusters als kolom', () => {
    const lab = clusterColumn(ds, { ...defaultModel(), kind: 'cluster', xs: [1, 2, 3, 4].map(ref), clusters: 3 })!
    expect(lab).toEqual(['1', '1', '1', '2', '2', '2', '2', '3', '2', '1'])
  })
})
