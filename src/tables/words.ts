import type { Words } from './table'

type T = (key: string, named: Record<string, unknown>, o: { locale: string }) => string

/** De woorden van een tabel in één uitvoertaal, uit de vertaalbestanden. */
export function tableWords(t: T, locale: string): Words {
  const o = { locale }
  return {
    mean: t('stats.mean', {}, o),
    sd: t('stats.sd', {}, o),
    n: t('stats.n', {}, o),
    median: t('stats.median', {}, o),
    min: t('stats.min', {}, o),
    max: t('stats.max', {}, o),
    allReplicates: t('stats.allReplicates', { name: '{name}' }, o),
    total: t('table.total', {}, o),
    test: t('test.words.test', {}, o),
    comparison: t('test.words.comparison', {}, o),
    statistic: t('test.words.statistic', {}, o),
    effect: t('test.words.effect', {}, o),
    lettersNote: t('table.lettersNote', {}, o),
  }
}
