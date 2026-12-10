<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { type Schema, SCHEMA_PRESETS, STEP_FILLS, STEP_SHAPES, newStep, presetSteps, schemaSvg, svgToPng } from '../charts/schema'
import { download, fileName } from '../data/download'
import { COPY_DPI, copyImage } from '../export/clipboard'
import { outputNumber } from '../numbering'

const props = defineProps<{ schema: Schema }>()
const emit = defineEmits<{ remove: [] }>()
const { t, locale } = useI18n()

const confirming = ref(false)
const figPrefix = computed(() => t('share.figurePrefix', { n: outputNumber(props.schema.id)?.n ?? 1 }))
const svg = computed(() => schemaSvg(props.schema))
const url = ref('')
// De voorbeeldweergave is een <img>: een SVG daarin kan nooit een script uitvoeren.
watch(
  svg,
  (s) => {
    if (url.value) URL.revokeObjectURL(url.value)
    url.value = URL.createObjectURL(new Blob([s], { type: 'image/svg+xml' }))
  },
  { immediate: true },
)
onBeforeUnmount(() => URL.revokeObjectURL(url.value))
const alt = computed(() => `${props.schema.name}: ${props.schema.steps.map((s) => s.label).filter(Boolean).join(' → ')}`)

function add() {
  props.schema.steps.push(newStep(t('schema.stepName', { n: props.schema.steps.length + 1 })))
}
function move(i: number, d: number) {
  const list = props.schema.steps
  const j = i + d
  if (j < 0 || j >= list.length) return
  ;[list[i], list[j]] = [list[j]!, list[i]!]
}
function removeStep(i: number) {
  props.schema.steps.splice(i, 1)
}
const presetPending = ref('')
function usePreset(e: Event) {
  const select = e.target as HTMLSelectElement
  const name = select.value
  select.value = ''
  if (!name) return
  // Een schema met eigen stappen wordt pas na een bevestiging vervangen.
  if (props.schema.steps.some((s) => s.label.trim())) presetPending.value = name
  else props.schema.steps = presetSteps(name, locale.value === 'en' ? 'en' : 'nl')
}
function confirmPreset() {
  props.schema.steps = presetSteps(presetPending.value, locale.value === 'en' ? 'en' : 'nl')
  presetPending.value = ''
}

const format = ref<'png' | 'svg'>('png')
const widthCm = ref(16)
const dpi = ref(300)
const exportError = ref('')
const copied = ref(false)
function pngAt(dpiValue: number) {
  const width = Number(/width="(\d+(\.\d+)?)"/.exec(svg.value)?.[1] ?? 600)
  return svgToPng(svg.value, (widthCm.value / 2.54) * dpiValue / width).then(async (blob) => {
    const { setPngDpi } = await import('../export/image')
    return new Blob([setPngDpi(new Uint8Array(await blob.arrayBuffer()), dpiValue) as BlobPart], { type: 'image/png' })
  })
}
async function save() {
  exportError.value = ''
  try {
    if (format.value === 'svg') {
      const { sizeSvg } = await import('../export/image')
      download(new Blob([sizeSvg(svg.value, widthCm.value)], { type: 'image/svg+xml' }), fileName(props.schema.name, 'svg'), 'image/svg+xml')
    } else {
      const blob = await pngAt(dpi.value)
      download(blob, fileName(props.schema.name, 'png'), 'image/png')
    }
  } catch (e) {
    console.error(e)
    exportError.value = t('chart.exportFailed')
  }
}
async function copy() {
  exportError.value = ''
  try {
    await copyImage(pngAt(COPY_DPI))
    copied.value = true
    setTimeout(() => (copied.value = false), 2000)
  } catch (e) {
    console.error(e)
    exportError.value = e instanceof DOMException && e.name === 'NotAllowedError' ? t('chart.copyDenied') : t('chart.copyFailed')
  }
}
const fillName = (f: string) => t(`schema.fills.${STEP_FILLS.indexOf(f as never)}`)
</script>

