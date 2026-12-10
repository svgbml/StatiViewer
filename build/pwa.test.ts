import { describe, expect, it } from 'vitest'
import { createHash } from 'node:crypto'
import { contentSecurityPolicy, precacheList, serviceWorkerSource } from './pwa'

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

describe('Content-Security-Policy', () => {
  it('staat alleen het eigen inline script toe, op hash', () => {
    const code = "document.documentElement.dataset.theme = 'dark'"
    const csp = contentSecurityPolicy(`<head><script>${code}</script><script type="module" src="/a.js"></script></head>`)
    const hash = createHash('sha256').update(code).digest('base64')
    expect(csp).toContain(`script-src 'self' 'unsafe-eval' 'sha256-${hash}'`)
    expect(csp.split('; ').find((d) => d.startsWith('script-src'))).not.toContain('unsafe-inline')
    expect(csp).toContain("object-src 'none'")
    expect(csp).toContain('connect-src \'self\' data: blob: https://docs.google.com')
    expect(csp.split('; ').find((d) => d.startsWith('connect-src'))).toContain('https://api.anthropic.com')
  })
})
