/**
 * Tekst uit een foto of scan, helemaal in de browser (ADR 0018). Tesseract en het Engelse taalmodel
 * (alleen LSTM, 3 MB) komen van de eigen site, niet van een CDN; de afbeelding gaat nergens heen.
 * Dit bestand wordt pas geladen als iemand een foto kiest.
 */
import { createWorker } from 'tesseract.js'
import workerPath from 'tesseract.js/dist/worker.min.js?url'
import corePath from 'tesseract.js-core/tesseract-core-simd-lstm.wasm.js?url'
import langFile from '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz?url'

export async function recognize(image: Blob, progress: (p: number) => void): Promise<string> {
  const langPath = new URL(langFile, location.href).href.replace(/\/[^/]*$/, '')
  const worker = await createWorker('eng', 1, {
    workerPath,
    corePath,
    langPath,
    gzip: true,
    logger: (m: { status: string; progress: number }) => {
      if (m.status === 'recognizing text') progress(m.progress)
    },
  })
  try {
    // Elke regel als één blok: tabellen worden zo regel voor regel gelezen.
    await worker.setParameters({ preserve_interword_spaces: '1' })
    const { data } = await worker.recognize(image)
    return data.text
  } finally {
    await worker.terminate()
  }
}