<template>
  <section class="schema" :aria-label="schema.name">
    <div class="side">
      <h2>{{ $t('schema.steps') }}</h2>
      <label class="fl">
        {{ $t('schema.preset') }}
        <select class="in" @change="usePreset">
          <option value="">{{ $t('schema.choosePreset') }}</option>
          <option v-for="(_, name) in SCHEMA_PRESETS" :key="name" :value="name">{{ $t(`schema.presets.${name}`) }}</option>
        </select>
      </label>
      <div v-if="presetPending" class="confirm" role="alert">
        <span class="warn">{{ $t('schema.replace') }}</span>
        <div class="row">
          <button class="btn" @click="presetPending = ''">{{ $t('dataset.cancel') }}</button>
          <button class="btn save" @click="confirmPreset">{{ $t('dataset.confirm') }}</button>
        </div>
      </div>
      <p class="hint">{{ $t('schema.presetHint') }}</p>

      <ol class="list">
        <li v-for="(s, i) in schema.steps" :key="s.id" class="step">
          <div class="head">
            <span class="num">{{ i + 1 }}</span>
            <input v-model="s.label" class="in grow" type="text" :aria-label="$t('schema.label', { n: i + 1 })" :placeholder="$t('schema.label', { n: i + 1 })" />
            <button class="ib" :aria-label="$t('schema.up', { n: i + 1 })" :disabled="i === 0" @click="move(i, -1)">↑</button>
            <button class="ib" :aria-label="$t('schema.down', { n: i + 1 })" :disabled="i === schema.steps.length - 1" @click="move(i, 1)">↓</button>
            <button class="ib" :aria-label="$t('schema.removeStep', { n: i + 1 })" @click="removeStep(i)">×</button>
          </div>
          <input v-model="s.note" class="in" type="text" :aria-label="$t('schema.note', { n: i + 1 })" :placeholder="$t('schema.notePlaceholder')" />
          <div class="row">
            <select v-model="s.shape" class="in" :aria-label="$t('schema.shape', { n: i + 1 })">
              <option v-for="sh in STEP_SHAPES" :key="sh" :value="sh">{{ $t(`schema.shapes.${sh}`) }}</option>
            </select>
            <select v-model="s.fill" class="in" :aria-label="$t('schema.fill', { n: i + 1 })">
              <option v-for="f in STEP_FILLS" :key="f" :value="f">{{ fillName(f) }}</option>
            </select>
          </div>
          <input v-if="i < schema.steps.length - 1" v-model="s.arrow" class="in" type="text" :aria-label="$t('schema.arrow', { n: i + 1 })" :placeholder="$t('schema.arrowPlaceholder')" />
        </li>
      </ol>
      <button class="btn" @click="add">{{ $t('schema.add') }}</button>

      <div class="row">
        <label class="inline">{{ $t('schema.perRow') }}<input v-model.number="schema.perRow" class="in num" type="number" min="1" max="12" /></label>
        <label class="inline">{{ $t('chart.fontSize') }}<input v-model.number="schema.fontSize" class="in num" type="number" min="8" max="32" /></label>
      </div>
      <label class="fl">{{ $t('chart.caption') }}<input v-model="schema.caption" class="in" type="text" /></label>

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
        <button class="btn save" :disabled="!schema.steps.length || widthCm < 2" @click="save">{{ $t('chart.save') }}</button>
        <button class="btn" :disabled="!schema.steps.length || widthCm < 2" :title="$t('chart.copyHint')" @click="copy">{{ copied ? $t('chart.copied') : $t('chart.copy') }}</button>
      </div>
      <p v-if="exportError" class="error" role="alert">{{ exportError }}</p>

      <div class="foot">
        <label class="fl">{{ $t('chart.name') }}<input v-model="schema.name" class="in" type="text" /></label>
        <template v-if="confirming">
          <span class="warn">{{ $t('chart.confirmRemove', { name: schema.name }) }}</span>
          <div class="row">
            <button class="btn" @click="confirming = false">{{ $t('dataset.cancel') }}</button>
            <button class="btn danger" @click="emit('remove')">{{ $t('dataset.confirm') }}</button>
          </div>
        </template>
        <button v-else class="btn quiet" @click="confirming = true">{{ $t('schema.remove') }}</button>
      </div>
    </div>

    <div class="stage">
      <img v-if="schema.steps.length" :src="url" :alt="alt" class="preview" />
      <p v-else class="hint">{{ $t('schema.empty') }}</p>
      <p v-if="schema.steps.length" class="caption"><b>{{ figPrefix }}</b> {{ schema.caption }}</p>
    </div>
  </section>
