<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { type Dataset, datasetFromRows, emptyDataset, parseNumber, parseTable, tidy } from '../data/dataset'
import { TEMPLATE_CHART, type TemplateId, templateDataset } from '../data/templates'
import type { ChartType } from '../charts/builder'
import type { Project } from '../projects'

const props = defineProps<{ project: Project; canCancel: boolean }>()
const emit = defineEmits<{ create: [Dataset, ChartType?]; cancel: [] }>()
const { t, locale } = useI18n()

type Source = 'paste' | 'csv' | 'excel'
interface Sheet {
  name: string
  rows: string[][]
}

const source = ref<Source | null>(null)
const pasteText = ref('')
const file = ref('')
const sheets = ref<Sheet[]>([])
const sheetIndex = ref(0)
const error = ref('')
const headerRow = ref(true)
const name = ref('')
const input = ref<HTMLInputElement>()

const defaultName = () => t('import.defaultName', { n: props.project.datasets.length + 1 })

const rows = computed(() => {
  if (source.value === 'paste') return parseTable(pasteText.value, 'paste')
  return tidy(sheets.value[sheetIndex.value]?.rows ?? [])
})
const preview = computed(() => datasetFromRows(name.value, rows.value, headerRow.value, t('dataset.column')))
const counts = computed(() => {
  const numeric = preview.value.columns.map((c) => c.kind === 'number')
  const cells = preview.value.rows.flatMap((r) => r.filter((c, i) => numeric[i] && c.trim() !== ''))
  return { cells: cells.length, numbers: cells.filter((c) => parseNumber(c) !== null).length }
})
const columnLetters = computed(() => Array.from({ length: rows.value[0]?.length ?? 0 }, (_, i) => letter(i)))

// Kolomnamen staan in de eerste rij als daar tekst staat die geen getal is.
watch(rows, (r) => {
  headerRow.value = r.length > 1 && (r[0] ?? []).some((c) => c.trim() !== '' && parseNumber(c) === null)
})
watch(sheetIndex, (i) => {
  if (source.value === 'excel') name.value = sheets.value[i]?.name ?? defaultName()
})

function letter(i: number): string {
  return (i >= 26 ? letter(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26))
}

function choose(s: Source) {
  error.value = ''
  if (s === 'paste') {
    source.value = s
    name.value = defaultName()
  } else input.value?.click()
}
function back() {
  source.value = null
  sheets.value = []
  pasteText.value = ''
  error.value = ''
}
const TEMPLATES: TemplateId[] = ['standard', 'growth', 'groups']
function fromTemplate(id: TemplateId) {
  emit('create', templateDataset(id, t(`import.template.${id}`), locale.value), TEMPLATE_CHART[id])
}

function typeOwn() {
  emit('create', emptyDataset(defaultName(), t('dataset.column')))
}

function decode(buffer: ArrayBuffer) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer)
  } catch {
    return new TextDecoder('windows-1252').decode(buffer)
  }
}

async function onFile(e: Event) {
  const f = (e.target as HTMLInputElement).files?.[0]
  ;(e.target as HTMLInputElement).value = ''
  if (!f) return
  error.value = ''
  try {
    const buffer = await f.arrayBuffer()
    const base = f.name.replace(/\.[^.]+$/, '')
    if (/\.csv$|\.txt$|\.tsv$/i.test(f.name)) {
      source.value = 'csv'
      sheets.value = [{ name: base, rows: parseTable(decode(buffer)) }]
      name.value = base
    } else {
      // SheetJS is groot; laad hem pas als iemand een Excelbestand opent.
      const { readWorkbook } = await import('../data/excel')
      source.value = 'excel'
      sheets.value = readWorkbook(buffer, locale.value === 'nl' ? ',' : '.')
      const first = sheets.value.findIndex((s) => tidy(s.rows).length > 0)
      sheetIndex.value = Math.max(first, 0)
      name.value = sheets.value[sheetIndex.value]?.name ?? base
    }
    file.value = f.name
  } catch {
    error.value = t('import.readError')
    source.value = null
    sheets.value = []
  }
}

function sheetMeta(s: Sheet) {
  const r = tidy(s.rows)
  if (!r.length) return t('import.sheetEmpty')
  const parts = [t('import.sheetSize', { rows: r.length, cols: r[0]!.length })]
  if (!r.flat().some((c) => parseNumber(c) !== null)) parts.push(t('import.sheetTextOnly'))
  if (props.project.datasets.some((d) => d.name === s.name)) parts.push(t('import.sheetExists'))
  return parts.join(' · ')
}

function create() {
  if (!rows.value.length || !name.value.trim()) return
  emit('create', datasetFromRows(name.value.trim(), rows.value, headerRow.value, t('dataset.column')))
}

const PREVIEW_ROWS = 30
</script>

