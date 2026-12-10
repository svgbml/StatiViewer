import { beforeEach, describe, expect, it } from 'vitest'
import { clear } from 'idb-keyval'
import { cleanLabels, createProjectStore } from './projects'

beforeEach(() => clear())

async function loadedStore() {
  const store = createProjectStore()
  await store.load()
  return store
}

describe('projecten', () => {
  it('begint zonder projecten', async () => {
    const store = await loadedStore()
    expect(store.state.projects).toEqual([])
    expect(store.current.value).toBeUndefined()
  })

  it('maakt een project en opent het', async () => {
    const store = await loadedStore()
    store.create('  Practicum spectrofotometrie ')
    expect(store.current.value?.name).toBe('Practicum spectrofotometrie')
  })

  it('hernoemt een project', async () => {
    const store = await loadedStore()
    const id = store.create('Oud')
    store.rename(id, 'Nieuw')
    expect(store.current.value?.name).toBe('Nieuw')
  })

  it('opent een ander project na verwijderen van het huidige', async () => {
    const store = await loadedStore()
    const eerste = store.create('Eerste')
    const tweede = store.create('Tweede')
    store.remove(tweede)
    expect(store.state.projects.map((p) => p.name)).toEqual(['Eerste'])
    expect(store.state.currentId).toBe(eerste)
    store.remove(eerste)
    expect(store.current.value).toBeUndefined()
  })

  it('bewaart projecten na herladen', async () => {
    const store = await loadedStore()
    store.create('Eerste')
    const tweede = store.create('Tweede')
    await store.flush()

    const herladen = await loadedStore()
    expect(herladen.state.projects.map((p) => p.name)).toEqual(['Eerste', 'Tweede'])
    expect(herladen.state.currentId).toBe(tweede)
    expect(herladen.state.status).toBe('saved')
  })
})

describe('twee tabbladen en wijzigdatum, gevonden bij de review', () => {
  it('neemt projecten over die een ander tabblad heeft bewaard', async () => {
    const a = await loadedStore()
    const b = await loadedStore()
    a.create('Uit tabblad A')
    await a.flush()
    expect(await b.sync()).toBe(true)
    expect(b.state.projects.map((p) => p.name)).toEqual(['Uit tabblad A'])
    // Daarna bewaart B niet zelf over A heen: er is niets veranderd.
    expect(b.state.status).toBe('saved')
  })

  it('neemt zijn eigen bewaarde versie niet opnieuw over', async () => {
    const a = await loadedStore()
    a.create('X')
    await a.flush()
    expect(await a.sync()).toBe(false)
  })

  it('zet de wijzigdatum van het project als er iets in verandert', async () => {
    const store = await loadedStore()
    store.create('P')
    const p = store.current.value!
    const before = p.updatedAt
    await new Promise((r) => setTimeout(r, 5))
    p.datasets.push({ id: 'd', name: 'D', columns: [], groups: [], rows: [] })
    await store.flush()
    expect(p.updatedAt).toBeGreaterThan(before)
  })

  it('zet een verwijderd project in de prullenbak en weer terug (v0.36.0)', async () => {
    const store = await loadedStore()
    const id = store.create('Proef')
    store.current.value!.datasets.push({ id: 'd', name: 'D', columns: [], groups: [], rows: [] })
    store.create('Ander')
    store.remove(id)
    expect(store.state.projects.map((p) => p.name)).toEqual(['Ander'])
    expect(store.state.trash.map((x) => x.project.name)).toEqual(['Proef'])
    store.create('Proef')
    store.restore(id)
    // Terug met dezelfde inhoud en een vrije naam.
    expect(store.state.projects.map((p) => p.name)).toEqual(['Ander', 'Proef', 'Proef (2)'])
    expect(store.current.value!.id).toBe(id)
    expect(store.current.value!.datasets).toHaveLength(1)
    expect(store.state.trash).toEqual([])
  })

  it('bewaart de prullenbak en gooit oude projecten na 30 dagen weg', async () => {
    const store = await loadedStore()
    store.remove(store.create('Weg'))
    store.remove(store.create('Oud'))
    store.state.trash[0]!.removedAt = Date.now() - 31 * 86_400_000
    await store.flush()
    const again = await loadedStore()
    expect(again.state.trash.map((x) => x.project.name)).toEqual(['Weg'])
    again.purge(again.state.trash[0]!.project.id)
    expect(again.state.trash).toEqual([])
  })

  it('labels: opgeschoond en zonder dubbele', async () => {
    expect(cleanLabels([' Biochemie ', 'biochemie', '', 5, 'x'.repeat(50)])).toEqual(['Biochemie', 'x'.repeat(40)])
    expect(cleanLabels('nee')).toEqual([])
    const store = await loadedStore()
    const id = store.create('P')
    store.setLabels(id, ['Jaar 2', ' jaar 2'])
    expect(store.current.value!.labels).toEqual(['Jaar 2'])
  })

  it('vervangt de inhoud van een project en houdt id en aanmaakdatum', async () => {
    const store = await loadedStore()
    const id = store.create('P')
    const created = store.current.value!.createdAt
    store.replace(id, { id: 'ander', name: 'Oude versie', createdAt: 1, updatedAt: 1, datasets: [], charts: [] })
    expect(store.current.value).toMatchObject({ id, name: 'Oude versie', createdAt: created, charts: [] })
  })
})

