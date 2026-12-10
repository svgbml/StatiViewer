<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { type Dataset, headerLabel, newId } from '../data/dataset'
import { store } from '../store'
import { findPeaks, standardAddition } from '../stats/analytical'
import { deming, passingBablok, tostPaired } from '../stats/methodcomp'
import { regression } from '../stats/stats'
import { parseNumber } from '../data/dataset'
import { refQuantity } from '../data/quantity'
import { significant } from '../format'
import { fitTrend } from '../stats/fit'
import { arrhenius, binding, eadieHofstee, hanes, inhibition, inhibitionData } from '../stats/enzyme'
import { type SeriesKind, SERIES_KINDS, detectSeries, dilution, kinetics, ladder, lineweaverBurk, peak, relative, titration } from '../stats/series'
import { pairs, resolveRef, series as seriesValues } from '../stats/stats'

const props = defineProps<{ dataset: Dataset; settings: NonNullable<Dataset['regression']> }>()
const { t, locale } = useI18n()

const detected = computed(() => detectSeries(props.dataset, props.settings.x, props.settings.y))
/** Zelf gekozen soort gaat voor; 'none' zet de kaart uit. */
const kind = computed<SeriesKind | null>(() => (props.settings.series === 'none' ? null : (props.settings.series ?? detected.value)))
function setKind(e: Event) {
  const v = (e.target as HTMLSelectElement).value
  props.settings.series = v === 'auto' ? null : (v as SeriesKind | 'none')
}

const colOf = (ref: string | null | undefined) => (ref ? props.dataset.columns.find((c) => (ref.startsWith('g:') ? c.group === ref.slice(2) : c.id === ref.slice(2))) : undefined)
const xUnit = computed(() => colOf(props.settings.x)?.unit ?? '')
const yUnit = computed(() => colOf(props.settings.y)?.unit ?? '')
const label = (ref: string | null | undefined) => {
  const c = colOf(ref)
  return c ? headerLabel(c) : ''
}
const f = (v: number | null | undefined, d = 4) => (v === null || v === undefined || !Number.isFinite(v) ? '—' : significant(v, d, locale.value).replace(/^-/, '−'))
const u = (v: string, unit: string) => (unit && v !== '—' ? `${v} ${unit}` : v)

const data = computed(() => {
  const x = resolveRef(props.dataset, props.settings.x)
  const y = resolveRef(props.dataset, props.settings.y)
  return x && y ? pairs(props.dataset, x, y) : { x: [], y: [] }
})

