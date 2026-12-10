import { STEP_FILLS, STEP_SHAPES, type Schema } from '../charts/schema'
import { CELL_COLORS } from '../data/grid'
import { type Project, cleanLabels } from '../projects'
import { arr, checkChart, checkFigure, checkTable, checkTest, columnLimits, datasetSettings, formula, num, plateLayout, quantity } from './sanitize'
import type { PlateLayout } from '../data/lab'

/**
 * Een project als bestand of link (ADR 0006 en 0013). Wat binnenkomt is onbetrouwbaar: het wordt eerst
 * gecontroleerd en opgeschoond voordat het in de site komt.
 */

export const FORMAT = 'stativiewer'
export const FORMAT_VERSION = 1
export const EXTENSION = 'stativiewer'
/** Boven deze lengte stelt de site een bestand voor in plaats van een link (ADR 0006). */
export const LINK_LIMIT = 100_000
const MAX_TEXT = 50_000_000
const MAX_ROWS = 200_000
const MAX_COLUMNS = 2_000

export class ProjectFileError extends Error {
  constructor(public code: 'format' | 'version' | 'tooLarge' | 'broken') {
    super(code)
  }
}

interface FileShape {
  format: string
  version: number
  project: Project
}

export function serializeProject(p: Project): string {
  // Wat alleen voor dit tabblad telt (open tabblad, open figuur), gaat niet mee.
  const project = JSON.parse(JSON.stringify(p)) as Project
  for (const d of project.datasets) delete d.currentOutput
  delete project.currentFigureId
  delete project.currentSchemaId
  return JSON.stringify({ format: FORMAT, version: FORMAT_VERSION, project } satisfies FileShape)
}

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)
const str = (v: unknown, fallback = '') => (typeof v === 'string' ? v : fallback)

/** Haalt sleutels weg die het prototype van objecten kunnen raken, op elke diepte. */
function clean(v: unknown, depth = 0): unknown {
  if (depth > 40) throw new ProjectFileError('broken')
  if (Array.isArray(v)) return v.map((x) => clean(x, depth + 1))
  if (!isObj(v)) return v
  const out: Obj = {}
  for (const [k, x] of Object.entries(v)) if (k !== '__proto__' && k !== 'constructor' && k !== 'prototype') out[k] = clean(x, depth + 1)
  return out
}

