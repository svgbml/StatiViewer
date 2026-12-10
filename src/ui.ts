import { ref, watch } from 'vue'

/** Een verzoek om een cel in de tabel te kiezen, bijvoorbeeld na dubbelklikken op een punt in een grafiek. */
export const cellRequest = ref<{ datasetId: string; row: number; column: number } | null>(null)

/** Het uitlegvenster (v0.37.0): open op een tabblad, eventueel bij een grafieksoort, toets of voorbeeld. */
export type LearnTab = 'charts' | 'tests' | 'glossary' | 'examples'
export const learnRequest = ref<{ tab: LearnTab; id?: string } | null>(null)

const PRACTICE_KEY = 'stativiewer-practice'
function readPractice() {
  try {
    return localStorage.getItem(PRACTICE_KEY) === '1'
  } catch {
    return false
  }
}
/** Oefenmodus: uitkomsten verborgen tot je zelf gerekend en gecontroleerd hebt. Onthouden in deze browser. */
export const practice = ref(readPractice())
watch(practice, (v) => {
  try {
    localStorage.setItem(PRACTICE_KEY, v ? '1' : '0')
  } catch {
    // Geen opslag (privévenster): dan geldt het alleen voor nu.
  }
})