const result = computed(() => {
  const { x, y } = data.value
  switch (kind.value) {
    case 'dilution':
      return { kind: 'dilution' as const, r: dilution(x, y, refQuantity(props.dataset, props.settings.y) === 'count') }
    case 'doseResponse':
      return { kind: 'doseResponse' as const, r: fitTrend(x, y, { type: 'logistic4', degree: 2, period: 2, origin: false }) }
    case 'kinetics':
      return { kind: 'kinetics' as const, r: kinetics(x, y) }
    case 'enzyme': {
      // Met remmer: Michaelis-Menten en de linearisaties alleen op de reeks zonder remmer (v0.43.0).
      const xr = resolveRef(props.dataset, props.settings.x)
      const yr = resolveRef(props.dataset, props.settings.y)
      const inh = xr && yr ? inhibitionData(props.dataset, xr, yr) : null
      const free = inh ? inh.points.filter((p) => p.i === 0) : null
      const [s, v] = free && free.length >= 3 ? [free.map((p) => p.s), free.map((p) => p.v)] : [x, y]
      return {
        kind: 'enzyme' as const,
        r: fitTrend(s, v, { type: 'michaelisMenten', degree: 2, period: 2, origin: false }),
        lin: [
          { id: 'lb', r: lineweaverBurk(s, v) },
          { id: 'hanes', r: hanes(s, v) },
          { id: 'eadie', r: eadieHofstee(s, v) },
        ],
        inh: inh ? { ...inh, fits: inhibition(inh.points), levels: [...new Set(inh.points.map((p) => p.i))].sort((a, b) => a - b) } : null,
      }
    }
    case 'binding':
      return { kind: 'binding' as const, r: binding(x, y) }
    case 'addition':
      return { kind: 'addition' as const, r: standardAddition(x, y) }
    case 'methods': {
      const ols = regression(x, y)
      return { kind: 'methods' as const, r: ols, deming: deming(x, y, parseNumber(lambda.value) ?? 1), pb: passingBablok(x, y), tost: parseNumber(margin.value) ? tostPaired(x, y, parseNumber(margin.value)!) : null }
    }
    case 'titration':
      return { kind: 'titration' as const, r: titration(x, y) }
    case 'spectrum':
    case 'temperature': {
      const r = peak(x, y)
      // Arrhenius alleen over het stijgende deel, tot het optimum; daarboven denatureert het enzym.
      const rising = r && kind.value === 'temperature' ? x.flatMap((v, i) => (v <= r.xPeak ? [i] : [])) : []
      const arr = rising.length >= 3 ? arrhenius(rising.map((i) => x[i]!), rising.map((i) => y[i]!), /^K$/.test(xUnit.value.trim())) : null
      return { kind: kind.value, r, rel: relative(y), x, y, arr }
    }
    case 'ladder': {
      // De afstand en de grootte mogen op x of y staan.
      const sizeOnX = refQuantity(props.dataset, props.settings.x) === 'size'
      const xr = resolveRef(props.dataset, props.settings.x)
      const yr = resolveRef(props.dataset, props.settings.y)
      if (!xr || !yr) return null
      const xs = seriesValues(props.dataset, xr)
      const ys = seriesValues(props.dataset, yr)
      const rows = xs.map((v, i) => ({ row: i, distance: sizeOnX ? ys[i]! : v, size: sizeOnX ? v : ys[i]! }))
      return { kind: 'ladder' as const, r: ladder(rows), sizeOnX }
    }
    default:
      return null
  }
})

const distanceUnit = computed(() => (result.value?.kind === 'ladder' && result.value.sizeOnX ? yUnit.value : xUnit.value))
const ORDER_WORD = ['zero', 'first', 'second'] as const

function kUnit(order: 0 | 1 | 2) {
  const tu = xUnit.value
  const cu = yUnit.value
  if (!tu) return ''
  if (order === 1) return `${tu}⁻¹`
  if (order === 0) return cu ? `${cu}/${tu}` : `/${tu}`
  return cu ? `${cu}⁻¹ ${tu}⁻¹` : `${tu}⁻¹`
}

