<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { refLabel } from '../charts/builder'
import { type Dataset, insertColumn, parseNumber } from '../data/dataset'
import { quantityOf } from '../data/quantity'
import { significant } from '../format'
import { backCalculate, calibrate, residualSpec, unknownRows } from '../stats/calibration'
import { trendFormula } from '../stats/formula-view'
import { type Weighting, WEIGHTINGS, lackOfFit, linearRange, mandel, weightedBackCalc, weightedRegression } from '../stats/methodcomp'
import { resolveRef, rowValues, series } from '../stats/stats'
import ChartView from './ChartView.vue'

const props = defineProps<{ dataset: Dataset; x: string; y: string; origin: boolean; range?: [number, number] | null; weight?: Weighting | null }>()
const emit = defineEmits<{ 'set-y': [ref: string]; 'set-range': [range: [number, number]]; 'set-weight': [w: Weighting | null] }>()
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

/** Een kolom met de verdunning per monster; anders één verdunning voor alle monsters (v0.43.0). */
const dilutionCol = computed(() => ds.value.columns.find((c) => c.kind === 'number' && !c.group && quantityOf(c) === 'dilution') ?? null)
const dilution = ref('1')
const factorOf = (r: number) => {
  const k = dilutionCol.value ? parseNumber(ds.value.rows[r]![ds.value.columns.indexOf(dilutionCol.value)] ?? '') : parseNumber(dilution.value)
  return k === null || !(k > 0) ? null : k < 1 ? 1 / k : k
}
const diluted = computed(() => !!dilutionCol.value || (factorOf(0) ?? 1) !== 1)

/**
 * Interne standaard (v0.44.0): een kolom met het signaal van de interne standaard. Dan kalibreer je op de
 * verhouding analyt / interne standaard; die corrigeert voor verschillen in injectievolume en opwerking.
 */
