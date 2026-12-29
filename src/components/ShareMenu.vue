<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { shareOpen as open } from '../ui'
import { useI18n } from 'vue-i18n'
import { download, fileName } from '../data/download'
import { EXTENSION, LINK_LIMIT, serializeProject, shareHash } from '../share/projectFile'
import { markBackup } from '../workflow'
import { store } from '../store'
import ReportExport from './ReportExport.vue'

const { t, locale } = useI18n()
const root = ref<HTMLElement>()
const message = ref<{ kind: 'ok' | 'warn' | 'error'; text: string } | null>(null)

function toggle() {
  open.value = !open.value
  message.value = null
}

async function copyLink() {
  const project = store.current.value
  if (!project) return
  const hash = await shareHash(project)
  if (hash.length > LINK_LIMIT) {
    message.value = { kind: 'warn', text: t('share.tooLong') }
    return
  }
  const url = `${location.origin}${location.pathname}#${hash}`
  try {
    await navigator.clipboard.writeText(url)
    message.value = { kind: 'ok', text: t('share.copied') }
  } catch {
    message.value = { kind: 'error', text: t('share.copyFailed') }
  }
}

function saveFile() {
  const project = store.current.value
  if (!project) return
  download(serializeProject(project), fileName(project.name, EXTENSION), 'application/json')
  markBackup(project.id)
}

async function backup() {
  const project = store.current.value
  if (!project) return
  const { writeDatasetsWorkbook } = await import('../data/excel')
  download(writeDatasetsWorkbook(project.datasets), fileName(t('header.backupFile', { name: project.name }), 'xlsx'), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  markBackup(project.id)
}

function onPointerDown(e: PointerEvent) {
  if (open.value && root.value && !root.value.contains(e.target as Node)) open.value = false
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && open.value) open.value = false
}
onMounted(() => {
  document.addEventListener('pointerdown', onPointerDown)
  document.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onPointerDown)
  document.removeEventListener('keydown', onKey)
})
</script>

<template>
  <div ref="root" class="wrap">
    <button class="trigger" data-tour="share" :aria-expanded="open" aria-controls="sharemenu" @click="toggle">{{ $t('share.button') }}</button>
    <div v-if="open" id="sharemenu" role="dialog" :aria-label="$t('share.button')" class="menu">
      <section>
        <h3>{{ $t('share.linkTitle') }}</h3>
        <p class="hint">{{ $t('share.linkHint') }}</p>
        <button class="btn" @click="copyLink">{{ $t('share.copyLink') }}</button>
      </section>
      <section>
        <h3>{{ $t('share.fileTitle') }}</h3>
        <p class="hint">{{ $t('share.fileHint') }}</p>
        <button class="btn" @click="saveFile">{{ $t('share.saveFile') }}</button>
      </section>
      <ReportExport @message="message = $event" />
      <section>
        <h3>{{ $t('header.backup') }}</h3>
        <p class="hint">{{ $t('header.backupHint') }}</p>
        <button class="btn" @click="backup">{{ $t('share.saveExcel') }}</button>
      </section>
      <p v-if="message" class="msg" :class="message.kind" role="status">{{ message.text }}</p>
    </div>
  </div>
</template>

<style scoped>
.wrap { position: relative; }
.trigger { height: 36px; padding: 0 14px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); font-size: 0.8125rem; }
.trigger:hover, .trigger[aria-expanded='true'] { background: var(--subtle); }
.menu { position: absolute; top: calc(100% + 8px); right: 0; z-index: 10; width: 360px; max-height: calc(100vh - 80px); overflow-y: auto; box-sizing: border-box; background: var(--surface); border: 1px solid var(--border); border-radius: 14px; box-shadow: 0 20px 48px rgba(17, 24, 39, .16); padding: 6px 14px 14px; display: flex; flex-direction: column; }
section { display: flex; flex-direction: column; align-items: flex-start; gap: 6px; padding: 10px 0; border-bottom: 1px solid var(--border-faint); }
h3 { margin: 0; font-size: 0.8125rem; font-weight: 700; }
.hint { margin: 0; font-size: 0.75rem; line-height: 1.45; color: var(--muted); }
.check { display: flex; align-items: center; gap: 6px; font-size: 0.8125rem; }
.check input { accent-color: var(--accent); }
.btn { height: 32px; padding: 0 12px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); font-size: 0.8125rem; font-weight: 600; color: var(--accent-dark); }
.btn:hover:not(:disabled) { background: var(--accent-light); }
.btn:disabled { opacity: .6; }
.msg { margin: 10px 0 0; padding: 8px 10px; border-radius: 8px; font-size: 0.75rem; line-height: 1.45; }
.msg.ok { background: var(--accent-light); color: var(--accent-dark); }
.msg.warn { background: var(--warn-bg); color: var(--warn-text); }
.msg.error { background: var(--danger-light); color: var(--danger-text); }
@media (max-width: 640px) { .wrap { position: static; } .menu { left: 8px; right: 8px; width: auto; } }
</style>
