import { describe, expect, it } from 'vitest'

import type { Project } from '../projects'
import { ProjectFileError, parseProject, projectFromHash, serializeProject, shareHash, uniqueName } from './projectFile'

const project: Project = {
  id: 'p1',
  name: 'Proef',
  createdAt: 1,
  updatedAt: 2,
  datasets: [
    {
      id: 'd1',
      name: 'Reeks',
      columns: [
        { id: 'c1', name: 'Conc', unit: 'mg/L', kind: 'number', group: null },
        { id: 'c2', name: 'Abs', unit: '', kind: 'number', group: 'g1' },
      ],
      groups: [{ id: 'g1', name: 'Abs' }],
      rows: [['0', '0,01'], ['1', '⊘0,5']],
      notes: 'Gemeten bij 595 nm',
      currentOutput: 'x',
    },
  ],
  currentDatasetId: 'd1',
  charts: [{ id: 'ch1', datasetId: 'd1', name: 'G' } as never, { id: 'ch2', datasetId: 'weg', name: 'H' } as never],
  tables: [],
  tests: [],
  figures: [{ id: 'f1', name: 'F', panels: ['ch1', 5], columns: 2, letters: true, caption: '' } as never],
  currentFigureId: 'f1',
}

describe('projectbestand', () => {
  it('bewaart en leest een project terug, zonder wat alleen voor dit tabblad geldt', () => {
    const back = parseProject(serializeProject(project))
    expect(back.name).toBe('Proef')
    expect(back.datasets[0]!.rows).toEqual([['0', '0,01'], ['1', '⊘0,5']])
    expect(back.datasets[0]!.notes).toBe('Gemeten bij 595 nm')
    expect(back.datasets[0]!.currentOutput).toBeUndefined()
    expect(back.currentFigureId).toBeUndefined()
    // Een grafiek bij een dataset die er niet is, valt weg; een paneel-id dat geen tekst is ook.
    expect(back.charts!.map((c) => c.id)).toEqual(['ch1'])
    expect(back.figures![0]!.panels).toEqual(['ch1'])
  })

  it('weigert iets dat geen projectbestand is, of van een nieuwere versie', () => {
    expect(() => parseProject('hallo')).toThrow(ProjectFileError)
    expect(() => parseProject('{"format":"iets"}')).toThrow(/format/)
    expect(() => parseProject(JSON.stringify({ format: 'stativiewer', version: 99, project: {} }))).toThrow(/version/)
  })

  it('maakt van rare cellen tekst en past rijen aan het aantal kolommen aan', () => {
    const raw = JSON.parse(serializeProject(project))
    raw.project.datasets[0].rows = [[1, { a: 1 }, 'x'], 'geen rij', ['2']]
    raw.project.datasets[0].columns[1].group = 'bestaat-niet'
    const d = parseProject(JSON.stringify(raw)).datasets[0]!
    expect(d.rows).toEqual([['1', ''], ['2', '']])
    expect(d.columns[1]!.group).toBeNull()
  })

  it('houdt van opmerkingen, kleuren en verborgen rijen alleen wat klopt (v0.24.0)', () => {
    const raw = JSON.parse(serializeProject(project))
    const d0 = raw.project.datasets[0]
    const col = d0.columns[0].id
    d0.cells = { [`0:${col}`]: { note: 'x'.repeat(3000), color: 'red' }, [`1:${col}`]: { color: 'url(javascript:alert(1))' }, [`99:${col}`]: { note: 'weg' }, 'a:b': { note: 'weg' } }
    d0.hiddenRows = [0, 0, -1, 'x', 99]
    d0.columns[1].hidden = 'ja'
    const d = parseProject(JSON.stringify(raw)).datasets[0]!
    expect(Object.keys(d.cells!)).toEqual([`0:${col}`])
    expect(d.cells![`0:${col}`]!.note).toHaveLength(2000)
    expect(d.cells![`0:${col}`]!.color).toBe('red')
    expect(d.hiddenRows).toEqual([0])
    expect(d.columns[1]!.hidden).toBeUndefined()
  })

  it('houdt van schema\'s alleen bekende vormen en kleuren (v0.34.0)', () => {
    const text = serializeProject({
      ...project,
      currentSchemaId: 's1',
      schemas: [
        { id: 's1', name: 'PCR', perRow: 99, caption: 'c', fontSize: 'groot', steps: [{ id: 'a', label: 'PCR', note: 'x'.repeat(5000), shape: '<script>', fill: 'red', arrow: 5 }, 'kapot'] } as never,
        { name: 'zonder id' } as never,
      ],
    })
    const back = parseProject(text)
    expect(back.currentSchemaId).toBeUndefined()
    expect(back.schemas).toHaveLength(1)
    const s = back.schemas![0]!
    expect(s).toMatchObject({ id: 's1', name: 'PCR', perRow: 12, fontSize: 13 })
    expect(s.steps).toHaveLength(1)
    expect(s.steps[0]).toMatchObject({ label: 'PCR', shape: 'box', fill: '#FFFFFF', arrow: '' })
    expect(s.steps[0]!.note).toHaveLength(1000)
  })

  it('haalt __proto__-sleutels weg', () => {
    const text = serializeProject(project).replace('"name":"Proef"', '"name":"Proef","__proto__":{"polluted":true}')
    const back = parseProject(text) as unknown as Record<string, unknown>
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
    expect(Object.keys(back)).not.toContain('__proto__')
  })

  it('geeft een vrije naam', () => {
    expect(uniqueName('Proef', ['Andere'])).toBe('Proef')
    expect(uniqueName('Proef', ['Proef', 'Proef (2)'])).toBe('Proef (3)')
  })
})

describe('deellink', () => {
  it('pakt een project in en weer uit', async () => {
    const hash = await shareHash(project)
    expect(hash.startsWith('p=')).toBe(true)
    expect(hash).toMatch(/^p=[A-Za-z0-9_-]+$/)
    const back = await projectFromHash('#' + hash)
    expect(back.datasets[0]!.rows).toEqual(project.datasets[0]!.rows)
  })
  it('weigert een kapotte link', async () => {
    await expect(projectFromHash('#p=!!!')).rejects.toThrow(ProjectFileError)
    await expect(projectFromHash('#p=AAAA')).rejects.toThrow(ProjectFileError)
  })
})
