import { readFileSync } from 'node:fs'
import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'

const version = readFileSync(new URL('./VERSION', import.meta.url), 'utf8').trim()

export default defineConfig({
  base: '/StatiViewer/',
  plugins: [vue()],
  // Vega en SheetJS zijn groot, maar worden pas geladen als ze nodig zijn.
  build: { chunkSizeWarningLimit: 1000 },
  define: { __APP_VERSION__: JSON.stringify(version) },
  test: { environment: 'jsdom', setupFiles: ['fake-indexeddb/auto'] },
})
