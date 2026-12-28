<script setup lang="ts">
import CalcDialog from './CalcDialog.vue'
import DisplayMenu from './DisplayMenu.vue'
import ProjectMenu from './ProjectMenu.vue'
import ShareMenu from './ShareMenu.vue'
import { setSiteLanguage } from '../i18n'
import { history, store } from '../store'
import { calcOpen as calc, learnRequest, paletteOpen } from '../ui'

const isMac = /Mac|iPhone|iPad/.test(navigator.platform)
</script>

<template>
  <header class="header">
    <span class="logo">Stati<span>Viewer</span></span>
    <template v-if="store.current.value">
      <span class="divider" />
      <ProjectMenu />
      <span class="status" :class="store.state.status" role="status">
        <span class="dot" />{{ $t(`header.${store.state.status}`) }}
      </span>
      <div class="undo">
        <button class="ib" :aria-label="$t('header.undo')" :title="$t('header.undo')" :disabled="!history.canUndo.value" @click="history.undo()">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14L4 9l5-5" /><path d="M4 9h11a5 5 0 010 10h-3" /></svg>
        </button>
        <button class="ib" :aria-label="$t('header.redo')" :title="$t('header.redo')" :disabled="!history.canRedo.value" @click="history.redo()">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 14l5-5-5-5" /><path d="M20 9H9a5 5 0 000 10h3" /></svg>
        </button>
      </div>
    </template>
    <div class="right">
      <button class="tool" @click="calc = true">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="2" width="16" height="20" rx="2" /><path d="M8 6h8M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15h.01M8 19h8" /></svg>
        {{ $t('calc.open') }}
      </button>
      <button class="tool search" :title="$t('palette.title')" @click="paletteOpen = true">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
        <span>{{ $t('palette.button') }}</span><kbd>{{ isMac ? '⌘K' : 'Ctrl+K' }}</kbd>
      </button>
      <button class="tool" data-tour="learn" @click="learnRequest = { tab: 'charts' }">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 4h7a3 3 0 013 3v13a2 2 0 00-2-2H2z" /><path d="M22 4h-7a3 3 0 00-3 3v13a2 2 0 012-2h8z" /></svg>
        {{ $t('learn.open') }}
      </button>
      <ShareMenu v-if="store.current.value?.datasets.length" />
      <DisplayMenu />
      <div role="group" :aria-label="$t('header.siteLanguage')" class="seg">
        <button :aria-pressed="$i18n.locale === 'nl'" lang="nl" @click="setSiteLanguage('nl')">NL</button>
        <button :aria-pressed="$i18n.locale === 'en'" lang="en" @click="setSiteLanguage('en')">EN</button>
      </div>
    </div>
    <CalcDialog v-if="calc" @close="calc = false" />
  </header>
</template>

<style scoped>
.header { height: 60px; display: flex; align-items: center; gap: 16px; padding: 0 20px; border-bottom: 1px solid var(--border); flex: none; }
.logo { font-weight: 700; font-size: 1.0625rem; letter-spacing: -.01em; }
.logo span { color: var(--accent); }
.divider { width: 1px; height: 24px; background: var(--border); }
.status { font-size: 0.8125rem; color: var(--muted); display: flex; align-items: center; gap: 6px; }
.dot { width: 8px; height: 8px; border-radius: 50%; background: var(--ok); }
.status.saving .dot { background: var(--border-strong); }
.status.error { color: var(--danger-text); }
.status.error .dot { background: var(--danger); }
.undo { display: flex; gap: 2px; }
.ib { width: 32px; height: 32px; border: 0; border-radius: 8px; background: none; color: var(--text-2); display: flex; align-items: center; justify-content: center; }
.ib:hover:not(:disabled) { background: var(--subtle); color: var(--text); }
.ib:disabled { opacity: .35; }
.right { margin-left: auto; display: flex; align-items: center; gap: 10px; }
.tool { height: 34px; padding: 0 12px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); font-size: 0.8125rem; color: var(--text-2); display: flex; align-items: center; gap: 6px; }
.tool:hover { background: var(--subtle); color: var(--text); }
.tool kbd { font: inherit; font-size: 0.6875rem; padding: 0 5px; border: 1px solid var(--border-strong); border-radius: 4px; color: var(--muted); }
@media (max-width: 1100px) { .tool.search span, .tool.search kbd { display: none; } }
.seg { display: flex; gap: 2px; padding: 3px; background: var(--subtle-2); border-radius: 9px; }
.seg button { height: 30px; padding: 0 12px; border: 0; border-radius: 7px; background: none; font-size: 0.8125rem; color: var(--text-2); }
.seg button[aria-pressed="true"] { background: var(--surface); color: var(--text); font-weight: 600; box-shadow: 0 1px 2px rgba(17, 24, 39, .08); }
.seg button:disabled { color: var(--faint); }
/* Met een project open is de balk minstens 1020 px breed; smaller loopt hij door op een volgende regel. */
@media (max-width: 1040px) {
  .header { height: auto; min-height: 60px; box-sizing: border-box; flex-wrap: wrap; gap: 8px 16px; padding-block: 8px; }
  .right { flex-wrap: wrap; }
}
@media (max-width: 640px) {
  /* De menu's hangen hier aan de hele balk, niet aan hun knop (zie .menu in ProjectMenu, ShareMenu en DisplayMenu). */
  .header { position: relative; gap: 8px; padding-inline: 12px; }
  .divider { display: none; }
  .right { margin-left: 0; gap: 8px; }
}
</style>
