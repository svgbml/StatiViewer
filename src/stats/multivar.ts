import { jStat } from './dist'

/**
 * Veel variabelen (v0.47.0, ADR 0039): PCA, hiërarchische clusteranalyse, een correlatiematrix en een
 * lineair gemengd model met een willekeurig intercept.
 */

const sum = (v: number[]) => v.reduce((a, b) => a + b, 0)
const mean = (v: number[]) => sum(v) / v.length

/** Eigenwaarden en -vectoren van een symmetrische matrix (Jacobi), van groot naar klein. Vectoren als kolommen. */
export function symmetricEigen(A: number[][]) {
  const n = A.length
  const a = A.map((r) => [...r])
  const v = A.map((_, i) => A.map((_, j): number => (i === j ? 1 : 0)))
  for (let sweep = 0; sweep < 100; sweep++) {
    let off = 0
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) off += a[i]![j]! ** 2
    if (off < 1e-30) break
    for (let p = 0; p < n; p++)
      for (let q = p + 1; q < n; q++) {
        if (Math.abs(a[p]![q]!) < 1e-300) continue
        const theta = (a[q]![q]! - a[p]![p]!) / (2 * a[p]![q]!)
        const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1))
        const c = 1 / Math.sqrt(t * t + 1)
        const s = t * c
        for (let k = 0; k < n; k++) {
          const akp = a[k]![p]!
          const akq = a[k]![q]!
          a[k]![p] = c * akp - s * akq
          a[k]![q] = s * akp + c * akq
        }
        for (let k = 0; k < n; k++) {
          const apk = a[p]![k]!
          const aqk = a[q]![k]!
          a[p]![k] = c * apk - s * aqk
          a[q]![k] = s * apk + c * aqk
        }
        for (let k = 0; k < n; k++) {
          const vkp = v[k]![p]!
          const vkq = v[k]![q]!
          v[k]![p] = c * vkp - s * vkq
          v[k]![q] = s * vkp + c * vkq
        }
      }
  }
  const order = a.map((r, i) => ({ i, l: r[i]! })).sort((x, y) => y.l - x.l)
  return { values: order.map((o) => o.l), vectors: order.map((o) => v.map((r) => r[o.i]!)) }
}

/** Kolommen standaardiseren (n − 1), zoals R `scale()`. Null als een kolom geen spreiding heeft. */
function standardize(X: number[][]) {
  const p = X[0]!.length
  const n = X.length
  const m = Array.from({ length: p }, (_, j) => mean(X.map((r) => r[j]!)))
  const s = m.map((mj, j) => Math.sqrt(sum(X.map((r) => (r[j]! - mj) ** 2)) / (n - 1)))
  if (s.some((v) => !(v > 0))) return null
  return X.map((r) => r.map((x, j) => (x - m[j]!) / s[j]!))
}

/**
 * PCA op gestandaardiseerde variabelen (de correlatiematrix), zoals R `prcomp(scale. = TRUE)`.
 * Het teken van een component is vrij; hier is de grootste lading steeds positief.
 */
export function pca(X: number[][]) {
  const n = X.length
  const p = X[0]?.length ?? 0
  if (n < 3 || p < 2) return null
  const Z = standardize(X)
  if (!Z) return null
  const R = Array.from({ length: p }, (_, i) => Array.from({ length: p }, (_, j) => sum(Z.map((r) => r[i]! * r[j]!)) / (n - 1)))
  const { values, vectors } = symmetricEigen(R)
  const k = Math.min(p, n - 1)
  const loadings = vectors.slice(0, k).map((vec) => {
    const big = vec.reduce((b, x) => (Math.abs(x) > Math.abs(b) ? x : b), 0)
    return big < 0 ? vec.map((x) => -x) : vec
  })
  const eig = values.slice(0, k).map((v) => Math.max(0, v))
  const total = sum(values.map((v) => Math.max(0, v)))
  const explained = eig.map((v) => v / total)
  const scores = Z.map((r) => loadings.map((vec) => sum(vec.map((x, j) => x * r[j]!))))
  return { eigenvalues: eig, explained, cumulative: explained.map((_, i) => sum(explained.slice(0, i + 1))), loadings, scores, n, p }
}

export type Linkage = 'ward' | 'average' | 'complete'

