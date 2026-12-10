<script setup lang="ts">
import { outputNumber } from '../numbering'
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { Dataset } from '../data/dataset'
import { download, fileName } from '../data/download'
import en from '../locales/en.json'
import nl from '../locales/nl.json'
import { outputLocales } from '../output'
import { type TestOut, testRows } from '../stats/testOut'
import OutputLanguage from './OutputLanguage.vue'
import { type TableKind, type TableOut, type TableStyle, TABLE_STYLES, buildTable, tableColumns, toHtml, toPlainText, toTableCsv } from '../tables/table'
import { tableWords } from '../tables/words'

const props = defineProps<{ dataset: Dataset; table: TableOut; tests?: TestOut[] }>()
const emit = defineEmits<{ remove: [] }>()
const { t, locale } = useI18n()

const KINDS: TableKind[] = ['means', 'data', 'summary', 'tests']
const OPTIONS = ['total', 'meanSd', 'letters', 'merge', 'firstLine', 'unitsInCells', 'halves'] as const
const confirming = ref(false)
const copied = ref(false)

const loc = computed(() => outputLocales(locale.value, props.table))
const words = computed(() => tableWords(t, loc.value.words))
const columns = computed(() => tableColumns(props.dataset, props.table.kind, words.value, props.table))
const rows = computed(() => (props.table.kind === 'tests' ? testRows(props.dataset, props.tests ?? [], loc.value.numbers, (loc.value.words === 'en' ? en : nl).test.words, props.table.correction) : []))
const built = computed(() => buildTable(props.dataset, props.table, loc.value.numbers, words.value, rows.value))
const prefix = computed(() => t('table.prefix', { n: outputNumber(props.table.id)?.n ?? 1 }, { locale: loc.value.words }))
const style = computed<TableStyle>(() => props.table.style ?? 'apa')
const render = computed(() => ({ style: style.value, merge: !!props.table.merge, firstLine: !!props.table.firstLine }))
// De voorbeeldweergave is precies de HTML die gekopieerd wordt (ADR 0015); alle tekst erin is geëscapet.
const html = computed(() => toHtml(built.value, prefix.value, props.table.caption, render.value))
/** Welke opties bij deze inhoud iets doen. */
const shown = computed(() =>
  OPTIONS.filter((o) => {
    const k = props.table.kind
    if (o === 'meanSd' || o === 'letters') return k === 'means' && (o === 'meanSd' || props.dataset.groups.length > 0)
    if (o === 'halves') return k === 'data' || k === 'means'
    if (o === 'total' || o === 'unitsInCells') return k === 'data' || k === 'means'
    return k !== 'summary' || o !== 'merge'
  }),
)
const textColumns = computed(() => columns.value.filter((c) => !c.numeric))
const italicKeys = computed(() => built.value.keys.filter((_, i) => built.value.italic?.[i]))
function setCorrection(e: Event) {
  const v = (e.target as HTMLSelectElement).value
  if (v === 'holm' || v === 'bonferroni') props.table.correction = v
  else delete props.table.correction
}
const rowsBased = computed(() => props.table.kind === 'data' || props.table.kind === 'means')

function setKind(e: Event) {
  props.table.kind = (e.target as HTMLSelectElement).value as TableKind
  props.table.columns = null
  props.table.decimals = {}
  props.table.spans = null
  props.table.joins = []
  props.table.splits = []
}
function setStyle(e: Event) {
  props.table.style = (e.target as HTMLSelectElement).value as TableStyle
}
function isOn(key: string) {
  return !props.table.columns || props.table.columns.includes(key)
}
function toggle(key: string) {
  const current = props.table.columns ?? columns.value.map((c) => c.key)
  const next = current.includes(key) ? current.filter((k) => k !== key) : columns.value.map((c) => c.key).filter((k) => k === key || current.includes(k))
  props.table.columns = next.length === columns.value.length ? null : next
}
function toggleItalic(key: string) {
  const now = italicKeys.value
  props.table.italic = now.includes(key) ? now.filter((k) => k !== key) : [...now, key]
}
function step(key: string, current: number, delta: number) {
  props.table.decimals[key] = Math.min(8, Math.max(0, current + delta))
}

