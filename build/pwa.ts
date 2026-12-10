import type { Plugin } from 'vite'

/**
 * Werken zonder internet (v0.38.0, ADR 0030): schrijft na het bouwen een service worker met de lijst van
 * bestanden die meteen in de cache gaan. Tekstherkenning, de PDF-maker met lettertypen, PowerPoint en de
 * interactieve HTML-export gaan er niet in (samen ruim 8 MB); die komen pas in de cache als je ze een keer
 * gebruikt hebt. Elke versie heeft een eigen cache; oude caches worden bij het activeren opgeruimd.
 */
export const LAZY_ONLY = /tesseract|worker\.min|(^|\/)ocr[-/]|traineddata|(^|\/)pdf-|LiberationSerif|htmlExport|pptxgen/

export function precacheList(files: string[]) {
  return ['./', ...files.filter((f) => !LAZY_ONLY.test(f) && !f.endsWith('.map') && f !== 'sw.js').sort()]
}

export function serviceWorkerSource(version: string, precache: string[]) {
  return `// Gemaakt bij het bouwen (build/pwa.ts). Versie ${version}.
const CACHE = 'stativiewer-${version}'
const PRECACHE = ${JSON.stringify(precache)}
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)))
})
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('stativiewer-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()))
})
self.addEventListener('message', (e) => {
  if (e.data === 'skipWaiting') self.skipWaiting()
})
self.addEventListener('fetch', (e) => {
  const req = e.request
  const url = new URL(req.url)
  // Alleen de eigen bestanden; Google Sheets en andere sites gaan gewoon over het netwerk.
  if (req.method !== 'GET' || url.origin !== self.location.origin || !url.pathname.startsWith(new URL(self.registration.scope).pathname)) return
  if (req.mode === 'navigate') {
    // De pagina: eerst het netwerk (nieuwste versie), zonder internet de bewaarde.
    e.respondWith(fetch(req).catch(() => caches.match('./', { ignoreSearch: true }).then((r) => r || caches.match('index.html'))))
    return
  }
  // Bestanden met een hash in de naam veranderen nooit: eerst de cache, anders ophalen en bewaren.
  e.respondWith(
    caches.match(req).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok && res.type === 'basic') {
            const copy = res.clone()
            caches.open(CACHE).then((c) => c.put(req, copy))
          }
          return res
        }),
    ),
  )
})
`
}

export function pwa(version: string): Plugin {
  return {
    name: 'stativiewer-pwa',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      const files = Object.keys(bundle)
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: serviceWorkerSource(version, precacheList([...files, 'manifest.webmanifest', 'favicon.svg', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png'])) })
    },
  }
}
