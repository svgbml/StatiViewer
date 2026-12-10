import { type Dataset, cellText } from '../data/dataset'
import { resolveRef, series } from '../stats/stats'

/**
 * Foto's in figuren (v0.49.0, ADR 0041): een foto als grafiek, met labels, een schaalbalk en gelbanden,
 * en een kaart met meetlocaties. Coördinaten op een foto zijn pixels van de (verkleinde) foto, met y omlaag.
 */

export interface GelBand {
  /** Plaats op de foto (pixels). */
  x: number
  y: number
  /** Grootte van een ladderband (bp); null bij een monsterband. */
  size: number | null
}

export interface Photo {
  /** De foto als data-URL (verkleind bij het inlezen). */
  src: string
  width: number
  height: number
  /** Schaalbalk: de echte breedte van de hele foto, in `unit`. Null: geen balk. */
  realWidth: number | null
  unit: string
  /** Lengte van de balk; null kiest een mooi getal rond een vijfde van de breedte. */
  bar: number | null
  bands: GelBand[]
}

export function newPhoto(src: string, width: number, height: number): Photo {
  return { src, width, height, realWidth: null, unit: 'µm', bar: null, bands: [] }
}

/** Een rond getal (1, 2 of 5 maal een macht van 10) dicht bij v. */
export function niceLength(v: number) {
  if (!(v > 0)) return 1
  const mag = 10 ** Math.floor(Math.log10(v))
  const r = v / mag
  return (r < 1.5 ? 1 : r < 3.5 ? 2 : r < 7.5 ? 5 : 10) * mag
}

/**
 * Gel: log₁₀(grootte) is bij benadering lineair in de looplengte. Een rechte door de ladderbanden
 * (kleinste kwadraten) geeft de grootte van de andere banden. Alleen binnen de ladder is het betrouwbaar.
 */
export function gelFit(bands: GelBand[]) {
  const ladder = bands.filter((b) => b.size !== null && b.size > 0)
  if (ladder.length < 2) return null
  const xs = ladder.map((b) => b.y)
  const ys = ladder.map((b) => Math.log10(b.size!))
  const n = xs.length
  const mx = xs.reduce((a, b) => a + b, 0) / n
  const my = ys.reduce((a, b) => a + b, 0) / n
  const sxx = xs.reduce((a, x) => a + (x - mx) ** 2, 0)
  if (sxx === 0) return null
  const slope = xs.reduce((a, x, i) => a + (x - mx) * (ys[i]! - my), 0) / sxx
  const intercept = my - slope * mx
  const ss = ys.reduce((a, y, i) => a + (y - intercept - slope * xs[i]!) ** 2, 0)
  const st = ys.reduce((a, y) => a + (y - my) ** 2, 0)
  const [lo, hi] = [Math.min(...xs), Math.max(...xs)]
  const size = (y: number) => 10 ** (intercept + slope * y)
  return { slope, intercept, r2: st > 0 ? 1 - ss / st : 1, size, inRange: (y: number) => y >= lo && y <= hi }
}

const q = (field: string, domain: [number, number], reverse = false) => ({ field, type: 'quantitative', axis: null, scale: { domain, nice: false, zero: false, ...(reverse ? { reverse: true } : {}) } })

