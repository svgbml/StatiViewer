import { describe, expect, it } from 'vitest'
import { compile } from 'vega-lite'
import { datasetFromRows } from '../data/dataset'
import { buildSpec, newChart } from './builder'
import { buildFigureSpec, newFigure } from './figure'
import { gelFit, localKm, newPhoto, niceLength } from './photo'

const words = { count: 'Aantal', value: 'Waarde' }
// Een witte pixel van 1×1 als PNG.
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII='

describe('foto, gel en kaart', () => {
  it('gel: grootte uit de ladder zoals numpy polyfit op log10', () => {
    const bands = [100, 140, 190, 250, 320].map((y, i) => ({ x: 10, y, size: [3000, 2000, 1000, 500, 250][i]! }))
    const f = gelFit([...bands, { x: 50, y: 220, size: null }])!
    expect(f.slope).toBeCloseTo(-0.005002373331841831, 12)
    expect(f.intercept).toBeCloseTo(3.975486919046706, 10)
    expect(f.size(220)).toBeCloseTo(749.8334080233838, 6)
    expect(f.r2).toBeCloseTo(0.9967318788119052, 10)
    expect(f.inRange(400)).toBe(false)
    expect(gelFit(bands.slice(0, 1))).toBeNull()
  })
  it('mooie lengtes en km rond het midden', () => {
    expect([0.7, 1.6, 3.4, 4, 9, 230].map(niceLength)).toEqual([0.5, 2, 2, 5, 10, 200])
    const km = localKm([5.1, 5.11], [52.1, 52.1])
    expect(km[1]!.e - km[0]!.e).toBeCloseTo(0.6838222847501435, 10)
    expect(km[0]!.n).toBeCloseTo(0, 12)
  })

  const ds = datasetFromRows('Veld', [['Plek', 'Lengtegraad', 'Breedtegraad', 'Nitraat'], ['A', '5,10', '52,10', '12'], ['B', '5,12', '52,11', '20'], ['C', '5,13', '52,09', '7']], true)
  it('kaart herkent lengte- en breedtegraad en compileert', () => {
    const c = newChart(ds, 'map', 'K')
    const name = (ref: string | null) => ds.columns.find((col) => `c:${col.id}` === ref)?.name
    expect(name(c.x)).toBe('Lengtegraad')
    expect(c.y.map(name)).toEqual(['Breedtegraad', 'Nitraat'])
    const spec = buildSpec(ds, c, { locale: 'nl', words }) as { layer: unknown[] }
    expect(spec.layer.length).toBeGreaterThan(3)
    expect(() => compile(spec as never)).not.toThrow()
  })
  it('foto met label, schaalbalk en banden, als paneel A naast een grafiek B', () => {
    const photo = { ...newPhoto(PNG, 400, 300), realWidth: 200, bands: [{ x: 20, y: 50, size: 1000 }, { x: 20, y: 150, size: 100 }, { x: 80, y: 100, size: null }] }
    const c = { ...newChart(ds, 'photo', 'Gel'), photo, annotations: [{ id: 'n1', x: 200, y: 150, text: 'Product', arrow: true, dx: 40, dy: -30 }] }
    const spec = buildSpec(ds, c, { locale: 'nl', words }) as { layer: { mark: { type: string } }[]; height: number; width: number }
    expect(spec.height / spec.width).toBeCloseTo(0.75, 2)
    expect(spec.layer.map((l) => l.mark.type)).toEqual(expect.arrayContaining(['image', 'rect', 'tick', 'text', 'rule']))
    // ≈ 316 bp halverwege tussen 1000 en 100 op een log-schaal.
    expect(JSON.stringify(spec)).toContain('≈ 316 bp')
    expect(JSON.stringify(spec)).toContain('50 µm')
    expect(() => compile(spec as never)).not.toThrow()
    const graph = newChart(ds, 'scatter', 'G')
    const fig = buildFigureSpec({ ...newFigure('F'), panels: [c.id, graph.id] }, [c, graph], [ds], { locale: 'nl', words })!
    expect(() => compile(fig as never)).not.toThrow()
  })
})
