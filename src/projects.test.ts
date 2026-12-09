import { beforeEach, describe, expect, it } from 'vitest'
import { clear } from 'idb-keyval'
import { createProjectStore } from './projects'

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
})
