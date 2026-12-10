import { computed, reactive, ref, watch } from 'vue'
import type { Project } from './projects'
import type { ProjectStore } from './projects'

/** De inhoud van een project, zonder wat alleen bepaalt wat er open staat. */
function snapshot(p: Project) {
  return JSON.stringify({
    name: p.name,
    datasets: p.datasets.map(({ currentOutput, ...d }) => (void currentOutput, d)),
    charts: p.charts,
    tables: p.tables,
    tests: p.tests,
    figures: p.figures,
    schemas: p.schemas,
    labels: p.labels,
  })
}

function restore(p: Project, text: string) {
  const s = JSON.parse(text) as Pick<Project, 'name' | 'datasets' | 'charts' | 'tables' | 'tests' | 'figures' | 'schemas' | 'labels'>
  const open = new Map(p.datasets.map((d) => [d.id, d.currentOutput]))
  p.name = s.name
  p.datasets = s.datasets.map((d) => ({ ...d, currentOutput: open.get(d.id) }))
  p.charts = s.charts
  p.tables = s.tables
  p.tests = s.tests
  p.figures = s.figures
  p.schemas = s.schemas
  p.labels = s.labels
  if (p.currentDatasetId && !p.datasets.some((d) => d.id === p.currentDatasetId)) p.currentDatasetId = p.datasets[0]?.id ?? null
  if (p.currentFigureId && !(p.figures ?? []).some((f) => f.id === p.currentFigureId)) p.currentFigureId = null
  if (p.currentSchemaId && !(p.schemas ?? []).some((f) => f.id === p.currentSchemaId)) p.currentSchemaId = null
}

const LIMIT = 100

/**
 * Ongedaan maken en opnieuw, per project. Wijzigingen kort na elkaar (typen in een cel) worden één stap.
 */
export function createHistory(store: ProjectStore, delay = 600) {
  const entries = reactive(new Map<string, { last: string; past: string[]; future: string[] }>())
  let timer: ReturnType<typeof setTimeout> | undefined
  /** Er is iets veranderd dat nog geen stap is. */
  const dirty = ref(false)

  function entry() {
    const p = store.current.value
    if (!p) return null
    let e = entries.get(p.id)
    if (!e) {
      e = { last: snapshot(p), past: [], future: [] }
      entries.set(p.id, e)
    }
    return { p, e }
  }

  /** Legt de huidige toestand vast als een stap, als er iets veranderd is. */
  function commit() {
    clearTimeout(timer)
    dirty.value = false
    const x = entry()
    if (!x) return
    const now = snapshot(x.p)
    if (now === x.e.last) return
    x.e.past.push(x.e.last)
    if (x.e.past.length > LIMIT) x.e.past.shift()
    x.e.future = []
    x.e.last = now
  }

  function step(from: 'past' | 'future', to: 'past' | 'future') {
    commit()
    const x = entry()
    const target = x?.e[from].pop()
    if (!x || target === undefined) return false
    x.e[to].push(x.e.last)
    x.e.last = target
    restore(x.p, target)
    return true
  }

  // Begin te volgen zodra een project open is; een ander tabblad dat iets bewaart, begint een nieuwe geschiedenis.
  watch(() => store.state.currentId, () => entry(), { immediate: true })
  watch(
    () => store.current.value,
    (now, before) => {
      if (now !== before) return void entry()
      dirty.value = true
      clearTimeout(timer)
      timer = setTimeout(commit, delay)
    },
    { deep: true },
  )
  watch(
    () => store.state.projects,
    () => entries.clear(),
  )

  const current = computed(() => (store.state.currentId ? entries.get(store.state.currentId) : undefined))
  return {
    commit,
    undo: () => step('past', 'future'),
    redo: () => step('future', 'past'),
    canUndo: computed(() => !!current.value?.past.length || dirty.value),
    canRedo: computed(() => !!current.value?.future.length),
  }
}

export type History = ReturnType<typeof createHistory>
