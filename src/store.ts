import { createHistory } from './history'
import { createProjectStore } from './projects'

export const store = createProjectStore()
export const history = createHistory(store)
