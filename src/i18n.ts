import { createI18n } from 'vue-i18n'
import en from './locales/en.json'
import nl from './locales/nl.json'

export type Lang = 'nl' | 'en'
const KEY = 'stativiewer-taal'

function saved(): Lang {
  try {
    const v = localStorage.getItem(KEY)
    if (v === 'nl' || v === 'en') return v
  } catch {
    // Opslag kan uitgezet zijn; dan blijft het Nederlands.
  }
  return 'nl'
}

export const i18n = createI18n({ legacy: false, locale: saved(), fallbackLocale: 'nl', messages: { nl, en } })
document.documentElement.lang = i18n.global.locale.value

export function setSiteLanguage(lang: Lang) {
  i18n.global.locale.value = lang
  document.documentElement.lang = lang
  try {
    localStorage.setItem(KEY, lang)
  } catch {
    // Niet erg: de keuze geldt dan alleen voor dit bezoek.
  }
}
