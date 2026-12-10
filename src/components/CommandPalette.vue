<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { type Command, rankCommands } from '../commands'
import { display } from '../display'
import { setSiteLanguage } from '../i18n'
import { addChart, addTable, addTest } from '../outputs'
import { history, store } from '../store'
import { addDatasetRequest, calcOpen, learnRequest, paletteOpen, practice, shareOpen, shortcutsOpen, tourStep } from '../ui'

/** Opdrachtenmenu met Ctrl+K (v0.38.0, ADR 0030): alles in de site met het toetsenbord vinden. */
const { t, locale } = useI18n()
const query = ref('')
const active = ref(0)
const input = ref<HTMLInputElement>()
const before = document.activeElement as HTMLElement | null

const project = computed(() => store.current.value)
const dataset = computed(() => project.value?.datasets.find((d) => d.id === project.value?.currentDatasetId) ?? project.value?.datasets[0])

function openDataset(id: string) {
  const p = project.value!
  p.currentDatasetId = id
  p.currentFigureId = null
  p.currentSchemaId = null
}
function openOutput(datasetId: string, id: string) {
  openDataset(datasetId)
  const ds = project.value!.datasets.find((d) => d.id === datasetId)
  if (ds) ds.currentOutput = id
}

const commands = computed<Command[]>(() => {
  const list: Command[] = []
  const p = project.value
  const ds = dataset.value
  const go = (label: string, run: () => void, keywords = '') => list.push({ id: `go:${label}`, group: 'go', label: t('palette.goTo', { name: label }), keywords, run })
  if (p) {
    for (const d of p.datasets) go(d.name, () => openDataset(d.id), 'dataset')
    for (const c of p.charts ?? []) go(c.name, () => openOutput(c.datasetId, c.id), 'chart grafiek')
    for (const x of p.tables ?? []) go(x.name, () => openOutput(x.datasetId, x.id), 'table tabel')
    for (const x of p.tests ?? []) go(x.name, () => openOutput(x.datasetId, x.id), 'test toets')
    for (const f of p.figures ?? []) go(f.name, () => ((p.currentFigureId = f.id), (p.currentSchemaId = null)), 'figure figuur')
    for (const s of p.schemas ?? []) go(s.name, () => ((p.currentSchemaId = s.id), (p.currentFigureId = null)), 'schema')
    if (ds) {
      list.push({ id: 'stats', group: 'go', label: t('palette.stats'), keywords: 'statistics statistiek', run: () => openOutput(ds.id, 'stats') })
      list.push({ id: 'chart', group: 'make', label: t('palette.newChart'), keywords: 'new chart', run: () => addChart(p, ds, t) })
      list.push({ id: 'table', group: 'make', label: t('palette.newTable'), keywords: 'new table', run: () => addTable(p, ds, t) })
      list.push({ id: 'test', group: 'make', label: t('palette.newTest'), keywords: 'new test', run: () => addTest(p, ds, t) })
    }
    list.push({ id: 'dataset', group: 'make', label: t('palette.newDataset'), keywords: 'new dataset import', run: () => addDatasetRequest.value++ })
    list.push({ id: 'undo', group: 'project', label: t('header.undo'), keywords: 'undo', keys: 'Ctrl+Z', run: () => history.undo() })
    list.push({ id: 'redo', group: 'project', label: t('header.redo'), keywords: 'redo', keys: 'Ctrl+Y', run: () => history.redo() })
    list.push({ id: 'share', group: 'project', label: t('palette.share'), keywords: 'share export word pdf', run: () => (shareOpen.value = true) })
    if (ds) list.push({ id: 'keys', group: 'help', label: t('grid.shortcuts'), keywords: 'shortcuts keyboard', run: () => (shortcutsOpen.value = true) })
  }
  for (const other of store.state.projects) if (other.id !== p?.id) list.push({ id: `p:${other.id}`, group: 'project', label: t('palette.openProject', { name: other.name }), keywords: 'project', run: () => store.open(other.id) })
  list.push({ id: 'calc', group: 'project', label: t('calc.open'), keywords: 'calculator dilution verdunning', run: () => (calcOpen.value = true) })
  const theme = (v: typeof display.theme) => () => (display.theme = v)
  list.push({ id: 'dark', group: 'view', label: t('display.themeDark'), keywords: 'dark theme donker', run: theme('dark') })
  list.push({ id: 'light', group: 'view', label: t('display.themeLight'), keywords: 'light theme licht', run: theme('light') })
  list.push({ id: 'system', group: 'view', label: t('display.themeSystem'), keywords: 'system theme systeem', run: theme('system') })
  list.push({ id: 'large', group: 'view', label: t(display.large ? 'palette.largeOff' : 'palette.largeOn'), keywords: 'larger text font groter', run: () => (display.large = !display.large) })
  list.push({ id: 'contrast', group: 'view', label: t(display.contrast ? 'palette.contrastOff' : 'palette.contrastOn'), keywords: 'high contrast hoog', run: () => (display.contrast = !display.contrast) })
  list.push({ id: 'practice', group: 'view', label: t(practice.value ? 'palette.practiceOff' : 'palette.practiceOn'), keywords: 'practice oefenen', run: () => (practice.value = !practice.value) })
  list.push({ id: 'lang', group: 'view', label: locale.value === 'nl' ? 'Switch to English' : 'Naar het Nederlands', keywords: 'language taal english nederlands', run: () => setSiteLanguage(locale.value === 'nl' ? 'en' : 'nl') })
  for (const tab of ['charts', 'tests', 'glossary', 'examples'] as const)
    list.push({ id: `learn:${tab}`, group: 'help', label: `${t('learn.open')}: ${t(`learn.tabs.${tab}`)}`, keywords: 'help learn uitleg', run: () => (learnRequest.value = { tab }) })
  if (p && ds) list.push({ id: 'tour', group: 'help', label: t('tour.start'), keywords: 'tour rondleiding help', run: () => (tourStep.value = 0) })
  return list
})

