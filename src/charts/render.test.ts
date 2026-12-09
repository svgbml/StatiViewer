import { describe, expect, it } from 'vitest'

import { makeGuidesInteractive } from './render'

describe('makeGuidesInteractive', () => {
  it('zet assen, legenda en titel aan, ook in panelen', () => {
    const spec = makeGuidesInteractive({
      title: 'T',
      axes: [{ scale: 'x', labels: false, grid: true }, { scale: 'x', title: 'a' }],
      legends: [{ title: 'c', encode: { symbols: { update: { opacity: { value: 0.7 } } } } }],
      marks: [{ type: 'group', axes: [{ scale: 'y', title: 'b' }] }],
    }) as never as Record<string, any>
    expect(spec.title).toEqual({ text: 'T', encode: { title: { interactive: true }, subtitle: { interactive: true } } })
    expect(spec.axes[0].encode).toBeUndefined()
    expect(spec.axes[1].encode.labels).toEqual({ interactive: true })
    expect(spec.legends[0].encode.symbols).toEqual({ update: { opacity: { value: 0.7 } }, interactive: true })
    expect(spec.marks[0].axes[0].encode.title).toEqual({ interactive: true })
  })

  it('zet een titel met oude encode-vorm onder "title"', () => {
    const spec = makeGuidesInteractive({ title: { text: 'T', encode: { update: { fontSize: { value: 9 } } } } }) as never as Record<string, any>
    expect(spec.title.encode.title).toEqual({ update: { fontSize: { value: 9 } }, interactive: true })
  })
})