</template>

<style scoped>
.schema { flex: 1; display: flex; flex-wrap: wrap; min-height: 0; }
.side { flex: 0 1 360px; display: flex; flex-direction: column; gap: 12px; padding: 16px 20px; box-sizing: border-box; border-right: 1px solid var(--border); overflow: auto; }
.stage { flex: 1 1 520px; min-width: 0; padding: 24px; background: var(--surface-2); overflow: auto; }
.preview { display: block; max-width: 100%; height: auto; background: var(--paper); }
h2 { margin: 0; font-size: 0.9375rem; }
.list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.step { display: flex; flex-direction: column; gap: 6px; padding: 8px; border: 1px solid var(--border); border-radius: 10px; background: var(--surface); }
.head { display: flex; align-items: center; gap: 6px; }
.num { width: 24px; height: 24px; border-radius: 7px; background: var(--accent-light); color: var(--accent-dark); font-weight: 700; font-size: 0.75rem; display: flex; align-items: center; justify-content: center; flex: none; }
.grow { flex: 1; min-width: 0; }
.ib { width: 26px; height: 26px; border: 0; border-radius: 6px; background: none; font-size: 0.875rem; color: var(--text-2); flex: none; }
.ib:hover:not(:disabled) { background: var(--border); }
.ib:disabled { opacity: .3; }
.row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.label, .inline { font-size: 0.8125rem; color: var(--text-2); }
.inline { display: flex; align-items: center; gap: 8px; }
.fl { display: flex; flex-direction: column; gap: 4px; font-size: 0.75rem; font-weight: 600; color: var(--text-2); }
.in { height: 32px; border: 1px solid var(--border-strong); border-radius: 8px; padding: 0 8px; font-size: 0.8125rem; font-weight: 400; color: var(--text); background: var(--surface); }
.in.num { width: 64px; }
.in:focus { outline: none; border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-ring); }
.seg { display: flex; gap: 2px; padding: 3px; background: var(--subtle-2); border-radius: 9px; }
.seg button { height: 28px; padding: 0 12px; border: 0; border-radius: 7px; background: none; font-size: 0.8125rem; color: var(--text-2); }
.seg button[aria-pressed="true"] { background: var(--surface); color: var(--text); font-weight: 600; box-shadow: 0 1px 2px rgba(17, 24, 39, .08); }
.btn { height: 32px; padding: 0 12px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); font-size: 0.8125rem; }
.btn.save { border-color: var(--accent); color: var(--accent-dark); font-weight: 600; }
.btn.quiet { border-color: transparent; background: none; color: var(--text-2); align-self: flex-start; }
.btn.danger { border: 0; background: var(--danger); color: var(--on-danger); font-weight: 600; }
.confirm { display: flex; flex-direction: column; gap: 6px; }
.hint { margin: 0; font-size: 0.75rem; line-height: 1.5; color: var(--muted); }
.error { margin: 0; padding: 8px 12px; border-radius: 8px; background: var(--danger-light); color: var(--danger-text); font-size: 0.8125rem; }
.warn { font-size: 0.8125rem; color: var(--danger-text); }
.caption { margin: 8px 0 0; font-size: 0.8125rem; color: var(--text-2); }
.foot { display: flex; flex-direction: column; gap: 8px; margin-top: auto; padding-top: 12px; border-top: 1px solid var(--border-faint); }
</style>
