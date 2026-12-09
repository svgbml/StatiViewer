import { describe, expect, it } from 'vitest'
import en from './en.json'
import nl from './nl.json'

function keys(obj: object, prefix = ''): string[] {
  return Object.entries(obj).flatMap(([k, v]) => (typeof v === 'object' && v ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`]))
}
/** Elke invulplek één keer: een meervoudsvorm (`… viel | … vielen`) herhaalt ze. */
function placeholders(obj: object, prefix = ''): Record<string, string> {
  return Object.fromEntries(
    Object.entries(obj).flatMap(([k, v]) =>
      typeof v === 'object' && v ? Object.entries(placeholders(v, `${prefix}${k}.`)) : [[`${prefix}${k}`, [...new Set([...String(v).matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].sort().join(',')]],
    ),
  )
}

describe('vertalingen', () => {
  it('Engels heeft precies dezelfde teksten als Nederlands', () => {
    expect(keys(en).sort()).toEqual(keys(nl).sort())
  })

  it('gebruikt in beide talen dezelfde invulplekken', () => {
    expect(placeholders(en)).toEqual(placeholders(nl))
  })
})
