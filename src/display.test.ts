import { describe, expect, it } from 'vitest'
import { applyDisplay, readDisplay, resolvedTheme } from './display'

describe('weergave', () => {
  it('leest bewaarde instellingen en valt terug bij onzin', () => {
    expect(readDisplay('{"theme":"dark","large":true,"contrast":false}')).toEqual({ theme: 'dark', large: true, contrast: false })
    expect(readDisplay('{"theme":"paars","large":"ja"}').theme).toBe('system')
    expect(readDisplay('{"theme":"paars","large":"ja"}').large).toBe(false)
    expect(readDisplay('geen json').theme).toBe('system')
    expect(readDisplay(null)).toEqual({ theme: 'system', large: false, contrast: false })
  })
  it('zet het thema, contrast en tekstgrootte op de pagina', () => {
    const root = document.createElement('html')
    applyDisplay({ theme: 'dark', large: true, contrast: true }, root)
    expect(root.dataset).toMatchObject({ theme: 'dark', contrast: 'high', text: 'large' })
    applyDisplay({ theme: 'light', large: false, contrast: false }, root)
    expect(root.dataset.theme).toBe('light')
    expect(root.dataset.contrast).toBeUndefined()
    expect(root.dataset.text).toBeUndefined()
  })
  it('systeem volgt het besturingssysteem (jsdom heeft geen voorkeur: licht)', () => {
    expect(resolvedTheme({ theme: 'system', large: false, contrast: false })).toBe('light')
  })
})
