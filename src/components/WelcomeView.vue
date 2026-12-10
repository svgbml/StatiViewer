<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { openProjectFile } from '../share/open'
import { store } from '../store'
import { learnRequest } from '../ui'

const { t } = useI18n()
const name = ref('')
const fileInput = ref<HTMLInputElement>()
const fileError = ref('')

async function onFile(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  const error = await openProjectFile(file)
  fileError.value = error ? t(`share.errors.${error}`) : ''
}

function create() {
  if (name.value.trim()) store.create(name.value)
}
</script>

<template>
  <main class="welcome">
    <section class="intro">
      <div>
        <h1>{{ $t('welcome.title') }}</h1>
        <p class="lead">{{ $t('welcome.intro') }}</p>
      </div>
      <form class="card" @submit.prevent="create">
        <label for="pnaam" class="label">{{ $t('welcome.label') }}</label>
        <div class="field">
          <input id="pnaam" v-model="name" class="input" type="text" :placeholder="$t('welcome.placeholder')" />
          <button class="btn-primary" type="submit" :disabled="!name.trim()">{{ $t('welcome.create') }}</button>
        </div>
        <span class="hint">{{ $t('welcome.hint') }}</span>
        <button type="button" class="link" @click="fileInput?.click()">{{ $t('share.openFile') }}</button>
        <button type="button" class="link" @click="learnRequest = { tab: 'examples' }">{{ $t('welcome.examples') }}</button>
        <input ref="fileInput" type="file" accept=".stativiewer,application/json" class="sr-only" tabindex="-1" aria-hidden="true" @change="onFile" />
        <span v-if="fileError" class="error" role="alert">{{ fileError }}</span>
      </form>
      <p class="privacy">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#0F766E" stroke-width="2" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
        {{ $t('welcome.privacy') }}
      </p>
    </section>
    <figure class="figure">
      <svg viewBox="0 0 640 420" aria-hidden="true">
        <rect x="0.5" y="0.5" width="639" height="419" rx="16" fill="#FFFFFF" stroke="#E5E7EB" />
        <rect x="1" y="1" width="638" height="44" rx="15" fill="#F9FAFB" />
        <rect x="20" y="14" width="88" height="16" rx="5" fill="#E5E7EB" />
        <rect x="120" y="14" width="60" height="16" rx="5" fill="#F3F4F6" />
        <line x1="0" y1="45" x2="640" y2="45" stroke="#E5E7EB" />
        <rect x="20" y="64" width="270" height="26" rx="4" fill="#F3F4F6" />
        <rect x="20" y="64" width="270" height="4" rx="2" fill="#CCFBF1" />
        <g fill="#F3F4F6">
          <rect v-for="i in 6" :key="i" x="20" :y="72 + i * 28" width="270" height="20" rx="4" />
        </g>
        <line x1="310" y1="45" x2="310" y2="419" stroke="#E5E7EB" />
        <g fill="#F3F4F6"><rect x="330" y="64" width="140" height="24" rx="6" /><rect x="480" y="64" width="140" height="24" rx="6" /></g>
        <rect x="330" y="104" width="290" height="290" rx="10" fill="#FCFCFD" stroke="#E5E7EB" />
        <g stroke="#E5E7EB"><line x1="360" y1="150" x2="600" y2="150" /><line x1="360" y1="200" x2="600" y2="200" /><line x1="360" y1="250" x2="600" y2="250" /><line x1="360" y1="300" x2="600" y2="300" /></g>
        <path d="M360 350H600M360 350V130" stroke="#374151" stroke-width="1.2" fill="none" />
        <line x1="360" y1="348" x2="598" y2="140" stroke="#C2410C" stroke-width="2" stroke-dasharray="6 4" />
        <g fill="#0F766E"><circle cx="372" cy="338" r="5" /><circle cx="416" cy="300" r="5" /><circle cx="462" cy="258" r="5" /><circle cx="508" cy="220" r="5" /><circle cx="552" cy="180" r="5" /><circle cx="596" cy="142" r="5" /></g>
      </svg>
      <figcaption>{{ $t('welcome.caption') }}</figcaption>
    </figure>
  </main>
</template>

<style scoped>
.welcome { flex: 1; display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 64px; padding: 48px 56px; box-sizing: border-box; background: var(--subtle); }
.intro { flex: 1 1 440px; max-width: 520px; display: flex; flex-direction: column; gap: 28px; }
h1 { margin: 0; font-size: 2.5rem; line-height: 1.12; font-weight: 700; letter-spacing: -.02em; text-wrap: balance; }
.lead { margin: 14px 0 0; font-size: 1.0625rem; line-height: 1.5; color: var(--text-2); }
.card { display: flex; flex-direction: column; gap: 10px; padding: 20px; background: var(--surface); border: 1px solid var(--border); border-radius: 16px; }
.label { font-size: 0.875rem; font-weight: 600; }
.field { display: flex; gap: 8px; }
.field .input { flex: 1; min-width: 0; font-size: 0.9375rem; }
.hint { font-size: 0.8125rem; color: var(--muted); }
.link { align-self: flex-start; padding: 0; border: 0; background: none; font-size: 0.8125rem; font-weight: 600; color: var(--accent-dark); text-decoration: underline; }
.error { font-size: 0.8125rem; color: var(--danger-text); }
.privacy { margin: 0; display: flex; gap: 8px; font-size: 0.8125rem; line-height: 1.5; color: var(--text-2); }
.privacy svg { flex: none; margin-top: 2px; }
.figure { flex: 1 1 520px; max-width: 640px; margin: 0; }
.figure svg { width: 100%; height: auto; display: block; }
figcaption { margin-top: 12px; font-size: 0.8125rem; color: var(--muted); text-align: center; }
</style>
