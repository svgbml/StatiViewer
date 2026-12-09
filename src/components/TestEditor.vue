<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { seriesOptions } from '../charts/builder'
import type { Dataset } from '../data/dataset'
import { outputLocales } from '../output'
import en from '../locales/en.json'
import nl from '../locales/nl.json'
import { type TestKind, type TestOut, type TestWords, runTest } from '../stats/testOut'
import { toHtml, toPlainText } from '../tables/table'
import OutputLanguage from './OutputLanguage.vue'

const props = defineProps<{ dataset: Dataset; test: TestOut }>()
const emit = defineEmits<{ remove: [] }>()
const { locale } = useI18n()

const KINDS: TestKind[] = ['ttest', 'paired', 'anova', 'chisq']
const confirming = ref(false)
const copied = ref(false)

const loc = computed(() => outputLocales(locale.value, props.test))
// De zinnen rechtstreeks uit de vertaalbestanden: vue-i18n zou {a}, {p} enzovoort al leeg invullen.
const words = computed<TestWords>(() => (loc.value.words === 'en' ? en : nl).test.words)
/** Chi-kwadraat werkt op losse kolommen met tellingen; de andere toetsen ook op groepen herhalingen. */
const options = computed(() => seriesOptions(props.dataset).filter((o) => o.kind === 'number' && (props.test.kind !== 'chisq' || o.value.startsWith('c:'))))
const report = computed(() => runTest(props.dataset, props.test, loc.value.numbers, words.value))

function setKind(e: Event) {
  props.test.kind = (e.target as HTMLSelectElement).value as TestKind
  const allowed = options.value.map((o) => o.value)
  props.test.series = props.test.series.filter((s) => allowed.includes(s))
  if (props.test.kind !== 'anova' && props.test.kind !== 'chisq') props.test.series = props.test.series.slice(0, 2)
}
function toggle(value: string) {
  const s = props.test.series
  if (s.includes(value)) props.test.series = s.filter((v) => v !== value)
  else if ((props.test.kind === 'ttest' || props.test.kind === 'paired') && s.length >= 2) props.test.series = [s[1]!, value]
  else props.test.series = [...s, value]
}

async function copy() {
  const r = report.value
  if (!r) return
  const html = toHtml(r.table, props.test.caption, '') + `<p>${r.sentence.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</p>`
  const text = `${toPlainText(r.table)}\n\n${r.sentence}`
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([text], { type: 'text/plain' }) })])
  } catch {
    await navigator.clipboard.writeText(text)
  }
  copied.value = true
  setTimeout(() => (copied.value = false), 2000)
}
</script>

