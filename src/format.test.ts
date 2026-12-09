import { describe, expect, it } from 'vitest'
import { decimalsOf, fixed, maxDecimals, significant } from './format'

describe('getallen tonen', () => {
  it('telt decimalen zoals ingevoerd', () => {
    expect(decimalsOf('0,002')).toBe(3)
    expect(decimalsOf('12')).toBe(0)
    expect(decimalsOf('1.5')).toBe(1)
    expect(decimalsOf('fout')).toBe(0)
  })

  it('schrijft een decimale komma in het Nederlands en een punt in het Engels', () => {
    expect(fixed(0.10249, 4, 'nl')).toBe('0,1025')
    expect(fixed(0.10249, 4, 'en')).toBe('0.1025')
    expect(fixed(1234.5, 1, 'nl')).toBe('1234,5')
    expect(fixed(null, 2, 'nl')).toBe('')
  })

  it('rondt af op significante cijfers', () => {
    expect(significant(0.04997142857, 4, 'nl')).toBe('0,04997')
    expect(significant(1.9976190476, 4, 'en')).toBe('1.998')
  })
})

describe('grote datasets, gevonden bij de review', () => {
  it('telt decimalen in 300.000 cellen zonder vast te lopen', () => {
    const rows = Array.from({ length: 300_000 }, (_, i) => [String(i), '0,125'])
    expect(maxDecimals(rows, [0, 1])).toBe(3)
  })
})
