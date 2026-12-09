<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
import type { TopLevelSpec } from 'vega-lite'
import type { View } from 'vega'

const props = defineProps<{ spec: TopLevelSpec; locale: string; label: string }>()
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
  <figure class="chart" role="img" :aria-label="label">
    <div ref="el" class="canvas" />
    <p v-if="error" class="error">{{ $t('chart.renderError') }}</p>
  </figure>
</template>

<style scoped>
.chart { margin: 0; }
.canvas { overflow-x: auto; }
.canvas :deep(svg) { display: block; max-width: 100%; height: auto; }
.error { margin: 0; font-size: 13px; color: var(--danger); }
</style>
