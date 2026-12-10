<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { type Dataset, newId, parseNumber } from '../data/dataset'
import { type Layout, type Plate, type PlateLayout, type WellRole, PLATE_SIZES, emptyPlate, heat, plateToDataset, plateWorksheetHtml, seriesFor, wellName } from '../data/lab'
import { printHtml } from '../print'

/** Met `design` ontwerp je een indeling vóór het experiment, zonder meetwaarden (v0.41.0, ADR 0033). */
const props = defineProps<{ plates: Plate[]; name: string; design?: boolean; layouts?: PlateLayout[] }>()
const emit = defineEmits<{ create: [Dataset]; back: []; save: [PlateLayout] }>()
const { t, locale } = useI18n()

const index = ref(0)
const size = ref(4) // 96 wells
const plate = computed(() => (props.design ? emptyPlate(...PLATE_SIZES[size.value]!) : props.plates[index.value]!))
const layout = reactive<Layout>({})

// Een bewaarde indeling van hetzelfde formaat terugpakken.
const rowsN = computed(() => plate.value.values.length)
const fitting = computed(() => (props.layouts ?? []).filter((l) => l.rows === rowsN.value && l.cols === (plate.value.values[0]?.length ?? 0)))
const savedId = ref('')
function useSaved(id: string) {
  savedId.value = id
  const l = props.layouts?.find((x) => x.id === id)
  if (!l) return
  for (const k of Object.keys(layout)) delete layout[k]
  Object.assign(layout, JSON.parse(JSON.stringify(l.layout)))
  if (props.design) s.name = l.name
}
function current(): PlateLayout {
  return { id: savedId.value || newId(), name: s.name.trim() || t('plate.designDefault'), rows: rowsN.value, cols: colsN.value, layout: JSON.parse(JSON.stringify(layout)) }
}
const saved = ref(false)
function save() {
  const l = current()
  savedId.value = l.id
  emit('save', l)
  saved.value = true
}
function print() {
  printHtml(plateWorksheetHtml(current(), { title: t('plate.sheetTitle'), date: t('plate.sheetDate'), who: t('plate.sheetWho'), standard: t('plate.standard'), blank: t('plate.blank'), sample: t('plate.sample'), empty: '', unit: s.unit, locale: locale.value }))
}
const s = reactive({ name: props.name, value: t('plate.valueDefault'), conc: t('plate.concDefault'), unit: 'µg/mL' })

const nums = computed(() => plate.value.values.flat().map((v) => parseNumber(v)).filter((v): v is number => v !== null))
const min = computed(() => Math.min(...nums.value))
const max = computed(() => Math.max(...nums.value))
const colsN = computed(() => plate.value.values[0]?.length ?? 0)

// Een rechthoek kiezen door te slepen of met Shift+klik, zoals in de tabel.
const anchor = ref<{ r: number; c: number } | null>(null)
const sel = ref<{ r0: number; c0: number; r1: number; c1: number } | null>(null)
let dragging = false
function down(r: number, c: number, e: PointerEvent) {
  if (e.shiftKey && anchor.value) extend(r, c)
  else {
    anchor.value = { r, c }
    sel.value = { r0: r, c0: c, r1: r, c1: c }
  }
  dragging = true
  document.addEventListener('pointerup', () => (dragging = false), { once: true })
}
function extend(r: number, c: number) {
  const a = anchor.value!
  sel.value = { r0: Math.min(a.r, r), c0: Math.min(a.c, c), r1: Math.max(a.r, r), c1: Math.max(a.c, c) }
}
function over(r: number, c: number) {
  if (dragging && anchor.value) extend(r, c)
}
function selectRow(r: number) {
  anchor.value = { r, c: 0 }
  sel.value = { r0: r, c0: 0, r1: r, c1: colsN.value - 1 }
}
function selectCol(c: number) {
  anchor.value = { r: 0, c }
  sel.value = { r0: 0, c0: c, r1: plate.value.values.length - 1, c1: c }
}
const inSel = (r: number, c: number) => !!sel.value && r >= sel.value.r0 && r <= sel.value.r1 && c >= sel.value.c0 && c <= sel.value.c1
const selCount = computed(() => (sel.value ? (sel.value.r1 - sel.value.r0 + 1) * (sel.value.c1 - sel.value.c0 + 1) : 0))