/**
 * Hiërarchische clusteranalyse op gestandaardiseerde variabelen met Euclidische afstanden, zoals
 * R `hclust(dist(scale(X)), 'ward.D2')` of scipy `linkage(…, 'ward')`. Lance-Williams voor de nieuwe afstanden.
 */
export function hclust(X: number[][], linkage: Linkage = 'ward') {
  const n = X.length
  if (n < 3 || !X[0]?.length) return null
  const Z = standardize(X)
  if (!Z) return null
  const d = (a: number[], b: number[]) => Math.sqrt(sum(a.map((x, j) => (x - b[j]!) ** 2)))
  // Ward werkt met kwadraten van afstanden.
  const D = new Map<string, number>()
  const key = (i: number, j: number) => (i < j ? `${i},${j}` : `${j},${i}`)
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) D.set(key(i, j), linkage === 'ward' ? d(Z[i]!, Z[j]!) ** 2 : d(Z[i]!, Z[j]!))
  const size = new Map<number, number>()
  const members = new Map<number, number[]>()
  for (let i = 0; i < n; i++) {
    size.set(i, 1)
    members.set(i, [i])
  }
  const active = new Set(Array.from({ length: n }, (_, i) => i))
  const merges: { a: number; b: number; height: number; size: number }[] = []
  let next = n
  while (active.size > 1) {
    let best = { a: -1, b: -1, v: Infinity }
    const ids = [...active]
    for (let x = 0; x < ids.length; x++)
      for (let y = x + 1; y < ids.length; y++) {
        const v = D.get(key(ids[x]!, ids[y]!))!
        if (v < best.v - 1e-12) best = { a: ids[x]!, b: ids[y]!, v }
      }
    const { a, b } = best
    const na = size.get(a)!
    const nb = size.get(b)!
    for (const c of active) {
      if (c === a || c === b) continue
      const nc = size.get(c)!
      const dac = D.get(key(a, c))!
      const dbc = D.get(key(b, c))!
      const dab = best.v
      const v =
        linkage === 'ward'
          ? ((na + nc) * dac + (nb + nc) * dbc - nc * dab) / (na + nb + nc)
          : linkage === 'average'
            ? (na * dac + nb * dbc) / (na + nb)
            : Math.max(dac, dbc)
      D.set(key(next, c), v)
    }
    active.delete(a)
    active.delete(b)
    active.add(next)
    size.set(next, na + nb)
    members.set(next, [...members.get(a)!, ...members.get(b)!])
    merges.push({ a, b, height: linkage === 'ward' ? Math.sqrt(Math.max(0, best.v)) : best.v, size: na + nb })
    next++
  }
  return { merges, n, members }
}

/** De clusters na het knippen in k groepen: per rij een clusternummer (1, 2, …) in volgorde van voorkomen. */
export function cutTree(tree: NonNullable<ReturnType<typeof hclust>>, k: number) {
  const { n, merges, members } = tree
  const roots = new Set(Array.from({ length: n }, (_, i) => i))
  for (let m = 0; m < n - k; m++) {
    roots.delete(merges[m]!.a)
    roots.delete(merges[m]!.b)
    roots.add(n + m)
  }
  const label = new Array<number>(n).fill(0)
  let c = 0
  const seen = new Map<number, number>()
  for (let i = 0; i < n; i++) {
    const root = [...roots].find((r) => members.get(r)!.includes(i))!
    if (!seen.has(root)) seen.set(root, ++c)
    label[i] = seen.get(root)!
  }
  return label
}

/** Een aantal clusters (2 tot 6) bij de grootste sprong in de hoogte van de samenvoegingen. */
export function suggestK(tree: NonNullable<ReturnType<typeof hclust>>) {
  const h = tree.merges.map((m) => m.height)
  const n = tree.n
  let best = { k: 2, jump: -Infinity }
  for (let k = 2; k <= Math.min(6, n - 1); k++) {
    // Van k naar k − 1 clusters: samenvoeging n − k.
    const jump = h[n - k]! - h[n - k - 1]!
    if (jump > best.jump) best = { k, jump }
  }
  return best.k
}

