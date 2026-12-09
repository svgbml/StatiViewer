const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})

export function crc32(bytes: Uint8Array) {
  let c = 0xffffffff
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff]! ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function u32(n: number) {
  return [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff]
}

/**
 * Zet de resolutie in een PNG (pHYs-blok), zodat Word en PowerPoint het plaatje
 * op de gekozen afmeting tonen in plaats van uit te gaan van 96 dpi.
 */
export function setPngDpi(png: Uint8Array, dpi: number): Uint8Array {
  const ppm = Math.round(dpi / 0.0254)
  const type = [0x70, 0x48, 0x59, 0x73] // pHYs
  const data = [...u32(ppm), ...u32(ppm), 1]
  const chunk = new Uint8Array([...u32(9), ...type, ...data, ...u32(crc32(new Uint8Array([...type, ...data])))])

  // Na de handtekening (8) komt IHDR: lengte (4) + type (4) + 13 bytes + crc (4).
  const afterIhdr = 8 + 4 + 4 + 13 + 4
  const parts: Uint8Array[] = [png.subarray(0, afterIhdr), chunk]
  let i = afterIhdr
  while (i < png.length) {
    const length = new DataView(png.buffer, png.byteOffset + i).getUint32(0)
    const name = String.fromCharCode(...png.subarray(i + 4, i + 8))
    const end = i + 12 + length
    if (name !== 'pHYs') parts.push(png.subarray(i, end))
    i = end
  }
  const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0))
  let at = 0
  for (const p of parts) {
    out.set(p, at)
    at += p.length
  }
  return out
}

/** Geeft een SVG een vaste afmeting in centimeters; de verhouding blijft gelijk. */
export function sizeSvg(svg: string, widthCm: number) {
  return svg.replace(/<svg\b[^>]*>/, (tag) => {
    const w = Number(tag.match(/\swidth="([\d.]+)"/)?.[1])
    const h = Number(tag.match(/\sheight="([\d.]+)"/)?.[1])
    if (!w || !h) return tag
    const heightCm = (widthCm * h) / w
    let out = tag.replace(/\swidth="[\d.]+"/, ` width="${widthCm}cm"`).replace(/\sheight="[\d.]+"/, ` height="${+heightCm.toFixed(3)}cm"`)
    if (!/viewBox=/.test(out)) out = out.replace('<svg', `<svg viewBox="0 0 ${w} ${h}"`)
    return out
  })
}

/** Hoeveel keer groter de grafiek getekend moet worden voor deze breedte en resolutie. */
export function scaleFor(pixelWidth: number, widthCm: number, dpi: number) {
  return ((widthCm / 2.54) * dpi) / pixelWidth
}
