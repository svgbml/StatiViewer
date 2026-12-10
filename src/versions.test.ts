import { clear } from 'idb-keyval'
import { beforeEach, describe, expect, it } from 'vitest'
import type { Project } from './projects'
import { GAP, MAX, deleteVersions, listVersions, recordVersion, versionProject } from './versions'

beforeEach(async () => {
  await clear()
  await deleteVersions('p')
})

const project = (rows: string[][]): Project => ({ id: 'p', name: 'Proef', createdAt: 0, updatedAt: 5, datasets: [{ id: 'd', name: 'D', columns: [{ id: 'c', name: 'x', unit: '', kind: 'number', group: null }], groups: [], rows }] })

describe('versiegeschiedenis (v0.36.0)', () => {
  it('bewaart hoogstens één automatische versie per tien minuten, en alleen bij een verandering', async () => {
    const t0 = 1_000_000
    expect(await recordVersion(project([['1']]), { now: t0 })).toBe(true)
    expect(await recordVersion(project([['2']]), { now: t0 + 60_000 })).toBe(false)
    expect(await recordVersion({ ...project([['1']]), updatedAt: 99 }, { now: t0 + GAP + 1 })).toBe(false)
    expect(await recordVersion(project([['2']]), { now: t0 + 2 * GAP })).toBe(true)
    const list = await listVersions('p')
    expect(list.map((v) => v.at)).toEqual([t0 + 2 * GAP, t0])
    expect((await versionProject('p', t0))!.datasets[0]!.rows).toEqual([['1']])
  })

  it('zelf bewaren met een naam kan altijd', async () => {
    await recordVersion(project([['1']]), { now: 1 })
    expect(await recordVersion(project([['1']]), { now: 2, force: true, label: 'Voor de toets' })).toBe(false)
    expect((await listVersions('p'))[0]!.label).toBe('Voor de toets')
    expect(await recordVersion(project([['3']]), { now: 3, force: true, label: 'Na' })).toBe(true)
    expect((await listVersions('p')).map((v) => v.label)).toEqual(['Na', 'Voor de toets'])
  })

  it('houdt hoogstens MAX versies en gooit eerst automatische weg', async () => {
    await recordVersion(project([['0']]), { now: 1, force: true, label: 'Begin' })
    for (let i = 1; i <= MAX + 5; i++) await recordVersion(project([[String(i)]]), { now: 1 + i * GAP })
    const list = await listVersions('p')
    expect(list).toHaveLength(MAX)
    expect(list.at(-1)!.label).toBe('Begin')
    expect(list[0]!.at).toBe(1 + (MAX + 5) * GAP)
  })

  it('een beschadigde versie geeft een fout zoals een kapot projectbestand', async () => {
    const { set } = await import('idb-keyval')
    const { deflateSync, strToU8 } = await import('fflate')
    await set('stativiewer-versions:p', [{ at: 1, label: '', datasets: 0, data: deflateSync(strToU8('{"format":"iets anders"}')) }])
    await expect(versionProject('p', 1)).rejects.toThrow()
    expect(await versionProject('p', 2)).toBeNull()
  })
})
