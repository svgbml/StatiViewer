<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { type Dataset, datasetFromRows, emptyDataset, parseNumber, parseTable, tidy } from '../data/dataset'
import { TEMPLATE_CHART, type TemplateId, templateDataset } from '../data/templates'
import { TESTDATA_CHART, TESTDATA_DEFAULTS, TESTDATA_KINDS, type TestdataKind, codeSeed, newCode, testdataDataset, testdataKey } from '../data/testdata'
import type { ChartType } from '../charts/builder'
import type { Project } from '../projects'
import { type Plate, type PlateLayout, findDataBlock, findPlates, ocrToRows, parseLabText, sheetsCsvUrl } from '../data/lab'
import PlateImport from './PlateImport.vue'
import { detectInstrument } from '../data/instruments'

const props = defineProps<{ project: Project; canCancel: boolean }>()
const emit = defineEmits<{ create: [Dataset, ChartType?]; cancel: [] }>()
const { t, locale } = useI18n()

type Source = 'paste' | 'csv' | 'excel' | 'sheets' | 'photo'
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
const imageInput = ref<HTMLInputElement>()
/** Na een bestand met een wellsplaat: de indeling kiezen (v0.26.0). */
const plateMode = ref(false)
/** Een plaatindeling ontwerpen vóór het experiment (v0.41.0). */
const designMode = ref(false)
function saveLayout(l: PlateLayout) {
  const list = (props.project.plateLayouts ??= [])
  const i = list.findIndex((x) => x.id === l.id)
  if (i >= 0) list[i] = l
  else list.push(l)
}
const wantPlate = ref(false)
/** Regels met apparaatinformatie toch inlezen. */
const keepAll = ref(false)
const sheetLink = ref('')
const loading = ref<number | null>(null)

const defaultName = () => t('import.defaultName', { n: props.project.datasets.length + 1 })

const rawRows = computed(() => {
  if (source.value === 'paste' || source.value === 'photo') return parseTable(pasteText.value, 'paste')
  return tidy(sheets.value[sheetIndex.value]?.rows ?? [])
})
// Apparaatinformatie boven en onder de meting (naam, datum, instellingen) gaat naar de notities.
const block = computed(() => findDataBlock(rawRows.value))
/** Een qPCR-, HPLC/GC- of ImageJ-export (v0.41.0, ADR 0033): die tabel gaat voor het grootste getallenblok. */
const instrument = computed(() =>
  detectInstrument(rawRows.value, {
    well: 'Well',
    sample: t('instrument.sample'),
    target: 'Target',
    task: t('instrument.task'),
    retention: t('instrument.retention'),
    undetermined: (wells) => t('instrument.undeterminedNote', { wells }),
    otherTables: (n) => t('instrument.otherTables', { n }, n),
  }),
)
const rows = computed(() => (keepAll.value ? rawRows.value : (instrument.value?.rows ?? (block.value.skipped.length ? block.value.rows : rawRows.value))))
const plates = computed<Plate[]>(() => (instrument.value ? [] : findPlates(rawRows.value)))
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

function choose(s: Source | 'plate') {
  error.value = ''
  wantPlate.value = s === 'plate'
  keepAll.value = false
  if (s === 'paste' || s === 'sheets') {
    source.value = s
    name.value = defaultName()
  } else if (s === 'photo') imageInput.value?.click()
  else input.value?.click()
}

async function loadSheet() {
  const url = sheetsCsvUrl(sheetLink.value)
  error.value = ''
  if (!url) {
    error.value = t('import.sheetsBadLink')
    return
  }
  loading.value = 0
  try {
    const res = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer' })
    const text = await res.text()
    if (!res.ok || /^\s*<!doctype html|^\s*<html/i.test(text)) throw new Error('not shared')
    sheets.value = [{ name: name.value, rows: parseTable(text.slice(0, 5_000_000), 'file', ',') }]
    sheetIndex.value = 0
  } catch {
    error.value = t('import.sheetsError')
  } finally {
    loading.value = null
  }
}

async function onImage(e: Event) {
  const f = (e.target as HTMLInputElement).files?.[0]
  ;(e.target as HTMLInputElement).value = ''
  if (!f) return
  error.value = ''
  source.value = 'photo'
  name.value = f.name.replace(/\.[^.]+$/, '')
  pasteText.value = ''
  loading.value = 0
  try {
    const { recognize } = await import('../data/ocr')
    const text = await recognize(f, (p) => (loading.value = p))
    pasteText.value = ocrToRows(text).map((r) => r.join('\t')).join('\n')
  } catch {
    error.value = t('import.photoError')
  } finally {
    loading.value = null
  }
}
function back() {
  plateMode.value = false
  wantPlate.value = false
  sheetLink.value = ''
  source.value = null
  sheets.value = []
  pasteText.value = ''
  error.value = ''
}
const TEMPLATES: TemplateId[] = ['standard', 'growth', 'groups']
function fromTemplate(id: TemplateId) {
  emit('create', templateDataset(id, t(`import.template.${id}`), locale.value), TEMPLATE_CHART[id])
}

