<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { type Dataset, cellText, isExcluded, setExcluded } from '../data/dataset'
import { original } from '../data/checks'
import { fixed } from '../format'
import { OUTLIER_METHODS, regressionDiagnostics } from '../stats/outliers'
import { resolveRef, series } from '../stats/stats'
import { findSuspects } from '../stats/suspects'

const props = defineProps<{ dataset: Dataset }>()
const { t, locale } = useI18n()
const ds = computed(() => props.dataset)
const method = computed({
  get: () => ds.value.outlierMethod ?? 'auto',
  set: (m) => {
    if (m === 'auto') delete ds.value.outlierMethod
    else ds.value.outlierMethod = m
  },
})

const where = (r: number, c: number) => t('outliers.where', { row: r + 1, column: ds.value.columns[c]?.name ?? '' })
const suspects = computed(() =>
  findSuspects(ds.value).map((s) => ({
    ...s,
    where: where(s.row, s.column),
    text: cellText(original(ds.value).rows[s.row]![s.column]!),
    detail: t(`outliers.title.${s.test}`, { stat: fixed(s.stat, 3, locale.value), crit: fixed(s.critical, 3, locale.value), n: s.n, lo: fixed(s.lo ?? null, 3, locale.value), hi: fixed(s.hi ?? null, 3, locale.value) }),
  })),
)
/**
 * Rond de trendlijn (een rechte lijn door de gekozen x en y): punten ver van de lijn (Bonferroni-p < 0,05)
 * en punten met veel invloed op de lijn (Cook's distance > 4/n).
 */
const around = computed(() => {
  const reg = ds.value.regression
  if (!reg?.x || !reg.y || (reg.type && reg.type !== 'linear')) return null
  const xr = resolveRef(ds.value, reg.x)
  const yr = resolveRef(ds.value, reg.y)
  if (!xr || !yr) return null
  const xs = series(ds.value, xr)
  const ys = series(ds.value, yr)
  const rows = xs.flatMap((x, r) => (x !== null && ys[r] !== null && ys[r] !== undefined ? [r] : []))
  const d = regressionDiagnostics(rows.map((r) => xs[r]!), rows.map((r) => ys[r]!))
  if (!d) return null
  const n = rows.length
  const yColumn = 'column' in yr ? yr.column : null
  const points = d.flatMap((p) => {
    const far = p.pBonf < 0.05
    const heavy = p.cook > 4 / n
    if (!far && !heavy) return []
    const r = rows[p.index]!
    return [{ r, c: yColumn, far, heavy, text: t('outliers.around.point', { row: r + 1, y: fixed(ys[r]!, 3, locale.value) }), detail: [far ? t('outliers.around.far', { t: fixed(p.studentized, 2, locale.value), p: fixed(p.pBonf, 3, locale.value) }) : '', heavy ? t('outliers.around.heavy', { d: fixed(p.cook, 2, locale.value), lim: fixed(4 / n, 2, locale.value) }) : ''].filter(Boolean).join(' ') }]
  })
  return { points, n }
})

const excluded = computed(() =>
  original(ds.value).rows.flatMap((row, r) => row.flatMap((cell, c) => (isExcluded(cell) ? [{ r, c, where: where(r, c), text: cellText(cell) }] : []))),
)
</script>

<template>
  <div class="card">
    <div class="top">
      <h3>{{ $t('outliers.heading') }}</h3>
      <label class="inline">{{ $t('outliers.method') }}
        <select v-model="method" class="in">
          <option v-for="m in OUTLIER_METHODS" :key="m" :value="m">{{ $t(`outliers.methods.${m}`) }}</option>
        </select>
      </label>
    </div>
    <p v-if="!suspects.length" class="hint">{{ $t('outliers.none') }}</p>
    <ul v-else class="list">
      <li v-for="s in suspects" :key="`${s.row}:${s.column}`">
        <span class="dot" aria-hidden="true" />
        <span class="what"><b>{{ s.text }}</b> · {{ s.where }}<br /><span class="detail">{{ s.detail }} {{ $t(`outliers.among.${s.among}`) }}</span></span>
        <button class="btn" @click="setExcluded(original(dataset).rows[s.row]!, s.column, true)">{{ $t('outliers.exclude') }}</button>
      </li>
    </ul>
    <p class="hint">{{ $t(`outliers.methodHint.${method}`) }} {{ $t('outliers.explain') }}</p>
    <template v-if="around">
      <h4>{{ $t('outliers.around.heading') }}</h4>
      <p v-if="!around.points.length" class="hint">{{ $t('outliers.around.none', { n: around.n }) }}</p>
      <ul v-else class="list">
        <li v-for="p in around.points" :key="p.r">
          <span class="dot" :class="{ heavy: !p.far }" aria-hidden="true" />
          <span class="what"><b>{{ p.text }}</b><br /><span class="detail">{{ p.detail }}</span></span>
          <button v-if="p.c !== null" class="btn" @click="setExcluded(original(dataset).rows[p.r]!, p.c, true)">{{ $t('outliers.exclude') }}</button>
        </li>
      </ul>
      <p class="hint">{{ $t('outliers.around.explain') }}</p>
    </template>
    <template v-if="excluded.length">
      <h4>{{ $t('outliers.excludedHeading') }}</h4>
      <ul class="list">
        <li v-for="e in excluded" :key="`${e.r}:${e.c}`">
          <span class="what"><s>{{ e.text }}</s> · {{ e.where }}</span>
          <button class="btn" @click="setExcluded(original(dataset).rows[e.r]!, e.c, false)">{{ $t('outliers.include') }}</button>
        </li>
      </ul>
    </template>
  </div>
</template>

<style scoped>
.card { display: flex; flex-direction: column; gap: 10px; padding: 14px; border: 1px solid var(--border); border-radius: 12px; background: var(--surface); }
h3 { margin: 0; font-size: 0.875rem; }
h4 { margin: 4px 0 0; font-size: 0.8125rem; color: var(--text-2); }
.hint { margin: 0; font-size: 0.75rem; line-height: 1.5; color: var(--muted); }
.list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
.list li { display: flex; align-items: center; gap: 8px; font-size: 0.8125rem; }
.what { flex: 1; }
.detail { font-size: 0.75rem; color: var(--muted); }
.top { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.inline { display: flex; align-items: center; gap: 6px; font-size: 0.75rem; color: var(--text-2); }
.in { height: 30px; border: 1px solid var(--border-strong); border-radius: 8px; padding: 0 6px; font-size: 0.75rem; background: var(--surface); }
.dot.heavy { background: #60A5FA; }
.dot { width: 8px; height: 8px; border-radius: 50%; background: #F59E0B; flex: none; }
s { color: var(--muted); }
.btn { height: 28px; padding: 0 10px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); font-size: 0.75rem; flex: none; }
</style>
