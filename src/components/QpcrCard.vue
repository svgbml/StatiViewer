<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { type Dataset, newColumn, newId } from '../data/dataset'
import { original } from '../data/checks'
import { newChart } from '../charts/builder'
import { significant } from '../format'
import { store } from '../store'
import { type QpcrSettings, guessReference, qpcrColumns, qpcrData, relativeExpression } from '../stats/qpcr'

/** Relatieve expressie uit Cq-waarden: ΔΔCt of Pfaffl (v0.41.0, ADR 0033). */
const props = defineProps<{ dataset: Dataset }>()
const { t, locale } = useI18n()

const cols = computed(() => qpcrColumns(props.dataset)!)
const data = computed(() => qpcrData(props.dataset, cols.value))
/** De instellingen staan in de echte dataset; zonder keuze een voorstel. */
const settings = computed<QpcrSettings>(() => {
  const s = original(props.dataset).qpcr
  const guess = guessReference(props.dataset, cols.value)
  return {
    reference: s?.reference.length ? s.reference : guess ? [guess] : data.value.targets.slice(-1),
    control: s?.control && data.value.samples.includes(s.control) ? s.control : (data.value.samples[0] ?? ''),
    efficiency: s?.efficiency ?? {},
  }
})
function save(patch: Partial<QpcrSettings>) {
  original(props.dataset).qpcr = { ...settings.value, ...patch }
}
function toggleRef(g: string) {
  const on = settings.value.reference.includes(g)
  const next = on ? settings.value.reference.filter((x) => x !== g) : [...settings.value.reference, g]
  if (next.length) save({ reference: next })
}
function setEfficiency(g: string, e: Event) {
  const text = (e.target as HTMLInputElement).value.replace(',', '.').replace('%', '').trim()
  const v = Number(text)
  const eff = { ...settings.value.efficiency }
  if (!text || !Number.isFinite(v) || v <= 0 || v > 200) delete eff[g]
  else eff[g] = v
  save({ efficiency: eff })
}
const pfaffl = computed(() => Object.keys(settings.value.efficiency ?? {}).some((g) => data.value.targets.includes(g)))
const results = computed(() => relativeExpression(props.dataset, cols.value, settings.value))
const f = (v: number, d = 3) => significant(v, d, locale.value).replace(/^-/, '−')
const fx = (v: number, d = 2) => (Number.isFinite(v) ? v.toFixed(d) : '—').replace('.', locale.value === 'en' ? '.' : ',').replace(/^-/, '−')

/** Een nieuwe dataset met de fold change per monster (rijen) en gen (kolommen), met een staafgrafiek. */
function toDataset() {
  const p = store.current.value
  if (!p || !results.value.length) return
  const genes = [...new Set(results.value.map((r) => r.target))]
  const samples = [...new Set(results.value.map((r) => r.sample))]
  const sampleCol = newColumn(t('instrument.sample'), '', 'text')
  const geneCols = genes.map((g) => newColumn(g, '', 'number'))
  const fmt = (v: number) => significant(v, 4, locale.value)
  const rows = samples.map((s) => [s, ...genes.map((g) => {
    const r = results.value.find((x) => x.sample === s && x.target === g)
    return r ? fmt(r.fold) : ''
  })])
  const ds: Dataset = { id: newId(), name: t('qpcr.datasetName', { name: props.dataset.name }), columns: [sampleCol, ...geneCols], groups: [], rows, notes: t(pfaffl.value ? 'qpcr.noteP' : 'qpcr.noteL', { ref: settings.value.reference.join(', '), control: settings.value.control }) }
  p.datasets.push(ds)
  const chart = newChart(ds, 'bar', t('chart.defaultName', { n: (p.charts?.length ?? 0) + 1 }))
  chart.y = geneCols.map((c) => `c:${c.id}`)
  chart.show.errorBars = false
  chart.yTitle = t('qpcr.foldAxis')
  ;(p.charts ??= []).push(chart)
  ds.currentOutput = chart.id
  p.currentDatasetId = ds.id
  p.currentFigureId = null
}
</script>

