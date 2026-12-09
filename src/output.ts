import type { Lang } from './i18n'

/** Uitvoertaal en decimaalteken van één grafiek of tabel; null volgt de standaard. */
export interface OutputSettings {
  lang?: Lang | null
  decimal?: ',' | '.' | null
}

/** Welke taal de woorden krijgen en welke notatie de getallen. */
export function outputLocales(site: string, o: OutputSettings) {
  const words: Lang = o.lang ?? (site === 'en' ? 'en' : 'nl')
  const numbers: Lang = o.decimal ? (o.decimal === ',' ? 'nl' : 'en') : words
  return { words, numbers }
}