// Kopjes: null is automatisch (uit de groepen), [] is geen kopjes.
const spanForm = ref({ label: '', from: '', to: '' })
function addSpan() {
  const f = spanForm.value
  if (!f.label.trim() || !f.from || !f.to) return
  const keys = built.value.keys
  const [from, to] = keys.indexOf(f.from) <= keys.indexOf(f.to) ? [f.from, f.to] : [f.to, f.from]
  props.table.spans = [...(props.table.spans ?? []), { label: f.label.trim(), from, to }]
  spanForm.value = { label: '', from: '', to: '' }
}
function removeSpan(i: number) {
  const next = (props.table.spans ?? []).filter((_, j) => j !== i)
  props.table.spans = next.length ? next : []
}
function header(key: string) {
  const i = built.value.keys.indexOf(key)
  return i >= 0 ? built.value.headers[i] || key : (columns.value.find((c) => c.key === key)?.label ?? key)
}

const joinForm = ref({ a: '', b: '', sep: ' ' })
function addJoin() {
  const f = joinForm.value
  if (!f.a || !f.b || f.a === f.b) return
  ;(props.table.joins ??= []).push({ ...f })
  joinForm.value = { a: '', b: '', sep: ' ' }
}
const splitForm = ref({ key: '', sep: ';' })
function addSplit() {
  const f = splitForm.value
  if (!f.key || !f.sep) return
  ;(props.table.splits ??= []).push({ ...f })
  splitForm.value = { key: '', sep: ';' }
}