/** De foto met schaalbalk en gelbanden. Labels en pijlen (notities) voegt builder.ts toe op dezelfde assen. */
export function photoSpec(p: Photo, width: number, fontSize: number, locale: string) {
  const W = p.width
  const H = p.height
  const height = Math.round((width * H) / W)
  const x = (f: string) => q(f, [0, W])
  const y = (f: string) => q(f, [0, H], true)
  const fmt = (v: number) => (locale === 'en' ? String(Number(v.toPrecision(3))) : String(Number(v.toPrecision(3))).replace('.', ','))
  const layer: object[] = [{ data: { values: [{ x: 0, y: 0, url: p.src }] }, mark: { type: 'image', width, height, align: 'left', baseline: 'top' }, encoding: { x: x('x'), y: y('y'), url: { field: 'url', type: 'nominal' } } }]
  if (p.realWidth && p.realWidth > 0) {
    const len = p.bar && p.bar > 0 ? p.bar : niceLength(p.realWidth / 5)
    const px = (len / p.realWidth) * W
    const x1 = W * 0.95
    const y1 = H * 0.93
    const thick = Math.max(H * 0.012, 2)
    layer.push(
      { data: { values: [{ x: x1 - px, x2: x1, y: y1 - thick, y2: y1 }] }, mark: { type: 'rect', fill: '#FFFFFF', stroke: '#111827', strokeWidth: 0.8 }, encoding: { x: x('x'), x2: { field: 'x2' }, y: y('y'), y2: { field: 'y2' } } },
      { data: { values: [{ x: x1 - px / 2, y: y1 - thick * 1.5, t: `${fmt(len)} ${p.unit}` }] }, mark: { type: 'text', baseline: 'bottom', fontSize, fontWeight: 600, color: '#FFFFFF', stroke: '#111827', strokeWidth: 0.4 }, encoding: { x: x('x'), y: y('y'), text: { field: 't' } } },
    )
  }
  if (p.bands.length) {
    const fit = gelFit(p.bands)
    const marks = p.bands.map((b) => {
      const s = b.size ?? fit?.size(b.y) ?? null
      const t = s === null ? '' : `${b.size === null ? '≈ ' : ''}${Math.round(s)} bp${b.size === null && fit && !fit.inRange(b.y) ? ' (?)' : ''}`
      return { x: b.x, y: b.y, t, ladder: b.size !== null }
    })
    layer.push(
      { data: { values: marks }, mark: { type: 'tick', thickness: 1.5, size: Math.max(10, width / 25), orient: 'horizontal' }, encoding: { x: x('x'), y: y('y'), color: { field: 'ladder', type: 'nominal', scale: { domain: [true, false], range: ['#56B4E9', '#E69F00'] }, legend: null } } },
      { data: { values: marks }, mark: { type: 'text', align: 'left', dx: Math.max(10, width / 12), fontSize: Math.max(8, fontSize - 2), color: '#FFFFFF', stroke: '#111827', strokeWidth: 0.3 }, encoding: { x: x('x'), y: y('y'), text: { field: 't' } } },
    )
  }
  return { width, height, layer, config: { view: { stroke: null }, axis: { grid: false } } }
}

/** Lengte- en breedtegraad naar km rond het midden (vlakke benadering, goed tot enkele honderden km). */
export function localKm(lon: number[], lat: number[]) {
  const lat0 = (Math.min(...lat) + Math.max(...lat)) / 2
  const lon0 = (Math.min(...lon) + Math.max(...lon)) / 2
  const kx = 111.32 * Math.cos((lat0 * Math.PI) / 180)
  const ky = 110.57
  return lon.map((l, i) => ({ e: (l - lon0) * kx, n: (lat[i]! - lat0) * ky }))
}

