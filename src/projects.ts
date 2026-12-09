import { computed, nextTick, reactive, watch } from 'vue'
import { get, set } from 'idb-keyval'
import type { Chart } from './charts/builder'
import type { Dataset } from './data/dataset'
import type { TableOut } from './tables/table'

export interface Project {
  id: string
  name: string
  createdAt: number
  updatedAt: number
  datasets: Dataset[]
  currentDatasetId?: string | null
  charts?: Chart[]
  tables?: TableOut[]
}

interface Saved {
  projects: Project[]
  currentId: string | null
}

const KEY = 'stativiewer'

/** Projecten, automatisch bewaard in IndexedDB kort na elke wijziging. */
export function createProjectStore(delay = 400) {
  const state = reactive({
    projects: [] as Project[],
    currentId: null as string | null,
    status: 'saved' as 'saved' | 'saving' | 'error',
    loaded: false,
  })
  const current = computed(() => state.projects.find((p) => p.id === state.currentId))
  let timer: ReturnType<typeof setTimeout> | undefined

  async function save() {
    clearTimeout(timer)
    const data: Saved = { projects: state.projects, currentId: state.currentId }
    try {
      await set(KEY, JSON.parse(JSON.stringify(data)))
      state.status = 'saved'
    } catch {
      state.status = 'error'
    }
  }

  async function load() {
    const saved = await get<Saved>(KEY)
    if (saved) {
      state.projects = saved.projects
      state.currentId = saved.currentId
    }
    state.loaded = true
    watch(
      () => [state.projects, state.currentId],
      () => {
        state.status = 'saving'
        clearTimeout(timer)
        timer = setTimeout(save, delay)
      },
      { deep: true },
    )
  }

  function find(id: string) {
    return state.projects.find((p) => p.id === id)
  }

  return {
    state,
    current,
    load,
    /** Bewaar meteen, zonder te wachten. */
    async flush() {
      await nextTick()
      await save()
    },
    create(name: string) {
      const now = Date.now()
      const project: Project = { id: crypto.randomUUID(), name: name.trim(), createdAt: now, updatedAt: now, datasets: [] }
      state.projects.push(project)
      state.currentId = project.id
      return project.id
    },
    open(id: string) {
      if (find(id)) state.currentId = id
    },
    rename(id: string, name: string) {
      const project = find(id)
      if (!project) return
      project.name = name.trim()
      project.updatedAt = Date.now()
    },
    remove(id: string) {
      state.projects = state.projects.filter((p) => p.id !== id)
      if (state.currentId === id) state.currentId = state.projects[0]?.id ?? null
    },
  }
}

export type ProjectStore = ReturnType<typeof createProjectStore>