<template>
  <div class="editor">
    <div class="row">
      <label class="inline">
        {{ $t('test.kind') }}
        <select class="in" :value="test.kind" @change="setKind">
          <option v-for="k in KINDS" :key="k" :value="k">{{ $t(`test.kinds.${k}`) }}</option>
        </select>
      </label>
      <label v-if="test.kind === 'ttest'" class="inline check"><input v-model="test.welch" type="checkbox" />{{ $t('test.welch') }}</label>
    </div>
    <p class="hint">{{ $t(`test.hints.${test.kind}`) }}</p>
    <div class="row" role="group" :aria-label="$t('test.series')">
      <span class="label">{{ $t('test.series') }}</span>
      <button v-for="o in options" :key="o.value" class="chip" :class="{ on: test.series.includes(o.value) }" :aria-pressed="test.series.includes(o.value)" @click="toggle(o.value)">
        {{ o.label }}
      </button>
    </div>

    <div v-if="report" class="paper">
      <p v-if="test.caption" class="cap">{{ test.caption }}</p>
      <table class="r">
        <thead>
          <tr class="head">
            <th v-for="(h, i) in report.table.headers" :key="i" :class="report.table.align[i]">{{ h }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(r, i) in report.table.rows" :key="i">
            <td v-for="(c, j) in r" :key="j" :class="report.table.align[j]">{{ c }}</td>
          </tr>
        </tbody>
      </table>
      <p class="sentence">{{ report.sentence }}</p>
      <p v-if="report.warning" class="warn">{{ report.warning }}</p>
    </div>
    <p v-else class="hint empty">{{ $t('test.cannot') }}</p>

    <label class="fl">{{ $t('chart.caption') }}<input v-model="test.caption" class="in" type="text" /></label>
    <OutputLanguage :target="test" />

    <div class="row">
      <button class="btn-primary" :disabled="!report" @click="copy">{{ copied ? $t('table.copied') : $t('table.copy') }}</button>
      <span class="hint">{{ $t('test.copyHint') }}</span>
    </div>

    <div class="row foot">
      <label class="fl name">{{ $t('chart.name') }}<input v-model="test.name" class="in" type="text" /></label>
      <span class="spacer" />
      <template v-if="confirming">
        <span class="danger-text">{{ $t('chart.confirmRemove', { name: test.name }) }}</span>
        <button class="btn" @click="confirming = false">{{ $t('dataset.cancel') }}</button>
        <button class="btn danger" @click="emit('remove')">{{ $t('dataset.confirm') }}</button>
      </template>
      <button v-else class="btn quiet" @click="confirming = true">{{ $t('test.remove') }}</button>
    </div>
  </div>
</template>

<style scoped>
.editor { display: flex; flex-direction: column; gap: 14px; }
.row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.label, .inline { font-size: 13px; color: var(--text-2); }
.inline { display: flex; align-items: center; gap: 8px; }
.check input { width: 16px; height: 16px; accent-color: var(--accent); }
.fl { display: flex; flex-direction: column; gap: 4px; font-size: 12px; font-weight: 600; color: var(--text-2); }
.fl.name { width: 220px; }
.in { height: 34px; border: 1px solid var(--border-strong); border-radius: 8px; padding: 0 8px; font-size: 13px; font-weight: 400; color: var(--text); background: #FFFFFF; }
.in:focus { outline: none; border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-ring); }
.chip { display: inline-flex; align-items: center; height: 30px; padding: 0 12px; border-radius: 999px; border: 1px solid var(--border-strong); background: #FFFFFF; font-size: 12px; }
.chip.on { background: var(--accent-light); border-color: var(--accent); color: var(--accent-dark); font-weight: 600; }
.paper { background: #FFFFFF; border: 1px solid var(--border); border-radius: 12px; padding: 24px 28px; display: flex; flex-direction: column; gap: 12px; }
.cap { margin: 0; font-family: 'Times New Roman', Times, serif; font-size: 15px; }
.r { border-collapse: collapse; font-family: 'Times New Roman', Times, serif; font-size: 15px; font-variant-numeric: tabular-nums; }
.r th, .r td { padding: 5px 14px; white-space: nowrap; }
.r .right { text-align: right; }
.r .left { text-align: left; }
.r .head th { font-weight: 400; border-top: 1.5px solid #111827; border-bottom: 1px solid #111827; }
.r tbody tr:last-child td { border-bottom: 1.5px solid #111827; }
.sentence { margin: 0; font-family: 'Times New Roman', Times, serif; font-size: 15px; line-height: 1.5; }
.warn { margin: 0; padding: 8px 12px; border-radius: 8px; background: #FFF7ED; color: #9A3412; font-size: 13px; }
.hint { margin: 0; font-size: 12px; line-height: 1.5; color: var(--muted); }
.empty { padding: 16px; border: 1px dashed var(--border-strong); border-radius: 12px; }
.btn-primary { height: 40px; font-size: 14px; }
.btn { height: 32px; padding: 0 12px; border: 1px solid var(--border); border-radius: 8px; background: #FFFFFF; font-size: 13px; }
.btn.quiet { border-color: transparent; background: none; color: var(--text-2); }
.btn.danger { border: 0; background: var(--danger); color: #FFFFFF; font-weight: 600; }
.foot { align-items: flex-end; }
.spacer { flex: 1; }
.danger-text { font-size: 13px; color: #7F1D1D; }
</style>
