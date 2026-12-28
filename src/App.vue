<script setup lang="ts">
import AppHeader from './components/AppHeader.vue'
import WelcomeView from './components/WelcomeView.vue'
import WorkspaceView from './components/WorkspaceView.vue'
import { defineAsyncComponent, onBeforeUnmount, onMounted, ref } from 'vue'
import { learnRequest, paletteOpen, tourStep } from './ui'
import CommandPalette from './components/CommandPalette.vue'
import TourOverlay from './components/TourOverlay.vue'
import { applyUpdate, updateReady } from './sw-register'
import type { Project } from './projects'
import { HASH_KEY, ProjectFileError, projectFromHash } from './share/projectFile'
import { feedbackUrl } from './feedback'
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
const userAgent = navigator.userAgent

// Ctrl+Z en Ctrl+Y werken voor het hele project, ook als de cursor in een cel staat.
function onKey(e: KeyboardEvent) {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return
  const key = e.key.toLowerCase()
  // Ctrl+K (⌘K): het opdrachtenmenu, overal in de site (v0.38.0).
  if (key === 'k' && !e.shiftKey) {
    e.preventDefault()
    paletteOpen.value = !paletteOpen.value
    return
  }
  if (!store.current.value) return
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
    <!-- Eén hoofdgebied met een kop, voor schermlezers (axe-core: landmark-one-main, page-has-heading-one). -->
    <main v-if="store.current.value" class="workspace-main">
      <h1 class="sr-only">{{ store.current.value.name }} · StatiViewer</h1>
      <WorkspaceView :key="store.current.value.id" />
    </main>
    <WelcomeView v-else />
    <LearnDialog v-if="learnRequest" />
    <CommandPalette v-if="paletteOpen" />
    <TourOverlay v-if="tourStep !== null && store.current.value" />
    <div v-if="updateReady" class="update" role="status">
      {{ $t('app.updateReady') }}
      <button class="btn-primary" @click="applyUpdate">{{ $t('app.reload') }}</button>
    </div>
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
      <a class="feedback" :href="feedbackUrl({ question: $t('app.feedbackQuestion'), public: $t('app.feedbackPublic') }, version, $i18n.locale, userAgent)" target="_blank" rel="noopener noreferrer" :title="$t('app.feedbackHint')">{{ $t('app.feedback') }}</a>
      <span>{{ version }}</span>
    </footer>
  </div>
</template>

<style scoped>
.workspace-main { display: contents; }
.app { min-height: 100vh; display: flex; flex-direction: column; }
.footer { height: 32px; display: flex; align-items: center; gap: 16px; padding: 0 20px; border-top: 1px solid var(--border); font-size: 0.75rem; color: var(--muted); flex: none; }
.feedback { margin-left: auto; color: inherit; }
.update { position: fixed; left: 50%; bottom: 20px; transform: translateX(-50%); z-index: 80; display: flex; align-items: center; gap: 12px; padding: 10px 12px 10px 16px; background: var(--surface); color: var(--text); border: 1px solid var(--border-strong); border-radius: 12px; box-shadow: 0 12px 32px var(--shadow); font-size: 0.875rem; }
.update .btn-primary { height: 34px; font-size: 0.8125rem; }
.overlay { position: fixed; inset: 0; z-index: 50; display: flex; align-items: center; justify-content: center; background: var(--backdrop); }
.dialog { width: min(440px, calc(100vw - 32px)); background: var(--surface); border-radius: 16px; padding: 22px 24px; box-shadow: 0 24px 60px rgba(17, 24, 39, .25); display: flex; flex-direction: column; gap: 10px; }
.dialog h2 { margin: 0; font-size: 1.125rem; }
.dialog p { margin: 0; font-size: 0.875rem; line-height: 1.5; }
.dialog .hint { font-size: 0.8125rem; color: var(--muted); }
.actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 8px; }
.btn { height: 38px; padding: 0 14px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); font-size: 0.875rem; }
</style>
