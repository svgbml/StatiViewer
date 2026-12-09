<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { TopLevelSpec } from 'vega-lite'
import { download, fileName } from '../data/download'
import type { ReportWords } from '../export/docx'
import type { Lang } from '../i18n'
import en from '../locales/en.json'
import nl from '../locales/nl.json'
import { EXTENSION, LINK_LIMIT, serializeProject, shareHash } from '../share/projectFile'
import { store } from '../store'

const { t, locale } = useI18n()
const open = ref(false)
const root = ref<HTMLElement>()
const message = ref<{ kind: 'ok' | 'warn' | 'error'; text: string } | null>(null)
const busy = ref(false)
const withNotes = ref(true)
const withData = ref(false)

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
}

async function backup() {
  const project = store.current.value
  if (!project) return
  const { writeDatasetsWorkbook } = await import('../data/excel')
  download(writeDatasetsWorkbook(project.datasets), fileName(t('header.backupFile', { name: project.name }), 'xlsx'), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
}

function words(lang: Lang): ReportWords {
  const o = { locale: lang }
  return {
    table: {
      mean: t('stats.mean', {}, o),
      sd: t('stats.sd', {}, o),
      n: t('stats.n', {}, o),
      median: t('stats.median', {}, o),
      min: t('stats.min', {}, o),
      max: t('stats.max', {}, o),
      allReplicates: t('stats.allReplicates', { name: '{name}' }, o),
    },
    // De zinnen rechtstreeks uit de vertaalbestanden: vue-i18n zou {a}, {p} enzovoort al leeg invullen.
    test: (lang === 'en' ? en : nl).test.words,
    chart: { count: t('chart.count', {}, o), value: t('chart.value', {}, o) },
    tablePrefix: (n) => t('table.prefix', { n }, o),
    figurePrefix: (n) => t('share.figurePrefix', { n }, o),
    results: t('share.results', {}, o),
    notes: t('dataset.notes', {}, o),
    data: t('share.data', {}, o),
    made: (date) => t('share.made', { date }, o),
  }
}

async function word() {
  const project = store.current.value
  if (!project || busy.value) return
  busy.value = true
  message.value = null
  try {
    // De Word-bibliotheek en Vega laden pas als iemand een verslag maakt.
    const [{ projectToDocxBlob }, { exportChart }] = await Promise.all([import('../export/docx'), import('../charts/render')])
    const image = async (spec: TopLevelSpec, locale: string, widthCm: number) => {
      try {
        return new Uint8Array(await (await exportChart(spec, locale, 'png', widthCm, 300)).arrayBuffer())
      } catch {
        return null
      }
    }
    const blob = await projectToDocxBlob(project, { site: locale.value, words, notes: withNotes.value, data: withData.value, image })
    download(blob, fileName(t('share.reportFile', { name: project.name }), 'docx'), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document')
    message.value = { kind: 'ok', text: t('share.wordDone') }
  } catch (e) {
    console.error(e)
    message.value = { kind: 'error', text: t('share.wordFailed') }
  } finally {
    busy.value = false
  }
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
    <button class="trigger" :aria-expanded="open" aria-controls="sharemenu" @click="toggle">{{ $t('share.button') }}</button>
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
      <section>
        <h3>{{ $t('share.wordTitle') }}</h3>
        <p class="hint">{{ $t('share.wordHint') }}</p>
        <label class="check"><input v-model="withNotes" type="checkbox" />{{ $t('share.withNotes') }}</label>
        <label class="check"><input v-model="withData" type="checkbox" />{{ $t('share.withData') }}</label>
        <button class="btn" :disabled="busy" @click="word">{{ busy ? $t('share.wordBusy') : $t('share.makeWord') }}</button>
      </section>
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
.trigger { height: 36px; padding: 0 14px; border: 1px solid var(--border); border-radius: 8px; background: #FFFFFF; font-size: 13px; }
.trigger:hover, .trigger[aria-expanded='true'] { background: var(--subtle); }
.menu { position: absolute; top: calc(100% + 8px); right: 0; z-index: 10; width: 360px; background: #FFFFFF; border: 1px solid var(--border); border-radius: 14px; box-shadow: 0 20px 48px rgba(17, 24, 39, .16); padding: 6px 14px 14px; display: flex; flex-direction: column; }
section { display: flex; flex-direction: column; align-items: flex-start; gap: 6px; padding: 10px 0; border-bottom: 1px solid #F3F4F6; }
h3 { margin: 0; font-size: 13px; font-weight: 700; }
.hint { margin: 0; font-size: 12px; line-height: 1.45; color: var(--muted); }
.check { display: flex; align-items: center; gap: 6px; font-size: 13px; }
.check input { accent-color: var(--accent); }
.btn { height: 32px; padding: 0 12px; border: 1px solid var(--border); border-radius: 8px; background: #FFFFFF; font-size: 13px; font-weight: 600; color: var(--accent-dark); }
.btn:hover:not(:disabled) { background: var(--accent-light); }
.btn:disabled { opacity: .6; }
.msg { margin: 10px 0 0; padding: 8px 10px; border-radius: 8px; font-size: 12px; line-height: 1.45; }
.msg.ok { background: var(--accent-light); color: var(--accent-dark); }
.msg.warn { background: #FFF7ED; color: #9A3412; }
.msg.error { background: var(--danger-light); color: #7F1D1D; }
</style>