async function copy() {
  try {
    await navigator.clipboard.write([
      new ClipboardItem({ 'text/html': new Blob([html.value], { type: 'text/html' }), 'text/plain': new Blob([toPlainText(built.value)], { type: 'text/plain' }) }),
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
function setHeat(e: Event) {
  const v = (e.target as HTMLSelectElement).value
  props.table.heat = v === 'columns' || v === 'table' ? v : null
}
/** De tabel als afbeelding (171): SVG met gemeten tekstbreedtes, PNG via een canvas op 300 dpi. */
const imgFormat = ref<'png' | 'svg'>('png')
async function exportImage() {
  const { tableSvg } = await import('../tables/extras')
  const ctx = document.createElement('canvas').getContext('2d')!
  const measure = (s: string, bold: boolean) => {
    ctx.font = `${bold ? '700 ' : ''}13px "Times New Roman", Times, serif`
    return ctx.measureText(s).width
  }
  const svg = tableSvg(built.value, prefix.value, props.table.caption, style.value, measure)
  if (imgFormat.value === 'svg') return download(svg, fileName(props.table.name, 'svg'), 'image/svg+xml')
  const { svgToPng } = await import('../charts/schema')
  const { setPngDpi } = await import('../export/image')
  const blob = await svgToPng(svg, 300 / 96)
  download(new Blob([setPngDpi(new Uint8Array(await blob.arrayBuffer()), 300) as BlobPart], { type: 'image/png' }), fileName(props.table.name, 'png'), 'image/png')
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
      <label class="inline">
        {{ $t('table.style') }}
        <select class="in" :value="style" @change="setStyle">
          <option v-for="s in TABLE_STYLES" :key="s" :value="s">{{ $t(`table.styles.${s}`) }}</option>
        </select>
      </label>
    </div>
    <div class="row" role="group" :aria-label="$t('table.columns')">
      <span class="label">{{ $t('table.columns') }}</span>
      <button v-for="c in columns" :key="c.key" class="chip" :class="{ on: isOn(c.key) }" :aria-pressed="isOn(c.key)" @click="toggle(c.key)">{{ c.label }}</button>
    </div>
    <div class="row" role="group" :aria-label="$t('table.options')">
      <span class="label">{{ $t('table.options') }}</span>
      <label v-for="o in shown" :key="o" class="check"><input v-model="table[o]" type="checkbox" />{{ $t(`table.opt.${o}`) }}</label>
      <label v-if="table.kind === 'tests'" class="check">{{ $t('table.correction') }}
        <select class="in" :value="table.correction ?? ''" @change="setCorrection">
          <option value="">{{ $t('table.corrections.none') }}</option>
          <option value="holm">Holm</option>
          <option value="bonferroni">Bonferroni</option>
        </select>
      </label>
    </div>
    <p v-if="table.kind === 'tests' && table.correction" class="hint">{{ $t('table.correctionHint') }}</p>
    <p v-if="table.letters && table.kind === 'means'" class="hint">{{ $t('table.lettersHint') }}</p>
    <div class="row">
      <label class="inline">
        {{ $t('table.heat') }}
        <select class="in" :value="table.heat ?? ''" @change="setHeat">
          <option value="">{{ $t('table.heats.none') }}</option>
          <option value="columns">{{ $t('table.heats.columns') }}</option>
          <option value="table">{{ $t('table.heats.table') }}</option>
        </select>
      </label>
    </div>
    <div v-if="rowsBased && textColumns.length" class="row" role="group" :aria-label="$t('table.italic')">
      <span class="label">{{ $t('table.italic') }}</span>
      <button v-for="c in textColumns" :key="c.key" class="chip" :class="{ on: italicKeys.includes(c.key) }" :aria-pressed="italicKeys.includes(c.key)" @click="toggleItalic(c.key)"><i>{{ c.label }}</i></button>
    </div>

    <div v-if="built.decimals.some((d, i) => built.align[i] === 'right' && table.kind !== 'tests')" class="row" role="group" :aria-label="$t('table.decimals')">
      <span class="label">{{ $t('table.decimals') }}</span>
      <template v-for="(d, i) in built.decimals" :key="built.keys[i]">
        <span v-if="built.align[i] === 'right' && built.keys[i]" class="dec">
          <span class="dn">{{ built.headers[i] }}</span>
          <button class="st" :aria-label="$t('table.fewer', { name: built.headers[i] })" @click="step(built.keys[i]!, d ?? 2, -1)">−</button>
          <span>{{ d ?? $t('chart.auto') }}</span>
          <button class="st" :aria-label="$t('table.more', { name: built.headers[i] })" @click="step(built.keys[i]!, d ?? 2, 1)">+</button>
        </span>
      </template>
    </div>

    <div class="paper on-paper">
      <!-- eslint-disable-next-line vue/no-v-html -->
      <div class="scroll preview" v-html="html" />
      <p v-if="table.kind === 'summary'" class="hint">{{ $t('table.summaryHint') }}</p>
      <p v-if="table.kind === 'tests' && !rows.length" class="hint">{{ $t('table.noTests') }}</p>
    </div>

    <details v-if="rowsBased" class="more">
      <summary>{{ $t('table.spans') }}</summary>
      <p class="hint">{{ $t('table.spansHint') }}</p>
      <div class="row">
        <button class="chip" :class="{ on: table.spans == null }" @click="table.spans = null">{{ $t('table.autoSpans') }}</button>
        <button class="chip" :class="{ on: Array.isArray(table.spans) && !table.spans.length }" @click="table.spans = []">{{ $t('table.noSpans') }}</button>
      </div>
      <ul v-if="table.spans?.length" class="list">
        <li v-for="(s, i) in table.spans" :key="i">
          <b>{{ s.label }}</b>: {{ header(s.from) }} – {{ header(s.to) }}
          <button class="btn quiet" :aria-label="$t('table.removeSpan', { label: s.label })" @click="removeSpan(i)">×</button>
        </li>
      </ul>
      <div class="row">
        <label class="fl">{{ $t('table.spanLabel') }}<input v-model="spanForm.label" class="in" type="text" /></label>
        <label class="fl">{{ $t('table.spanFrom') }}
          <select v-model="spanForm.from" class="in"><option v-for="(k, i) in built.keys" :key="k" :value="k">{{ built.headers[i] }}</option></select>
        </label>
        <label class="fl">{{ $t('table.spanTo') }}
          <select v-model="spanForm.to" class="in"><option v-for="(k, i) in built.keys" :key="k" :value="k">{{ built.headers[i] }}</option></select>
        </label>
        <button class="btn" :disabled="!spanForm.label.trim() || !spanForm.from || !spanForm.to" @click="addSpan">{{ $t('table.addSpan') }}</button>
      </div>
    </details>

    <details v-if="rowsBased" class="more">
      <summary>{{ $t('table.joinSplit') }}</summary>
      <ul v-if="table.joins?.length || table.splits?.length" class="list">
        <li v-for="(j, i) in table.joins" :key="`j${i}`">
          {{ header(j.a) }} “{{ j.sep }}” {{ header(j.b) }}
          <button class="btn quiet" :aria-label="$t('table.undoJoin', { a: header(j.a), b: header(j.b) })" @click="table.joins!.splice(i, 1)">×</button>
        </li>
        <li v-for="(sp, i) in table.splits" :key="`s${i}`">
          {{ header(sp.key) }} ÷ “{{ sp.sep }}”
          <button class="btn quiet" :aria-label="$t('table.undoSplit', { name: header(sp.key) })" @click="table.splits!.splice(i, 1)">×</button>
        </li>
      </ul>
      <div class="row">
        <span class="label">{{ $t('table.join') }}</span>
        <select v-model="joinForm.a" class="in" :aria-label="$t('table.join')"><option v-for="c in columns" :key="c.key" :value="c.key">{{ c.label }}</option></select>
        <input v-model="joinForm.sep" class="in sep" type="text" :aria-label="$t('table.separator')" />
        <select v-model="joinForm.b" class="in" :aria-label="$t('table.join')"><option v-for="c in columns" :key="c.key" :value="c.key">{{ c.label }}</option></select>
        <button class="btn" :disabled="!joinForm.a || !joinForm.b || joinForm.a === joinForm.b" @click="addJoin">{{ $t('table.join') }}</button>
      </div>
      <div class="row">
        <span class="label">{{ $t('table.split') }}</span>
        <select v-model="splitForm.key" class="in" :aria-label="$t('table.split')"><option v-for="c in textColumns" :key="c.key" :value="c.key">{{ c.label }}</option></select>
        <input v-model="splitForm.sep" class="in sep" type="text" :aria-label="$t('table.separator')" />
        <button class="btn" :disabled="!splitForm.key || !splitForm.sep" @click="addSplit">{{ $t('table.split') }}</button>
      </div>
    </details>

    <label class="fl">{{ $t('chart.caption') }}<input v-model="table.caption" class="in" type="text" /></label>
    <label class="fl">{{ $t('table.notes') }}<textarea v-model="table.notes" class="in area" rows="2" :placeholder="$t('table.notesPlaceholder')" /></label>
    <OutputLanguage :target="table" />

    <div class="row">
      <button class="btn-primary" @click="copy">{{ copied ? $t('table.copied') : $t('table.copy') }}</button>
      <button class="btn" @click="exportCsv">CSV</button>
      <button class="btn" @click="exportExcel">Excel</button>
      <select v-model="imgFormat" class="in" :aria-label="$t('table.imageFormat')"><option value="png">PNG</option><option value="svg">SVG</option></select>
      <button class="btn" @click="exportImage">{{ $t('table.asImage') }}</button>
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
.label, .inline { font-size: 0.8125rem; color: var(--text-2); }
.inline { display: flex; align-items: center; gap: 8px; }
.fl { display: flex; flex-direction: column; gap: 4px; font-size: 0.75rem; font-weight: 600; color: var(--text-2); }
.fl.name { width: 220px; }
.in { height: 34px; border: 1px solid var(--border-strong); border-radius: 8px; padding: 0 8px; font-size: 0.8125rem; font-weight: 400; color: var(--text); background: var(--surface); }
.in:focus { outline: none; border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-ring); }
.chip { display: inline-flex; align-items: center; height: 30px; padding: 0 12px; border-radius: 999px; border: 1px solid var(--border-strong); background: var(--surface); font-size: 0.75rem; }
.chip.on { background: var(--accent-light); border-color: var(--accent); color: var(--accent-dark); font-weight: 600; }
.paper { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 24px 28px; display: flex; flex-direction: column; gap: 8px; }
.scroll { overflow-x: auto; }
.preview { font-family: 'Times New Roman', Times, serif; font-size: 0.9375rem; font-variant-numeric: tabular-nums; }
.preview :deep(p) { margin: 0 0 6px; }
.preview :deep(td), .preview :deep(th) { white-space: nowrap; }
.check { display: inline-flex; align-items: center; gap: 6px; font-size: 0.8125rem; color: var(--text); }
.dn { color: var(--text); max-width: 160px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dec { padding: 2px 8px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); }
.more { border: 1px solid var(--border); border-radius: 10px; padding: 8px 12px; display: flex; flex-direction: column; gap: 8px; }
.more summary { cursor: pointer; font-size: 0.8125rem; font-weight: 600; color: var(--text-2); }
.more[open] { gap: 10px; }
.list { margin: 4px 0; padding-left: 18px; font-size: 0.8125rem; }
.sep { width: 56px; }
.in.area { height: auto; padding: 6px 8px; font-family: inherit; resize: vertical; }
.dec { display: inline-flex; align-items: center; gap: 4px; font-size: 0.75rem; color: var(--text-2); font-weight: 400; }
.st { width: 24px; height: 24px; border: 1px solid var(--border); border-radius: 6px; background: var(--surface); font-size: 0.875rem; line-height: 1; padding: 0; }
.st:hover { background: var(--subtle); }
.hint { margin: 0; font-size: 0.75rem; color: var(--muted); }
.btn-primary { height: 40px; font-size: 0.875rem; }
.btn { height: 40px; padding: 0 14px; border: 1px solid var(--border); border-radius: 10px; background: var(--surface); font-size: 0.875rem; }
.btn.quiet { height: 32px; border-color: transparent; background: none; color: var(--text-2); font-size: 0.8125rem; }
.btn.danger { height: 32px; border: 0; background: var(--danger); color: var(--on-danger); font-weight: 600; font-size: 0.8125rem; }
.foot { align-items: flex-end; }
.spacer { flex: 1; }
.warn { font-size: 0.8125rem; color: var(--danger-text); }
</style>
