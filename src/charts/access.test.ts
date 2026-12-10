import { describe, expect, it } from 'vitest'
import { compile } from 'vega-lite'
import { datasetFromRows } from '../data/dataset'
import { altFacts, chartAdvice, dataTable } from './access'
import { buildSpec, newChart } from './builder'

const words = { count: 'Aantal', value: 'Waarde' }
const fmt = (v: number) => String(v).replace('.', ',')

describe('grafiekadvies', () => {
  const groups = datasetFromRows('G', [['Behandeling', 'Groei 1', 'Groei 2', 'Groei 3'], ['A', '1', '2', '3'], ['B', '4', '5', '6'], ['C', '2', '2', '3']], true)
  it('staaf met drie herhalingen: waarschuwing en een beeswarm als beter', () => {
    const c = newChart(groups, 'bar', 'S')
    expect(c.y[0]).toMatch(/^g:/)
    const v = chartAdvice(groups, c)
    expect(v.warning).toBe('barFewReps')
    expect(v.params).toEqual({ n: 3 })
    expect(v.better[0]).toEqual({ type: 'beeswarm', reason: 'fewReps', params: { n: 3 } })
    // Met de losse punten erbij vervalt de waarschuwing.
    expect(chartAdvice(groups, { ...c, show: { ...c.show, points: true } }).warning).toBeNull()
  })
  it('taart met te veel stukken, lijn bij tijd', () => {
    const many = datasetFromRows('P', [['Soort', 'Aantal'], ...'abcdefg'.split('').map((s, i) => [s, String(i + 1)])], true)
    expect(chartAdvice(many, newChart(many, 'pie', 'T')).warning).toBe('pieSlices')
    const time = datasetFromRows('T', [['Tijd (min)', 'OD'], ['0', '0,1'], ['10', '0,2'], ['20', '0,4']], true)
    const v = chartAdvice(time, newChart(time, 'scatter', 'S'))
    expect(v.warning).toBeNull()
    expect(v.better.map((a) => a.type)).toEqual(['line'])
  })
})

describe('alt-tekst en tabel voor schermlezers', () => {
  const ds = datasetFromRows('Bradford', [['Concentratie (µg/ml)', 'Absorbantie'], ['0', '0,02'], ['500', '0,61'], ['1000', '1,21']], true)
  it('spreiding: stijgt van … tot …, met r', () => {
    const f = altFacts(ds, newChart(ds, 'scatter', 'S'), fmt)
    expect(f.kind).toBe('xy_up')
    expect(f.params).toMatchObject({ y: 'Absorbantie', x: 'Concentratie (µg/ml)', n: 3, y0: '0,02', x0: '0', y1: '1,21', x1: '1000', r: '1' })
  })
  it('staaf: hoogste en laagste', () => {
    const b = datasetFromRows('B', [['Plek', 'pH'], ['Sloot', '6,8'], ['Vijver', '7,9'], ['Plas', '5,1']], true)
    expect(altFacts(b, newChart(b, 'bar', 'B'), fmt)).toEqual({ kind: 'bar', params: { y: 'pH', x: 'Plek', k: 3, hi: 'Vijver', hiV: '7,9', lo: 'Plas', loV: '5,1' } })
  })
  it('gegevenstabel met kopjes en eenheden', () => {
    const t = dataTable(ds, newChart(ds, 'scatter', 'S'))
    expect(t.head).toEqual(['Concentratie (µg/ml)', 'Absorbantie'])
    expect(t.rows[1]).toEqual(['500', '0,61'])
  })
})

describe('met en zonder uitgesloten punten', () => {
  it('twee panelen naast elkaar die compileren', () => {
    const ds = datasetFromRows('D', [['x', 'y'], ['1', '2'], ['2', '4'], ['3', '⊘9'], ['4', '8']], true)
    const c = { ...newChart(ds, 'scatter', 'S'), compare: true }
    const spec = buildSpec(ds, c, { locale: 'nl', words: { ...words, withAll: 'Alle punten', withoutExcluded: 'Zonder' } }) as { hconcat: { title: { text: string }; data: { values: unknown[] } }[] }
    expect(spec.hconcat.map((p) => p.title.text)).toEqual(['Alle punten', 'Zonder'])
    expect(spec.hconcat[0]!.data.values.length).toBe(spec.hconcat[1]!.data.values.length + 1)
    expect(() => compile(spec as never)).not.toThrow()
    // Zonder uitgesloten punten in de gegevens blijft het één grafiek.
    const plain = datasetFromRows('D', [['x', 'y'], ['1', '2'], ['2', '4']], true)
    expect('hconcat' in buildSpec(plain, { ...newChart(plain, 'scatter', 'S'), compare: true }, { locale: 'nl', words })).toBe(false)
  })
})