function checkDataset(v: unknown): Project['datasets'][number] | null {
  if (!isObj(v) || typeof v.id !== 'string' || !Array.isArray(v.columns) || !Array.isArray(v.rows)) return null
  if (v.columns.length > MAX_COLUMNS || v.rows.length > MAX_ROWS) throw new ProjectFileError('tooLarge')
  const groups = (Array.isArray(v.groups) ? v.groups : []).filter(isObj).filter((g) => typeof g.id === 'string').map((g) => ({ id: g.id as string, name: str(g.name) }))
  const groupIds = new Set(groups.map((g) => g.id))
  const columns = v.columns.filter(isObj).filter((c) => typeof c.id === 'string')
  const fixed = columns.map((c) => {
    const f = formula(c.formula)
    const q = quantity(c.quantity)
    const limits = columnLimits(c.limits) as { min?: number | null; max?: number | null } | undefined
    const lod = num(0)(c.lod)
    const loq = num(0)(c.loq)
    return {
      id: c.id as string,
      name: str(c.name),
      unit: str(c.unit),
      kind: c.kind === 'text' ? ('text' as const) : ('number' as const),
      group: typeof c.group === 'string' && groupIds.has(c.group) ? c.group : null,
      ...(q ? { quantity: q } : {}),
      ...(f ? { formula: f } : {}),
      ...(limits && (limits.min != null || limits.max != null) ? { limits } : {}),
      ...(lod !== undefined ? { lod } : {}),
      ...(loq !== undefined ? { loq } : {}),
    }
  })
  const width = fixed.length
  // Elke cel wordt tekst; rijen krijgen precies zoveel cellen als er kolommen zijn.
  const rows = v.rows.filter(Array.isArray).map((r) => Array.from({ length: width }, (_, i) => (typeof r[i] === 'string' ? r[i] : typeof r[i] === 'number' ? String(r[i]) : '')))
  // Opmerkingen en kleuren per cel: alleen bekende kleuren, tekst ingekort, sleutels `rij:kolom-id`.
  const colIds = new Set(fixed.map((c) => c.id))
  const cells: Record<string, { note?: string; color?: (typeof CELL_COLORS)[number] }> = {}
  if (isObj(v.cells))
    for (const [k, m] of Object.entries(v.cells)) {
      const at = k.indexOf(':')
      const r = Number(k.slice(0, at))
      if (!isObj(m) || at < 1 || !Number.isInteger(r) || r < 0 || r >= rows.length || !colIds.has(k.slice(at + 1))) continue
      const note = typeof m.note === 'string' ? m.note.slice(0, 2000) : undefined
      const color = CELL_COLORS.find((c) => c === m.color)
      if (note || color) cells[k] = { ...(note ? { note } : {}), ...(color ? { color } : {}) }
    }
  const hiddenRows = Array.isArray(v.hiddenRows) ? [...new Set(v.hiddenRows.filter((r): r is number => Number.isInteger(r) && (r as number) >= 0 && (r as number) < rows.length))].sort((a, b) => a - b) : []
  const columnsOut = fixed.map((c, i) => ({ ...c, hidden: columns[i]!.hidden === true ? true : undefined }))
  const settings: Obj = {}
  for (const [k, check] of Object.entries(datasetSettings)) {
    const x = check(v[k])
    if (x !== undefined) settings[k] = x
  }
  return {
    ...settings,
    id: v.id,
    name: str(v.name, 'Dataset'),
    columns: columnsOut,
    groups,
    rows,
    notes: typeof v.notes === 'string' ? v.notes : undefined,
    setupSeen: v.setupSeen === true ? true : undefined,
    cells: Object.keys(cells).length ? cells : undefined,
    hiddenRows: hiddenRows.length ? hiddenRows : undefined,
  } as Project['datasets'][number]
}

/** Een schema: alleen bekende vormen en kleuren, tekst ingekort, getallen binnen grenzen. */
function checkSchema(v: unknown): Schema | null {
  if (!isObj(v) || typeof v.id !== 'string') return null
  const steps = (Array.isArray(v.steps) ? v.steps : []).filter(isObj).slice(0, 100).map((s, i) => ({
    id: str(s.id, `s${i}`),
    label: str(s.label).slice(0, 300),
    note: str(s.note).slice(0, 1000),
    shape: STEP_SHAPES.find((x) => x === s.shape) ?? 'box',
    fill: STEP_FILLS.find((x) => x === s.fill) ?? STEP_FILLS[0],
    arrow: str(s.arrow).slice(0, 200),
  }))
  const num = (x: unknown, lo: number, hi: number, d: number) => (typeof x === 'number' && Number.isFinite(x) ? Math.min(hi, Math.max(lo, Math.round(x))) : d)
  return { id: v.id, name: str(v.name, 'Schema').slice(0, 200), steps, perRow: num(v.perRow, 1, 12, 4), caption: str(v.caption).slice(0, 5000), fontSize: num(v.fontSize, 8, 32, 13) }
}

