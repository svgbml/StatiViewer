import { describe, expect, it } from 'vitest'
import { compile } from 'vega-lite'
import { datasetFromRows } from '../data/dataset'
import { newChart } from './builder'
import { buildFigureSpec, newFigure, panelLetter } from './figure'

const ijklijn = datasetFromRows('IJklijn', [['Conc (mg/L)', 'Meting 1', 'Meting 2'], ['0', '0,002', '0,004'], ['2', '0,101', '0,098'], ['4', '0,198', '0,203']], true)
const monsters = datasetFromRows('Monsters', [['Monster', 'Absorbantie'], ['A', '0,25'], ['B', '0,31']], true)
const a = newChart(ijklijn, 'scatter', 'Grafiek 1')
const b = { ...newChart(monsters, 'bar', 'Grafiek 2'), title: 'Monsters' }
const opts = { locale: 'nl', words: { count: 'Aantal', value: 'Waarde' } }

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Spec = any

describe('figuur', () => {
  it('zet grafieken uit twee datasets als panelen naast elkaar', () => {
    const s: Spec = buildFigureSpec(newFigure('Figuur 1', [a.id, b.id]), [a, b], [ijklijn, monsters], opts)
    expect(s.concat).toHaveLength(2)
    expect(s.columns).toBe(2)
    expect(s.concat[0].data.values.length).toBe(3)
    expect(s.concat[1].data.values.map((v: { x: string }) => v.x)).toEqual(['A', 'B'])
  })

  it('geeft panelen de letters A en B, met de eigen titel erachter', () => {
    const s: Spec = buildFigureSpec(newFigure('Figuur 1', [a.id, b.id]), [a, b], [ijklijn, monsters], opts)
    expect(s.concat.map((p: Spec) => p.title.text)).toEqual(['A', 'B   Monsters'])
  })

  it('laat letters weg als het vakje uit staat', () => {
    const s: Spec = buildFigureSpec({ ...newFigure('F', [a.id, b.id]), letters: false }, [a, b], [ijklijn, monsters], opts)
    expect(s.concat[0].title).toBeUndefined()
    expect(s.concat[1].title.text).toBe('Monsters')
  })

  it('zet panelen onder elkaar bij één kolom', () => {
    expect((buildFigureSpec({ ...newFigure('F', [a.id, b.id]), columns: 1 }, [a, b], [ijklijn, monsters], opts) as Spec).columns).toBe(1)
  })

  it('slaat verwijderde grafieken over en geeft niets zonder panelen', () => {
    const s: Spec = buildFigureSpec(newFigure('F', ['weg', b.id]), [a, b], [ijklijn, monsters], opts)
    expect(s.concat).toHaveLength(1)
    expect(s.concat[0].title.text).toBe('A   Monsters')
    expect(buildFigureSpec(newFigure('F', ['weg']), [a, b], [ijklijn, monsters], opts)).toBeNull()
  })

  it('compileert als geldige Vega-Lite', () => {
    expect(() => compile(buildFigureSpec(newFigure('F', [a.id, b.id]), [a, b], [ijklijn, monsters], opts)!)).not.toThrow()
  })

  it('telt letters door na Z', () => {
    expect([0, 1, 25].map(panelLetter)).toEqual(['A', 'B', 'Z'])
  })
})
