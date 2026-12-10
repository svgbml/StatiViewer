import { reactive, watch } from 'vue'

/**
 * Weergave (v0.38.0, ADR 0030): licht, donker of zoals het systeem, grotere tekst en hoog contrast.
 * Bewaard in deze browser; index.html zet het thema al voor de site laadt, zodat er niets wit flitst.
 */
export type Theme = 'system' | 'light' | 'dark'
export interface Display {
  theme: Theme
  large: boolean
  contrast: boolean
}
export const DISPLAY_KEY = 'stativiewer-display'

const media = (q: string) => (typeof matchMedia === 'function' ? matchMedia(q) : null)

export function readDisplay(raw: string | null): Display {
  const fallback: Display = { theme: 'system', large: false, contrast: !!media('(prefers-contrast: more)')?.matches }
  try {
    const v = raw ? (JSON.parse(raw) as Partial<Display>) : {}
    return {
      theme: v.theme === 'light' || v.theme === 'dark' ? v.theme : 'system',
      large: typeof v.large === 'boolean' ? v.large : fallback.large,
      contrast: typeof v.contrast === 'boolean' ? v.contrast : fallback.contrast,
    }
  } catch {
    return fallback
  }
}

function load() {
  try {
    return readDisplay(localStorage.getItem(DISPLAY_KEY))
  } catch {
    return readDisplay(null)
  }
}

export const display = reactive<Display>(load())

/** Het thema dat nu geldt: bij 'system' de voorkeur van het besturingssysteem. */
export function resolvedTheme(d: Display = display): 'light' | 'dark' {
  return d.theme === 'system' ? (media('(prefers-color-scheme: dark)')?.matches ? 'dark' : 'light') : d.theme
}

export function applyDisplay(d: Display = display, root: HTMLElement = document.documentElement) {
  root.dataset.theme = resolvedTheme(d)
  if (d.contrast) root.dataset.contrast = 'high'
  else delete root.dataset.contrast
  if (d.large) root.dataset.text = 'large'
  else delete root.dataset.text
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', root.dataset.theme === 'dark' ? '#111827' : '#0F766E')
}

export function startDisplay() {
  applyDisplay()
  watch(display, () => {
    try {
      localStorage.setItem(DISPLAY_KEY, JSON.stringify(display))
    } catch {
      // Geen opslag: dan alleen voor nu.
    }
    applyDisplay()
  })
  media('(prefers-color-scheme: dark)')?.addEventListener('change', () => applyDisplay())
}
