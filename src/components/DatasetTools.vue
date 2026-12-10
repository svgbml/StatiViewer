<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { type Condition, FILTER_OPS, duplicateDataset, filterDataset, groupBy, joinDatasets, longToWide, stackDatasets, wideToLong } from '../data/combine'
import { type Dataset, insertColumn } from '../data/dataset'
import { isTimeColumn } from '../data/time'
import { store } from '../store'

const props = defineProps<{ dataset: Dataset }>()
const emit = defineEmits<{ close: [] }>()
const { t, locale } = useI18n()

type Action = 'duplicate' | 'stack' | 'join' | 'long' | 'wide' | 'filter' | 'group' | 'elapsed'
const ACTIONS: Action[] = ['duplicate', 'stack', 'join', 'long', 'wide', 'filter', 'group', 'elapsed']
const action = ref<Action>('duplicate')
const project = computed(() => store.current.value!)
const others = computed(() => project.value.datasets.filter((d) => d.id !== props.dataset.id))
const cols = computed(() => props.dataset.columns)
const textCols = computed(() => cols.value.filter((c) => c.kind === 'text'))
const timeCols = computed(() => cols.value.filter((c, i) => c.kind === 'text' && isTimeColumn(props.dataset.rows.map((r) => r[i] ?? ''))))

const f = reactive({
  stackWith: [] as string[],
  source: true,
  joinWith: '',
  key: '',
  valueCols: [] as string[],
  nameLabel: '',
  valueLabel: '',
  keyCol: '',
  valueCol: '',
  conditions: [{ column: '', op: 'gt', value: '' }] as Condition[],
  groupCol: '',
  timeCol: '',
  unit: 'h',
})
f.nameLabel = t('tools.nameLabel')
f.valueLabel = t('tools.valueLabel')

/** Sleutels die in beide datasets voorkomen (zelfde naam en eenheid). */
const joinKeys = computed(() => {
  const other = others.value.find((d) => d.id === f.joinWith)
  if (!other) return []
  return cols.value.filter((c) => other.columns.some((o) => o.name.toLowerCase() === c.name.toLowerCase() && o.unit.toLowerCase() === c.unit.toLowerCase()))
})

/** Een naam die nog niet bestaat: `Naam (2)`. */
function freeName(base: string) {
  const names = new Set(project.value.datasets.map((d) => d.name))
  if (!names.has(base)) return base
  let n = 2
  while (names.has(`${base} (${n})`)) n++
  return `${base} (${n})`
}

const ready = computed(() => {
  switch (action.value) {
    case 'stack':
      return f.stackWith.length > 0
    case 'join':
      return !!f.joinWith
    case 'long':
      return f.valueCols.length >= 2 && !!f.nameLabel.trim() && !!f.valueLabel.trim()
    case 'wide':
      return !!f.keyCol && !!f.valueCol && f.keyCol !== f.valueCol
    case 'filter':
      return f.conditions.some((c) => c.column)
    case 'group':
      return !!f.groupCol
    case 'elapsed':
      return !!f.timeCol
    default:
      return true
  }
})

function run() {
  const ds = props.dataset
  const name = (word: string) => freeName(`${ds.name} (${word})`)
  let out: Dataset | null = null
  switch (action.value) {
    case 'duplicate':
      out = duplicateDataset(ds, freeName(t('tools.copyName', { name: ds.name })))
      break
    case 'stack':
      out = stackDatasets([ds, ...others.value.filter((d) => f.stackWith.includes(d.id))], name(t('tools.stacked')), f.source ? t('tools.sourceColumn') : undefined)
      break
    case 'join': {
      const other = others.value.find((d) => d.id === f.joinWith)!
      out = joinDatasets(ds, other, freeName(`${ds.name} + ${other.name}`), f.key || undefined)
      break
    }
    case 'long':
      out = wideToLong(ds, f.valueCols, f.nameLabel.trim(), f.valueLabel.trim(), name(t('tools.longName')))
      break
    case 'wide':
      out = longToWide(ds, f.keyCol, f.valueCol, name(t('tools.wideName')))
      break
    case 'filter':
      out = filterDataset(ds, f.conditions.filter((c) => c.column), name(t('tools.filtered')))
      break
    case 'group':
      out = groupBy(ds, f.groupCol, { mean: t('stats.mean'), sd: t('stats.sd'), n: t('stats.n') }, name(t('tools.grouped')), locale.value)
      break
    case 'elapsed': {
      // Een berekende kolom rechts van de tijdkolom, in dezelfde dataset.
      const i = ds.columns.findIndex((c) => c.id === f.timeCol)
      insertColumn(ds, i + 1)
      Object.assign(ds.columns[i + 1]!, { name: t('tools.elapsedName'), unit: f.unit, kind: 'number', group: null, formula: { op: 'elapsed', of: `c:${f.timeCol}` } })
      emit('close')
      return
    }
  }
  if (!out) return
  project.value.datasets.push(out)
  project.value.currentDatasetId = out.id
  project.value.currentFigureId = null
  emit('close')
}

