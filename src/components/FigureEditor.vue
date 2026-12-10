<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { type Figure, buildFigureSpec, figurePanels, panelLetter } from '../charts/figure'
import { calcView } from '../data/checks'
import { download, fileName } from '../data/download'
import { COPY_DPI, copyImage } from '../export/clipboard'
import { outputLocales } from '../output'
import { outputNumber } from '../numbering'
import type { Project } from '../projects'
import ChartView from './ChartView.vue'
import OutputLanguage from './OutputLanguage.vue'

const props = defineProps<{ project: Project; figure: Figure }>()
const emit = defineEmits<{ remove: [] }>()
const { t, locale } = useI18n()

const confirming = ref(false)
const charts = computed(() => props.project.charts ?? [])
const panels = computed(() => figurePanels(props.figure, charts.value, props.project.datasets))
const available = computed(() => charts.value.filter((c) => !props.figure.panels.includes(c.id)))
const datasetName = (id: string) => props.project.datasets.find((d) => d.id === id)?.name ?? ''

const loc = computed(() => outputLocales(locale.value, props.figure))
const figPrefix = computed(() => t('share.figurePrefix', { n: outputNumber(props.figure.id)?.n ?? 1 }, { locale: loc.value.words }))
/** Dubbelklikken op een paneel opent de grafiek van dat paneel. */
function openPanel(i: number | null) {
  const p = figurePanels(props.figure, charts.value, props.project.datasets)[i ?? 0]
  if (!p) return
  props.project.currentFigureId = null
  props.project.currentDatasetId = p.ds.id
  p.ds.currentOutput = p.chart.id
}
const spec = computed(() =>
  buildFigureSpec(props.figure, charts.value, props.project.datasets.map(calcView), {
    locale: loc.value.numbers,
    words: { count: t('chart.count', {}, { locale: loc.value.words }), value: t('chart.value', {}, { locale: loc.value.words }), quantiles: t('chart.quantiles', {}, { locale: loc.value.words }), withAll: t('chart.withAll', {}, { locale: loc.value.words }), withoutExcluded: t('chart.withoutExcluded', {}, { locale: loc.value.words }) },
    datasets: props.project.datasets.map(calcView),
  }),
)

function addPanel(e: Event) {
  const select = e.target as HTMLSelectElement
  if (select.value) props.figure.panels = [...props.figure.panels.filter((id) => panels.value.some((p) => p.chart.id === id)), select.value]
  select.value = ''
}
function move(id: string, delta: number) {
  const list = panels.value.map((p) => p.chart.id)
  const i = list.indexOf(id)
  const j = i + delta
  if (j < 0 || j >= list.length) return
  ;[list[i], list[j]] = [list[j]!, list[i]!]
  props.figure.panels = list
}
function removePanel(id: string) {
  props.figure.panels = props.figure.panels.filter((p) => p !== id)
}

const format = ref<'png' | 'svg'>('png')
const widthCm = ref(17)
const dpi = ref(300)
const saving = ref(false)
const exportError = ref('')
async function save() {
  if (!spec.value) return
  saving.value = true
  exportError.value = ''
  try {
    const { exportChart } = await import('../charts/render')
    const blob = await exportChart(spec.value, loc.value.numbers, format.value, widthCm.value, dpi.value)
    download(blob, fileName(props.figure.name, format.value), blob.type)
  } catch (e) {
    console.error(e)
    exportError.value = format.value === 'png' ? t('chart.exportTooBig') : t('chart.exportFailed')
  } finally {
    saving.value = false
  }
}

const copied = ref(false)
async function copy() {
  exportError.value = ''
  try {
    await copyImage(import('../charts/render').then((m) => m.exportChart(spec.value!, loc.value.numbers, 'png', widthCm.value, COPY_DPI)))
    copied.value = true
    setTimeout(() => (copied.value = false), 2000)
  } catch (e) {
    console.error(e)
    exportError.value = e instanceof DOMException && e.name === 'NotAllowedError' ? t('chart.copyDenied') : t('chart.copyFailed')
  }
}
</script>

