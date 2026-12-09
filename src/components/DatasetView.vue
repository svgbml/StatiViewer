<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { type Dataset, EXCLUDED, cellText, columnValues, insertColumn, isExcluded, isInvalid, parseTable, pasteBlock, setExcluded, toCsv, transposeDataset } from '../data/dataset'
import { newChart } from '../charts/builder'
import { store } from '../store'
import { findSuspects } from '../stats/suspects'
import { cellRequest } from '../ui'
import { download, fileName } from '../data/download'
import { recompute } from '../data/formula'
import { nextInSeries } from '../data/quantity'
import { fixed, maxDecimals } from '../format'
import { rowStats } from '../stats/stats'
import ColumnDialog from './ColumnDialog.vue'

const props = defineProps<{ dataset: Dataset }>()
const emit = defineEmits<{ rename: []; remove: [] }>()

const table = ref<HTMLTableElement>()
const confirming = ref(false)
const notesOpen = ref(false)
const editing = ref<{ index: number; top: number; left: number } | null>(null)

const ds = computed(() => props.dataset)
const { t, locale } = useI18n()
// Berekende kolommen rekenen opnieuw zodra er iets verandert; dezelfde uitkomst schrijft niets.
watch(
  () => [ds.value.rows, ds.value.columns],
  () => ds.value.columns.some((c) => c.formula) && recompute(ds.value, locale.value),
  { deep: true, immediate: true },
)

const stats = computed(() => ds.value.columns.map((c, i) => (c.kind === 'number' ? columnValues(ds.value, i) : null)))

/** Na de laatste kolom van elke groep komen Gem. en SD, als die aan staan. */
const calcAfter = computed(() =>
  ds.value.columns.map((c, i) =>
    ds.value.showStats && c.group && !ds.value.columns.slice(i + 1).some((d) => d.group === c.group) ? c.group : null,
  ),
)
const groupRows = computed(() => {
  const out: Record<string, { mean: string; sd: string }[]> = {}
  for (const g of ds.value.groups) {
    const idx = ds.value.columns.flatMap((c, i) => (c.group === g.id ? [i] : []))
    const dec = maxDecimals(ds.value.rows, idx) + 1
    out[g.id] = rowStats(ds.value, g.id).map((s) => ({ mean: fixed(s.mean, dec, locale.value), sd: fixed(s.sd, dec, locale.value) }))
  }
  return out
})

/** Naast elkaar staande kolommen van dezelfde groep krijgen samen één kop. */
const segments = computed(() => {
  const out: { group: string | null; span: number; calc: boolean }[] = []
  ds.value.columns.forEach((c, i) => {
    const last = out[out.length - 1]
    if (last && c.group && last.group === c.group) last.span++
    else out.push({ group: c.group, span: 1, calc: false })
    if (calcAfter.value[i]) out[out.length - 1]!.calc = true
  })
  return out
})
const groupName = (id: string | null) => ds.value.groups.find((g) => g.id === id)?.name ?? ''
const groupSize = (id: string | null) => ds.value.columns.filter((c) => c.group === id).length

/** De laatst gekozen cel, voor de knop Uitsluiten. */
const focused = ref<{ r: number; c: number } | null>(null)
const focusedCell = computed(() => {
  const f = focused.value
  if (!f) return null
  const col = ds.value.columns[f.c]
  const cell = ds.value.rows[f.r]?.[f.c]
  if (!col || cell === undefined || col.kind !== 'number' || col.formula || !cellText(cell).trim()) return null
  return { ...f, excluded: isExcluded(cell) }
})
function toggleExcluded() {
  const f = focusedCell.value
  if (!f) return
  setExcluded(ds.value.rows[f.r]!, f.c, !f.excluded)
  focusCell(f.r, f.c)
}
/** Typen in een uitgesloten cel houdt hem uitgesloten. */
function setCell(r: number, c: number, e: Event) {
  const value = (e.target as HTMLInputElement).value
  const row = ds.value.rows[r]!
  row[c] = isExcluded(row[c] ?? '') && value.trim() ? EXCLUDED + value : value
}

