<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { fixed } from '../../format'
import { P_GROUPS, pSteps, tCurve } from '../../learn/play'
import { formatP } from '../../stats/testOut'

/**
 * Een p-waarde stap voor stap opbouwen (v0.54.0, 192): van twee groepen via verschil, standaardfout
 * en t naar de oppervlakte onder de t-verdeling. Met de schuif verschuif je groep 2 en zie je alles meebewegen.
 */
const { t, locale } = useI18n()
const step = ref(1)
const LAST = 5
const shift = ref(0)
const s = computed(() => pSteps(P_GROUPS.a, P_GROUPS.b, shift.value))
const n = (v: number, d = 3) => fixed(v, d, locale.value).replace(/^-/, '−')

const W = 360
const H = 150
const FROM = -4.5
const TO = 4.5
const sx = (x: number) => 10 + ((x - FROM) / (TO - FROM)) * (W - 20)
const curve = computed(() => tCurve(s.value.df, FROM, TO))
const top = computed(() => Math.max(...curve.value.map((p) => p.y)))
const sy = (y: number) => H - 22 - (y / top.value) * (H - 34)
const path = computed(() => curve.value.map((p, i) => `${i ? 'L' : 'M'}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join(''))
/** De twee staarten voorbij −|t| en |t|: samen de p-waarde. */
const tails = computed(() => {
  const at = Math.min(Math.abs(s.value.t), TO)
  const piece = (keep: (x: number) => boolean, x0: number, x1: number) => {
    const pts = curve.value.filter((p) => keep(p.x))
    if (!pts.length) return ''
    return `M${sx(x0)},${sy(0)}` + pts.map((p) => `L${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join('') + `L${sx(x1)},${sy(0)}Z`
  }
  return piece((x) => x <= -at, FROM, -at) + piece((x) => x >= at, at, TO)
})
const significant = computed(() => s.value.p < 0.05)
</script>

<template>
  <div class="play">
    <p class="hint">{{ t('learn.play.p.hint') }}</p>
    <label class="slide">
      {{ t('learn.play.p.shift', { v: n(shift, 2) }) }}
      <input v-model.number="shift" type="range" min="-1" max="1" step="0.05" />
    </label>
    <ol class="steps">
      <li>
        <strong>{{ t('learn.play.p.s1') }}</strong>
        <span>{{ t('learn.play.p.s1text', { a: n(s.meanA), b: n(s.meanB), d: n(s.diff) }) }}</span>
      </li>
      <li v-if="step >= 2">
        <strong>{{ t('learn.play.p.s2') }}</strong>
        <span>SE = √(s₁²/n₁ + s₂²/n₂) = √({{ n(s.sdA) }}²/{{ s.nA }} + {{ n(s.sdB) }}²/{{ s.nB }}) = {{ n(s.se, 4) }}</span>
      </li>
      <li v-if="step >= 3">
        <strong>{{ t('learn.play.p.s3') }}</strong>
        <span>t = {{ t('learn.play.p.diffWord') }} / SE = {{ n(s.diff) }} / {{ n(s.se, 4) }} = {{ n(s.t, 2) }}</span>
      </li>
      <li v-if="step >= 4">
        <strong>{{ t('learn.play.p.s4') }}</strong>
        <span>{{ t('learn.play.p.s4text', { df: n(s.df, 1) }) }}</span>
      </li>
      <li v-if="step >= 5">
        <strong>{{ t('learn.play.p.s5') }}</strong>
        <span>{{ t('learn.play.p.s5text', { t: n(Math.abs(s.t), 2), p: formatP(s.p, locale) }) }}</span>
        <svg :viewBox="`0 0 ${W} ${H}`" class="dist" role="img" :aria-label="t('learn.play.p.picture', { t: n(Math.abs(s.t), 2), p: formatP(s.p, locale) })">
          <path :d="tails" class="tail" />
          <path :d="path" class="curve" />
          <line :x1="sx(FROM)" :x2="sx(TO)" :y1="sy(0)" :y2="sy(0)" class="axis" />
          <template v-if="Math.abs(s.t) <= TO">
            <line :x1="sx(-Math.abs(s.t))" :x2="sx(-Math.abs(s.t))" :y1="sy(0)" :y2="20" class="mark" />
            <line :x1="sx(Math.abs(s.t))" :x2="sx(Math.abs(s.t))" :y1="sy(0)" :y2="20" class="mark" />
            <text :x="sx(Math.abs(s.t))" y="14" text-anchor="middle" class="lbl">t = {{ n(Math.abs(s.t), 2) }}</text>
            <text :x="sx(-Math.abs(s.t))" y="14" text-anchor="middle" class="lbl">−{{ n(Math.abs(s.t), 2) }}</text>
          </template>
          <text :x="sx(0)" :y="H - 6" text-anchor="middle" class="lbl">0</text>
        </svg>
        <p class="end">{{ significant ? t('learn.play.p.sig') : t('learn.play.p.notSig') }}</p>
      </li>
    </ol>
    <div class="actions">
      <button class="btn" :disabled="step <= 1" @click="step--">{{ t('learn.play.p.prev') }}</button>
      <button class="btn primary" :disabled="step >= LAST" @click="step++">{{ t('learn.play.p.next') }}</button>
      <span class="count" aria-live="polite">{{ t('learn.play.p.stepOf', { n: step, total: LAST }) }}</span>
    </div>
  </div>
</template>

<style scoped>
.play { display: flex; flex-direction: column; gap: 10px; align-items: flex-start; }
.slide { display: flex; flex-direction: column; gap: 4px; font-size: 0.8125rem; font-weight: 600; color: var(--text-2); }
.slide input { width: 260px; accent-color: var(--accent); }
.steps { margin: 0; padding-left: 20px; display: flex; flex-direction: column; gap: 8px; font-size: 0.875rem; line-height: 1.5; }
.steps strong { display: block; }
.steps span { font-variant-numeric: tabular-nums; }
.dist { display: block; width: 360px; max-width: 100%; margin-top: 6px; }
.curve { fill: none; stroke: var(--text-2); stroke-width: 1.5; }
.tail { fill: var(--accent); opacity: 0.35; }
.axis { stroke: var(--text-2); }
.mark { stroke: var(--accent-dark); stroke-dasharray: 3 3; }
.lbl { font-size: 10px; fill: var(--text-2); }
.end { margin: 4px 0 0; font-weight: 600; }
.actions { display: flex; gap: 8px; align-items: center; }
.count { font-size: 0.8125rem; color: var(--muted); }
.btn { height: 32px; padding: 0 12px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); font-size: 0.8125rem; }
.btn:hover:not(:disabled) { background: var(--subtle); }
.btn:disabled { opacity: 0.5; }
.btn.primary { color: var(--accent-dark); font-weight: 600; }
.hint { margin: 0; font-size: 0.8125rem; color: var(--muted); max-width: 60ch; }
</style>