/** Coördinaten voor een dendrogram: bladeren op x = 0, 1, …; elke samenvoeging een ⊓-vorm. */
export function dendrogram(tree: NonNullable<ReturnType<typeof hclust>>) {
  const { n, merges } = tree
  const order: number[] = []
  const walk = (id: number) => {
    if (id < n) order.push(id)
    else {
      walk(merges[id - n]!.a)
      walk(merges[id - n]!.b)
    }
  }
  walk(n + merges.length - 1)
  const pos = new Map<number, { x: number; y: number }>()
  order.forEach((leaf, i) => pos.set(leaf, { x: i, y: 0 }))
  const segments: { x: number; y: number; x2: number; y2: number }[] = []
  merges.forEach((m, i) => {
    const a = pos.get(m.a)!
    const b = pos.get(m.b)!
    segments.push({ x: a.x, y: a.y, x2: a.x, y2: m.height }, { x: b.x, y: b.y, x2: b.x, y2: m.height }, { x: a.x, y: m.height, x2: b.x, y2: m.height })
    pos.set(n + i, { x: (a.x + b.x) / 2, y: m.height })
  })
  return { order, segments }
}

/** Pearson-correlaties tussen alle paren kolommen, op de rijen waar beide een getal hebben. */
export function corrMatrix(cols: (number | null)[][]) {
  const k = cols.length
  const out: { r: number; p: number; n: number }[][] = []
  for (let i = 0; i < k; i++) {
    out.push([])
    for (let j = 0; j < k; j++) {
      const pairs = cols[i]!.flatMap((x, r) => (x !== null && cols[j]![r] !== null && cols[j]![r] !== undefined ? [[x, cols[j]![r]!]] : []))
      const n = pairs.length
      if (i === j) {
        out[i]!.push({ r: 1, p: 0, n })
        continue
      }
      const mx = mean(pairs.map((q) => q[0]!))
      const my = mean(pairs.map((q) => q[1]!))
      const sxy = sum(pairs.map((q) => (q[0]! - mx) * (q[1]! - my)))
      const sxx = sum(pairs.map((q) => (q[0]! - mx) ** 2))
      const syy = sum(pairs.map((q) => (q[1]! - my) ** 2))
      const r = n >= 3 && sxx > 0 && syy > 0 ? Math.max(-1, Math.min(1, sxy / Math.sqrt(sxx * syy))) : NaN
      const t = r * Math.sqrt((n - 2) / Math.max(1e-300, 1 - r * r))
      const p = Number.isFinite(r) ? (Math.abs(r) === 1 ? 0 : 2 * (1 - jStat.studentt.cdf(Math.abs(t), n - 2))) : NaN
      out[i]!.push({ r, p, n })
    }
  }
  return out
}

// ---- Lineair gemengd model ----

function solve(A: number[][], b: number[]) {
  const n = b.length
  const M = A.map((r, i) => [...r, b[i]!])
  for (let c = 0; c < n; c++) {
    let p = c
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r]![c]!) > Math.abs(M[p]![c]!)) p = r
    ;[M[c], M[p]] = [M[p]!, M[c]!]
    if (Math.abs(M[c]![c]!) < 1e-14) return null
    for (let r = 0; r < n; r++) {
      if (r === c) continue
      const k = M[r]![c]! / M[c]![c]!
      for (let j = c; j <= n; j++) M[r]![j]! -= k * M[c]![j]!
    }
  }
  return M.map((r, i) => r[n]! / r[i]!)
}
function inverse(A: number[][]) {
  const n = A.length
  const cols = A.map((_, j) => solve(A, A.map((_, i) => (i === j ? 1 : 0))))
  return cols.some((c) => !c) ? null : Array.from({ length: n }, (_, i) => cols.map((c) => c![i]!))
}
function logDet(A: number[][]) {
  const n = A.length
  const M = A.map((r) => [...r])
  let ld = 0
  for (let c = 0; c < n; c++) {
    let p = c
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r]![c]!) > Math.abs(M[p]![c]!)) p = r
    ;[M[c], M[p]] = [M[p]!, M[c]!]
    if (!(Math.abs(M[c]![c]!) > 0)) return -Infinity
    ld += Math.log(Math.abs(M[c]![c]!))
    for (let r = c + 1; r < n; r++) {
      const k = M[r]![c]! / M[c]![c]!
      for (let j = c; j < n; j++) M[r]![j]! -= k * M[c]![j]!
    }
  }
  return ld
}

