<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { type ChartType, newChart } from '../charts/builder'
import { newFigure } from '../charts/figure'
import { store } from '../store'
import type { Dataset } from '../data/dataset'
import DatasetView from './DatasetView.vue'
import FigureEditor from './FigureEditor.vue'
import ImportView from './ImportView.vue'
import OutputPane from './OutputPane.vue'

const { t } = useI18n()
const project = computed(() => store.current.value!)
const adding = ref(project.value.datasets.length === 0)
const renamingId = ref<string | null>(null)
const renameValue = ref('')

const current = computed(() => project.value.datasets.find((d) => d.id === project.value.currentDatasetId) ?? project.value.datasets[0])

const figure = computed(() => (adding.value ? undefined : (project.value.figures ?? []).find((f) => f.id === project.value.currentFigureId)))

function openFigure(id: string) {
  project.value.currentFigureId = id
  adding.value = false
}
function addFigure() {
  // Begin met de grafieken van de open dataset, als die er zijn.
  const panels = (project.value.charts ?? []).filter((c) => c.datasetId === current.value?.id).map((c) => c.id).slice(0, 2)
  const f = newFigure(t('figure.defaultName', { n: (project.value.figures?.length ?? 0) + 1 }), panels)
  ;(project.value.figures ??= []).push(f)
  openFigure(f.id)
}
function removeFigure(id: string) {
  project.value.figures = (project.value.figures ?? []).filter((f) => f.id !== id)
  project.value.currentFigureId = null
}

const vFocus = { mounted: (el: HTMLInputElement) => (el.focus(), el.select()) }

function select(id: string) {
  project.value.currentDatasetId = id
  project.value.currentFigureId = null
  adding.value = false
}
function add(ds: Dataset, chartType?: ChartType) {
  project.value.datasets.push(ds)
  if (chartType) {
    // Een sjabloon begint meteen met de passende grafiek.
    const chart = newChart(ds, chartType, t('chart.defaultName', { n: (project.value.charts?.length ?? 0) + 1 }))
    ;(project.value.charts ??= []).push(chart)
    ds.currentOutput = chart.id
  }
  select(ds.id)
}
function cancelAdd() {
  adding.value = false
}
function startRename(ds: Dataset) {
  renamingId.value = ds.id
  renameValue.value = ds.name
}
function saveRename(ds: Dataset) {
  if (renameValue.value.trim()) ds.name = renameValue.value.trim()
  renamingId.value = null
}
function remove(ds: Dataset) {
  project.value.datasets = project.value.datasets.filter((d) => d.id !== ds.id)
  project.value.charts = (project.value.charts ?? []).filter((c) => c.datasetId !== ds.id)
  project.value.tables = (project.value.tables ?? []).filter((x) => x.datasetId !== ds.id)
  project.value.tests = (project.value.tests ?? []).filter((x) => x.datasetId !== ds.id)
  project.value.currentDatasetId = project.value.datasets[0]?.id ?? null
  if (!project.value.datasets.length) adding.value = true
}
</script>

<template>
  <nav :aria-label="$t('workspace.datasets')" class="tabs">
    <template v-for="ds in project.datasets" :key="ds.id">
      <form v-if="renamingId === ds.id" class="tab active" @submit.prevent="saveRename(ds)">
        <label>
          <span class="sr-only">{{ $t('workspace.renameDataset') }}</span>
          <input v-model="renameValue" v-focus class="tab-input" @blur="saveRename(ds)" @keydown.esc="renamingId = null" />
        </label>
      </form>
      <button
        v-else
        class="tab"
        :class="{ active: !adding && !figure && current?.id === ds.id }"
        :aria-current="!adding && !figure && current?.id === ds.id ? 'page' : undefined"
        @click="select(ds.id)"
        @dblclick="startRename(ds)"
      >
        {{ ds.name }}
      </button>
    </template>
    <span v-if="adding" class="tab active new"><span class="dot" />{{ $t('import.title') }}</span>
    <button v-else class="add" :aria-label="$t('workspace.add')" :title="$t('workspace.add')" @click="adding = true">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
    </button>
    <span class="spacer" />
    <button
      v-for="f in project.figures ?? []"
      :key="f.id"
      class="tab fig"
      :class="{ active: figure?.id === f.id }"
      :aria-current="figure?.id === f.id ? 'page' : undefined"
      @click="openFigure(f.id)"
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="3" width="8" height="8" rx="1" /><rect x="13" y="3" width="8" height="8" rx="1" /><rect x="3" y="13" width="8" height="8" rx="1" /><rect x="13" y="13" width="8" height="8" rx="1" /></svg>
      {{ f.name }}
    </button>
    <button v-if="project.datasets.length" class="add-fig" :title="$t('figure.newHint')" @click="addFigure">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
      {{ $t('figure.new') }}
    </button>
  </nav>

  <FigureEditor v-if="figure" :key="figure.id" :project="project" :figure="figure" @remove="removeFigure(figure.id)" />
  <ImportView v-else-if="adding" :project="project" :can-cancel="project.datasets.length > 0" @create="add" @cancel="cancelAdd" />
  <div v-else-if="current" class="sheet">
    <DatasetView :key="current.id" :dataset="current" @rename="startRename(current)" @remove="remove(current)" />
    <OutputPane :key="current.id" :project="project" :dataset="current" />
  </div>
</template>

<style scoped>
.tabs { display: flex; align-items: flex-end; gap: 4px; padding: 0 20px; border-bottom: 1px solid var(--border); background: var(--subtle); flex: none; min-height: 44px; }
.tab { display: flex; align-items: center; gap: 8px; height: 44px; padding: 0 16px; border: 1px solid transparent; border-bottom: 0; background: none; color: var(--muted); font-size: 14px; white-space: nowrap; border-radius: 8px 8px 0 0; box-sizing: border-box; }
.tab:hover:not(.active) { color: var(--text); }
.tab.active { color: var(--text); font-weight: 600; background: #FFFFFF; border-color: var(--border); margin-bottom: -1px; height: 45px; }
.tab.new { color: var(--accent-dark); }
.dot { width: 8px; height: 8px; border-radius: 50%; background: var(--accent); }
.tab-input { height: 30px; width: 180px; border: 1px solid var(--accent); border-radius: 6px; padding: 0 8px; font-size: 14px; font-weight: 600; }
.add { width: 32px; height: 32px; margin: 0 0 6px 4px; border: 0; border-radius: 8px; background: none; color: var(--text-2); display: flex; align-items: center; justify-content: center; flex: none; }
.add:hover { background: var(--border); }
.spacer { flex: 1; }
.tab.fig svg { color: var(--accent); }
.add-fig { display: flex; align-items: center; gap: 6px; height: 32px; margin: 0 0 6px 4px; padding: 0 10px; border: 0; border-radius: 8px; background: none; color: var(--accent); font-size: 13px; font-weight: 600; flex: none; }
.add-fig:hover { background: var(--accent-light); }
.sheet { flex: 1; display: flex; flex-wrap: wrap; min-height: 0; }
</style>
