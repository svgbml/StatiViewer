<script setup lang="ts">
import AppHeader from './components/AppHeader.vue'
import WelcomeView from './components/WelcomeView.vue'
import WorkspaceView from './components/WorkspaceView.vue'
import { onBeforeUnmount, onMounted } from 'vue'
import { history, store } from './store'

const version = __APP_VERSION__

// Ctrl+Z en Ctrl+Y werken voor het hele project, ook als de cursor in een cel staat.
function onKey(e: KeyboardEvent) {
  if (!(e.ctrlKey || e.metaKey) || e.altKey || !store.current.value) return
  const key = e.key.toLowerCase()
  if (key === 'z' && !e.shiftKey) history.undo()
  else if (key === 'y' || (key === 'z' && e.shiftKey)) history.redo()
  else return
  e.preventDefault()
}
onMounted(() => document.addEventListener('keydown', onKey))
onBeforeUnmount(() => document.removeEventListener('keydown', onKey))
</script>

<template>
  <div class="app">
    <AppHeader />
    <WorkspaceView v-if="store.current.value" :key="store.current.value.id" />
    <WelcomeView v-else />
    <footer class="footer">
      <span>{{ $t('app.localOnly') }}</span>
      <span class="version">{{ version }}</span>
    </footer>
  </div>
</template>

<style scoped>
.app { min-height: 100vh; display: flex; flex-direction: column; }
.footer { height: 32px; display: flex; align-items: center; gap: 16px; padding: 0 20px; border-top: 1px solid var(--border); font-size: 12px; color: var(--muted); flex: none; }
.version { margin-left: auto; }
</style>
