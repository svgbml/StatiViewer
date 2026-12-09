/** Wat er in een grafiek is aangeklikt, uit het Vega-scenegraph-item. */
export type Pick =
  | { kind: 'axis'; axis: 'x' | 'y' }
  | { kind: 'axisTitle'; axis: 'x' | 'y' }
  | { kind: 'title' }
  | { kind: 'legend' }
  | { kind: 'point'; row: number; series: string }
  | { kind: 'trend' }
  | { kind: 'annotation'; id: string }
  | { kind: 'background' }

export interface PickResult {
  pick: Pick
  /** Paneel in een figuur (0, 1, ...), of null in een losse grafiek. */
  panel: number | null
}

interface SceneItem {
  datum?: Record<string, unknown>
  mark?: { role?: string; name?: string; group?: SceneItem; marktype?: string }
  orient?: string
}

/** Zoekt de rol en de as van een aangeklikt onderdeel, en het paneel van een figuur. */
export function classify(item: SceneItem | null | undefined): PickResult {
  let panel: number | null = null
  let axis: 'x' | 'y' | null = null
  const roles: string[] = []
  for (let it: SceneItem | undefined = item ?? undefined; it; it = it.mark?.group) {
    const role = it.mark?.role ?? ''
    roles.push(role)
    if (role === 'axis' && axis === null) {
      const orient = (it.datum?.orient as string | undefined) ?? it.orient
      axis = orient === 'left' || orient === 'right' ? 'y' : 'x'
    }
    const m = it.mark?.name?.match(/^concat_(\d+)_group$/)
    if (m && panel === null) panel = Number(m[1])
  }
  const role = roles[0] ?? ''
  const d = item?.datum ?? {}
  let pick: Pick = { kind: 'background' }
  if (role === 'axis-title') pick = { kind: 'axisTitle', axis: axis ?? 'x' }
  else if (role.startsWith('axis')) pick = { kind: 'axis', axis: axis ?? 'x' }
  else if (role.startsWith('title')) pick = { kind: 'title' }
  else if (roles.some((r) => r.startsWith('legend'))) pick = { kind: 'legend' }
  else if (role === 'mark') {
    if (d._k === 'trend' || d._k === 'eq') pick = { kind: 'trend' }
    else if (d._k === 'note' && typeof d.id === 'string') pick = { kind: 'annotation', id: d.id }
    else if (typeof d.row === 'number') pick = { kind: 'point', row: d.row, series: String(d.series ?? '') }
  }
  return { pick, panel }
}
