<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { Dataset } from '../data/dataset'
import { download, fileName } from '../data/download'
import { outputLocales } from '../output'
import OutputLanguage from './OutputLanguage.vue'
import { type TableKind, type TableOut, type Words, buildTable, tableColumns, toHtml, toPlainText, toTableCsv } from '../tables/table'

const props = defineProps<{ dataset: Dataset; table: TableOut; number: number }>()
const emit = defineEmits<{ remove: [] }>()
const { t, locale } = useI18n()

const KINDS: TableKind[] = ['means', 'data', 'summary']
const confirming = ref(false)
const copied = ref(false)

const loc = computed(() => outputLocales(locale.value, props.table))
const words = computed<Words>(() => {
  const o = { locale: loc.value.words }
  return {
    mean: t('stats.mean', {}, o),
    sd: t('stats.sd', {}, o),
    n: t('stats.n', {}, o),
    median: t('stats.median', {}, o),
    min: t('stats.min', {}, o),
    max: t('stats.max', {}, o),
    allReplicates: t('stats.allReplicates', { name: '{name}' }, o),
  }
})
const columns = computed(() => tableColumns(props.dataset, props.table.kind, words.value))
const built = computed(() => buildTable(props.dataset, props.table, loc.value.numbers, words.value))
const prefix = computed(() => t('table.prefix', { n: props.number }, { locale: loc.value.words }))

function setKind(e: Event) {
  props.table.kind = (e.target as HTMLSelectElement).value as TableKind
  props.table.columns = null
  props.table.decimals = {}
}
function isOn(key: string) {
  return !props.table.columns || props.table.columns.includes(key)
}
function toggle(key: string) {
  const current = props.table.columns ?? columns.value.map((c) => c.key)
  const next = current.includes(key) ? current.filter((k) => k !== key) : columns.value.map((c) => c.key).filter((k) => k === key || current.includes(k))
  props.table.columns = next.length === columns.value.length ? null : next
}
function step(key: string, current: number, delta: number) {
  props.table.decimals[key] = Math.min(8, Math.max(0, current + delta))
}