const root = ref<HTMLElement>()
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') emit('close')
}
onMounted(() => {
  document.addEventListener('keydown', onKey)
  root.value?.querySelector<HTMLElement>('select, button')?.focus()
})
onBeforeUnmount(() => document.removeEventListener('keydown', onKey))
</script>

<template>
  <div class="back" @click.self="emit('close')">
    <div ref="root" class="dlg" role="dialog" aria-modal="true" aria-labelledby="tools-title">
      <div class="top">
        <h2 id="tools-title">{{ $t('tools.title') }}</h2>
        <button class="x" :aria-label="$t('grid.close')" @click="emit('close')">✕</button>
      </div>
      <div class="acts" role="radiogroup" :aria-label="$t('tools.title')">
        <button v-for="a in ACTIONS" :key="a" class="chip" role="radio" :class="{ on: action === a }" :aria-checked="action === a" @click="action = a">{{ $t(`tools.actions.${a}`) }}</button>
      </div>
      <p class="hint">{{ $t(`tools.hints.${action}`) }}</p>

      <div class="form">
        <template v-if="action === 'stack'">
          <p v-if="!others.length" class="warn">{{ $t('tools.noOthers') }}</p>
          <label v-for="d in others" :key="d.id" class="ck"><input v-model="f.stackWith" type="checkbox" :value="d.id" />{{ d.name }}</label>
          <label class="ck"><input v-model="f.source" type="checkbox" />{{ $t('tools.addSource') }}</label>
        </template>

        <template v-else-if="action === 'join'">
          <p v-if="!others.length" class="warn">{{ $t('tools.noOthers') }}</p>
          <label class="fl">{{ $t('tools.joinWith') }}
            <select v-model="f.joinWith" class="in" @change="f.key = ''"><option v-for="d in others" :key="d.id" :value="d.id">{{ d.name }}</option></select>
          </label>
          <label class="fl">{{ $t('tools.key') }}
            <select v-model="f.key" class="in" :disabled="!f.joinWith">
              <option value="">{{ $t('tools.byRow') }}</option>
              <option v-for="c in joinKeys" :key="c.id" :value="c.id">{{ c.name }}</option>
            </select>
          </label>
        </template>

        <template v-else-if="action === 'long'">
          <span class="lbl">{{ $t('tools.valueCols') }}</span>
          <div class="chips">
            <label v-for="c in cols" :key="c.id" class="ck"><input v-model="f.valueCols" type="checkbox" :value="c.id" />{{ c.name }}</label>
          </div>
          <label class="fl">{{ $t('tools.nameLabelField') }}<input v-model="f.nameLabel" class="in" type="text" /></label>
          <label class="fl">{{ $t('tools.valueLabelField') }}<input v-model="f.valueLabel" class="in" type="text" /></label>
        </template>

        <template v-else-if="action === 'wide'">
          <label class="fl">{{ $t('tools.keyCol') }}
            <select v-model="f.keyCol" class="in"><option v-for="c in cols" :key="c.id" :value="c.id">{{ c.name }}</option></select>
          </label>
          <label class="fl">{{ $t('tools.valueCol') }}
            <select v-model="f.valueCol" class="in"><option v-for="c in cols" :key="c.id" :value="c.id">{{ c.name }}</option></select>
          </label>
        </template>

        <template v-else-if="action === 'filter'">
          <div v-for="(c, i) in f.conditions" :key="i" class="cond">
            <select v-model="c.column" class="in" :aria-label="$t('tools.column')"><option v-for="col in cols" :key="col.id" :value="col.id">{{ col.name }}</option></select>
            <select v-model="c.op" class="in" :aria-label="$t('tools.op')"><option v-for="op in FILTER_OPS" :key="op" :value="op">{{ $t(`tools.ops.${op}`) }}</option></select>
            <input v-if="c.op !== 'empty' && c.op !== 'filled'" v-model="c.value" class="in" type="text" :aria-label="$t('tools.value')" />
            <button class="x" :aria-label="$t('tools.removeCondition')" :disabled="f.conditions.length < 2" @click="f.conditions.splice(i, 1)">✕</button>
          </div>
          <button class="btn quiet" @click="f.conditions.push({ column: '', op: 'eq', value: '' })">{{ $t('tools.addCondition') }}</button>
        </template>

        <template v-else-if="action === 'group'">
          <p v-if="!textCols.length" class="warn">{{ $t('tools.noText') }}</p>
          <label class="fl">{{ $t('tools.groupCol') }}
            <select v-model="f.groupCol" class="in"><option v-for="c in textCols" :key="c.id" :value="c.id">{{ c.name }}</option></select>
          </label>
        </template>

        <template v-else-if="action === 'elapsed'">
          <p v-if="!timeCols.length" class="warn">{{ $t('tools.noTime') }}</p>
          <label class="fl">{{ $t('tools.timeCol') }}
            <select v-model="f.timeCol" class="in"><option v-for="c in timeCols" :key="c.id" :value="c.id">{{ c.name }}</option></select>
          </label>
          <label class="fl">{{ $t('tools.unit') }}
            <select v-model="f.unit" class="in"><option v-for="u in ['s', 'min', 'h', 'd']" :key="u" :value="u">{{ $t(`tools.units.${u}`) }}</option></select>
          </label>
        </template>
      </div>

      <div class="foot">
        <button class="btn" @click="emit('close')">{{ $t('dataset.cancel') }}</button>
        <button class="btn-primary" :disabled="!ready" @click="run">{{ action === 'elapsed' ? $t('tools.addColumn') : $t('tools.make') }}</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.back { position: fixed; inset: 0; background: var(--backdrop); display: flex; align-items: center; justify-content: center; z-index: 50; }
