import { beforeEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import { clear } from 'idb-keyval'
import { emptyDataset } from './data/dataset'
import { createHistory } from './history'
import { createProjectStore } from './projects'

beforeEach(() => clear())

async function setup() {
  const store = createProjectStore()
  await store.load()
  store.create('P')
  const history = createHistory(store, 10_000)
  store.current.value!.datasets.push(emptyDataset('D'))
  await nextTick()
  history.commit()
  return { store, history, ds: () => store.current.value!.datasets[0]! }
}

describe('ongedaan maken', () => {
  it('zet een wijziging terug en doet hem opnieuw', async () => {
    const { history, ds } = await setup()
    ds().rows[0]![0] = '5'
    await nextTick()
    expect(history.canUndo.value).toBe(true)
    history.undo()
    expect(ds().rows[0]![0]).toBe('')
    expect(history.canRedo.value).toBe(true)
    history.redo()
    expect(ds().rows[0]![0]).toBe('5')
  })

  it('maakt van snel na elkaar typen één stap', async () => {
    const { history, ds } = await setup()
    ds().rows[0]![0] = '1'
    await nextTick()
    ds().rows[0]![0] = '12'
    await nextTick()
    history.undo()
    expect(ds().rows[0]![0]).toBe('')
  })

  it('wist de stappen voor opnieuw na een nieuwe wijziging', async () => {
    const { history, ds } = await setup()
    ds().rows[0]![0] = '1'
    history.commit()
    history.undo()
    ds().rows[1]![0] = '2'
    history.commit()
    expect(history.canRedo.value).toBe(false)
  })

  it('zet een verwijderde dataset terug en houdt open tabbladen open', async () => {
    const { store, history, ds } = await setup()
    ds().currentOutput = 'stats'
    history.commit()
    expect(history.canUndo.value).toBe(true)
    const p = store.current.value!
    const id = ds().id
    p.datasets = []
    p.currentDatasetId = null
    history.commit()
    history.undo()
    expect(p.datasets.map((d) => d.id)).toEqual([id])
  })

  it('telt alleen een andere open uitvoer niet als stap', async () => {
    const { history, ds } = await setup()
    ds().currentOutput = 'grafiek'
    await nextTick()
    history.commit()
    expect(history.canUndo.value).toBe(true) // de dataset zelf was de eerste stap
    history.undo()
    expect(history.canUndo.value).toBe(false)
  })
})
