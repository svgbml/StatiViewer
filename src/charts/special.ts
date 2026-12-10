import { type Dataset, cellText } from '../data/dataset'
import { jStat } from '../stats/dist'
import { resolveRef, series } from '../stats/stats'

/**
 * Nieuwe grafieksoorten (v0.48.0, ADR 0040): Q-Q-plot, vulkaanplot, forest plot, contourplot, 3D-oppervlak,
 * radargrafiek en Venn-diagram. Alleen de gegevens en de lagen; builder.ts zet de stijl eromheen.
 */

export type SpecialType = 'qq' | 'volcano' | 'forest' | 'contour' | 'surface' | 'radar' | 'venn'
export const SPECIAL_TYPES: SpecialType[] = ['qq', 'volcano', 'forest', 'contour', 'surface', 'radar', 'venn']

const sum = (v: number[]) => v.reduce((a, b) => a + b, 0)
const mean = (v: number[]) => sum(v) / v.length

/** Normale kwantielen bij de plotposities (i − a)/(n + 1 − 2a), a = 3/8 voor n ≤ 10 en anders 1/2, zoals R `ppoints`. */
export function qqPoints(values: number[]) {
  const s = [...values].sort((a, b) => a - b)
  const n = s.length
  if (n < 3) return null
  const a = n <= 10 ? 3 / 8 : 0.5
  const pts = s.map((y, i) => ({ q: jStat.normal.inv((i + 1 - a) / (n + 1 - 2 * a), 0, 1), y }))
  // Referentielijn door het eerste en derde kwartiel, zoals R `qqline`.
  const quant = (p: number) => {
    const h = (n - 1) * p
    const lo = Math.floor(h)
    return s[lo]! + (h - lo) * ((s[Math.min(n - 1, lo + 1)] ?? s[lo]!) - s[lo]!)
  }
  const z1 = jStat.normal.inv(0.25, 0, 1)
  const z3 = jStat.normal.inv(0.75, 0, 1)
  const slope = (quant(0.75) - quant(0.25)) / (z3 - z1)
  const intercept = quant(0.25) - slope * z1
  return { pts, slope, intercept }
}

/** Kwadratisch responsoppervlak z = b0 + b1x + b2y + b3x² + b4y² + b5xy (kleinste kwadraten). */
export function quadSurface(x: number[], y: number[], z: number[]) {
  const n = x.length
  if (n < 6) return null
  const row = (a: number, b: number) => [1, a, b, a * a, b * b, a * b]
  const A = Array.from({ length: 6 }, () => new Array<number>(6).fill(0))
  const r = new Array<number>(6).fill(0)
  x.forEach((xi, i) => {
    const f = row(xi, y[i]!)
    for (let a = 0; a < 6; a++) {
      r[a]! += f[a]! * z[i]!
      for (let b = 0; b < 6; b++) A[a]![b]! += f[a]! * f[b]!
    }
  })
  const M = A.map((rw, i) => [...rw, r[i]!])
  for (let c = 0; c < 6; c++) {
    let p = c
    for (let k = c + 1; k < 6; k++) if (Math.abs(M[k]![c]!) > Math.abs(M[p]![c]!)) p = k
    ;[M[c], M[p]] = [M[p]!, M[c]!]
    if (Math.abs(M[c]![c]!) < 1e-12) return null
    for (let k = 0; k < 6; k++) {
      if (k === c) continue
      const f = M[k]![c]! / M[c]![c]!
      for (let j = c; j < 7; j++) M[k]![j]! -= f * M[c]![j]!
    }
  }
  const b = M.map((rw, i) => rw[6]! / rw[i]!)
  const predict = (a: number, c: number) => sum(row(a, c).map((v, i) => v * b[i]!))
  const ss = sum(z.map((zi, i) => (zi - predict(x[i]!, y[i]!)) ** 2))
  const zm = mean(z)
  const st = sum(z.map((zi) => (zi - zm) ** 2))
  return { coef: b, predict, r2: st > 0 ? 1 - ss / st : 1 }
}