const suspects = computed(() => new Map(findSuspects(ds.value).map((s) => [`${s.row}:${s.column}`, s])))
function suspectTitle(r: number, c: number) {
  const s = suspects.value.get(`${r}:${c}`)
  if (!s) return undefined
  return t(`outliers.title.${s.test}`, { stat: s.stat.toFixed(3), crit: s.critical.toFixed(3), n: s.n }) + ' ' + t(`outliers.among.${s.among}`)
}

function focusCell(r: number, c: number) {
  const el = table.value?.querySelector<HTMLInputElement>(`[data-r="${r}"][data-c="${c}"]`)
  el?.focus()
  return el
}

// Dubbelklikken op een punt in een grafiek kiest de cel in de tabel.
watch(cellRequest, async (req) => {
  if (!req || req.datasetId !== ds.value.id) return
  cellRequest.value = null
  await nextTick()
  const el = focusCell(req.row, req.column)
  el?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  el?.select()
})

function onKey(e: KeyboardEvent, r: number, c: number) {
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'e') {
    e.preventDefault()
    toggleExcluded()
  } else if (e.key === 'Enter' || e.key === 'ArrowDown') {
    e.preventDefault()
    focusCell(r + 1, c)
  } else if (e.key === 'ArrowUp') {
    e.preventDefault()
    focusCell(r - 1, c)
  }
}

function onPaste(e: ClipboardEvent, r: number, c: number) {
  const text = e.clipboardData?.getData('text/plain') ?? ''
  if (!/[\t\n]/.test(text.replace(/\r?\n$/, ''))) return
  e.preventDefault()
  pasteBlock(ds.value, r, c, parseTable(text, 'paste'), t('dataset.column'))
}

async function addRow(e: Event, c: number) {
  const value = (e.target as HTMLInputElement).value
  ;(e.target as HTMLInputElement).value = ''
  const row = Array<string>(ds.value.columns.length).fill('')
  row[c] = value
  ds.value.rows.push(row)
  await nextTick()
  const el = focusCell(ds.value.rows.length - 1, c)
  el?.setSelectionRange(value.length, value.length)
}

/** Volgende waarde van een reeks onderaan elke kolom (0, 50, 100 → 150), als voorstel in de lege rij. */
// Het voorstel staat in de eerste lege cel onder de reeks; Enter neemt het over.
const suggestions = computed(() =>
  ds.value.columns.map((c, i) => {
    if (c.kind !== 'number') return null
    const cells = ds.value.rows.map((r) => r[i] ?? '')
    const value = nextInSeries(cells)
    if (!value) return null
    let row = cells.length
    while (row > 0 && !cells[row - 1]!.trim()) row--
    return { row, value }
  }),
)
const suggestionAt = (r: number, c: number) => (suggestions.value[c]?.row === r ? suggestions.value[c]!.value : undefined)

async function acceptSuggestion(e: KeyboardEvent, r: number, c: number) {
  const value = suggestionAt(r, c)
  if (e.key !== 'Enter' || (e.target as HTMLInputElement).value || !value) return false
  e.preventDefault()
  if (r === ds.value.rows.length) ds.value.rows.push(Array<string>(ds.value.columns.length).fill(''))
  ds.value.rows[r]![c] = value
  await nextTick()
  focusCell(r + 1, c)
  return true
}

async function onCellKey(e: KeyboardEvent, r: number, c: number) {
  if (!(await acceptSuggestion(e, r, c))) onKey(e, r, c)
}

function removeRow(r: number) {
  ds.value.rows.splice(r, 1)
}

