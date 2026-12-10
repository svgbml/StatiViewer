<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import type { TopLevelSpec } from 'vega-lite'
import { animationRows, canAnimate, frameInput, frameSizes, framesToGif, pinDomains } from '../charts/animate'
import { useI18n } from 'vue-i18n'
import { type AxisSettings, type Chart, type ChartType, type PaletteName, type StyleName, type Toggles, BASIC_TYPES, FONTS, JOURNALS, NO_X, PALETTES, TEXT_X, TOGGLES, defaultY, namedPicks, applyJournal, chartForDataset, effectiveStyle, applyStyle, buildSpec, copyStyle, hasExcluded, isEmptySpec, normalizeChart, refLabel, seriesOptions, sturges } from '../charts/builder'
import type { PickResult } from '../charts/pick'
import { newId } from '../data/dataset'
import { calcView } from '../data/checks'
import { store } from '../store'
import { cellRequest, learnRequest } from '../ui'
import { nextTick } from 'vue'
import { parseNumber } from '../data/dataset'
import { CHART_TYPES, newChart } from '../charts/builder'
import type { Dataset } from '../data/dataset'
import { groupValues, resolveRef } from '../stats/stats'
import { TREND_TYPES } from '../stats/fit'
import { isGrowthCurve, refQuantity } from '../data/quantity'
import { detectSeries } from '../stats/series'
import { download, fileName } from '../data/download'
import { COPY_DPI, copyImage } from '../export/clipboard'
import { outputLocales } from '../output'
import { outputNumber } from '../numbering'
import ChartView from './ChartView.vue'
import OutputLanguage from './OutputLanguage.vue'
import PhotoTool from './PhotoTool.vue'
import { altFacts, chartAdvice, dataTable } from '../charts/access'

const props = defineProps<{ dataset: Dataset; chart: Chart }>()
const emit = defineEmits<{ remove: [] }>()
const { t, locale } = useI18n()

const TYPES = BASIC_TYPES
const MORE_TYPES = CHART_TYPES.filter((t) => !BASIC_TYPES.includes(t))
const STYLE_NAMES: StyleName[] = ['report', 'presentation', 'screen']
normalizeChart(props.chart)
const confirming = ref(false)

const options = computed(() => seriesOptions(props.dataset))
const numeric = computed(() => options.value.filter((o) => o.kind === 'number'))
const usesX = computed(() => !NO_X.includes(props.chart.type))
const xOptions = computed(() => (TEXT_X.includes(props.chart.type) ? options.value : numeric.value))
/** Reeksen om te kiezen: bij een Venn-diagram ook tekstkolommen (lijsten met namen). */
const yChoices = computed(() => (props.chart.type === 'venn' ? options.value : numeric.value))
const SPECIAL = ['qq', 'volcano', 'forest', 'contour', 'surface', 'radar', 'venn', 'map', 'photo']
const HINTED = ['violin', 'beeswarm', ...SPECIAL]
const hasGroups = computed(() => props.chart.y.some((y) => y.startsWith('g:')))
const numericX = computed(() => props.chart.type === 'scatter' || props.chart.type === 'line')
const single = computed(() => props.chart.type === 'histogram' || props.chart.type === 'pie')
const stacked = computed(() => props.chart.type === 'bar' && !!props.chart.bar?.stacked && props.chart.y.length > 1)
function setBar(key: 'stacked' | 'horizontal', on: boolean) {
  props.chart.bar = { stacked: false, horizontal: false, ...props.chart.bar, [key]: on }
}
/** Reeksen voor de rechter y-as: getallen die niet op x of de linker as staan. */
function toggleY2(value: string) {
  const y2 = props.chart.y2 ?? []
  props.chart.y2 = y2.includes(value) ? y2.filter((v) => v !== value) : [...y2, value]
  props.chart.y = props.chart.y.filter((v) => v !== value)
}
function setBreak(i: 0 | 1, e: Event) {
  const v = parseNumber((e.target as HTMLInputElement).value)
  const b: [number | null, number | null] = [props.chart.yBreak?.[0] ?? null, props.chart.yBreak?.[1] ?? null]
  b[i] = v
  props.chart.yBreak = b[0] !== null && b[1] !== null ? [Math.min(b[0], b[1]), Math.max(b[0], b[1])] : b[0] === null && b[1] === null ? null : (b as [number, number])
}

/** Alleen de vakjes die bij deze grafieksoort iets doen. */
const toggles = computed(() =>
  TOGGLES.filter((key: keyof Toggles) => {
    const type = props.chart.type
    if (SPECIAL.includes(type)) {
      if (key === 'legend') return type === 'radar' || (type === 'qq' && props.chart.y.length > 1)
      if (key === 'dataLabels') return type === 'volcano' || type === 'forest' || type === 'map'
      if (key === 'grid' || key === 'axisTitles' || key === 'units') return !['venn', 'radar', 'surface', 'map', 'photo'].includes(type)
      return false
    }
    if (key === 'legend') return type === 'pie' || (props.chart.y.length + (props.chart.y2?.length ?? 0) > 1 && type !== 'histogram' && type !== 'violin' && type !== 'beeswarm')
    if (key === 'errorBars') return numericX.value || (hasGroups.value && type === 'bar' && !stacked.value)
    if (key === 'band') return numericX.value && props.chart.show.trendline && (props.chart.trend.type === 'linear' || props.chart.trend.type === 'polynomial')
    if (key === 'dataLabels') return !['boxplot', 'violin', 'beeswarm'].includes(type) && !stacked.value
    if (key === 'points') return type === 'bar' && hasGroups.value && !stacked.value
    if (type === 'pie' && (key === 'grid' || key === 'axisTitles' || key === 'units')) return false
    if (key === 'trendline' || key === 'equation') return numericX.value
    if (key === 'excluded') return numericX.value && props.dataset.rows.some((r) => r.some((c) => c.startsWith('⊘')))
    if (key === 'significance') return type === 'bar' && !stacked.value && props.chart.y.length === 1 && props.chart.y[0]!.startsWith('g:')
    return true
  }),
)
function toggle(key: keyof Toggles) {
  props.chart.show[key] = !props.chart.show[key]
}

const format = ref<'png' | 'svg'>('png')
const widthCm = ref(props.chart.exportWidthCm ?? (props.chart.style === 'presentation' ? 24 : 15))
const dpi = ref(300)
const saving = ref(false)
const exportError = ref('')
async function save() {
  saving.value = true
  exportError.value = ''
  try {
    const { exportChart } = await import('../charts/render')
    const blob = await exportChart(spec.value, loc.value.numbers, format.value, widthCm.value, dpi.value)
    download(blob, fileName(props.chart.title || props.chart.name, format.value), blob.type)
  } catch (e) {
    console.error(e)
    // Meestal te veel pixels voor de browser (bijvoorbeeld 24 cm bij 600 dpi in Safari).
    exportError.value = format.value === 'png' ? t('chart.exportTooBig') : t('chart.exportFailed')
  } finally {
    saving.value = false
  }
}

const copied = ref(false)
async function copy() {
  exportError.value = ''
  try {
    await copyImage(import('../charts/render').then((m) => m.exportChart(spec.value, loc.value.numbers, 'png', widthCm.value, COPY_DPI)))
    copied.value = true
    setTimeout(() => (copied.value = false), 2000)
  } catch (e) {
    console.error(e)
    exportError.value = e instanceof DOMException && e.name === 'NotAllowedError' ? t('chart.copyDenied') : t('chart.copyFailed')
  }
}