/** Contourlijnen met marching squares op een raster; per niveau losse lijnstukken. */
export function contours(grid: number[][], xs: number[], ys: number[], levels: number[]) {
  const segs: { level: number; x: number; y: number; x2: number; y2: number }[] = []
  const interp = (a: number, b: number, va: number, vb: number, l: number) => a + ((l - va) / (vb - va || 1)) * (b - a)
  for (const l of levels)
    for (let j = 0; j < ys.length - 1; j++)
      for (let i = 0; i < xs.length - 1; i++) {
        const v = [grid[j]![i]!, grid[j]![i + 1]!, grid[j + 1]![i + 1]!, grid[j + 1]![i]!]
        const p = [
          [xs[i]!, ys[j]!],
          [xs[i + 1]!, ys[j]!],
          [xs[i + 1]!, ys[j + 1]!],
          [xs[i]!, ys[j + 1]!],
        ]
        const cross: [number, number][] = []
        for (let e = 0; e < 4; e++) {
          const a = e
          const b = (e + 1) % 4
          if (v[a]! < l !== v[b]! < l) cross.push([interp(p[a]![0]!, p[b]![0]!, v[a]!, v[b]!, l), interp(p[a]![1]!, p[b]![1]!, v[a]!, v[b]!, l)])
        }
        for (let k = 0; k + 1 < cross.length; k += 2) segs.push({ level: l, x: cross[k]![0], y: cross[k]![1], x2: cross[k + 1]![0], y2: cross[k + 1]![1] })
      }
  return segs
}

/** Mooie niveaus tussen lo en hi. */
function niceLevels(lo: number, hi: number, count = 8) {
  const step0 = (hi - lo) / count
  const mag = 10 ** Math.floor(Math.log10(step0 || 1))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= step0) ?? step0
  const out: number[] = []
  for (let v = Math.ceil(lo / step) * step; v < hi; v += step) if (v > lo) out.push(Number(v.toPrecision(12)))
  return out
}

/** Telt de overlap van twee of drie lijsten (namen, zonder hoofdletterverschil). */
export function vennCounts(sets: string[][]) {
  const norm = sets.map((s) => new Set(s.map((v) => v.trim().toLowerCase()).filter(Boolean)))
  const all = new Set(norm.flatMap((s) => [...s]))
  const regions = new Map<string, number>()
  for (const item of all) {
    const key = norm.map((s) => (s.has(item) ? '1' : '0')).join('')
    regions.set(key, (regions.get(key) ?? 0) + 1)
  }
  return { regions, sizes: norm.map((s) => s.size), total: all.size }
}

interface Ctx {
  ds: Dataset
  x: string | null
  y: string[]
  label: (ref: string | null) => string
  title: (custom: string | null, auto: string) => string | null
  xTitle: string | null
  yTitle: string | null
  palette: string[]
  color: string
  point: number
  stroke: number
  width: number
  height: number
  fontSize: number
  dataLabels: boolean
  legend: boolean
  /** As van de Q-Q-plot, in de taal van de grafiek. */
  quantiles: string
}

const textCells = (ds: Dataset, ref: string | null) => {
  const r = ref ? resolveRef(ds, ref) : null
  return r && 'column' in r ? ds.rows.map((row) => cellText(row[r.column] ?? '').trim()) : null
}
const nums = (ds: Dataset, ref: string | undefined | null) => {
  const r = ref ? resolveRef(ds, ref) : null
  return r ? series(ds, r) : null
}
/** De eerste tekstkolom, voor namen bij punten. */
const rowNames = (ds: Dataset) => {
  const i = ds.columns.findIndex((c) => c.kind === 'text' && !c.group)
  return ds.rows.map((r, k) => (i >= 0 ? cellText(r[i] ?? '').trim() : '') || String(k + 1))
}

