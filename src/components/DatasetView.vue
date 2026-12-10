<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { type Dataset, EXCLUDED, cellText, columnValues, insertColumn, isExcluded, isInvalid, parseTable, pasteBlock, setExcluded, toCsv, transposeDataset } from '../data/dataset'
import { newChart } from '../charts/builder'
import { store } from '../store'
import { findSuspects } from '../stats/suspects'
import { CENSORED_MODES, type Check, checkDataset, checksByCell } from '../data/checks'
import { cellRequest, shortcutsOpen } from '../ui'
import { download, fileName } from '../data/download'
import { recompute } from '../data/formula'
import { ExprError, parseExpr, refsOf, storeExpr } from '../data/expr'
import { nextInSeries, quantityOf } from '../data/quantity'
import { fixed, maxDecimals } from '../format'
import { rowStats } from '../stats/stats'
import ColumnDialog from './ColumnDialog.vue'
import ShortcutsDialog from './ShortcutsDialog.vue'
import DatasetTools from './DatasetTools.vue'
import { CELL_COLORS, type CellColor, type Range, cellMeta, clearRange, fillDown, findCells, insertRow, moveColumn, normalize, rangeText, removeRows, replaceCells, setCellMeta, setRowsHidden } from '../data/grid'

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

/** Zichtbare kolommen (verborgen kolommen tellen mee in de berekeningen, maar staan niet in de tabel). */
const visible = computed(() => ds.value.columns.flatMap((col, c) => (col.hidden ? [] : [{ col, c }])))
const hiddenRowSet = computed(() => new Set(ds.value.hiddenRows ?? []))

/**
 * Grote datasets (v0.55.0, ADR 0047): vanaf 400 zichtbare rijen tekent de tabel alleen de rijen in
 * beeld, met een buffer erboven en eronder. Twee lege rijen houden de schuifbalk op de goede lengte.
 */
const VIRTUAL_FROM = 400
const BUFFER = 30
const scroller = ref<HTMLDivElement>()
const scrollTop = ref(0)
const viewH = ref(600)
const rowH = ref(35)
const headH = ref(64)
const shownRows = computed(() => {
  const hidden = hiddenRowSet.value
  const out: number[] = []
  for (let r = 0; r < ds.value.rows.length; r++) if (!hidden.has(r)) out.push(r)
  return out
})
const virtual = computed(() => shownRows.value.length > VIRTUAL_FROM)
/** Alle kolommen van een rij: nummer, zichtbare kolommen, Gem. en SD per groep, en de lege kolom rechts. */
const spanAll = computed(() => 2 + visible.value.length + 2 * visible.value.filter(({ c }) => calcAfter.value[c]).length)
const win = computed(() => {
  const all = shownRows.value
  if (!virtual.value) return { rows: all.map((r) => ({ r, row: ds.value.rows[r]! })), before: 0, after: 0 }
  const first = Math.max(0, Math.floor((scrollTop.value - headH.value) / rowH.value) - BUFFER)
  const last = Math.min(all.length, first + Math.ceil(viewH.value / rowH.value) + 2 * BUFFER)
  return { rows: all.slice(first, last).map((r) => ({ r, row: ds.value.rows[r]! })), before: first * rowH.value, after: (all.length - last) * rowH.value }
})
function onScroll() {
  const el = scroller.value
  if (!el) return
  scrollTop.value = el.scrollTop
  viewH.value = el.clientHeight
  // De echte hoogte van een rij en van de kop, zodat de opvulling klopt bij elke zoomstand.
  const body = table.value?.tBodies[0]
  const sample = body && [...body.rows].find((tr) => !tr.classList.contains('spacer'))
  if (sample?.offsetHeight) rowH.value = sample.offsetHeight
  if (table.value?.tHead?.offsetHeight) headH.value = table.value.tHead.offsetHeight
}
watch(virtual, (v) => v && void nextTick(onScroll), { immediate: true })
/** Een rij buiten beeld eerst in beeld scrollen. */
function bringIntoView(r: number) {
  const el = scroller.value
  const pos = shownRows.value.indexOf(r)
  if (!el || pos < 0) return
  el.scrollTop = Math.max(0, headH.value + pos * rowH.value - el.clientHeight / 2)
  onScroll()
}
const hiddenColumns = computed(() => ds.value.columns.filter((c) => c.hidden).length)