/**
 * Lineair gemengd model y = Xβ + b_groep + ε met een willekeurig intercept per groep, geschat met REML
 * (zoals R `lmer(y ~ x + (1|groep))` en statsmodels MixedLM). Voor één θ = σ²_b / σ² is alles exact; θ zelf
 * volgt uit het maximum van de REML-likelihood.
 */
export function mixedModel(y: number[], X: number[][], group: string[], names: string[], intercept: string) {
  const N = y.length
  const levels = [...new Set(group)]
  const p = (X[0]?.length ?? 0) + 1
  if (levels.length < 2 || N < p + 2) return null
  const rows = levels.map((g) => y.flatMap((_, i) => (group[i] === g ? [i] : [])))
  const Xd = X.map((r) => [1, ...r])
  // V_g⁻¹ = I − θ/(1 + n_g θ) · J, dus X'V⁻¹X en X'V⁻¹y per groep met sommen.
  const parts = (theta: number) => {
    const XtX = Array.from({ length: p }, () => new Array<number>(p).fill(0))
    const Xty = new Array<number>(p).fill(0)
    let logV = 0
    for (const idx of rows) {
      const w = theta / (1 + idx.length * theta)
      logV += Math.log(1 + idx.length * theta)
      const sx = Array.from({ length: p }, (_, a) => sum(idx.map((i) => Xd[i]![a]!)))
      const sy = sum(idx.map((i) => y[i]!))
      for (let a = 0; a < p; a++) {
        Xty[a]! += sum(idx.map((i) => Xd[i]![a]! * y[i]!)) - w * sx[a]! * sy
        for (let b = 0; b < p; b++) XtX[a]![b]! += sum(idx.map((i) => Xd[i]![a]! * Xd[i]![b]!)) - w * sx[a]! * sx[b]!
      }
    }
    const beta = solve(XtX, Xty)
    if (!beta) return null
    let rss = 0
    for (const idx of rows) {
      const w = theta / (1 + idx.length * theta)
      const r = idx.map((i) => y[i]! - sum(Xd[i]!.map((x, a) => x * beta[a]!)))
      rss += sum(r.map((v) => v * v)) - w * sum(r) ** 2
    }
    const reml = -0.5 * (logV + logDet(XtX) + (N - p) * Math.log(rss / (N - p)))
    return { beta, XtX, rss, reml }
  }
  // Gulden snede op log θ, plus θ = 0 (geen spreiding tussen groepen).
  const f = (lt: number) => parts(Math.exp(lt))?.reml ?? -Infinity
  let lo = -20
  let hi = 12
  const g = (Math.sqrt(5) - 1) / 2
  let c = hi - g * (hi - lo)
  let d = lo + g * (hi - lo)
  let fc = f(c)
  let fd = f(d)
  for (let it = 0; it < 200 && hi - lo > 1e-10; it++) {
    if (fc > fd) {
      hi = d
      d = c
      fd = fc
      c = hi - g * (hi - lo)
      fc = f(c)
    } else {
      lo = c
      c = d
      fc = fd
      d = lo + g * (hi - lo)
      fd = f(d)
    }
  }
  let theta = Math.exp((lo + hi) / 2)
  const at0 = parts(0)
  const best = parts(theta)
  if (!best || (at0 && at0.reml >= best.reml)) theta = 0
  const fit = theta === 0 ? at0 : best
  if (!fit) return null
  const sigma2 = fit.rss / (N - p)
  const inv = inverse(fit.XtX)
  if (!inv) return null
  const z = jStat.normal.inv(0.975, 0, 1)
  const coefficients = fit.beta.map((b, a) => {
    const se = Math.sqrt(sigma2 * inv[a]![a]!)
    const zv = b / se
    return { name: a === 0 ? intercept : names[a - 1]!, estimate: b, se, ci: [b - z * se, b + z * se] as [number, number], z: zv, p: 2 * (1 - jStat.normal.cdf(Math.abs(zv), 0, 1)) }
  })
  const groupVar = theta * sigma2
  return { coefficients, residualVar: sigma2, groupVar, icc: groupVar / (groupVar + sigma2), n: N, groups: levels.length, reml: fit.reml - 0.5 * (N - p) * (1 + Math.log(2 * Math.PI)) }
}
