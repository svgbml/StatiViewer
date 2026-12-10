import { createHistory } from './history'
import { createProjectStore } from './projects'
import { recordVersion } from './versions'

// Na elk bewaren eventueel een versie (hoogstens één per tien minuten), zonder op het resultaat te wachten.
export const store = createProjectStore(400, { afterSave: (p) => void recordVersion(p).catch(() => undefined) })
export const history = createHistory(store)
