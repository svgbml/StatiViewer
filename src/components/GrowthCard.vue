<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { Dataset } from '../data/dataset'
import { significant } from '../format'
import type { Fit } from '../stats/fit'
import { detectPhase, growthRate } from '../stats/growth'
import { pairs, resolveRef } from '../stats/stats'
import { store } from '../store'

const props = defineProps<{ dataset: Dataset; settings: NonNullable<Dataset['regression']>; fit: Fit }>()
const { t, locale } = useI18n()

const unit = computed(() => props.dataset.columns.find((c) => c.id === props.settings.x?.slice(2))?.unit ?? '')
const per = computed(() => (unit.value ? `${unit.value}⁻¹` : ''))
const g = computed(() => growthRate(props.fit.coef[1]!))
const f = (v: number | null | undefined, d = 4) => (v === null || v === undefined ? '' : significant(v, d, locale.value).replace(/^-/, '−'))
const u = (v: string, unit: string) => (unit ? `${v} ${unit}` : v)

const formula = computed(() => {
  if (g.value.td === null) return ''
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
  const mtext = (s: string) => (s ? `<mspace width="0.25em"/><mtext>${esc(s)}</mtext>` : '')
  return (
    '<math xmlns="http://www.w3.org/1998/Math/MathML" display="block"><mrow>' +
    '<msub><mi>t</mi><mi>d</mi></msub><mo>=</mo><mfrac><mrow><mi>ln</mi><mo>&#x2061;</mo><mn>2</mn></mrow><mi>μ</mi></mfrac>' +
    `<mo>=</mo><mfrac><mn>${esc(f(Math.LN2))}</mn><mrow><mn>${esc(f(g.value.mu))}</mn>${mtext(per.value)}</mrow></mfrac>` +
    `<mo>=</mo><mn>${esc(f(g.value.td, 3))}</mn>${mtext(unit.value)}</mrow></math>`
  )
})

/** Voorstel voor de exponentiële fase, uit alle punten (niet alleen het gekozen bereik). */
const phase = computed(() => {
  const x = resolveRef(props.dataset, props.settings.x)
  const y = resolveRef(props.dataset, props.settings.y)
  if (!x || !y) return null
  const p = pairs(props.dataset, x, y)
  const ph = detectPhase(p.x, p.y)
  if (!ph) return null
  const xs = [...p.x].sort((a, b) => a - b)
  return { ...ph, lag: xs[0]! < ph.lo, stationary: xs[xs.length - 1]! > ph.hi }
})
const usingPhase = computed(() => !!phase.value && props.settings.range?.[0] === phase.value.lo && props.settings.range?.[1] === phase.value.hi)

const applied = ref(false)
function usePhase() {
  if (!phase.value) return
  props.settings.range = [phase.value.lo, phase.value.hi]
  // Grafieken van deze dataset met dezelfde assen en een exponentiële lijn krijgen dezelfde fase.
  for (const c of store.current.value?.charts ?? [])
    if (c.datasetId === props.dataset.id && c.x === props.settings.x && c.y.includes(props.settings.y ?? '') && c.trend?.type === 'exponential') c.trend.range = [phase.value.lo, phase.value.hi]
  applied.value = true
  setTimeout(() => (applied.value = false), 2000)
}

const sentence = computed(() => {
  if (g.value.td === null) return t('growth.noGrowth')
  const r = props.settings.range
  return t('growth.sentence', {
    mu: u(f(g.value.mu, 3), per.value),
    td: u(f(g.value.td, 3), unit.value),
    r2: significant(props.fit.r2 ?? 0, 4, locale.value),
    n: props.fit.n,
    phase: r ? t('growth.between', { lo: f(r[0], 3), hi: u(f(r[1], 3), unit.value) }) : t('growth.allPoints'),
  })
})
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
  <div class="card">
    <h3>{{ $t('growth.title') }}</h3>
    <dl class="kv">
      <dt>{{ $t('growth.mu') }}</dt>
      <dd>{{ u(f(g.mu), per) }}</dd>
      <dt>{{ $t('growth.td') }}</dt>
      <dd>{{ g.td === null ? '—' : u(f(g.td, 3), unit) }}</dd>
      <dt>{{ $t('growth.generations') }}</dt>
      <dd>{{ g.generationsPerUnit === null ? '—' : u(f(g.generationsPerUnit, 3), per) }}</dd>
    </dl>
    <div v-if="formula" class="math" v-html="formula" />
    <p class="hint">{{ $t('growth.muNote') }}</p>

    <h4>{{ $t('growth.phase') }}</h4>
    <template v-if="phase">
      <p class="phases">
        <span v-if="phase.lag" class="ph lag">{{ $t('growth.lag', { x: u(f(phase.lo, 3), unit) }) }}</span>
        <span class="ph log">{{ $t('growth.log', { lo: f(phase.lo, 3), hi: u(f(phase.hi, 3), unit) }) }}</span>
        <span v-if="phase.stationary" class="ph stat">{{ $t('growth.stationary', { x: u(f(phase.hi, 3), unit) }) }}</span>
      </p>
      <div class="row">
        <button v-if="!usingPhase" class="btn primary" @click="usePhase">{{ applied ? $t('growth.applied') : $t('growth.usePhase') }}</button>
        <span v-else class="hint">{{ $t('growth.usingPhase') }}</span>
      </div>
    </template>
    <p v-else class="hint">{{ $t('growth.noPhase') }}</p>
    <p class="hint">{{ $t('growth.phaseHint') }}</p>

    <h4>{{ $t('calibration.report') }}</h4>
    <p class="sentence">{{ sentence }}</p>
    <div class="row"><button class="btn" @click="copy">{{ copied ? $t('trend.copied') : $t('trend.copyText') }}</button></div>
  </div>
</template>

<style scoped>
.card { display: flex; flex-direction: column; gap: 10px; padding: 14px; border: 1px solid var(--border); border-radius: 12px; background: var(--surface); }
h3 { margin: 0; font-size: 0.875rem; }
h4 { margin: 6px 0 0; font-size: 0.8125rem; color: var(--text-2); }
.kv { display: grid; grid-template-columns: auto 1fr; gap: 4px 12px; margin: 0; font-size: 0.8125rem; font-variant-numeric: tabular-nums; }
.kv dt { color: var(--text-2); }
.kv dd { margin: 0; font-weight: 600; }
.math :deep(math) { display: inline-block; font-size: 1.0625rem; }
.hint { margin: 0; font-size: 0.75rem; line-height: 1.5; color: var(--muted); }
.phases { display: flex; flex-wrap: wrap; gap: 6px; margin: 0; }
.ph { padding: 2px 10px; border-radius: 999px; font-size: 0.75rem; background: var(--subtle); }
.ph.log { background: var(--accent-light); color: var(--accent-dark); font-weight: 600; }
.row { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }
.btn { height: 30px; padding: 0 10px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); font-size: 0.75rem; }
.btn.primary { border: 0; background: var(--accent); color: var(--on-accent); font-weight: 600; }
.sentence { margin: 0; padding: 10px 12px; border-radius: 8px; background: var(--subtle); font-size: 0.8125rem; line-height: 1.6; }
</style>
