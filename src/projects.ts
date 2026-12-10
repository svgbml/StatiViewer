import { computed, nextTick, reactive, toRaw, watch } from 'vue'
import { get, set } from 'idb-keyval'
import type { Chart } from './charts/builder'
import type { Figure } from './charts/figure'
import type { Schema } from './charts/schema'
import type { Dataset } from './data/dataset'
import type { TestOut } from './stats/testOut'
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
  tests?: TestOut[]
  figures?: Figure[]
  /** Open figuur; leeg als er een dataset open is. */
  currentFigureId?: string | null
  /** Getekende schema's (v0.34.0). */
  schemas?: Schema[]
  currentSchemaId?: string | null
  /** Eigen labels om projecten te ordenen (v0.36.0). */
  labels?: string[]
  /** Plaatindelingen die je vóór het experiment ontwerpt en bij het importeren terugpakt (v0.41.0). */
  plateLayouts?: import('./data/lab').PlateLayout[]
}

/** Een verwijderd project in de prullenbak; na TRASH_DAYS dagen weg. */
export interface Trashed {
  project: Project
  removedAt: number
}
export const TRASH_DAYS = 30

interface Saved {
  projects: Project[]
  currentId: string | null
  trash?: Trashed[]
  /** Wanneer en door welk tabblad het laatst bewaard; zo neemt een ander tabblad de nieuwste versie over. */
  savedAt?: number
  tab?: string
}

/** Labels: zonder spaties eromheen, niet leeg, geen dubbele (hoofdletters tellen niet), hoogstens 20 van 40 tekens. */
export function cleanLabels(labels: unknown): string[] {
  if (!Array.isArray(labels)) return []
  const out: string[] = []
  for (const l of labels) {
    if (typeof l !== 'string') continue
    const t = l.trim().slice(0, 40)
    if (t && !out.some((x) => x.toLowerCase() === t.toLowerCase())) out.push(t)
  }
  return out.slice(0, 20)
}

const KEY = 'stativiewer'
const CHANNEL = 'stativiewer'

