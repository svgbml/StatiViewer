<script setup lang="ts">
import { mad } from '../stats/moretests'
import { computed, ref, watchEffect } from 'vue'
import { useI18n } from 'vue-i18n'
import { type Dataset, groupUnit, headerLabel, parseNumber } from '../data/dataset'
import { fixed, maxDecimals, significant } from '../format'
import { TREND_TYPES, fitTrend, inverseTrend } from '../stats/fit'
import { coefficients, trendFormula } from '../stats/formula-view'
import CalibrationCard from './CalibrationCard.vue'
import GrowthCard from './GrowthCard.vue'
import ModelCard from './ModelCard.vue'
import OutliersCard from './OutliersCard.vue'
import { defaultTrendType } from '../stats/series'
import SeriesCard from './SeriesCard.vue'
import QpcrCard from './QpcrCard.vue'
import KineticPlateCard from './KineticPlateCard.vue'
import { qpcrColumns } from '../stats/qpcr'
import { describe, groupValues, pairs, resolveRef } from '../stats/stats'
import { geometricMean } from '../data/formula'
import { coefficientCi } from '../stats/ci'
import { meanCi } from '../stats/effect'
import { describeSteps } from '../learn/steps'
import { practice } from '../ui'
import PracticeCard from './learn/PracticeCard.vue'
import StepsList from './learn/StepsList.vue'

const props = defineProps<{ dataset: Dataset }>()
const { t, locale } = useI18n()
const ds = computed(() => props.dataset)

/** Decimalen van de invoer in deze kolommen. */
function inputDecimals(indexes: number[]) {
  return maxDecimals(ds.value.rows, indexes)
}

const summary = computed(() => {
  const rows: { key: string; label: string; indexes: number[]; values: number[] }[] = []
  ds.value.columns.forEach((c, i) => {
    if (c.kind !== 'number' || c.group) return
    rows.push({ key: c.id, label: headerLabel(c), indexes: [i], values: ds.value.rows.map((r) => parseNumber(r[i] ?? '')).filter((v): v is number => v !== null) })
  })
  for (const g of ds.value.groups) {
    const indexes = ds.value.columns.flatMap((c, i) => (c.group === g.id ? [i] : []))
    rows.push({ key: g.id, label: t('stats.allReplicates', { name: headerLabel({ name: g.name, unit: groupUnit(ds.value, g.id) }) }), indexes, values: groupValues(ds.value, g.id) })
  }
  return rows.map((r) => {
    const d = describe(r.values)
    const dec = inputDecimals(r.indexes)
    const f = (v: number | null, extra = 1) => fixed(v, dec + extra, locale.value)
    const cv = d.sd !== null && d.mean ? (100 * d.sd) / Math.abs(d.mean) : null
    const geo = geometricMean(r.values)
    const ci = meanCi(r.values)
    const m = mad(r.values)
    return { key: r.key, label: r.label, values: r.values, n: d.n, mean: f(d.mean), sd: f(d.sd), cv: fixed(cv, 1, locale.value), median: f(d.median), mad: m === null ? '–' : f(m), min: f(d.min, 0), max: f(d.max, 0), geo: geo === null ? '–' : f(geo), ci: ci ? `${f(ci[0])} ${t('stats.to')} ${f(ci[1])}` : '–' }
  })
})

// Zelf rekenen met tussenstappen (v0.37.0): een reeks kiezen, dan de stappen of de oefening.
const stepKey = ref('')
const stepRow = computed(() => summary.value.find((r) => r.key === stepKey.value) ?? summary.value.find((r) => r.n >= 2) ?? null)
const stepsOpen = ref(false)
const worked = computed(() => (stepRow.value && (practice.value || stepsOpen.value) ? describeSteps(stepRow.value.values, locale.value) : null))

