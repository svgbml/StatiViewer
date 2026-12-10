<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { seriesOptions } from '../charts/builder'
import { type Dataset, insertColumn } from '../data/dataset'
import { ExprError, parseModel } from '../data/expr'
import { BOOT_STATS, MODEL_KINDS, MULTI_KINDS, type ModelKind, PRESETS, clusterColumn, defaultModel, runModel } from '../stats/modelOut'
import { resolveRef, series } from '../stats/stats'
import { toHtml, toPlainText } from '../tables/table'
import ChartView from './ChartView.vue'

/** Modellen (v0.31.0): meervoudige en niet-lineaire regressie, logistische regressie, overleving en bootstrap. */
const props = defineProps<{ dataset: Dataset }>()
const { t, locale } = useI18n()
const open = ref(!!props.dataset.model)
const m = computed(() => props.dataset.model ?? defaultModel())
function ensure() {
  if (!props.dataset.model) props.dataset.model = defaultModel()
  return props.dataset.model
}
function setKind(k: ModelKind) {
  const s = ensure()
  s.kind = k
  if (k === 'nonlinear') s.xs = s.xs.slice(0, 1)
}
const numbers = computed(() => seriesOptions(props.dataset).filter((o) => o.kind === 'number'))
const columns = computed(() => seriesOptions(props.dataset).filter((o) => o.value.startsWith('c:')))
function toggleX(v: string) {
  const s = ensure()
  if (s.kind === 'nonlinear') s.xs = [v]
  else s.xs = s.xs.includes(v) ? s.xs.filter((x) => x !== v) : [...s.xs, v]
}
function toggleSample(v: string) {
  const s = ensure()
  const two = s.stat === 'meanDiff' || s.stat === 'medianDiff'
  s.samples = s.samples.includes(v) ? s.samples.filter((x) => x !== v) : two ? [...s.samples, v].slice(-2) : [v]
}

const params = computed(() => {
  try {
    return parseModel(m.value.formula).params
  } catch (e) {
    return e instanceof ExprError ? null : null
  }
})
function usePreset(key: string) {
  const p = PRESETS.find((x) => x.key === key)
  if (!p) return
  const s = ensure()
  s.formula = p.formula
  const xr = resolveRef(props.dataset, s.xs[0] ?? null)
  const yr = resolveRef(props.dataset, s.y)
  if (!xr || !yr) return (s.start = {})
  const xs = series(props.dataset, xr)
  const ys = series(props.dataset, yr)
  const pairs = xs.flatMap((x, i) => (x !== null && ys[i] !== null && ys[i] !== undefined ? [[x, ys[i]!]] : [])).sort((a, b) => a[0]! - b[0]!)
  if (pairs.length < 2) return (s.start = {})
  const start = p.start(pairs.map((q) => q[0]!), pairs.map((q) => q[1]!))
  s.start = Object.fromEntries(Object.entries(start).map(([k, v]) => [k, Number.isFinite(v) ? Number(v.toPrecision(3)).toLocaleString(locale.value, { useGrouping: false, maximumSignificantDigits: 3 }) : '1']))
}

/** Clusters als tekstkolom (v0.47.0), zodat je er een grafiek mee kunt kleuren of een toets mee kunt doen. */
const clusterAdded = ref(false)
function addClusterColumn() {
  const lab = clusterColumn(props.dataset, m.value)
  if (!lab) return
  const index = props.dataset.columns.length
  insertColumn(props.dataset, index)
  Object.assign(props.dataset.columns[index]!, { name: t('model.clusterColumnName'), unit: '', kind: 'text', group: null })
  props.dataset.rows.forEach((r, i) => (r[index] = lab[i] ? `${t('model.clusterColumnName')} ${lab[i]}` : ''))
  clusterAdded.value = true
  setTimeout(() => (clusterAdded.value = false), 2500)
}

const report = computed(() => (props.dataset.model ? runModel(props.dataset, props.dataset.model, locale.value, (k, v) => t(k, v ?? {})) : null))
const PRACTICUM = { style: 'practicum' as const }
const copied = ref(false)
async function copy() {
  const r = report.value
  if (!r || !r.table.rows.length) return
  const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;')
  const html = toHtml(r.table, '', '', PRACTICUM) + `<p>${esc(r.sentence)}</p>`
  const text = `${toPlainText(r.table)}\n\n${r.sentence}`
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([text], { type: 'text/plain' }) })])
  } catch {
    await navigator.clipboard.writeText(text)
  }
  copied.value = true
  setTimeout(() => (copied.value = false), 2000)
}
</script>