/** Een groeicurve zonder log-as: de site stelt die voor, maar zet hem niet zelf aan. */
/** Dosis-respons hoort op een logaritmische x-as, een DNA-ladder met de grootte op een log-as. */
const logHint = computed(() => {
  if (!numericX.value || props.chart.y.length !== 1) return null
  const kind = detectSeries(props.dataset, props.chart.x, props.chart.y[0])
  if (kind === 'doseResponse' && !props.chart.axes.x.log) return { kind, axis: 'x' as const }
  if (kind === 'ladder') {
    const axis = refQuantity(props.dataset, props.chart.x) === 'size' ? ('x' as const) : ('y' as const)
    return props.chart.axes[axis].log ? null : { kind, axis }
  }
  return null
})
const growthHint = computed(() => numericX.value && !props.chart.axes.y.log && props.chart.y.length === 1 && isGrowthCurve(props.dataset, props.chart.x, props.chart.y[0]))
function setTrendRange(i: 0 | 1, e: Event) {
  const tr = props.chart.trend
  const v = parseNumber((e.target as HTMLInputElement).value)
  const r: [number, number] = tr.range ? [...tr.range] : [-Infinity, Infinity]
  r[i] = v ?? (i === 0 ? -Infinity : Infinity)
  tr.range = r[0] === -Infinity && r[1] === Infinity ? null : r
}
const rangeText = (v: number | undefined) => (v === undefined || !Number.isFinite(v) ? '' : String(v).replace('.', loc.value.numbers === 'nl' ? ',' : '.'))

function setAxis(axis: AxisSettings, key: 'min' | 'max', e: Event) {
  axis[key] = parseNumber((e.target as HTMLInputElement).value)
}

const loc = computed(() => outputLocales(locale.value, props.chart))
const buildOpts = computed(() => ({
  locale: loc.value.numbers,
  words: { count: t('chart.count', {}, { locale: loc.value.words }), value: t('chart.value', {}, { locale: loc.value.words }), quantiles: t('chart.quantiles', {}, { locale: loc.value.words }), withAll: t('chart.withAll', {}, { locale: loc.value.words }), withoutExcluded: t('chart.withoutExcluded', {}, { locale: loc.value.words }) },
  datasets: (store.current.value?.datasets ?? []).map(calcView),
}))
const spec = computed(() => buildSpec(props.dataset, props.chart, buildOpts.value))
/** Grafiekadvies (165) en alt-tekst (166, 197), in de taal van de grafiek. */
const advice = computed(() => (props.chart.type === 'photo' ? null : chartAdvice(calcView(props.dataset), props.chart)))
const fmtNum = (v: number) => (loc.value.numbers === 'nl' ? String(v).replace('.', ',') : String(v))
const suggestedAlt = computed(() => {
  if (props.chart.type === 'photo') return props.chart.title || props.chart.name
  const f = altFacts(calcView(props.dataset), props.chart, fmtNum)
  const typeName = t(`alt.typeNames.${props.chart.type}`, {}, { locale: loc.value.words })
  return t(`alt.kinds.${f.kind}`, { ...f.params, type: typeName }, { locale: loc.value.words })
})
const altLabel = computed(() => props.chart.alt?.trim() || suggestedAlt.value)
const srTable = computed(() => (props.chart.type === 'photo' ? null : dataTable(calcView(props.dataset), props.chart)))
const excludedHere = computed(() => hasExcluded(props.dataset))
const figPrefix = computed(() => t('share.figurePrefix', { n: outputNumber(props.chart.id)?.n ?? 1 }, { locale: loc.value.words }))

// ---- Animatie en interactieve HTML (v0.34.0) ----
const animatable = computed(() => canAnimate(props.chart) && !!props.chart.y.length && animationRows(props.dataset, props.chart) >= 2)
const animDelay = ref(200)
// shallowRef: Vega-Lite kan geen Vue-proxy kopiëren (structuredClone).
const anim = shallowRef<{ specs: TopLevelSpec[]; i: number } | null>(null)
const busy = ref<'' | 'gif' | 'html'>('')
let animTimer: ReturnType<typeof setTimeout> | undefined
/** Alle beelden, op de assen van de volledige grafiek. */
async function frameSpecs() {
  const { measureDomains } = await import('../charts/render')
  const dom = await measureDomains(spec.value, loc.value.numbers)
  const sizes = frameSizes(animationRows(props.dataset, props.chart), 40)
  return sizes.map((k, i) => {
    const f = frameInput(props.dataset, props.chart, k, i === sizes.length - 1)
    return pinDomains(buildSpec(f.ds, f.chart, buildOpts.value), dom.x, dom.y)
  })
}
function stopAnim() {
  clearTimeout(animTimer)
  anim.value = null
}
async function play() {
  if (anim.value) return stopAnim()
  exportError.value = ''
  try {
    anim.value = { specs: await frameSpecs(), i: 0 }
  } catch (e) {
    console.error(e)
    exportError.value = t('chart.exportFailed')
    return
  }
  const step = () => {
    if (!anim.value) return
    if (anim.value.i >= anim.value.specs.length - 1) return void (animTimer = setTimeout(stopAnim, 1500))
    anim.value = { ...anim.value, i: anim.value.i + 1 }
    animTimer = setTimeout(step, animDelay.value)
  }
  animTimer = setTimeout(step, animDelay.value)
}
onBeforeUnmount(() => clearTimeout(animTimer))
const shownSpec = computed(() => (anim.value ? anim.value.specs[anim.value.i]! : spec.value))
async function saveGif() {
  busy.value = 'gif'
  exportError.value = ''
  try {
    const { renderFrames } = await import('../charts/render')
    const frames = await renderFrames(await frameSpecs(), loc.value.numbers, 2)
    const bytes = await framesToGif(frames, animDelay.value, 2000)
    download(new Blob([bytes as BlobPart], { type: 'image/gif' }), fileName(props.chart.title || props.chart.name, 'gif'), 'image/gif')
  } catch (e) {
    console.error(e)
    exportError.value = t('chart.exportFailed')
  } finally {
    busy.value = ''
  }
}
async function saveHtml() {
  busy.value = 'html'
  exportError.value = ''
  try {
    const { exportHtml } = await import('../charts/htmlExport')
    const zoom = numericX.value && !props.chart.yBreak
    const blob = exportHtml(spec.value, {
      title: props.chart.title || props.chart.name,
      caption: props.chart.caption,
      locale: loc.value.numbers,
      lang: loc.value.words,
      zoom,
      hint: t(zoom ? 'chart.htmlZoomHint' : 'chart.htmlTipHint', {}, { locale: loc.value.words }),
    })
    download(blob, fileName(props.chart.title || props.chart.name, 'html'), 'text/html')
  } catch (e) {
    console.error(e)
    exportError.value = t('chart.exportFailed')
  } finally {
    busy.value = ''
  }
}

