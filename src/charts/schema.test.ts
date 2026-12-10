import { describe, expect, it } from 'vitest'
import { layoutSchema, newSchema, newStep, presetSteps, schemaSvg, wrap } from './schema'

describe('schema (v0.34.0)', () => {
  it('breekt tekst op woorden en splitst te lange woorden', () => {
    expect(wrap('vermenigvuldigen van het doelfragment', 16)).toEqual(['vermenigvuldigen', 'van het', 'doelfragment'])
    expect(wrap('a b c', 3)).toEqual(['a b', 'c'])
    expect(wrap('desoxyribonucleïnezuur', 10)).toEqual(['desoxyrib-', 'onucleïne-', 'zuur'])
    expect(wrap('  ', 10)).toEqual([])
    expect(wrap('regel een\nregel twee', 20)).toEqual(['regel een', 'regel twee'])
  })

  it('zet stappen op een rij met pijlen van blok naar blok', () => {
    const s = newSchema('S', presetSteps('sanger', 'nl').slice(0, 3))
    s.perRow = 3
    const L = layoutSchema(s)
    expect(L.boxes.map((b) => b.y)).toEqual([L.boxes[0]!.y, L.boxes[0]!.y, L.boxes[0]!.y])
    expect(L.arrows).toHaveLength(2)
    for (const [i, a] of L.arrows.entries()) {
      expect(a.vertical).toBe(false)
      expect(a.x1).toBe(L.boxes[i]!.x + L.boxes[i]!.w)
      expect(a.x2).toBe(L.boxes[i + 1]!.x)
    }
    expect(L.width).toBe(L.boxes[2]!.x + L.boxes[2]!.w + L.boxes[0]!.x)
  })

  it('loopt bij meer stappen als een slang terug, met een pijl naar beneden', () => {
    const s = newSchema('S', presetSteps('sanger', 'nl'))
    s.perRow = 4
    const L = layoutSchema(s)
    const [a, b, c, d, e, f] = L.boxes
    expect(a!.x).toBeLessThan(b!.x)
    expect(d!.x).toBeGreaterThan(c!.x)
    // Rij 2 begint rechts onder het laatste blok van rij 1 en loopt naar links.
    expect(e!.x).toBe(d!.x)
    expect(e!.y).toBeGreaterThan(d!.y)
    expect(f!.x).toBeLessThan(e!.x)
    expect(L.arrows[3]).toMatchObject({ vertical: true, x1: d!.x + d!.w / 2, y1: d!.y + d!.h, x2: e!.x + e!.w / 2, y2: e!.y })
    // Pijl naar links: van de linkerkant van e naar de rechterkant van f.
    expect(L.arrows[4]).toMatchObject({ vertical: false, x1: e!.x, x2: f!.x + f!.w })
  })

  it('één per rij is een kolom onder elkaar', () => {
    const s = newSchema('S', presetSteps('growth', 'en'))
    s.perRow = 1
    const L = layoutSchema(s)
    expect(new Set(L.boxes.map((b) => b.x)).size).toBe(1)
    expect(L.arrows.every((a) => a.vertical)).toBe(true)
  })

  it('maakt geldige SVG en escapet alle tekst', () => {
    const evil = newStep('<script>alert(1)</script>', 'a & b "c"', '</text><image href=x onerror=alert(1)>')
    const s = newSchema('S', [evil, newStep('B')])
    s.steps[1]!.fill = 'url(javascript:alert(1))'
    const svg = schemaSvg(s)
    expect(svg).not.toContain('<script')
    expect(svg).not.toContain('<image')
    expect(svg).toContain('&lt;script&gt;')
    expect(svg).toContain('a &amp; b &quot;c&quot;')
    expect(svg).not.toContain('javascript')
    const doc = new DOMParser().parseFromString(svg, 'image/svg+xml')
    expect(doc.getElementsByTagName('parsererror')).toHaveLength(0)
    expect(doc.getElementsByTagName('rect').length).toBe(3)
    expect(doc.getElementsByTagName('line').length).toBe(1)
  })

  it('tekent ruit en afgeronde blokken', () => {
    const s = newSchema('S', [{ ...newStep('Start'), shape: 'round' }, { ...newStep('Goed?'), shape: 'diamond' }])
    const svg = schemaSvg(s)
    expect(svg).toContain('<polygon')
    expect(svg).toMatch(/rx="(\d+(\.\d+)?)"/)
  })

  it('heeft de voorbeelden in beide talen met even veel stappen', () => {
    for (const name of ['sanger', 'growth', 'elisa']) expect(presetSteps(name, 'nl').length).toBe(presetSteps(name, 'en').length)
    expect(presetSteps('sanger', 'nl').map((s) => s.label)).toContain('Sanger-sequencing')
    expect(presetSteps('onbekend', 'nl')).toEqual([])
  })
})
