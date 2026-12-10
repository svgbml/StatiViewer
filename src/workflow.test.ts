import { beforeEach, describe, expect, it } from 'vitest'
import { datasetFromRows } from './data/dataset'
import type { Project } from './projects'
import { REMIND_AFTER, applySetup, backupReminder, diffProjects, markBackup, snoozeBackup, suggestSetup } from './workflow'

const names = { chart: 'Grafiek 1', table: 'Tabel 1', test: 'Toets 1' }
const project = (ds = datasetFromRows('D', [['a'], ['1']], true)): Project => ({ id: 'p', name: 'P', createdAt: 0, updatedAt: 0, datasets: [ds] })

describe('voorstel na het plakken (v0.55.0)', () => {
  it('standaardreeks: spreidingsdiagram met rechte lijn, regressie en tabel, in één klik', () => {
    const ds = datasetFromRows('Bradford', [['Concentratie (mg/ml)', 'Absorbantie'], ['0', '0,012'], ['0,5', '0,281'], ['1', '0,551']], true)
    const s = suggestSetup(ds, names)!
    expect(s.kind).toBe('line')
    expect(s.chart.type).toBe('scatter')
    expect(s.chart.show.trendline).toBe(true)
    const p = project(ds)
    applySetup(p, ds, s)
    expect(ds.regression).toMatchObject({ x: `c:${ds.columns[0]!.id}`, y: `c:${ds.columns[1]!.id}`, origin: false })
    expect([p.charts!.length, p.tables!.length, p.tests ?? []]).toEqual([1, 1, []])
    expect(ds.currentOutput).toBe(s.chart.id)
    expect(ds.setupSeen).toBe(true)
  })

  it('drie behandelingen: staafdiagram, samenvatting en ANOVA; twee: t-toets', () => {
    const ds = datasetFromRows('Groei', [['ctrl', 'zout', 'suiker'], ['5,1', '4,2', '6,0'], ['4,9', '4,5', '5,8']], true)
    const s = suggestSetup(ds, names)!
    expect([s.kind, s.chart.type, s.table.kind, s.test?.kind, s.test?.series.length]).toEqual(['groups', 'bar', 'summary', 'anova', 3])
    const two = datasetFromRows('T', [['Naam', 'Voor', 'Na'], ['a', '5', '6'], ['b', '4', '7']], true)
    expect(suggestSetup(two, names)!.test?.kind).toBe('ttest')
    // Twee getalkolommen zonder x-reeks zijn twee groepen, geen lijn (browsertest v0.55.1).
    const groups = datasetFromRows('G', [['Controle', 'Behandeld'], ['5,1', '6,2'], ['4,9', '6,0'], ['5,3', '6,4']], true)
    expect([suggestSetup(groups, names)!.kind, suggestSetup(groups, names)!.test?.kind]).toEqual(['groups', 'ttest'])
    // Met een oplopende eerste kolom wel een lijn, ook zonder herkende grootheid.
    const xy = datasetFromRows('XY', [['a', 'b'], ['1', '2,1'], ['2', '3,9'], ['3', '6,2']], true)
    expect(suggestSetup(xy, names)!.kind).toBe('line')
  })

  it('één meetkolom: histogram; lege dataset: geen voorstel', () => {
    expect(suggestSetup(datasetFromRows('H', [['Lengte (cm)'], ['12'], ['14']], true), names)!.chart.type).toBe('histogram')
    expect(suggestSetup(datasetFromRows('L', [['a', 'b'], ['', '']], true), names)).toBeNull()
  })
})

describe('twee versies vergelijken (v0.55.0)', () => {
  it('vindt hernoemde datasets, gewijzigde cellen, nieuwe kolommen en grafieken', () => {
    const ds = datasetFromRows('Proef', [['x', 'y'], ['1', '2'], ['3', '4']], true)
    const before = project(ds)
    const after: Project = JSON.parse(JSON.stringify(before))
    after.datasets[0]!.name = 'Proef 2'
    after.datasets[0]!.rows[1]![1] = '5'
    after.datasets[0]!.rows.push(['5', '6'])
    after.datasets[0]!.columns.push({ id: 'z', name: 'z', unit: '', kind: 'number', group: null } as never)
    after.charts = [{ id: 'c', name: 'Grafiek 1' } as never]
    expect(diffProjects(before, after)).toEqual([
      { kind: 'datasetRenamed', from: 'Proef', to: 'Proef 2' },
      { kind: 'columnAdded', dataset: 'Proef 2', name: 'z' },
      { kind: 'rows', dataset: 'Proef 2', from: 2, to: 3 },
      { kind: 'cells', dataset: 'Proef 2', changed: 1, examples: [{ row: 2, column: 'y', from: '4', to: '5' }] },
      { kind: 'outputAdded', type: 'charts', name: 'Grafiek 1' },
    ])
    expect(diffProjects(before, before)).toEqual([])
  })
})

describe('herinnering voor een reservekopie (v0.55.0)', () => {
  beforeEach(() => localStorage.clear())
  const day = 24 * 3600_000

  it('na een week met wijzigingen zonder reservekopie, niet na een verse kopie of uitstel', () => {
    const p = { ...project(), createdAt: 0, updatedAt: 8 * day }
    expect(backupReminder(p, 8 * day)).toBe(8)
    expect(backupReminder(p, REMIND_AFTER - 1)).toBeNull()
    markBackup(p.id, 8 * day)
    expect(backupReminder({ ...p, updatedAt: 9 * day }, 9 * day)).toBeNull()
    expect(backupReminder({ ...p, updatedAt: 16 * day }, 16 * day)).toBe(8)
    snoozeBackup(p.id, 16 * day)
    expect(backupReminder({ ...p, updatedAt: 16 * day }, 17 * day)).toBeNull()
    expect(backupReminder({ ...p, updatedAt: 16 * day }, 20 * day)).toBe(12)
  })
})