async function copy() {
  const html = toHtml(built.value, prefix.value, props.table.caption)
  try {
    await navigator.clipboard.write([
      new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([toPlainText(built.value)], { type: 'text/plain' }) }),
    ])
  } catch {
    await navigator.clipboard.writeText(toPlainText(built.value))
  }
  copied.value = true
  setTimeout(() => (copied.value = false), 2000)
}
function exportCsv() {
  download(toTableCsv(built.value), fileName(props.table.name, 'csv'), 'text/csv;charset=utf-8')
}
async function exportExcel() {
  const { writeTableWorkbook } = await import('../data/excel')
  download(writeTableWorkbook(built.value, props.table.name), fileName(props.table.name, 'xlsx'), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
}
</script>

<template>
  <div class="editor">
    <div class="row">
      <label class="inline">
        {{ $t('table.content') }}
        <select class="in" :value="table.kind" @change="setKind">
          <option v-for="k in KINDS" :key="k" :value="k">{{ $t(`table.kinds.${k}`) }}</option>
        </select>
      </label>
    </div>
    <div class="row" role="group" :aria-label="$t('table.columns')">
      <span class="label">{{ $t('table.columns') }}</span>
      <button v-for="c in columns" :key="c.key" class="chip" :class="{ on: isOn(c.key) }" :aria-pressed="isOn(c.key)" @click="toggle(c.key)">{{ c.label }}</button>
    </div>

    <div class="paper">
      <p class="cap"><b>{{ prefix }}</b> {{ table.caption }}</p>
      <div class="scroll">
        <table class="r">
          <thead>
            <tr class="steps">
              <th v-for="(d, i) in built.decimals" :key="built.keys[i]" :class="built.align[i]">
                <span v-if="built.align[i] === 'right'" class="dec">
                  <button class="st" :aria-label="$t('table.fewer', { name: built.headers[i] })" @click="step(built.keys[i]!, d ?? 2, -1)">−</button>
                  <span :title="$t('table.decimals')">{{ d ?? $t('chart.auto') }}</span>
                  <button class="st" :aria-label="$t('table.more', { name: built.headers[i] })" @click="step(built.keys[i]!, d ?? 2, 1)">+</button>
                </span>
              </th>
            </tr>
            <tr class="head">
              <th v-for="(h, i) in built.headers" :key="i" :class="built.align[i]">{{ h }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(r, i) in built.rows" :key="i">
              <td v-for="(c, j) in r" :key="j" :class="built.align[j]">{{ c }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-if="table.kind === 'summary'" class="hint">{{ $t('table.summaryHint') }}</p>
    </div>

    <label class="fl">{{ $t('chart.caption') }}<input v-model="table.caption" class="in" type="text" /></label>
    <OutputLanguage :target="table" />

    <div class="row">
      <button class="btn-primary" @click="copy">{{ copied ? $t('table.copied') : $t('table.copy') }}</button>
      <button class="btn" @click="exportCsv">CSV</button>
      <button class="btn" @click="exportExcel">Excel</button>
      <span class="hint">{{ $t('table.copyHint') }}</span>
    </div>

    <div class="row foot">
      <label class="fl name">{{ $t('chart.name') }}<input v-model="table.name" class="in" type="text" /></label>
      <span class="spacer" />
      <template v-if="confirming">
        <span class="warn">{{ $t('chart.confirmRemove', { name: table.name }) }}</span>
        <button class="btn" @click="confirming = false">{{ $t('dataset.cancel') }}</button>
        <button class="btn danger" @click="emit('remove')">{{ $t('dataset.confirm') }}</button>
      </template>
      <button v-else class="btn quiet" @click="confirming = true">{{ $t('table.remove') }}</button>
    </div>
  </div>
</template>

<style scoped>
.editor { display: flex; flex-direction: column; gap: 14px; }
.row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.label, .inline { font-size: 13px; color: var(--text-2); }
.inline { display: flex; align-items: center; gap: 8px; }
.fl { display: flex; flex-direction: column; gap: 4px; font-size: 12px; font-weight: 600; color: var(--text-2); }
.fl.name { width: 220px; }
.in { height: 34px; border: 1px solid var(--border-strong); border-radius: 8px; padding: 0 8px; font-size: 13px; font-weight: 400; color: var(--text); background: #FFFFFF; }
.in:focus { outline: none; border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-ring); }
.chip { display: inline-flex; align-items: center; height: 30px; padding: 0 12px; border-radius: 999px; border: 1px solid var(--border-strong); background: #FFFFFF; font-size: 12px; }
.chip.on { background: var(--accent-light); border-color: var(--accent); color: var(--accent-dark); font-weight: 600; }
.paper { background: #FFFFFF; border: 1px solid var(--border); border-radius: 12px; padding: 24px 28px; display: flex; flex-direction: column; gap: 8px; }
.cap { margin: 0; font-family: 'Times New Roman', Times, serif; font-size: 15px; }
.scroll { overflow-x: auto; }
.r { border-collapse: collapse; font-family: 'Times New Roman', Times, serif; font-size: 15px; font-variant-numeric: tabular-nums; min-width: 60%; }
.r th, .r td { padding: 5px 14px; white-space: nowrap; }
.r .right { text-align: right; }
.r .left { text-align: left; }
.r .head th { font-weight: 400; border-top: 1.5px solid #111827; border-bottom: 1px solid #111827; vertical-align: bottom; }
.r tbody tr:last-child td { border-bottom: 1.5px solid #111827; }
.steps th { padding: 0 6px 8px; font-family: 'Figtree Variable', system-ui, sans-serif; }
.dec { display: inline-flex; align-items: center; gap: 4px; font-size: 12px; color: var(--text-2); font-weight: 400; }
.st { width: 24px; height: 24px; border: 1px solid var(--border); border-radius: 6px; background: #FFFFFF; font-size: 14px; line-height: 1; padding: 0; }
.st:hover { background: var(--subtle); }
.hint { margin: 0; font-size: 12px; color: var(--muted); }
.btn-primary { height: 40px; font-size: 14px; }
.btn { height: 40px; padding: 0 14px; border: 1px solid var(--border); border-radius: 10px; background: #FFFFFF; font-size: 14px; }
.btn.quiet { height: 32px; border-color: transparent; background: none; color: var(--text-2); font-size: 13px; }
.btn.danger { height: 32px; border: 0; background: var(--danger); color: #FFFFFF; font-weight: 600; font-size: 13px; }
.foot { align-items: flex-end; }
.spacer { flex: 1; }
.warn { font-size: 13px; color: #7F1D1D; }
</style>
