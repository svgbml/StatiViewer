import { ref } from 'vue'

/** Er staat een nieuwe versie klaar; de site vraagt of je wilt herladen (v0.38.0, ADR 0030). */
export const updateReady = ref<ServiceWorker | null>(null)

export function registerServiceWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL })
      .then((reg) => {
        const watchWorker = (w: ServiceWorker | null) => {
          if (!w) return
          w.addEventListener('statechange', () => {
            // Alleen een melding als er al een versie draaide; bij het eerste bezoek is er niets te verversen.
            if (w.state === 'installed' && navigator.serviceWorker.controller) updateReady.value = w
          })
        }
        if (reg.waiting && navigator.serviceWorker.controller) updateReady.value = reg.waiting
        reg.addEventListener('updatefound', () => watchWorker(reg.installing))
      })
      .catch(() => undefined)
  })
  let reloading = false
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading || !updateReady.value) return
    reloading = true
    location.reload()
  })
}

/** Nieuwe versie gebruiken: de wachtende service worker neemt het over, daarna herlaadt de pagina. */
export function applyUpdate() {
  updateReady.value?.postMessage('skipWaiting')
}
