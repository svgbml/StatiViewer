<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { type AxisSettings, type Chart, type ChartType, type StyleName, type Toggles, TOGGLES, applyStyle, buildSpec, describeChart, normalizeChart, refLabel, seriesOptions, sturges } from '../charts/builder'
import { parseNumber } from '../data/dataset'
import type { Dataset } from '../data/dataset'
import { groupValues, resolveRef } from '../stats/stats'
import { TREND_TYPES } from '../stats/fit'
import { isGrowthCurve } from '../data/quantity'
import { download, fileName } from '../data/download'
import { COPY_DPI, copyImage } from '../export/clipboard'
import { outputLocales } from '../output'
import ChartView from './ChartView.vue'
import OutputLanguage from './OutputLanguage.vue'

const props = defineProps<{ dataset: Dataset; chart: Chart }>()
const emit = defineEmits<{ remove: [] }>()
const { t, locale } = useI18n()

const TYPES: ChartType[] = ['scatter', 'line', 'bar', 'histogram', 'boxplot']
const STYLE_NAMES: StyleName[] = ['report', 'presentation', 'screen']
normalizeChart(props.chart)
const confirming = ref(false)

const options = computed(() => seriesOptions(props.dataset))
const numeric = computed(() => options.value.filter((o) => o.kind === 'number'))
const usesX = computed(() => !['histogram', 'boxplot'].includes(props.chart.type))
const xOptions = computed(() => (props.chart.type === 'bar' ? options.value : numeric.value))
const hasGroups = computed(() => props.chart.y.some((y) => y.startsWith('g:')))
const numericX = computed(() => props.chart.type === 'scatter' || props.chart.type === 'line')
const single = computed(() => props.chart.type === 'histogram')

/** Alleen de vakjes die bij deze grafieksoort iets doen. */
const toggles = computed(() =>
  TOGGLES.filter((key: keyof Toggles) => {
    const type = props.chart.type
    if (key === 'legend') return props.chart.y.length > 1 && type !== 'histogram'
    if (key === 'errorBars') return hasGroups.value && (numericX.value || type === 'bar')
    if (key === 'dataLabels') return type !== 'boxplot'
    if (key === 'trendline' || key === 'equation') return numericX.value
    if (key === 'excluded') return numericX.value && props.dataset.rows.some((r) => r.some((c) => c.startsWith('⊘')))
    if (key === 'significance') return type === 'bar' && props.chart.y.length === 1 && props.chart.y[0]!.startsWith('g:')
    return true
  }),
)
function toggle(key: keyof Toggles) {
  props.chart.show[key] = !props.chart.show[key]
}

const format = ref<'png' | 'svg'>('png')
const widthCm = ref(props.chart.style === 'presentation' ? 24 : 15)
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
const spec = computed(() =>
  buildSpec(props.dataset, props.chart, {
    locale: loc.value.numbers,
    words: { count: t('chart.count', {}, { locale: loc.value.words }), value: t('chart.value', {}, { locale: loc.value.words }) },
  }),
)
const autoBins = computed(() => {
  const ref = resolveRef(props.dataset, props.chart.y[0])
  if (!ref) return 1
  const n = 'group' in ref ? groupValues(props.dataset, ref.group).length : props.dataset.rows.length
  return sturges(n)
})

function setType(type: ChartType) {
  const c = props.chart
  c.type = type
  if (type === 'histogram') c.y = c.y.slice(0, 1)
  if (type === 'bar' && !options.value.some((o) => o.value === c.x)) {
    // Een staafdiagram heeft liefst een tekstkolom (categorieën) op de x-as.
    c.x = options.value.find((o) => o.kind === 'text')?.value ?? options.value.find((o) => !c.y.includes(o.value))?.value ?? null
  }
  if ((type === 'scatter' || type === 'line') && !numeric.value.some((o) => o.value === c.x)) c.x = numeric.value.find((o) => !c.y.includes(o.value))?.value ?? null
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
}

function setBins(e: Event) {
  const n = Number((e.target as HTMLInputElement).value)
  props.chart.bins = Number.isInteger(n) && n >= 1 && n <= 100 ? n : null
}
</script>

