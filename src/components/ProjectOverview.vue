<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { type Chart, buildSpec } from '../charts/builder'
import { calcView } from '../data/checks'
import { type Dataset, cellText, headerLabel } from '../data/dataset'
import { outputLocales } from '../output'
import type { Project } from '../projects'
import ChartView from './ChartView.vue'

/**
 * Projectoverzicht (v0.55.0, 195): elke dataset met kleine voorbeelden van zijn grafieken. Vink er twee
 * aan (grafieken of datasets) om ze groot naast elkaar te zien (194).
 */
const props = defineProps<{ project: Project }>()
const emit = defineEmits<{ open: [datasetId: string, chartId?: string] }>()
const { t, locale } = useI18n()

type Pick = { kind: 'chart' | 'dataset'; id: string }
const picked = ref<Pick[]>([])
const isPicked = (p: Pick) => picked.value.some((x) => x.kind === p.kind && x.id === p.id)
function toggle(p: Pick) {
  if (isPicked(p)) picked.value = picked.value.filter((x) => !(x.kind === p.kind && x.id === p.id))
  // Hoogstens twee: de oudste keuze maakt plaats.
  else picked.value = [...picked.value, p].slice(-2)
}

const datasets = computed(() => props.project.datasets.map(calcView))
const chartsOf = (ds: Dataset) => (props.project.charts ?? []).filter((c) => c.datasetId === ds.id)
function spec(c: Chart) {
  const ds = datasets.value.find((d) => d.id === c.datasetId)
  if (!ds) return null
  const loc = outputLocales(locale.value, c)
  const o = { locale: loc.words }
  try {
    return buildSpec(ds, c, { locale: loc.numbers, words: { count: t('chart.count', {}, o), value: t('chart.value', {}, o), quantiles: t('chart.quantiles', {}, o), withAll: t('chart.withAll', {}, o), withoutExcluded: t('chart.withoutExcluded', {}, o) }, datasets: datasets.value })
  } catch {
    return null
  }
}
const side = computed(() =>
  picked.value.map((p) => {
    if (p.kind === 'chart') {
      const c = (props.project.charts ?? []).find((x) => x.id === p.id)
      return c ? { kind: 'chart' as const, chart: c, spec: spec(c) } : null
    }
    const ds = datasets.value.find((d) => d.id === p.id)
    return ds ? { kind: 'dataset' as const, ds } : null
  }).filter((x) => x !== null),
)
const filled = (ds: Dataset) => ds.rows.filter((r) => r.some((c) => c.trim())).length
</script>

