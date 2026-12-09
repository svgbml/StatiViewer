import { describe, expect, it } from 'vitest'
import { outputLocales } from './output'

describe('uitvoertaal', () => {
  it('volgt standaard de taal van de site', () => {
    expect(outputLocales('nl', {})).toEqual({ words: 'nl', numbers: 'nl' })
    expect(outputLocales('en', { lang: null })).toEqual({ words: 'en', numbers: 'en' })
  })

  it('geeft een Engelse grafiek een decimale punt terwijl de site Nederlands is', () => {
    expect(outputLocales('nl', { lang: 'en' })).toEqual({ words: 'en', numbers: 'en' })
  })

  it('laat het decimaalteken los van de taal overschrijven', () => {
    expect(outputLocales('nl', { lang: 'en', decimal: ',' })).toEqual({ words: 'en', numbers: 'nl' })
    expect(outputLocales('nl', { decimal: '.' })).toEqual({ words: 'nl', numbers: 'en' })
  })
})