/** Na de laatste zichtbare kolom van elke groep komen Gem. en SD, als die aan staan. */
const calcAfter = computed(() =>
  ds.value.columns.map((c, i) =>
    ds.value.showStats && !c.hidden && c.group && !ds.value.columns.slice(i + 1).some((d) => d.group === c.group && !d.hidden) ? c.group : null,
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
  for (const { col: c, c: i } of visible.value) {
    const last = out[out.length - 1]
    if (last && c.group && last.group === c.group) last.span++
    else out.push({ group: c.group, span: 1, calc: false })
    if (calcAfter.value[i]) out[out.length - 1]!.calc = true
  }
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
  if (formulaError.value && !value.startsWith('=')) formulaError.value = ''
  const row = ds.value.rows[r]!
  row[c] = isExcluded(row[c] ?? '') && value.trim() ? EXCLUDED + value : value
}

const suspects = computed(() => new Map(findSuspects(ds.value).map((s) => [`${s.row}:${s.column}`, s])))

// ---- Invoercontrole (v0.40.0, ADR 0032): alleen aanwijzen, nooit weigeren ----
const checksOpen = ref(false)
const checks = computed(() => checkDataset(ds.value))
const checkCells = computed(() => checksByCell(checks.value))
/** Meldingen die om aandacht vragen; `censored` is uitleg en telt niet mee in het getal op de knop. */
const warnings = computed(() => checks.value.filter((c) => c.kind !== 'censored'))
const colName = (i: number) => ds.value.columns[i]?.name ?? ''
const num = (v: number | null) => (v === null ? '' : fixed(v, Math.max(0, Math.min(6, 3 - Math.floor(Math.log10(Math.abs(v) || 1)))), locale.value).replace(/([.,]\d*?)0+$/, '$1').replace(/[.,]$/, '').replace(/^-/, '−'))
function checkText(c: Check) {
  switch (c.kind) {
    case 'decimal':
      return t(c.factor > 1 ? 'checks.decimalBig' : 'checks.decimalSmall', { value: cellText(ds.value.rows[c.row]?.[c.column] ?? ''), factor: num(c.factor > 1 ? c.factor : 1 / c.factor), ref: num(c.ref), fix: c.fix, among: t(`checks.among.${c.among}`) })
    case 'unitInCell':
      return c.converted ? t('checks.unitConvert', { cell: cellText(ds.value.rows[c.row]?.[c.column] ?? ''), unit: ds.value.columns[c.column]?.unit ?? '', fix: c.fix }) : t('checks.unitInCell', { cell: cellText(ds.value.rows[c.row]?.[c.column] ?? ''), unit: c.unit })
    case 'unitMix':
      return t('checks.unitMix', { name: groupName(c.group), units: c.units.join(', ') })
    case 'limit': {
      const lim = c.min !== null && c.value < c.min ? t('checks.below', { v: num(c.min) }) : t('checks.above', { v: num(c.max) })
      return t(c.custom ? 'checks.limitOwn' : 'checks.limit', { value: num(c.value), limit: lim, q: t(`quantity.${limitsQuantity(c.column)}`) })
    }
    case 'censored':
      return t('checks.censored', { n: c.n }, c.n) + (c.unknown ? ' ' + t('checks.censoredUnknown', { n: c.unknown }, c.unknown) : '')
  }
}
const limitsQuantity = (i: number) => {
  const col = ds.value.columns[i]
  return (col && quantityOf(col)) ?? 'signal'
}
const checkWhere = (c: Check) => ('row' in c ? t('checks.where', { row: c.row + 1, column: colName(c.column) }) : colName(c.column))
const checkFix = (c: Check) => (c.kind === 'decimal' || (c.kind === 'unitInCell' && c.fix !== null) ? c.fix : null)
function applyFix(c: Check) {
  const fix = checkFix(c)
  if (fix === null || !('row' in c)) return
  const row = ds.value.rows[c.row]!
  row[c.column] = isExcluded(row[c.column] ?? '') ? EXCLUDED + fix : fix
}
function ignoreCheck(c: Check) {
  ds.value.ignoredChecks = [...(ds.value.ignoredChecks ?? []), c.key]
}
function goToCheck(c: Check) {
  if (!('row' in c)) return
  const el = focusCell(c.row, c.column)
  el?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  el?.select()
}
const cellCheckTitle = (r: number, c: number) => (checkCells.value.get(`${r}:${c}`) ?? []).map(checkText).join(' · ')
function suspectTitle(r: number, c: number) {
  const s = suspects.value.get(`${r}:${c}`)
  if (!s) return undefined
  return t(`outliers.title.${s.test}`, { stat: s.stat.toFixed(3), crit: s.critical.toFixed(3), n: s.n, lo: s.lo?.toFixed(3) ?? '', hi: s.hi?.toFixed(3) ?? '' }) + ' ' + t(`outliers.among.${s.among}`)
}

function focusCell(r: number, c: number) {
  const find = () => table.value?.querySelector<HTMLInputElement>(`[data-r="${r}"][data-c="${c}"]`)
  const el = find()
  if (!el && virtual.value && r < ds.value.rows.length) {
    bringIntoView(r)
    void nextTick(() => find()?.focus())
    return null
  }
  el?.focus()
  return el
}

// Klikken op een punt in een grafiek kiest de cel in de tabel.
watch(cellRequest, async (req) => {
  if (!req || req.datasetId !== ds.value.id) return
  cellRequest.value = null
  await nextTick()
  const el = focusCell(req.row, req.column)
  el?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  el?.select()
})

// ---- Een blok cellen kiezen, kopiëren, wissen en doortrekken (v0.24.0, ADR 0016) ----
const anchorCell = ref<{ r: number; c: number } | null>(null)
const range = ref<Range | null>(null)
/** Een blok van meer dan één cel. */
const block = computed(() => (range.value && (range.value.r0 !== range.value.r1 || range.value.c0 !== range.value.c1) ? range.value : null))
const inRange = (r: number, c: number) => !!block.value && r >= block.value.r0 && r <= block.value.r1 && c >= block.value.c0 && c <= block.value.c1
/** Het vulgreepje staat rechtsonder in het blok, of in de gekozen cel. */
const handleAt = computed(() => (range.value ? { r: range.value.r1, c: range.value.c1 } : focused.value))

function select(r: number, c: number, extend: boolean) {
  if (!extend || !anchorCell.value) anchorCell.value = { r, c }
  range.value = normalize(anchorCell.value, { r, c })
}
function onCellDown(e: MouseEvent, r: number, c: number) {
  if (e.button !== 0) return
  if (e.shiftKey && anchorCell.value) {
    e.preventDefault()
    select(r, c, true)
    focusCell(r, c)
  } else select(r, c, false)
}
function onCellEnter(e: MouseEvent, r: number, c: number) {
  if (filling.value) {
    filling.value.to = Math.max(filling.value.from, r)
    return
  }
  if (e.buttons === 1 && anchorCell.value) select(r, c, true)
}

/** Volgende zichtbare rij in een richting. */
function nextRow(r: number, d: number) {
  let n = r + d
  while (n >= 0 && n < ds.value.rows.length && hiddenRowSet.value.has(n)) n += d
  return n
}
function nextCol(c: number, d: number) {
  let n = c + d
  while (n >= 0 && n < ds.value.columns.length && ds.value.columns[n]!.hidden) n += d
  return n
}

function onKey(e: KeyboardEvent, r: number, c: number) {
  const ctrl = e.ctrlKey || e.metaKey
  const input = e.target as HTMLInputElement
  const key = e.key.toLowerCase()
  const move = (nr: number, nc: number, extend = false) => {
    e.preventDefault()
    if (nr < 0 || nc < 0 || nc >= ds.value.columns.length) return
    select(nr, nc, extend)
    focusCell(nr, nc)
  }
  if (ctrl && e.shiftKey && key === 'e') {
    e.preventDefault()
    toggleExcluded()
  } else if (e.altKey && e.shiftKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
    e.preventDefault()
    const to = c + (e.key === 'ArrowLeft' ? -1 : 1)
    if (to < 0 || to >= ds.value.columns.length) return
    moveColumn(ds.value, c, to)
    nextTick(() => move(r, to))
  } else if (e.shiftKey && !ctrl && e.key.startsWith('Arrow')) {
    const f = range.value && anchorCell.value ? { r: anchorCell.value.r === range.value.r0 ? range.value.r1 : range.value.r0, c: anchorCell.value.c === range.value.c0 ? range.value.c1 : range.value.c0 } : { r, c }
    const d = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key]!
    if (!anchorCell.value) anchorCell.value = { r, c }
    const nr = d[0] ? nextRow(f.r, d[0]) : f.r
    const nc = d[1] ? nextCol(f.c, d[1]) : f.c
    e.preventDefault()
    if (nr < 0 || nr >= ds.value.rows.length || nc < 0 || nc >= ds.value.columns.length) return
    range.value = normalize(anchorCell.value, { r: nr, c: nc })
  } else if (e.key === 'Enter' || e.key === 'ArrowDown') {
    move(nextRow(r, 1), c)
  } else if (e.key === 'ArrowUp') {
    move(nextRow(r, -1), c)
  } else if (e.key === 'ArrowLeft' && input.selectionStart === 0 && input.selectionEnd === 0) {
    move(r, nextCol(c, -1))
  } else if (e.key === 'ArrowRight' && input.selectionStart === input.value.length && input.selectionEnd === input.value.length) {
    move(r, nextCol(c, 1))
  } else if ((e.key === 'Delete' || e.key === 'Backspace') && block.value) {
    e.preventDefault()
    clearRange(ds.value, block.value)
  } else if (e.key === 'Escape' && block.value) {
    range.value = null
  } else if (ctrl && key === 'd') {
    e.preventDefault()
    fillBlock()
  } else if (ctrl && (key === 'f' || key === 'h')) {
    e.preventDefault()
    openFind(key === 'h')
  } else if (e.shiftKey && e.key === 'F2') {
    e.preventDefault()
    openNote(r, c)
  } else if (ctrl && !e.shiftKey && e.key === '9') {
    e.preventDefault()
    hideRows()
  } else if (ctrl && !e.shiftKey && e.key === '0') {
    e.preventDefault()
    hideColumns()
  } else if (ctrl && e.shiftKey && (e.key === '9' || e.key === '(' || e.key === '0' || e.key === ')')) {
    e.preventDefault()
    showAll()
  } else if (ctrl && (e.key === '+' || e.key === '=') && e.shiftKey) {
    e.preventDefault()
    insertRow(ds.value, r)
    nextTick(() => focusCell(r, c))
  } else if (ctrl && e.key === '-') {
    e.preventDefault()
    const rows = block.value ? Array.from({ length: block.value.r1 - block.value.r0 + 1 }, (_, i) => block.value!.r0 + i) : [r]
    removeRows(ds.value, rows)
    range.value = null
    nextTick(() => focusCell(Math.min(r, ds.value.rows.length - 1), c))
  } else if (e.key === 'F1' || (ctrl && e.key === '/')) {
    e.preventDefault()
    shortcutsOpen.value = true
  }
}