// Toewijzen: per rij van de keuze één waarde (herhalingen naast elkaar), of per kolom.
const assign = reactive({ role: 'standard' as WellRole, values: '', perRow: true })
function apply() {
  const g = sel.value
  if (!g) return
  const steps = assign.perRow ? g.r1 - g.r0 + 1 : g.c1 - g.c0 + 1
  const list = seriesFor(assign.values, steps, assign.role === 'standard')
  for (let r = g.r0; r <= g.r1; r++)
    for (let c = g.c0; c <= g.c1; c++) {
      const v = list[assign.perRow ? r - g.r0 : c - g.c0] ?? ''
      const key = wellName(r, c)
      if (assign.role === 'standard') {
        const conc = parseNumber(v)
        if (conc === null) continue
        layout[key] = { role: 'standard', conc }
      } else if (assign.role === 'sample') layout[key] = { role: 'sample', name: v }
      else if (assign.role === 'blank') layout[key] = { role: 'blank' }
      else delete layout[key]
    }
}
const needsValues = computed(() => assign.role === 'standard' || assign.role === 'sample')
const canApply = computed(() => !!sel.value && (!needsValues.value || (assign.role === 'standard' ? seriesFor(assign.values, 1, true)[0] !== '' && parseNumber(seriesFor(assign.values, 1, true)[0]!) !== null : true)))

const fmt = (n: number) => String(n).replace('.', locale.value === 'en' ? '.' : ',')
function badge(r: number, c: number) {
  const w = layout[wellName(r, c)]
  if (!w) return ''
  if (w.role === 'standard') return fmt(w.conc!)
  if (w.role === 'blank') return t('plate.blankShort')
  return w.name || wellName(r, c)
}
const counts = computed(() => {
  const all = Object.values(layout)
  return { standard: all.filter((w) => w.role === 'standard').length, blank: all.filter((w) => w.role === 'blank').length, sample: all.filter((w) => w.role === 'sample').length }
})
const ready = computed(() => counts.value.standard >= 2 && !!s.name.trim())
const designReady = computed(() => counts.value.standard + counts.value.blank + counts.value.sample > 0)

function create() {
  emit(
    'create',
    plateToDataset(plate.value, layout, {
      name: s.name.trim(),
      sample: t('plate.sample'),
      standard: t('plate.standard'),
      conc: s.conc.trim() || t('plate.concDefault'),
      unit: s.unit.trim(),
      value: s.value.trim() || t('plate.valueDefault'),
      blank: t('plate.blank'),
      computed: t('plate.computed', { name: s.conc.trim() || t('plate.concDefault') }),
      locale: locale.value,
    }),
  )
}
</script>

