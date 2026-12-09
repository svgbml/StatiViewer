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