// ---- Werken in de grafiek (v0.18.0) ----
const axesOpen = ref(false)
const textsOpen = ref(false)
const notesOpen = ref(false)
/** Het onderdeel van de editor dat even oplicht na klikken in de grafiek. */
const flash = ref('')
let flashTimer: ReturnType<typeof setTimeout> | undefined
async function highlight(key: string) {
  flash.value = key
  clearTimeout(flashTimer)
  flashTimer = setTimeout(() => (flash.value = ''), 1600)
  await nextTick()
  document.querySelector(`[data-part="${key}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
}
/** Titel en astitels direct in de grafiek bewerken. */
const inline = ref<{ key: 'title' | 'xTitle' | 'yTitle'; value: string; left: number; top: number } | null>(null)
const vFocus = { mounted: (el: HTMLInputElement) => (el.focus(), el.select()) }
const inlineLeft = computed(() => Math.max(8, Math.min((inline.value?.left ?? 0) - 20, window.innerWidth - 300)))
function setPlace(n: { dx: number; dy: number }, key: string) {
  const p = NOTE_PLACES.find((q) => q.key === key)
  if (p) Object.assign(n, { dx: p.dx, dy: p.dy })
}
function commitInline() {
  const e = inline.value
  if (!e) return
  if (e.key === 'title') props.chart.title = e.value
  else props.chart[e.key] = e.value.trim() ? e.value : null
  inline.value = null
}
function onPick(p: PickResult & { clientX: number; clientY: number }) {
  const c = props.chart
  const pick = p.pick
  switch (pick.kind) {
    case 'axis':
      axesOpen.value = true
      highlight(`axis-${pick.axis}`)
      break
    case 'title':
      inline.value = { key: 'title', value: c.title || c.name, left: p.clientX, top: p.clientY }
      break
    case 'axisTitle': {
      const key = pick.axis === 'x' ? 'xTitle' : 'yTitle'
      const auto = pick.axis === 'x' ? (c.type === 'histogram' ? refLabel(props.dataset, c.y[0] ?? null) : refLabel(props.dataset, c.x)) : c.y.length === 1 ? refLabel(props.dataset, c.y[0]!) : t('chart.value')
      inline.value = { key, value: c[key] ?? auto, left: p.clientX, top: p.clientY }
      break
    }
    case 'legend':
      highlight('parts')
      break
    case 'trend':
      highlight('trend')
      break
    case 'annotation':
      notesOpen.value = true
      highlight(`note-${pick.id}`)
      break
    case 'point': {
      const pt = pickPoint(pick.row, pick.series)
      if (pt) cellRequest.value = pt
      break
    }
    case 'background':
      // Een klik naast de grafiek doet niets; die gebeurt vaak per ongeluk.
      break
  }
}
/** De cel achter een punt: de kolom van de reeks (bij herhalingen de eerste), in de eigen of een extra dataset. */
function pickPoint(row: number, series: string) {
  const c = props.chart
  for (const e of c.extra ?? []) {
    const other = store.current.value?.datasets.find((d) => d.id === e.datasetId)
    if (other && series === `${other.name}: ${refLabel(other, e.y, c.show.units)}`) return cellOf(other, e.y, row)
  }
  const y = c.y.find((v) => refLabel(props.dataset, v, c.show.units) === series) ?? c.y[0]
  return y ? cellOf(props.dataset, y, row) : null
}
function cellOf(ds: Dataset, ref: string, row: number) {
  const column = ref.startsWith('g:') ? ds.columns.findIndex((col) => col.group === ref.slice(2)) : ds.columns.findIndex((col) => col.id === ref.slice(2))
  if (column < 0) return null
  if (ds.id !== props.dataset.id && store.current.value) store.current.value.currentDatasetId = ds.id
  return { datasetId: ds.id, row, column }
}

// Annotaties
function addNote() {
  const c = props.chart
  const data = (spec.value as { data?: { values?: { x: unknown; y: number }[] } }).data?.values ?? []
  const p = c.type === 'photo' && c.photo ? { x: Math.round(c.photo.width / 2), y: Math.round(c.photo.height / 2) } : (data.find((d) => typeof d.x === 'number') as { x: number; y: number } | undefined)
  ;(c.annotations ??= []).push({ id: newId(), x: p?.x ?? 0, y: p?.y ?? 0, text: t('chart.noteText'), arrow: true, dx: 40, dy: -40 })
  notesOpen.value = true
}
function setNoteNumber(n: { x: number; y: number }, key: 'x' | 'y', e: Event) {
  const v = parseNumber((e.target as HTMLInputElement).value)
  if (v !== null) n[key] = v
}
const NOTE_PLACES: { key: string; dx: number; dy: number }[] = [
  { key: 'ne', dx: 40, dy: -40 },
  { key: 'nw', dx: -40, dy: -40 },
  { key: 'se', dx: 40, dy: 40 },
  { key: 'sw', dx: -40, dy: 40 },
  { key: 'n', dx: 0, dy: -45 },
  { key: 's', dx: 0, dy: 45 },
]

// Stijl overnemen
const others = computed(() => (store.current.value?.charts ?? []).filter((c) => c.id !== props.chart.id))
function takeStyle(e: Event) {
  const id = (e.target as HTMLSelectElement).value
  const src = others.value.find((c) => c.id === id)
  if (src) copyStyle(props.chart, src)
  ;(e.target as HTMLSelectElement).value = ''
}

// Reeksen uit andere datasets
const otherDatasets = computed(() => (store.current.value?.datasets ?? []).filter((d) => d.id !== props.dataset.id))
function addExtra(e: Event) {
  const id = (e.target as HTMLSelectElement).value
  ;(e.target as HTMLSelectElement).value = ''
  const other = otherDatasets.value.find((d) => d.id === id)
  if (!other) return
  const n = newChart(other, 'scatter', '')
  if (!n.x || !n.y[0]) return
  ;(props.chart.extra ??= []).push({ datasetId: other.id, x: n.x, y: n.y[0] })
}
// Opmaak (v0.33.0)
const PALETTE_NAMES = Object.keys(PALETTES) as PaletteName[]
const JOURNAL_NAMES = Object.keys(JOURNALS)
const seriesForColor = computed(() => [...props.chart.y, ...(props.chart.y2 ?? [])])
function colorOf(ref: string, i: number) {
  const pal = PALETTES[props.chart.palette ?? 'okabe']
  return props.chart.colors?.[ref] ?? (seriesForColor.value.length === 1 && (props.chart.palette ?? 'okabe') === 'okabe' ? effectiveStyle(props.chart).color : pal[i % pal.length]!)
}
function setColor(ref: string, value: string | null) {
  const c = { ...(props.chart.colors ?? {}) }
  if (value) c[ref] = value
  else delete c[ref]
  props.chart.colors = c
}
function setFontSize(e: Event) {
  const v = parseNumber((e.target as HTMLInputElement).value)
  props.chart.fontSize = v !== null && v >= 4 && v <= 40 ? v : null
}
function useJournal(e: Event) {
  const key = (e.target as HTMLSelectElement).value
  ;(e.target as HTMLSelectElement).value = ''
  if (!key) return
  applyJournal(props.chart, key)
  widthCm.value = props.chart.exportWidthCm ?? widthCm.value
}
function setErrorCol(axis: 'x' | 'y', value: string) {
  props.chart.errorCols = { x: props.chart.errorCols?.x ?? null, y: props.chart.errorCols?.y ?? null, [axis]: value || null }
}
function addShade() {
  const xs = ((spec.value as { data?: { values?: { x: unknown }[] } }).data?.values ?? []).map((d) => d.x).filter((x): x is number => typeof x === 'number')
  const lo = xs.length ? Math.min(...xs) : 0
  const hi = xs.length ? Math.max(...xs) : 1
  ;(props.chart.shades ??= []).push({ id: newId(), from: lo + (hi - lo) / 4, to: lo + (hi - lo) / 2, label: '' })
}
function addGuide(axis: 'x' | 'y') {
  ;(props.chart.guides ??= []).push({ id: newId(), axis, value: 0, label: '' })
}
function setNum(obj: Record<string, unknown>, key: string, e: Event) {
  const v = parseNumber((e.target as HTMLInputElement).value)
  if (v !== null) obj[key] = v
}
const numText = (v: number) => String(v).replace('.', loc.value.numbers === 'nl' ? ',' : '.')
const templated = ref('')
function useAsTemplate(e: Event) {
  const id = (e.target as HTMLSelectElement).value
  ;(e.target as HTMLSelectElement).value = ''
  const other = otherDatasets.value.find((d) => d.id === id)
  const project = store.current.value
  if (!other || !project) return
  const c = chartForDataset(props.chart, other, props.dataset, props.chart.name)
  ;(project.charts ??= []).push(c)
  other.currentOutput = c.id
  templated.value = t('chart.templateDone', { name: other.name, n: c.y.length })
}
const datasetOf = (id: string) => store.current.value?.datasets.find((d) => d.id === id)
const autoBins = computed(() => {
  const ref = resolveRef(props.dataset, props.chart.y[0])
  if (!ref) return 1
  const n = 'group' in ref ? groupValues(props.dataset, ref.group).length : props.dataset.rows.length
  return sturges(n)
})

function setType(type: ChartType) {
  const c = props.chart
  c.type = type
  if (type === 'histogram' || type === 'pie') c.y = c.y.slice(0, 1)
  if (type === 'pie' && !options.value.some((o) => o.value === c.x && o.kind === 'text')) c.x = options.value.find((o) => o.kind === 'text')?.value ?? c.x
  if (type === 'bar' && !options.value.some((o) => o.value === c.x)) {
    // Een staafdiagram heeft liefst een tekstkolom (categorieën) op de x-as.
    c.x = options.value.find((o) => o.kind === 'text')?.value ?? options.value.find((o) => !c.y.includes(o.value))?.value ?? null
  }
  if ((type === 'scatter' || type === 'line') && !numeric.value.some((o) => o.value === c.x)) c.x = numeric.value.find((o) => !c.y.includes(o.value))?.value ?? null
  // Nieuwe soorten (v0.48.0): tekst op x bij forest en radar, getallen bij vulkaan en contour; genoeg reeksen.
  if ((type === 'forest' || type === 'radar') && !options.value.some((o) => o.value === c.x && o.kind === 'text')) c.x = options.value.find((o) => o.kind === 'text')?.value ?? c.x
  if ((type === 'volcano' || type === 'contour' || type === 'surface') && !numeric.value.some((o) => o.value === c.x)) c.x = numeric.value.find((o) => !c.y.includes(o.value))?.value ?? null
  const want = type === 'forest' ? 3 : type === 'contour' || type === 'surface' ? 2 : type === 'radar' ? 3 : type === 'venn' ? 2 : 1
  // Venn wil lijsten met namen; staan er getallen, dan opnieuw kiezen.
  const textRefs = options.value.filter((o) => o.kind === 'text').map((o) => o.value)
  const vennNumbers = type === 'venn' && textRefs.length >= 2 && c.y.some((v) => !textRefs.includes(v))
  // Andersom: na een Venn-diagram horen er bij elke andere soort getallen te staan.
  if (type !== 'venn' && c.y.some((v) => textRefs.includes(v))) c.y = c.y.filter((v) => !textRefs.includes(v))
  if (type !== 'venn' && type !== 'photo' && !c.y.length) c.y = defaultY(type, options.value, c.x, numeric.value.find((o) => o.value !== c.x)?.value ?? null)
  if (c.y.length < want || (type === 'venn' && c.y.length > 3) || vennNumbers) c.y = defaultY(type, options.value, c.x, c.y[0] ?? null)
  // Herkenbare kolomnamen (log2FC en p, schatting/onder/boven) gaan voor (v0.51.1).
  const named = namedPicks(type, options.value)
  if (named) {
    if (named.x) c.x = named.x
    c.y = named.y
  }
  if (type === 'volcano') c.y = c.y.slice(0, 1)
  if (type === 'map') {
    const m = newChart(props.dataset, 'map', c.name)
    c.x = m.x
    c.y = m.y
  }
}
function setInset(i: 0 | 1 | 2 | 3, e: Event) {
  const v = parseNumber((e.target as HTMLInputElement).value)
  const cur: (number | null)[] = [props.chart.inset?.x[0] ?? null, props.chart.inset?.x[1] ?? null, props.chart.inset?.y?.[0] ?? null, props.chart.inset?.y?.[1] ?? null]
  cur[i] = v
  const [a, b, c, d] = cur as [number | null, number | null, number | null, number | null]
  props.chart.inset = a !== null && b !== null && a !== b ? { x: [Math.min(a, b), Math.max(a, b)], y: c !== null && d !== null && c !== d ? [Math.min(c, d), Math.max(c, d)] : null } : null
}

// Een kolom die naar de x-as gaat, is geen y-reeks meer.
watch(
  () => props.chart.x,
  (x) => {
    if (usesX.value && x && props.chart.y.includes(x)) props.chart.y = props.chart.y.filter((y) => y !== x)
  },
)

function toggleY(value: string) {
  const c = props.chart
  if (single.value) c.y = [value]
  else c.y = c.y.includes(value) ? c.y.filter((v) => v !== value) : [...c.y, value]
  if (c.y2?.includes(value)) c.y2 = c.y2.filter((v) => v !== value)
}

function setBins(e: Event) {
  const n = Number((e.target as HTMLInputElement).value)
  props.chart.bins = Number.isInteger(n) && n >= 1 && n <= 100 ? n : null
}
</script>

<template>
  <div class="editor">
    <div class="row" data-part="type" :class="{ flash: flash === 'type' }">
      <div role="group" :aria-label="$t('chart.type')" class="seg">
        <button v-for="type in TYPES" :key="type" :aria-pressed="chart.type === type" @click="setType(type)">{{ $t(`chart.types.${type}`) }}</button>
      </div>
      <select class="in more" :class="{ on: MORE_TYPES.includes(chart.type) }" :aria-label="$t('chart.moreTypes')" :value="MORE_TYPES.includes(chart.type) ? chart.type : ''" @change="setType(($event.target as HTMLSelectElement).value as ChartType)">
        <option value="" disabled>{{ $t('chart.moreTypes') }}</option>
        <option v-for="type in MORE_TYPES" :key="type" :value="type">{{ $t(`chart.types.${type}`) }}</option>
      </select>
      <button class="help" :aria-label="$t('learn.explainChart')" :title="$t('learn.explainChart')" @click="learnRequest = { tab: 'charts', id: chart.type }">?</button>
      <div role="group" :aria-label="$t('chart.style')" class="seg">
        <button v-for="style in STYLE_NAMES" :key="style" :aria-pressed="chart.style === style" :title="$t(`chart.styleHints.${style}`)" @click="applyStyle(chart, style)">{{ $t(`chart.styles.${style}`) }}</button>
      </div>
    </div>

    <PhotoTool v-if="chart.type === 'photo'" :chart="chart" />
    <div v-if="chart.type !== 'photo'" class="axes">
      <label v-if="usesX" class="fl">
        {{ $t('chart.x') }}
        <select v-model="chart.x" class="in">
          <option :value="null" disabled>{{ $t('chart.choose') }}</option>
          <option v-for="o in xOptions" :key="o.value" :value="o.value">{{ o.label }}</option>
        </select>
      </label>
      <div class="fl grow">
        {{ single ? $t('chart.values') : $t('chart.y') }}
        <div class="chips">
          <button
            v-for="o in yChoices"
            :key="o.value"
            class="chip"
            :class="{ on: chart.y.includes(o.value) }"
            :aria-pressed="chart.y.includes(o.value)"
            :disabled="usesX && o.value === chart.x"
            @click="toggleY(o.value)"
          >
            {{ o.label }}
          </button>
        </div>
      </div>
    </div>

    <div v-if="numericX" class="fl">
      {{ $t('chart.y2') }}
      <div class="chips">
        <button v-for="o in numeric.filter((o) => o.value !== chart.x && !chart.y.includes(o.value))" :key="o.value" class="chip" :class="{ on: chart.y2?.includes(o.value) }" :aria-pressed="!!chart.y2?.includes(o.value)" @click="toggleY2(o.value)">{{ o.label }}</button>
      </div>
    </div>
    <div v-if="chart.type === 'bar'" class="row">
      <label v-if="chart.y.length > 1" class="inline check"><input type="checkbox" :checked="!!chart.bar?.stacked" @change="setBar('stacked', ($event.target as HTMLInputElement).checked)" />{{ $t('chart.stacked') }}</label>
      <label class="inline check"><input type="checkbox" :checked="!!chart.bar?.horizontal" @change="setBar('horizontal', ($event.target as HTMLInputElement).checked)" />{{ $t('chart.horizontal') }}</label>
    </div>
    <div v-if="advice && (advice.warning || advice.better.length)" class="advice" role="note">
      <span v-if="advice.warning" class="warn">{{ $t(`advice.warnings.${advice.warning}`, advice.params ?? {}) }}</span>
      <span v-if="advice.better.length" class="label">{{ $t(advice.warning ? 'advice.instead' : 'advice.alsoGood') }}</span>
      <button v-for="a in advice.better" :key="a.type" class="chip" :title="$t(`advice.reasons.${a.reason}`, a.params ?? {})" @click="setType(a.type)">
        {{ $t(`chart.types.${a.type}`) }} <span class="why">· {{ $t(`advice.reasons.${a.reason}`, a.params ?? {}) }}</span>
      </button>
    </div>
    <p v-if="HINTED.includes(chart.type)" class="hint">{{ $t(`chart.typeHints.${chart.type}`) }}</p>

    <div class="row" role="group" :aria-label="$t('chart.parts')" data-part="parts" :class="{ flash: flash === 'parts' }">
      <button v-for="key in toggles" :key="key" class="chip" :class="{ on: chart.show[key] }" :aria-pressed="chart.show[key]" :disabled="key === 'equation' && !chart.show.trendline" @click="toggle(key)">
        {{ $t(`chart.toggles.${key}`) }}
      </button>
    </div>
    <div v-if="toggles.includes('significance') && chart.show.significance" class="row">
      <label class="inline">
        {{ $t('chart.starsMethod') }}
        <select v-model="chart.starsMethod" class="in small">
          <option value="welch">{{ $t('chart.starsWelch') }}</option>
          <option value="tukey">{{ $t('chart.starsTukey') }}</option>
          <option value="letters">{{ $t('chart.starsLetters') }}</option>
        </select>
      </label>
      <p class="hint">{{ chart.starsMethod === 'tukey' ? $t('chart.significanceTukeyHint') : chart.starsMethod === 'letters' ? $t('chart.significanceLettersHint') : $t('chart.significanceHint') }}</p>
    </div>
    <div class="row" data-part="trend" :class="{ flash: flash === 'trend' }">
      <label v-if="toggles.includes('errorBars') && chart.show.errorBars" class="inline">
        {{ $t('chart.errorBars') }}
        <select v-model="chart.errorBars" class="in small">
          <option value="sd">{{ $t('chart.sd') }}</option>
          <option value="sem">{{ $t('chart.sem') }}</option>
          <option value="ci95">{{ $t('chart.ci95') }}</option>
        </select>
      </label>
      <template v-if="numericX && chart.show.errorBars">
        <label class="inline">
          {{ $t('chart.errorColY') }}
          <select class="in small" :value="chart.errorCols?.y ?? ''" @change="setErrorCol('y', ($event.target as HTMLSelectElement).value)">
            <option value="">{{ $t('chart.errorColNone') }}</option>
            <option v-for="o in numeric.filter((o) => o.value.startsWith('c:') && o.value !== chart.x && !chart.y.includes(o.value))" :key="o.value" :value="o.value">{{ o.label }}</option>
          </select>
        </label>
        <label class="inline">
          {{ $t('chart.errorColX') }}
          <select class="in small" :value="chart.errorCols?.x ?? ''" @change="setErrorCol('x', ($event.target as HTMLSelectElement).value)">
            <option value="">{{ $t('chart.errorColNone') }}</option>
            <option v-for="o in numeric.filter((o) => o.value.startsWith('c:') && o.value !== chart.x && !chart.y.includes(o.value))" :key="o.value" :value="o.value">{{ o.label }}</option>
          </select>
        </label>
      </template>
      <template v-if="numericX && chart.show.trendline">
        <label class="inline">
          {{ $t('trend.type') }}
          <select v-model="chart.trend.type" class="in small">
            <option v-for="tt in TREND_TYPES" :key="tt" :value="tt">{{ $t(`trend.types.${tt}`) }}</option>
          </select>
        </label>
        <label v-if="chart.trend.type === 'polynomial'" class="inline">
          {{ $t('trend.degree') }}
          <select v-model.number="chart.trend.degree" class="in small"><option v-for="d in [2, 3, 4, 5, 6]" :key="d" :value="d">{{ d }}</option></select>
        </label>
        <label v-if="chart.trend.type === 'movingAverage'" class="inline">
          {{ $t('trend.period') }}
          <input v-model.number="chart.trend.period" class="in small num" type="number" min="2" max="20" />
        </label>
        <label v-if="chart.trend.type === 'linear' || chart.trend.type === 'polynomial'" class="inline check"><input v-model="chart.origin" type="checkbox" />{{ $t('chart.origin') }}</label>
        <label v-if="chart.show.equation && (chart.trend.type === 'exponential' || chart.trend.type === 'expOffset')" class="inline">
          {{ $t('trend.expNotation') }}
          <select v-model="chart.expNotation" class="in small">
            <option value="caret">e^(bx)</option>
            <option value="exp">exp(bx)</option>
          </select>
        </label>
        <label v-if="chart.trend.type !== 'movingAverage'" class="inline">
          {{ $t('trend.range') }}
          <input class="in small num" type="text" inputmode="decimal" :aria-label="$t('trend.from')" :placeholder="$t('trend.from')" :value="rangeText(chart.trend.range?.[0])" @change="setTrendRange(0, $event)" />
          <input class="in small num" type="text" inputmode="decimal" :aria-label="$t('trend.to')" :placeholder="$t('trend.to')" :value="rangeText(chart.trend.range?.[1])" @change="setTrendRange(1, $event)" />
        </label>
      </template>
      <label v-if="chart.type === 'histogram'" class="inline">
        {{ $t('chart.bins') }}
        <input class="in small num" type="number" min="1" max="100" :value="chart.bins ?? ''" :placeholder="$t('chart.binsAuto', { n: autoBins })" @change="setBins" />
      </label>
    </div>

    <div v-if="growthHint" class="suggest">
      <span>{{ $t('chart.growthHint') }}</span>
      <button class="btn" @click="chart.axes.y.log = true">{{ $t('chart.growthApply') }}</button>
    </div>
    <div v-else-if="logHint" class="suggest">
      <span>{{ $t(`chart.logHint.${logHint.kind}`) }}</span>
      <button class="btn" @click="chart.axes[logHint.axis].log = true">{{ $t('chart.growthApply') }}</button>
    </div>
    <div class="stage">
      <p v-if="chart.type === 'photo' ? !chart.photo : !chart.y.length || (usesX && !chart.x)" class="hint">{{ $t(chart.type === 'photo' ? 'photo.first' : 'chart.pick') }}</p>
      <p v-else-if="isEmptySpec(spec)" class="hint">{{ $t('chart.notEnough') }}</p>
      <ChartView v-else :spec="shownSpec" :locale="loc.numbers" :label="altLabel" :editable="!anim" @pick="onPick" />
      <table v-if="srTable && srTable.rows.length" class="sr-only">
        <caption>{{ $t('alt.tableCaption', { name: chart.title || chart.name }) }}</caption>
        <thead><tr><th v-for="(h, i) in srTable.head" :key="i" scope="col">{{ h }}</th></tr></thead>
        <tbody><tr v-for="(r, i) in srTable.rows" :key="i"><td v-for="(c, j) in r" :key="j">{{ c }}</td></tr></tbody>
      </table>
      <p class="hint dbl">{{ $t('chart.clickHint') }}</p>
      <p class="caption"><b>{{ figPrefix }}</b> {{ chart.caption }}</p>
    </div>

    <OutputLanguage :target="chart" />

    <Teleport to="body">
      <form v-if="inline" class="inline-edit" :style="{ left: inlineLeft + 'px', top: inline.top - 18 + 'px' }" @submit.prevent="commitInline">
        <input v-model="inline.value" v-focus class="in" type="text" :aria-label="$t(`chart.${inline.key}`)" @keydown.esc="inline = null" @blur="commitInline" />
      </form>
    </Teleport>

    <div class="row export" role="group" :aria-label="$t('chart.export')">
      <span class="label">{{ $t('chart.export') }}</span>
      <div class="seg">
        <button :aria-pressed="format === 'png'" @click="format = 'png'">PNG</button>
        <button :aria-pressed="format === 'svg'" @click="format = 'svg'">SVG</button>
      </div>
      <label class="inline">{{ $t('chart.width') }}<input v-model.number="widthCm" class="in small num" type="number" min="2" max="60" step="0.5" /> cm</label>
      <label v-if="format === 'png'" class="inline">
        {{ $t('chart.resolution') }}
        <select v-model.number="dpi" class="in small">
          <option :value="150">150 dpi</option>
          <option :value="300">300 dpi</option>
          <option :value="600">600 dpi</option>
        </select>
      </label>
      <button class="btn save" :disabled="saving || !chart.y.length || widthCm < 2" @click="save">{{ $t('chart.save') }}</button>
      <button class="btn" :disabled="!chart.y.length || widthCm < 2" :title="$t('chart.copyHint')" @click="copy">{{ copied ? $t('chart.copied') : $t('chart.copy') }}</button>
    </div>
    <p v-if="exportError" class="error" role="alert">{{ exportError }}</p>
    <p class="hint">{{ format === 'png' ? $t('chart.pngHint') : $t('chart.svgHint') }}</p>
    <div class="row export" role="group" :aria-label="$t('chart.more')">
      <button class="btn" :disabled="!chart.y.length || busy !== ''" :title="$t('chart.htmlHint')" @click="saveHtml">{{ busy === 'html' ? $t('chart.busy') : $t('chart.html') }}</button>
      <template v-if="animatable">
        <button class="btn" :aria-pressed="!!anim" @click="play">{{ anim ? $t('chart.stop') : $t('chart.play') }}</button>
        <label class="inline">
          {{ $t('chart.speed') }}
          <select v-model.number="animDelay" class="in small">
            <option :value="400">{{ $t('chart.speeds.slow') }}</option>
            <option :value="200">{{ $t('chart.speeds.normal') }}</option>
            <option :value="100">{{ $t('chart.speeds.fast') }}</option>
          </select>
        </label>
        <button class="btn" :disabled="busy !== ''" :title="$t('chart.gifHint')" @click="saveGif">{{ busy === 'gif' ? $t('chart.busy') : $t('chart.gif') }}</button>
      </template>
    </div>
    <p v-if="animatable" class="hint">{{ $t('chart.animHint') }}</p>

    <details class="texts">
      <summary>{{ $t('alt.title') }}</summary>
      <label class="fl">{{ $t('alt.label') }}<textarea v-model="chart.alt" class="in area" rows="3" :placeholder="suggestedAlt" /></label>
      <div class="row">
        <button class="btn" @click="chart.alt = suggestedAlt">{{ $t('alt.useSuggestion') }}</button>
        <span class="hint">{{ $t('alt.hint') }}</span>
      </div>
      <label v-if="excludedHere && chart.type !== 'photo'" class="inline check"><input v-model="chart.compare" type="checkbox" />{{ $t('chart.compare') }}</label>
      <p v-if="excludedHere && chart.type !== 'photo'" class="hint">{{ $t('chart.compareHint') }}</p>
    </details>

    <details class="texts">
      <summary>{{ $t('chart.format') }}</summary>
      <div class="notes">
        <div class="row">
          <label class="inline">{{ $t('chart.palette') }}
            <select class="in small" :value="chart.palette ?? 'okabe'" @change="chart.palette = ($event.target as HTMLSelectElement).value as PaletteName">
              <option v-for="p in PALETTE_NAMES" :key="p" :value="p">{{ $t(`chart.palettes.${p}`) }}</option>
            </select>
          </label>
          <label class="inline">{{ $t('chart.font') }}
            <select class="in small" :value="chart.font ?? ''" @change="chart.font = ($event.target as HTMLSelectElement).value || null">
              <option value="">{{ $t('chart.fontStyle') }}</option>
              <option v-for="f in FONTS" :key="f" :value="f">{{ f.split(',')[0] }}</option>
            </select>
          </label>
          <label class="inline">{{ $t('chart.fontSize') }}<input class="in small num" type="text" inputmode="decimal" :value="chart.fontSize ?? ''" :placeholder="String(effectiveStyle({ ...chart, fontSize: null }).fontSize)" @change="setFontSize" /> px</label>
          <label class="inline">{{ $t('chart.journal') }}
            <select class="in small" value="" @change="useJournal">
              <option value="">{{ chart.journal ? $t(`chart.journals.${chart.journal}`) : $t('chart.choose') }}</option>
              <option v-for="j in JOURNAL_NAMES" :key="j" :value="j">{{ $t(`chart.journals.${j}`) }}</option>
            </select>
          </label>
        </div>
        <p v-if="chart.journal" class="hint">{{ $t('chart.journalHint', { cm: numText(chart.exportWidthCm ?? 0) }) }}</p>
        <div v-if="chart.type !== 'pie' && chart.type !== 'histogram' && chart.type !== 'boxplot' && seriesForColor.length" class="row">
          <span class="label">{{ $t('chart.colors') }}</span>
          <label v-for="(r, i) in seriesForColor" :key="r" class="inline">
            <input type="color" class="swatch" :value="colorOf(r, i)" :aria-label="refLabel(dataset, r)" @input="setColor(r, ($event.target as HTMLInputElement).value)" />
            {{ refLabel(dataset, r, false) }}
            <button v-if="chart.colors?.[r]" class="btn quiet" :aria-label="$t('chart.resetColor')" @click="setColor(r, null)">↺</button>
          </label>
        </div>
        <template v-if="numericX || chart.type === 'bar'">
          <div v-for="(sh, i) in numericX ? (chart.shades ?? []) : []" :key="sh.id" class="note">
            <span class="label">{{ $t('chart.shade') }}</span>
            <label class="inline">{{ $t('chart.breakFrom') }}<input class="in small num" type="text" inputmode="decimal" :value="numText(sh.from)" @change="setNum(sh as never, 'from', $event)" /></label>
            <label class="inline">{{ $t('chart.breakTo') }}<input class="in small num" type="text" inputmode="decimal" :value="numText(sh.to)" @change="setNum(sh as never, 'to', $event)" /></label>
            <input v-model="sh.label" class="in grow" type="text" :placeholder="$t('chart.label')" />
            <button class="btn quiet" :aria-label="$t('chart.remove')" @click="chart.shades!.splice(i, 1)">✕</button>
          </div>
          <div v-for="(g, i) in chart.guides ?? []" :key="g.id" class="note">
            <span class="label">{{ $t('chart.guide') }} {{ g.axis }} =</span>
            <input class="in small num" type="text" inputmode="decimal" :value="numText(g.value)" @change="setNum(g as never, 'value', $event)" />
            <input v-model="g.label" class="in grow" type="text" :placeholder="$t('chart.label')" />
            <button class="btn quiet" :aria-label="$t('chart.remove')" @click="chart.guides!.splice(i, 1)">✕</button>
          </div>
          <div class="row">
            <button v-if="numericX" class="btn" @click="addShade">{{ $t('chart.addShade') }}</button>
            <button class="btn" @click="addGuide('y')">{{ $t('chart.addGuideY') }}</button>
            <button v-if="numericX" class="btn" @click="addGuide('x')">{{ $t('chart.addGuideX') }}</button>
          </div>
        </template>
        <label v-if="otherDatasets.length" class="inline">
          {{ $t('chart.template') }}
          <select class="in small" value="" @change="useAsTemplate">
            <option value="" disabled>{{ $t('chart.choose') }}</option>
            <option v-for="d in otherDatasets" :key="d.id" :value="d.id">{{ d.name }}</option>
          </select>
        </label>
        <p v-if="templated" class="hint">{{ templated }}</p>
      </div>
    </details>

    <details class="texts" :open="axesOpen" @toggle="axesOpen = ($event.target as HTMLDetailsElement).open">
      <summary>{{ $t('chart.axes') }}</summary>
      <div class="axes-grid">
        <template v-for="key in (numericX ? ['x', 'y'] : ['y']) as ('x' | 'y')[]" :key="key">
          <span class="axis-name" :data-part="`axis-${key}`" :class="{ flash: flash === `axis-${key}` }">{{ key === 'x' ? $t('chart.x') : $t('chart.y') }}</span>
          <label class="fl">{{ $t('chart.min') }}<input class="in" type="text" inputmode="decimal" :value="chart.axes[key].min ?? ''" :placeholder="$t('chart.auto')" @change="setAxis(chart.axes[key], 'min', $event)" /></label>
          <label class="fl">{{ $t('chart.max') }}<input class="in" type="text" inputmode="decimal" :value="chart.axes[key].max ?? ''" :placeholder="$t('chart.auto')" @change="setAxis(chart.axes[key], 'max', $event)" /></label>
          <label class="inline check"><input v-model="chart.axes[key].log" type="checkbox" />{{ $t('chart.log') }}</label>
        </template>
      </div>
      <div v-if="chart.type !== 'pie' && !chart.bar?.horizontal" class="row">
        <span class="label">{{ $t('chart.yBreak') }}</span>
        <input class="in small num" type="text" inputmode="decimal" :aria-label="$t('chart.breakFrom')" :placeholder="$t('chart.breakFrom')" :value="chart.yBreak?.[0] ?? ''" @change="setBreak(0, $event)" />
        <input class="in small num" type="text" inputmode="decimal" :aria-label="$t('chart.breakTo')" :placeholder="$t('chart.breakTo')" :value="chart.yBreak?.[1] ?? ''" @change="setBreak(1, $event)" />
      </div>
      <div v-if="numericX" class="row">
        <span class="label">{{ $t('chart.inset') }}</span>
        <input class="in small num" type="text" inputmode="decimal" :aria-label="$t('chart.insetXFrom')" :placeholder="$t('chart.insetXFrom')" :value="chart.inset?.x[0] ?? ''" @change="setInset(0, $event)" />
        <input class="in small num" type="text" inputmode="decimal" :aria-label="$t('chart.insetXTo')" :placeholder="$t('chart.insetXTo')" :value="chart.inset?.x[1] ?? ''" @change="setInset(1, $event)" />
        <input class="in small num" type="text" inputmode="decimal" :aria-label="$t('chart.insetYFrom')" :placeholder="$t('chart.insetYFrom')" :value="chart.inset?.y?.[0] ?? ''" @change="setInset(2, $event)" />
        <input class="in small num" type="text" inputmode="decimal" :aria-label="$t('chart.insetYTo')" :placeholder="$t('chart.insetYTo')" :value="chart.inset?.y?.[1] ?? ''" @change="setInset(3, $event)" />
      </div>
      <p class="hint">{{ $t('chart.logHint') }}</p>
      <p class="hint">{{ $t('chart.breakHint') }}</p>
      <p v-if="numericX" class="hint">{{ $t('chart.insetHint') }}</p>
    </details>

    <details v-if="numericX || (chart.type === 'photo' && chart.photo)" class="texts" :open="notesOpen" @toggle="notesOpen = ($event.target as HTMLDetailsElement).open">
      <summary>{{ $t('chart.notes') }}</summary>
      <div class="notes">
        <div v-for="(n, i) in chart.annotations ?? []" :key="n.id" class="note" :data-part="`note-${n.id}`" :class="{ flash: flash === `note-${n.id}` }">
          <input v-model="n.text" class="in grow" type="text" :aria-label="$t('chart.noteText')" />
          <label class="inline">x<input class="in small num" type="text" inputmode="decimal" :value="String(n.x).replace('.', loc.numbers === 'nl' ? ',' : '.')" @change="setNoteNumber(n, 'x', $event)" /></label>
          <label class="inline">y<input class="in small num" type="text" inputmode="decimal" :value="String(n.y).replace('.', loc.numbers === 'nl' ? ',' : '.')" @change="setNoteNumber(n, 'y', $event)" /></label>
          <select class="in small" :aria-label="$t('chart.notePlace')" :value="NOTE_PLACES.find((p) => p.dx === n.dx && p.dy === n.dy)?.key ?? ''" @change="setPlace(n, ($event.target as HTMLSelectElement).value)">
            <option v-for="p in NOTE_PLACES" :key="p.key" :value="p.key">{{ $t(`chart.places.${p.key}`) }}</option>
          </select>
          <label class="inline check"><input v-model="n.arrow" type="checkbox" />{{ $t('chart.arrow') }}</label>
          <button class="btn quiet" :aria-label="$t('chart.removeNote')" @click="chart.annotations!.splice(i, 1)">✕</button>
        </div>
        <button class="btn" @click="addNote">{{ $t('chart.addNote') }}</button>
      </div>
    </details>

    <details v-if="numericX && otherDatasets.length" class="texts">
      <summary>{{ $t('chart.extra') }}</summary>
      <div class="notes">
        <div v-for="(e, i) in chart.extra ?? []" :key="i" class="note">
          <b class="dsname">{{ datasetOf(e.datasetId)?.name }}</b>
          <template v-if="datasetOf(e.datasetId)">
            <label class="inline">x<select v-model="e.x" class="in small"><option v-for="o in seriesOptions(datasetOf(e.datasetId)!).filter((o) => o.kind === 'number')" :key="o.value" :value="o.value">{{ o.label }}</option></select></label>
            <label class="inline">y<select v-model="e.y" class="in small"><option v-for="o in seriesOptions(datasetOf(e.datasetId)!).filter((o) => o.kind === 'number')" :key="o.value" :value="o.value">{{ o.label }}</option></select></label>
          </template>
          <button class="btn quiet" :aria-label="$t('chart.removeExtra')" @click="chart.extra!.splice(i, 1)">✕</button>
        </div>
        <select class="in small" :aria-label="$t('chart.addExtra')" value="" @change="addExtra">
          <option value="" disabled>{{ $t('chart.addExtra') }}</option>
          <option v-for="d in otherDatasets" :key="d.id" :value="d.id">{{ d.name }}</option>
        </select>
      </div>
      <p class="hint">{{ $t('chart.extraHint') }}</p>
    </details>

    <details class="texts" :open="textsOpen" @toggle="textsOpen = ($event.target as HTMLDetailsElement).open">
      <summary>{{ $t('chart.texts') }}</summary>
      <div class="grid">
        <label class="fl">{{ $t('chart.title') }}<input v-model="chart.title" class="in" type="text" /></label>
        <label class="fl">{{ $t('chart.caption') }}<input v-model="chart.caption" class="in" type="text" /></label>
        <label class="fl">
          {{ $t('chart.xTitle') }}
          <input class="in" type="text" :value="chart.xTitle ?? ''" :placeholder="chart.type === 'histogram' ? refLabel(dataset, chart.y[0] ?? null) : refLabel(dataset, chart.x)" @input="chart.xTitle = ($event.target as HTMLInputElement).value || null" />
        </label>
        <label class="fl">
          {{ $t('chart.yTitle') }}
          <input class="in" type="text" :value="chart.yTitle ?? ''" :placeholder="chart.type === 'histogram' ? $t('chart.count') : chart.y.length === 1 ? refLabel(dataset, chart.y[0]!) : $t('chart.value')" @input="chart.yTitle = ($event.target as HTMLInputElement).value || null" />
        </label>
        <label class="fl">{{ $t('chart.name') }}<input v-model="chart.name" class="in" type="text" /></label>
      </div>
      <p class="hint">{{ $t('chart.autoTitles') }}</p>
    </details>

    <label v-if="others.length" class="inline">
      {{ $t('chart.takeStyle') }}
      <select class="in small" value="" @change="takeStyle">
        <option value="" disabled>{{ $t('chart.choose') }}</option>
        <option v-for="o in others" :key="o.id" :value="o.id">{{ o.name }}</option>
      </select>
    </label>

    <div class="foot">
      <template v-if="confirming">
        <span class="warn">{{ $t('chart.confirmRemove', { name: chart.name }) }}</span>
        <button class="btn" @click="confirming = false">{{ $t('dataset.cancel') }}</button>
        <button class="btn danger" @click="emit('remove')">{{ $t('dataset.confirm') }}</button>
      </template>
      <button v-else class="btn quiet" @click="confirming = true">{{ $t('chart.remove') }}</button>
    </div>
  </div>
</template>

<style scoped>
.editor { display: flex; flex-direction: column; gap: 14px; }
.row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.seg { display: flex; gap: 2px; padding: 3px; background: var(--subtle-2); border-radius: 9px; flex-wrap: wrap; }
.seg button { height: 30px; padding: 0 12px; border: 0; border-radius: 7px; background: none; font-size: 0.8125rem; color: var(--text-2); }
.seg button[aria-pressed="true"] { background: var(--surface); color: var(--text); font-weight: 600; box-shadow: 0 1px 2px rgba(17, 24, 39, .08); }
.axes { display: flex; gap: 12px; flex-wrap: wrap; align-items: flex-start; }
.fl { display: flex; flex-direction: column; gap: 4px; font-size: 0.75rem; font-weight: 600; color: var(--text-2); min-width: 0; }
.fl.grow { flex: 1 1 240px; }
.inline { display: flex; align-items: center; gap: 8px; font-size: 0.8125rem; color: var(--text-2); }
.in { height: 34px; border: 1px solid var(--border-strong); border-radius: 8px; padding: 0 8px; font-size: 0.8125rem; font-weight: 400; color: var(--text); background: var(--surface); min-width: 0; }
.in.small { height: 30px; }
.in.num { width: 110px; }
.in:focus { outline: none; border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-ring); }
.in.more { width: auto; height: 34px; }
.in.area { height: auto; padding: 6px 8px; font-family: inherit; resize: vertical; }
.advice { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding: 8px 10px; border-radius: 10px; background: var(--surface-2); font-size: 0.8125rem; }
.advice .warn { color: var(--danger-text); flex-basis: 100%; }
.advice .why { color: var(--muted); font-weight: 400; }
.in.more.on { border-color: var(--accent); color: var(--accent-dark); font-weight: 600; }
.chips { display: flex; flex-wrap: wrap; gap: 6px; }
.chip { display: inline-flex; align-items: center; height: 30px; padding: 0 12px; border-radius: 999px; border: 1px solid var(--border-strong); background: var(--surface); font-size: 0.75rem; font-weight: 400; }
.chip.on { background: var(--accent-light); border-color: var(--accent); color: var(--accent-dark); font-weight: 600; }
.chip:disabled { opacity: .45; }
.suggest { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 8px 12px; border-radius: 8px; background: var(--warn-bg); color: var(--warn-text); font-size: 0.8125rem; }
.stage { padding: 16px; background: var(--surface); border: 1px solid var(--border); border-radius: 12px; }
.caption { margin: 8px 0 0; font-size: 0.8125rem; color: var(--text-2); }
.hint { margin: 0; font-size: 0.75rem; line-height: 1.5; color: var(--muted); }
.texts summary { cursor: pointer; font-size: 0.8125rem; font-weight: 600; color: var(--text-2); }
.grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; margin: 10px 0 6px; }
.axes-grid { display: grid; grid-template-columns: auto 1fr 1fr auto; gap: 10px; align-items: end; margin: 10px 0 6px; }
.axis-name { font-size: 0.8125rem; font-weight: 600; padding-bottom: 8px; }
.check input { width: 16px; height: 16px; accent-color: var(--accent); }
.check { padding-bottom: 8px; }
.label { font-size: 0.8125rem; color: var(--text-2); }
.error { margin: 0; padding: 8px 12px; border-radius: 8px; background: var(--danger-light); color: var(--danger-text); font-size: 0.8125rem; }
.btn.save { border-color: var(--accent); color: var(--accent-dark); font-weight: 600; }
.flash { animation: flash 1.6s ease-out; border-radius: 8px; }
@keyframes flash { 0%, 40% { box-shadow: 0 0 0 3px #FBBF24; background: var(--warn-bg); } 100% { box-shadow: 0 0 0 3px transparent; } }
.notes { display: flex; flex-direction: column; gap: 8px; margin: 10px 0 6px; }
.note { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.swatch { width: 28px; height: 24px; padding: 0; border: 1px solid var(--border-strong); border-radius: 6px; background: none; }
.grow { flex: 1 1 140px; }
.dsname { font-size: 0.8125rem; }
.dbl { margin-top: 6px; }
.inline-edit { position: fixed; z-index: 50; }
.inline-edit .in { width: 280px; box-shadow: 0 4px 16px rgba(17, 24, 39, .18); }
.foot { display: flex; align-items: center; gap: 8px; }
.warn { flex: 1; font-size: 0.8125rem; color: var(--danger-text); }
.btn { height: 32px; padding: 0 12px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); font-size: 0.8125rem; }
.btn.quiet { border-color: transparent; background: none; color: var(--text-2); }
.btn.quiet:hover { background: var(--subtle); }
.btn.danger { border: 0; background: var(--danger); color: var(--on-danger); font-weight: 600; }
</style>