<template>
  <details class="card" :open="open" @toggle="open = ($event.target as HTMLDetailsElement).open">
    <summary><h3>{{ $t('model.title') }}</h3></summary>
    <div class="body">
      <label class="fl">{{ $t('model.kind') }}
        <select class="in" :value="m.kind" @change="setKind(($event.target as HTMLSelectElement).value as ModelKind)">
          <option v-for="k in MODEL_KINDS" :key="k" :value="k">{{ $t(`model.kinds.${k}`) }}</option>
        </select>
      </label>
      <p class="hint">{{ $t(`model.hints.${m.kind}`) }}</p>

      <template v-if="m.kind === 'multiple' || m.kind === 'nonlinear' || m.kind === 'logistic'">
        <label class="fl">{{ m.kind === 'logistic' ? $t('model.outcome') : m.kind === 'nonlinear' ? 'y' : $t('model.dependent') }}
          <select class="in" :value="m.y ?? ''" @change="ensure().y = ($event.target as HTMLSelectElement).value || null">
            <option value="">…</option>
            <option v-for="o in m.kind === 'logistic' ? columns : numbers" :key="o.value" :value="o.value">{{ o.label }}</option>
          </select>
        </label>
        <div class="row" role="group" :aria-label="$t('model.predictors')">
          <span class="label">{{ m.kind === 'nonlinear' ? 'x' : $t('model.predictors') }}</span>
          <button v-for="o in numbers.filter((x) => x.value !== m.y)" :key="o.value" class="chip" :class="{ on: m.xs.includes(o.value) }" :aria-pressed="m.xs.includes(o.value)" @click="toggleX(o.value)">{{ o.label }}</button>
        </div>
      </template>

      <template v-if="m.kind === 'nonlinear'">
        <div class="row">
          <span class="label">{{ $t('model.presets') }}</span>
          <button v-for="p in PRESETS" :key="p.key" class="btn" @click="usePreset(p.key)">{{ $t(`model.presetNames.${p.key}`) }}</button>
        </div>
        <label class="fl">{{ $t('model.formula') }}<input class="in mono" :value="m.formula" spellcheck="false" @change="ensure().formula = ($event.target as HTMLInputElement).value" /></label>
        <div v-if="params" class="row">
          <span class="label">{{ $t('model.start') }}</span>
          <label v-for="name in params" :key="name" class="inline">{{ name }}<input class="in small" :value="m.start[name] ?? ''" placeholder="1" @change="ensure().start = { ...m.start, [name]: ($event.target as HTMLInputElement).value }" /></label>
        </div>
      </template>

      <template v-if="m.kind === 'mixed'">
        <div class="grid">
          <label class="fl">{{ $t('model.dependent') }}
            <select class="in" :value="m.y ?? ''" @change="ensure().y = ($event.target as HTMLSelectElement).value || null"><option value="">…</option><option v-for="o in numbers" :key="o.value" :value="o.value">{{ o.label }}</option></select>
          </label>
          <label class="fl">{{ $t('model.randomGroup') }}
            <select class="in" :value="m.group ?? ''" @change="ensure().group = ($event.target as HTMLSelectElement).value || null"><option value="">…</option><option v-for="o in columns.filter((x) => x.value !== m.y)" :key="o.value" :value="o.value">{{ o.label }}</option></select>
          </label>
        </div>
        <div class="row" role="group" :aria-label="$t('model.fixed')">
          <span class="label">{{ $t('model.fixed') }}</span>
          <button v-for="o in numbers.filter((x) => x.value !== m.y && x.value !== m.group)" :key="o.value" class="chip" :class="{ on: m.xs.includes(o.value) }" :aria-pressed="m.xs.includes(o.value)" @click="toggleX(o.value)">{{ o.label }}</button>
        </div>
      </template>

      <template v-if="MULTI_KINDS.includes(m.kind)">
        <div class="row" role="group" :aria-label="$t('model.variables')">
          <span class="label">{{ $t('model.variables') }}</span>
          <button v-for="o in numbers" :key="o.value" class="chip" :class="{ on: m.xs.includes(o.value) }" :aria-pressed="m.xs.includes(o.value)" @click="toggleX(o.value)">{{ o.label }}</button>
        </div>
        <div v-if="m.kind === 'cluster'" class="grid">
          <label class="fl">{{ $t('model.linkage') }}
            <select class="in" :value="m.linkage ?? 'ward'" @change="ensure().linkage = ($event.target as HTMLSelectElement).value as never"><option v-for="l in ['ward', 'average', 'complete']" :key="l" :value="l">{{ $t(`model.linkages.${l}`) }}</option></select>
          </label>
          <label class="fl">{{ $t('model.clusterCount') }}
            <select class="in" :value="m.clusters ?? ''" @change="ensure().clusters = Number(($event.target as HTMLSelectElement).value) || null"><option value="">{{ $t('model.auto') }}</option><option v-for="k in [2, 3, 4, 5, 6]" :key="k" :value="k">{{ k }}</option></select>
          </label>
        </div>
      </template>

      <template v-if="m.kind === 'survival'">
        <div class="grid">
          <label class="fl">{{ $t('model.time') }}
            <select class="in" :value="m.time ?? ''" @change="ensure().time = ($event.target as HTMLSelectElement).value || null"><option value="">…</option><option v-for="o in numbers" :key="o.value" :value="o.value">{{ o.label }}</option></select>
          </label>
          <label class="fl">{{ $t('model.event') }}
            <select class="in" :value="m.event ?? ''" @change="ensure().event = ($event.target as HTMLSelectElement).value || null"><option value="">…</option><option v-for="o in numbers" :key="o.value" :value="o.value">{{ o.label }}</option></select>
          </label>
          <label class="fl">{{ $t('model.group') }}
            <select class="in" :value="m.group ?? ''" @change="ensure().group = ($event.target as HTMLSelectElement).value || null"><option value="">{{ $t('model.noGroup') }}</option><option v-for="o in columns" :key="o.value" :value="o.value">{{ o.label }}</option></select>
          </label>
        </div>
      </template>

      <template v-if="m.kind === 'bootstrap'">
        <label class="fl">{{ $t('model.statistic') }}
          <select class="in" :value="m.stat" @change="ensure().stat = ($event.target as HTMLSelectElement).value as never"><option v-for="s in BOOT_STATS" :key="s" :value="s">{{ $t(`model.stats.${s}`) }}</option></select>
        </label>
        <div class="row" role="group" :aria-label="$t('model.samples')">
          <span class="label">{{ $t('model.samples') }}</span>
          <button v-for="o in numbers" :key="o.value" class="chip" :class="{ on: m.samples.includes(o.value) }" :aria-pressed="m.samples.includes(o.value)" @click="toggleSample(o.value)">{{ o.label }}</button>
        </div>
      </template>

      <div v-if="report && (report.table.rows.length || report.plot)" class="paper on-paper">
        <!-- Dezelfde HTML als bij kopiëren (ADR 0015); alle tekst is geëscapet. -->
        <!-- eslint-disable-next-line vue/no-v-html -->
        <div v-if="report.table.rows.length" class="preview" v-html="toHtml(report.table, '', '', PRACTICUM)" />
        <p class="sentence">{{ report.sentence }}</p>
        <ChartView v-if="report.plot" :spec="report.plot as never" :locale="locale" :label="$t(`model.kinds.${m.kind}`)" />
      </div>
      <p v-if="report?.warning" class="warn">{{ report.warning }}</p>
      <p v-else-if="!report && dataset.model" class="hint empty">{{ $t('model.cannot') }}</p>
      <div v-if="report && report.table.rows.length" class="row">
        <button class="btn primary" @click="copy">{{ copied ? $t('table.copied') : $t('table.copy') }}</button>
        <button v-if="m.kind === 'cluster'" class="btn" @click="addClusterColumn">{{ clusterAdded ? '✓' : $t('model.clusterColumn') }}</button>
      </div>
    </div>
  </details>
