<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { refLabel } from '../charts/builder'
import { type Dataset, insertColumn } from '../data/dataset'
import { significant } from '../format'
import { backCalculate, calibrate, residualSpec, unknownRows } from '../stats/calibration'
import { trendFormula } from '../stats/formula-view'
import { resolveRef, rowValues, series } from '../stats/stats'
import ChartView from './ChartView.vue'

const props = defineProps<{ dataset: Dataset; x: string; y: string; origin: boolean; range?: [number, number] | null }>()
const { t, locale } = useI18n()
const ds = computed(() => props.dataset)

const refs = computed(() => {
  const x = resolveRef(ds.value, props.x)
  const y = resolveRef(ds.value, props.y)
  return x && y ? { x, y } : null
})
const cal = computed(() => (refs.value ? calibrate(ds.value, refs.value.x, refs.value.y, props.origin, props.range) : null))
const unitOf = (ref: string) => (ref.startsWith('g:') ? ds.value.columns.find((c) => c.group === ref.slice(2))?.unit : ds.value.columns.find((c) => c.id === ref.slice(2))?.unit) ?? ''
const xUnit = computed(() => unitOf(props.x))
const yUnit = computed(() => unitOf(props.y))
const f = (v: number | null | undefined, d = 3) => (v === null || v === undefined ? '' : significant(v, d, locale.value).replace(/^-/, '−'))
const withUnit = (v: string, u: string) => (u ? `${v} ${u}` : v)

/** Een naam voor een rij: de eerste tekstcel, anders het rijnummer. */
function rowName(r: number) {
  const i = ds.value.columns.findIndex((c, j) => c.kind === 'text' && (ds.value.rows[r]![j] ?? '').trim())
  return i >= 0 ? ds.value.rows[r]![i]!.trim() : t('calibration.row', { n: r + 1 })
}

const unknowns = computed(() => {
  if (!cal.value || !refs.value) return []
  const ys = series(ds.value, refs.value.y)
  return unknownRows(ds.value, refs.value.x, refs.value.y).map((r) => {
    const y = ys[r]!
    // Zoals in de berekende kolom: met herhalingen telt m = het aantal herhalingen van het monster.
    const yr = refs.value!.y
    const m = 'group' in yr ? Math.max(1, rowValues(ds.value, ds.value.rows[r]!, yr.group).length) : 1
    const b = backCalculate(cal.value!, y, m)
    return { row: r, name: rowName(r), y: f(y, 4), x: b ? f(b.x) : '', se: b?.se ? f(b.se, 2) : '', outside: !!b?.outside, belowLoq: !!b?.belowLoq && !b?.outside }
  })
})

const equation = computed(() => {
  if (!cal.value) return ''
  const fit = { type: 'linear' as const, coef: [cal.value.fit.slope, cal.value.fit.intercept], r2: cal.value.fit.r2, n: cal.value.n, skipped: 0, degree: 1, origin: props.origin, range: cal.value.xRange }
  return trendFormula(fit, true, { locale: locale.value })?.text ?? ''
})

const sentence = computed(() => {
  const c = cal.value
  if (!c) return ''
  const out = unknowns.value.filter((u) => u.outside).length
  return [
    t('calibration.sentence', {
      n: c.n,
      lo: f(c.xRange[0]),
      hi: withUnit(f(c.xRange[1]), xUnit.value),
      eq: equation.value,
      r2: significant(c.fit.r2, 4, locale.value),
      lod: withUnit(f(c.lod, 2), xUnit.value),
      loq: withUnit(f(c.loq, 2), xUnit.value),
      sy: withUnit(f(c.sy, 2), yUnit.value),
    }),
    out ? t('calibration.sentenceOutside', { k: out, m: unknowns.value.length }, out) : '',
  ]
    .filter(Boolean)
    .join(' ')
})

const residuals = computed(() => (cal.value ? residualSpec(cal.value, refLabel(ds.value, props.x), t('calibration.residual')) : null))

const added = ref(false)
function addColumn() {
  const xCol = ds.value.columns.find((c) => c.id === props.x.slice(2))
  const index = ds.value.columns.length
  insertColumn(ds.value, index)
  const col = ds.value.columns[index]!
  Object.assign(col, { name: t('calibration.columnName', { name: xCol?.name ?? 'x' }), unit: xUnit.value, kind: 'number', group: null, formula: { op: 'backCalc', of: props.y, x: props.x, y: props.y, ...(props.origin ? { origin: true } : {}), ...(props.range ? { range: [...props.range] as [number, number] } : {}) } })
  added.value = true
  setTimeout(() => (added.value = false), 2500)
}