/** De lagen en gegevens van een speciale grafiek. Null: niet genoeg gegevens. */
export function specialSpec(type: SpecialType, c: Ctx): Record<string, unknown> | null {
  const { ds } = c
  const q = (field: string, title?: string | null, extra: object = {}) => ({ field, type: 'quantitative', title: title ?? null, ...extra })

  if (type === 'qq') {
    const sets = c.y.flatMap((ref) => {
      const v = (nums(ds, ref) ?? []).filter((x): x is number => x !== null)
      const r = qqPoints(v)
      return r ? [{ name: c.label(ref), ...r }] : []
    })
    if (!sets.length) return null
    const multi = sets.length > 1
    const pts = sets.flatMap((s) => s.pts.map((p) => ({ ...p, series: s.name })))
    const qs = pts.map((p) => p.q)
    const [lo, hi] = [Math.min(...qs), Math.max(...qs)]
    const lines = sets.flatMap((s) => [lo, hi].map((qv) => ({ q: qv, y: s.intercept + s.slope * qv, series: s.name })))
    const color = multi ? { color: { field: 'series', type: 'nominal', title: null, scale: { range: c.palette }, legend: c.legend ? {} : null } } : {}
    return {
      layer: [
        { data: { values: lines }, mark: { type: 'line', strokeWidth: Math.max(1, c.stroke / 1.5), strokeDash: [5, 3], ...(multi ? {} : { color: '#9CA3AF' }) }, encoding: { x: q('q'), y: q('y'), detail: { field: 'series' }, ...color } },
        { data: { values: pts }, mark: { type: 'point', filled: true, size: c.point, opacity: 0.85, ...(multi ? {} : { color: c.color }) }, encoding: { x: q('q', c.title(c.xTitle, c.quantiles), { scale: { zero: false } }), y: q('y', c.title(c.yTitle, multi ? '' : c.label(c.y[0] ?? null)), { scale: { zero: false } }), ...color } },
      ],
    }
  }

  if (type === 'volcano') {
    const fc = nums(ds, c.x)
    const pv = nums(ds, c.y[0])
    if (!fc || !pv) return null
    const names = rowNames(ds)
    const pts = fc.flatMap((f, i) => {
      const p = pv[i]
      if (f === null || p === null || p === undefined || !(p > 0) || p > 1) return []
      const sig = p < 0.05 && Math.abs(f) >= 1
      return [{ fc: f, lp: -Math.log10(p), p, name: names[i], group: sig ? (f > 0 ? 'up' : 'down') : 'ns' }]
    })
    if (pts.length < 2) return null
    const top = pts.filter((d) => d.group !== 'ns').sort((a, b) => a.p - b.p).slice(0, 10)
    return {
      layer: [
        { data: { values: [{ v: -1 }, { v: 1 }] }, mark: { type: 'rule', strokeDash: [4, 3], color: '#9CA3AF' }, encoding: { x: q('v') } },
        { data: { values: [{ v: -Math.log10(0.05) }] }, mark: { type: 'rule', strokeDash: [4, 3], color: '#9CA3AF' }, encoding: { y: q('v') } },
        {
          data: { values: pts },
          mark: { type: 'point', filled: true, size: Math.max(16, c.point / 2), opacity: 0.8 },
          encoding: {
            x: q('fc', c.title(c.xTitle, `log₂ fold change (${c.label(c.x)})`)),
            y: q('lp', c.title(c.yTitle, '−log₁₀ p')),
            color: { field: 'group', type: 'nominal', title: null, scale: { domain: ['down', 'ns', 'up'], range: ['#0072B2', '#BDBDBD', '#D55E00'] }, legend: null },
            tooltip: [{ field: 'name' }, { field: 'fc', format: '.2f' }, { field: 'p', format: '.2g' }],
          },
        },
        ...(c.dataLabels && top.length ? [{ data: { values: top }, mark: { type: 'text', dx: 5, align: 'left', fontSize: Math.max(8, c.fontSize - 2), color: '#374151' }, encoding: { x: q('fc'), y: q('lp'), text: { field: 'name' } } }] : []),
      ],
    }
  }

  if (type === 'forest') {
    const names = textCells(ds, c.x)
    const [e, l, u] = c.y.slice(0, 3).map((r) => nums(ds, r))
    if (!names || !e || !l || !u) return null
    const rows = names.flatMap((n, i) => (n && e[i] !== null && l[i] !== null && u[i] !== null ? [{ name: n, est: e[i]!, lo: l[i]!, hi: u[i]! }] : []))
    if (!rows.length) return null
    const ratio = /odds|ratio|\bOR\b|\bRR\b|\bHR\b|verhouding/i.test(c.label(c.y[0] ?? null)) || rows.every((r) => r.lo > 0)
    const ref = ratio ? 1 : 0
    const order = rows.map((r) => r.name)
    const y = { field: 'name', type: 'nominal', sort: order, title: null, axis: { labelAngle: 0 } }
    return {
      height: Math.max(80, 26 * rows.length),
      data: { values: rows },
      layer: [
        { data: { values: [{ v: ref }] }, mark: { type: 'rule', strokeDash: [4, 3], color: '#6B7280' }, encoding: { x: q('v') } },
        { mark: { type: 'rule', color: '#111827', strokeWidth: Math.max(1, c.stroke) }, encoding: { y, x: q('lo', c.title(c.xTitle, c.label(c.y[0] ?? null)), { scale: { zero: false } }), x2: { field: 'hi' } } },
        { mark: { type: 'square', filled: true, size: c.point * 1.4, color: c.color, opacity: 1 }, encoding: { y, x: q('est') } },
        ...(c.dataLabels ? [{ mark: { type: 'text', align: 'left', dx: 8, dy: -9, fontSize: Math.max(8, c.fontSize - 2), color: '#374151' }, encoding: { y, x: q('hi'), text: { field: 'label' } }, transform: [{ calculate: "format(datum.est, '.2f') + ' [' + format(datum.lo, '.2f') + '; ' + format(datum.hi, '.2f') + ']'", as: 'label' }] }] : []),
      ],
    }
  }

  if (type === 'contour' || type === 'surface') {
    const xs0 = nums(ds, c.x)
    const ys0 = nums(ds, c.y[0])
    const zs0 = nums(ds, c.y[1])
    if (!xs0 || !ys0 || !zs0) return null
    const P = xs0.flatMap((xv, i) => (xv !== null && ys0[i] !== null && ys0[i] !== undefined && zs0[i] !== null && zs0[i] !== undefined ? [{ x: xv, y: ys0[i]!, z: zs0[i]! }] : []))
    const fit = quadSurface(P.map((p) => p.x), P.map((p) => p.y), P.map((p) => p.z))
    if (!fit) return null
    const [xlo, xhi] = [Math.min(...P.map((p) => p.x)), Math.max(...P.map((p) => p.x))]
    const [ylo, yhi] = [Math.min(...P.map((p) => p.y)), Math.max(...P.map((p) => p.y))]
    const N = type === 'contour' ? 40 : 18
    const gx = Array.from({ length: N + 1 }, (_, i) => xlo + ((xhi - xlo) * i) / N)
    const gy = Array.from({ length: N + 1 }, (_, i) => ylo + ((yhi - ylo) * i) / N)
    const grid = gy.map((yv) => gx.map((xv) => fit.predict(xv, yv)))
    const flat = grid.flat()
    const [zlo, zhi] = [Math.min(...flat), Math.max(...flat)]
    const zName = c.label(c.y[1] ?? null)
    if (type === 'contour') {
      const dx = (xhi - xlo) / N
      const dy = (yhi - ylo) / N
      const cells = gy.flatMap((yv, j) => gx.map((xv, i) => ({ x: xv - dx / 2, x2: xv + dx / 2, y: yv - dy / 2, y2: yv + dy / 2, z: grid[j]![i]! })))
      const segs = contours(grid, gx, gy, niceLevels(zlo, zhi))
      return {
        layer: [
          { data: { values: cells }, mark: { type: 'rect', opacity: 0.85 }, encoding: { x: q('x', c.title(c.xTitle, c.label(c.x)), { scale: { zero: false, nice: false, domain: [xlo, xhi] } }), x2: { field: 'x2' }, y: q('y', c.title(c.yTitle, c.label(c.y[0] ?? null)), { scale: { zero: false, nice: false, domain: [ylo, yhi] } }), y2: { field: 'y2' }, color: { field: 'z', type: 'quantitative', title: zName, scale: { scheme: 'viridis' } } } },
          { data: { values: segs }, mark: { type: 'rule', color: '#FFFFFF', strokeWidth: 1, opacity: 0.9 }, encoding: { x: q('x'), y: q('y'), x2: { field: 'x2' }, y2: { field: 'y2' } } },
          { data: { values: P }, mark: { type: 'point', shape: 'cross', color: '#111827', size: c.point, strokeWidth: 1.5 }, encoding: { x: q('x'), y: q('y'), tooltip: [{ field: 'x' }, { field: 'y' }, { field: 'z' }] } },
        ],
      }
    }
    // 3D-oppervlak: een draadmodel in schuine projectie (azimut 35°, hoogte 30°), op een vast vlak van 0 tot 1.
    const nx = (v: number) => (v - xlo) / (xhi - xlo || 1)
    const ny = (v: number) => (v - ylo) / (yhi - ylo || 1)
    const nz = (v: number) => (v - zlo) / (zhi - zlo || 1)
    const az = (35 * Math.PI) / 180
    const el = (30 * Math.PI) / 180
    const proj = (a: number, b: number, h: number) => {
      const u = a - 0.5
      const v = b - 0.5
      return { px: u * Math.cos(az) - v * Math.sin(az), py: (u * Math.sin(az) + v * Math.cos(az)) * Math.sin(el) + (h - 0.5) * 0.9 * Math.cos(el) }
    }
    const lines: { px: number; py: number; line: string; i: number; z: number }[] = []
    gy.forEach((yv, j) => gx.forEach((xv, i) => lines.push({ ...proj(nx(xv), ny(yv), nz(grid[j]![i]!)), line: `r${j}`, i, z: grid[j]![i]! })))
    gx.forEach((xv, i) => gy.forEach((yv, j) => lines.push({ ...proj(nx(xv), ny(yv), nz(grid[j]![i]!)), line: `c${i}`, i: j, z: grid[j]![i]! })))
    const floor = [[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]].map(([a, b], k) => ({ ...proj(a!, b!, 0), i: k }))
    const pts = P.map((p) => proj(nx(p.x), ny(p.y), nz(p.z)))
    const axisLabel = (a: number, b: number, h: number, t: string) => ({ ...proj(a, b, h), t })
    const none = { axis: null, scale: { zero: false } }
    return {
      layer: [
        { data: { values: floor }, mark: { type: 'line', color: '#9CA3AF', strokeWidth: 1 }, encoding: { x: q('px', null, none), y: q('py', null, none), order: { field: 'i' } } },
        { data: { values: lines }, mark: { type: 'line', strokeWidth: 0.8 }, encoding: { x: q('px', null, none), y: q('py', null, none), detail: { field: 'line' }, order: { field: 'i' }, color: { field: 'z', type: 'quantitative', title: zName, scale: { scheme: 'viridis' } } } },
        { data: { values: pts }, mark: { type: 'point', filled: true, color: '#111827', size: Math.max(12, c.point / 2) }, encoding: { x: q('px', null, none), y: q('py', null, none) } },
        { data: { values: [axisLabel(0.5, -0.12, 0, c.label(c.x)), axisLabel(1.12, 0.5, 0, c.label(c.y[0] ?? null))] }, mark: { type: 'text', fontSize: c.fontSize, color: '#374151' }, encoding: { x: q('px', null, none), y: q('py', null, none), text: { field: 't' } } },
      ],
    }
  }

  if (type === 'radar') {
    const names = textCells(ds, c.x)
    const vars = c.y.map((ref) => ({ name: c.label(ref), v: nums(ds, ref) }))
    if (!names || vars.length < 3 || vars.some((v) => !v.v)) return null
    const k = vars.length
    const max = vars.map((v) => Math.max(...v.v!.filter((x): x is number => x !== null), 0) || 1)
    const angle = (j: number) => Math.PI / 2 - (2 * Math.PI * j) / k
    const polys = names.flatMap((n, i) => {
      if (!n || vars.some((v) => v.v![i] === null)) return []
      const ring = vars.map((v, j) => {
        const r = Math.max(0, v.v![i]!) / max[j]!
        return { px: r * Math.cos(angle(j)), py: r * Math.sin(angle(j)), series: n, o: j, value: v.v![i]!, axis: v.name }
      })
      return [...ring, { ...ring[0]!, o: k }]
    })
    if (!polys.length) return null
    const spokes = vars.flatMap((v, j) => [{ px: 0, py: 0, s: j, o: 0 }, { px: Math.cos(angle(j)), py: Math.sin(angle(j)), s: j, o: 1 }])
    const rings = [0.25, 0.5, 0.75, 1].flatMap((r) => Array.from({ length: k + 1 }, (_, j) => ({ px: r * Math.cos(angle(j % k)), py: r * Math.sin(angle(j % k)), r, o: j })))
    const labels = vars.map((v, j) => ({ px: 1.15 * Math.cos(angle(j)), py: 1.15 * Math.sin(angle(j)), t: v.name }))
    const none = { axis: null, scale: { domain: [-1.3, 1.3], nice: false } }
    const size = Math.min(c.width, c.height)
    return {
      width: size,
      height: size,
      layer: [
        { data: { values: rings }, mark: { type: 'line', color: '#E5E7EB', strokeWidth: 1 }, encoding: { x: q('px', null, none), y: q('py', null, none), detail: { field: 'r' }, order: { field: 'o' } } },
        { data: { values: spokes }, mark: { type: 'line', color: '#D1D5DB', strokeWidth: 1 }, encoding: { x: q('px', null, none), y: q('py', null, none), detail: { field: 's' }, order: { field: 'o' } } },
        { data: { values: polys }, mark: { type: 'line', strokeWidth: c.stroke, point: { filled: true, size: Math.max(16, c.point / 2) } }, encoding: { x: q('px', null, none), y: q('py', null, none), detail: { field: 'series' }, order: { field: 'o' }, color: { field: 'series', type: 'nominal', title: null, scale: { range: c.palette }, legend: c.legend ? {} : null }, tooltip: [{ field: 'series' }, { field: 'axis' }, { field: 'value' }] } },
        { data: { values: labels }, mark: { type: 'text', fontSize: c.fontSize, color: '#374151' }, encoding: { x: q('px', null, none), y: q('py', null, none), text: { field: 't' } } },
      ],
    }
  }

  // Venn-diagram: twee of drie lijsten met namen (genen, soorten, monsters).
  const lists = c.y.slice(0, 3).map((ref) => {
    const r = resolveRef(ds, ref)
    if (!r) return []
    if ('column' in r) return ds.rows.map((row) => cellText(row[r.column] ?? ''))
    return ds.columns.flatMap((col, j) => (col.group === r.group ? ds.rows.map((row) => cellText(row[j] ?? '')) : []))
  })
  if (lists.length < 2) return null
  const { regions, sizes } = vennCounts(lists)
  const three = lists.length === 3
  const centers = three ? [[-0.35, 0.25], [0.35, 0.25], [0, -0.35]] : [[-0.35, 0], [0.35, 0]]
  const R = 0.62
  const circles = centers.flatMap(([cx, cy], s) => Array.from({ length: 73 }, (_, i) => ({ px: cx! + R * Math.cos((2 * Math.PI * i) / 72), py: cy! + R * Math.sin((2 * Math.PI * i) / 72), s: c.label(c.y[s] ?? null), o: i })))
  // Waar de getallen staan: in elk gebied een vast punt.
  const spots: Record<string, [number, number]> = three
    ? { '100': [-0.6, 0.45], '010': [0.6, 0.45], '001': [0, -0.7], '110': [0, 0.5], '101': [-0.38, -0.2], '011': [0.38, -0.2], '111': [0, 0.07] }
    : { '10': [-0.6, 0], '01': [0.6, 0], '11': [0, 0] }
  const counts = Object.entries(spots).map(([key, [px, py]]) => ({ px, py, t: String(regions.get(key) ?? 0) }))
  const names = centers.map(([cx, cy], s) => ({ px: cx! + (cx! < 0 ? -0.35 : cx! > 0 ? 0.35 : 0), py: cy! + (cy! > 0 ? 0.75 : -0.75), t: `${c.label(c.y[s] ?? null)} (${sizes[s]})` }))
  const none = { axis: null, scale: { domain: [-1.25, 1.25], nice: false } }
  const size = Math.min(c.width, c.height)
  return {
    width: size,
    height: size,
    layer: [
      { data: { values: circles }, mark: { type: 'line', strokeWidth: c.stroke, fillOpacity: 0.12, filled: false }, encoding: { x: q('px', null, none), y: q('py', null, none), detail: { field: 's' }, order: { field: 'o' }, color: { field: 's', type: 'nominal', title: null, scale: { range: c.palette }, legend: null } } },
      { data: { values: counts }, mark: { type: 'text', fontSize: c.fontSize + 2, fontWeight: 600, color: '#111827' }, encoding: { x: q('px', null, none), y: q('py', null, none), text: { field: 't' } } },
      { data: { values: names }, mark: { type: 'text', fontSize: c.fontSize, color: '#374151' }, encoding: { x: q('px', null, none), y: q('py', null, none), text: { field: 't' } } },
    ],
  }
}

