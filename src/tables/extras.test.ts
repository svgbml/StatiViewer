import { describe, expect, it } from 'vitest'
import { compile } from 'vega-lite'
import { buildSpec, newChart } from '../charts/builder'
import { datasetFromRows } from '../data/dataset'
import { heatFills, letterDisplay, tableSvg, tukeyLetters, twoHalves } from './extras'
import { buildTable, newTable, toHtml, toPlainText } from './table'

// PlantGrowth uit R. Tukey (statsmodels, gelijk aan R TukeyHSD): alleen trt1–trt2 verschilt (p = 0,012).
// agricolae::HSD.test geeft trt2 a, ctrl ab, trt1 b.
const ctrl = [4.17, 5.58, 5.18, 6.11, 4.5, 4.61, 5.17, 4.53, 5.33, 5.14]
const trt1 = [4.81, 4.17, 4.41, 3.59, 5.87, 3.83, 6.03, 4.89, 4.32, 4.69]
const trt2 = [6.31, 5.12, 5.54, 5.5, 5.37, 5.29, 4.92, 6.15, 5.8, 5.26]

describe('letters na Tukey', () => {
  it('PlantGrowth zoals R', () => {
    expect(tukeyLetters([ctrl, trt1, trt2])).toEqual(['ab', 'b', 'a'])
  })
  it('insert-absorb in eenduidige gevallen', () => {
    const chain = new Set(['0-1', '1-2', '2-3'])
    // Op volgorde van gemiddelde: alleen buren verschillen niet.
    expect(letterDisplay(4, (i, j) => !chain.has(`${i}-${j}`))).toEqual(['a', 'ab', 'bc', 'c'])
    expect(letterDisplay(3, () => true)).toEqual(['a', 'b', 'c'])
    expect(letterDisplay(3, () => false)).toEqual(['a', 'a', 'a'])
    // De groep met het hoogste gemiddelde (hier de laatste) krijgt a.
    expect(letterDisplay(3, () => true, [2, 0, 1])).toEqual(['b', 'c', 'a'])
  })
  it('in een tabel met gemiddelden, met een voetnoot', () => {
    const rows = [['Groep', ...Array.from({ length: 10 }, (_, i) => `Gewicht ${i + 1} (g)`)], ['ctrl', ...ctrl.map(String)], ['trt1', ...trt1.map(String)], ['trt2', ...trt2.map(String)]].map((r) => r.map((c) => c.replace('.', ',')))
    const ds = datasetFromRows('PG', rows, true)
    expect(ds.groups).toHaveLength(1)
    const t = buildTable(ds, { ...newTable(ds, 'means', 'T'), letters: true, meanSd: true }, 'nl')
    const col = t.keys.findIndex((k) => k.endsWith(':meanSd'))
    expect(t.rows.map((r) => r[col])).toEqual(['5,032 ± 0,583 ab', '4,661 ± 0,794 b', '5,526 ± 0,443 a'])
    expect(t.notes?.[0]).toMatch(/gemeenschappelijke letter/)
    expect(toHtml(t, 'Tabel 1.', '')).toContain('Tukey HSD')
  })
  it('in een staafdiagram', () => {
    const rows = [['Groep', ...Array.from({ length: 10 }, (_, i) => `Gewicht ${i + 1}`)], ['ctrl', ...ctrl.map(String)], ['trt1', ...trt1.map(String)], ['trt2', ...trt2.map(String)]]
    const ds = datasetFromRows('PG', rows.map((r) => r.map((c) => c.replace('.', ','))), true)
    const c = newChart(ds, 'bar', 'S')
    const spec = buildSpec(ds, { ...c, show: { ...c.show, significance: true }, starsMethod: 'letters' }, { locale: 'nl', words: { count: 'n', value: 'v' } }) as { layer: { data?: { values: { stars: string }[] } }[] }
    const marks = spec.layer.find((l) => l.data?.values?.[0]?.stars !== undefined)!
    expect(marks.data!.values.map((v) => v.stars)).toEqual(['ab', 'b', 'a'])
    expect(() => compile(spec as never)).not.toThrow()
  })
})

describe('kleuren, helften, voetnoten en afbeelding', () => {
  const ds = datasetFromRows('D', [['Monster', 'pH'], ['a', '4'], ['b', '5'], ['c', '6'], ['d', '7'], ['e', '9']], true)
  it('kleur op waarde: laagste wit, hoogste het donkerst', () => {
    const f = heatFills([[1, null], [3, 10], [5, 20]], 'columns')
    expect(f.map((r) => r[0])).toEqual(['FFFFFF', 'C6DBEF', '9ECAE1'])
    expect(f[0]![1]).toBeNull()
    expect(heatFills([[1], [1]], 'table')).toEqual([[null], [null]])
  })
  it('twee helften: de rest rechts, met een lijn ertussen', () => {
    const t = buildTable(ds, { ...newTable(ds, 'data', 'T'), halves: true, notes: 'Noot. Gemeten bij 20 °C.' }, 'nl')
    expect(t.headers).toEqual(['Monster', 'pH', 'Monster', 'pH'])
    expect(t.rows).toEqual([['a', '4', 'd', '7'], ['b', '5', 'e', '9'], ['c', '6', '', '']])
    expect(t.halfAt).toBe(2)
    expect(toHtml(t, '', '', { style: 'apa' })).toContain('border-left:0.75pt solid #808080')
    expect(toPlainText(t).endsWith('Noot. Gemeten bij 20 °C.')).toBe(true)
    expect(twoHalves({ ...t, rows: [['x']], values: [[null]] }).rows).toEqual([['x']])
  })
  it('tabel als SVG met kop, cellen en voetnoot', () => {
    const t = buildTable(ds, { ...newTable(ds, 'data', 'T'), heat: 'columns', notes: 'Noot & meer' }, 'nl')
    const svg = tableSvg(t, 'Tabel 1.', 'pH per monster', 'practicum')
    expect(svg.startsWith('<svg')).toBe(true)
    expect(svg).toContain('>Monster</text>')
    expect(svg).toContain('fill="#9ECAE1"')
    expect(svg).toContain('Noot &amp; meer')
    expect(new DOMParser().parseFromString(svg, 'image/svg+xml').querySelector('parsererror')).toBeNull()
  })
})
