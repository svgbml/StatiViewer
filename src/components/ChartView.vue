<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
import type { TopLevelSpec } from 'vega-lite'
import type { View } from 'vega'

import { type PickResult, classify } from '../charts/pick'

/** `trigger`: met één klik (standaard) of met dubbelklikken bewerken. */
const props = withDefaults(defineProps<{ spec: TopLevelSpec; locale: string; label: string; editable?: boolean; trigger?: 'click' | 'dblclick' }>(), { trigger: 'click' })
const emit = defineEmits<{ pick: [PickResult & { clientX: number; clientY: number }] }>()
const el = ref<HTMLElement>()
const error = ref(false)
let view: View | undefined
let run = 0

async function draw() {
  const id = ++run
  if (!el.value) return
  // Vega is groot; laad hem pas als er een grafiek getekend wordt.
  const { render } = await import('../charts/render')
  try {
    const next = await render(document.createElement('div'), props.spec, props.locale)
    if (id !== run || !el.value) return next.finalize()
    view?.finalize()
    view = next
    // Klikken op een onderdeel opent de instellingen daarvan.
    if (props.editable)
      next.addEventListener(props.trigger, (e, item) => {
        const ev = e as MouseEvent
        ev.preventDefault?.()
        emit('pick', { ...classify(item as never), clientX: ev.clientX, clientY: ev.clientY })
      })
    // De figuur draagt role="img" en het label; de rollen die Vega per laag zet, verbergen we (axe-core).
    next.container()?.querySelector('svg, canvas')?.setAttribute('aria-hidden', 'true')
    el.value.replaceChildren(next.container()!)
    error.value = false
  } catch (e) {
    console.error(e)
    error.value = true
  }
}

watch(() => [JSON.stringify(props.spec), props.locale], draw)
watch(el, draw)
onBeforeUnmount(() => view?.finalize())
</script>

<template>
  <figure class="chart" :class="{ editable }" role="img" :aria-label="label">
    <div ref="el" class="canvas" />
    <p v-if="error" class="error">{{ $t('chart.renderError') }}</p>
  </figure>
</template>

<style scoped>
.chart { margin: 0; }
.canvas { overflow-x: auto; }
.canvas :deep(svg) { display: block; max-width: 100%; height: auto; background: var(--paper); }
/* Alles wat met klikken te bewerken is, krijgt een handje. */
.editable :deep(.role-axis), .editable :deep(.role-title), .editable :deep(.role-legend), .editable :deep(.role-mark) { cursor: pointer; }
.editable .canvas { user-select: none; }
.error { margin: 0; font-size: 0.8125rem; color: var(--danger-text); }
</style>