// ---- Kolommen kiezen en naar een as sturen (v0.18.0) ----
const selected = ref<number[]>([])
let anchor = 0
/** Klik kiest één kolom (en opent het kolomvenster), Ctrl voegt toe, Shift kiest een reeks. */
function onHeader(c: number, e: MouseEvent) {
  if (e.ctrlKey || e.metaKey) {
    selected.value = selected.value.includes(c) ? selected.value.filter((x) => x !== c) : [...selected.value, c].sort((a, b) => a - b)
    anchor = c
    return
  }
  if (e.shiftKey) {
    const [a, b] = [Math.min(anchor, c), Math.max(anchor, c)]
    selected.value = Array.from({ length: b - a + 1 }, (_, i) => a + i)
    return
  }
  selected.value = [c]
  anchor = c
  openColumn(c, e)
}
/** De gekozen kolommen als reeksen: een groep herhalingen telt als één reeks. */
const selectedRefs = computed(() => {
  const refs: string[] = []
  for (const i of selected.value) {
    const col = ds.value.columns[i]
    if (!col) continue
    const ref = col.group && !col.formula ? `g:${col.group}` : `c:${col.id}`
    if (!refs.includes(ref)) refs.push(ref)
  }
  return refs
})
const openChart = computed(() => (store.current.value?.charts ?? []).find((c) => c.id === ds.value.currentOutput && c.datasetId === ds.value.id))
function makeChart() {
  const p = store.current.value!
  const chart = newChart(ds.value, 'scatter', t('chart.defaultName', { n: (p.charts?.length ?? 0) + 1 }))
  ;(p.charts ??= []).push(chart)
  ds.value.currentOutput = chart.id
  return chart
}
function sendTo(axis: 'x' | 'y') {
  const refs = selectedRefs.value
  if (!refs.length) return
  const chart = openChart.value ?? makeChart()
  if (axis === 'x') {
    chart.x = refs[0]!
    chart.y = chart.y.filter((y) => y !== chart.x)
  } else {
    chart.y = refs.filter((r) => r !== chart.x)
  }
  selected.value = []
}
function newChartFromSelection() {
  const refs = selectedRefs.value
  const chart = makeChart()
  if (refs.length >= 2) {
    chart.x = refs[0]!
    chart.y = refs.slice(1)
  } else if (refs.length === 1) chart.y = [refs[0]!].filter((r) => r !== chart.x)
  selected.value = []
}
function transpose() {
  transposeDataset(ds.value, t('dataset.column'))
  selected.value = []
}

function openColumn(index: number, e: MouseEvent) {
  const th = (e.currentTarget as HTMLElement).closest('th')!.getBoundingClientRect()
  editing.value = editing.value?.index === index ? null : { index, top: th.bottom + 4, left: Math.min(th.left, window.innerWidth - 340) }
}

/** Nieuwe kolom aan het eind, met het kolomvenster meteen open om hem een naam te geven. */
async function newColumn() {
  insertColumn(ds.value, ds.value.columns.length, t('dataset.column'))
  await nextTick()
  const th = table.value?.querySelector(`th[data-col="${ds.value.columns.length - 1}"]`)?.getBoundingClientRect()
  if (th) editing.value = { index: ds.value.columns.length - 1, top: th.bottom + 4, left: Math.min(th.left, window.innerWidth - 340) }
}

/** Typen in de lege kolom rechts maakt er een echte kolom van, zoals de lege rij onderaan. */
async function addColumn(e: Event, r: number) {
  const value = (e.target as HTMLInputElement).value
  ;(e.target as HTMLInputElement).value = ''
  const c = ds.value.columns.length
  insertColumn(ds.value, c, t('dataset.column'))
  ds.value.rows[r]![c] = value
  await nextTick()
  const el = focusCell(r, c)
  el?.setSelectionRange(value.length, value.length)
}

