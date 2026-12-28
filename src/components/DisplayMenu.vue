<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { display } from '../display'

/** Weergave (v0.38.0): thema, grotere tekst en hoog contrast. */
const open = ref(false)
const root = ref<HTMLElement>()
function onDoc(e: MouseEvent) {
  if (open.value && root.value && !root.value.contains(e.target as Node)) open.value = false
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && open.value) open.value = false
}
onMounted(() => (document.addEventListener('mousedown', onDoc), document.addEventListener('keydown', onKey)))
onBeforeUnmount(() => (document.removeEventListener('mousedown', onDoc), document.removeEventListener('keydown', onKey)))
</script>

<template>
  <div ref="root" class="wrap">
    <button class="ib" :aria-label="$t('display.title')" :title="$t('display.title')" aria-controls="displaymenu" :aria-expanded="open" @click="open = !open">
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 3a9 9 0 000 18z" fill="currentColor" /></svg>
    </button>
    <div v-if="open" id="displaymenu" class="menu" role="group" :aria-label="$t('display.title')">
      <fieldset>
        <legend>{{ $t('display.theme') }}</legend>
        <label v-for="v in ['system', 'light', 'dark'] as const" :key="v"><input v-model="display.theme" type="radio" name="theme" :value="v" />{{ $t(`display.theme${v[0]!.toUpperCase()}${v.slice(1)}`) }}</label>
      </fieldset>
      <label class="check"><input v-model="display.large" type="checkbox" />{{ $t('display.large') }}</label>
      <label class="check"><input v-model="display.contrast" type="checkbox" />{{ $t('display.contrast') }}</label>
      <p class="hint">{{ $t('display.hint') }}</p>
    </div>
  </div>
</template>

<style scoped>
.wrap { position: relative; }
.ib { width: 34px; height: 34px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); color: var(--text-2); display: flex; align-items: center; justify-content: center; }
.ib:hover { background: var(--subtle); color: var(--text); }
.menu { position: absolute; top: calc(100% + 8px); right: 0; z-index: 10; width: 260px; padding: 14px; background: var(--surface); border: 1px solid var(--border); border-radius: 12px; box-shadow: 0 12px 32px var(--shadow); display: flex; flex-direction: column; gap: 10px; font-size: 0.875rem; }
fieldset { border: 0; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
legend { padding: 0; margin-bottom: 4px; font-weight: 600; font-size: 0.8125rem; color: var(--text-2); }
label { display: flex; align-items: center; gap: 8px; }
input { width: 16px; height: 16px; accent-color: var(--accent); }
.hint { margin: 0; font-size: 0.75rem; color: var(--muted); line-height: 1.45; }
@media (max-width: 640px) { .wrap { position: static; } .menu { right: 8px; } }
</style>
