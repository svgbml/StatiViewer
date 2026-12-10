import { describe, expect, it } from 'vitest'
import { precacheList, serviceWorkerSource } from './pwa'

describe('service worker', () => {
  it('laat zware, zelden gebruikte onderdelen uit de eerste cache', () => {
    const list = precacheList([
      'index.html',
      'assets/index-abc.js',
      'assets/index-abc.css',
      'assets/tesseract-core-x.wasm',
      'assets/worker.min-1.js',
      'assets/ocr-2.js',
      'assets/nld.traineddata',
      'assets/pdf-3.js',
      'assets/LiberationSerif-Regular-4.ttf',
      'assets/htmlExport-5.js',
      'assets/pptxgen.es-6.js',
      'assets/index-abc.js.map',
      'sw.js',
    ])
    expect(list).toEqual(['./', 'assets/index-abc.css', 'assets/index-abc.js', 'index.html'])
  })
  it('maakt geldige code met een cache per versie', () => {
    const src = serviceWorkerSource('v1.2.3', ['./', 'a.js'])
    expect(src).toContain("const CACHE = 'stativiewer-v1.2.3'")
    expect(src).toContain('["./","a.js"]')
    expect(() => new Function(src)).not.toThrow()
  })
})