// Testdata met ruis (v0.40.0, idee 116): een bekende kromme om mee te oefenen.
// Sinds v0.57.0 een code: met ‘elke code een andere opgave’ bepaalt die ook de kromme en de ruis.
const testdata = ref<{ kind: TestdataKind; points: number; replicates: number; noise: number; code: string; vary: boolean } | null>(null)
function openTestdata() {
  testdata.value = { kind: 'linear', ...TESTDATA_DEFAULTS.linear, code: newCode(), vary: true }
}
const testOptions = computed(() => (testdata.value ? { ...testdata.value, seed: codeSeed(testdata.value.code) } : null))
const answers = computed(() => (testOptions.value?.vary && testdata.value?.code.trim() ? testdataKey(testOptions.value) : null))
const num = (v: number, digits = 3) => {
  const s = String(Number(v.toPrecision(digits)))
  return locale.value === 'en' ? s : s.replace('.', ',')
}
function setTestKind(kind: TestdataKind) {
  if (testdata.value) Object.assign(testdata.value, { kind, ...TESTDATA_DEFAULTS[kind] })
}
function makeTestdata() {
  const o = testOptions.value
  if (!o || !o.code.trim()) return
  const label = t(`import.testdata.kinds.${o.kind}`)
  const ds = testdataDataset(o, t('import.testdata.name', { kind: label }), locale.value)
  // De code in de notities, zodat een docent later ziet welke opgave dit was.
  ds.notes = t(o.vary ? 'import.testdata.noteVary' : 'import.testdata.note', { code: o.code.trim().toUpperCase() })
  emit('create', ds, TESTDATA_CHART[o.kind])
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
      // Een export van een apparaat heeft vaak regels met informatie erboven; zie lab.ts.
      sheets.value = [{ name: base, rows: parseLabText(decode(buffer)) }]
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
    if (wantPlate.value) {
      if (plates.value.length) plateMode.value = true
      else error.value = t('import.noPlate')
    }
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
  const ds = datasetFromRows(name.value.trim(), rows.value, headerRow.value, t('dataset.column'))
  if (instrument.value && !keepAll.value) {
    if (instrument.value.notes.length) ds.notes = instrument.value.notes.join('\n')
    emit('create', ds)
    return
  }
  const skipped = keepAll.value ? [] : block.value.skipped
  if (skipped.length) ds.notes = skipped.map((r) => r.map((c) => c.trim()).filter(Boolean).join(' ')).join('\n')
  emit('create', ds)
}

const PREVIEW_ROWS = 30
</script>