const results = computed(() => rankCommands(commands.value, query.value))
watch(query, () => (active.value = 0))
watch(active, () => void nextTick(() => document.getElementById(`cmd-${active.value}`)?.scrollIntoView({ block: 'nearest' })))

function close() {
  paletteOpen.value = false
}
function run(c: Command | undefined) {
  if (!c) return
  close()
  c.run()
}
function onKey(e: KeyboardEvent) {
  const n = results.value.length
  if (e.key === 'ArrowDown') active.value = n ? (active.value + 1) % n : 0
  else if (e.key === 'ArrowUp') active.value = n ? (active.value - 1 + n) % n : 0
  else if (e.key === 'Home') active.value = 0
  else if (e.key === 'End') active.value = Math.max(0, n - 1)
  else if (e.key === 'Enter') run(results.value[active.value])
  else if (e.key === 'Escape') close()
  else return
  e.preventDefault()
}
onMounted(() => void nextTick(() => input.value?.focus()))
onBeforeUnmount(() => before?.focus?.())
</script>

<template>
  <div class="back" @click.self="close">
    <div class="dlg" role="dialog" aria-modal="true" :aria-label="$t('palette.title')">
      <input
        ref="input"
        v-model="query"
        class="q"
        type="text"
        role="combobox"
        aria-expanded="true"
        aria-controls="cmd-list"
        aria-autocomplete="list"
        :aria-activedescendant="results.length ? `cmd-${active}` : undefined"
        :placeholder="$t('palette.placeholder')"
        :aria-label="$t('palette.placeholder')"
        @keydown="onKey"
      />
      <ul id="cmd-list" role="listbox" class="list" :aria-label="$t('palette.title')">
        <li
          v-for="(c, i) in results"
          :id="`cmd-${i}`"
          :key="c.id"
          role="option"
          :aria-selected="i === active"
          class="opt"
          @mousemove="active = i"
          @click="run(c)"
        >
          <span class="grp">{{ $t(`palette.groups.${c.group}`) }}</span>
          <span class="lbl">{{ c.label }}</span>
          <kbd v-if="c.keys">{{ c.keys }}</kbd>
        </li>
      </ul>
      <p v-if="!results.length" class="none" role="status">{{ $t('palette.none') }}</p>
      <p class="foot">{{ $t('palette.hint') }}</p>
    </div>
  </div>
</template>

<style scoped>
.back { position: fixed; inset: 0; background: var(--backdrop); display: flex; justify-content: center; align-items: flex-start; padding-top: 12vh; z-index: 60; }
.dlg { width: min(600px, 94vw); max-height: 70vh; display: flex; flex-direction: column; background: var(--surface); border: 1px solid var(--border); border-radius: 14px; box-shadow: 0 20px 50px var(--shadow); overflow: hidden; }
.q { height: 52px; border: 0; border-bottom: 1px solid var(--border); padding: 0 18px; font-size: 1rem; background: var(--surface); color: var(--text); }
.q:focus { outline: none; box-shadow: inset 0 -2px 0 var(--accent); }
.list { list-style: none; margin: 0; padding: 6px; overflow: auto; }
.opt { display: flex; align-items: center; gap: 10px; padding: 8px 10px; border-radius: 8px; cursor: pointer; font-size: 0.875rem; }
.opt[aria-selected="true"] { background: var(--accent-light); color: var(--accent-dark); }
.grp { flex: none; width: 92px; font-size: 0.75rem; color: var(--muted); }
.opt[aria-selected="true"] .grp { color: var(--accent-dark); }
.lbl { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
kbd { font: inherit; font-size: 0.75rem; padding: 1px 6px; border: 1px solid var(--border-strong); border-radius: 5px; color: var(--text-2); }
.none { margin: 0; padding: 14px 18px; font-size: 0.875rem; color: var(--muted); }
.foot { margin: 0; padding: 8px 18px; border-top: 1px solid var(--border); font-size: 0.75rem; color: var(--muted); }
</style>