/** Ctrl+D: de gevulde cellen bovenin het blok bepalen de reeks, de rest van het blok wordt gevuld. */
function fillBlock() {
  const g = block.value
  if (!g || g.r1 === g.r0) return
  for (let c = g.c0; c <= g.c1; c++) {
    if (ds.value.columns[c]?.hidden) continue
    const rows = Array.from({ length: g.r1 - g.r0 + 1 }, (_, i) => g.r0 + i).filter((r) => !hiddenRowSet.value.has(r))
    let k = 0
    while (k < rows.length && cellText(ds.value.rows[rows[k]!]?.[c] ?? '').trim()) k++
    if (k === 0 || k === rows.length) continue
    fillDown(ds.value, c, rows.slice(0, k), rows.slice(k))
  }
}

// Het vulgreepje: slepen naar beneden trekt elke kolom van het blok door.
const filling = ref<{ from: number; to: number } | null>(null)
function startFill(e: PointerEvent) {
  const g = range.value ?? (focused.value ? normalize(focused.value, focused.value) : null)
  if (!g) return
  e.preventDefault()
  range.value = g
  filling.value = { from: g.r1, to: g.r1 }
  const onMove = (ev: PointerEvent) => {
    const td = (document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null)?.closest('td')
    const input = td?.querySelector<HTMLInputElement>('input[data-r]')
    if (input && filling.value) filling.value.to = Math.max(filling.value.from, Number(input.dataset.r))
  }
  const onUp = () => {
    document.removeEventListener('pointermove', onMove)
    document.removeEventListener('pointerup', onUp)
    const f = filling.value
    filling.value = null
    if (!f || f.to <= f.from) return
    const rows = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i).filter((r) => !hiddenRowSet.value.has(r))
    for (let c = g.c0; c <= g.c1; c++) if (!ds.value.columns[c]?.hidden) fillDown(ds.value, c, rows(g.r0, g.r1), rows(g.r1 + 1, f.to))
    range.value = { ...g, r1: f.to }
  }
  document.addEventListener('pointermove', onMove)
  document.addEventListener('pointerup', onUp)
}
const inFill = (r: number, c: number) => !!filling.value && !!range.value && r > filling.value.from && r <= filling.value.to && c >= range.value.c0 && c <= range.value.c1

function onCopy(e: ClipboardEvent, cut = false) {
  if (!block.value) return
  e.preventDefault()
  e.clipboardData?.setData('text/plain', rangeText(ds.value, block.value))
  if (cut) clearRange(ds.value, block.value)
}

