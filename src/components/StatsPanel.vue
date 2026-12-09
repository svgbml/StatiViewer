<script setup lang="ts">
import { computed, ref, watchEffect } from 'vue'
import { useI18n } from 'vue-i18n'
import { type Dataset, headerLabel, parseNumber } from '../data/dataset'
import { decimalsOf, fixed, significant } from '../format'
import { type SeriesRef, describe, groupValues, inverse, pairs, regression } from '../stats/stats'

const props = defineProps<{ dataset: Dataset }>()
const { t, locale } = useI18n()
const ds = computed(() => props.dataset)

/** Decimalen van de invoer in deze kolommen. */
function inputDecimals(indexes: number[]) {
  return Math.max(0, ...ds.value.rows.flatMap((r) => indexes.map((i) => decimalsOf(r[i] ?? ''))))
}

const summary = computed(() => {
  const rows: { key: string; label: string; indexes: number[]; values: number[] }[] = []
  ds.value.columns.forEach((c, i) => {
    if (c.kind !== 'number' || c.group) return
    rows.push({ key: c.id, label: headerLabel(c), indexes: [i], values: ds.value.rows.map((r) => parseNumber(r[i] ?? '')).filter((v): v is number => v !== null) })
  })
  for (const g of ds.value.groups) {
    const indexes = ds.value.columns.flatMap((c, i) => (c.group === g.id ? [i] : []))
    rows.push({ key: g.id, label: t('stats.allReplicates', { name: g.name }), indexes, values: groupValues(ds.value, g.id) })
  }
  return rows.map((r) => {
    const d = describe(r.values)
    const dec = inputDecimals(r.indexes)
    const f = (v: number | null, extra = 1) => fixed(v, dec + extra, locale.value)
    return { key: r.key, label: r.label, n: d.n, mean: f(d.mean), sd: f(d.sd), median: f(d.median), min: f(d.min, 0), max: f(d.max, 0) }
  })
})

const options = computed(() => [
  ...ds.value.columns.filter((c) => c.kind === 'number' && !c.group).map((c) => ({ value: `c:${c.id}`, label: headerLabel(c) })),
  ...ds.value.groups.map((g) => ({ value: `g:${g.id}`, label: t('stats.meanOf', { name: g.name }) })),
])

// Kies bij een nieuwe dataset zelf een x en een y.
watchEffect(() => {
  if (ds.value.regression) return
  const values = options.value.map((o) => o.value)
  if (values.length < 2) return
  const y = values.find((v) => v.startsWith('g:')) ?? values[1]!
  ds.value.regression = { x: values.find((v) => v !== y) ?? null, y, origin: false }
})

function toRef(value: string | null | undefined): SeriesRef | null {
  if (!value) return null
  const id = value.slice(2)
  if (value.startsWith('g:')) return ds.value.groups.some((g) => g.id === id) ? { group: id } : null
  const column = ds.value.columns.findIndex((c) => c.id === id)
  return column >= 0 ? { column } : null
}

const settings = computed(() => ds.value.regression)
const fit = computed(() => {
  const x = toRef(settings.value?.x)
  const y = toRef(settings.value?.y)
  if (!x || !y) return null
  const p = pairs(ds.value, x, y)
  return regression(p.x, p.y, settings.value!.origin)
})
const xLabel = computed(() => options.value.find((o) => o.value === settings.value?.x)?.label ?? 'x')

const equation = computed(() => {
  if (!fit.value) return ''
  const a = significant(fit.value.slope, 4, locale.value)
  if (fit.value.throughOrigin) return `y = ${a}x`
  const b = fit.value.intercept
  return `y = ${a}x ${b < 0 ? '−' : '+'} ${significant(Math.abs(b), 4, locale.value)}`
})

const measured = ref('')
const backCalc = computed(() => {
  const y = parseNumber(measured.value)
  if (y === null || !fit.value || fit.value.slope === 0) return ''
  return significant(inverse(fit.value, y), 4, locale.value)
})
</script>

