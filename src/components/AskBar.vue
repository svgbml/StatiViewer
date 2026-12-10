<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ask, getKey, setKey } from '../ask'
import type { Dataset } from '../data/dataset'
import type { Project } from '../projects'

/** Vragen in gewone taal (v0.56.0): ‘staafdiagram van groei per stam’ wordt een grafiek. */
const props = defineProps<{ project: Project; dataset: Dataset }>()
const { t } = useI18n()

const question = ref('')
const busy = ref(false)
const message = ref<{ kind: 'ok' | 'error'; text: string } | null>(null)
const hasKey = ref(!!getKey())
const keyInput = ref('')

async function submit() {
  const q = question.value.trim()
  if (!q || busy.value) return
  busy.value = true
  message.value = null
  const names = {
    chart: t('chart.defaultName', { n: (props.project.charts?.length ?? 0) + 1 }),
    test: t('test.defaultName', { n: (props.project.tests?.length ?? 0) + 1 }),
  }
  try {
    const r = await ask(props.project, props.dataset, q, names)
    if (r.ok) {
      message.value = { kind: 'ok', text: [t(`ask.made.${r.made.kind}`, { name: r.made.name }), r.via === 'claude' ? t('ask.viaClaude') : '', r.answer].filter(Boolean).join(' ') }
      question.value = ''
    } else message.value = { kind: 'error', text: [t(`ask.${r.reason}`), r.answer].filter(Boolean).join(' ') }
  } finally {
    busy.value = false
  }
}
function saveKey() {
  setKey(keyInput.value)
  keyInput.value = ''
  hasKey.value = !!getKey()
}
function removeKey() {
  setKey('')
  hasKey.value = false
}
</script>

<template>
  <div class="ask">
    <form class="row" @submit.prevent="submit">
      <label class="grow">
        <span class="sr-only">{{ $t('ask.label') }}</span>
        <input v-model="question" class="q" type="text" maxlength="500" :placeholder="$t('ask.placeholder')" :disabled="busy" />
      </label>
      <button class="btn" type="submit" :disabled="busy || !question.trim()">{{ busy ? $t('ask.busy') : $t('ask.go') }}</button>
    </form>
    <p v-if="message" class="msg" :class="message.kind" role="status">{{ message.text }}</p>
    <details class="key">
      <summary>{{ hasKey ? $t('ask.keySet') : $t('ask.keyTitle') }}</summary>
      <p class="hint">{{ $t('ask.keyHint') }}</p>
      <form v-if="!hasKey" class="row" @submit.prevent="saveKey">
        <label class="grow">
          <span class="sr-only">{{ $t('ask.keyLabel') }}</span>
          <input v-model="keyInput" class="q" type="password" autocomplete="off" spellcheck="false" :placeholder="$t('ask.keyLabel')" />
        </label>
        <button class="btn" type="submit" :disabled="!keyInput.trim()">{{ $t('ask.keySave') }}</button>
      </form>
      <button v-else class="btn" @click="removeKey">{{ $t('ask.keyRemove') }}</button>
    </details>
  </div>
</template>

<style scoped>
.ask { padding: 10px 16px 6px; border-bottom: 1px solid var(--border); display: flex; flex-direction: column; gap: 6px; }
.row { display: flex; gap: 8px; align-items: center; }
.grow { flex: 1; min-width: 0; }
.q { width: 100%; height: 32px; padding: 0 10px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); color: var(--text); font-size: 0.8125rem; box-sizing: border-box; }
.btn { height: 32px; padding: 0 12px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); font-size: 0.8125rem; white-space: nowrap; }
.btn:hover:not(:disabled) { background: var(--subtle); }
.msg { margin: 0; font-size: 0.75rem; line-height: 1.45; }
.msg.ok { color: var(--accent-dark); }
.msg.error { color: var(--danger-text); }
.key summary { font-size: 0.75rem; color: var(--muted); cursor: pointer; width: fit-content; }
.key[open] { display: flex; flex-direction: column; gap: 6px; }
.hint { margin: 0; font-size: 0.75rem; line-height: 1.45; color: var(--muted); }
.key .btn { width: fit-content; }
</style>