<template>
  <div class="plate-import">
    <section class="side" aria-labelledby="plate-title">
      <h1 id="plate-title">{{ design ? $t('plate.designTitle') : $t('plate.title') }}</h1>
      <p class="hint">{{ design ? $t('plate.designHint') : $t('plate.hint') }}</p>
      <label v-if="design" class="fl">{{ $t('plate.size') }}
        <select v-model="size" class="in">
          <option v-for="([h, w], i) in PLATE_SIZES" :key="i" :value="i">{{ $t('plate.wells', { n: h * w }) }}</option>
        </select>
      </label>
      <label v-if="fitting.length" class="fl">{{ $t('plate.useSaved') }}
        <select class="in" :value="savedId" @change="useSaved(($event.target as HTMLSelectElement).value)">
          <option value="">—</option>
          <option v-for="l in fitting" :key="l.id" :value="l.id">{{ l.name }}</option>
        </select>
      </label>
      <div v-if="plates.length > 1 && !design" class="fl">
        <span>{{ $t('plate.which') }}</span>
        <select v-model="index" class="in">
          <option v-for="(p, i) in plates" :key="i" :value="i">{{ p.label || $t('plate.plateN', { n: i + 1 }) }}</option>
        </select>
      </div>

      <fieldset class="box">
        <legend>{{ selCount ? $t('plate.selected', { n: selCount }, selCount) : $t('plate.selectFirst') }}</legend>
        <div class="roles" role="radiogroup" :aria-label="$t('plate.role')">
          <button v-for="r in ['standard', 'blank', 'sample', 'empty'] as WellRole[]" :key="r" class="chip" :class="[r, { on: assign.role === r }]" role="radio" :aria-checked="assign.role === r" @click="assign.role = r">{{ $t(`plate.roles.${r}`) }}</button>
        </div>
        <label v-if="needsValues" class="fl">
          {{ assign.role === 'standard' ? $t('plate.concList', { unit: s.unit }) : $t('plate.nameList') }}
          <input v-model="assign.values" class="in" type="text" :placeholder="assign.role === 'standard' ? '0; 25; 125; 250; 500' : 'M1'" />
        </label>
        <div v-if="needsValues" class="orient" role="radiogroup" :aria-label="$t('plate.orientation')">
          <label class="ck"><input v-model="assign.perRow" type="radio" :value="true" />{{ $t('plate.perRow') }}</label>
          <label class="ck"><input v-model="assign.perRow" type="radio" :value="false" />{{ $t('plate.perCol') }}</label>
        </div>
        <button class="btn" :disabled="!canApply" @click="apply">{{ $t('plate.apply') }}</button>
      </fieldset>

      <p class="hint">{{ $t('plate.counts', counts) }}</p>
      <label class="fl">{{ design ? $t('plate.designName') : $t('plate.datasetName') }}<input v-model="s.name" class="in" type="text" /></label>
      <template v-if="design">
        <label class="fl small">{{ $t('plate.unit') }}<input v-model="s.unit" class="in" type="text" /></label>
        <div class="actions">
          <button class="btn" @click="emit('back')">{{ $t('import.back') }}</button>
          <span class="right">
            <button class="btn" :disabled="!designReady" @click="print">{{ $t('plate.print') }}</button>
            <button class="btn-primary" :disabled="!designReady" @click="save">{{ $t('plate.save') }}</button>
          </span>
        </div>
        <p class="hint" :class="{ ok: saved }" aria-live="polite">{{ saved ? $t('plate.saved') : $t('plate.designAfter') }}</p>
      </template>
      <template v-else>
      <div class="two">
        <label class="fl">{{ $t('plate.valueName') }}<input v-model="s.value" class="in" type="text" /></label>
        <label class="fl">{{ $t('plate.concName') }}<input v-model="s.conc" class="in" type="text" /></label>
        <label class="fl small">{{ $t('plate.unit') }}<input v-model="s.unit" class="in" type="text" /></label>
      </div>
      <div class="actions">
        <button class="btn" @click="emit('back')">{{ $t('import.back') }}</button>
        <button class="btn-primary" :disabled="!ready" @click="create">{{ $t('import.create') }}</button>
      </div>
      <p v-if="!ready" class="hint">{{ $t('plate.needStandards') }}</p>
      <button v-if="designReady" class="link" @click="save">{{ $t('plate.saveForLater') }}</button>
      </template>
    </section>

    <section class="grid-wrap" :aria-label="$t('plate.grid')">
      <table class="plate" @pointerleave="dragging = false">
        <thead>
          <tr>
            <th />
            <th v-for="c in colsN" :key="c"><button class="hd" :aria-label="$t('plate.selectCol', { n: c })" @click="selectCol(c - 1)">{{ c }}</button></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(row, r) in plate.values" :key="r">
            <th><button class="hd" :aria-label="$t('plate.selectRow', { l: wellName(r, 0).slice(0, 1) })" @click="selectRow(r)">{{ wellName(r, 0).slice(0, 1) }}</button></th>
            <td
              v-for="(v, c) in row"
              :key="c"
              :class="[layout[wellName(r, c)]?.role, { sel: inSel(r, c) }]"
              :style="design ? undefined : { background: heat(parseNumber(v), min, max) }"
              :title="design ? wellName(r, c) : `${wellName(r, c)}: ${v}`"
              @pointerdown.prevent="down(r, c, $event)"
              @pointerenter="over(r, c)"
            >
              <span class="v">{{ v }}</span>
              <span v-if="badge(r, c)" class="b">{{ badge(r, c) }}</span>
            </td>
          </tr>
        </tbody>
      </table>
      <div class="legend">
        <template v-if="!design">
          <span class="scale" />
          <span>{{ $t('plate.heat', { min: fmt(min), max: fmt(max) }) }}</span>
        </template>
        <span class="key standard">{{ $t('plate.roles.standard') }}</span>
        <span class="key blank">{{ $t('plate.roles.blank') }}</span>
        <span class="key sample">{{ $t('plate.roles.sample') }}</span>
      </div>
    </section>
  </div>
