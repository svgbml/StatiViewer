import { createApp } from 'vue'
import '@fontsource-variable/figtree'
import './style.css'
import App from './App.vue'
import { i18n } from './i18n'
import { store } from './store'
import { startDisplay } from './display'
import { registerServiceWorker } from './sw-register'

startDisplay()
registerServiceWorker()

store.load().finally(() => createApp(App).use(i18n).mount('#app'))