async function exportExcel() {
  const { writeWorkbook } = await import('../data/excel')
  download(writeWorkbook(ds.value), fileName(ds.value.name, 'xlsx'), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
}
function exportCsv() {
  download(toCsv(ds.value), fileName(ds.value.name, 'csv'), 'text/csv;charset=utf-8')
}
</script>

<template>
  <section class="data" :aria-label="dataset.name">
    <div class="toolbar">
      <span class="label">{{ $t('dataset.export') }}</span>
      <button class="btn" @click="exportCsv">{{ $t('dataset.csv') }}</button>
      <button class="btn" @click="exportExcel">{{ $t('dataset.excel') }}</button>
      <button v-if="dataset.groups.length" class="btn toggle" :aria-pressed="!!dataset.showStats" @click="dataset.showStats = !dataset.showStats">
        <span class="sw"><span /></span>{{ $t('dataset.showStats') }}
      </button>
      <button class="btn" :disabled="!focusedCell" :title="$t('outliers.shortcut')" @click="toggleExcluded">{{ focusedCell?.excluded ? $t('outliers.include') : $t('outliers.exclude') }}</button>
      <span class="spacer" />
      <button class="btn quiet" :aria-expanded="notesOpen" @click="notesOpen = !notesOpen">{{ $t('dataset.notes') }}<span v-if="dataset.notes?.trim()" class="dotmark" aria-hidden="true" /></button>
      <button class="btn quiet" :title="$t('dataset.transposeHint')" @click="transpose">{{ $t('dataset.transpose') }}</button>
      <button class="btn quiet" @click="emit('rename')">{{ $t('dataset.rename') }}</button>
      <button class="btn quiet" @click="confirming = true">{{ $t('dataset.remove') }}</button>
    </div>
    <label v-if="notesOpen" class="notes">
      <span>{{ $t('dataset.notesLabel') }}</span>
      <textarea v-model="dataset.notes" rows="3" :placeholder="$t('dataset.notesPlaceholder')" />
    </label>
    <div v-if="selected.length" class="selbar" role="toolbar" :aria-label="$t('dataset.selection', { n: selected.length }, selected.length)">
      <span>{{ $t('dataset.selection', { n: selected.length }, selected.length) }}</span>
      <button class="btn" @click="sendTo('x')">{{ openChart ? $t('dataset.toX', { name: openChart.name }) : $t('dataset.toXNew') }}</button>
      <button class="btn" @click="sendTo('y')">{{ openChart ? $t('dataset.toY', { name: openChart.name }) : $t('dataset.toYNew') }}</button>
      <button class="btn" @click="newChartFromSelection">{{ $t('dataset.newChartSel') }}</button>
      <button class="btn quiet" :aria-label="$t('dataset.clearSelection')" @click="selected = []">✕</button>
    </div>
    <div v-if="confirming" class="confirm" role="alert">
      <span>{{ $t('dataset.confirmRemove', { name: dataset.name }) }}</span>
      <button class="btn" @click="confirming = false">{{ $t('dataset.cancel') }}</button>
      <button class="btn danger" @click="emit('remove')">{{ $t('dataset.confirm') }}</button>
    </div>

    <div class="scroll">
      <table ref="table" class="g">
        <thead>
          <tr v-if="dataset.groups.length" class="groups">
            <th class="rn" />
            <template v-for="(s, i) in segments" :key="i">
              <th :colspan="s.span">
                <div v-if="s.group" class="group">
                  <span class="bracket" />{{ $t('dataset.replicates', { name: groupName(s.group), n: groupSize(s.group) }) }}<span class="bracket" />
                </div>
              </th>
              <th v-if="s.calc" colspan="2" />
            </template>
            <th class="addc" />
          </tr>
          <tr>
            <th class="rn" />
            <template v-for="(col, c) in dataset.columns" :key="col.id">
              <th :class="{ num: col.kind === 'number', open: editing?.index === c, fx: col.formula, sel: selected.includes(c) }" :data-col="c" :aria-selected="selected.includes(c)">
                <div class="hd" @click="onHeader(c, $event)">
                  <span class="hd-name"><i v-if="col.formula" class="fx-mark" aria-hidden="true">ƒ</i>{{ col.name }} <span v-if="col.unit" class="unit">{{ col.unit }}</span></span>
                  <button class="mn" :aria-label="$t('dataset.editColumn', { name: col.name })" :aria-expanded="editing?.index === c">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
                  </button>
                </div>
              </th>
              <template v-if="calcAfter[c]">
                <th class="calc" :title="$t('dataset.meanOf', { name: groupName(calcAfter[c]!) })">{{ $t('dataset.mean') }}</th>
                <th class="calc" :title="$t('dataset.sdOf', { name: groupName(calcAfter[c]!) })">{{ $t('dataset.sd') }}</th>
              </template>
            </template>
            <th class="addc">
              <button class="mn add" :aria-label="$t('dataset.addColumn')" :title="$t('dataset.addColumn')" @click="newColumn">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
              </button>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(row, r) in dataset.rows" :key="r">
            <td class="rn">
              <span class="rn-n">{{ r + 1 }}</span>
              <button class="rn-x" :aria-label="$t('dataset.removeRow', { row: r + 1 })" tabindex="-1" @click="removeRow(r)">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
              </button>
            </td>
            <template v-for="(col, c) in dataset.columns" :key="col.id">
              <td
                :class="{ num: col.kind === 'number', bad: !col.formula && isInvalid(col, row[c] ?? ''), fx: col.formula, ex: isExcluded(row[c] ?? ''), suspect: suspects.has(`${r}:${c}`) }"
                :title="isInvalid(col, row[c] ?? '') ? $t('dataset.invalid') : isExcluded(row[c] ?? '') ? $t('outliers.excludedCell') : suspectTitle(r, c)"
              >
                <input
                  :value="cellText(row[c] ?? '')"
                  @input="setCell(r, c, $event)"
                  @focus="focused = { r, c }"
                  :readonly="!!col.formula"
                  :data-r="r"
                  :data-c="c"
                  :aria-label="$t('dataset.cell', { row: r + 1, column: col.name })"
                  :placeholder="suggestionAt(r, c)"
                  :title="suggestionAt(r, c) ? $t('dataset.suggestion', { value: suggestionAt(r, c) }) : undefined"
                  spellcheck="false"
                  @keydown="onCellKey($event, r, c)"
                  @paste="onPaste($event, r, c)"
                />
              </td>
              <template v-if="calcAfter[c]">
                <td class="calc">{{ groupRows[calcAfter[c]!]?.[r]?.mean }}</td>
                <td class="calc">{{ groupRows[calcAfter[c]!]?.[r]?.sd }}</td>
              </template>
            </template>
            <td class="addc">
              <input :aria-label="$t('dataset.newColumnCell', { row: r + 1 })" spellcheck="false" tabindex="-1" @input="addColumn($event, r)" />
            </td>
          </tr>
          <tr class="ghost">
            <td class="rn">+</td>
            <template v-for="(col, c) in dataset.columns" :key="col.id">
            <td :class="{ num: col.kind === 'number' }">
              <input
                :data-r="dataset.rows.length"
                :data-c="c"
                :aria-label="$t('dataset.cell', { row: dataset.rows.length + 1, column: col.name })"
                :placeholder="suggestionAt(dataset.rows.length, c)"
                :readonly="!!col.formula"
                :title="suggestionAt(dataset.rows.length, c) ? $t('dataset.suggestion', { value: suggestionAt(dataset.rows.length, c) }) : undefined"
                spellcheck="false"
                @input="addRow($event, c)"
                @keydown="onCellKey($event, dataset.rows.length, c)"
                @paste="onPaste($event, dataset.rows.length, c)"
              />
            </td>
            <td v-if="calcAfter[c]" colspan="2" class="calc" />
            </template>
            <td class="addc" />
          </tr>
        </tbody>
        <tfoot>
          <tr>
            <th class="rn">{{ $t('dataset.n') }}</th>
            <template v-for="(col, c) in dataset.columns" :key="col.id">
              <td class="num">
                <template v-if="stats[c]">
                  <span :title="$t('dataset.nTitle', stats[c]!.n)">{{ stats[c]!.n }}</span>
                  <span v-if="stats[c]!.invalid" class="skipped"> · {{ $t('dataset.skipped', { n: stats[c]!.invalid }) }}</span>
                  <span v-if="stats[c]!.excluded" class="exn"> · {{ $t('outliers.excludedN', { n: stats[c]!.excluded }) }}</span>
                </template>
              </td>
              <td v-if="calcAfter[c]" colspan="2" />
            </template>
            <td class="addc" />
          </tr>
        </tfoot>
      </table>
    </div>
    <p class="hint">{{ $t('dataset.newRowHint') }}</p>

    <ColumnDialog
      v-if="editing && dataset.columns[editing.index]"
      :key="dataset.columns[editing.index]!.id"
      :dataset="dataset"
      :index="editing.index"
      :style="{ top: editing.top + 'px', left: editing.left + 'px' }"
      @close="editing = null"
    />
  </section>
</template>

<style scoped>
.data { flex: 3 1 560px; min-width: 0; display: flex; flex-direction: column; gap: 12px; padding: 16px 20px; box-sizing: border-box; border-right: 1px solid var(--border); }
.notes { display: flex; flex-direction: column; gap: 4px; font-size: 12px; font-weight: 600; color: var(--text-2); }
.notes textarea { resize: vertical; min-height: 60px; padding: 8px 10px; border: 1px solid var(--border-strong); border-radius: 8px; font: inherit; font-size: 13px; font-weight: 400; color: var(--text); }
.notes textarea:focus { outline: none; border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-ring); }
.dotmark { display: inline-block; width: 6px; height: 6px; margin-left: 5px; border-radius: 50%; background: var(--accent); vertical-align: middle; }
.toolbar { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.label { font-size: 13px; color: var(--muted); margin-right: 2px; }
.spacer { flex: 1; }
.btn { height: 32px; padding: 0 12px; border: 1px solid var(--border); border-radius: 8px; background: #FFFFFF; font-size: 13px; }
.btn:hover { background: var(--subtle); }
.btn.quiet { border-color: transparent; background: none; color: var(--text-2); }
.btn.quiet:hover { background: var(--subtle); }
.btn.danger { border: 0; background: var(--danger); color: #FFFFFF; font-weight: 600; }
.confirm { display: flex; align-items: center; gap: 8px; padding: 8px 12px; border-radius: 10px; background: var(--danger-light); color: #7F1D1D; font-size: 13px; }
.confirm span { flex: 1; }
.scroll { overflow: auto; max-height: calc(100vh - 230px); border: 1px solid var(--border); border-radius: 8px; }
.g { border-collapse: collapse; font-size: 13px; font-variant-numeric: tabular-nums; min-width: 100%; }
.g th, .g td { border: 1px solid var(--border); padding: 0; height: 34px; text-align: left; }
.g tr > :first-child { border-left: 0; }
.g tr > :last-child { border-right: 0; }
.g thead tr:first-child th { border-top: 0; }
.g tfoot tr th, .g tfoot tr td { border-bottom: 0; }
.g thead th { background: var(--subtle); font-weight: 600; position: sticky; top: 0; z-index: 1; }
.g thead tr.groups + tr th { top: 30px; }
.groups th { height: 30px; font-weight: 500; }
.group { display: flex; align-items: center; gap: 8px; padding: 0 10px; font-size: 12px; color: var(--accent-dark); white-space: nowrap; }
.bracket { flex: 1; height: 6px; border-top: 1.5px solid var(--accent); min-width: 8px; }
.bracket:first-child { border-left: 1.5px solid var(--accent); }
.bracket:last-child { border-right: 1.5px solid var(--accent); }
.hd { display: flex; align-items: center; gap: 4px; padding: 0 4px 0 10px; min-width: 96px; height: 33px; cursor: pointer; }
.g thead th:has(.hd):hover, .g thead th.open { background: var(--border); }
.g thead th:has(.hd):hover .mn { color: var(--text); }
.addc { width: 40px; min-width: 40px; background: #FCFCFD; }
.g td.addc input { min-width: 40px; }
.g thead th.addc { background: var(--subtle); }
.mn.add { margin: 0 auto; color: var(--accent); }
.hd-name { flex: 1; white-space: nowrap; }
.num .hd-name { text-align: right; }
.unit { font-weight: 400; color: var(--muted); }
.fx-mark { margin-right: 4px; font-weight: 700; color: var(--accent); }
.g td.fx { background: #F7FEFC; }
.g td.fx input { color: var(--accent-dark); cursor: default; }
.mn { width: 24px; height: 24px; flex: none; border: 0; border-radius: 6px; background: none; color: var(--muted); display: flex; align-items: center; justify-content: center; }
.mn:hover, .mn[aria-expanded="true"] { background: var(--border); color: var(--text); }
.rn { width: 40px; min-width: 40px; background: var(--subtle); color: var(--muted); font-size: 12px; font-weight: 400; text-align: center !important; position: relative; }
.rn-x { display: none; position: absolute; inset: 4px 6px; border: 0; border-radius: 6px; background: var(--danger-light); color: var(--danger); align-items: center; justify-content: center; }
tr:hover .rn-x { display: flex; }
tr:hover .rn-n { visibility: hidden; }
td input { width: 100%; height: 33px; min-width: 80px; box-sizing: border-box; border: 0; background: transparent; padding: 0 10px; font: inherit; font-variant-numeric: tabular-nums; }
td.num input { text-align: right; }
td input:focus { outline: none; box-shadow: inset 0 0 0 2px var(--accent); background: #FFFFFF; }
td.bad { background: #FFF7ED; }
td.ex { background: #F3F4F6; }
.g thead th.sel { background: var(--accent-light); box-shadow: inset 0 -2px 0 var(--accent); }
.selbar { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; padding: 6px 10px; border-radius: 10px; background: var(--accent-light); color: var(--accent-dark); font-size: 13px; }
.selbar span { margin-right: 4px; font-weight: 600; }
td.ex input { color: #9CA3AF; text-decoration: line-through; }
td.suspect { position: relative; }
td.suspect::after { content: ''; position: absolute; top: 4px; left: 4px; width: 7px; height: 7px; border-radius: 50%; background: #F59E0B; pointer-events: none; }
.exn { margin-left: 6px; color: #6B7280; }
.btn:disabled { opacity: .45; }
td.bad input { color: #9A3412; text-decoration: underline wavy #FDBA74; }
.ghost td { background: #FCFCFD; }
td input::placeholder { color: #B6BCC6; }
.ghost .rn { font-size: 14px; }
tfoot th, tfoot td { background: var(--subtle); color: var(--muted); font-size: 12px; position: sticky; bottom: 0; }
tfoot td { padding: 0 10px !important; text-align: right !important; white-space: nowrap; }
.skipped { margin-left: 6px; color: #9A3412; }
.hint { margin: 0; font-size: 13px; color: var(--muted); }
.g th.calc { padding: 0 10px; text-align: right; font-weight: 600; color: var(--accent-dark); background: var(--accent-light); min-width: 64px; }
.g td.calc { padding: 0 10px; text-align: right; color: var(--accent-dark); background: #F7FEFC; white-space: nowrap; }
.toggle { display: flex; align-items: center; gap: 8px; }
.sw { width: 26px; height: 16px; border-radius: 999px; background: var(--border-strong); position: relative; flex: none; transition: background .15s; }
.sw span { position: absolute; top: 2px; left: 2px; width: 12px; height: 12px; border-radius: 50%; background: #FFFFFF; transition: transform .15s; }
.toggle[aria-pressed="true"] { border-color: var(--accent); background: var(--accent-light); color: var(--accent-dark); }
.toggle[aria-pressed="true"] .sw { background: var(--accent); }
.toggle[aria-pressed="true"] .sw span { transform: translateX(10px); }
</style>