<template>
  <div class="editor">
    <div class="row">
      <div role="group" :aria-label="$t('chart.type')" class="seg">
        <button v-for="type in TYPES" :key="type" :aria-pressed="chart.type === type" @click="setType(type)">{{ $t(`chart.types.${type}`) }}</button>
      </div>
      <div role="group" :aria-label="$t('chart.style')" class="seg">
        <button v-for="style in STYLE_NAMES" :key="style" :aria-pressed="chart.style === style" :title="$t(`chart.styleHints.${style}`)" @click="applyStyle(chart, style)">{{ $t(`chart.styles.${style}`) }}</button>
      </div>
    </div>

    <div class="axes">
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
            v-for="o in numeric"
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

    <div class="row" role="group" :aria-label="$t('chart.parts')">
      <button v-for="key in toggles" :key="key" class="chip" :class="{ on: chart.show[key] }" :aria-pressed="chart.show[key]" :disabled="key === 'equation' && !chart.show.trendline" @click="toggle(key)">
        {{ $t(`chart.toggles.${key}`) }}
      </button>
    </div>
    <p v-if="toggles.includes('significance') && chart.show.significance" class="hint">{{ $t('chart.significanceHint') }}</p>
    <div class="row">
      <label v-if="toggles.includes('errorBars') && chart.show.errorBars" class="inline">
        {{ $t('chart.errorBars') }}
        <select v-model="chart.errorBars" class="in small">
          <option value="sd">{{ $t('chart.sd') }}</option>
          <option value="sem">{{ $t('chart.sem') }}</option>
          <option value="ci95">{{ $t('chart.ci95') }}</option>
        </select>
      </label>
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
    <div class="stage">
      <p v-if="!chart.y.length || (usesX && !chart.x)" class="hint">{{ $t('chart.pick') }}</p>
      <ChartView v-else :spec="spec" :locale="loc.numbers" :label="describeChart(dataset, chart)" />
      <p v-if="chart.caption" class="caption">{{ chart.caption }}</p>
    </div>

    <OutputLanguage :target="chart" />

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

    <details class="texts">
      <summary>{{ $t('chart.axes') }}</summary>
      <div class="axes-grid">
        <template v-for="key in (numericX ? ['x', 'y'] : ['y']) as ('x' | 'y')[]" :key="key">
          <span class="axis-name">{{ key === 'x' ? $t('chart.x') : $t('chart.y') }}</span>
          <label class="fl">{{ $t('chart.min') }}<input class="in" type="text" inputmode="decimal" :value="chart.axes[key].min ?? ''" :placeholder="$t('chart.auto')" @change="setAxis(chart.axes[key], 'min', $event)" /></label>
          <label class="fl">{{ $t('chart.max') }}<input class="in" type="text" inputmode="decimal" :value="chart.axes[key].max ?? ''" :placeholder="$t('chart.auto')" @change="setAxis(chart.axes[key], 'max', $event)" /></label>
          <label class="inline check"><input v-model="chart.axes[key].log" type="checkbox" />{{ $t('chart.log') }}</label>
        </template>
      </div>
      <p class="hint">{{ $t('chart.logHint') }}</p>
    </details>

    <details class="texts">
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
.seg { display: flex; gap: 2px; padding: 3px; background: #F3F4F6; border-radius: 9px; flex-wrap: wrap; }
.seg button { height: 30px; padding: 0 12px; border: 0; border-radius: 7px; background: none; font-size: 13px; color: var(--text-2); }
.seg button[aria-pressed="true"] { background: #FFFFFF; color: var(--text); font-weight: 600; box-shadow: 0 1px 2px rgba(17, 24, 39, .08); }
.axes { display: flex; gap: 12px; flex-wrap: wrap; align-items: flex-start; }
.fl { display: flex; flex-direction: column; gap: 4px; font-size: 12px; font-weight: 600; color: var(--text-2); min-width: 0; }
.fl.grow { flex: 1 1 240px; }
.inline { display: flex; align-items: center; gap: 8px; font-size: 13px; color: var(--text-2); }
.in { height: 34px; border: 1px solid var(--border-strong); border-radius: 8px; padding: 0 8px; font-size: 13px; font-weight: 400; color: var(--text); background: #FFFFFF; min-width: 0; }
.in.small { height: 30px; }
.in.num { width: 110px; }
.in:focus { outline: none; border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-ring); }
.chips { display: flex; flex-wrap: wrap; gap: 6px; }
.chip { display: inline-flex; align-items: center; height: 30px; padding: 0 12px; border-radius: 999px; border: 1px solid var(--border-strong); background: #FFFFFF; font-size: 12px; font-weight: 400; }
.chip.on { background: var(--accent-light); border-color: var(--accent); color: var(--accent-dark); font-weight: 600; }
.chip:disabled { opacity: .45; }
.suggest { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 8px 12px; border-radius: 8px; background: #FFFBEB; color: #78350F; font-size: 13px; }
.stage { padding: 16px; background: #FFFFFF; border: 1px solid var(--border); border-radius: 12px; }
.caption { margin: 8px 0 0; font-size: 13px; color: var(--text-2); }
.hint { margin: 0; font-size: 12px; line-height: 1.5; color: var(--muted); }
.texts summary { cursor: pointer; font-size: 13px; font-weight: 600; color: var(--text-2); }
.grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; margin: 10px 0 6px; }
.axes-grid { display: grid; grid-template-columns: auto 1fr 1fr auto; gap: 10px; align-items: end; margin: 10px 0 6px; }
.axis-name { font-size: 13px; font-weight: 600; padding-bottom: 8px; }
.check input { width: 16px; height: 16px; accent-color: var(--accent); }
.check { padding-bottom: 8px; }
.label { font-size: 13px; color: var(--text-2); }
.error { margin: 0; padding: 8px 12px; border-radius: 8px; background: var(--danger-light); color: #7F1D1D; font-size: 13px; }
.btn.save { border-color: var(--accent); color: var(--accent-dark); font-weight: 600; }
.foot { display: flex; align-items: center; gap: 8px; }
.warn { flex: 1; font-size: 13px; color: #7F1D1D; }
.btn { height: 32px; padding: 0 12px; border: 1px solid var(--border); border-radius: 8px; background: #FFFFFF; font-size: 13px; }
.btn.quiet { border-color: transparent; background: none; color: var(--text-2); }
.btn.quiet:hover { background: var(--subtle); }
.btn.danger { border: 0; background: var(--danger); color: #FFFFFF; font-weight: 600; }
</style>