/** Leest een projectbestand of de inhoud van een link. Gooit ProjectFileError bij iets onbruikbaars. */
export function parseProject(text: string): Project {
  if (text.length > MAX_TEXT) throw new ProjectFileError('tooLarge')
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new ProjectFileError('format')
  }
  raw = clean(raw)
  if (!isObj(raw) || raw.format !== FORMAT || !isObj(raw.project)) throw new ProjectFileError('format')
  if (typeof raw.version !== 'number' || raw.version > FORMAT_VERSION) throw new ProjectFileError('version')
  const p = raw.project
  const datasets = (Array.isArray(p.datasets) ? p.datasets : []).map(checkDataset).filter((d): d is NonNullable<typeof d> => d !== null)
  const ids = new Set(datasets.map((d) => d.id))
  // Grafieken, tabellen en toetsen alleen als ze bij een dataset horen die er is.
  const owned = (list: unknown) => (Array.isArray(list) ? list.filter(isObj).filter((x) => typeof x.id === 'string' && typeof x.datasetId === 'string' && ids.has(x.datasetId)) : [])
  const byId = new Map(datasets.map((d) => [d.id, d]))
  const figures = (Array.isArray(p.figures) ? p.figures : []).filter(isObj).filter((f) => typeof f.id === 'string').map(checkFigure)
  const now = Date.now()
  return {
    id: str(p.id, 'imported'),
    name: str(p.name, 'Project').slice(0, 200),
    createdAt: typeof p.createdAt === 'number' ? p.createdAt : now,
    updatedAt: now,
    datasets,
    currentDatasetId: typeof p.currentDatasetId === 'string' && ids.has(p.currentDatasetId) ? p.currentDatasetId : (datasets[0]?.id ?? null),
    charts: owned(p.charts).map((x) => checkChart(x, byId.get(x.datasetId as string)!)),
    tables: owned(p.tables).map((x) => checkTable(x, byId.get(x.datasetId as string)!)),
    tests: owned(p.tests).map((x) => checkTest(x, byId.get(x.datasetId as string)!)),
    figures,
    labels: cleanLabels(p.labels),
    schemas: (Array.isArray(p.schemas) ? p.schemas : []).map(checkSchema).filter((x): x is Schema => x !== null),
    plateLayouts: (arr(plateLayout, 200)(p.plateLayouts) ?? []) as PlateLayout[],
  }
}

/** Een naam die nog niet bestaat: "Proef", dan "Proef (2)", "Proef (3)". */
export function uniqueName(name: string, taken: string[]) {
  if (!taken.includes(name)) return name
  for (let i = 2; ; i++) if (!taken.includes(`${name} (${i})`)) return `${name} (${i})`
}

// ---------- Link: gecomprimeerd na # ----------

function toBase64Url(bytes: Uint8Array) {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
function fromBase64Url(text: string) {
  const s = atob(text.replace(/-/g, '+').replace(/_/g, '/'))
  const out = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i)
  return out
}

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream, limit = Infinity) {
  const source = new ReadableStream<Uint8Array>({
    start(c) {
      c.enqueue(bytes)
      c.close()
    },
  })
  const reader = source.pipeThrough(stream as unknown as TransformStream<Uint8Array, Uint8Array>).getReader()
  const parts: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.length
    // Een kleine link die tot iets enorms uitpakt, wordt niet verder gelezen.
    if (size > limit) {
      await reader.cancel()
      throw new ProjectFileError('tooLarge')
    }
    parts.push(value)
  }
  const out = new Uint8Array(size)
  let at = 0
  for (const p of parts) {
    out.set(p, at)
    at += p.length
  }
  return out
}

export const HASH_KEY = 'p='

/** Het deel na # voor een deellink. */
export async function shareHash(p: Project) {
  const bytes = await pipe(new TextEncoder().encode(serializeProject(p)), new CompressionStream('deflate-raw'))
  return HASH_KEY + toBase64Url(bytes)
}

export async function projectFromHash(hash: string): Promise<Project> {
  const body = hash.replace(/^#/, '')
  if (!body.startsWith(HASH_KEY)) throw new ProjectFileError('format')
  let bytes: Uint8Array
  try {
    bytes = fromBase64Url(body.slice(HASH_KEY.length))
  } catch {
    throw new ProjectFileError('broken')
  }
  let text: string
  try {
    text = new TextDecoder().decode(await pipe(bytes, new DecompressionStream('deflate-raw'), MAX_TEXT))
  } catch (e) {
    throw e instanceof ProjectFileError ? e : new ProjectFileError('broken')
  }
  return parseProject(text)
}