// ---- Verbergen ----
function selectedRows() {
  const g = range.value ?? (focused.value ? normalize(focused.value, focused.value) : null)
  return g ? Array.from({ length: g.r1 - g.r0 + 1 }, (_, i) => g.r0 + i).filter((r) => r < ds.value.rows.length) : []
}
function hideRows() {
  const rows = selectedRows()
  if (!rows.length) return
  setRowsHidden(ds.value, rows, true)
  range.value = null
}
function hideColumns() {
  const g = range.value ?? (focused.value ? normalize(focused.value, focused.value) : null)
  if (!g) return
  // Minstens één kolom blijft zichtbaar.
  for (let c = g.c0; c <= g.c1 && visible.value.length > 1; c++) ds.value.columns[c]!.hidden = true
  range.value = null
}
function showAll() {
  delete ds.value.hiddenRows
  for (const c of ds.value.columns) delete c.hidden
}

// ---- Kolommen verslepen ----
const dragFrom = ref<number | null>(null)
const dragOver = ref<number | null>(null)
function onDragStart(e: DragEvent, c: number) {
  dragFrom.value = c
  e.dataTransfer?.setData('text/plain', ds.value.columns[c]!.name)
  if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'
}
function onDrop(c: number) {
  if (dragFrom.value !== null) moveColumn(ds.value, dragFrom.value, c)
  dragFrom.value = dragOver.value = null
  selected.value = []
}

// ---- Opmerking en kleur per cel ----
const note = ref<{ r: number; c: number; text: string } | null>(null)
function openNote(r: number, c: number) {
  const col = ds.value.columns[c]
  if (!col || r >= ds.value.rows.length) return
  note.value = { r, c, text: cellMeta(ds.value, r, col.id)?.note ?? '' }
}
function saveNote() {
  const n = note.value
  if (!n) return
  const id = ds.value.columns[n.c]!.id
  setCellMeta(ds.value, n.r, id, { ...cellMeta(ds.value, n.r, id), note: n.text })
  note.value = null
  focusCell(n.r, n.c)
}
function colorCells(color: CellColor | null) {
  const g = range.value ?? (focused.value ? normalize(focused.value, focused.value) : null)
  if (!g) return
  for (let r = g.r0; r <= Math.min(g.r1, ds.value.rows.length - 1); r++)
    for (let c = g.c0; c <= g.c1; c++) {
      const id = ds.value.columns[c]!.id
      setCellMeta(ds.value, r, id, { ...cellMeta(ds.value, r, id), color: color ?? undefined })
    }
}
const metaOf = (r: number, c: number) => cellMeta(ds.value, r, ds.value.columns[c]!.id)
const noteCell = computed(() => (note.value ? t('dataset.cell', { row: note.value.r + 1, column: ds.value.columns[note.value.c]?.name ?? '' }) : ''))

// ---- Zoeken en vervangen ----
const find = ref<{ query: string; replace: string; matchCase: boolean; whole: boolean; withReplace: boolean; at: number; done: number | null } | null>(null)
const findInput = ref<HTMLInputElement>()
const hits = computed(() => (find.value ? findCells(ds.value, find.value.query, find.value) : []))
const hitSet = computed(() => new Set(hits.value.map((h) => `${h.r}:${h.c}`)))
async function openFind(withReplace = false) {
  find.value = { query: find.value?.query ?? '', replace: find.value?.replace ?? '', matchCase: false, whole: false, withReplace, at: -1, done: null }
  await nextTick()
  findInput.value?.focus()
  findInput.value?.select()
}
async function goHit(d: number) {
  const f = find.value
  if (!f || !hits.value.length) return
  f.at = (f.at + d + hits.value.length) % hits.value.length
  const h = hits.value[f.at]!
  if (hiddenRowSet.value.has(h.r)) setRowsHidden(ds.value, [h.r], false)
  if (ds.value.columns[h.c]?.hidden) delete ds.value.columns[h.c]!.hidden
  await nextTick()
  const cell = () => table.value?.querySelector<HTMLInputElement>(`[data-r="${h.r}"][data-c="${h.c}"]`)
  // Bij een grote tabel staat de treffer misschien nog niet in de DOM: eerst erheen scrollen.
  if (!cell() && virtual.value) bringIntoView(h.r), await nextTick()
  cell()?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  select(h.r, h.c, false)
}
function replaceOne() {
  const f = find.value
  if (!f || !hits.value.length) return
  const h = hits.value[Math.max(0, f.at)]!
  f.done = replaceCells(ds.value, f.query, f.replace, f, [h])
  f.at = Math.max(-1, f.at - 1)
  goHit(1)
}
function replaceAll() {
  const f = find.value
  if (!f) return
  f.done = replaceCells(ds.value, f.query, f.replace, f)
}

const toolsOpen = ref(false)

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
  if (e.key === 'Enter' && (e.target as HTMLInputElement).value.trim().startsWith('=') && typedFormula(r, c, (e.target as HTMLInputElement).value)) {
    e.preventDefault()
    return
  }
  if (!(await acceptSuggestion(e, r, c))) onKey(e, r, c)
}

// ---- Een formule typen zoals in Excel (v0.28.0, ADR 0020) ----
const formulaError = ref('')
/**
 * `=A*2+B` in een cel maakt van de hele kolom een berekende kolom: dezelfde formule voor elke rij, zoals
 * doortrekken in Excel. Staan er al andere getallen in de kolom, dan blijft het tekst met een melding.
 */
function typedFormula(r: number, c: number, text: string) {
  const col = ds.value.columns[c]!
  formulaError.value = ''
  if (col.formula) return false
  const others = ds.value.rows.some((row, i) => i !== r && cellText(row[c] ?? '').trim())
  if (others) {
    formulaError.value = t('formula.expr.notEmpty')
    return true
  }
  try {
    const node = parseExpr(text, ds.value)
    if (refsOf(node).has(`c:${col.id}`)) throw new ExprError('self')
    ds.value.rows[r]![c] = ''
    col.formula = { op: 'expr', expr: storeExpr(node) }
    col.kind = 'number'
    recompute(ds.value, locale.value)
    focusCell(Math.min(r + 1, ds.value.rows.length - 1), c)
  } catch (err) {
    if (!(err instanceof ExprError)) throw err
    formulaError.value = exprMessage(err)
  }
  return true
}
function exprMessage(err: ExprError) {
  return t(`formula.expr.errors.${err.code}`, { what: err.detail })
}

