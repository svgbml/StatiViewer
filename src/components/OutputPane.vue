<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { Dataset } from '../data/dataset'
import { calcView } from '../data/checks'
import type { Project } from '../projects'
import { addChart, addTable as addTableTo, addTest as addTestTo } from '../outputs'
import ChartEditor from './ChartEditor.vue'
import TableEditor from './TableEditor.vue'
import TestEditor from './TestEditor.vue'
import StatsPanel from './StatsPanel.vue'
import AskBar from './AskBar.vue'

const props = defineProps<{ project: Project; dataset: Dataset }>()
const { t } = useI18n()
/** Wat de uitvoer ziet: cellen als `<0,05` met de gekozen rekenwaarde (ADR 0032). */
const calc = computed(() => calcView(props.dataset))

const charts = computed(() => (props.project.charts ?? []).filter((c) => c.datasetId === props.dataset.id))
const current = computed(() => charts.value.find((c) => c.id === props.dataset.currentOutput))
const tables = computed(() => (props.project.tables ?? []).filter((x) => x.datasetId === props.dataset.id))
const currentTable = computed(() => tables.value.find((x) => x.id === props.dataset.currentOutput))

const addTable = () => addTableTo(props.project, props.dataset, t)
const tests = computed(() => (props.project.tests ?? []).filter((x) => x.datasetId === props.dataset.id))
const currentTest = computed(() => tests.value.find((x) => x.id === props.dataset.currentOutput))
const addTest = () => addTestTo(props.project, props.dataset, t)
function removeTest(id: string) {
  props.project.tests = (props.project.tests ?? []).filter((x) => x.id !== id)
  props.dataset.currentOutput = 'stats'
}
function removeTable(id: string) {
  props.project.tables = (props.project.tables ?? []).filter((x) => x.id !== id)
  props.dataset.currentOutput = 'stats'
}

const add = () => addChart(props.project, props.dataset, t)
function remove(id: string) {
  props.project.charts = (props.project.charts ?? []).filter((c) => c.id !== id)
  props.dataset.currentOutput = 'stats'
}
</script>

<template>
  <section class="output" :aria-label="$t('output.label', { name: dataset.name })">
    <AskBar :project="project" :dataset="dataset" />
    <div class="otabs" data-tour="outputs">
      <div role="tablist" :aria-label="$t('output.label', { name: dataset.name })" class="tabset">
      <button role="tab" class="otab" :aria-selected="!current && !currentTable && !currentTest" @click="dataset.currentOutput = 'stats'">{{ $t('output.stats') }}</button>
      <button v-for="c in charts" :key="c.id" role="tab" class="otab" :aria-selected="current?.id === c.id" @click="dataset.currentOutput = c.id">{{ c.name }}</button>
      <button v-for="x in tables" :key="x.id" role="tab" class="otab" :aria-selected="currentTable?.id === x.id" @click="dataset.currentOutput = x.id">{{ x.name }}</button>
      <button v-for="x in tests" :key="x.id" role="tab" class="otab" :aria-selected="currentTest?.id === x.id" @click="dataset.currentOutput = x.id">{{ x.name }}</button>
      </div>
      <button class="otab add" @click="add">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
        {{ $t('output.newChart') }}
      </button>
      <button class="otab add" @click="addTable">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
        {{ $t('output.newTable') }}
      </button>
      <button class="otab add" @click="addTest">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
        {{ $t('output.newTest') }}
      </button>
    </div>
    <div class="body">
      <TestEditor v-if="currentTest" :key="currentTest.id" :dataset="calc" :test="currentTest" @remove="removeTest(currentTest.id)" />
      <TableEditor v-else-if="currentTable" :key="currentTable.id" :dataset="calc" :table="currentTable" :tests="tests" @remove="removeTable(currentTable.id)" />
      <ChartEditor v-else-if="current" :key="current.id" :dataset="calc" :chart="current" @remove="remove(current.id)" />
      <StatsPanel v-else :dataset="calc" />
    </div>
  </section>
</template>

<style scoped>
.output { flex: 2 1 420px; min-width: 0; display: flex; flex-direction: column; background: var(--surface-2); }
.tabset { display: flex; align-items: center; gap: 2px; flex-wrap: wrap; }
.otabs { display: flex; align-items: center; gap: 2px; padding: 0 16px; border-bottom: 1px solid var(--border); background: var(--surface); flex-wrap: wrap; }
.otab { display: flex; align-items: center; gap: 6px; height: 40px; padding: 0 14px; border: 0; background: none; font-size: 0.8125rem; color: var(--muted); }
.otab:hover { color: var(--text); }
.otab[aria-selected="true"] { color: var(--text); font-weight: 600; box-shadow: inset 0 -2px 0 var(--accent); }
.otab.add { color: var(--accent); font-weight: 600; }
.body { padding: 16px 24px 24px; overflow: auto; }
</style>
