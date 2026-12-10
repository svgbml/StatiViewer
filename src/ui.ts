import { ref, watch } from 'vue'

/** Een verzoek om een cel in de tabel te kiezen, bijvoorbeeld na klikken op een punt in een grafiek. */
export const cellRequest = ref<{ datasetId: string; row: number; column: number } | null>(null)

/** Het uitlegvenster (v0.37.0): open op een tabblad, eventueel bij een grafieksoort, toets of voorbeeld. */
export type LearnTab = 'charts' | 'tests' | 'glossary' | 'examples' | 'play'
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

/** Vensters en menu's die ook vanuit het opdrachtenmenu (Ctrl+K, v0.38.0) open moeten kunnen. */
export const calcOpen = ref(false)
export const shareOpen = ref(false)
export const shortcutsOpen = ref(false)
export const paletteOpen = ref(false)
/** Een nieuwe dataset toevoegen (het importscherm); elke verhoging is één verzoek. */
export const addDatasetRequest = ref(0)
/** De rondleiding: stapnummer, of null als hij niet loopt. */
export const tourStep = ref<number | null>(null)
export const TOUR_KEY = 'stativiewer-tour'
/** Start de rondleiding als die in deze browser nog niet gezien is. */
export function maybeStartTour() {
  try {
    if (localStorage.getItem(TOUR_KEY)) return
  } catch {
    return
  }
  if (tourStep.value === null) tourStep.value = 0
}
