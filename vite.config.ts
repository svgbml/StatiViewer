import { readFileSync } from 'node:fs'
import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'
import { pwa } from './build/pwa'

const version = readFileSync(new URL('./VERSION', import.meta.url), 'utf8').trim()

export default defineConfig({
  base: '/StatiViewer/',
  plugins: [vue(), pwa(version)],
  // Vega en SheetJS zijn groot, maar worden pas geladen als ze nodig zijn.
  build: {
    chunkSizeWarningLimit: 1000,
    // Het taalmodel voor tekstherkenning moet zijn eigen naam houden: Tesseract zoekt <map>/eng.traineddata.gz.
    rollupOptions: { output: { assetFileNames: (info) => (info.names?.[0]?.endsWith('.traineddata.gz') ? 'ocr/[name][extname]' : 'assets/[name]-[hash][extname]') } },
  },
  define: { __APP_VERSION__: JSON.stringify(version) },
  test: { environment: 'jsdom', setupFiles: ['fake-indexeddb/auto'] },
})