<template>
  <div class="overview">
    <div class="head">
      <h2>{{ $t('overview.title') }}</h2>
      <p class="hint">{{ $t('overview.hint') }}</p>
    </div>

    <section v-if="side.length === 2" class="side" :aria-label="$t('overview.sideBySide')">
      <div v-for="(s, i) in side" :key="i" class="pane">
        <template v-if="s.kind === 'chart'">
          <h3>{{ s.chart.name }}</h3>
          <ChartView v-if="s.spec" :spec="s.spec" :locale="outputLocales(locale, s.chart).numbers" :label="s.chart.alt || s.chart.name" />
        </template>
        <template v-else>
          <h3>{{ s.ds.name }}</h3>
          <div class="mini">
            <table>
              <thead><tr><th v-for="c in s.ds.columns" :key="c.id" scope="col">{{ headerLabel(c) }}</th></tr></thead>
              <tbody>
                <tr v-for="(r, ri) in s.ds.rows.slice(0, 200)" :key="ri"><td v-for="(c, ci) in s.ds.columns" :key="c.id" :class="{ num: c.kind === 'number' }">{{ cellText(r[ci] ?? '') }}</td></tr>
              </tbody>
            </table>
          </div>
        </template>
      </div>
    </section>
    <p v-else-if="picked.length === 1" class="hint">{{ $t('overview.pickOneMore') }}</p>

    <section v-for="ds in datasets" :key="ds.id" class="ds">
      <div class="ds-head">
        <h3>{{ ds.name }}</h3>
        <span class="meta">{{ $t('overview.size', { rows: filled(ds), columns: ds.columns.length }) }}</span>
        <label class="check"><input type="checkbox" :checked="isPicked({ kind: 'dataset', id: ds.id })" @change="toggle({ kind: 'dataset', id: ds.id })" />{{ $t('overview.compare') }}</label>
        <button class="btn" @click="emit('open', ds.id)">{{ $t('overview.open') }}</button>
      </div>
      <p v-if="!chartsOf(ds).length" class="hint">{{ $t('overview.noCharts') }}</p>
      <ul class="grid">
        <li v-for="c in chartsOf(ds)" :key="c.id" class="card">
          <!-- Het voorbeeld is een klikvlak voor de muis; met het toetsenbord opent de naam eronder de grafiek. -->
          <div class="thumb" aria-hidden="true" @click="emit('open', ds.id, c.id)">
            <ChartView v-if="spec(c)" :spec="spec(c)!" :locale="outputLocales(locale, c).numbers" :label="c.alt || c.name" />
          </div>
          <div class="card-foot">
            <button class="name" :title="$t('overview.openChart', { name: c.name })" @click="emit('open', ds.id, c.id)">{{ c.name }}</button>
            <label class="check"><input type="checkbox" :checked="isPicked({ kind: 'chart', id: c.id })" @change="toggle({ kind: 'chart', id: c.id })" />{{ $t('overview.compare') }}</label>
          </div>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.overview { flex: 1; overflow: auto; padding: 18px 24px 40px; display: flex; flex-direction: column; gap: 18px; }
.head h2 { margin: 0; font-size: 1.125rem; }
.hint { margin: 2px 0 0; font-size: 0.8125rem; color: var(--muted); }
.side { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; padding: 12px; border: 1px solid var(--border); border-radius: 12px; background: var(--surface); }
.side h3 { margin: 0 0 8px; font-size: 0.9375rem; }
.side .pane { min-width: 0; overflow: auto; }
.side :deep(svg) { max-width: 100%; height: auto; }
.mini { max-height: 420px; overflow: auto; border: 1px solid var(--border); border-radius: 8px; }
.mini table { border-collapse: collapse; font-size: 0.75rem; width: 100%; }
.mini th, .mini td { border-bottom: 1px solid var(--border-faint, var(--border)); padding: 3px 8px; text-align: left; white-space: nowrap; }
.mini th { position: sticky; top: 0; background: var(--subtle); font-weight: 600; }
.mini td.num { text-align: right; font-variant-numeric: tabular-nums; }
.ds-head { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.ds-head h3 { margin: 0; font-size: 1rem; }
.meta { font-size: 0.8125rem; color: var(--muted); }
.grid { list-style: none; margin: 10px 0 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 12px; }
.card { border: 1px solid var(--border); border-radius: 10px; background: var(--surface); overflow: hidden; display: flex; flex-direction: column; }
.thumb { display: block; width: 100%; height: 170px; padding: 8px; border: 0; background: var(--surface); overflow: hidden; cursor: pointer; }
.thumb:hover { background: var(--subtle); }
.thumb :deep(svg), .thumb :deep(canvas) { max-width: 100%; max-height: 154px; width: auto; height: auto; pointer-events: none; }
.card-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 6px 10px; border-top: 1px solid var(--border); font-size: 0.8125rem; }
.name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; border: 0; background: none; padding: 2px 0; color: var(--accent-dark); text-align: left; cursor: pointer; }
.name:hover { text-decoration: underline; }
.check { display: flex; align-items: center; gap: 5px; font-size: 0.75rem; color: var(--text-2); white-space: nowrap; }
.check input { accent-color: var(--accent); }
.btn { height: 30px; padding: 0 12px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); font-size: 0.8125rem; }
.btn:hover { background: var(--subtle); }
@media (max-width: 800px) { .side { grid-template-columns: 1fr; } }
</style>