<template>
  <section class="figure" :aria-label="figure.name">
    <div class="side">
      <h2>{{ $t('figure.panels') }}</h2>
      <ol v-if="panels.length" class="list">
        <li v-for="(p, i) in panels" :key="p.chart.id" class="panel">
          <span class="letter">{{ figure.letters ? panelLetter(i) : i + 1 }}</span>
          <span class="text"><span class="name">{{ p.chart.title || p.chart.name }}</span><span class="meta">{{ p.ds.name }}</span></span>
          <button class="ib" :aria-label="$t('figure.up', { name: p.chart.name })" :disabled="i === 0" @click="move(p.chart.id, -1)">↑</button>
          <button class="ib" :aria-label="$t('figure.down', { name: p.chart.name })" :disabled="i === panels.length - 1" @click="move(p.chart.id, 1)">↓</button>
          <button class="ib" :aria-label="$t('figure.removePanel', { name: p.chart.name })" @click="removePanel(p.chart.id)">×</button>
        </li>
      </ol>
      <p v-else class="hint">{{ charts.length ? $t('figure.empty') : $t('figure.noCharts') }}</p>
      <label v-if="available.length" class="fl">
        {{ $t('figure.add') }}
        <select class="in" @change="addPanel">
          <option value="">{{ $t('figure.choose') }}</option>
          <option v-for="c in available" :key="c.id" :value="c.id">{{ datasetName(c.datasetId) }} · {{ c.title || c.name }}</option>
        </select>
      </label>

      <div class="row">
        <span class="label">{{ $t('figure.columns') }}</span>
        <div class="seg">
          <button v-for="n in [1, 2, 3]" :key="n" :aria-pressed="figure.columns === n" @click="figure.columns = n">{{ n }}</button>
        </div>
      </div>
      <label class="inline check"><input v-model="figure.letters" type="checkbox" />{{ $t('figure.letters') }}</label>
      <label class="fl">{{ $t('chart.caption') }}<input v-model="figure.caption" class="in" type="text" /></label>
      <OutputLanguage :target="figure" />
      <p class="hint">{{ $t('figure.styleHint') }}</p>

      <div class="row">
        <span class="label">{{ $t('chart.export') }}</span>
        <div class="seg">
          <button :aria-pressed="format === 'png'" @click="format = 'png'">PNG</button>
          <button :aria-pressed="format === 'svg'" @click="format = 'svg'">SVG</button>
        </div>
      </div>
      <div class="row">
        <label class="inline">{{ $t('chart.width') }}<input v-model.number="widthCm" class="in num" type="number" min="2" max="60" step="0.5" /> cm</label>
        <select v-if="format === 'png'" v-model.number="dpi" class="in" :aria-label="$t('chart.resolution')">
          <option :value="150">150 dpi</option>
          <option :value="300">300 dpi</option>
          <option :value="600">600 dpi</option>
        </select>
        <button class="btn save" :disabled="saving || !spec || widthCm < 2" @click="save">{{ $t('chart.save') }}</button>
        <button class="btn" :disabled="!spec || widthCm < 2" :title="$t('chart.copyHint')" @click="copy">{{ copied ? $t('chart.copied') : $t('chart.copy') }}</button>
      </div>
      <p v-if="exportError" class="error" role="alert">{{ exportError }}</p>

      <div class="foot">
        <label class="fl">{{ $t('chart.name') }}<input v-model="figure.name" class="in" type="text" /></label>
        <template v-if="confirming">
          <span class="warn">{{ $t('chart.confirmRemove', { name: figure.name }) }}</span>
          <div class="row">
            <button class="btn" @click="confirming = false">{{ $t('dataset.cancel') }}</button>
            <button class="btn danger" @click="emit('remove')">{{ $t('dataset.confirm') }}</button>
          </div>
        </template>
        <button v-else class="btn quiet" @click="confirming = true">{{ $t('figure.remove') }}</button>
      </div>
    </div>

    <div class="stage">
      <template v-if="spec">
        <ChartView :spec="spec" :locale="loc.numbers" :label="figure.name" editable trigger="dblclick" @pick="openPanel($event.panel)" />
        <p class="hint">{{ $t('figure.dblHint') }}</p>
      </template>
      <p v-else class="hint">{{ $t('figure.preview') }}</p>
      <p v-if="spec" class="caption"><b>{{ figPrefix }}</b> {{ figure.caption }}</p>
    </div>
  </section>