/** Een ingezoomd stukje (inset) als kleine grafiek in de hoek met de minste punten (v0.48.0). */
export function insetLayers(points: { x: number; y: number; series?: string }[], zoom: { x: [number, number]; y?: [number, number] | null }, color: object, point: number) {
  const inX = points.filter((p) => p.x >= zoom.x[0] && p.x <= zoom.x[1])
  if (inX.length < 1 || points.length < 2) return []
  const zy: [number, number] = zoom.y ?? [Math.min(...inX.map((p) => p.y)), Math.max(...inX.map((p) => p.y))]
  const inBox = inX.filter((p) => p.y >= zy[0] && p.y <= zy[1])
  const xs = points.map((p) => p.x)
  const ys = points.map((p) => p.y)
  const [xlo, xhi, ylo, yhi] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const W = xhi - xlo || 1
  const H = yhi - ylo || 1
  // Vier hoeken; kies die met de minste punten.
  const corners = [
    { x0: xlo + 0.04 * W, y1: yhi - 0.02 * H },
    { x0: xhi - 0.44 * W, y1: yhi - 0.02 * H },
    { x0: xlo + 0.04 * W, y1: ylo + 0.42 * H },
    { x0: xhi - 0.44 * W, y1: ylo + 0.42 * H },
  ].map((c) => ({ ...c, x1: c.x0 + 0.4 * W, y0: c.y1 - 0.4 * H }))
  const box = corners
    .map((c) => ({ c, n: points.filter((p) => p.x >= c.x0 && p.x <= c.x1 && p.y >= c.y0 && p.y <= c.y1).length }))
    .sort((a, b) => a.n - b.n)[0]!.c
  const zw = zoom.x[1] - zoom.x[0] || 1
  const zh = zy[1] - zy[0] || 1
  const pad = 0.06
  const tx = (v: number) => box.x0 + (pad + ((1 - 2 * pad) * (v - zoom.x[0])) / zw) * (box.x1 - box.x0)
  const ty = (v: number) => box.y0 + (pad + ((1 - 2 * pad) * (v - zy[0])) / zh) * (box.y1 - box.y0)
  const q = (f: string) => ({ field: f, type: 'quantitative' })
  const fmt = (v: number) => String(Number(v.toPrecision(3))).replace('.', ',')
  return [
    { data: { values: [{ x: zoom.x[0], x2: zoom.x[1], y: zy[0], y2: zy[1] }] }, mark: { type: 'rect', fill: null, stroke: '#6B7280', strokeDash: [3, 2], strokeWidth: 1 }, encoding: { x: q('x'), x2: { field: 'x2' }, y: q('y'), y2: { field: 'y2' } } },
    { data: { values: [{ x: box.x0, x2: box.x1, y: box.y0, y2: box.y1 }] }, mark: { type: 'rect', fill: '#FFFFFF', stroke: '#374151', strokeWidth: 1 }, encoding: { x: q('x'), x2: { field: 'x2' }, y: q('y'), y2: { field: 'y2' } } },
    { data: { values: inBox.map((p) => ({ ...p, x: tx(p.x), y: ty(p.y) })) }, mark: { type: 'point', filled: true, size: Math.max(12, point / 2), opacity: 1 }, encoding: { x: q('x'), y: q('y'), color } },
    {
      data: { values: [{ x: box.x0, y: box.y0, t: `${fmt(zoom.x[0])}–${fmt(zoom.x[1])}`, a: 'left' }] },
      mark: { type: 'text', align: 'left', baseline: 'bottom', dx: 3, dy: -2, fontSize: 9, color: '#6B7280' },
      encoding: { x: q('x'), y: q('y'), text: { field: 't' } },
    },
  ]
}

