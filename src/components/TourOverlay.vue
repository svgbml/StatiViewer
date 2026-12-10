<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { TOUR_KEY, tourStep } from '../ui'

/**
 * Rondleiding bij het eerste gebruik (v0.38.0, ADR 0030). Geen blokkerend venster: een kaartje bij het
 * onderdeel met een rand eromheen; je kunt gewoon doorwerken. Stappen zonder onderdeel op het scherm
 * worden overgeslagen.
 */
const STEPS = ['grid', 'outputs', 'projects', 'learn', 'share', 'palette'] as const
const step = computed(() => STEPS[tourStep.value ?? 0]!)
const rect = ref<DOMRect | null>(null)
const card = ref<HTMLElement>()
const pos = ref({ top: 0, left: 0 })

function target() {
  return step.value === 'palette' ? null : (document.querySelector(`[data-tour="${step.value}"]`) as HTMLElement | null)
}
function place() {
  const el = target()
  rect.value = el ? el.getBoundingClientRect() : null
  const w = card.value?.offsetWidth ?? 320
  const h = card.value?.offsetHeight ?? 160
  const r = rect.value
  if (!r) {
    pos.value = { top: Math.max(16, innerHeight / 2 - h / 2), left: Math.max(16, innerWidth / 2 - w / 2) }
    return
  }
  const below = r.bottom + 12 + h < innerHeight
  const top = below ? r.bottom + 12 : Math.max(16, r.top - h - 12)
  const left = Math.min(Math.max(16, r.left), innerWidth - w - 16)
  pos.value = { top: Math.min(top, innerHeight - h - 16), left }
}
function go(i: number) {
  if (i >= STEPS.length) return finish()
  // Sla stappen over waarvan het onderdeel niet op het scherm staat (bijvoorbeeld zonder dataset).
  const dir = i >= (tourStep.value ?? 0) ? 1 : -1
  const shown = (k: number) => STEPS[k] === 'palette' || !!document.querySelector(`[data-tour="${STEPS[k]}"]`)
  let j = Math.max(0, i)
  while (j >= 0 && j < STEPS.length && !shown(j)) j += dir
  tourStep.value = j < 0 ? (tourStep.value ?? 0) : Math.min(j, STEPS.length - 1)
}
function finish() {
  tourStep.value = null
  try {
    localStorage.setItem(TOUR_KEY, 'done')
  } catch {
    // Niet erg.
  }
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') finish()
}
watch(tourStep, () => void nextTick(() => (place(), card.value?.focus())))
onMounted(() => {
  go(tourStep.value ?? 0)
  void nextTick(() => (place(), card.value?.focus()))
  addEventListener('resize', place)
  addEventListener('scroll', place, true)
  document.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => {
  removeEventListener('resize', place)
  removeEventListener('scroll', place, true)
  document.removeEventListener('keydown', onKey)
})
const isMac = /Mac|iPhone|iPad/.test(navigator.platform)
</script>

<template>
  <div v-if="rect" class="ring" :style="{ top: `${rect.top - 4}px`, left: `${rect.left - 4}px`, width: `${rect.width + 8}px`, height: `${rect.height + 8}px` }" aria-hidden="true" />
  <div ref="card" class="card" role="dialog" aria-labelledby="tour-title" aria-describedby="tour-text" tabindex="-1" :style="{ top: `${pos.top}px`, left: `${pos.left}px` }">
    <p id="tour-title" class="title">{{ $t('tour.title', { n: (tourStep ?? 0) + 1, total: STEPS.length }) }}</p>
    <p id="tour-text" class="text">{{ $t(`tour.steps.${step}`, { key: isMac ? '⌘K' : 'Ctrl+K' }) }}</p>
    <div class="row">
      <button class="btn quiet" @click="finish">{{ $t('tour.skip') }}</button>
      <span class="spacer" />
      <button v-if="(tourStep ?? 0) > 0" class="btn" @click="go((tourStep ?? 0) - 1)">{{ $t('tour.prev') }}</button>
      <button class="btn primary" @click="go((tourStep ?? 0) + 1)">{{ (tourStep ?? 0) + 1 < STEPS.length ? $t('tour.next') : $t('tour.done') }}</button>
    </div>
  </div>
</template>

<style scoped>
.ring { position: fixed; z-index: 70; border: 3px solid var(--accent); border-radius: 10px; pointer-events: none; box-shadow: 0 0 0 4px var(--accent-ring); transition: all .2s ease; }
.card { position: fixed; z-index: 71; width: min(340px, calc(100vw - 32px)); padding: 14px 16px; background: var(--surface); color: var(--text); border: 1px solid var(--border-strong); border-radius: 12px; box-shadow: 0 16px 40px var(--shadow); display: flex; flex-direction: column; gap: 8px; }
.card:focus { outline: none; }
.card:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.title { margin: 0; font-size: 0.75rem; font-weight: 600; color: var(--muted); }
.text { margin: 0; font-size: 0.875rem; line-height: 1.5; }
.row { display: flex; align-items: center; gap: 6px; }
.spacer { flex: 1; }
.btn { height: 32px; padding: 0 12px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); font-size: 0.8125rem; }
.btn.quiet { border-color: transparent; color: var(--text-2); }
.btn.primary { border: 0; background: var(--accent); color: var(--on-accent); font-weight: 600; }
@media (prefers-reduced-motion: reduce) { .ring { transition: none; } }
</style>