/** Projecten, automatisch bewaard in IndexedDB kort na elke wijziging. */
export function createProjectStore(delay = 400, o: { afterSave?: (project: Project) => void } = {}) {
  const state = reactive({
    projects: [] as Project[],
    currentId: null as string | null,
    trash: [] as Trashed[],
    status: 'saved' as 'saved' | 'saving' | 'error',
    loaded: false,
  })
  const current = computed(() => state.projects.find((p) => p.id === state.currentId))
  const tab = crypto.randomUUID()
  const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(CHANNEL) : null
  let timer: ReturnType<typeof setTimeout> | undefined
  let pending = false
  let applying = false
  let lastSeen = 0
  /** Het project waarin sinds de vorige keer bewaren iets is veranderd. */
  let changed: string | null = null

  async function save() {
    clearTimeout(timer)
    pending = false
    const project = state.projects.find((p) => p.id === changed)
    if (project) toRaw(project).updatedAt = Date.now()
    changed = null
    const savedAt = Date.now()
    const data: Saved = { projects: state.projects, currentId: state.currentId, trash: state.trash, savedAt, tab }
    try {
      await set(KEY, JSON.parse(JSON.stringify(data)))
      lastSeen = savedAt
      state.status = 'saved'
      channel?.postMessage(savedAt)
      if (project) o.afterSave?.(project)
    } catch {
      state.status = 'error'
    }
  }

  function schedule() {
    if (applying) return
    pending = true
    state.status = 'saving'
    clearTimeout(timer)
    timer = setTimeout(save, delay)
  }

  async function apply(saved: Saved) {
    applying = true
    state.projects = saved.projects
    state.currentId = saved.currentId
    // Wat langer dan TRASH_DAYS in de prullenbak ligt, verdwijnt.
    const limit = Date.now() - TRASH_DAYS * 86_400_000
    state.trash = (saved.trash ?? []).filter((x) => x.removedAt >= limit)
    lastSeen = saved.savedAt ?? 0
    await nextTick()
    applying = false
  }

  /** Neemt wijzigingen over die een ander tabblad intussen heeft bewaard. */
  async function sync() {
    if (pending) return false
    const saved = await get<Saved>(KEY).catch(() => undefined)
    if (!saved || saved.tab === tab || (saved.savedAt ?? 0) <= lastSeen) return false
    await apply(saved)
    return true
  }

  async function load() {
    try {
      const saved = await get<Saved>(KEY)
      if (saved) await apply(saved)
    } catch {
      // Opslag geblokkeerd (bijvoorbeeld in een privévenster): de kop laat zien dat niets bewaard wordt.
      state.status = 'error'
    }
    state.loaded = true
    watch(
      () => state.projects,
      () => {
        if (!applying) changed = state.currentId
        schedule()
      },
      { deep: true },
    )
    watch(() => state.currentId, schedule)
    watch(() => state.trash, schedule, { deep: true })
    channel?.addEventListener('message', () => sync())
    if (typeof window !== 'undefined') {
      // Bewaar meteen als het tabblad dichtgaat of naar de achtergrond gaat; neem bij terugkomen nieuwere versies over.
      window.addEventListener('pagehide', () => pending && save())
      document.addEventListener('visibilitychange', () => (document.visibilityState === 'hidden' ? pending && save() : sync()))
    }
  }

  function find(id: string) {
    return state.projects.find((p) => p.id === id)
  }

  return {
    state,
    current,
    load,
    sync,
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
    /** Voegt een (geïmporteerd) project toe als nieuw project, met een eigen id en een naam die nog vrij is. */
    add(project: Project) {
      const taken = state.projects.map((p) => p.name)
      let name = project.name
      if (taken.includes(name)) for (let i = 2; ; i++) if (!taken.includes(`${project.name} (${i})`)) { name = `${project.name} (${i})`; break }
      const added: Project = { ...project, id: crypto.randomUUID(), name, updatedAt: Date.now() }
      state.projects.push(added)
      state.currentId = added.id
      return added.id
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
    /** Naar de prullenbak; terug te zetten met restore. */
    remove(id: string) {
      const project = find(id)
      if (project) state.trash.unshift({ project: JSON.parse(JSON.stringify(toRaw(project))) as Project, removedAt: Date.now() })
      state.projects = state.projects.filter((p) => p.id !== id)
      if (state.currentId === id) state.currentId = state.projects[0]?.id ?? null
    },
    /** Zet een project uit de prullenbak terug, met een vrije naam. */
    restore(id: string) {
      const item = state.trash.find((x) => x.project.id === id)
      if (!item) return
      state.trash = state.trash.filter((x) => x !== item)
      const taken = state.projects.map((p) => p.name)
      let name = item.project.name
      if (taken.includes(name)) for (let i = 2; ; i++) if (!taken.includes(`${item.project.name} (${i})`)) { name = `${item.project.name} (${i})`; break }
      const project = { ...item.project, name, id: state.projects.some((p) => p.id === id) ? crypto.randomUUID() : id }
      state.projects.push(project)
      state.currentId = project.id
    },
    /** Definitief weg. */
    purge(id: string) {
      state.trash = state.trash.filter((x) => x.project.id !== id)
    },
    /** Zet de inhoud van een project terug naar een eerdere versie (de id en open tabbladen blijven). */
    replace(id: string, content: Project) {
      const project = find(id)
      if (!project) return
      const keep = { id: project.id, createdAt: project.createdAt }
      for (const key of Object.keys(project) as (keyof Project)[]) delete project[key]
      Object.assign(project, content, keep, { updatedAt: Date.now() })
    },
    setLabels(id: string, labels: string[]) {
      const project = find(id)
      if (project) project.labels = cleanLabels(labels)
    },
  }
}

export type ProjectStore = ReturnType<typeof createProjectStore>
