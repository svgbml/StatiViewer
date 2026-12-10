<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { newChart } from '../charts/builder'
import { type Dataset, newColumn, newId } from '../data/dataset'
import { significant } from '../format'
import { store } from '../store'
import { type RateMethod, kineticPlate, plateRates } from '../stats/enzyme'

/** Beginsnelheid per put van een kinetische platereadermeting, voor de hele plaat tegelijk (v0.43.0, ADR 0035). */
const props = defineProps<{ dataset: Dataset }>()
const { t, locale } = useI18n()

const points = ref(5)
const method = ref<RateMethod>('first')
const plate = computed(() => kineticPlate(props.dataset))
const rates = computed(() => plateRates(props.dataset, points.value, method.value) ?? [])
const unit = computed(() => {
  const yu = rates.value[0]?.unit ?? ''
  const tu = plate.value?.unit ?? ''
  return tu ? `${yu || 'A'}/${tu}` : ''
})
const f = (v: number | null | undefined, d = 3) => (v === null || v === undefined || !Number.isFinite(v) ? '—' : significant(v, d, locale.value).replace(/^-/, '−'))
/** Een kromme lijn telt alleen bij een put die echt verandert; een vlakke blanco heeft vanzelf een lage R². */
const maxSlope = computed(() => Math.max(0, ...rates.value.map((w) => Math.abs(w.r?.slope ?? 0))))
const isWeak = (w: (typeof rates.value)[number]) => !!w.r && w.r.r2 < 0.98 && Math.abs(w.r.slope) > 0.05 * maxSlope.value
const weak = computed(() => rates.value.filter(isWeak).length)

function toDataset() {
  const p = store.current.value
  if (!p || !rates.value.length) return
  const well = newColumn(t('plateRate.well'), '', 'text')
  const rate = newColumn(t('plateRate.rate'), unit.value, 'number')
  const r2 = newColumn('R²', '', 'number')
  const fmt = (v: number) => significant(v, 4, locale.value)
  const rows = rates.value.map((w) => [w.name, w.r ? fmt(w.r.slope) : '', w.r ? fmt(w.r.r2) : ''])
  const ds: Dataset = { id: newId(), name: t('plateRate.datasetName', { name: props.dataset.name }), columns: [well, rate, r2], groups: [], rows, notes: t('plateRate.note', { n: points.value, method: t(`plateRate.methods.${method.value}`) }) }
  p.datasets.push(ds)
  const chart = newChart(ds, 'bar', t('chart.defaultName', { n: (p.charts?.length ?? 0) + 1 }))
  chart.y = [`c:${rate.id}`]
  chart.show.errorBars = false
  ;(p.charts ??= []).push(chart)
  ds.currentOutput = chart.id
  p.currentDatasetId = ds.id
  p.currentFigureId = null
}
</script>

<template>
  <section v-if="plate" class="card" :aria-labelledby="`rate-${dataset.id}`">
    <h3 :id="`rate-${dataset.id}`">{{ $t('plateRate.title') }}</h3>
    <p class="hint">{{ $t('plateRate.hint', { n: plate.wells.length }) }}</p>
    <div class="set">
      <label class="fl">{{ $t('plateRate.points') }}<input v-model.number="points" class="in" type="number" min="2" max="50" /></label>
      <label class="fl">{{ $t('plateRate.method') }}
        <select v-model="method" class="in">
          <option value="first">{{ $t('plateRate.methods.first') }}</option>
          <option value="steepest">{{ $t('plateRate.methods.steepest') }}</option>
        </select>
      </label>
    </div>
    <div class="scroll">
      <table class="s">
        <thead><tr><th>{{ $t('plateRate.well') }}</th><th>{{ $t('plateRate.rate') }}<span v-if="unit"> ({{ unit }})</span></th><th>R²</th><th>{{ $t('plateRate.window') }}</th></tr></thead>
        <tbody>
          <tr v-for="w in rates" :key="w.name" :class="{ warn: isWeak(w) }">
            <th>{{ w.name }}</th>
            <td>{{ f(w.r?.slope, 4) }}</td>
            <td>{{ f(w.r?.r2, 4) }}</td>
            <td>{{ w.r ? `${f(w.r.t0)} – ${f(w.r.t1)}` : '—' }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <p v-if="weak" class="hint warnText">{{ $t('plateRate.weak', { n: weak }, weak) }}</p>
    <div class="row"><button class="btn" @click="toDataset">{{ $t('plateRate.toDataset') }}</button></div>
  </section>
</template>

<style scoped>
.card { display: flex; flex-direction: column; gap: 10px; padding: 14px; border: 1px solid var(--border); border-radius: 12px; background: var(--surface); }
h3 { margin: 0; font-size: 0.875rem; }
.hint { margin: 0; font-size: 0.75rem; line-height: 1.5; color: var(--muted); }
.warnText { color: var(--danger-text); }
.set { display: flex; gap: 12px; flex-wrap: wrap; }
.fl { display: flex; align-items: center; gap: 8px; font-size: 0.75rem; color: var(--text-2); }
.in { height: 30px; padding: 0 8px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); font-size: 0.8125rem; }
input.in { width: 64px; }
.scroll { max-height: 320px; overflow: auto; }
.s { width: 100%; border-collapse: collapse; font-size: 0.8125rem; font-variant-numeric: tabular-nums; }
.s th, .s td { padding: 4px 8px; border-bottom: 1px solid var(--border); text-align: right; white-space: nowrap; }
.s thead th { position: sticky; top: 0; background: var(--subtle); font-weight: 600; color: var(--text-2); }
.s tbody th { text-align: left; font-weight: 500; }
.s tr.warn td, .s tr.warn th { background: var(--danger-light); }
.row { display: flex; gap: 6px; flex-wrap: wrap; }
.btn { height: 30px; padding: 0 10px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); font-size: 0.75rem; }
</style>