const isName = (name: string) => /(interne|internal) standa/i.test(name) || /^IS(\s|\(|$)/.test(name.trim())
const internal = computed(() => {
  const yCol = props.y.startsWith('c:') ? ds.value.columns.find((c) => c.id === props.y.slice(2)) : undefined
  const isCol = ds.value.columns.find((c) => c.kind === 'number' && isName(c.name) && `c:${c.id}` !== props.x && `c:${c.id}` !== props.y)
  const usesRatio = !!yCol?.formula && yCol.formula.op === 'divide' && !!yCol.formula.by && ds.value.columns.some((c) => `c:${c.id}` === (yCol.formula as { by?: string }).by && isName(c.name))
  return { isCol: usesRatio ? undefined : isCol, usesRatio }
})
function useRatio() {
  const isCol = internal.value.isCol
  if (!isCol) return
  const yCol = ds.value.columns.find((c) => (props.y.startsWith('g:') ? c.group === props.y.slice(2) : c.id === props.y.slice(2)))
  const index = ds.value.columns.length
  insertColumn(ds.value, index)
  const col = ds.value.columns[index]!
  Object.assign(col, { name: t('calibration.ratioName', { y: yCol?.name ?? 'y', is: isCol.name }), unit: '', kind: 'number', group: null, formula: { op: 'divide', of: props.y, by: `c:${isCol.id}` } })
  emit('set-y', `c:${col.id}`)
}

/**
 * Past een rechte lijn (v0.45.0)? Mandel vergelijkt met een tweedegraads lijn; lack-of-fit vergelijkt de
 * afwijking van de lijn met de spreiding tussen herhalingen. Met herhalingen telt elke meting apart.
 */
const points = computed(() => {
  if (!refs.value) return { x: [] as number[], y: [] as number[] }
  const xs = series(ds.value, refs.value.x)
  const yr = refs.value.y
  const ys = series(ds.value, yr)
  const x: number[] = []
  const y: number[] = []
  xs.forEach((xv, r) => {
    if (xv === null || (props.range && (xv < props.range[0] || xv > props.range[1]))) return
    const vals = 'group' in yr ? rowValues(ds.value, ds.value.rows[r]!, yr.group) : ys[r] === null ? [] : [ys[r]!]
    for (const v of vals) {
      x.push(xv)
      y.push(v)
    }
  })
  return { x, y }
})
const linearity = computed(() => {
  if (props.origin) return null
  const m = mandel(points.value.x, points.value.y)
  const lof = lackOfFit(points.value.x, points.value.y)
  const bends = (m && m.p < 0.05) || (lof && lof.p < 0.05)
  return { mandel: m, lof, bends: !!bends, suggestion: bends ? linearRange(points.value.x, points.value.y) : null }
})
/** ‘p = 0,056’ of ‘p < 0,001’. */
const pFmt = (p: number) => (p < 0.001 ? `p < ${f(0.001, 1)}` : `p = ${f(p, 2)}`)

/** Gewogen regressie (v0.45.0) op dezelfde standaarden als de gewone lijn. */
const wfit = computed(() => (props.weight && cal.value ? weightedRegression(cal.value.residuals.map((p) => p.x), cal.value.residuals.map((p) => p.y), props.weight) : null))
function setWeight(e: Event) {
  const v = (e.target as HTMLSelectElement).value
  emit('set-weight', v ? (v as Weighting) : null)
}

/** Eiwitbepalingen: golflengte en werkbereik, alleen als hint. */
const METHODS = ['bradford', 'bca', 'lowry'] as const
const method = ref<'' | (typeof METHODS)[number]>('')

const unknowns = computed(() => {
  if (!cal.value || !refs.value) return []
  const ys = series(ds.value, refs.value.y)
  return unknownRows(ds.value, refs.value.x, refs.value.y).map((r) => {
    const y = ys[r]!
    // Zoals in de berekende kolom: met herhalingen telt m = het aantal herhalingen van het monster.
    const yr = refs.value!.y
    const m = 'group' in yr ? Math.max(1, rowValues(ds.value, ds.value.rows[r]!, yr.group).length) : 1
    const w = wfit.value ? weightedBackCalc(wfit.value, props.weight!, y, m) : null
    const [lo, hi] = cal.value!.xRange
    const b = w ? { ...w, outside: w.x < lo || w.x > hi, belowLoq: false } : backCalculate(cal.value!, y, m)
    const k = factorOf(r)
    return { row: r, name: rowName(r), y: f(y, 4), x: b ? f(b.x) : '', se: b?.se ? f(b.se, 2) : '', original: b && k !== null ? f(b.x * k) : '', originalSe: b?.se && k !== null ? f(b.se * k, 2) : '', outside: !!b?.outside, belowLoq: !!b?.belowLoq && !b?.outside }
  })
})

const equation = computed(() => {
  if (!cal.value) return ''
  const w = wfit.value
  const fit = { type: 'linear' as const, coef: w ? [w.slope, w.intercept] : [cal.value.fit.slope, cal.value.fit.intercept], r2: w ? w.r2 : cal.value.fit.r2, n: cal.value.n, skipped: 0, degree: 1, origin: props.origin, range: cal.value.xRange }
  return trendFormula(fit, true, { locale: locale.value })?.text ?? ''
})

const sentence = computed(() => {
  const c = cal.value
  if (!c) return ''
  const out = unknowns.value.filter((u) => u.outside).length
  const w = wfit.value
  if (w) return [t('calibration.sentenceWeighted', { n: w.n, w: props.weight === '1/x' ? '1/x' : '1/x²', lo: f(c.xRange[0]), hi: withUnit(f(c.xRange[1]), xUnit.value), eq: equation.value, r2: significant(w.r2, 4, locale.value) }), out ? t('calibration.sentenceOutside', { k: out, m: unknowns.value.length }, out) : ''].filter(Boolean).join(' ')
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
  const k = dilutionCol.value ? null : factorOf(0)
  const factor = dilutionCol.value ? { by: `c:${dilutionCol.value.id}` } : k !== null && k !== 1 ? { factor: k } : {}
  const name = diluted.value ? t('calibration.originalName', { name: xCol?.name ?? 'x' }) : t('calibration.columnName', { name: xCol?.name ?? 'x' })
  Object.assign(col, { name, unit: xUnit.value, kind: 'number', group: null, formula: { op: 'backCalc', of: props.y, x: props.x, y: props.y, ...(props.origin ? { origin: true } : {}), ...(props.range ? { range: [...props.range] as [number, number] } : {}), ...(props.weight ? { weight: props.weight } : {}), ...factor } })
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

    <template v-if="linearity && (linearity.mandel || linearity.lof)">
      <h4>{{ $t('calibration.linearity') }}</h4>
      <dl class="kv">
        <template v-if="linearity.mandel"><dt>{{ $t('calibration.mandel') }}</dt><dd>F = {{ f(linearity.mandel.f, 3) }}, {{ pFmt(linearity.mandel.p) }}</dd></template>
        <template v-if="linearity.lof"><dt>{{ $t('calibration.lof') }}</dt><dd>F = {{ f(linearity.lof.f, 3) }}, {{ pFmt(linearity.lof.p) }}</dd></template>
      </dl>
      <p v-if="linearity.bends" class="hint warnText" role="alert">{{ $t('calibration.bends') }}</p>
      <div v-if="linearity.suggestion" class="row">
        <button class="btn" @click="emit('set-range', linearity.suggestion.range)">{{ $t('calibration.useRange', { lo: f(linearity.suggestion.range[0]), hi: withUnit(f(linearity.suggestion.range[1]), xUnit) }) }}</button>
      </div>
      <p v-else-if="linearity.bends" class="hint">{{ $t('calibration.noRange') }}</p>
      <p class="hint">{{ $t('calibration.linearityHint') }}</p>
    </template>

    <label class="fl">
      <span>{{ $t('calibration.weight') }}</span>
      <select :value="weight ?? ''" @change="setWeight">
        <option value="">{{ $t('calibration.weights.none') }}</option>
        <option v-for="w in WEIGHTINGS" :key="w" :value="w">{{ w === '1/x' ? '1/x' : '1/x²' }}</option>
      </select>
    </label>
    <template v-if="wfit">
      <dl class="kv">
        <dt>{{ $t('calibration.weightedFit') }}</dt><dd>{{ equation }}</dd>
        <dt>{{ $t('calibration.weightedSy') }}</dt><dd>{{ f(wfit.sy, 3) }}</dd>
      </dl>
      <p class="hint">{{ $t('calibration.weightHint', { n: wfit.dropped }, wfit.dropped) }}</p>
    </template>

    <p v-if="internal.usesRatio" class="hint">{{ $t('calibration.ratioUsed') }}</p>
    <div v-else-if="internal.isCol" class="row">
      <button class="btn" @click="useRatio">{{ $t('calibration.useRatio', { name: internal.isCol.name }) }}</button>
      <span class="hint">{{ $t('calibration.ratioHint') }}</span>
    </div>
    <label class="fl">
      <span>{{ $t('calibration.method') }}</span>
      <select v-model="method">
        <option value="">{{ $t('calibration.methods.none') }}</option>
        <option v-for="m in METHODS" :key="m" :value="m">{{ $t(`calibration.methods.${m}`) }}</option>
      </select>
    </label>
    <p v-if="method" class="hint">{{ $t(`calibration.methodHint.${method}`) }}</p>

    <h4>{{ $t('calibration.unknowns') }}</h4>
    <p v-if="dilutionCol" class="hint">{{ $t('calibration.dilutionFrom', { name: dilutionCol.name }) }}</p>
    <label v-else class="fl">
      <span>{{ $t('calibration.dilution') }}</span>
      <input v-model="dilution" inputmode="decimal" />
    </label>
    <p v-if="!unknowns.length" class="hint">{{ $t('calibration.noUnknowns') }}</p>
    <table v-else class="s">
      <thead>
        <tr>
          <th>{{ $t('calibration.sample') }}</th>
          <th>{{ refLabel(dataset, y) }}</th>
          <th>{{ diluted ? $t('calibration.inWell') : refLabel(dataset, x) }}</th>
          <th v-if="diluted">{{ $t('calibration.inSample') }}</th>
          <th />
        </tr>
      </thead>
      <tbody>
        <tr v-for="u in unknowns" :key="u.row" :class="{ warn: u.outside }">
          <th>{{ u.name }}</th>
          <td>{{ u.y }}</td>
          <td>{{ u.x }}<span v-if="u.se" class="se"> ± {{ u.se }}</span></td>
          <td v-if="diluted">{{ u.original }}<span v-if="u.originalSe" class="se"> ± {{ u.originalSe }}</span></td>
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
.fl { display: flex; align-items: center; gap: 8px; font-size: 0.75rem; color: var(--text-2); }
.fl input, .fl select { height: 30px; padding: 0 8px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); font-size: 0.8125rem; }
.fl input { width: 80px; }
.btn { height: 30px; padding: 0 10px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); font-size: 0.75rem; }
.sentence { margin: 0; padding: 10px 12px; border-radius: 8px; background: var(--subtle); font-size: 0.8125rem; line-height: 1.6; }
</style>