</template>

<style scoped>
.card { padding: 14px; border: 1px solid var(--border); border-radius: 12px; background: var(--surface); }
summary { cursor: pointer; }
h3 { display: inline; margin: 0; font-size: 0.875rem; }
.body { display: flex; flex-direction: column; gap: 10px; margin-top: 10px; }
.row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 8px; }
.label, .inline { font-size: 0.75rem; color: var(--text-2); }
.inline { display: flex; align-items: center; gap: 4px; }
.fl { display: flex; flex-direction: column; gap: 4px; font-size: 0.75rem; font-weight: 600; color: var(--text-2); }
.in { height: 30px; border: 1px solid var(--border-strong); border-radius: 8px; padding: 0 6px; font-size: 0.75rem; font-weight: 400; background: var(--surface); color: var(--text); }
.in.small { width: 70px; }
.mono { font-family: ui-monospace, Menlo, Consolas, monospace; }
.chip { height: 26px; padding: 0 10px; border-radius: 999px; border: 1px solid var(--border-strong); background: var(--surface); font-size: 0.75rem; }
.chip.on { background: var(--accent-light); border-color: var(--accent); color: var(--accent-dark); font-weight: 600; }
.btn { height: 26px; padding: 0 10px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); font-size: 0.75rem; }
.btn.primary { height: 32px; border: 0; background: var(--accent); color: var(--on-accent); font-weight: 600; }
.paper { border: 1px solid var(--border); border-radius: 10px; padding: 14px; display: flex; flex-direction: column; gap: 10px; overflow-x: auto; }
.preview { font-family: 'Times New Roman', Times, serif; font-size: 0.875rem; font-variant-numeric: tabular-nums; overflow-x: auto; }
.preview :deep(td), .preview :deep(th) { white-space: nowrap; }
.sentence { margin: 0; font-family: 'Times New Roman', Times, serif; font-size: 0.875rem; line-height: 1.5; }
.hint { margin: 0; font-size: 0.75rem; line-height: 1.5; color: var(--muted); }
.empty { padding: 10px; border: 1px dashed var(--border-strong); border-radius: 10px; }
.warn { margin: 0; padding: 8px 12px; border-radius: 8px; background: var(--warn-bg); color: var(--warn-text); font-size: 0.75rem; }
</style>