const sentence = computed(() => {
  const r = result.value
  if (!r || !r.r) return ''
  switch (r.kind) {
    case 'dilution':
      return r.r.mean === null ? '' : t('series.dilution.sentence', { mean: u(f(r.r.mean, 3), yUnit.value), n: r.r.n, sd: r.r.sd === null ? '' : t('series.dilution.sd', { sd: f(r.r.sd, 2) }) }, r.r.n)
    case 'doseResponse': {
      const [a, b, c, d] = r.r.coef as [number, number, number, number]
      return t('series.dose.sentence', { ec: a > d ? 'IC50' : 'EC50', c: u(f(c, 3), xUnit.value), b: f(b, 3), r2: f(r.r.r2, 5), n: r.r.n })
    }
    case 'kinetics': {
      const b = r.r.best
      return t('series.kinetics.sentence', { order: t(`series.kinetics.${ORDER_WORD[b.order]}`), r2: f(b.r2, 5), k: u(f(b.k, 3), kUnit(b.order)), half: u(f(b.halfLife, 3), xUnit.value) })
    }
    case 'enzyme': {
      const base = t('series.enzyme.sentence', { vmax: u(f(r.r.coef[0], 3), yUnit.value), km: u(f(r.r.coef[1], 3), xUnit.value), r2: f(r.r.r2, 5), n: r.r.n })
      const best = r.inh?.fits?.[0]
      return best ? `${base} ${t('series.enzyme.inhSentence', { model: t(`series.enzyme.modelsAdj.${best.model}`), w: f(best.weight * 100, 2), ki: u(f(best.ki, 3), xUnit.value) })}` : base
    }
    case 'methods': {
      const pb = r.pb
      if (!pb) return ''
      const base = t('series.methods.sentence', { n: pb.n, b: f(pb.slope, 3), blo: f(pb.slopeCi[0], 3), bhi: f(pb.slopeCi[1], 3), a: f(pb.intercept, 3), alo: f(pb.interceptCi[0], 3), ahi: f(pb.interceptCi[1], 3) })
      const verdict = t(contains(pb.slopeCi, 1) && contains(pb.interceptCi, 0) ? 'series.methods.same' : 'series.methods.differ')
      const tost = r.tost ? t(r.tost.equivalent ? 'series.methods.tostYes' : 'series.methods.tostNo', { m: u(margin.value, yUnit.value), p: f(r.tost.p, 2) }) : ''
      return [base, verdict, tost].filter(Boolean).join(' ')
    }
    case 'addition':
      return t('series.addition.sentence', { c: u(f(r.r.c, 3), xUnit.value), se: f(r.r.se, 2), lo: f(r.r.ci[0], 3), hi: f(r.r.ci[1], 3), n: r.r.n, r2: f(r.r.r2, 5) })
    case 'binding':
      return t('series.binding.sentence', { bmax: u(f(r.r.bmax, 3), yUnit.value), kd: u(f(r.r.kd, 3), xUnit.value), r2: f(r.r.r2, 5), n: r.r.n })
    case 'titration':
      return t('series.titration.sentence', { veq: u(f(r.r.veq, 3), xUnit.value), ph: f(r.r.phEq, 3), half: f(r.r.halfPh, 3) })
    case 'spectrum':
      return t('series.spectrum.sentence', { l: u(f(r.r.xPeak, 4), xUnit.value), a: f(r.r.yPeak, 3) })
    case 'temperature': {
      const base = t('series.temperature.sentence', { t: u(f(r.r.xPeak, 3), xUnit.value), a: u(f(r.r.yPeak, 3), yUnit.value) })
      return r.arr ? `${base} ${t('series.arrhenius.sentence', { ea: f(r.arr.ea, 3), q10: f(r.arr.q10, 3), n: r.arr.n, r2: f(r.arr.r2, 4) })}` : base
    }
    case 'ladder': {
      const first = r.r.unknowns[0]
      const base = t('series.ladder.fit', { a: f(r.r.slope, 4), b: f(r.r.intercept, 4), r2: f(r.r.r2, 5), n: r.r.n })
      return first ? `${base} ${t('series.ladder.sentence', { d: u(f(first.distance, 3), distanceUnit.value), s: f(first.size, 3) })}` : base
    }
  }
  return ''
})

/** De niet-lineaire lijn ook in de regressie gebruiken (en zo in de formule hierboven). */
const trendFor = computed(() => (kind.value === 'doseResponse' ? 'logistic4' : kind.value === 'enzyme' || kind.value === 'binding' ? 'michaelisMenten' : null))
/** Methodevergelijking (v0.45.0): λ voor Deming en de marge voor de equivalentietoets. */
const lambda = ref('1')
const margin = ref('')
const contains = (ci: [number, number] | null | undefined, v: number) => !!ci && ci[0] <= v && v <= ci[1]