<template>
  <section class="card" :aria-labelledby="`qpcr-${dataset.id}`">
    <h3 :id="`qpcr-${dataset.id}`">{{ $t('qpcr.title') }}</h3>
    <p class="hint">{{ $t(pfaffl ? 'qpcr.methodP' : 'qpcr.methodL') }}</p>
    <div class="set">
      <label class="fl">{{ $t('qpcr.control') }}
        <select class="in" :value="settings.control" @change="save({ control: ($event.target as HTMLSelectElement).value })">
          <option v-for="s in data.samples" :key="s" :value="s">{{ s }}</option>
        </select>
      </label>
      <fieldset class="genes">
        <legend>{{ $t('qpcr.genes') }}</legend>
        <div v-for="g in data.targets" :key="g" class="gene">
          <label class="ck"><input type="checkbox" :checked="settings.reference.includes(g)" @change="toggleRef(g)" />{{ g }}</label>
          <span v-if="settings.reference.includes(g)" class="tag">{{ $t('qpcr.reference') }}</span>
          <label class="eff" :title="$t('qpcr.efficiencyHint')">{{ $t('qpcr.efficiency') }}
            <input class="in small" type="text" inputmode="decimal" placeholder="100" :value="settings.efficiency?.[g] ?? ''" @change="setEfficiency(g, $event)" /> %
          </label>
        </div>
      </fieldset>
    </div>
    <div v-if="results.length" class="scroll">
      <table class="s">
        <thead>
          <tr>
            <th>{{ $t('instrument.sample') }}</th><th>{{ $t('qpcr.gene') }}</th><th>n</th><th>Cq</th><th>{{ $t('qpcr.refCq') }}</th><th>ΔCt</th><th>ΔΔCt</th><th>{{ $t('qpcr.fold') }}</th><th>{{ $t('qpcr.range') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in results" :key="`${r.sample}|${r.target}`" :class="{ ctrl: r.sample === settings.control }">
            <th>{{ r.sample }}</th>
            <td class="l">{{ r.target }}</td>
            <td>{{ r.n }}</td>
            <td :title="r.spread ? $t('qpcr.spread') : undefined" :class="{ warn: r.spread }">{{ fx(r.cq) }} ± {{ fx(r.sd) }}</td>
            <td>{{ fx(r.refCq) }}</td>
            <td>{{ fx(r.dct) }}</td>
            <td>{{ fx(r.ddct) }}</td>
            <td><b>{{ f(r.fold) }}</b></td>
            <td>{{ f(r.low) }} – {{ f(r.high) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <p v-else class="hint">{{ $t('qpcr.none') }}</p>
    <p v-if="results.some((r) => r.spread)" class="hint">{{ $t('qpcr.spreadNote') }}</p>
    <p class="hint">{{ $t('qpcr.explain') }}</p>
    <button v-if="results.length" class="btn" @click="toDataset">{{ $t('qpcr.toDataset') }}</button>
  </section>
</template>

<style scoped>
.card { display: flex; flex-direction: column; gap: 10px; padding: 14px; border: 1px solid var(--border); border-radius: 12px; background: var(--surface); }
h3 { margin: 0; font-size: 0.9375rem; }
.hint { margin: 0; font-size: 0.75rem; line-height: 1.5; color: var(--muted); }
.set { display: flex; flex-wrap: wrap; gap: 12px; align-items: flex-start; }
.fl { display: flex; flex-direction: column; gap: 4px; font-size: 0.75rem; font-weight: 600; color: var(--text-2); }
.in { height: 32px; border: 1px solid var(--border-strong); border-radius: 8px; padding: 0 8px; font: inherit; font-size: 0.8125rem; font-weight: 400; color: var(--text); background: var(--surface); }
.in.small { width: 56px; height: 28px; }
.genes { display: flex; flex-direction: column; gap: 4px; margin: 0; padding: 6px 10px; border: 1px solid var(--border); border-radius: 8px; }
.genes legend { font-size: 0.75rem; font-weight: 600; color: var(--text-2); padding: 0 4px; }
.gene { display: flex; align-items: center; gap: 10px; font-size: 0.8125rem; }
.ck { display: inline-flex; align-items: center; gap: 6px; min-width: 90px; }
.tag { padding: 1px 8px; border-radius: 999px; background: var(--accent-light); color: var(--text); font-size: 0.6875rem; }
.eff { display: inline-flex; align-items: center; gap: 4px; margin-left: auto; font-size: 0.75rem; color: var(--muted); }
.scroll { overflow-x: auto; border: 1px solid var(--border); border-radius: 8px; }
.s { width: 100%; border-collapse: collapse; font-size: 0.8125rem; font-variant-numeric: tabular-nums; }
.s th, .s td { padding: 6px 8px; border-bottom: 1px solid var(--border); text-align: right; white-space: nowrap; }
.s thead th { background: var(--subtle); font-weight: 600; color: var(--text-2); }
.s tbody th, .s td.l { text-align: left; font-weight: 500; }
.s tbody tr:last-child > * { border-bottom: 0; }
.s tr.ctrl { color: var(--muted); }
.s td.warn { background: var(--warn-bg); color: var(--warn-text); }
.btn { align-self: flex-start; height: 32px; padding: 0 12px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); font-size: 0.8125rem; }
.btn:hover { background: var(--subtle); }
</style>
