import { strFromU8, strToU8, deflateSync, inflateSync } from 'fflate'
import { del, get, set } from 'idb-keyval'
import type { Project } from './projects'
import { parseProject, serializeProject } from './share/projectFile'

/**
 * Versiegeschiedenis per project (v0.36.0, ADR 0028), alleen in deze browser. Automatisch hoogstens
 * één versie per tien minuten en alleen als er iets veranderd is; zelf een versie bewaren kan altijd,
 * met een naam. Versies zijn gecomprimeerd en worden bij terugzetten gecontroleerd als een projectbestand.
 */

export interface Version {
  at: number
  /** Eigen naam; leeg bij een automatische versie. */
  label: string
  datasets: number
  data: Uint8Array
}

export const GAP = 10 * 60_000
export const MAX = 40
const key = (id: string) => `stativiewer-versions:${id}`
const lastAt = new Map<string, number>()

/** De inhoud zonder de wijzigdatum, zodat alleen echte veranderingen tellen. */
const content = (p: Project) => serializeProject({ ...p, updatedAt: 0 })

export async function listVersions(id: string): Promise<Version[]> {
  return ((await get<Version[]>(key(id))) ?? []).slice().sort((a, b) => b.at - a.at)
}

export async function recordVersion(p: Project, o: { label?: string; force?: boolean; now?: number } = {}) {
  const now = o.now ?? Date.now()
  const known = lastAt.get(p.id)
  if (!o.force && known !== undefined && now - known < GAP) return false
  const list = (await get<Version[]>(key(p.id))) ?? []
  const last = list.reduce<Version | undefined>((a, v) => (!a || v.at > a.at ? v : a), undefined)
  if (!o.force && last && now - last.at < GAP) return lastAt.set(p.id, last.at), false
  const text = content(p)
  if (last && strFromU8(inflateSync(last.data)) === text) {
    // Niets veranderd: alleen een naam erbij als die gevraagd is.
    if (o.label && !last.label) (last.label = o.label), await set(key(p.id), list)
    return false
  }
  list.push({ at: now, label: (o.label ?? '').slice(0, 80), datasets: p.datasets.length, data: deflateSync(strToU8(text)) })
  // Te veel: eerst de oudste automatische versie weg, versies met een naam blijven het langst.
  while (list.length > MAX) {
    const auto = list.filter((v) => !v.label).sort((a, b) => a.at - b.at)[0] ?? list.slice().sort((a, b) => a.at - b.at)[0]!
    list.splice(list.indexOf(auto), 1)
  }
  await set(key(p.id), list)
  lastAt.set(p.id, now)
  return true
}

/** De inhoud van een versie als project, gecontroleerd zoals een projectbestand. */
export async function versionProject(id: string, at: number): Promise<Project | null> {
  const v = (await listVersions(id)).find((x) => x.at === at)
  return v ? parseProject(strFromU8(inflateSync(v.data))) : null
}

export async function deleteVersions(id: string) {
  lastAt.delete(id)
  await del(key(id))
}
