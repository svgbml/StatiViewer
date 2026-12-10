<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { fixed } from '../../format'
import { BAD_BARS, BAD_Y_FROM, BAD_Y_TO, SPOTS, type Spot, score } from '../../learn/play'

/**
 * Fouten zoeken (v0.54.0, 190): een slechte grafiek, en de student wijst aan wat er mis is. Elke plek
 * is een knop (Tab en Enter of spatie); na ‘Nakijken’ staat bij elke plek waarom die goed of fout is.
 */
const { t, locale } = useI18n()
const W = 400
const H = 250
const P = { l: 58, r: 92, t: 34, b: 34 }
const sy = (v: number) => H - P.b - ((v - BAD_Y_FROM) / (BAD_Y_TO - BAD_Y_FROM)) * (H - P.t - P.b)
const band = (W - P.l - P.r) / BAD_BARS.length
const ticks = [4.5, 4.75, 5, 5.25, 5.5]

const picked = ref(new Set<Spot['id']>())
const checked = ref(false)
function toggle(id: Spot['id']) {
  const next = new Set(picked.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  picked.value = next
  checked.value = false
}
function onKey(id: Spot['id'], e: KeyboardEvent) {
  if (e.key !== 'Enter' && e.key !== ' ') return
  e.preventDefault()
  toggle(id)
}
const result = computed(() => score(picked.value))
function reset() {
  picked.value = new Set()
  checked.value = false
}

/** De plek van elke knop in de tekening. */
const AREA: Record<Spot['id'], { x: number; y: number; w: number; h: number }> = {
  title: { x: P.l, y: 4, w: W - P.l - P.r, h: 24 },
  yTitle: { x: 2, y: P.t, w: 18, h: H - P.t - P.b },
  yScale: { x: 22, y: P.t - 6, w: P.l - 24, h: H - P.t - P.b + 12 },
  bars: { x: P.l + 4, y: P.t, w: W - P.l - P.r - 8, h: H - P.t - P.b },
  legend: { x: W - P.r + 8, y: P.t, w: P.r - 12, h: 70 },
  xAxis: { x: P.l, y: H - P.b + 2, w: W - P.l - P.r, h: P.b - 4 },
}
const verdict = (s: Spot) => (s.wrong ? (picked.value.has(s.id) ? 'found' : 'missed') : picked.value.has(s.id) ? 'falseAlarm' : 'fine')
</script>

<template>
  <div class="play">
    <p class="hint">{{ t('learn.play.mistakes.hint') }}</p>
    <svg :viewBox="`0 0 ${W} ${H}`" class="plot" role="group" :aria-label="t('learn.play.mistakes.title')">
      <text :x="P.l + (W - P.l - P.r) / 2" y="22" text-anchor="middle" class="title">{{ t('learn.play.mistakes.chartTitle') }}</text>
      <text :transform="`translate(13 ${P.t + (H - P.t - P.b) / 2}) rotate(-90)`" text-anchor="middle" class="label">{{ t('learn.play.mistakes.yTitle') }}</text>
      <g v-for="v in ticks" :key="v">
        <line :x1="P.l - 4" :x2="P.l" :y1="sy(v)" :y2="sy(v)" class="axis" />
        <text :x="P.l - 7" :y="sy(v) + 3" text-anchor="end" class="tick">{{ fixed(v, 2, locale) }}</text>
      </g>
      <line :x1="P.l" :x2="P.l" :y1="P.t" :y2="H - P.b" class="axis" />
      <line :x1="P.l" :x2="W - P.r" :y1="H - P.b" :y2="H - P.b" class="axis" />
      <g v-for="(b, i) in BAD_BARS" :key="b.name">
        <rect :x="P.l + i * band + band * 0.2" :width="band * 0.6" :y="sy(b.mean)" :height="H - P.b - sy(b.mean)" :fill="b.color" />
        <text :x="P.l + i * band + band / 2" :y="H - P.b + 15" text-anchor="middle" class="tick">{{ b.name }}</text>
      </g>
      <g v-for="(b, i) in BAD_BARS" :key="`l${b.name}`">
        <rect :x="W - P.r + 14" :y="P.t + 6 + i * 20" width="10" height="10" :fill="b.color" />
        <text :x="W - P.r + 30" :y="P.t + 15 + i * 20" class="tick">{{ b.name }}</text>
      </g>
      <rect
        v-for="s in SPOTS"
        :key="s.id"
        v-bind="{ x: AREA[s.id].x, y: AREA[s.id].y, width: AREA[s.id].w, height: AREA[s.id].h }"
        rx="6"
        class="spot"
        :class="[{ on: picked.has(s.id) }, checked ? verdict(s) : '']"
        tabindex="0"
        role="button"
        :aria-pressed="picked.has(s.id)"
        :aria-label="t(`learn.play.mistakes.spots.${s.id}.label`)"
        @click="toggle(s.id)"
        @keydown="onKey(s.id, $event)"
      />
    </svg>
    <div class="actions">
      <button class="btn primary" @click="checked = true">{{ t('learn.play.mistakes.check') }}</button>
      <button class="btn" @click="reset">{{ t('learn.play.reset') }}</button>
    </div>
    <div v-if="checked" aria-live="polite">
      <p class="score">{{ t('learn.play.mistakes.score', { found: result.found, total: result.total }) }}</p>
      <ul class="why">
        <li v-for="s in SPOTS" :key="s.id" :class="verdict(s)">
          <strong>{{ t(`learn.play.mistakes.spots.${s.id}.label`) }}</strong> · {{ t(`learn.play.mistakes.verdicts.${verdict(s)}`) }}
          <span>{{ t(`learn.play.mistakes.spots.${s.id}.why`) }}</span>
        </li>
      </ul>
    </div>
  </div>
</template>

<style scoped>
.play { display: flex; flex-direction: column; gap: 10px; align-items: flex-start; }
.plot { width: 400px; max-width: 100%; }
.title { font-size: 13px; font-weight: 700; fill: var(--text); }
.label { font-size: 11px; fill: var(--text); }
.tick { font-size: 10px; fill: var(--text-2); }
.axis { stroke: var(--text-2); }
.spot { fill: transparent; stroke: transparent; stroke-width: 2; cursor: pointer; }
.spot:hover { stroke: var(--border-strong); stroke-dasharray: 4 3; }
.spot:focus-visible { outline: none; stroke: var(--accent); stroke-dasharray: none; }
.spot.on { stroke: var(--accent-dark); fill: rgba(37, 99, 235, 0.08); stroke-dasharray: none; }
.spot.missed { stroke: #B45309; stroke-dasharray: 4 3; }
.spot.falseAlarm { stroke: #B91C1C; }
.actions { display: flex; gap: 8px; }
.btn { height: 32px; padding: 0 12px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); font-size: 0.8125rem; }
.btn:hover { background: var(--subtle); }
.btn.primary { color: var(--accent-dark); font-weight: 600; }
.hint { margin: 0; font-size: 0.8125rem; color: var(--muted); max-width: 60ch; }
.score { margin: 0 0 6px; font-weight: 600; font-size: 0.875rem; }
.why { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 6px; font-size: 0.8125rem; line-height: 1.45; }
.why span { display: block; color: var(--text-2); }
.why .found strong, .why .fine strong { color: var(--accent-dark); }
.why .missed strong { color: #92400E; }
.why .falseAlarm strong { color: #B91C1C; }
</style>