// Gewogen gemiddelde (v0.28.0): Σ wᵢxᵢ / Σ wᵢ over de rijen met allebei een getal.
const weighted = ref({ of: '', by: '' })
const numberColumns = computed(() => ds.value.columns.flatMap((c, i) => (c.kind === 'number' ? [{ i, label: headerLabel(c) }] : [])))
const weightedResult = computed(() => {
  const a = Number(weighted.value.of)
  const b = Number(weighted.value.by)
  if (weighted.value.of === '' || weighted.value.by === '' || a === b) return null
  const pts = ds.value.rows.flatMap((r) => {
    const x = parseNumber(r[a] ?? '')
    const w = parseNumber(r[b] ?? '')
    return x !== null && w !== null ? [{ x, w }] : []
  })
  const sw = pts.reduce((s, p) => s + p.w, 0)
  if (!pts.length || pts.some((p) => p.w < 0) || sw === 0) return { error: true as const }
  const v = pts.reduce((s, p) => s + p.w * p.x, 0) / sw
  const dec = inputDecimals([a]) + 1
  return { error: false as const, text: t('stats.weightedResult', { v: fixed(v, dec, locale.value), w: significant(sw, 6, locale.value), n: pts.length }) }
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
  const x = values.find((v) => v !== y) ?? null
  // Een groeicurve begint met een exponentiële lijn, dosis-respons met 4PL, een enzym met Michaelis-Menten.
  const type = defaultTrendType(ds.value, x, y)
  ds.value.regression = { x, y, origin: false, ...(type !== 'linear' ? { type } : {}) }
})

const settings = computed(() => ds.value.regression)
const trend = computed(() => {
  const r = settings.value!
  const type = r.type ?? 'linear'
  return { type, degree: r.degree ?? 2, period: r.period ?? 2, origin: r.origin && (type === 'linear' || type === 'polynomial') }
})
const points = computed(() => {
  const x = resolveRef(ds.value, settings.value?.x)
  const y = resolveRef(ds.value, settings.value?.y)
  if (!x || !y) return null
  return inRange(pairs(ds.value, x, y))
})
const fit = computed(() => (points.value ? fitTrend(points.value.x, points.value.y, trend.value) : null))
/** 95%-BI per coëfficiënt (v0.29.0). */
const cis = computed(() => (fit.value && points.value ? coefficientCi(fit.value, points.value.x, points.value.y) : null))
/** Alleen de punten in het gekozen bereik van x (bijvoorbeeld de log-fase). */
function inRange(p: { x: number[]; y: number[] }) {
  const r = settings.value?.range
  if (!r) return p
  const keep = p.x.map((v) => v >= r[0] && v <= r[1])
  return { x: p.x.filter((_, i) => keep[i]), y: p.y.filter((_, i) => keep[i]) }
}
function setRange(i: 0 | 1, e: Event) {
  const s = settings.value!
  const v = parseNumber((e.target as HTMLInputElement).value)
  const r: [number, number] = s.range ? [...s.range] : [-Infinity, Infinity]
  r[i] = v ?? (i === 0 ? -Infinity : Infinity)
  s.range = r[0] === -Infinity && r[1] === Infinity ? null : r
}
const rangeText = (v: number | undefined) => (v === undefined || !Number.isFinite(v) ? '' : String(v).replace('.', locale.value === 'nl' ? ',' : '.'))
const xLabel = computed(() => options.value.find((o) => o.value === settings.value?.x)?.label ?? 'x')
const general = computed(() => (fit.value ? trendFormula(fit.value, false, { locale: locale.value }) : null))
const filled = computed(() => (fit.value ? trendFormula(fit.value, true, { locale: locale.value }) : null))
const coefs = computed(() =>
  fit.value
    ? coefficients(fit.value).map((c, i) => {
        const ci = cis.value?.[i]
        return { ...c, text: significant(c.value, 6, locale.value), ci: ci ? `${minus(significant(ci.lo, 4, locale.value))} ${t('stats.to')} ${minus(significant(ci.hi, 4, locale.value))}` : '' }
      })
    : [],
)

const measured = ref('')
const backCalc = computed(() => {
  const y = parseNumber(measured.value)
  if (y === null || !fit.value) return null
  const r = inverseTrend(fit.value, y)
  return { x: r.x === null ? null : minus(significant(r.x, 4, locale.value)), roots: r.roots.map((v) => minus(significant(v, 4, locale.value))) }
})
/** Op het scherm een echt minteken; kopiëren houdt het streepje, zodat Excel het als getal leest. */
const minus = (text: string) => text.replace(/^-/, '−')
const quadratic = computed(() => fit.value?.type === 'polynomial' && fit.value.degree === 2)

const copied = ref('')
async function copyText(key: string, text: string) {
  try {
    await navigator.clipboard.writeText(text)
    copied.value = key
    setTimeout(() => copied.value === key && (copied.value = ''), 2000)
  } catch (e) {
    console.error(e)
  }
}
</script>

