import { describe, expect, it } from 'vitest'
import { compile } from 'vega-lite'
import { datasetFromRows } from '../data/dataset'
import { buildSpec, newChart } from './builder'
import { animationRows, canAnimate, frameInput, frameSizes, framesToGif, pinDomains } from './animate'

const ds = () =>
  datasetFromRows('Groei', [['Tijd (h)', 'OD'], ['0', '0,05'], ['1', '0,08'], ['2', '0,15'], ['3', '0,3'], ['4', '0,55']], true)
const withBlank = () => {
  const d = ds()
  d.rows.push(['', ''], ['', ''])
  return d
}
const opts = { locale: 'nl', words: { count: 'Aantal', value: 'Waarde' } }

describe('animatie (v0.34.0)', () => {
  it('kiest oplopende beelden tot alle rijen', () => {
    expect(frameSizes(5)).toEqual([1, 2, 3, 4, 5])
    expect(frameSizes(100, 4)).toEqual([25, 50, 75, 100])
    expect(frameSizes(0)).toEqual([])
    const f = frameSizes(250, 40)
    expect(f).toHaveLength(40)
    expect(f.at(-1)).toBe(250)
  })

  it('telt rijen tot de laatste met een x-waarde', () => {
    const d = withBlank()
    expect(animationRows(d, newChart(d, 'scatter', 'G'))).toBe(5)
  })

  it('alleen spreidings- en lijndiagram zonder gebroken of tweede as', () => {
    const d = ds()
    const c = newChart(d, 'line', 'G')
    expect(canAnimate(c)).toBe(true)
    expect(canAnimate({ ...c, type: 'bar' })).toBe(false)
    expect(canAnimate({ ...c, yBreak: [1, 2] })).toBe(false)
    expect(canAnimate({ ...c, y2: ['c:x'] })).toBe(false)
  })

  it('toont de trendlijn pas in het laatste beeld', () => {
    const d = ds()
    const c = newChart(d, 'scatter', 'G')
    c.show.trendline = true
    c.show.equation = true
    const mid = frameInput(d, c, 3, false)
    expect(mid.ds.rows).toHaveLength(3)
    expect(mid.chart.show.trendline).toBe(false)
    expect(frameInput(d, c, 5, true).chart.show.trendline).toBe(true)
    // Het origineel blijft ongemoeid.
    expect(c.show.trendline).toBe(true)
    expect(d.rows).toHaveLength(5)
  })

  it('zet de domeinen van alle lagen vast en blijft te compileren', () => {
    const d = ds()
    const c = newChart(d, 'scatter', 'G')
    c.show.trendline = true
    const { ds: fd, chart } = frameInput(d, c, 2, false)
    const spec = pinDomains(buildSpec(fd, chart, opts), [0, 4], [0, 0.6])
    const json = JSON.stringify(spec)
    expect(json).toContain('"domain":[0,4]')
    expect(json).toContain('"domain":[0,0.6]')
    const vg = compile(spec).spec as { scales?: { name: string; domain: unknown }[] }
    expect(vg.scales!.find((s) => s.name === 'x')!.domain).toEqual([0, 4])
    expect(vg.scales!.find((s) => s.name === 'y')!.domain).toEqual([0, 0.6])
  })

  it('maakt een herhalende GIF', async () => {
    const frame = (v: number) => ({ data: new Uint8ClampedArray(4 * 4 * 4).map((_, i) => (i % 4 === 3 ? 255 : v)), width: 4, height: 4 })
    const bytes = await framesToGif([frame(0), frame(128), frame(255)], 100, 2000)
    expect(String.fromCharCode(...bytes.slice(0, 6))).toBe('GIF89a')
    expect(bytes[6]! | (bytes[7]! << 8)).toBe(4)
    // Netscape-blok voor eindeloos herhalen.
    expect(String.fromCharCode(...bytes)).toContain('NETSCAPE2.0')
    expect(bytes.at(-1)).toBe(0x3b)
  })
})