const copied = ref(false)
async function copy() {
  try {
    await navigator.clipboard.writeText(sentence.value)
    copied.value = true
    setTimeout(() => (copied.value = false), 2000)
  } catch (e) {
    console.error(e)
  }
}
</script>

<template>
  <div v-if="cal" class="card">
    <h3>{{ $t('calibration.title') }}</h3>
    <dl class="kv">
      <dt>{{ $t('calibration.sy') }}</dt>
      <dd>{{ withUnit(f(cal.sy, 3), yUnit) }}</dd>
      <dt>{{ $t('calibration.lod') }}</dt>
      <dd>{{ withUnit(f(cal.lod, 3), xUnit) }}</dd>
      <dt>{{ $t('calibration.loq') }}</dt>
      <dd>{{ withUnit(f(cal.loq, 3), xUnit) }}</dd>
      <dt>{{ $t('calibration.range') }}</dt>
      <dd>{{ f(cal.xRange[0]) }} – {{ withUnit(f(cal.xRange[1]), xUnit) }}</dd>
    </dl>
    <p class="hint">{{ $t('calibration.lodNote') }}</p>

    <h4>{{ $t('calibration.unknowns') }}</h4>
    <p v-if="!unknowns.length" class="hint">{{ $t('calibration.noUnknowns') }}</p>
    <table v-else class="s">
      <thead>
        <tr>
          <th>{{ $t('calibration.sample') }}</th>
          <th>{{ refLabel(dataset, y) }}</th>
          <th>{{ refLabel(dataset, x) }}</th>
          <th />
        </tr>
      </thead>
      <tbody>
        <tr v-for="u in unknowns" :key="u.row" :class="{ warn: u.outside }">
          <th>{{ u.name }}</th>
          <td>{{ u.y }}</td>
          <td>{{ u.x }}<span v-if="u.se" class="se"> ± {{ u.se }}</span></td>
          <td class="flag">
            <span v-if="u.outside" class="badge bad">{{ $t('calibration.outside') }}</span>
            <span v-else-if="u.belowLoq" class="badge">{{ $t('calibration.belowLoq') }}</span>
          </td>
        </tr>
      </tbody>
    </table>
    <p v-if="unknowns.some((u) => u.outside)" class="hint warnText" role="alert">{{ $t('calibration.outsideHint') }}</p>
    <div class="row">
      <button class="btn" @click="addColumn">{{ added ? $t('calibration.added') : $t('calibration.addColumn') }}</button>
    </div>

    <h4>{{ $t('calibration.residuals') }}</h4>
    <ChartView v-if="residuals" :spec="residuals" :locale="locale" :label="$t('calibration.residuals')" />
    <p class="hint">{{ $t('calibration.residualHint') }}</p>

    <h4>{{ $t('calibration.report') }}</h4>
    <p class="sentence">{{ sentence }}</p>
    <div class="row">
      <button class="btn" @click="copy">{{ copied ? $t('trend.copied') : $t('trend.copyText') }}</button>
    </div>
  </div>
</template>

<style scoped>
.card { display: flex; flex-direction: column; gap: 10px; padding: 14px; border: 1px solid var(--border); border-radius: 12px; background: var(--surface); }
h3 { margin: 0; font-size: 0.875rem; }
h4 { margin: 6px 0 0; font-size: 0.8125rem; color: var(--text-2); }
.kv { display: grid; grid-template-columns: auto 1fr; gap: 4px 12px; margin: 0; font-size: 0.8125rem; font-variant-numeric: tabular-nums; }
.kv dt { color: var(--text-2); }
.kv dd { margin: 0; font-weight: 600; }
.hint { margin: 0; font-size: 0.75rem; line-height: 1.5; color: var(--muted); }
.warnText { color: var(--danger-text); }
.s { width: 100%; border-collapse: collapse; font-size: 0.8125rem; font-variant-numeric: tabular-nums; }
.s th, .s td { padding: 6px 8px; border-bottom: 1px solid var(--border); text-align: right; white-space: nowrap; }
.s thead th { background: var(--subtle); font-weight: 600; color: var(--text-2); }
.s tbody th { text-align: left; font-weight: 500; }
.s tr.warn td, .s tr.warn th { background: var(--danger-light); }
.se { color: var(--muted); }
.flag { text-align: left; }
.badge { display: inline-block; padding: 1px 8px; border-radius: 999px; background: var(--warn-bg); color: var(--warn-text); font-size: 0.6875rem; font-weight: 600; }
.badge.bad { background: var(--mark-red); color: var(--danger-text); }
.row { display: flex; gap: 6px; flex-wrap: wrap; }
.btn { height: 30px; padding: 0 10px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); font-size: 0.75rem; }
.sentence { margin: 0; padding: 10px 12px; border-radius: 8px; background: var(--subtle); font-size: 0.8125rem; line-height: 1.6; }
</style>