<template>
  <section class="panel" :aria-label="$t('stats.title')">
    <div class="headrow">
      <h2>{{ $t('stats.summary') }}</h2>
      <label v-if="summary.length" class="check"><input v-model="practice" type="checkbox" />{{ $t('learn.practice') }}</label>
    </div>
    <div v-if="summary.length && practice" class="practice">
      <p class="hint">{{ $t('learn.hidden') }}</p>
      <label class="fl">{{ $t('learn.practiceSeries') }}
        <select class="in" :value="stepRow?.key" @change="stepKey = ($event.target as HTMLSelectElement).value">
          <option v-for="r in summary" :key="r.key" :value="r.key" :disabled="r.n < 2">{{ r.label }} (n = {{ r.n }})</option>
        </select>
      </label>
      <PracticeCard v-if="worked" :key="stepRow?.key" :worked="worked" />
    </div>
    <div v-else-if="summary.length" class="scroll">
      <table class="s">
        <thead>
          <tr>
            <th />
            <th>{{ $t('stats.n') }}</th>
            <th>{{ $t('stats.mean') }}</th>
            <th>{{ $t('stats.sd') }}</th>
            <th :title="$t('stats.cvNote')">{{ $t('stats.cv') }}</th>
            <th>{{ $t('stats.median') }}</th>
            <th :title="$t('stats.madNote')">{{ $t('stats.mad') }}</th>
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
            <td>{{ r.cv }}</td>
            <td>{{ r.median }}</td>
            <td>{{ r.mad }}</td>
            <td>{{ r.min }}</td>
            <td>{{ r.max }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <p v-else class="hint">{{ $t('stats.noNumbers') }}</p>
    <p v-if="!practice" class="hint">{{ $t('stats.sdNote') }} {{ $t('stats.cvNote') }} {{ $t('stats.madNote') }}</p>
    <details v-if="summary.length && !practice" class="more" @toggle="stepsOpen = ($event.target as HTMLDetailsElement).open">
      <summary>{{ $t('learn.stepsTitle') }}</summary>
      <label class="fl">{{ $t('learn.practiceSeries') }}
        <select class="in" :value="stepRow?.key" @change="stepKey = ($event.target as HTMLSelectElement).value">
          <option v-for="r in summary" :key="r.key" :value="r.key" :disabled="r.n < 2">{{ r.label }} (n = {{ r.n }})</option>
        </select>
      </label>
      <StepsList v-if="worked" :worked="worked" />
    </details>
    <details v-if="summary.length && !practice" class="more">
      <summary>{{ $t('stats.more') }}</summary>
      <div class="scroll">
        <table class="s">
          <thead><tr><th /><th>{{ $t('stats.meanCi') }}</th><th>{{ $t('stats.geomean') }}</th></tr></thead>
          <tbody><tr v-for="r in summary" :key="r.key"><th>{{ r.label }}</th><td>{{ r.ci }}</td><td>{{ r.geo }}</td></tr></tbody>
        </table>
      </div>
      <p class="hint">{{ $t('stats.meanCiNote') }} {{ $t('stats.geoNote') }}</p>
      <h3>{{ $t('stats.weighted') }}</h3>
      <div class="pick">
        <label class="fl">{{ $t('stats.values') }}<select v-model="weighted.of" class="in"><option value="" disabled>—</option><option v-for="c in numberColumns" :key="c.i" :value="String(c.i)">{{ c.label }}</option></select></label>
        <label class="fl">{{ $t('stats.weights') }}<select v-model="weighted.by" class="in"><option value="" disabled>—</option><option v-for="c in numberColumns" :key="c.i" :value="String(c.i)">{{ c.label }}</option></select></label>
      </div>
      <p v-if="weightedResult && !weightedResult.error" class="result" role="status">{{ weightedResult.text }}</p>
      <p v-else-if="weightedResult" class="hint">{{ $t('stats.weightedNone') }}</p>
    </details>

    <OutliersCard :dataset="dataset" />
    <ModelCard :dataset="dataset" />

    <h2>{{ $t('stats.regression') }}</h2>
    <p v-if="options.length < 2" class="hint">{{ $t('stats.needTwo') }}</p>
    <div v-else-if="settings" class="card">
      <div class="pick">
        <label class="fl">x<select v-model="settings.x" class="in"><option v-for="o in options" :key="o.value" :value="o.value">{{ o.label }}</option></select></label>
        <label class="fl">y<select v-model="settings.y" class="in"><option v-for="o in options" :key="o.value" :value="o.value">{{ o.label }}</option></select></label>
      </div>
      <div class="pick">
        <label class="fl">
          {{ $t('trend.type') }}
          <select class="in" :value="trend.type" @change="settings.type = ($event.target as HTMLSelectElement).value as typeof trend.type">
            <option v-for="tt in TREND_TYPES" :key="tt" :value="tt">{{ $t(`trend.types.${tt}`) }}</option>
          </select>
        </label>
        <label v-if="trend.type === 'polynomial'" class="fl">
          {{ $t('trend.degree') }}
          <select class="in" :value="trend.degree" @change="settings.degree = Number(($event.target as HTMLSelectElement).value)"><option v-for="d in [2, 3, 4, 5, 6]" :key="d" :value="d">{{ d }}</option></select>
        </label>
        <label v-if="trend.type === 'movingAverage'" class="fl">
          {{ $t('trend.period') }}
          <input class="in" type="number" min="2" max="20" :value="trend.period" @change="settings.period = Number(($event.target as HTMLInputElement).value) || 2" />
        </label>
      </div>
      <label v-if="trend.type === 'linear' || trend.type === 'polynomial'" class="check"><input v-model="settings.origin" type="checkbox" />{{ $t('stats.origin') }}</label>
      <div class="pick range">
        <span class="fl">{{ $t('trend.range') }}</span>
        <input class="in" type="text" inputmode="decimal" :aria-label="$t('trend.from')" :placeholder="$t('trend.from')" :value="rangeText(settings.range?.[0])" @change="setRange(0, $event)" />
        <input class="in" type="text" inputmode="decimal" :aria-label="$t('trend.to')" :placeholder="$t('trend.to')" :value="rangeText(settings.range?.[1])" @change="setRange(1, $event)" />
        <button v-if="settings.range" class="btn" @click="settings.range = null">{{ $t('trend.allPoints') }}</button>
      </div>
      <template v-if="fit">
        <template v-if="general && filled">
          <div class="formula">
            <span class="flabel">{{ $t('trend.general') }}</span>
            <div class="math" v-html="general.mathml" />
            <span class="flabel">{{ $t('trend.filled') }}</span>
            <div class="math big" role="math" :aria-label="filled.text" v-html="filled.mathml" />
          </div>
          <div class="row">
            <button class="btn" :title="$t('trend.wordHint')" @click="copyText('word', filled.mathml)">{{ copied === 'word' ? $t('trend.copied') : $t('trend.copyWord') }}</button>
            <button class="btn" @click="copyText('latex', filled.latex)">{{ copied === 'latex' ? $t('trend.copied') : $t('trend.copyLatex') }}</button>
            <button class="btn" @click="copyText('text', filled.text)">{{ copied === 'text' ? $t('trend.copied') : $t('trend.copyText') }}</button>
          </div>
          <dl class="coefs">
            <template v-for="c in coefs" :key="c.name">
              <dt>{{ c.name }}</dt>
              <dd>
                <span class="val">{{ minus(c.text) }}</span>
                <button class="btn mini" :aria-label="$t('trend.copyCoef', { name: c.name })" @click="copyText(`c${c.name}`, c.text)">{{ copied === `c${c.name}` ? '✓' : $t('trend.copy') }}</button>
                <span v-if="c.ci" class="ci">{{ $t('stats.ci95') }} {{ c.ci }}</span>
              </dd>
            </template>
          </dl>
        </template>
        <p v-else class="hint">{{ $t('trend.noFormula') }}</p>
        <p class="r2">
          <template v-if="fit.r2 !== null">R² = {{ significant(fit.r2, 5, locale) }} · </template>{{ $t('stats.points', { n: fit.n }) }}
          <template v-if="fit.skipped"> · {{ $t('trend.skipped', { n: fit.skipped }) }}</template>
        </p>
        <p v-if="fit.skipped" class="hint">{{ $t(`trend.skipWhy.${fit.type}`) }}</p>
        <p v-if="fit.type === 'exponential' || fit.type === 'power'" class="hint">{{ $t('trend.r2Log') }}</p>
        <p v-if="fit.origin" class="hint">{{ $t('stats.originNote') }}</p>
        <div v-if="fit.type !== 'movingAverage'" class="back">
          <label class="fl">{{ $t('stats.measured') }}<input v-model="measured" class="in" type="text" inputmode="decimal" /></label>
          <p class="result" aria-live="polite">
            <template v-if="backCalc && backCalc.x !== null">{{ xLabel }} = <b>{{ backCalc.x }}</b></template>
            <template v-else-if="backCalc">{{ $t('trend.noRoot') }}</template>
          </p>
        </div>
        <p v-if="quadratic && backCalc && backCalc.roots.length" class="hint">
          {{ $t('trend.abc', { roots: backCalc.roots.map((r, i) => `x${'₁₂'[i]} = ${r}`).join('; ') }) }}
        </p>
      </template>
      <p v-else class="hint">{{ $t('stats.noFit') }}</p>
    </div>
    <QpcrCard v-if="qpcrColumns(dataset)" :dataset="dataset" />
    <KineticPlateCard :dataset="dataset" />
    <CalibrationCard v-if="settings && settings.x && settings.y && trend.type === 'linear' && fit" :dataset="dataset" :x="settings.x" :y="settings.y" :origin="trend.origin" :range="settings.range" :weight="settings.weight" @set-y="(r) => (settings!.y = r)" @set-range="(r) => (settings!.range = r)" @set-weight="(w) => (settings!.weight = w)" />
    <GrowthCard v-if="settings && settings.x && settings.y && trend.type === 'exponential' && fit" :dataset="dataset" :settings="settings" :fit="fit" />
    <SeriesCard v-if="settings && settings.x && settings.y" :dataset="dataset" :settings="settings" />
  </section>
</template>

<style scoped>
.panel { display: flex; flex-direction: column; gap: 10px; }
h2 { margin: 8px 0 0; font-size: 0.9375rem; }
h2:first-child { margin-top: 0; }
.headrow { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.headrow h2 { margin: 0; }
.practice { display: flex; flex-direction: column; gap: 10px; }
.hint { margin: 0; font-size: 0.75rem; line-height: 1.5; color: var(--muted); }
.scroll { overflow-x: auto; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); }
.s { width: 100%; border-collapse: collapse; font-size: 0.8125rem; font-variant-numeric: tabular-nums; }
.s th, .s td { padding: 7px 8px; border-bottom: 1px solid var(--border); text-align: right; white-space: nowrap; }
.s tbody tr:last-child > * { border-bottom: 0; }
.s thead th { background: var(--subtle); font-weight: 600; color: var(--text-2); }
.s tbody th { text-align: left; font-weight: 500; white-space: normal; min-width: 120px; }
.card { display: flex; flex-direction: column; gap: 10px; padding: 14px; border: 1px solid var(--border); border-radius: 12px; background: var(--surface); }
.pick { display: flex; gap: 8px; flex-wrap: wrap; }
.pick .fl { flex: 1 1 160px; }
.pick.range { align-items: center; }
.pick.range .fl { flex: 0 0 auto; }
.pick.range .in { width: 90px; flex: 0 0 auto; }
.fl { display: flex; flex-direction: column; gap: 4px; font-size: 0.75rem; font-weight: 600; color: var(--text-2); min-width: 0; }
.in { height: 34px; border: 1px solid var(--border-strong); border-radius: 8px; padding: 0 8px; font-size: 0.8125rem; font-weight: 400; color: var(--text); background: var(--surface); min-width: 0; }
.in:focus { outline: none; border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-ring); }
.check { display: flex; align-items: center; gap: 8px; font-size: 0.8125rem; }
.check input { width: 16px; height: 16px; accent-color: var(--accent); }
.formula { display: grid; grid-template-columns: auto 1fr; gap: 6px 12px; align-items: center; }
.flabel { font-size: 0.75rem; font-weight: 600; color: var(--text-2); }
.math :deep(math) { display: inline-block; font-size: 1rem; margin: 0; }
.math.big :deep(math) { font-size: 1.25rem; }
.row { display: flex; gap: 6px; flex-wrap: wrap; }
.btn { height: 30px; padding: 0 10px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); font-size: 0.75rem; }
.btn.mini { height: 24px; padding: 0 8px; font-size: 0.6875rem; }
.coefs { display: grid; grid-template-columns: auto 1fr; gap: 4px 10px; margin: 0; font-size: 0.8125rem; align-items: center; }
.coefs dt { font-style: italic; font-weight: 600; }
.coefs dd { margin: 0; display: flex; align-items: center; gap: 8px; font-variant-numeric: tabular-nums; }
.ci { font-size: 0.75rem; color: var(--muted); }
.r2 { margin: 0; font-size: 0.8125rem; color: var(--text-2); }
.back { display: flex; align-items: flex-end; gap: 12px; padding-top: 10px; border-top: 1px solid var(--border-faint); }
.back .fl { width: 160px; }
.result { margin: 0 0 8px; font-size: 0.875rem; }
.more { font-size: 0.8125rem; }
.more > summary { cursor: pointer; color: var(--accent-dark); font-weight: 600; }
.more > * + * { margin-top: 8px; }
.more h3 { margin-top: 14px; font-size: 0.8125rem; }
</style>