.dlg { background: var(--surface); border-radius: 14px; padding: 18px 22px; width: min(620px, 94vw); max-height: 88vh; overflow: auto; box-shadow: 0 20px 50px rgba(0, 0, 0, .2); display: flex; flex-direction: column; gap: 12px; }
.top { display: flex; align-items: center; justify-content: space-between; }
h2 { margin: 0; font-size: 1.0625rem; }
.x { width: 30px; height: 30px; border: 0; border-radius: 8px; background: none; font-size: 0.875rem; flex: none; }
.x:hover:not(:disabled) { background: var(--subtle); }
.x:disabled { opacity: .3; }
.acts { display: flex; flex-wrap: wrap; gap: 6px; }
.chip { height: 30px; padding: 0 12px; border-radius: 999px; border: 1px solid var(--border-strong); background: var(--surface); font-size: 0.8125rem; }
.chip.on { background: var(--accent-light); border-color: var(--accent); color: var(--accent-dark); font-weight: 600; }
.hint { margin: 0; font-size: 0.8125rem; color: var(--muted); }
.warn { margin: 0; font-size: 0.8125rem; color: var(--warn-text); }
.form { display: flex; flex-direction: column; gap: 10px; }
.fl { display: flex; flex-direction: column; gap: 4px; font-size: 0.75rem; font-weight: 600; color: var(--text-2); }
.lbl { font-size: 0.75rem; font-weight: 600; color: var(--text-2); }
.in { height: 34px; border: 1px solid var(--border-strong); border-radius: 8px; padding: 0 8px; font-size: 0.8125rem; font-weight: 400; color: var(--text); background: var(--surface); }
.in:focus { outline: none; border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-ring); }
.ck { display: inline-flex; align-items: center; gap: 6px; font-size: 0.8125rem; }
.chips { display: flex; flex-wrap: wrap; gap: 4px 14px; }
.cond { display: flex; gap: 6px; align-items: center; }
.cond .in { flex: 1; min-width: 0; }
.foot { display: flex; justify-content: flex-end; gap: 8px; }
.btn { height: 36px; padding: 0 14px; border: 1px solid var(--border); border-radius: 10px; background: var(--surface); font-size: 0.8125rem; }
.btn.quiet { align-self: flex-start; border-color: transparent; color: var(--accent-dark); }
.btn-primary { height: 36px; font-size: 0.8125rem; }
.btn-primary:disabled { opacity: .5; }
</style>