<template>
  <div class="import">
    <input ref="input" type="file" accept=".csv,.tsv,.txt,.xlsx,.xls,.ods" hidden @change="onFile" />

    <section v-if="!source" class="choose" aria-labelledby="imp-titel">
      <h1 id="imp-titel">{{ $t('import.choose') }}</h1>
      <div class="tiles">
        <button class="tile" @click="choose('paste')">
          <span class="ic"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="8" y="3" width="8" height="4" rx="1" /><path d="M8 5H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" /></svg></span>
          {{ $t('import.paste') }}
        </button>
        <button class="tile" @click="choose('csv')">
          <span class="ic"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5" /></svg></span>
          {{ $t('import.csv') }}
        </button>
        <button class="tile" @click="choose('excel')">
          <span class="ic"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 10h18M9 4v16" /></svg></span>
          {{ $t('import.excel') }}
        </button>
        <button class="tile" @click="typeOwn">
          <span class="ic"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z" /></svg></span>
          {{ $t('import.type') }}
        </button>
      </div>
      <h2 class="sub">{{ $t('import.templates') }}</h2>
      <div class="tiles">
        <button v-for="id in TEMPLATES" :key="id" class="tile tpl" @click="fromTemplate(id)">
          <span class="tpl-name">{{ $t(`import.template.${id}`) }}</span>
          <span class="tpl-hint">{{ $t(`import.template.${id}Hint`) }}</span>
        </button>
      </div>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <p class="local">{{ $t('import.local') }}</p>
      <button v-if="canCancel" class="btn" @click="emit('cancel')">{{ $t('import.cancel') }}</button>
    </section>

    <template v-else>
      <section class="settings" aria-labelledby="imp-titel">
        <div class="head">
          <h1 id="imp-titel">{{ source === 'paste' ? $t('import.paste') : source === 'csv' ? $t('import.csv') : $t('import.excel') }}</h1>
          <div v-if="file && source !== 'paste'" class="file">
            <span>{{ file }}</span>
            <button class="link" @click="input?.click()">{{ $t('import.otherFile') }}</button>
          </div>
        </div>

        <label v-if="source === 'paste'" class="field">
          <span class="hint">{{ $t('import.pasteHint') }}</span>
          <span class="sr-only">{{ $t('import.pasteLabel') }}</span>
          <textarea v-model="pasteText" class="paste" rows="6" autofocus spellcheck="false" />
        </label>

        <div v-if="source === 'excel' && sheets.length > 1" role="radiogroup" :aria-label="$t('import.chooseSheet')" class="sheets">
          <span class="label">{{ $t('import.chooseSheet') }}</span>
          <button v-for="(s, i) in sheets" :key="s.name" class="sh" role="radio" :aria-checked="i === sheetIndex" @click="sheetIndex = i">
            <span class="rd"><span v-if="i === sheetIndex" /></span>
            <span class="sh-text"><span class="sh-name">{{ s.name }}</span><span class="sh-meta">{{ sheetMeta(s) }}</span></span>
          </button>
        </div>

        <p v-if="error" class="error" role="alert">{{ error }}</p>

        <template v-if="rows.length">
          <label class="field">
            <span class="label">{{ $t('import.name') }}</span>
            <input v-model="name" class="input" type="text" />
          </label>
          <label class="check"><input v-model="headerRow" type="checkbox" />{{ $t('import.headerRow') }}</label>
          <div class="recognized">
            <span class="label">{{ $t('import.recognized') }}</span>
            <div class="chips">
              <span v-for="c in preview.columns" :key="c.id" class="chip" :class="{ text: c.kind === 'text' }">
                {{ c.name }}<template v-if="c.unit"> · <b>{{ c.unit }}</b></template>
              </span>
            </div>
            <span class="hint">{{ $t('import.cellsRead', counts) }}</span>
          </div>
        </template>
        <p v-else-if="source !== 'paste' && !error && sheets.length" class="hint">{{ $t('import.noData') }}</p>

        <div class="actions">
          <button class="btn" @click="back">{{ $t('import.back') }}</button>
          <button class="btn-primary" :disabled="!rows.length || !name.trim()" @click="create">{{ $t('import.create') }}</button>
        </div>
      </section>

      <section v-if="rows.length" class="preview" :aria-label="$t('import.preview')">
        <div class="preview-head">
          <span>{{ $t('import.preview') }}</span>
          <span v-if="headerRow" class="mark"><span class="swatch" />{{ $t('import.headerMark') }}</span>
        </div>
        <div class="scroll">
          <table class="x">
            <thead>
              <tr><th class="rn" /><th v-for="l in columnLetters" :key="l">{{ l }}</th></tr>
            </thead>
            <tbody>
              <tr v-for="(r, i) in rows.slice(0, PREVIEW_ROWS)" :key="i" :class="{ hdr: headerRow && i === 0 }">
                <td class="rn">{{ i + 1 }}</td>
                <td v-for="(c, j) in r" :key="j">{{ c }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-if="rows.length > PREVIEW_ROWS" class="hint">{{ $t('import.previewMore', { n: rows.length - PREVIEW_ROWS }) }}</p>
        <p class="hint">{{ $t('import.local') }}</p>
      </section>
    </template>
  </div>
</template>

<style scoped>
.import { flex: 1; display: flex; flex-wrap: wrap; min-height: 0; }
h1 { margin: 0; font-size: 22px; letter-spacing: -.01em; }
.choose { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 20px; padding: 48px; text-align: center; }
.tiles { display: grid; grid-template-columns: repeat(2, minmax(0, 220px)); gap: 10px; }
.tile { display: flex; align-items: center; gap: 12px; padding: 14px 16px; border: 1px solid var(--border); border-radius: 12px; background: #FFFFFF; font-size: 15px; font-weight: 600; text-align: left; }
.sub { margin: 8px 0 0; font-size: 14px; font-weight: 600; color: var(--text-2); }
.tile.tpl { flex-direction: column; align-items: flex-start; gap: 2px; padding: 12px 16px; }
.tpl-name { font-size: 14px; }
.tpl-hint { font-size: 12px; font-weight: 400; color: var(--muted); }
.tile:hover { border-color: var(--accent); background: var(--accent-light); }
.ic { width: 34px; height: 34px; border-radius: 9px; background: var(--accent-light); color: var(--accent); display: flex; align-items: center; justify-content: center; flex: none; }
.local { max-width: 440px; margin: 0; font-size: 13px; line-height: 1.5; color: var(--muted); }
.settings { flex: 1 1 380px; max-width: 480px; display: flex; flex-direction: column; gap: 18px; padding: 24px; box-sizing: border-box; border-right: 1px solid var(--border); }
.head { display: flex; flex-direction: column; gap: 6px; }
.file { display: flex; align-items: center; gap: 10px; font-size: 13px; color: var(--muted); }
.link { border: 0; background: none; padding: 0; color: var(--accent); font-size: 13px; font-weight: 600; text-decoration: underline; }
.field { display: flex; flex-direction: column; gap: 6px; }
.label { font-size: 13px; font-weight: 600; color: var(--text-2); }
.hint { margin: 0; font-size: 13px; line-height: 1.5; color: var(--muted); }
.paste { width: 100%; box-sizing: border-box; border: 1px solid var(--border-strong); border-radius: 10px; padding: 10px 12px; font-family: ui-monospace, Consolas, monospace; font-size: 13px; resize: vertical; }
.paste:focus { outline: none; border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-ring); }
.sheets { display: flex; flex-direction: column; gap: 6px; }
.sh { display: flex; align-items: center; gap: 12px; padding: 10px 12px; border: 1px solid var(--border); border-radius: 10px; background: #FFFFFF; text-align: left; }
.sh[aria-checked="true"] { border-color: var(--accent); background: var(--accent-light); }
.rd { width: 16px; height: 16px; border-radius: 50%; border: 1.5px solid var(--border-strong); display: flex; align-items: center; justify-content: center; flex: none; }
.sh[aria-checked="true"] .rd { border-color: var(--accent); }
.rd span { width: 8px; height: 8px; border-radius: 50%; background: var(--accent); }
.sh-text { display: flex; flex-direction: column; }
.sh-name { font-size: 14px; font-weight: 600; }
.sh-meta { font-size: 12px; color: var(--muted); }
.check { display: flex; align-items: center; gap: 8px; font-size: 14px; }
.check input { width: 16px; height: 16px; accent-color: var(--accent); }
.recognized { display: flex; flex-direction: column; gap: 8px; }
.chips { display: flex; flex-wrap: wrap; gap: 6px; }
.chip { padding: 4px 10px; border-radius: 999px; background: var(--accent-light); border: 1px solid var(--accent-ring); font-size: 13px; color: var(--accent-dark); }
.chip.text { background: #F3F4F6; border-color: var(--border); color: var(--text-2); }
.error { margin: 0; padding: 10px 12px; border-radius: 8px; background: var(--danger-light); color: #7F1D1D; font-size: 13px; }
.actions { display: flex; justify-content: space-between; gap: 8px; }
.btn { height: 46px; padding: 0 16px; border: 1px solid var(--border); border-radius: 10px; background: #FFFFFF; font-size: 14px; }
.preview { flex: 999 1 480px; min-width: 0; display: flex; flex-direction: column; gap: 12px; padding: 24px; background: #FCFCFD; }
.preview-head { display: flex; justify-content: space-between; font-size: 13px; font-weight: 600; color: var(--text-2); }
.mark { display: flex; align-items: center; gap: 6px; font-weight: 400; color: var(--muted); }
.swatch { width: 12px; height: 12px; border-radius: 3px; background: var(--accent-ring); }
.scroll { overflow: auto; max-height: 60vh; border: 1px solid var(--border); border-radius: 8px; background: #FFFFFF; }
.x { border-collapse: collapse; font-size: 13px; font-variant-numeric: tabular-nums; }
.x th, .x td { border: 1px solid var(--border); padding: 0 10px; height: 30px; white-space: nowrap; max-width: 220px; overflow: hidden; text-overflow: ellipsis; }
.x th { background: var(--subtle); font-weight: 500; color: var(--muted); position: sticky; top: 0; }
.x .rn { background: var(--subtle); color: var(--muted); text-align: right; width: 28px; }
.x tr.hdr td:not(.rn) { background: var(--accent-light); font-weight: 600; }
</style>
