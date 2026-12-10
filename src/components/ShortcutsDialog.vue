<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

const emit = defineEmits<{ close: [] }>()
const closeBtn = ref<HTMLButtonElement>()

/** Sneltoetsen in de tabel; de tekst staat in de vertaalbestanden onder grid.keys. */
const KEYS: [string, string][] = [
  ['Enter / ↓ / ↑', 'down'],
  ['← / →', 'sideways'],
  ['Tab / Shift+Tab', 'tab'],
  ['Shift + ↑↓←→', 'extend'],
  ['Ctrl+C / Ctrl+X / Ctrl+V', 'clipboard'],
  ['Delete', 'clear'],
  ['Ctrl+D', 'fill'],
  ['Ctrl+Z / Ctrl+Y', 'undo'],
  ['Ctrl+F', 'find'],
  ['Ctrl+H', 'replace'],
  ['Shift+F2', 'note'],
  ['Ctrl+Shift+E', 'exclude'],
  ['Ctrl+9 / Ctrl+0', 'hide'],
  ['Ctrl+Shift+9', 'show'],
  ['Ctrl+Shift++ / Ctrl+-', 'rows'],
  ['Alt+Shift+← / →', 'move'],
  ['Esc', 'escape'],
  ['F1 / Ctrl+/', 'help'],
]

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') emit('close')
}
onMounted(() => {
  document.addEventListener('keydown', onKey)
  closeBtn.value?.focus()
})
onBeforeUnmount(() => document.removeEventListener('keydown', onKey))
</script>

<template>
  <div class="back" @click.self="emit('close')">
    <div class="dlg" role="dialog" aria-modal="true" aria-labelledby="sc-title">
      <div class="top">
        <h2 id="sc-title">{{ $t('grid.shortcuts') }}</h2>
        <button ref="closeBtn" class="x" :aria-label="$t('grid.close')" @click="emit('close')">✕</button>
      </div>
      <p class="hint">{{ $t('grid.keysHint') }}</p>
      <table>
        <tbody>
          <tr v-for="[k, what] in KEYS" :key="what">
            <td><kbd>{{ k }}</kbd></td>
            <td>{{ $t(`grid.keys.${what}`) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<style scoped>
.back { position: fixed; inset: 0; background: var(--backdrop); display: flex; align-items: center; justify-content: center; z-index: 50; }
.dlg { background: var(--surface); border-radius: 14px; padding: 18px 22px; width: min(560px, 92vw); max-height: 86vh; overflow: auto; box-shadow: 0 20px 50px rgba(0, 0, 0, .2); }
.top { display: flex; align-items: center; justify-content: space-between; }
h2 { margin: 0; font-size: 1.0625rem; }
.x { width: 32px; height: 32px; border: 0; border-radius: 8px; background: none; font-size: 0.9375rem; }
.x:hover { background: var(--subtle); }
.hint { margin: 6px 0 10px; font-size: 0.8125rem; color: var(--muted); }
table { border-collapse: collapse; width: 100%; font-size: 0.8125rem; }
td { padding: 5px 8px; border-top: 1px solid var(--border); vertical-align: top; }
td:first-child { white-space: nowrap; width: 1%; }
kbd { font-family: inherit; font-size: 0.75rem; padding: 2px 6px; border: 1px solid var(--border-strong); border-bottom-width: 2px; border-radius: 6px; background: var(--subtle); }
</style>
