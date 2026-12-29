<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { openProjectFile } from '../share/open'
import { store } from '../store'
import { TRASH_DAYS } from '../projects'
import { type Version, deleteVersions, listVersions, recordVersion, versionProject } from '../versions'
import { type Change, diffProjects } from '../workflow'
import { parseProject, serializeProject } from '../share/projectFile'

const { t, locale } = useI18n()
const open = ref(false)
const root = ref<HTMLElement>()
const renamingId = ref<string | null>(null)
const renameValue = ref('')
const removingId = ref<string | null>(null)
const creating = ref(false)
const newName = ref('')
const fileError = ref('')

const vFocus = { mounted: (el: HTMLElement) => el.focus() }

// ---- Labels, versies en prullenbak (v0.36.0) ----
const view = ref<'list' | 'versions' | 'trash'>('list')
const labelFilter = ref<string | null>(null)
const labelingId = ref<string | null>(null)
const labelValue = ref('')
const allLabels = computed(() => [...new Set(store.state.projects.flatMap((p) => p.labels ?? []))].sort((a, b) => a.localeCompare(b)))
const shown = computed(() => store.state.projects.filter((p) => !labelFilter.value || (p.labels ?? []).includes(labelFilter.value)))
function startLabels(id: string, labels: string[] | undefined) {
  reset()
  labelingId.value = id
  labelValue.value = (labels ?? []).join(', ')
}
function saveLabels() {
  if (labelingId.value) store.setLabels(labelingId.value, labelValue.value.split(','))
  if (labelFilter.value && !allLabels.value.includes(labelFilter.value)) labelFilter.value = null
  labelingId.value = null
}