/** Pieken in een spectrum (v0.44.0): drempel als deel van het bereik van y. */
const peakThreshold = ref(0.05)
const peaks = computed(() => (kind.value === 'spectrum' ? findPeaks(data.value.x, data.value.y, peakThreshold.value) : []))
/** De grafieken van deze dataset waar de pieken als label in kunnen. */
const charts = computed(() => (store.current.value?.charts ?? []).filter((c) => c.datasetId === props.dataset.id && c.x === props.settings.x))
const labelled = ref(false)
function labelPeaks() {
  for (const c of charts.value) {
    const notes = (c.annotations ??= [])
    for (const p of peaks.value) {
      const text = `${f(p.x, 4)}${xUnit.value ? ` ${xUnit.value}` : ''}`
      if (!notes.some((n) => n.text === text)) notes.push({ id: newId(), x: p.x, y: p.y, text, arrow: true, dx: 0, dy: -28 })
    }
  }
  labelled.value = true
  setTimeout(() => (labelled.value = false), 2500)
}

function useTrend() {
  if (trendFor.value) props.settings.type = trendFor.value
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
  <div v-if="detected || settings.series" class="card">
    <div class="head">
      <h3>{{ kind ? $t(`series.kinds.${kind}`) : $t('series.title') }}</h3>
      <label class="kind">
        <span class="sr-only">{{ $t('series.kindLabel') }}</span>
        <select class="in small" :value="settings.series ?? 'auto'" @change="setKind">
          <option value="auto">{{ detected ? $t('series.auto', { kind: $t(`series.kinds.${detected}`) }) : $t('series.autoNone') }}</option>
          <option v-for="k in SERIES_KINDS" :key="k" :value="k">{{ $t(`series.kinds.${k}`) }}</option>
          <option value="none">{{ $t('series.none') }}</option>
        </select>
      </label>
    </div>
    <p v-if="kind" class="hint">{{ $t(`series.hints.${kind}`) }}</p>

    <template v-if="result && result.r">
      <!-- Verdunningsreeks -->
      <template v-if="result.kind === 'dilution'">
        <table class="t">
          <thead><tr><th>{{ $t('series.dilution.factor') }}</th><th>{{ label(settings.y) }}</th><th>{{ $t('series.dilution.original') }}</th></tr></thead>
          <tbody>
            <tr v-for="(row, i) in result.r.rows" :key="i" :class="{ off: !row.used }">
              <td>{{ f(row.factor, 3) }}×</td>
              <td>{{ f(row.y, 4) }}</td>
              <td>{{ f(row.original, 3) }}</td>
            </tr>
          </tbody>
        </table>
        <p v-if="result.r.counts" class="hint">{{ $t('series.dilution.counts') }}</p>
        <p class="hint">{{ $t('series.dilution.linear', { slope: f(result.r.slope, 3), r2: f(result.r.r2, 4) }) }}</p>
      </template>

      <!-- Dosis-respons -->
      <dl v-else-if="result.kind === 'doseResponse'" class="kv">
        <dt>{{ result.r.coef[0]! > result.r.coef[3]! ? 'IC50' : 'EC50' }}</dt><dd>{{ u(f(result.r.coef[2], 4), xUnit) }}</dd>
        <dt>{{ $t('series.dose.hill') }}</dt><dd>{{ f(result.r.coef[1], 4) }}</dd>
        <dt>{{ $t('series.dose.start') }}</dt><dd>{{ u(f(result.r.coef[0], 4), yUnit) }}</dd>
        <dt>{{ $t('series.dose.end') }}</dt><dd>{{ u(f(result.r.coef[3], 4), yUnit) }}</dd>
        <dt>R²</dt><dd>{{ f(result.r.r2, 5) }}</dd>
      </dl>

      <!-- Kinetiek -->
      <table v-else-if="result.kind === 'kinetics'" class="t">
        <thead><tr><th>{{ $t('series.kinetics.order') }}</th><th>{{ $t('series.kinetics.plot') }}</th><th>R²</th><th>k</th><th>t½</th></tr></thead>
        <tbody>
          <tr v-for="fit in result.r.fits" :key="fit.order" :class="{ best: fit.order === result.r.best.order }">
            <td>{{ $t(`series.kinetics.${ORDER_WORD[fit.order]}`) }}</td>
            <td>{{ ['[A]', 'ln[A]', '1/[A]'][fit.order] }}</td>
            <td>{{ f(fit.r2, 5) }}</td>
            <td>{{ u(f(fit.k, 3), kUnit(fit.order)) }}</td>
            <td>{{ u(f(fit.halfLife, 3), xUnit) }}</td>
          </tr>
        </tbody>
      </table>

      <!-- Enzym -->
      <template v-else-if="result.kind === 'enzyme'">
        <dl class="kv">
          <dt>V<sub>max</sub></dt><dd>{{ u(f(result.r.coef[0], 4), yUnit) }}</dd>
          <dt>K<sub>m</sub></dt><dd>{{ u(f(result.r.coef[1], 4), xUnit) }}</dd>
          <dt>R²</dt><dd>{{ f(result.r.r2, 5) }}</dd>
        </dl>
        <h4>{{ $t('series.enzyme.linTitle') }}</h4>
        <table class="t">
          <thead><tr><th>{{ $t('series.enzyme.method') }}</th><th>V<sub>max</sub></th><th>K<sub>m</sub></th><th>R²</th></tr></thead>
          <tbody>
            <tr class="best"><td>{{ $t('series.enzyme.mm') }}</td><td>{{ f(result.r.coef[0], 4) }}</td><td>{{ f(result.r.coef[1], 4) }}</td><td>{{ f(result.r.r2, 4) }}</td></tr>
            <tr v-for="l in result.lin" :key="l.id"><td>{{ $t(`series.enzyme.lin.${l.id}`) }}</td><td>{{ f(l.r?.vmax, 4) }}</td><td>{{ f(l.r?.km, 4) }}</td><td>{{ f(l.r?.r2, 4) }}</td></tr>
          </tbody>
        </table>
        <p class="hint">{{ $t('series.enzyme.linHint') }}</p>

        <template v-if="result.inh">
          <h4>{{ $t('series.enzyme.inhTitle') }}</h4>
          <p class="hint">{{ result.inh.form === 'long' ? $t('series.enzyme.inhLong', { name: result.inh.column }) : $t('series.enzyme.inhWide', { levels: result.inh.levels.map((v) => f(v, 3)).join('; ') }) }}</p>
          <table v-if="result.inh.fits" class="t">
            <thead><tr><th>{{ $t('series.enzyme.model') }}</th><th>V<sub>max</sub></th><th>K<sub>m</sub></th><th>K<sub>i</sub></th><th>AICc</th><th>{{ $t('series.enzyme.weight') }}</th></tr></thead>
            <tbody>
              <tr v-for="(m, i) in result.inh.fits" :key="m.model" :class="{ best: i === 0 }">
                <td>{{ $t(`series.enzyme.models.${m.model}`) }}</td><td>{{ f(m.vmax, 4) }}</td><td>{{ f(m.km, 4) }}</td>
                <td>{{ f(m.ki, 4) }}<span v-if="m.alpha !== null"> (α = {{ f(m.alpha, 3) }})</span></td>
                <td>{{ f(m.aicc, 4) }}</td><td>{{ m.weight < 0.001 ? `< ${f(0.1, 1)}` : f(m.weight * 100, 2) }} %</td>
              </tr>
            </tbody>
          </table>
          <p v-else class="hint">{{ $t('series.enzyme.inhNone') }}</p>
          <p class="hint">{{ $t('series.enzyme.inhHint') }}</p>
        </template>
      </template>

      <!-- Methodevergelijking -->
      <template v-else-if="result.kind === 'methods'">
        <table class="t">
          <thead><tr><th>{{ $t('series.methods.method') }}</th><th>{{ $t('series.methods.slope') }}</th><th>95%-BI</th><th>{{ $t('series.methods.intercept') }}</th><th>95%-BI</th></tr></thead>
          <tbody>
            <tr><td>{{ $t('series.methods.ols') }}</td><td>{{ f(result.r.slope, 4) }}</td><td>—</td><td>{{ f(result.r.intercept, 4) }}</td><td>—</td></tr>
            <tr v-if="result.deming"><td>Deming</td><td>{{ f(result.deming.slope, 4) }}</td><td>{{ result.deming.slopeCi ? `${f(result.deming.slopeCi[0], 3)} – ${f(result.deming.slopeCi[1], 3)}` : '—' }}</td><td>{{ f(result.deming.intercept, 4) }}</td><td>{{ result.deming.interceptCi ? `${f(result.deming.interceptCi[0], 3)} – ${f(result.deming.interceptCi[1], 3)}` : '—' }}</td></tr>
            <tr v-if="result.pb" class="best"><td>Passing-Bablok</td><td>{{ f(result.pb.slope, 4) }}</td><td>{{ f(result.pb.slopeCi[0], 3) }} – {{ f(result.pb.slopeCi[1], 3) }}</td><td>{{ f(result.pb.intercept, 4) }}</td><td>{{ f(result.pb.interceptCi[0], 3) }} – {{ f(result.pb.interceptCi[1], 3) }}</td></tr>
          </tbody>
        </table>
        <p v-if="result.pb" class="hint">{{ $t(contains(result.pb.slopeCi, 1) && contains(result.pb.interceptCi, 0) ? 'series.methods.same' : 'series.methods.differ') }}</p>
        <p class="hint">{{ $t('series.methods.hint') }}</p>
        <div class="row">
          <label class="kind">{{ $t('series.methods.lambda') }} <input v-model="lambda" class="in small num" inputmode="decimal" /></label>
          <label class="kind">{{ $t('series.methods.margin') }} <input v-model="margin" class="in small num" inputmode="decimal" :placeholder="yUnit" /></label>
        </div>
        <p v-if="result.tost" class="hint" :class="{ warnText: !result.tost.equivalent }">
          {{ $t('series.methods.tost', { d: f(result.tost.mean, 3), lo: f(result.tost.ci90[0], 3), hi: f(result.tost.ci90[1], 3), p: f(result.tost.p, 2) }) }}
          {{ $t(result.tost.equivalent ? 'series.methods.tostYes' : 'series.methods.tostNo', { m: u(margin, yUnit), p: f(result.tost.p, 2) }) }}
        </p>
        <p v-else class="hint">{{ $t('series.methods.tostHint') }}</p>
      </template>

      <!-- Standaardadditie -->
      <template v-else-if="result.kind === 'addition'">
        <dl class="kv">
          <dt>{{ $t('series.addition.c') }}</dt><dd>{{ u(f(result.r.c, 4), xUnit) }} ± {{ f(result.r.se, 2) }}</dd>
          <dt>{{ $t('series.addition.ci') }}</dt><dd>{{ f(result.r.ci[0], 4) }} – {{ u(f(result.r.ci[1], 4), xUnit) }}</dd>
          <dt>{{ $t('series.addition.slope') }}</dt><dd>{{ f(result.r.slope, 4) }}</dd>
          <dt>R²</dt><dd>{{ f(result.r.r2, 5) }}</dd>
        </dl>
        <p class="hint">{{ $t('series.addition.how') }}</p>
      </template>

      <!-- Binding -->
      <template v-else-if="result.kind === 'binding'">
        <dl class="kv">
          <dt>B<sub>max</sub></dt><dd>{{ u(f(result.r.bmax, 4), yUnit) }}</dd>
          <dt>K<sub>d</sub></dt><dd>{{ u(f(result.r.kd, 4), xUnit) }}</dd>
          <dt>R²</dt><dd>{{ f(result.r.r2, 5) }}</dd>
        </dl>
        <p v-if="result.r.scatchard" class="hint">{{ $t('series.binding.scatchard', { kd: u(f(result.r.scatchard.kd, 4), xUnit), bmax: u(f(result.r.scatchard.bmax, 4), yUnit) }) }}</p>
        <p v-if="result.r.saturation < 0.8" class="hint warnText">{{ $t('series.binding.unsaturated', { p: f(result.r.saturation * 100, 2) }) }}</p>
      </template>

      <!-- Titratie -->
      <dl v-else-if="result.kind === 'titration'" class="kv">
        <dt>{{ $t('series.titration.veq') }}</dt><dd>{{ u(f(result.r.veq, 4), xUnit) }}</dd>
        <dt>{{ $t('series.titration.phEq') }}</dt><dd>{{ f(result.r.phEq, 3) }}</dd>
        <dt>{{ $t('series.titration.slope') }}</dt><dd>{{ f(result.r.slope, 3) }}</dd>
        <dt>{{ $t('series.titration.half') }}</dt><dd>{{ f(result.r.halfPh, 3) }}</dd>
      </dl>

      <!-- Spectrum en temperatuur -->
      <template v-else-if="result.kind === 'spectrum' || result.kind === 'temperature'">
        <dl class="kv">
          <dt>{{ $t(`series.${result.kind}.max`) }}</dt><dd>{{ u(f(result.r.xPeak, 4), xUnit) }}</dd>
          <dt>{{ $t('series.peakValue') }}</dt><dd>{{ u(f(result.r.yPeak, 4), yUnit) }}</dd>
        </dl>
        <p class="hint">{{ result.r.refined ? $t('series.refined', { x: u(f(result.r.xMax, 4), xUnit) }) : $t('series.edge') }}</p>
        <template v-if="result.kind === 'spectrum'">
          <h4>{{ $t('series.spectrum.peaks') }}</h4>
          <label class="kind">{{ $t('series.spectrum.threshold') }}
            <select v-model.number="peakThreshold" class="in small">
              <option :value="0.01">1 %</option>
              <option :value="0.02">2 %</option>
              <option :value="0.05">5 %</option>
              <option :value="0.1">10 %</option>
              <option :value="0.25">25 %</option>
            </select>
          </label>
          <table v-if="peaks.length" class="t">
            <thead><tr><th>{{ label(settings.x) }}</th><th>{{ label(settings.y) }}</th><th>{{ $t('series.spectrum.prominence') }}</th></tr></thead>
            <tbody><tr v-for="p in peaks" :key="p.x"><td>{{ f(p.x, 4) }}</td><td>{{ f(p.y, 4) }}</td><td>{{ f(p.prominence, 3) }}</td></tr></tbody>
          </table>
          <p v-else class="hint">{{ $t('series.spectrum.noPeaks') }}</p>
          <p class="hint">{{ $t('series.spectrum.peaksHint') }}</p>
          <div v-if="peaks.length && charts.length" class="row">
            <button class="btn" @click="labelPeaks">{{ labelled ? $t('series.spectrum.labelled') : $t('series.spectrum.label', { n: charts.length }, charts.length) }}</button>
          </div>
        </template>
        <table v-if="result.kind === 'temperature'" class="t">
          <thead><tr><th>{{ label(settings.x) }}</th><th>{{ label(settings.y) }}</th><th>{{ $t('series.temperature.relative') }}</th></tr></thead>
          <tbody>
            <tr v-for="(xv, i) in result.x" :key="i"><td>{{ f(xv, 4) }}</td><td>{{ f(result.y[i], 4) }}</td><td>{{ result.rel[i] === null ? '—' : `${f(result.rel[i], 3)} %` }}</td></tr>
          </tbody>
        </table>
        <template v-if="result.arr">
          <h4>{{ $t('series.arrhenius.title') }}</h4>
          <dl class="kv">
            <dt>E<sub>a</sub></dt><dd>{{ f(result.arr.ea, 4) }} kJ/mol</dd>
            <dt>Q<sub>10</sub></dt><dd>{{ f(result.arr.q10, 3) }}</dd>
            <dt>R²</dt><dd>{{ f(result.arr.r2, 4) }}</dd>
          </dl>
          <p class="hint">{{ $t('series.arrhenius.hint', { n: result.arr.n }) }}</p>
        </template>
      </template>

      <!-- DNA-ladder -->
      <template v-else-if="result.kind === 'ladder'">
        <dl class="kv">
          <dt>{{ $t('series.ladder.slope') }}</dt><dd>{{ f(result.r.slope, 4) }}</dd>
          <dt>{{ $t('series.ladder.intercept') }}</dt><dd>{{ f(result.r.intercept, 4) }}</dd>
          <dt>R²</dt><dd>{{ f(result.r.r2, 5) }}</dd>
        </dl>
        <table v-if="result.r.unknowns.length" class="t">
          <thead><tr><th>{{ $t('series.ladder.row') }}</th><th>{{ $t('series.ladder.distance') }}</th><th>{{ $t('series.ladder.size') }}</th></tr></thead>
          <tbody>
            <tr v-for="un in result.r.unknowns" :key="un.row" :class="{ off: un.outside }">
              <td>{{ un.row + 1 }}</td><td>{{ u(f(un.distance, 3), distanceUnit) }}</td><td>{{ f(un.size, 3) }} bp<span v-if="un.outside" class="badge">{{ $t('series.ladder.outside') }}</span></td>
            </tr>
          </tbody>
        </table>
        <p v-else class="hint">{{ $t('series.ladder.noUnknowns') }}</p>
      </template>

      <div v-if="trendFor && settings.type !== trendFor" class="row">
        <button class="btn primary" @click="useTrend">{{ $t('series.useTrend', { name: $t(`trend.types.${trendFor}`) }) }}</button>
      </div>
      <template v-if="sentence">
        <h4>{{ $t('calibration.report') }}</h4>
        <p class="sentence">{{ sentence }}</p>
        <div class="row"><button class="btn" @click="copy">{{ copied ? $t('trend.copied') : $t('trend.copyText') }}</button></div>
      </template>
    </template>
    <p v-else-if="kind" class="hint">{{ $t('series.cannot') }}</p>
  </div>
</template>

<style scoped>
.card { display: flex; flex-direction: column; gap: 10px; padding: 14px; border: 1px solid var(--border); border-radius: 12px; background: var(--surface); }
.head { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
h3 { margin: 0; font-size: 0.875rem; }
h4 { margin: 6px 0 0; font-size: 0.8125rem; color: var(--text-2); }
.in.small { height: 30px; border: 1px solid var(--border-strong); border-radius: 8px; padding: 0 6px; font-size: 0.75rem; background: var(--surface); }
.kv { display: grid; grid-template-columns: auto 1fr; gap: 4px 12px; margin: 0; font-size: 0.8125rem; font-variant-numeric: tabular-nums; }
.kv dt { color: var(--text-2); }
.kv dd { margin: 0; font-weight: 600; }
.t { border-collapse: collapse; font-size: 0.75rem; font-variant-numeric: tabular-nums; }
.t th, .t td { padding: 3px 10px 3px 0; text-align: left; white-space: nowrap; }
.t th { color: var(--text-2); font-weight: 600; border-bottom: 1px solid var(--border); }
.t tr.off td { color: var(--muted); }
.t tr.best td { font-weight: 700; color: var(--accent-dark); }
.badge { margin-left: 6px; padding: 1px 6px; border-radius: 999px; background: var(--warn-bg); color: var(--warn-text); font-size: 0.6875rem; }
.hint { margin: 0; font-size: 0.75rem; line-height: 1.5; color: var(--muted); }
.warnText { color: var(--danger-text); }
.in.num { width: 70px; }
.row { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }
.btn { height: 30px; padding: 0 10px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); font-size: 0.75rem; }
.btn.primary { border: 0; background: var(--accent); color: var(--on-accent); font-weight: 600; }
.sentence { margin: 0; padding: 10px 12px; border-radius: 8px; background: var(--subtle); font-size: 0.8125rem; line-height: 1.6; }
</style>
