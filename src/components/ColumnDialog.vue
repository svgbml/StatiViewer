<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { type Dataset, insertColumn, newId, parseNumber, removeColumn, removeEmptyGroups, sortRows } from '../data/dataset'
import { limitsOf } from '../data/checks'
import FormulaEditor from './FormulaEditor.vue'
import { QUANTITIES, type Quantity, detectQuantity, isIndependent, looksLikeSetting } from '../data/quantity'

const props = defineProps<{ dataset: Dataset; index: number }>()
const emit = defineEmits<{ close: [] }>()
const { t, locale } = useI18n()

const root = ref<HTMLElement>()
const col = computed(() => props.dataset.columns[props.index]!)
const group = computed(() => props.dataset.groups.find((g) => g.id === col.value.group))
const detected = computed(() => detectQuantity(col.value))
const autoLabel = computed(() =>
  detected.value
    ? t('column.quantityAuto', { name: t(`quantity.${detected.value}`) })
    : looksLikeSetting(props.dataset, props.index)
      ? t('column.quantitySetting')
      : t('column.quantityUnknown'),
)
const setQuantities = QUANTITIES.filter((q) => isIndependent(q))
const measuredQuantities = QUANTITIES.filter((q) => !isIndependent(q) && q !== 'label')
function setQuantity(e: Event) {
  const value = (e.target as HTMLSelectElement).value as Quantity | ''
  if (value) col.value.quantity = value
  else delete col.value.quantity
}
const vFocus = { mounted: (el: HTMLInputElement) => (el.focus(), el.select()) }

// Grenzen en detectiegrens (v0.40.0, ADR 0032). Een leeg veld is geen grens; zonder eigen grenzen geldt de standaard.
const limits = computed(() => limitsOf(col.value))
const show = (v: number | null | undefined) => (v === null || v === undefined ? '' : locale.value === 'en' ? String(v) : String(v).replace('.', ','))
function setLimit(which: 'min' | 'max', e: Event) {
  const text = (e.target as HTMLInputElement).value
  const v = text.trim() ? parseNumber(text) : null
  if (text.trim() && v === null) return
  const next = { min: limits.value.min, max: limits.value.max, [which]: v }
  col.value.limits = next
}
function resetLimits() {
  delete col.value.limits
}
function setBound(which: 'lod' | 'loq', e: Event) {
  const v = parseNumber((e.target as HTMLInputElement).value)
  if (v === null || v < 0) delete col.value[which]
  else col.value[which] = v
}

function setGroup(e: Event) {
  const value = (e.target as HTMLSelectElement).value
  if (value === '__new') {
    const g = { id: newId(), name: col.value.name.replace(/\s*\d+$/, '') || col.value.name }
    props.dataset.groups.push(g)
    col.value.group = g.id
  } else col.value.group = value || null
  if (col.value.group) col.value.kind = 'number'
  removeEmptyGroups(props.dataset)
}

function insert(at: number) {
  insertColumn(props.dataset, at, t('dataset.column'))
  emit('close')
}
function sort(direction: 1 | -1) {
  sortRows(props.dataset, props.index, direction)
  emit('close')
}
function remove() {
  // Opmerkingen bij deze kolom gaan mee weg.
  const id = `:${col.value.id}`
  removeColumn(props.dataset, props.index)
  if (props.dataset.cells) props.dataset.cells = Object.fromEntries(Object.entries(props.dataset.cells).filter(([k]) => !k.endsWith(id)))
  emit('close')
}
/** Verbergen; minstens één kolom blijft zichtbaar. */
const canHide = computed(() => props.dataset.columns.filter((c) => !c.hidden).length > 1)
function hide() {
  props.dataset.columns[props.index]!.hidden = true
  emit('close')
}

function onPointerDown(e: PointerEvent) {
  const target = e.target as HTMLElement
  if (root.value?.contains(target) || target.closest('.hd')) return
  emit('close')
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') emit('close')
}
onMounted(() => {
  document.addEventListener('pointerdown', onPointerDown)
  document.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onPointerDown)
  document.removeEventListener('keydown', onKey)
})
</script>