const versionsOf = ref<string | null>(null)
const versions = ref<Version[]>([])
const versionName = ref('')
const versionMsg = ref('')
const restoringAt = ref<number | null>(null)
const versionsProject = computed(() => store.state.projects.find((p) => p.id === versionsOf.value))
async function showVersions(id: string) {
  reset()
  versionsOf.value = id
  view.value = 'versions'
  versions.value = await listVersions(id)
}
async function saveVersion() {
  const p = versionsProject.value
  if (!p) return
  await store.flush()
  const saved = await recordVersion(p, { force: true, label: versionName.value.trim() || undefined })
  versionMsg.value = saved ? t('projects.versionSaved') : t('projects.versionSame')
  versionName.value = ''
  versions.value = await listVersions(p.id)
}
const when = (ts: number) => new Date(ts).toLocaleString(locale.value, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
async function restoreVersion(at: number) {
  const p = versionsProject.value
  if (!p) return
  try {
    const content = await versionProject(p.id, at)
    if (!content) return
    await store.flush()
    await recordVersion(p, { force: true, label: t('projects.beforeRestore') })
    store.replace(p.id, content)
    store.open(p.id)
    versionMsg.value = t('projects.versionRestored', { date: when(at) })
    versions.value = await listVersions(p.id)
  } catch {
    versionMsg.value = t('projects.versionBroken')
  }
  restoringAt.value = null
}
/** Een versie naast de huidige stand leggen: wat is er sindsdien veranderd (v0.55.0)? */
const comparing = ref<{ at: number; changes: Change[] } | null>(null)
async function compareVersion(at: number) {
  const p = versionsProject.value
  if (!p) return
  if (comparing.value?.at === at) return void (comparing.value = null)
  try {
    const old = await versionProject(p.id, at)
    // De huidige stand gaat door dezelfde controle als de versie, zodat alleen echte verschillen tellen.
    if (old) comparing.value = { at, changes: diffProjects(old, parseProject(serializeProject(p))) }
  } catch {
    versionMsg.value = t('projects.versionBroken')
  }
}
function changeText(c: Change) {
  switch (c.kind) {
    case 'datasetAdded':
    case 'datasetRemoved':
      return t(`projects.diff.${c.kind}`, { name: c.name })
    case 'datasetRenamed':
      return t('projects.diff.datasetRenamed', { from: c.from, to: c.to })
    case 'cells':
      return t('projects.diff.cells', { dataset: c.dataset, n: c.changed }, c.changed) + (c.examples.length ? ` (${c.examples.map((e) => `${e.column} ${e.row}: ${e.from || '∅'} → ${e.to || '∅'}`).join('; ')}${c.changed > c.examples.length ? '; …' : ''})` : '')
    case 'rows':
      return t('projects.diff.rows', { dataset: c.dataset, from: c.from, to: c.to })
    case 'columnAdded':
    case 'columnRemoved':
      return t(`projects.diff.${c.kind}`, { dataset: c.dataset, name: c.name })
    default:
      return t(`projects.diff.${c.kind}`, { type: t(`projects.diff.types.${c.type}`), name: c.name })
  }
}

async function copyVersion(at: number) {
  const p = versionsProject.value
  if (!p) return
  try {
    const content = await versionProject(p.id, at)
    if (!content) return
    store.add({ ...content, name: t('projects.copySuffix', { name: p.name, date: when(at) }) })
    close()
  } catch {
    versionMsg.value = t('projects.versionBroken')
  }
}

const purgingId = ref<string | null>(null)
function daysLeft(removedAt: number) {
  return Math.max(1, Math.ceil((removedAt + TRASH_DAYS * 86_400_000 - Date.now()) / 86_400_000))
}
function restoreTrashed(id: string) {
  store.restore(id)
  close()
}
async function purge(id: string) {
  store.purge(id)
  purgingId.value = null
  await deleteVersions(id)
}

function reset() {
  labelingId.value = null
  versionMsg.value = ''
  restoringAt.value = null
  purgingId.value = null
  renamingId.value = null
  removingId.value = null
  creating.value = false
  newName.value = ''
  fileError.value = ''
}
function toggle() {
  open.value = !open.value
  view.value = 'list'
  reset()
}
function close() {
  open.value = false
  view.value = 'list'
  reset()
}
function openProject(id: string) {
  store.open(id)
  close()
}
function startRename(id: string, name: string) {
  reset()
  renamingId.value = id
  renameValue.value = name
}
function saveRename() {
  if (renamingId.value && renameValue.value.trim()) store.rename(renamingId.value, renameValue.value)
  renamingId.value = null
}
function startRemove(id: string) {
  reset()
  removingId.value = id
}
function confirmRemove(id: string) {
  store.remove(id)
  removingId.value = null
  if (!store.current.value) close()
}
function startCreate() {
  reset()
  creating.value = true
}
function create() {
  if (!newName.value.trim()) return
  store.create(newName.value)
  close()
}
const fileInput = ref<HTMLInputElement>()
async function onFile(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  const error = await openProjectFile(file)
  fileError.value = error ? t(`share.errors.${error}`) : ''
  if (!error) close()
}
function changed(ts: number) {
  return t('projects.changed', { date: new Date(ts).toLocaleDateString(locale.value, { day: 'numeric', month: 'short', year: 'numeric' }) })
}

function onPointerDown(e: PointerEvent) {
  if (open.value && root.value && !root.value.contains(e.target as Node)) close()
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && open.value) close()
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
    <button class="trigger" data-tour="projects" :class="{ open }" :aria-expanded="open" aria-controls="projmenu" @click="toggle">
      {{ store.current.value?.name }}
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
        <path :d="open ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6'" />
      </svg>
    </button>

    <div v-if="open" id="projmenu" role="dialog" :aria-label="$t('projects.menu')" class="menu">
      <template v-if="view === 'versions' && versionsProject">
        <div class="menu-head">
          <button class="back" @click="view = 'list'">← {{ $t('projects.back') }}</button>
          <span class="count">{{ $t('projects.versionsTitle', { name: versionsProject.name }) }}</span>
        </div>
        <p class="hint">{{ $t('projects.versionsHint') }}</p>
        <form class="row" @submit.prevent="saveVersion">
          <label class="grow">
            <span class="sr-only">{{ $t('projects.versionName') }}</span>
            <input v-model="versionName" class="input small" type="text" maxlength="80" :placeholder="$t('projects.versionName')" />
          </label>
          <button class="btn btn-accent" type="submit">{{ $t('projects.saveVersion') }}</button>
        </form>
        <p v-if="versionMsg" class="hint ok" role="status">{{ versionMsg }}</p>
        <p v-if="!versions.length" class="hint">{{ $t('projects.noVersions') }}</p>
        <ul class="vlist">
          <li v-for="v in versions" :key="v.at" class="row version">
            <div class="text grow">
              <span class="name">{{ v.label || when(v.at) }}</span>
              <span class="meta">{{ v.label ? when(v.at) + ' · ' : '' }}{{ $t('projects.versionDatasets', v.datasets) }}</span>
            </div>
            <template v-if="restoringAt === v.at">
              <span class="sr-only">{{ $t('projects.restoreConfirm') }}</span>
              <button class="btn" @click="restoringAt = null">{{ $t('projects.cancel') }}</button>
              <button class="btn btn-accent" @click="restoreVersion(v.at)">{{ $t('projects.restoreVersion') }}</button>
            </template>
            <template v-else>
              <button class="btn" @click="restoringAt = v.at">{{ $t('projects.restoreVersion') }}</button>
              <button class="btn" @click="copyVersion(v.at)">{{ $t('projects.copyVersion') }}</button>
              <button class="btn" :aria-expanded="comparing?.at === v.at" @click="compareVersion(v.at)">{{ $t('projects.compareVersion') }}</button>
            </template>
            <div v-if="comparing?.at === v.at" class="diff" role="region" :aria-label="$t('projects.compareTitle')">
              <p class="hint">{{ comparing.changes.length ? $t('projects.compareTitle') : $t('projects.diff.none') }}</p>
              <ul>
                <li v-for="(c, i) in comparing.changes.slice(0, 40)" :key="i">{{ changeText(c) }}</li>
              </ul>
            </div>
          </li>
        </ul>
        <p v-if="restoringAt !== null" class="hint warn" role="alert">{{ $t('projects.restoreConfirm') }}</p>
      </template>

      <template v-else-if="view === 'trash'">
        <div class="menu-head">
          <button class="back" @click="view = 'list'">← {{ $t('projects.back') }}</button>
          <span class="count">{{ $t('projects.trashTitle') }}</span>
        </div>
        <p class="hint">{{ $t('projects.trashHint') }}</p>
        <p v-if="!store.state.trash.length" class="hint">{{ $t('projects.trashEmpty') }}</p>
        <div v-for="x in store.state.trash" :key="x.project.id + x.removedAt" class="row version">
          <div class="text grow">
            <span class="name">{{ x.project.name }}</span>
            <span class="meta">{{ $t('projects.datasets', x.project.datasets.length) }} · {{ $t('projects.daysLeft', daysLeft(x.removedAt)) }}</span>
          </div>
          <template v-if="purgingId === x.project.id">
            <button class="btn" @click="purgingId = null">{{ $t('projects.cancel') }}</button>
            <button class="btn btn-danger" @click="purge(x.project.id)">{{ $t('projects.confirm') }}</button>
          </template>
          <template v-else>
            <button class="btn btn-accent" @click="restoreTrashed(x.project.id)">{{ $t('projects.restore') }}</button>
            <button class="ib" :aria-label="$t('projects.purge', { name: x.project.name })" @click="purgingId = x.project.id">×</button>
          </template>
        </div>
        <p v-if="purgingId" class="hint warn" role="alert">{{ $t('projects.purgeConfirm') }}</p>
      </template>

      <template v-else>
      <div class="menu-head">
        <span class="count">{{ $t('projects.heading', { n: store.state.projects.length }) }}</span>
        <span>{{ $t('projects.localOnly') }}</span>
      </div>
      <div v-if="allLabels.length" class="filters" role="group" :aria-label="$t('projects.filter')">
        <button class="chip" :aria-pressed="labelFilter === null" @click="labelFilter = null">{{ $t('projects.allLabels') }}</button>
        <button v-for="l in allLabels" :key="l" class="chip" :aria-pressed="labelFilter === l" @click="labelFilter = labelFilter === l ? null : l">{{ l }}</button>
      </div>

      <template v-for="p in shown" :key="p.id">
        <div v-if="removingId === p.id" class="row removing">
          <div class="row-main">
            <span class="av danger">{{ p.name.charAt(0).toUpperCase() }}</span>
            <div class="text">
              <span class="name">{{ $t('projects.confirmRemove', { name: p.name }) }}</span>
              <span class="meta danger-text">{{ $t('projects.removeWarning') }}</span>
            </div>
          </div>
          <div class="actions">
            <button v-focus class="btn" @click="removingId = null">{{ $t('projects.cancel') }}</button>
            <button class="btn btn-danger" @click="confirmRemove(p.id)">{{ $t('projects.confirm') }}</button>
          </div>
        </div>

        <form v-else-if="renamingId === p.id" class="row" @submit.prevent="saveRename" @keydown.esc.stop="renamingId = null">
          <span class="av">{{ p.name.charAt(0).toUpperCase() }}</span>
          <label class="grow">
            <span class="sr-only">{{ $t('projects.newName') }}</span>
            <input v-model="renameValue" v-focus class="input small" type="text" />
          </label>
          <button class="ib" type="submit" :aria-label="$t('projects.saveName')" :disabled="!renameValue.trim()">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#0F766E" stroke-width="2.4" aria-hidden="true"><path d="M5 12l5 5 9-10" /></svg>
          </button>
        </form>

        <form v-else-if="labelingId === p.id" class="row" @submit.prevent="saveLabels" @keydown.esc.stop="labelingId = null">
          <span class="av">{{ p.name.charAt(0).toUpperCase() }}</span>
          <label class="grow">
            <span class="sr-only">{{ $t('projects.labels', { name: p.name }) }}</span>
            <input v-model="labelValue" v-focus class="input small" type="text" :placeholder="$t('projects.labelsPlaceholder')" />
          </label>
          <button class="ib" type="submit" :aria-label="$t('projects.saveLabels')">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#0F766E" stroke-width="2.4" aria-hidden="true"><path d="M5 12l5 5 9-10" /></svg>
          </button>
        </form>

        <div v-else class="row" :class="{ current: p.id === store.state.currentId }">
          <button class="open" :aria-current="p.id === store.state.currentId ? 'true' : undefined" @click="openProject(p.id)">
            <span class="av">{{ p.name.charAt(0).toUpperCase() }}</span>
            <span class="text">
              <span class="name">{{ p.name }}</span>
              <span class="meta">{{ $t('projects.datasets', p.datasets.length) }} · {{ changed(p.updatedAt) }}</span>
              <span v-if="p.labels?.length" class="labels"><span v-for="l in p.labels" :key="l" class="label">{{ l }}</span></span>
            </span>
          </button>
          <button class="ib" :aria-label="$t('projects.labels', { name: p.name })" @click="startLabels(p.id, p.labels)">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#374151" stroke-width="1.8" aria-hidden="true"><path d="M3 12V4h8l10 10-8 8z" /><circle cx="7.5" cy="8.5" r="1.5" /></svg>
          </button>
          <button class="ib" :aria-label="$t('projects.versions', { name: p.name })" @click="showVersions(p.id)">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#374151" stroke-width="1.8" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 3" /></svg>
          </button>
          <button class="ib" :aria-label="$t('projects.rename', { name: p.name })" @click="startRename(p.id, p.name)">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#374151" stroke-width="1.8" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z" /></svg>
          </button>
          <button class="ib" :aria-label="$t('projects.remove', { name: p.name })" @click="startRemove(p.id)">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#374151" stroke-width="1.8" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>
          </button>
        </div>
      </template>

      <div class="sep" />
      <form v-if="creating" class="row" @submit.prevent="create" @keydown.esc.stop="creating = false">
        <label class="grow">
          <span class="sr-only">{{ $t('projects.newProjectName') }}</span>
          <input v-model="newName" v-focus class="input small" type="text" :placeholder="$t('projects.newProjectName')" />
        </label>
        <button class="btn btn-accent" type="submit" :disabled="!newName.trim()">{{ $t('projects.make') }}</button>
      </form>
      <button v-else class="new" @click="startCreate">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
        {{ $t('projects.new') }}
      </button>
      <button class="new" @click="fileInput?.click()">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 20h16M12 4v12M7 11l5 5 5-5" /></svg>
        {{ $t('share.openFile') }}
      </button>
      <button class="new quiet" @click="(reset(), (view = 'trash'))">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 7h16M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>
        {{ $t('projects.trash', { n: store.state.trash.length }) }}
      </button>
      </template>
      <input ref="fileInput" type="file" accept=".stativiewer,application/json" class="sr-only" tabindex="-1" aria-hidden="true" @change="onFile" />
      <p v-if="fileError" class="file-error" role="alert">{{ fileError }}</p>
    </div>
  </div>
</template>

<style scoped>
.wrap { position: relative; }
.trigger { display: flex; align-items: center; gap: 8px; height: 36px; max-width: 320px; padding: 0 12px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); font-size: 0.875rem; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.trigger.open { border-color: var(--accent); background: var(--accent-light); box-shadow: 0 0 0 3px var(--accent-ring); }
.menu { position: absolute; top: calc(100% + 8px); left: 0; z-index: 10; width: 440px; max-height: calc(100vh - 80px); overflow-y: auto; background: var(--surface); border: 1px solid var(--border); border-radius: 14px; box-shadow: 0 20px 48px rgba(17, 24, 39, .16); padding: 8px; box-sizing: border-box; display: flex; flex-direction: column; gap: 2px; }
.menu-head { display: flex; justify-content: space-between; padding: 8px 12px 6px; font-size: 0.75rem; color: var(--muted); }
.count { font-weight: 600; }
.row { display: flex; align-items: center; gap: 8px; padding: 6px 8px; border-radius: 10px; }
.row.current { background: var(--accent-light); }
.row:not(.current):not(.removing):hover { background: var(--subtle); }
.row.removing { flex-direction: column; align-items: stretch; gap: 10px; padding: 10px 12px; background: var(--danger-light); }
.row-main { display: flex; align-items: center; gap: 12px; }
.open { flex: 1; min-width: 0; display: flex; align-items: center; gap: 12px; padding: 4px; border: 0; background: none; border-radius: 8px; text-align: left; }
.av { width: 36px; height: 36px; border-radius: 9px; display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 0.875rem; flex: none; background: var(--subtle-2); color: var(--text-2); }
.current .av { background: var(--accent-ring); color: var(--accent-dark); }
.av.danger { background: var(--mark-red); color: var(--danger-text); }
.text { display: flex; flex-direction: column; min-width: 0; }
.name { font-size: 0.875rem; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.meta { font-size: 0.75rem; color: var(--muted); }
.danger-text { color: var(--danger-text); }
.grow { flex: 1; min-width: 0; }
.input.small { width: 100%; height: 36px; border-radius: 8px; padding: 0 10px; font-size: 0.875rem; }
.ib { width: 32px; height: 32px; flex: none; border: 0; background: none; border-radius: 8px; display: flex; align-items: center; justify-content: center; }
.ib:hover:not(:disabled) { background: var(--border); }
.ib:disabled { opacity: .4; }
.actions { display: flex; justify-content: flex-end; gap: 6px; }
.btn { height: 34px; padding: 0 12px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); font-size: 0.8125rem; }
.btn-danger { border: 0; background: var(--danger); color: var(--on-danger); font-weight: 600; }
.btn-accent { height: 36px; border: 0; background: var(--accent); color: var(--on-accent); font-weight: 600; }
.btn-accent:disabled { opacity: .5; }
.sep { height: 1px; background: var(--subtle-2); margin: 4px 8px; }
.new { display: flex; align-items: center; gap: 10px; height: 44px; padding: 0 12px; border: 0; background: none; border-radius: 10px; font-size: 0.875rem; font-weight: 600; color: var(--accent); text-align: left; }
.new:hover { background: var(--accent-light); }
.back { border: 0; background: none; padding: 0; font-size: 0.75rem; color: var(--accent-dark); font-weight: 600; }
.hint { margin: 2px 12px 6px; font-size: 0.75rem; line-height: 1.45; color: var(--muted); }
.hint.ok { color: var(--accent-dark); }
.hint.warn { color: var(--danger-text); }
.vlist { list-style: none; margin: 0; padding: 0; max-height: 50vh; overflow-y: auto; }
.version { flex-wrap: wrap; }
.diff { flex-basis: 100%; margin: 4px 0 2px; padding: 6px 0; border-top: 1px dashed var(--border); }
.diff .hint { margin: 0 0 4px; }
.diff ul { margin: 0; padding-left: 18px; font-size: 0.75rem; line-height: 1.5; color: var(--text-2); }
.row.version { gap: 6px; }
.filters { display: flex; flex-wrap: wrap; gap: 4px; padding: 0 8px 6px; }
.chip { height: 26px; padding: 0 10px; border: 1px solid var(--border); border-radius: 13px; background: var(--surface); font-size: 0.75rem; color: var(--text-2); }
.chip[aria-pressed="true"] { border-color: var(--accent); background: var(--accent-light); color: var(--accent-dark); font-weight: 600; }
.labels { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 3px; }
.label { padding: 1px 7px; border-radius: 9px; background: var(--subtle-2); font-size: 0.6875rem; color: var(--text-2); }
.new.quiet { color: var(--text-2); font-weight: 500; }
.file-error { margin: 4px 12px 8px; font-size: 0.75rem; color: var(--danger-text); }
@media (max-width: 640px) { .wrap { position: static; } .menu { left: 8px; right: 8px; width: auto; } }
</style>