<template>
  <div class="import">
    <input ref="input" type="file" accept=".csv,.tsv,.txt,.xlsx,.xls,.ods" hidden @change="onFile" />
    <input ref="imageInput" type="file" accept="image/*" hidden @change="onImage" />

    <PlateImport v-if="plateMode" :plates="plates" :name="name" :layouts="project.plateLayouts" @create="emit('create', $event)" @back="plateMode = false" @save="saveLayout" />
    <PlateImport v-else-if="designMode" :plates="[]" :name="''" design :layouts="project.plateLayouts" @back="designMode = false" @save="saveLayout" />

    <section v-else-if="!source" class="choose" aria-labelledby="imp-titel">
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
        <button class="tile" @click="choose('plate')">
          <span class="ic"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="8" cy="10" r="1.3" /><circle cx="12" cy="10" r="1.3" /><circle cx="16" cy="10" r="1.3" /><circle cx="8" cy="14" r="1.3" /><circle cx="12" cy="14" r="1.3" /><circle cx="16" cy="14" r="1.3" /></svg></span>
          {{ $t('import.plate') }}
        </button>
        <button class="tile" @click="choose('sheets')">
          <span class="ic"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></svg></span>
          {{ $t('import.sheets') }}
        </button>
        <button class="tile" @click="choose('photo')">
          <span class="ic"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg></span>
          {{ $t('import.photo') }}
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
        <button class="tile tpl" @click="designMode = true">
          <span class="tpl-name">{{ $t('plate.designTitle') }}</span>
          <span class="tpl-hint">{{ $t('plate.designTile') }}</span>
        </button>
        <button class="tile tpl" :aria-expanded="!!testdata" @click="testdata ? (testdata = null) : openTestdata()">
          <span class="tpl-name">{{ $t('import.testdata.title') }}</span>
          <span class="tpl-hint">{{ $t('import.testdata.hint') }}</span>
        </button>
      </div>
      <form v-if="testdata" class="testdata" @submit.prevent="makeTestdata">
        <label class="fld">{{ $t('import.testdata.kind') }}
          <select :value="testdata.kind" @change="setTestKind(($event.target as HTMLSelectElement).value as TestdataKind)">
            <option v-for="k in TESTDATA_KINDS" :key="k" :value="k">{{ $t(`import.testdata.kinds.${k}`) }}</option>
          </select>
        </label>
        <p class="tpl-hint">{{ $t(`import.testdata.${testdata.vary ? 'aboutVary' : 'about'}.${testdata.kind}`) }}</p>
        <div class="fields">
          <label class="fld">{{ testdata.kind === 'groups' ? $t('import.testdata.perGroup') : $t('import.testdata.points') }}<input v-model.number="testdata.points" type="number" min="2" max="200" /></label>
          <label v-if="testdata.kind !== 'groups'" class="fld">{{ $t('import.testdata.replicates') }}<input v-model.number="testdata.replicates" type="number" min="1" max="12" /></label>
          <label v-if="!testdata.vary" class="fld">{{ $t('import.testdata.noise') }}<input v-model.number="testdata.noise" type="number" min="0" max="100" step="0.5" /></label>
          <label class="fld">{{ $t('import.testdata.code') }}<input v-model="testdata.code" class="code" type="text" maxlength="20" spellcheck="false" autocomplete="off" required /></label>
        </div>
        <label class="check"><input v-model="testdata.vary" type="checkbox" /> {{ $t('import.testdata.vary') }}</label>
        <p class="tpl-hint">{{ $t(testdata.vary ? 'import.testdata.codeHintVary' : 'import.testdata.codeHint') }}</p>
        <details v-if="answers" class="answers">
          <summary>{{ $t('import.testdata.key.title') }}</summary>
          <p class="tpl-hint">{{ $t('import.testdata.key.hint') }}</p>
          <dl>
            <template v-for="(v, name) in answers.params" :key="name">
              <dt>{{ testdata.kind === 'groups' ? $t('import.testdata.key.setMean', { group: $t(`import.testdata.param.groups.${name}`) }) : $t(`import.testdata.param.${testdata.kind}.${name}`) }}</dt><dd>{{ num(v) }}</dd>
            </template>
            <dt>{{ $t('import.testdata.key.noise') }}</dt><dd>{{ num(answers.noise, 2) }} %</dd>
            <template v-if="answers.fit">
              <dt>{{ $t('import.testdata.key.slopeFit') }}</dt><dd>{{ num(answers.fit.slope, 4) }}</dd>
              <dt>{{ $t('import.testdata.key.interceptFit') }}</dt><dd>{{ num(answers.fit.intercept, 3) }}</dd>
              <dt>{{ $t('import.testdata.key.r2Fit') }}</dt><dd>{{ num(answers.fit.r2, 4) }}</dd>
            </template>
            <template v-if="answers.r2 != null"><dt>{{ $t('import.testdata.key.r2True') }}</dt><dd>{{ num(answers.r2, 4) }}</dd></template>
            <template v-for="(m, i) in answers.means ?? []" :key="i">
              <dt>{{ $t('import.testdata.key.mean', { group: $t(`import.testdata.param.groups.${['control', 'treated', 'high'][i]}`) }) }}</dt><dd>{{ num(m, 4) }}</dd>
            </template>
            <template v-if="answers.p != null"><dt>{{ $t('import.testdata.key.p') }}</dt><dd>{{ num(answers.p, 2) }}</dd></template>
          </dl>
        </details>
        <div class="fields">
          <button type="button" class="btn" @click="testdata.code = newCode()">{{ $t('import.testdata.newCode') }}</button>
          <button type="submit" class="btn-primary small">{{ $t('import.testdata.make') }}</button>
        </div>
      </form>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <p class="local">{{ $t('import.local') }}</p>
      <button v-if="canCancel" class="btn" @click="emit('cancel')">{{ $t('import.cancel') }}</button>
    </section>

    <template v-else>
      <section class="settings" aria-labelledby="imp-titel">
        <div class="head">
          <h1 id="imp-titel">{{ $t(`import.${source}`) }}</h1>
          <div v-if="file && source !== 'paste'" class="file">
            <span>{{ file }}</span>
            <button class="link" @click="input?.click()">{{ $t('import.otherFile') }}</button>
          </div>
        </div>

        <div v-if="source === 'sheets'" class="field">
          <span class="hint">{{ $t('import.sheetsHint') }}</span>
          <div class="linkrow">
            <input v-model="sheetLink" class="input" type="url" :aria-label="$t('import.sheetsLink')" placeholder="https://docs.google.com/spreadsheets/d/…" @keydown.enter="loadSheet" />
            <button class="btn" :disabled="!sheetLink.trim() || loading !== null" @click="loadSheet">{{ $t('import.sheetsLoad') }}</button>
          </div>
          <span class="hint">{{ $t('import.sheetsPrivacy') }}</span>
        </div>
        <p v-if="source === 'photo' && loading !== null" class="hint" role="status">{{ $t('import.photoBusy', { p: Math.round(loading * 100) }) }}</p>
        <label v-if="source === 'paste' || (source === 'photo' && loading === null)" class="field">
          <span v-if="source === 'photo'" class="hint">{{ $t('import.photoCheck') }}</span>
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

        <div v-if="plates.length" class="found">
          <span>{{ $t('import.plateFound', { n: plates[0]!.values.length * (plates[0]!.values[0]?.length ?? 0) }) }}</span>
          <button class="btn" @click="plateMode = true">{{ $t('import.plateOpen') }}</button>
        </div>
        <div v-else-if="instrument" class="found">
          <span>{{ $t(`instrument.found.${instrument.kind}`, { n: instrument.rows.length - 1 }) }}{{ instrument.undetermined ? ' ' + $t('instrument.undetermined', { n: instrument.undetermined }, instrument.undetermined) : '' }}</span>
          <label class="check"><input v-model="keepAll" type="checkbox" />{{ $t('import.keepAll') }}</label>
        </div>
        <div v-else-if="block.skipped.length" class="found">
          <span>{{ $t('import.skipped', { n: block.skipped.length }, block.skipped.length) }}</span>
          <label class="check"><input v-model="keepAll" type="checkbox" />{{ $t('import.keepAll') }}</label>
        </div>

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
h1 { margin: 0; font-size: 1.375rem; letter-spacing: -.01em; }
.choose { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 20px; padding: 48px; text-align: center; }
.tiles { display: grid; grid-template-columns: repeat(2, minmax(0, 220px)); gap: 10px; }
.tile { display: flex; align-items: center; gap: 12px; padding: 14px 16px; border: 1px solid var(--border); border-radius: 12px; background: var(--surface); font-size: 0.9375rem; font-weight: 600; text-align: left; }
.sub { margin: 8px 0 0; font-size: 0.875rem; font-weight: 600; color: var(--text-2); }
.tile.tpl { flex-direction: column; align-items: flex-start; gap: 2px; padding: 12px 16px; }
.tpl-name { font-size: 0.875rem; }
.tpl-hint { font-size: 0.75rem; font-weight: 400; color: var(--muted); }
.tile:hover { border-color: var(--accent); background: var(--accent-light); }
.testdata { display: flex; flex-direction: column; gap: 10px; max-width: 450px; padding: 14px 16px; border: 1px solid var(--border); border-radius: 12px; background: var(--surface); }
.testdata .tpl-hint { margin: 0; }
.testdata .fields { display: flex; flex-wrap: wrap; gap: 10px; align-items: flex-end; }
.fld { display: flex; flex-direction: column; gap: 4px; font-size: 0.75rem; font-weight: 600; color: var(--text-2); }
.fld input, .fld select { height: 34px; width: 100px; box-sizing: border-box; border: 1px solid var(--border-strong); border-radius: 8px; padding: 0 8px; font: inherit; font-size: 0.875rem; font-weight: 400; color: var(--text); background: var(--surface); }
.fld select { width: auto; min-width: 220px; }
.testdata .btn { height: 36px; }
.fld input.code { width: 120px; text-transform: uppercase; letter-spacing: 0.08em; }
.testdata .check { display: flex; gap: 8px; align-items: center; font-size: 0.8125rem; }
.answers summary { font-size: 0.8125rem; font-weight: 600; cursor: pointer; width: fit-content; }
.answers[open] { display: flex; flex-direction: column; gap: 6px; }
.answers dl { display: grid; grid-template-columns: auto auto; gap: 2px 16px; margin: 0; font-size: 0.8125rem; width: fit-content; }
.answers dt { color: var(--text-2); }
.answers dd { margin: 0; font-variant-numeric: tabular-nums; }
.btn-primary.small { height: 36px; padding: 0 16px; }
.ic { width: 34px; height: 34px; border-radius: 9px; background: var(--accent-light); color: var(--accent); display: flex; align-items: center; justify-content: center; flex: none; }
.local { max-width: 440px; margin: 0; font-size: 0.8125rem; line-height: 1.5; color: var(--muted); }
.settings { flex: 1 1 380px; max-width: 480px; display: flex; flex-direction: column; gap: 18px; padding: 24px; box-sizing: border-box; border-right: 1px solid var(--border); }
.head { display: flex; flex-direction: column; gap: 6px; }
.file { display: flex; align-items: center; gap: 10px; font-size: 0.8125rem; color: var(--muted); }
.link { border: 0; background: none; padding: 0; color: var(--accent); font-size: 0.8125rem; font-weight: 600; text-decoration: underline; }
.field { display: flex; flex-direction: column; gap: 6px; }
.label { font-size: 0.8125rem; font-weight: 600; color: var(--text-2); }
.hint { margin: 0; font-size: 0.8125rem; line-height: 1.5; color: var(--muted); }
.paste { width: 100%; box-sizing: border-box; border: 1px solid var(--border-strong); border-radius: 10px; padding: 10px 12px; font-family: ui-monospace, Consolas, monospace; font-size: 0.8125rem; resize: vertical; }
.paste:focus { outline: none; border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-ring); }
.sheets { display: flex; flex-direction: column; gap: 6px; }
.sh { display: flex; align-items: center; gap: 12px; padding: 10px 12px; border: 1px solid var(--border); border-radius: 10px; background: var(--surface); text-align: left; }
.sh[aria-checked="true"] { border-color: var(--accent); background: var(--accent-light); }
.rd { width: 16px; height: 16px; border-radius: 50%; border: 1.5px solid var(--border-strong); display: flex; align-items: center; justify-content: center; flex: none; }
.sh[aria-checked="true"] .rd { border-color: var(--accent); }
.rd span { width: 8px; height: 8px; border-radius: 50%; background: var(--accent); }
.sh-text { display: flex; flex-direction: column; }
.sh-name { font-size: 0.875rem; font-weight: 600; }
.sh-meta { font-size: 0.75rem; color: var(--muted); }
.check { display: flex; align-items: center; gap: 8px; font-size: 0.875rem; }
.check input { width: 16px; height: 16px; accent-color: var(--accent); }
.recognized { display: flex; flex-direction: column; gap: 8px; }
.chips { display: flex; flex-wrap: wrap; gap: 6px; }
.chip { padding: 4px 10px; border-radius: 999px; background: var(--accent-light); border: 1px solid var(--accent-ring); font-size: 0.8125rem; color: var(--accent-dark); }
.chip.text { background: var(--subtle-2); border-color: var(--border); color: var(--text-2); }
.error { margin: 0; padding: 10px 12px; border-radius: 8px; background: var(--danger-light); color: var(--danger-text); font-size: 0.8125rem; }
.linkrow { display: flex; gap: 8px; }
.linkrow .input { flex: 1; min-width: 0; }
.found { display: flex; flex-direction: column; gap: 8px; padding: 10px 12px; border-radius: 10px; background: var(--accent-light); font-size: 0.8125rem; color: var(--accent-dark); }
.found .btn { height: 36px; align-self: flex-start; }
.actions { display: flex; justify-content: space-between; gap: 8px; }
.btn { height: 46px; padding: 0 16px; border: 1px solid var(--border); border-radius: 10px; background: var(--surface); font-size: 0.875rem; }
.preview { flex: 999 1 480px; min-width: 0; display: flex; flex-direction: column; gap: 12px; padding: 24px; background: var(--surface-2); }
.preview-head { display: flex; justify-content: space-between; font-size: 0.8125rem; font-weight: 600; color: var(--text-2); }
.mark { display: flex; align-items: center; gap: 6px; font-weight: 400; color: var(--muted); }
.swatch { width: 12px; height: 12px; border-radius: 3px; background: var(--accent-ring); }
.scroll { overflow: auto; max-height: 60vh; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); }
.x { border-collapse: collapse; font-size: 0.8125rem; font-variant-numeric: tabular-nums; }
.x th, .x td { border: 1px solid var(--border); padding: 0 10px; height: 30px; white-space: nowrap; max-width: 220px; overflow: hidden; text-overflow: ellipsis; }
.x th { background: var(--subtle); font-weight: 500; color: var(--muted); position: sticky; top: 0; }
.x .rn { background: var(--subtle); color: var(--muted); text-align: right; width: 28px; }
.x tr.hdr td:not(.rn) { background: var(--accent-light); font-weight: 600; }
</style>