function removeRow(r: number) {
  removeRows(ds.value, [r])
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
      <button class="btn" :title="$t('grid.findKey')" @click="openFind(false)">{{ $t('grid.find') }}</button>
      <button v-if="checks.length || dataset.ignoredChecks?.length" class="btn" :class="{ warnbtn: warnings.length }" :aria-expanded="checksOpen" @click="checksOpen = !checksOpen">
        {{ $t('checks.open') }}<span v-if="warnings.length" class="count-badge">{{ warnings.length }}</span>
      </button>
      <span class="spacer" />
      <button v-if="dataset.hiddenRows?.length || hiddenColumns" class="btn hidden-n" @click="showAll">{{ [dataset.hiddenRows?.length ? $t('grid.hiddenRows', { n: dataset.hiddenRows.length }, dataset.hiddenRows.length) : '', hiddenColumns ? $t('grid.hiddenColumns', { n: hiddenColumns }, hiddenColumns) : ''].filter(Boolean).join(', ') }} · {{ $t('grid.showAll') }}</button>
      <button class="btn quiet" :aria-label="$t('grid.shortcuts')" :title="$t('grid.shortcuts')" @click="shortcutsOpen = true">⌨</button>
      <button class="btn quiet" :aria-expanded="notesOpen" @click="notesOpen = !notesOpen">{{ $t('dataset.notes') }}<span v-if="dataset.notes?.trim()" class="dotmark" aria-hidden="true" /></button>
      <button class="btn quiet" @click="toolsOpen = true">{{ $t('tools.open') }}</button>
      <button class="btn quiet" :title="$t('dataset.transposeHint')" @click="transpose">{{ $t('dataset.transpose') }}</button>
      <button class="btn quiet" @click="emit('rename')">{{ $t('dataset.rename') }}</button>
      <button class="btn quiet" @click="confirming = true">{{ $t('dataset.remove') }}</button>
    </div>
    <label v-if="notesOpen" class="notes">
      <span>{{ $t('dataset.notesLabel') }}</span>
      <textarea v-model="dataset.notes" rows="3" :placeholder="$t('dataset.notesPlaceholder')" />
    </label>
    <section v-if="checksOpen" class="checks" :aria-label="$t('checks.open')">
      <p class="checks-intro">{{ $t('checks.intro') }}</p>
      <ul v-if="checks.length">
        <li v-for="c in checks" :key="c.key" :class="['check', c.kind]">
          <span class="where">{{ checkWhere(c) }}</span>
          <span class="msg">{{ checkText(c) }}</span>
          <span class="acts">
            <label v-if="c.kind === 'censored'" class="censored">
              {{ $t('checks.censoredMode') }}
              <select :value="dataset.censored ?? 'omit'" @change="dataset.censored = ($event.target as HTMLSelectElement).value as typeof dataset.censored">
                <option v-for="m in CENSORED_MODES" :key="m" :value="m">{{ $t(`checks.mode.${m}`) }}</option>
              </select>
            </label>
            <button v-if="checkFix(c) !== null" class="btn" @click="applyFix(c)">{{ c.kind === 'unitInCell' && c.converted ? $t('checks.convert') : $t('checks.fix', { value: checkFix(c) }) }}</button>
            <button v-if="'row' in c" class="btn quiet" @click="goToCheck(c)">{{ $t('checks.go') }}</button>
            <button v-if="c.kind !== 'censored'" class="btn quiet" @click="ignoreCheck(c)">{{ $t('checks.ignore') }}</button>
          </span>
        </li>
      </ul>
      <p v-else class="checks-intro">{{ $t('checks.none') }}</p>
      <button v-if="dataset.ignoredChecks?.length" class="link" @click="dataset.ignoredChecks = undefined">{{ $t('checks.restore', { n: dataset.ignoredChecks.length }, dataset.ignoredChecks.length) }}</button>
    </section>
    <div v-if="find" class="findbar" role="search" :aria-label="$t('grid.find')">
      <input ref="findInput" v-model="find.query" class="fin" type="search" :placeholder="$t('grid.findPlaceholder')" :aria-label="$t('grid.findPlaceholder')" @input="find.at = -1; find.done = null" @keydown.enter.prevent="goHit($event.shiftKey ? -1 : 1)" @keydown.esc="find = null" />
      <span class="count" aria-live="polite">{{ !find.query ? '' : find.at >= 0 && hits.length ? $t('grid.hits', { at: find.at + 1, n: hits.length }) : $t('grid.found', { n: hits.length }, hits.length) }}</span>
      <button class="btn" :disabled="!hits.length" :aria-label="$t('grid.prev')" @click="goHit(-1)">↑</button>
      <button class="btn" :disabled="!hits.length" :aria-label="$t('grid.next')" @click="goHit(1)">↓</button>
      <label class="ck"><input v-model="find.matchCase" type="checkbox" />{{ $t('grid.matchCase') }}</label>
      <label class="ck"><input v-model="find.whole" type="checkbox" />{{ $t('grid.whole') }}</label>
      <button v-if="!find.withReplace" class="btn quiet" @click="find.withReplace = true">{{ $t('grid.replace') }}…</button>
      <template v-else>
        <input v-model="find.replace" class="fin" type="text" :placeholder="$t('grid.replaceWith')" :aria-label="$t('grid.replaceWith')" />
        <button class="btn" :disabled="!hits.length" @click="replaceOne">{{ $t('grid.replace') }}</button>
        <button class="btn" :disabled="!hits.length" @click="replaceAll">{{ $t('grid.replaceAll') }}</button>
      </template>
      <span v-if="find.done !== null" class="count" role="status">{{ $t('grid.replaced', { n: find.done }, find.done) }}</span>
      <button class="btn quiet" :aria-label="$t('grid.close')" @click="find = null">✕</button>
    </div>
    <p v-if="formulaError" class="fxerr" role="alert">{{ formulaError }} <button class="fxx" :aria-label="$t('grid.close')" @click="formulaError = ''">✕</button></p>
    <div v-if="focused || block" class="cellbar" role="toolbar" :aria-label="$t('grid.cellTools')">
      <span class="where">{{ block ? $t('grid.blockSize', { rows: block.r1 - block.r0 + 1, columns: block.c1 - block.c0 + 1 }) : focused ? $t('dataset.cell', { row: focused.r + 1, column: dataset.columns[focused.c]?.name ?? '' }) : '' }}</span>
      <button class="btn" :disabled="!focused || focused.r >= dataset.rows.length" :title="'Shift+F2'" @click="focused && openNote(focused.r, focused.c)">{{ $t('grid.note') }}</button>
      <span class="swatches" role="group" :aria-label="$t('grid.color')">
        <button v-for="col in CELL_COLORS" :key="col" class="sw-c" :class="col" :aria-label="$t(`grid.colors.${col}`)" :title="$t(`grid.colors.${col}`)" @click="colorCells(col)" />
        <button class="sw-c none" :aria-label="$t('grid.noColor')" :title="$t('grid.noColor')" @click="colorCells(null)">✕</button>
      </span>
      <button class="btn quiet" :title="'Ctrl+9'" @click="hideRows">{{ $t('grid.hideRows') }}</button>
      <button class="btn quiet" :title="'Ctrl+0'" @click="hideColumns">{{ $t('grid.hideColumns') }}</button>
      <button v-if="block && block.r1 > block.r0" class="btn quiet" :title="'Ctrl+D'" @click="fillBlock">{{ $t('grid.fillDown') }}</button>
      <button v-if="block" class="btn quiet" :title="$t('grid.clearKey')" @click="clearRange(dataset, block)">{{ $t('grid.clear') }}</button>
    </div>
    <div v-if="note" class="notebar">
      <label>
        <span>{{ $t('grid.noteFor', { cell: noteCell }) }}</span>
        <textarea v-model="note.text" rows="2" maxlength="2000" @keydown.enter.ctrl.prevent="saveNote" @keydown.esc="note = null" />
      </label>
      <button class="btn" @click="saveNote">{{ $t('grid.save') }}</button>
      <button class="btn quiet" @click="note = null">{{ $t('dataset.cancel') }}</button>
    </div>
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

    <div ref="scroller" class="scroll" @scroll.passive="onScroll">
      <table ref="table" class="g" data-tour="grid">
        <thead>
          <tr v-if="dataset.groups.length" class="groups">
            <th class="rn" role="none" />
            <template v-for="(s, i) in segments" :key="i">
              <th :colspan="s.span" :role="s.group ? undefined : 'none'">
                <div v-if="s.group" class="group">
                  <span class="bracket" />{{ $t('dataset.replicates', { name: groupName(s.group), n: groupSize(s.group) }) }}<span class="bracket" />
                </div>
              </th>
              <th v-if="s.calc" colspan="2" role="none" />
            </template>
            <th class="addc" role="none" />
          </tr>
          <tr>
            <th class="rn"><span class="sr-only">{{ $t('grid.rowHeader') }}</span></th>
            <template v-for="{ col, c } in visible" :key="col.id">
              <th
                :class="{ num: col.kind === 'number', open: editing?.index === c, fx: col.formula, sel: selected.includes(c), drop: dragOver === c && dragFrom !== c }"
                :data-col="c"
                :aria-selected="selected.includes(c)"
                draggable="true"
                @dragstart="onDragStart($event, c)"
                @dragover.prevent="dragOver = c"
                @dragleave="dragOver = dragOver === c ? null : dragOver"
                @drop.prevent="onDrop(c)"
                @dragend="dragFrom = dragOver = null"
              >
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
          <tr v-if="win.before" class="spacer" aria-hidden="true"><td :colspan="spanAll" :style="{ height: `${win.before}px` }" /></tr>
          <tr v-for="{ r, row } in win.rows" :key="r">
            <td class="rn">
              <span class="rn-n">{{ r + 1 }}</span>
              <button class="rn-x" :aria-label="$t('dataset.removeRow', { row: r + 1 })" tabindex="-1" @click="removeRow(r)">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
              </button>
            </td>
            <template v-for="{ col, c } in visible" :key="col.id">
              <td
                :class="[
                  { num: col.kind === 'number', bad: !col.formula && isInvalid(col, row[c] ?? ''), fx: col.formula, ex: isExcluded(row[c] ?? ''), suspect: suspects.has(`${r}:${c}`), checked: checkCells.has(`${r}:${c}`), insel: inRange(r, c), infill: inFill(r, c), hit: hitSet.has(`${r}:${c}`), noted: !!metaOf(r, c)?.note },
                  metaOf(r, c)?.color ? `mark-${metaOf(r, c)!.color}` : '',
                ]"
                :title="[metaOf(r, c)?.note, isInvalid(col, row[c] ?? '') ? $t('dataset.invalid') : isExcluded(row[c] ?? '') ? $t('outliers.excludedCell') : suspectTitle(r, c), cellCheckTitle(r, c)].filter(Boolean).join(' · ') || undefined"
                @mousedown="onCellDown($event, r, c)"
                @mouseenter="onCellEnter($event, r, c)"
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
                  @copy="onCopy($event)"
                  @cut="onCopy($event, true)"
                />
                <span v-if="handleAt && handleAt.r === r && handleAt.c === c && !col.formula" class="fill" :title="$t('grid.fillHandle')" @pointerdown="startFill" />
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
          <tr v-if="win.after" class="spacer" aria-hidden="true"><td :colspan="spanAll" :style="{ height: `${win.after}px` }" /></tr>
          <tr class="ghost">
            <td class="rn">+</td>
            <template v-for="{ col, c } in visible" :key="col.id">
            <td :class="{ num: col.kind === 'number', infill: inFill(dataset.rows.length, c) }" @mouseenter="onCellEnter($event, dataset.rows.length, c)">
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
            <template v-for="{ c } in visible" :key="dataset.columns[c]!.id">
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

    <ShortcutsDialog v-if="shortcutsOpen" @close="shortcutsOpen = false" />
    <DatasetTools v-if="toolsOpen" :dataset="dataset" @close="toolsOpen = false" />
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
.notes { display: flex; flex-direction: column; gap: 4px; font-size: 0.75rem; font-weight: 600; color: var(--text-2); }
.notes textarea { resize: vertical; min-height: 60px; padding: 8px 10px; border: 1px solid var(--border-strong); border-radius: 8px; font: inherit; font-size: 0.8125rem; font-weight: 400; color: var(--text); }
.notes textarea:focus { outline: none; border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-ring); }
.dotmark { display: inline-block; width: 6px; height: 6px; margin-left: 5px; border-radius: 50%; background: var(--accent); vertical-align: middle; }
.toolbar { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.label { font-size: 0.8125rem; color: var(--muted); margin-right: 2px; }
.spacer { flex: 1; }
.btn { height: 32px; padding: 0 12px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); font-size: 0.8125rem; }
.btn:hover { background: var(--subtle); }
.btn.quiet { border-color: transparent; background: none; color: var(--text-2); }
.btn.quiet:hover { background: var(--subtle); }
.btn.danger { border: 0; background: var(--danger); color: var(--on-danger); font-weight: 600; }
.confirm { display: flex; align-items: center; gap: 8px; padding: 8px 12px; border-radius: 10px; background: var(--danger-light); color: var(--danger-text); font-size: 0.8125rem; }
.confirm span { flex: 1; }
.scroll { overflow: auto; max-height: calc(100vh - 230px); border: 1px solid var(--border); border-radius: 8px; }
.g tr.spacer td { padding: 0; border: 0; background: none; }
.g { border-collapse: collapse; font-size: 0.8125rem; font-variant-numeric: tabular-nums; min-width: 100%; }
.g th, .g td { border: 1px solid var(--border); padding: 0; height: 34px; text-align: left; }
.g tr > :first-child { border-left: 0; }
.g tr > :last-child { border-right: 0; }
.g thead tr:first-child th { border-top: 0; }
.g tfoot tr th, .g tfoot tr td { border-bottom: 0; }
.g thead th { background: var(--subtle); font-weight: 600; position: sticky; top: 0; z-index: 1; }
.g thead tr.groups + tr th { top: 30px; }
.groups th { height: 30px; font-weight: 500; }
.group { display: flex; align-items: center; gap: 8px; padding: 0 10px; font-size: 0.75rem; color: var(--accent-dark); white-space: nowrap; }
.bracket { flex: 1; height: 6px; border-top: 1.5px solid var(--accent); min-width: 8px; }
.bracket:first-child { border-left: 1.5px solid var(--accent); }
.bracket:last-child { border-right: 1.5px solid var(--accent); }
.hd { display: flex; align-items: center; gap: 4px; padding: 0 4px 0 10px; min-width: 96px; height: 33px; cursor: pointer; }
.g thead th:has(.hd):hover, .g thead th.open { background: var(--border); }
.g thead th:has(.hd):hover .mn { color: var(--text); }
.addc { width: 40px; min-width: 40px; background: var(--surface-2); }
.g td.addc input { min-width: 40px; }
.g thead th.addc { background: var(--subtle); }
.mn.add { margin: 0 auto; color: var(--accent); }
.hd-name { flex: 1; white-space: nowrap; }
.num .hd-name { text-align: right; }
.unit { font-weight: 400; color: var(--muted); }
.fx-mark { margin-right: 4px; font-weight: 700; color: var(--accent); }
.g td.fx { background: var(--accent-faint); }
.g td.fx input { color: var(--accent-dark); cursor: default; }
.mn { width: 24px; height: 24px; flex: none; border: 0; border-radius: 6px; background: none; color: var(--muted); display: flex; align-items: center; justify-content: center; }
.mn:hover, .mn[aria-expanded="true"] { background: var(--border); color: var(--text); }
.rn { width: 40px; min-width: 40px; background: var(--subtle); color: var(--muted); font-size: 0.75rem; font-weight: 400; text-align: center !important; position: relative; }
.rn-x { display: none; position: absolute; inset: 4px 6px; border: 0; border-radius: 6px; background: var(--danger-light); color: var(--danger-text); align-items: center; justify-content: center; }
tr:hover .rn-x { display: flex; }
tr:hover .rn-n { visibility: hidden; }
td input { width: 100%; height: 33px; min-width: 80px; box-sizing: border-box; border: 0; background: transparent; padding: 0 10px; font: inherit; font-variant-numeric: tabular-nums; }
td.num input { text-align: right; }
td input:focus { outline: none; box-shadow: inset 0 0 0 2px var(--accent); background: var(--surface); }
td.bad { background: var(--warn-bg); }
td.ex { background: var(--subtle-2); }
.g thead th.sel { background: var(--accent-light); box-shadow: inset 0 -2px 0 var(--accent); }
.selbar { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; padding: 6px 10px; border-radius: 10px; background: var(--accent-light); color: var(--accent-dark); font-size: 0.8125rem; }
.selbar span { margin-right: 4px; font-weight: 600; }
td.ex input { color: var(--faint); text-decoration: line-through; }
td.suspect { position: relative; }
td.checked { position: relative; }
td.checked::before { content: ''; position: absolute; top: 0; right: 0; border-style: solid; border-width: 0 8px 8px 0; border-color: transparent var(--warn-border) transparent transparent; pointer-events: none; }
.warnbtn { border-color: var(--warn-border); background: var(--warn-bg); color: var(--warn-text); }
.count-badge { display: inline-block; min-width: 18px; margin-left: 6px; padding: 0 5px; border-radius: 9px; background: var(--warn-text); color: var(--surface); font-size: 0.6875rem; font-weight: 700; line-height: 18px; text-align: center; }
.checks { display: flex; flex-direction: column; gap: 6px; padding: 10px 12px; border: 1px solid var(--warn-border); border-radius: 10px; background: var(--warn-bg); font-size: 0.8125rem; }
.checks ul { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 6px; max-height: 260px; overflow-y: auto; }
.checks-intro { margin: 0; color: var(--text-2); }
.check { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; padding: 6px 8px; border-radius: 8px; background: var(--surface); }
.check .where { font-weight: 600; color: var(--text); }
.check .msg { flex: 1 1 260px; color: var(--text-2); }
.check .acts { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; }
.check .btn { height: 28px; padding: 0 10px; }
.censored { display: inline-flex; align-items: center; gap: 6px; }
.censored select { height: 28px; border: 1px solid var(--border-strong); border-radius: 8px; background: var(--surface); color: var(--text); font: inherit; }
.checks .link { align-self: flex-start; border: 0; background: none; padding: 0; color: var(--accent-text, var(--accent)); text-decoration: underline; font-size: 0.8125rem; cursor: pointer; }
td.suspect::after { content: ''; position: absolute; top: 4px; left: 4px; width: 7px; height: 7px; border-radius: 50%; background: #F59E0B; pointer-events: none; }
.exn { margin-left: 6px; color: var(--muted); }
.btn:disabled { opacity: .45; }
td.bad input { color: var(--warn-text); text-decoration: underline wavy var(--warn-border); }
.ghost td { background: var(--surface-2); }
td input::placeholder { color: var(--placeholder); }
.ghost .rn { font-size: 0.875rem; }
tfoot th, tfoot td { background: var(--subtle); color: var(--muted); font-size: 0.75rem; position: sticky; bottom: 0; }
tfoot td { padding: 0 10px !important; text-align: right !important; white-space: nowrap; }
.skipped { margin-left: 6px; color: var(--warn-text); }
.hint { margin: 0; font-size: 0.8125rem; color: var(--muted); }
.g th.calc { padding: 0 10px; text-align: right; font-weight: 600; color: var(--accent-dark); background: var(--accent-light); min-width: 64px; }
.g td.calc { padding: 0 10px; text-align: right; color: var(--accent-dark); background: var(--accent-faint); white-space: nowrap; }
.toggle { display: flex; align-items: center; gap: 8px; }
.sw { width: 26px; height: 16px; border-radius: 999px; background: var(--border-strong); position: relative; flex: none; transition: background .15s; }
.sw span { position: absolute; top: 2px; left: 2px; width: 12px; height: 12px; border-radius: 50%; background: var(--surface); transition: transform .15s; }
.toggle[aria-pressed="true"] { border-color: var(--accent); background: var(--accent-light); color: var(--accent-dark); }
.toggle[aria-pressed="true"] .sw { background: var(--accent); }
.toggle[aria-pressed="true"] .sw span { transform: translateX(10px); }
.findbar, .cellbar, .notebar { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; padding: 6px 10px; border: 1px solid var(--border); border-radius: 10px; background: var(--surface); font-size: 0.8125rem; }
.fxerr { margin: 0; display: flex; align-items: center; gap: 8px; padding: 6px 10px; border-radius: 10px; background: var(--danger-light); color: var(--danger-text); font-size: 0.8125rem; }
.fxx { border: 0; background: none; color: inherit; margin-left: auto; }
.cellbar { background: var(--subtle); border-color: transparent; padding: 4px 8px; }
.cellbar .where { color: var(--text-2); margin-right: 4px; font-variant-numeric: tabular-nums; }
.fin { height: 32px; min-width: 160px; border: 1px solid var(--border-strong); border-radius: 8px; padding: 0 8px; font: inherit; font-size: 0.8125rem; }
.fin:focus, .notebar textarea:focus { outline: none; border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-ring); }
.count { color: var(--muted); font-variant-numeric: tabular-nums; }
.ck { display: inline-flex; align-items: center; gap: 4px; color: var(--text-2); }
.notebar label { flex: 1; display: flex; flex-direction: column; gap: 4px; font-size: 0.75rem; font-weight: 600; color: var(--text-2); }
.notebar textarea { resize: vertical; padding: 6px 8px; border: 1px solid var(--border-strong); border-radius: 8px; font: inherit; font-size: 0.8125rem; font-weight: 400; }
.swatches { display: inline-flex; gap: 4px; margin: 0 4px; }
.sw-c { width: 22px; height: 22px; border-radius: 6px; border: 1px solid var(--border-strong); padding: 0; font-size: 0.6875rem; line-height: 1; color: var(--muted); background: var(--surface); }
.sw-c.yellow, td.mark-yellow { background: var(--mark-yellow); }
.sw-c.green, td.mark-green { background: var(--mark-green); }
.sw-c.red, td.mark-red { background: var(--mark-red); }
.sw-c.blue, td.mark-blue { background: var(--mark-blue); }
.hidden-n { border-color: var(--warn-border); background: var(--warn-bg); color: var(--warn-text); }
td.insel { background: var(--accent-light) !important; }
td.infill { box-shadow: inset 0 0 0 1px var(--accent); background: var(--accent-light); }
td.hit { box-shadow: inset 0 0 0 2px #F59E0B; }
td { position: relative; }
td.noted::before { content: ''; position: absolute; top: 0; right: 0; border-style: solid; border-width: 0 7px 7px 0; border-color: transparent var(--danger) transparent transparent; pointer-events: none; z-index: 1; }
.fill { position: absolute; right: -4px; bottom: -4px; width: 8px; height: 8px; background: var(--accent); border: 1.5px solid var(--surface); border-radius: 2px; cursor: crosshair; z-index: 2; touch-action: none; }
.g thead th.drop { box-shadow: inset 3px 0 0 var(--accent); }
.g thead th[draggable="true"] { cursor: grab; }
</style>
