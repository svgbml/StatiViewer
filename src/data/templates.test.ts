import { describe, expect, it } from 'vitest'
import { newChart } from '../charts/builder'
import { TEMPLATE_CHART, templateDataset } from './templates'

describe('sjablonen', () => {
  it('maakt een standaardreeks met concentratie op x en drie herhalingen op y', () => {
    const ds = templateDataset('standard', 'S', 'nl')
    expect(ds.rows).toHaveLength(6)
    expect(ds.groups.map((g) => g.name)).toEqual(['Abs'])
    const chart = newChart(ds, TEMPLATE_CHART.standard, 'G')
    expect(chart.x).toBe(`c:${ds.columns[0]!.id}`)
    expect(chart.y).toEqual([`g:${ds.groups[0]!.id}`])
  })

  it('maakt een groeicurve met tijd op x', () => {
    const ds = templateDataset('growth', 'G', 'en')
    expect(ds.columns[0]).toMatchObject({ name: 'Time', unit: 'h' })
    expect(newChart(ds, 'line', 'G').x).toBe(`c:${ds.columns[0]!.id}`)
  })

  it('maakt twee groepen met de namen al ingevuld', () => {
    const ds = templateDataset('groups', 'T', 'nl')
    expect(ds.rows.map((r) => r[0])).toEqual(['Controle', 'Behandeld'])
    expect(ds.columns[0]!.kind).toBe('text')
    expect(newChart(ds, 'bar', 'G').x).toBe(`c:${ds.columns[0]!.id}`)
  })
})