</template>

<style scoped>
.figure { flex: 1; display: flex; flex-wrap: wrap; min-height: 0; }
.side { flex: 0 1 340px; display: flex; flex-direction: column; gap: 14px; padding: 16px 20px; box-sizing: border-box; border-right: 1px solid var(--border); }
.stage { flex: 1 1 520px; min-width: 0; padding: 24px; background: var(--surface-2); overflow: auto; }
h2 { margin: 0; font-size: 0.9375rem; }
.list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
.panel { display: flex; align-items: center; gap: 8px; padding: 6px 8px; border: 1px solid var(--border); border-radius: 10px; background: var(--surface); }
.letter { width: 26px; height: 26px; border-radius: 7px; background: var(--accent-light); color: var(--accent-dark); font-weight: 700; display: flex; align-items: center; justify-content: center; flex: none; }
.text { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.name { font-size: 0.8125rem; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.meta { font-size: 0.75rem; color: var(--muted); }
.ib { width: 26px; height: 26px; border: 0; border-radius: 6px; background: none; font-size: 0.875rem; color: var(--text-2); flex: none; }
.ib:hover:not(:disabled) { background: var(--border); }
.ib:disabled { opacity: .3; }
.row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.label, .inline { font-size: 0.8125rem; color: var(--text-2); }
.inline { display: flex; align-items: center; gap: 8px; }
.check input { width: 16px; height: 16px; accent-color: var(--accent); }
.fl { display: flex; flex-direction: column; gap: 4px; font-size: 0.75rem; font-weight: 600; color: var(--text-2); }
.in { height: 32px; border: 1px solid var(--border-strong); border-radius: 8px; padding: 0 8px; font-size: 0.8125rem; font-weight: 400; color: var(--text); background: var(--surface); }
.in.num { width: 80px; }
.in:focus { outline: none; border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-ring); }
.seg { display: flex; gap: 2px; padding: 3px; background: var(--subtle-2); border-radius: 9px; }
.seg button { height: 28px; padding: 0 12px; border: 0; border-radius: 7px; background: none; font-size: 0.8125rem; color: var(--text-2); }
.seg button[aria-pressed="true"] { background: var(--surface); color: var(--text); font-weight: 600; box-shadow: 0 1px 2px rgba(17, 24, 39, .08); }
.btn { height: 32px; padding: 0 12px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); font-size: 0.8125rem; }
.btn.save { border-color: var(--accent); color: var(--accent-dark); font-weight: 600; }
.btn.quiet { border-color: transparent; background: none; color: var(--text-2); align-self: flex-start; }
.btn.danger { border: 0; background: var(--danger); color: var(--on-danger); font-weight: 600; }
.hint { margin: 0; font-size: 0.75rem; line-height: 1.5; color: var(--muted); }
.error { margin: 0; padding: 8px 12px; border-radius: 8px; background: var(--danger-light); color: var(--danger-text); font-size: 0.8125rem; }
.warn { font-size: 0.8125rem; color: var(--danger-text); }
.caption { margin: 8px 0 0; font-size: 0.8125rem; color: var(--text-2); }
.foot { display: flex; flex-direction: column; gap: 8px; margin-top: auto; padding-top: 12px; border-top: 1px solid var(--border-faint); }
</style>
