<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { newChart } from '../charts/builder'
import type { Dataset } from '../data/dataset'
import type { Project } from '../projects'
import { newTable } from '../tables/table'
import ChartEditor from './ChartEditor.vue'
import TableEditor from './TableEditor.vue'
import StatsPanel from './StatsPanel.vue'

const props = defineProps<{ project: Project; dataset: Dataset }>()
const { t } = useI18n()

const charts = computed(() => (props.project.charts ?? []).filter((c) => c.datasetId === props.dataset.id))
const current = computed(() => charts.value.find((c) => c.id === props.dataset.currentOutput))
const tables = computed(() => (props.project.tables ?? []).filter((x) => x.datasetId === props.dataset.id))
const currentTable = computed(() => tables.value.find((x) => x.id === props.dataset.currentOutput))
const tableNumber = computed(() => (props.project.tables ?? []).findIndex((x) => x.id === currentTable.value?.id) + 1)

function addTable() {
  const table = newTable(props.dataset, props.dataset.groups.length ? 'means' : 'data', t('table.defaultName', { n: (props.project.tables?.length ?? 0) + 1 }))
  ;(props.project.tables ??= []).push(table)
  props.dataset.currentOutput = table.id
}
function removeTable(id: string) {
  props.project.tables = (props.project.tables ?? []).filter((x) => x.id !== id)
  props.dataset.currentOutput = 'stats'
}

function add() {
  const chart = newChart(props.dataset, 'scatter', t('chart.defaultName', { n: (props.project.charts?.length ?? 0) + 1 }))
  ;(props.project.charts ??= []).push(chart)
  props.dataset.currentOutput = chart.id
}
function remove(id: string) {
  props.project.charts = (props.project.charts ?? []).filter((c) => c.id !== id)
  props.dataset.currentOutput = 'stats'
}
</script>

<template>
  <section class="output" :aria-label="$t('output.label', { name: dataset.name })">
    <div role="tablist" :aria-label="$t('output.label', { name: dataset.name })" class="otabs">
      <button role="tab" class="otab" :aria-selected="!current && !currentTable" @click="dataset.currentOutput = 'stats'">{{ $t('output.stats') }}</button>
      <button v-for="c in charts" :key="c.id" role="tab" class="otab" :aria-selected="current?.id === c.id" @click="dataset.currentOutput = c.id">{{ c.name }}</button>
      <button v-for="x in tables" :key="x.id" role="tab" class="otab" :aria-selected="currentTable?.id === x.id" @click="dataset.currentOutput = x.id">{{ x.name }}</button>
      <button class="otab add" @click="add">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
        {{ $t('output.newChart') }}
      </button>
      <button class="otab add" @click="addTable">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
        {{ $t('output.newTable') }}
      </button>
    </div>
    <div class="body">
      <TableEditor v-if="currentTable" :key="currentTable.id" :dataset="dataset" :table="currentTable" :number="tableNumber" @remove="removeTable(currentTable.id)" />
      <ChartEditor v-else-if="current" :key="current.id" :dataset="dataset" :chart="current" @remove="remove(current.id)" />
      <StatsPanel v-else :dataset="dataset" />
    </div>
  </section>
</template>

<style scoped>
.output { flex: 2 1 420px; min-width: 0; display: flex; flex-direction: column; background: #FCFCFD; }
.otabs { display: flex; align-items: center; gap: 2px; padding: 0 16px; border-bottom: 1px solid var(--border); background: #FFFFFF; flex-wrap: wrap; }
.otab { display: flex; align-items: center; gap: 6px; height: 40px; padding: 0 14px; border: 0; background: none; font-size: 13px; color: var(--muted); }
.otab:hover { color: var(--text); }
.otab[aria-selected="true"] { color: var(--text); font-weight: 600; box-shadow: inset 0 -2px 0 var(--accent); }
.otab.add { color: var(--accent); font-weight: 600; }
.body { padding: 16px 24px 24px; overflow: auto; }
</style>
