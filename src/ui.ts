import { ref } from 'vue'

/** Een verzoek om een cel in de tabel te kiezen, bijvoorbeeld na dubbelklikken op een punt in een grafiek. */
export const cellRequest = ref<{ datasetId: string; row: number; column: number } | null>(null)
