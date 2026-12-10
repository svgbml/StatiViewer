import { computed } from 'vue'
import { reportNumbers } from './export/report'
import { store } from './store'

/** De nummers van tabellen en figuren zoals in het verslag (v0.35.0), één keer berekend voor het hele project. */
const numbers = computed(() => (store.current.value ? reportNumbers(store.current.value) : new Map<string, { kind: 'table' | 'figure'; n: number }>()))

export function outputNumber(id: string) {
  return numbers.value.get(id)
}
