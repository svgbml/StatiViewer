import { describe, expect, it } from 'vitest'
import { crc32, scaleFor, setPngDpi, sizeSvg } from './image'

// Een PNG van 1 bij 1 pixel.
const PNG = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0))

function chunks(png: Uint8Array) {
  const out: { name: string; data: Uint8Array; crc: number }[] = []
  let i = 8
  while (i < png.length) {
    const view = new DataView(png.buffer, png.byteOffset)
    const length = view.getUint32(i)
    out.push({ name: String.fromCharCode(...png.subarray(i + 4, i + 8)), data: png.subarray(i + 8, i + 8 + length), crc: view.getUint32(i + 8 + length) })
    i += 12 + length
  }
  return out
}

describe('PNG met resolutie', () => {
  it('rekent dezelfde CRC als de PNG-standaard', () => {
    expect(crc32(new TextEncoder().encode('IEND'))).toBe(0xae426082)
  })

  it('zet een pHYs-blok met 300 dpi direct na IHDR', () => {
    const c = chunks(setPngDpi(PNG, 300))
    expect(c.map((x) => x.name)).toEqual(['IHDR', 'pHYs', 'IDAT', 'IEND'])
    const phys = new DataView(c[1]!.data.buffer, c[1]!.data.byteOffset)
    expect(phys.getUint32(0)).toBe(11811)
    expect(phys.getUint32(4)).toBe(11811)
    expect(c[1]!.data[8]).toBe(1)
    const typeAndData = new Uint8Array([...new TextEncoder().encode('pHYs'), ...c[1]!.data])
    expect(c[1]!.crc).toBe(crc32(typeAndData))
  })

  it('vervangt een bestaand pHYs-blok', () => {
    const c = chunks(setPngDpi(setPngDpi(PNG, 150), 600))
    expect(c.filter((x) => x.name === 'pHYs')).toHaveLength(1)
    expect(new DataView(c[1]!.data.buffer, c[1]!.data.byteOffset).getUint32(0)).toBe(23622)
  })
})

describe('SVG met afmeting', () => {
  it('zet breedte en hoogte in centimeters met dezelfde verhouding', () => {
    const svg = sizeSvg('<svg xmlns="http://www.w3.org/2000/svg" width="500" height="250" viewBox="0 0 500 250"><g/></svg>', 15)
    expect(svg).toContain('width="15cm"')
    expect(svg).toContain('height="7.5cm"')
    expect(svg).toContain('viewBox="0 0 500 250"')
  })

  it('voegt een viewBox toe als die ontbreekt', () => {
    expect(sizeSvg('<svg width="100" height="50"></svg>', 10)).toContain('viewBox="0 0 100 50"')
  })
})

describe('schaal', () => {
  it('tekent 15 cm bij 300 dpi met genoeg pixels', () => {
    expect(scaleFor(500, 15, 300) * 500).toBeCloseTo((15 / 2.54) * 300, 6)
  })
})
