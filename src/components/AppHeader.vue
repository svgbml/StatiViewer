<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import ProjectMenu from './ProjectMenu.vue'
import { download, fileName } from '../data/download'
import { setSiteLanguage } from '../i18n'
import { history, store } from '../store'

const { t } = useI18n()

async function backup() {
  const project = store.current.value
  if (!project) return
  const { writeDatasetsWorkbook } = await import('../data/excel')
  download(writeDatasetsWorkbook(project.datasets), fileName(t('header.backupFile', { name: project.name }), 'xlsx'), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
}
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
      <button v-if="store.current.value?.datasets.length" class="backup" :title="$t('header.backupHint')" @click="backup">{{ $t('header.backup') }}</button>
      <div role="group" :aria-label="$t('header.siteLanguage')" class="seg">
        <button :aria-pressed="$i18n.locale === 'nl'" lang="nl" @click="setSiteLanguage('nl')">NL</button>
        <button :aria-pressed="$i18n.locale === 'en'" lang="en" @click="setSiteLanguage('en')">EN</button>
      </div>
    </div>
  </header>
</template>

<style scoped>
.header { height: 60px; display: flex; align-items: center; gap: 16px; padding: 0 20px; border-bottom: 1px solid var(--border); flex: none; }
.logo { font-weight: 700; font-size: 17px; letter-spacing: -.01em; }
.logo span { color: var(--accent); }
.divider { width: 1px; height: 24px; background: var(--border); }
.status { font-size: 13px; color: var(--muted); display: flex; align-items: center; gap: 6px; }
.dot { width: 8px; height: 8px; border-radius: 50%; background: var(--ok); }
.status.saving .dot { background: var(--border-strong); }
.status.error { color: var(--danger); }
.status.error .dot { background: var(--danger); }
.backup { height: 36px; padding: 0 14px; border: 1px solid var(--border); border-radius: 8px; background: #FFFFFF; font-size: 13px; }
.backup:hover { background: var(--subtle); }
.undo { display: flex; gap: 2px; }
.ib { width: 32px; height: 32px; border: 0; border-radius: 8px; background: none; color: var(--text-2); display: flex; align-items: center; justify-content: center; }
.ib:hover:not(:disabled) { background: var(--subtle); color: var(--text); }
.ib:disabled { opacity: .35; }
.right { margin-left: auto; display: flex; align-items: center; gap: 10px; }
.seg { display: flex; gap: 2px; padding: 3px; background: #F3F4F6; border-radius: 9px; }
.seg button { height: 30px; padding: 0 12px; border: 0; border-radius: 7px; background: none; font-size: 13px; color: var(--text-2); }
.seg button[aria-pressed="true"] { background: #FFFFFF; color: var(--text); font-weight: 600; box-shadow: 0 1px 2px rgba(17, 24, 39, .08); }
.seg button:disabled { color: #9CA3AF; }
</style>
