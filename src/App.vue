<script setup lang="ts">
import AppHeader from './components/AppHeader.vue'
import WelcomeView from './components/WelcomeView.vue'
import WorkspaceView from './components/WorkspaceView.vue'
import { defineAsyncComponent, onBeforeUnmount, onMounted, ref } from 'vue'
import { learnRequest } from './ui'
import type { Project } from './projects'
import { HASH_KEY, ProjectFileError, projectFromHash } from './share/projectFile'
import { history, store } from './store'

/** Een gedeelde link (#p=...): eerst vragen, dan als kopie openen (ADR 0006). */
const shared = ref<Project | null>(null)
const sharedError = ref<string | null>(null)
async function readHash() {
  if (!location.hash.startsWith('#' + HASH_KEY)) return
  try {
    shared.value = await projectFromHash(location.hash)
    sharedError.value = null
  } catch (e) {
    sharedError.value = e instanceof ProjectFileError ? e.code : 'broken'
  }
}
function clearHash() {
  window.history.replaceState(null, '', location.pathname + location.search)
}
function acceptShared() {
  if (shared.value) store.add(shared.value)
  shared.value = null
  clearHash()
}
function declineShared() {
  shared.value = null
  sharedError.value = null
  clearHash()
}
onMounted(() => {
  readHash()
  window.addEventListener('hashchange', readHash)
})
onBeforeUnmount(() => window.removeEventListener('hashchange', readHash))

// Uitleg en voorbeelden (v0.37.0): pas laden als iemand ze opent.
const LearnDialog = defineAsyncComponent(() => import('./components/learn/LearnDialog.vue'))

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
    <LearnDialog v-if="learnRequest" />
    <div v-if="shared || sharedError" class="overlay">
      <div class="dialog" role="alertdialog" aria-modal="true" aria-labelledby="shared-title">
        <template v-if="shared">
          <h2 id="shared-title">{{ $t('share.openShared', { name: shared.name }) }}</h2>
          <p>{{ $t('share.sharedSummary', { n: shared.datasets.length }, shared.datasets.length) }}</p>
          <p class="hint">{{ $t('share.sharedHint') }}</p>
          <div class="actions">
            <button class="btn" @click="declineShared">{{ $t('share.decline') }}</button>
            <button class="btn-primary" @click="acceptShared">{{ $t('share.accept') }}</button>
          </div>
        </template>
        <template v-else>
          <h2 id="shared-title">{{ $t('share.brokenLink') }}</h2>
          <p>{{ $t(`share.errors.${sharedError}`) }}</p>
          <div class="actions"><button class="btn" @click="declineShared">{{ $t('share.close') }}</button></div>
        </template>
      </div>
    </div>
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
.overlay { position: fixed; inset: 0; z-index: 50; display: flex; align-items: center; justify-content: center; background: rgba(17, 24, 39, .35); }
.dialog { width: min(440px, calc(100vw - 32px)); background: #FFFFFF; border-radius: 16px; padding: 22px 24px; box-shadow: 0 24px 60px rgba(17, 24, 39, .25); display: flex; flex-direction: column; gap: 10px; }
.dialog h2 { margin: 0; font-size: 18px; }
.dialog p { margin: 0; font-size: 14px; line-height: 1.5; }
.dialog .hint { font-size: 13px; color: var(--muted); }
.actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 8px; }
.btn { height: 38px; padding: 0 14px; border: 1px solid var(--border); border-radius: 8px; background: #FFFFFF; font-size: 14px; }
</style>
