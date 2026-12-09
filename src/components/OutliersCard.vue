<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { type Dataset, cellText, isExcluded, setExcluded } from '../data/dataset'
import { fixed } from '../format'
import { findSuspects } from '../stats/suspects'

const props = defineProps<{ dataset: Dataset }>()
const { t, locale } = useI18n()
const ds = computed(() => props.dataset)

const where = (r: number, c: number) => t('outliers.where', { row: r + 1, column: ds.value.columns[c]?.name ?? '' })
const suspects = computed(() =>
  findSuspects(ds.value).map((s) => ({
    ...s,
    where: where(s.row, s.column),
    text: cellText(ds.value.rows[s.row]![s.column]!),
    detail: t(`outliers.title.${s.test}`, { stat: fixed(s.stat, 3, locale.value), crit: fixed(s.critical, 3, locale.value), n: s.n }),
  })),
)
const excluded = computed(() =>
  ds.value.rows.flatMap((row, r) => row.flatMap((cell, c) => (isExcluded(cell) ? [{ r, c, where: where(r, c), text: cellText(cell) }] : []))),
)
</script>

<template>
  <div class="card">
    <h3>{{ $t('outliers.heading') }}</h3>
    <p v-if="!suspects.length" class="hint">{{ $t('outliers.none') }}</p>
    <ul v-else class="list">
      <li v-for="s in suspects" :key="`${s.row}:${s.column}`">
        <span class="dot" aria-hidden="true" />
        <span class="what"><b>{{ s.text }}</b> · {{ s.where }}<br /><span class="detail">{{ s.detail }} {{ $t(`outliers.among.${s.among}`) }}</span></span>
        <button class="btn" @click="setExcluded(dataset.rows[s.row]!, s.column, true)">{{ $t('outliers.exclude') }}</button>
      </li>
    </ul>
    <p class="hint">{{ $t('outliers.explain') }}</p>
    <template v-if="excluded.length">
      <h4>{{ $t('outliers.excludedHeading') }}</h4>
      <ul class="list">
        <li v-for="e in excluded" :key="`${e.r}:${e.c}`">
          <span class="what"><s>{{ e.text }}</s> · {{ e.where }}</span>
          <button class="btn" @click="setExcluded(dataset.rows[e.r]!, e.c, false)">{{ $t('outliers.include') }}</button>
        </li>
      </ul>
    </template>
  </div>
</template>

<style scoped>
.card { display: flex; flex-direction: column; gap: 10px; padding: 14px; border: 1px solid var(--border); border-radius: 12px; background: #FFFFFF; }
h3 { margin: 0; font-size: 14px; }
h4 { margin: 4px 0 0; font-size: 13px; color: var(--text-2); }
.hint { margin: 0; font-size: 12px; line-height: 1.5; color: var(--muted); }
.list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
.list li { display: flex; align-items: center; gap: 8px; font-size: 13px; }
.what { flex: 1; }
.detail { font-size: 12px; color: var(--muted); }
.dot { width: 8px; height: 8px; border-radius: 50%; background: #F59E0B; flex: none; }
s { color: var(--muted); }
.btn { height: 28px; padding: 0 10px; border: 1px solid var(--border); border-radius: 8px; background: #FFFFFF; font-size: 12px; flex: none; }
</style>
