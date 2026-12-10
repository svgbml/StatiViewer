<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { fixed, significant } from '../../format'
import { type Pt, START_POINTS, lineStats } from '../../learn/play'
import { formatP } from '../../stats/testOut'

/**
 * Punten verslepen en zien hoe helling, R² en p veranderen (v0.54.0, 188). Met de muis slepen, of een
 * punt kiezen met Tab en verschuiven met de pijltjes (Shift: grotere stap).
 */
const { t, locale } = useI18n()
const W = 360
const H = 240
const PAD = { l: 36, r: 12, t: 12, b: 30 }
const X = [0, 9] as const
const Y = [0, 18] as const
const sx = (x: number) => PAD.l + ((x - X[0]) / (X[1] - X[0])) * (W - PAD.l - PAD.r)
const sy = (y: number) => H - PAD.b - ((y - Y[0]) / (Y[1] - Y[0])) * (H - PAD.t - PAD.b)

const points = ref<Pt[]>(START_POINTS.map((p) => ({ ...p })))
const stats = computed(() => lineStats(points.value))
const num = (v: number, d = 2) => fixed(v, d, locale.value).replace(/^-/, '−')
const line = computed(() => {
  const s = stats.value
  if (!s) return null
  return { x1: sx(X[0]), y1: sy(s.intercept), x2: sx(X[1]), y2: sy(s.intercept + s.slope * X[1]) }
})

const clamp = (v: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, Math.round(v * 10) / 10))
function move(i: number, dx: number, dy: number) {
  const p = points.value[i]!
  points.value[i] = { x: clamp(p.x + dx, X), y: clamp(p.y + dy, Y) }
}
function onKey(i: number, e: KeyboardEvent) {
  const step = e.shiftKey ? 1 : 0.1
  const d = { ArrowUp: [0, step], ArrowDown: [0, -step], ArrowRight: [step, 0], ArrowLeft: [-step, 0] }[e.key]
  if (!d) return
  e.preventDefault()
  move(i, d[0]!, d[1]!)
}

const svg = ref<SVGSVGElement>()
const dragging = ref<number | null>(null)
function toData(e: PointerEvent) {
  const m = svg.value?.getScreenCTM()
  if (!m) return null
  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse())
  return { x: X[0] + ((p.x - PAD.l) / (W - PAD.l - PAD.r)) * (X[1] - X[0]), y: Y[0] + ((H - PAD.b - p.y) / (H - PAD.t - PAD.b)) * (Y[1] - Y[0]) }
}
function down(i: number, e: PointerEvent) {
  dragging.value = i
  ;(e.target as Element).setPointerCapture?.(e.pointerId)
}
function drag(e: PointerEvent) {
  if (dragging.value === null) return
  const d = toData(e)
  if (d) points.value[dragging.value] = { x: clamp(d.x, X), y: clamp(d.y, Y) }
}
function reset() {
  points.value = START_POINTS.map((p) => ({ ...p }))
}
const xTicks = [0, 2, 4, 6, 8]
const yTicks = [0, 5, 10, 15]
</script>

<template>
  <div class="play">
    <p class="hint">{{ t('learn.play.drag.hint') }}</p>
    <div class="row">
      <svg ref="svg" :viewBox="`0 0 ${W} ${H}`" class="plot" role="group" :aria-label="t('learn.play.drag.title')" @pointermove="drag" @pointerup="dragging = null" @pointercancel="dragging = null">
        <line :x1="PAD.l" :y1="H - PAD.b" :x2="W - PAD.r" :y2="H - PAD.b" class="axis" />
        <line :x1="PAD.l" :y1="PAD.t" :x2="PAD.l" :y2="H - PAD.b" class="axis" />
        <g v-for="x in xTicks" :key="`x${x}`">
          <text :x="sx(x)" :y="H - PAD.b + 16" text-anchor="middle" class="tick">{{ x }}</text>
        </g>
        <g v-for="y in yTicks" :key="`y${y}`">
          <text :x="PAD.l - 6" :y="sy(y) + 4" text-anchor="end" class="tick">{{ y }}</text>
        </g>
        <line v-if="line" v-bind="line" class="fit" />
        <circle
          v-for="(p, i) in points"
          :key="i"
          :cx="sx(p.x)"
          :cy="sy(p.y)"
          r="7"
          class="pt"
          :class="{ on: dragging === i }"
          tabindex="0"
          role="slider"
          :aria-label="t('learn.play.drag.point', { n: i + 1, x: num(p.x, 1) })"
          :aria-valuenow="p.y"
          :aria-valuetext="num(p.y, 1)"
          :aria-valuemin="Y[0]"
          :aria-valuemax="Y[1]"
          @keydown="onKey(i, $event)"
          @pointerdown="down(i, $event)"
        />
      </svg>
      <dl v-if="stats" class="stats" aria-live="polite">
        <dt>{{ t('learn.play.drag.slope') }}</dt>
        <dd>{{ num(stats.slope, 3) }}</dd>
        <dt>{{ t('learn.play.drag.intercept') }}</dt>
        <dd>{{ num(stats.intercept, 3) }}</dd>
        <dt>R²</dt>
        <dd>{{ significant(stats.r2, 4, locale) }}</dd>
        <dt>p</dt>
        <dd>{{ formatP(stats.p, locale) }}</dd>
      </dl>
    </div>
    <p class="hint">{{ t('learn.play.drag.notice') }}</p>
    <button class="btn" @click="reset">{{ t('learn.play.reset') }}</button>
  </div>
</template>

<style scoped>
.play { display: flex; flex-direction: column; gap: 10px; align-items: flex-start; }
.row { display: flex; gap: 18px; flex-wrap: wrap; align-items: flex-start; }
.plot { width: 360px; max-width: 100%; touch-action: none; user-select: none; }
.axis { stroke: var(--text-2); stroke-width: 1; }
.tick { font-size: 10px; fill: var(--muted); }
.fit { stroke: var(--accent); stroke-width: 2; }
.pt { fill: var(--surface); stroke: var(--accent-dark); stroke-width: 2; cursor: grab; }
.pt.on { cursor: grabbing; fill: var(--accent-light); }
.pt:focus-visible { outline: none; stroke-width: 4; fill: var(--accent-light); }
.stats { display: grid; grid-template-columns: auto auto; gap: 4px 12px; margin: 0; font-size: 0.875rem; }
.stats dt { color: var(--text-2); }
.stats dd { margin: 0; font-variant-numeric: tabular-nums; font-weight: 600; }
.hint { margin: 0; font-size: 0.8125rem; color: var(--muted); max-width: 60ch; }
.btn { height: 32px; padding: 0 12px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); font-size: 0.8125rem; }
.btn:hover { background: var(--subtle); }
</style>
