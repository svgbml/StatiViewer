import { createI18n } from 'vue-i18n'
import nl from './locales/nl.json'

// Engels volgt in v0.8.0.
export const i18n = createI18n({ legacy: false, locale: 'nl', fallbackLocale: 'nl', messages: { nl } })