</template>

<style scoped>
.plate-import { flex: 1; display: flex; flex-wrap: wrap; min-height: 0; }
.side { flex: 1 1 340px; max-width: 420px; display: flex; flex-direction: column; gap: 14px; padding: 24px; box-sizing: border-box; border-right: 1px solid var(--border); }
h1 { margin: 0; font-size: 1.375rem; }
.hint { margin: 0; font-size: 0.8125rem; line-height: 1.5; color: var(--muted); }
.fl { display: flex; flex-direction: column; gap: 4px; font-size: 0.75rem; font-weight: 600; color: var(--text-2); }
.fl.small { max-width: 110px; }
.two { display: flex; gap: 8px; }
.two .fl { flex: 1; min-width: 0; }
.in { height: 34px; border: 1px solid var(--border-strong); border-radius: 8px; padding: 0 8px; font-size: 0.8125rem; font-weight: 400; color: var(--text); background: var(--surface); min-width: 0; }
.in:focus { outline: none; border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-ring); }
.box { border: 1px solid var(--border); border-radius: 10px; padding: 10px 12px; display: flex; flex-direction: column; gap: 10px; margin: 0; }
legend { font-size: 0.8125rem; font-weight: 600; padding: 0 4px; }
.roles { display: flex; flex-wrap: wrap; gap: 6px; }
.chip { height: 30px; padding: 0 12px; border-radius: 999px; border: 1px solid var(--border-strong); background: var(--surface); font-size: 0.8125rem; }
.chip.on { font-weight: 600; border-width: 2px; }
.chip.standard.on, .key.standard { border-color: var(--accent); background: var(--accent-ring); }
.chip.blank.on, .key.blank { border-color: var(--border-strong); background: var(--subtle-2); }
.chip.sample.on, .key.sample { border-color: var(--warn-border); background: var(--mark-yellow); }
.chip.empty.on { border-color: var(--text); }
.orient { display: flex; gap: 14px; }
.ck { display: inline-flex; align-items: center; gap: 6px; font-size: 0.8125rem; }
.btn { height: 36px; padding: 0 14px; border: 1px solid var(--border); border-radius: 10px; background: var(--surface); font-size: 0.8125rem; align-self: flex-start; }
.btn:disabled, .btn-primary:disabled { opacity: .5; }
.actions { display: flex; justify-content: space-between; gap: 8px; }
.right { display: flex; gap: 8px; }
.hint.ok { color: var(--text); font-weight: 600; }
.link { align-self: flex-start; border: 0; background: none; padding: 0; color: var(--accent); font-size: 0.8125rem; text-decoration: underline; cursor: pointer; }
.grid-wrap { flex: 999 1 560px; min-width: 0; padding: 24px; overflow: auto; background: var(--surface-2); display: flex; flex-direction: column; gap: 10px; }
.plate { border-collapse: separate; border-spacing: 3px; font-size: 0.6875rem; font-variant-numeric: tabular-nums; user-select: none; touch-action: none; }
.plate th { font-weight: 600; color: var(--muted); }
.hd { border: 0; background: none; width: 100%; height: 22px; font: inherit; color: inherit; border-radius: 6px; }
.hd:hover { background: var(--subtle); }
.plate td { width: 52px; height: 44px; border-radius: 50%; border: 2px solid var(--border); text-align: center; position: relative; cursor: pointer; padding: 0; }
.plate td.standard { border-color: var(--accent); }
.plate td.blank { border-color: var(--border-strong); border-style: dashed; }
.plate td.sample { border-color: var(--warn-border); }
.plate td.sel { outline: 3px solid var(--text); outline-offset: 1px; }
.v { display: block; line-height: 1.1; }
.b { display: block; font-size: 0.625rem; font-weight: 700; color: var(--text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 48px; margin: 0 auto; }
.legend { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; font-size: 0.75rem; color: var(--muted); }
.scale { width: 80px; height: 10px; border-radius: 4px; background: linear-gradient(90deg, #FFFFFF, #0D9488); border: 1px solid var(--border); }
.key { padding: 2px 8px; border-radius: 999px; border: 1px solid; color: var(--text); }
</style>