<template>
  <div ref="root" role="dialog" :aria-label="$t('dataset.editColumn', { name: col.name })" class="dialog">
    <div class="row">
      <label class="fl">{{ $t('column.name') }}<input v-model="col.name" v-focus class="in" type="text" /></label>
      <label class="fl unit">{{ $t('column.unit') }}<input v-model="col.unit" class="in" type="text" :placeholder="$t('column.unitNone')" /></label>
    </div>
    <div class="fl">
      {{ $t('column.kind') }}
      <div role="group" :aria-label="$t('column.kind')" class="seg">
        <button :aria-pressed="col.kind === 'number'" @click="col.kind = 'number'">{{ $t('column.number') }}</button>
        <button :aria-pressed="col.kind === 'text'" :disabled="!!col.group || !!col.formula" @click="col.kind = 'text'">{{ $t('column.text') }}</button>
      </div>
    </div>
    <FormulaEditor :dataset="dataset" :index="index" />
    <label class="fl" :title="$t('column.quantityHint')">
      {{ $t('column.quantity') }}
      <select class="in" :value="col.quantity ?? ''" @change="setQuantity">
        <option value="">{{ autoLabel }}</option>
        <optgroup :label="$t('column.independent')">
          <option v-for="q in setQuantities" :key="q" :value="q">{{ $t(`quantity.${q}`) }}</option>
        </optgroup>
        <optgroup :label="$t('column.dependent')">
          <option v-for="q in measuredQuantities" :key="q" :value="q">{{ $t(`quantity.${q}`) }}</option>
        </optgroup>
        <optgroup :label="$t('column.textGroup')">
          <option value="label">{{ $t('quantity.label') }}</option>
        </optgroup>
      </select>
    </label>
    <label class="fl">
      {{ $t('column.replicateOf') }}
      <select class="in" :value="col.group ?? ''" @change="setGroup">
        <option value="">{{ $t('column.noGroup') }}</option>
        <option v-for="g in dataset.groups" :key="g.id" :value="g.id">
          {{ $t('column.groupOption', { name: g.name, n: dataset.columns.filter((c) => c.group === g.id).length }) }}
        </option>
        <option value="__new">{{ $t('column.newGroup') }}</option>
      </select>
    </label>
    <label v-if="group" class="fl">{{ $t('column.groupName') }}<input v-model="group.name" class="in" type="text" /></label>
    <template v-if="col.kind === 'number' && !col.formula">
      <div class="fl">
        <span :title="$t('column.limitsHint')">{{ $t('column.limits') }}<button v-if="col.limits" class="reset" @click="resetLimits">{{ $t('column.limitsReset') }}</button></span>
        <div class="row">
          <label class="fl sub">{{ $t('column.min') }}<input class="in" type="text" inputmode="decimal" :value="show(limits.min)" :placeholder="$t('column.noLimit')" @change="setLimit('min', $event)" /></label>
          <label class="fl sub">{{ $t('column.max') }}<input class="in" type="text" inputmode="decimal" :value="show(limits.max)" :placeholder="$t('column.noLimit')" @change="setLimit('max', $event)" /></label>
        </div>
        <span class="hint">{{ limits.custom ? $t('column.limitsOwn') : $t('column.limitsDefault') }}</span>
      </div>
      <div class="row">
        <label class="fl sub" :title="$t('column.lodHint')">{{ $t('column.lod') }}<input class="in" type="text" inputmode="decimal" :value="show(col.lod)" @change="setBound('lod', $event)" /></label>
        <label class="fl sub" :title="$t('column.lodHint')">{{ $t('column.loq') }}<input class="in" type="text" inputmode="decimal" :value="show(col.loq)" @change="setBound('loq', $event)" /></label>
      </div>
    </template>
    <div class="sep" />
    <div class="menu">
      <button class="mi" @click="sort(1)">{{ $t('column.sortAsc') }}</button>
      <button class="mi" @click="sort(-1)">{{ $t('column.sortDesc') }}</button>
      <div class="sep" />
      <button class="mi" @click="insert(index)">{{ $t('column.insertLeft') }}</button>
      <button class="mi" @click="insert(index + 1)">{{ $t('column.insertRight') }}</button>
      <button class="mi" :disabled="!canHide" @click="hide">{{ $t('grid.hideColumn') }}</button>
      <button class="mi danger" :disabled="dataset.columns.length < 2" @click="remove">{{ $t('column.remove') }}</button>
    </div>
  </div>
</template>

<style scoped>
.dialog { position: fixed; z-index: 20; width: 340px; max-height: calc(100vh - 140px); overflow-y: auto; display: flex; flex-direction: column; gap: 12px; padding: 14px; box-sizing: border-box; background: var(--surface); border: 1px solid var(--border); border-radius: 12px; box-shadow: 0 20px 48px rgba(17, 24, 39, .16); }
.row { display: flex; gap: 8px; }
.row .fl:first-child { flex: 1.4; }
.row .fl.unit { flex: 1; }
.fl { display: flex; flex-direction: column; gap: 4px; font-size: 0.75rem; font-weight: 600; color: var(--text-2); min-width: 0; }
.in { height: 34px; border: 1px solid var(--border-strong); border-radius: 8px; padding: 0 10px; font-size: 0.875rem; font-weight: 400; color: var(--text); background: var(--surface); min-width: 0; }
.in:focus { outline: none; border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-ring); }
.seg { display: flex; gap: 2px; padding: 3px; background: var(--subtle-2); border-radius: 9px; align-self: flex-start; }
.seg button { height: 28px; padding: 0 12px; border: 0; border-radius: 7px; background: none; font-size: 0.8125rem; font-weight: 400; color: var(--text-2); }
.seg button[aria-pressed="true"] { background: var(--surface); color: var(--text); font-weight: 600; box-shadow: 0 1px 2px rgba(17, 24, 39, .08); }
.seg button:disabled { color: var(--faint); }
.sep { height: 1px; background: var(--subtle-2); }
.row .fl.sub { flex: 1; font-weight: 400; }
.hint { font-weight: 400; color: var(--muted); }
.reset { margin-left: 8px; padding: 0; border: 0; background: none; color: var(--accent-text, var(--accent)); font-size: 0.75rem; font-weight: 400; text-decoration: underline; cursor: pointer; }
.menu { display: flex; flex-direction: column; }
.mi { height: 34px; padding: 0 8px; border: 0; border-radius: 8px; background: none; font-size: 0.875rem; text-align: left; }
.mi:hover:not(:disabled) { background: var(--subtle); }
.mi.danger { color: var(--danger-text); }
.mi:disabled { opacity: .4; }
</style>