/** Kaart met meetlocaties: x = lengtegraad, y[0] = breedtegraad, y[1] (optioneel) een meetwaarde als kleur. */
export function mapSpec(ds: Dataset, xRef: string | null, y: string[], c: { label: (r: string | null) => string; width: number; height: number; point: number; fontSize: number; dataLabels: boolean; locale: string }) {
  const get = (ref: string | null | undefined) => {
    const r = ref ? resolveRef(ds, ref) : null
    return r ? series(ds, r) : null
  }
  const lon = get(xRef)
  const lat = get(y[0])
  const val = get(y[1])
  if (!lon || !lat) return null
  const nameCol = ds.columns.findIndex((col) => col.kind === 'text' && !col.group)
  const rows = lon.flatMap((l, i) => (l !== null && lat[i] !== null && lat[i] !== undefined && Math.abs(l) <= 180 && Math.abs(lat[i]!) <= 90 ? [{ i, lon: l, lat: lat[i]!, v: val?.[i] ?? null, name: nameCol >= 0 ? cellText(ds.rows[i]?.[nameCol] ?? '').trim() : String(i + 1) }] : []))
  if (!rows.length) return null
  const km = localKm(rows.map((r) => r.lon), rows.map((r) => r.lat))
  const pts = rows.map((r, k) => ({ ...r, e: km[k]!.e, n: km[k]!.n }))
  // Gelijke schaal op beide assen: het grootste bereik bepaalt beide, met wat ruimte.
  const span = Math.max(...pts.map((p) => Math.abs(p.e)), ...pts.map((p) => Math.abs(p.n)), 0.05) * 1.25
  const size = Math.min(c.width, c.height)
  const dom: [number, number] = [-span, span]
  const axis = (f: string) => ({ field: f, type: 'quantitative', axis: null, scale: { domain: dom, nice: false, zero: false } })
  const bar = niceLength((2 * span) / 4)
  const bx = span * 0.92
  const by = -span * 0.9
  const fmt = (v: number) => (v >= 1 ? `${c.locale === 'en' ? v : String(v).replace('.', ',')} km` : `${Math.round(v * 1000)} m`)
  const hasVal = pts.some((p) => p.v !== null)
  return {
    width: size,
    height: size,
    layer: [
      { data: { values: [{ x: -span, x2: span, y: -span, y2: span }] }, mark: { type: 'rect', fill: '#F3F6F4', stroke: '#9CA3AF', strokeWidth: 1 }, encoding: { x: axis('x'), x2: { field: 'x2' }, y: axis('y'), y2: { field: 'y2' } } },
      {
        data: { values: pts },
        mark: { type: 'point', filled: true, size: c.point * 1.3, opacity: 0.95, stroke: '#111827', strokeWidth: 0.8, ...(hasVal ? {} : { color: '#D55E00' }) },
        encoding: { x: axis('e'), y: axis('n'), ...(hasVal ? { color: { field: 'v', type: 'quantitative', title: c.label(y[1] ?? null), scale: { scheme: 'viridis' } } } : {}), tooltip: [{ field: 'name' }, { field: 'lat', format: '.5f' }, { field: 'lon', format: '.5f' }, ...(hasVal ? [{ field: 'v' }] : [])] },
      },
      ...(c.dataLabels ? [{ data: { values: pts }, mark: { type: 'text', align: 'left', dx: 7, dy: -6, fontSize: Math.max(8, c.fontSize - 1), color: '#111827' }, encoding: { x: axis('e'), y: axis('n'), text: { field: 'name' } } }] : []),
      // Schaalbalk rechtsonder en een noordpijl linksboven.
      { data: { values: [{ x: bx - bar, x2: bx, y: by }] }, mark: { type: 'rule', strokeWidth: 3, color: '#111827' }, encoding: { x: axis('x'), x2: { field: 'x2' }, y: axis('y') } },
      { data: { values: [{ x: bx - bar / 2, y: by, t: fmt(bar) }] }, mark: { type: 'text', baseline: 'bottom', dy: -4, fontSize: c.fontSize, color: '#111827' }, encoding: { x: axis('x'), y: axis('y'), text: { field: 't' } } },
      { data: { values: [{ x: -span * 0.88, y: span * 0.78, t: '▲' }, { x: -span * 0.88, y: span * 0.88, t: 'N' }] }, mark: { type: 'text', fontSize: c.fontSize + 1, fontWeight: 700, color: '#111827' }, encoding: { x: axis('x'), y: axis('y'), text: { field: 't' } } },
    ],
  }
}

/** Leest een afbeelding in en verkleint hem tot hoogstens `max` pixels aan de lange kant (JPEG, of PNG bij een PNG). */
export async function readPhoto(file: File, max = 1600): Promise<{ src: string; width: number; height: number }> {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((ok, fail) => {
      const i = new Image()
      i.onload = () => ok(i)
      i.onerror = fail
      i.src = url
    })
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight))
    const width = Math.max(1, Math.round(img.naturalWidth * k))
    const height = Math.max(1, Math.round(img.naturalHeight * k))
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    canvas.getContext('2d')!.drawImage(img, 0, 0, width, height)
    const src = file.type === 'image/png' ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.88)
    return { src, width, height }
  } finally {
    URL.revokeObjectURL(url)
  }
}
