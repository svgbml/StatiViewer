<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { openProjectFile } from '../share/open'
import { store } from '../store'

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

function reset() {
  renamingId.value = null
  removingId.value = null
  creating.value = false
  newName.value = ''
  fileError.value = ''
}
function toggle() {
  open.value = !open.value
  reset()
}
function close() {
  open.value = false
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
    <button class="trigger" :class="{ open }" :aria-expanded="open" aria-controls="projmenu" @click="toggle">
      {{ store.current.value?.name }}
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
        <path :d="open ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6'" />
      </svg>
    </button>

    <div v-if="open" id="projmenu" role="dialog" :aria-label="$t('projects.menu')" class="menu">
      <div class="menu-head">
        <span class="count">{{ $t('projects.heading', { n: store.state.projects.length }) }}</span>
        <span>{{ $t('projects.localOnly') }}</span>
      </div>

      <template v-for="p in store.state.projects" :key="p.id">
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

        <div v-else class="row" :class="{ current: p.id === store.state.currentId }">
          <button class="open" :aria-current="p.id === store.state.currentId ? 'true' : undefined" @click="openProject(p.id)">
            <span class="av">{{ p.name.charAt(0).toUpperCase() }}</span>
            <span class="text">
              <span class="name">{{ p.name }}</span>
              <span class="meta">{{ $t('projects.datasets', p.datasets.length) }} · {{ changed(p.updatedAt) }}</span>
            </span>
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
      <input ref="fileInput" type="file" accept=".stativiewer,application/json" class="sr-only" tabindex="-1" aria-hidden="true" @change="onFile" />
      <p v-if="fileError" class="file-error" role="alert">{{ fileError }}</p>
    </div>
  </div>
</template>

<style scoped>
.wrap { position: relative; }
.trigger { display: flex; align-items: center; gap: 8px; height: 36px; max-width: 320px; padding: 0 12px; border: 1px solid var(--border); border-radius: 8px; background: #FFFFFF; font-size: 14px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.trigger.open { border-color: var(--accent); background: var(--accent-light); box-shadow: 0 0 0 3px var(--accent-ring); }
.menu { position: absolute; top: calc(100% + 8px); left: 0; z-index: 10; width: 400px; background: #FFFFFF; border: 1px solid var(--border); border-radius: 14px; box-shadow: 0 20px 48px rgba(17, 24, 39, .16); padding: 8px; box-sizing: border-box; display: flex; flex-direction: column; gap: 2px; }
.menu-head { display: flex; justify-content: space-between; padding: 8px 12px 6px; font-size: 12px; color: var(--muted); }
.count { font-weight: 600; }
.row { display: flex; align-items: center; gap: 8px; padding: 6px 8px; border-radius: 10px; }
.row.current { background: var(--accent-light); }
.row:not(.current):not(.removing):hover { background: var(--subtle); }
.row.removing { flex-direction: column; align-items: stretch; gap: 10px; padding: 10px 12px; background: var(--danger-light); }
.row-main { display: flex; align-items: center; gap: 12px; }
.open { flex: 1; min-width: 0; display: flex; align-items: center; gap: 12px; padding: 4px; border: 0; background: none; border-radius: 8px; text-align: left; }
.av { width: 36px; height: 36px; border-radius: 9px; display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 14px; flex: none; background: #F3F4F6; color: var(--text-2); }
.current .av { background: var(--accent-ring); color: var(--accent-dark); }
.av.danger { background: #FEE2E2; color: #991B1B; }
.text { display: flex; flex-direction: column; min-width: 0; }
.name { font-size: 14px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.meta { font-size: 12px; color: var(--muted); }
.danger-text { color: #7F1D1D; }
.grow { flex: 1; min-width: 0; }
.input.small { width: 100%; height: 36px; border-radius: 8px; padding: 0 10px; font-size: 14px; }
.ib { width: 32px; height: 32px; flex: none; border: 0; background: none; border-radius: 8px; display: flex; align-items: center; justify-content: center; }
.ib:hover:not(:disabled) { background: var(--border); }
.ib:disabled { opacity: .4; }
.actions { display: flex; justify-content: flex-end; gap: 6px; }
.btn { height: 34px; padding: 0 12px; border: 1px solid var(--border); border-radius: 8px; background: #FFFFFF; font-size: 13px; }
.btn-danger { border: 0; background: var(--danger); color: #FFFFFF; font-weight: 600; }
.btn-accent { height: 36px; border: 0; background: var(--accent); color: #FFFFFF; font-weight: 600; }
.btn-accent:disabled { opacity: .5; }
.sep { height: 1px; background: #F3F4F6; margin: 4px 8px; }
.new { display: flex; align-items: center; gap: 10px; height: 44px; padding: 0 12px; border: 0; background: none; border-radius: 10px; font-size: 14px; font-weight: 600; color: var(--accent); text-align: left; }
.new:hover { background: var(--accent-light); }
.file-error { margin: 4px 12px 8px; font-size: 12px; color: #7F1D1D; }
</style>
