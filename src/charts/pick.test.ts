import { describe, expect, it } from 'vitest'
import { classify } from './pick'

const axis = (orient: string, role: string) => ({ mark: { role, group: { datum: { orient }, mark: { role: 'axis', group: { mark: { role: 'frame', name: 'concat_1_group' } } } } } })

describe('klikken in de grafiek: wat is aangeklikt', () => {
  it('herkent assen, astitels en het paneel van een figuur', () => {
    expect(classify(axis('left', 'axis-label'))).toEqual({ pick: { kind: 'axis', axis: 'y' }, panel: 1 })
    expect(classify(axis('bottom', 'axis-title')).pick).toEqual({ kind: 'axisTitle', axis: 'x' })
  })
  it('herkent punten, trendlijn, annotatie, titel en een leeg vlak', () => {
    expect(classify({ datum: { row: 3, series: 'Abs' }, mark: { role: 'mark' } }).pick).toEqual({ kind: 'point', row: 3, series: 'Abs' })
    expect(classify({ datum: { _k: 'trend' }, mark: { role: 'mark' } }).pick.kind).toBe('trend')
    expect(classify({ datum: { _k: 'eq' }, mark: { role: 'mark' } }).pick.kind).toBe('trend')
    expect(classify({ datum: { _k: 'note', id: 'n1' }, mark: { role: 'mark' } }).pick).toEqual({ kind: 'annotation', id: 'n1' })
    expect(classify({ mark: { role: 'title-text' } }).pick.kind).toBe('title')
    expect(classify({ mark: { role: 'legend-label', group: { mark: { role: 'legend-entry' } } } }).pick.kind).toBe('legend')
    expect(classify(null)).toEqual({ pick: { kind: 'background' }, panel: null })
  })
})