<template>
  <section class="panel" :aria-label="$t('stats.title')">
    <h2>{{ $t('stats.summary') }}</h2>
    <div v-if="summary.length" class="scroll">
      <table class="s">
        <thead>
          <tr>
            <th />
            <th>{{ $t('stats.n') }}</th>
            <th>{{ $t('stats.mean') }}</th>
            <th>{{ $t('stats.sd') }}</th>
            <th>{{ $t('stats.median') }}</th>
            <th>{{ $t('stats.min') }}</th>
            <th>{{ $t('stats.max') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in summary" :key="r.key">
            <th>{{ r.label }}</th>
            <td>{{ r.n }}</td>
            <td>{{ r.mean }}</td>
            <td>{{ r.sd }}</td>
            <td>{{ r.median }}</td>
            <td>{{ r.min }}</td>
            <td>{{ r.max }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <p v-else class="hint">{{ $t('stats.noNumbers') }}</p>
    <p class="hint">{{ $t('stats.sdNote') }}</p>

    <h2>{{ $t('stats.regression') }}</h2>
    <p v-if="options.length < 2" class="hint">{{ $t('stats.needTwo') }}</p>
    <div v-else-if="settings" class="card">
      <div class="pick">
        <label class="fl">x<select v-model="settings.x" class="in"><option v-for="o in options" :key="o.value" :value="o.value">{{ o.label }}</option></select></label>
        <label class="fl">y<select v-model="settings.y" class="in"><option v-for="o in options" :key="o.value" :value="o.value">{{ o.label }}</option></select></label>
      </div>
      <label class="check"><input v-model="settings.origin" type="checkbox" />{{ $t('stats.origin') }}</label>
      <template v-if="fit">
        <p class="eq">{{ equation }}</p>
        <p class="r2">R² = {{ significant(fit.r2, 5, locale) }} · {{ $t('stats.points', { n: fit.n }) }}</p>
        <p v-if="fit.throughOrigin" class="hint">{{ $t('stats.originNote') }}</p>
        <div class="back">
          <label class="fl">{{ $t('stats.measured') }}<input v-model="measured" class="in" type="text" inputmode="decimal" /></label>
          <p class="result" aria-live="polite">
            <template v-if="backCalc">{{ xLabel }} = <b>{{ backCalc }}</b></template>
          </p>
        </div>
      </template>
      <p v-else class="hint">{{ $t('stats.noFit') }}</p>
    </div>
  </section>
</template>

<style scoped>
.panel { flex: 2 1 380px; min-width: 0; display: flex; flex-direction: column; gap: 10px; padding: 16px 24px 24px; background: #FCFCFD; }
h2 { margin: 8px 0 0; font-size: 15px; }
.hint { margin: 0; font-size: 12px; line-height: 1.5; color: var(--muted); }
.scroll { overflow-x: auto; border: 1px solid var(--border); border-radius: 8px; background: #FFFFFF; }
.s { width: 100%; border-collapse: collapse; font-size: 13px; font-variant-numeric: tabular-nums; }
.s th, .s td { padding: 7px 8px; border-bottom: 1px solid var(--border); text-align: right; white-space: nowrap; }
.s tbody tr:last-child > * { border-bottom: 0; }
.s thead th { background: var(--subtle); font-weight: 600; color: var(--text-2); }
.s tbody th { text-align: left; font-weight: 500; white-space: normal; min-width: 120px; }
.card { display: flex; flex-direction: column; gap: 10px; padding: 14px; border: 1px solid var(--border); border-radius: 12px; background: #FFFFFF; }
.pick { display: flex; gap: 8px; flex-wrap: wrap; }
.pick .fl { flex: 1 1 160px; }
.fl { display: flex; flex-direction: column; gap: 4px; font-size: 12px; font-weight: 600; color: var(--text-2); min-width: 0; }
.in { height: 34px; border: 1px solid var(--border-strong); border-radius: 8px; padding: 0 8px; font-size: 13px; font-weight: 400; color: var(--text); background: #FFFFFF; min-width: 0; }
.in:focus { outline: none; border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-ring); }
.check { display: flex; align-items: center; gap: 8px; font-size: 13px; }
.check input { width: 16px; height: 16px; accent-color: var(--accent); }
.eq { margin: 4px 0 0; font-size: 20px; font-weight: 600; font-variant-numeric: tabular-nums; }
.r2 { margin: 0; font-size: 13px; color: var(--text-2); }
.back { display: flex; align-items: flex-end; gap: 12px; padding-top: 10px; border-top: 1px solid #F3F4F6; }
.back .fl { width: 160px; }
.result { margin: 0 0 8px; font-size: 14px; }
</style>
