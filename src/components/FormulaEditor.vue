<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { refLabel, seriesOptions } from '../charts/builder'
import { type Dataset, parseNumber, removeEmptyGroups } from '../data/dataset'
import { ExprError, FUNCTION_NAMES, columnLetter, displayExpr, parseExpr, refsOf, storeExpr } from '../data/expr'
import { type Formula, type FormulaOp, blankRows, concentrationUnit, conversionFactor, controlRows, evaluate } from '../data/formula'
import { significant } from '../format'
import { suggestFormula } from '../data/suggest'
import { isTimeColumn } from '../data/time'

const props = defineProps<{ dataset: Dataset; index: number }>()
const { t, locale } = useI18n()

const OPS: FormulaOp[] = ['expr', 'mean', 'sd', 'cv', 'geomean', 'blank', 'log10', 'ln', 'times', 'divide', 'percent', 'normalize', 'convert', 'u', 'cumsum', 'diff', 'derivative', 'auc', 'interp', 'backCalc', 'elapsed']
const NORMALIZE = ['minmax', 'first', 'max'] as const
const needsX = (op: FormulaOp) => op === 'derivative' || op === 'auc' || op === 'interp'
const groupOnly = (op: FormulaOp) => op === 'mean' || op === 'sd' || op === 'cv' || op === 'geomean'
const col = computed(() => props.dataset.columns[props.index]!)
const suggestion = computed(() => (col.value.formula ? null : suggestFormula(props.dataset, props.index)))
const options = computed(() => seriesOptions(props.dataset).filter((o) => o.kind === 'number' && o.value !== `c:${col.value.id}`))
const label = (ref?: string) => (ref ? refLabel(props.dataset, ref) || (props.dataset.columns.find((c) => `c:${c.id}` === ref)?.name ?? '') : '')

/** De berekening in woorden, zoals in de kolomkop en het venster. */
function describe(f: Formula) {
  if (f.op === 'expr') return `= ${displayExpr(f.expr, props.dataset)}`
  const of = label(f.of)
  switch (f.op) {
    case 'blank':
      return f.blank ? t('formula.blankCol', { of, blank: label(f.blank) }) : t('formula.blankRows', { of, rows: blankRows(props.dataset).map((r) => r + 1).join(', ') })
    case 'times':
    case 'divide':
      return t(`formula.${f.op}`, { of, k: f.by ? label(f.by) : String(f.factor ?? '').replace('.', ',') })
    case 'convert':
      return t('formula.convert', { of, from: f.from, to: f.to })
    case 'backCalc':
      return t('formula.backCalc', { of, x: label(f.x) })
    case 'derivative':
    case 'auc':
    case 'interp':
      return t(`formula.${f.op}`, { of, x: label(f.x) })
    case 'normalize':
      return t(`formula.normalizeModes.${f.mode}`, { of })
    default:
      return t(`formula.${f.op}`, { of })
  }
}

const editing = ref(false)
const draft = reactive({ op: 'mean' as FormulaOp, of: '', factor: '', by: '', blank: '', from: '', to: '', molarMass: '', x: '', y: '', expr: '', mode: 'minmax' as (typeof NORMALIZE)[number] })
/** Kolommen met kloktijden of datums, voor verstreken tijd. */
const timeOptions = computed(() =>
  props.dataset.columns.flatMap((c, i) => (i !== props.index && c.kind === 'text' && isTimeColumn(props.dataset.rows.map((r) => r[i] ?? '')) ? [{ value: `c:${c.id}`, label: c.name, kind: 'text' as const }] : [])),
)
const sources = computed(() => (draft.op === 'elapsed' ? timeOptions.value : groupOnly(draft.op) ? options.value.filter((o) => o.value.startsWith('g:')) : options.value))

/** De vrije formule gelezen, of de fout in gewone taal. */
const parsed = computed(() => {
  if (draft.op !== 'expr' || !draft.expr.trim()) return null
  try {
    const node = parseExpr(draft.expr, props.dataset)
    if (refsOf(node).has(`c:${col.value.id}`)) throw new ExprError('self')
    return { node, error: '' }
  } catch (e) {
    if (!(e instanceof ExprError)) throw e
    return { node: null, error: t(`formula.expr.errors.${e.code}`, { what: e.detail }) }
  }
})
/** Kolomletters zoals in Excel, om in de formule te gebruiken. */
const letters = computed(() => props.dataset.columns.map((c, i) => ({ letter: columnLetter(i), name: c.name, self: i === props.index })))
/** De eerste uitkomsten, zodat je ziet of de formule doet wat je bedoelt. */
const preview = computed(() => {
  const f = built.value
  if (!f) return []
  const res = evaluate(props.dataset, { ...col.value, formula: f })
  return res.v.slice(0, 4).map((v) => (v === null ? '–' : significant(v, 4, locale.value)))
})
function insertRef(name: string) {
  draft.expr = `${draft.expr}[${name}]`
}

function startEdit() {
  const f = col.value.formula ?? suggestion.value
  Object.assign(draft, { op: 'mean', of: '', factor: '', by: '', blank: '', from: '', to: col.value.unit, molarMass: '', x: '', y: '', expr: '', mode: 'minmax' })
  if (f?.op === 'expr') Object.assign(draft, { op: 'expr', expr: '=' + displayExpr(f.expr, props.dataset) })
  else if (f) {
    Object.assign(draft, { op: f.op, of: f.of })
    if ('x' in f && f.x && f.op !== 'backCalc') draft.x = f.x
    if (f.op === 'normalize') draft.mode = f.mode
    if ('factor' in f && f.factor !== undefined) draft.factor = String(f.factor).replace('.', ',')
    if ('by' in f && f.by) draft.by = f.by
    if ('blank' in f && f.blank) draft.blank = f.blank
    if (f.op === 'convert') Object.assign(draft, { from: f.from, to: f.to, molarMass: f.molarMass ? String(f.molarMass).replace('.', ',') : '' })
    if (f.op === 'backCalc') Object.assign(draft, { x: f.x, y: f.y })
  }
  editing.value = true
}

function unitOf(ref: string) {
  if (ref.startsWith('g:')) return props.dataset.columns.find((c) => c.group === ref.slice(2))?.unit ?? ''
  return props.dataset.columns.find((c) => c.id === ref.slice(2))?.unit ?? ''
}
function setSource(e: Event) {
  draft.of = (e.target as HTMLSelectElement).value
  if (draft.op === 'convert' && !draft.from) draft.from = unitOf(draft.of)
}

const needsMolarMass = computed(() => {
  const a = concentrationUnit(draft.from)
  const b = concentrationUnit(draft.to)
  return !!a && !!b && a.kind !== b.kind
})

const built = computed((): Formula | null => {
  const { op, of } = draft
  if (op === 'expr') return parsed.value?.node ? { op, expr: storeExpr(parsed.value.node) } : null
  if (!of || !sources.value.some((o) => o.value === of)) return null
  if (op === 'times' || op === 'divide') {
    if (draft.by) return { op, of, by: draft.by }
    const k = parseNumber(draft.factor)
    return k === null ? null : { op, of, factor: k }
  }
  if (op === 'blank') {
    if (draft.blank) return { op, of, blank: draft.blank }
    return blankRows(props.dataset).length ? { op, of } : null
  }
  if (op === 'percent') return controlRows(props.dataset).length ? { op, of } : null
  if (needsX(op)) return draft.x && draft.x !== of ? ({ op, of, x: draft.x } as Formula) : null
  if (op === 'normalize') return { op, of, mode: draft.mode }
  if (op === 'backCalc') return draft.x && draft.y && draft.x !== draft.y ? { op, of, x: draft.x, y: draft.y } : null
  if (op === 'convert') {
    const m = parseNumber(draft.molarMass) ?? undefined
    if (conversionFactor(draft.from, draft.to, m) === null) return null
    return { op, of, from: draft.from.trim(), to: draft.to.trim(), ...(m ? { molarMass: m } : {}) }
  }
  return { op, of } as Formula
})

/** Waarom Toepassen nog niet kan, in gewone taal. */
const problem = computed(() => {
  if (built.value) return ''
  if (draft.op === 'expr') return parsed.value?.error || t('formula.expr.needExpr')
  if (!draft.of) return t('formula.needSource')
  if (needsX(draft.op)) return t('formula.needX')
  if (draft.op === 'blank' && !draft.blank && !blankRows(props.dataset).length) return t('formula.noBlank')
  if (draft.op === 'percent' && !controlRows(props.dataset).length) return t('formula.noControl')
  if (draft.op === 'convert') return needsMolarMass.value ? t('formula.needMolarMass') : t('formula.badUnits')
  if (draft.op === 'times' || draft.op === 'divide') return t('formula.needFactor')
  if (draft.op === 'backCalc') return t('formula.needCurve')
  return ''
})

function apply(f: Formula) {
  const c = col.value
  c.formula = f
  c.kind = 'number'
  if (c.group) {
    c.group = null
    removeEmptyGroups(props.dataset)
  }
  if (!c.unit && f.op !== 'expr') c.unit = f.op === 'cv' ? '%' : f.op === 'normalize' ? '' : f.op === 'elapsed' ? 'h' : f.op === 'convert' ? f.to : f.op === 'percent' ? '%' : f.op === 'log10' || f.op === 'ln' ? '' : f.op === 'backCalc' ? unitOf(f.x) : unitOf(f.of)
  editing.value = false
}
function removeFormula() {
  delete col.value.formula
}
</script>

<template>
  <div class="formula">
    <span class="title">{{ $t('formula.title') }}</span>
    <template v-if="!editing">
      <div v-if="col.formula" class="current">
        <span class="fx">ƒ</span>
        <span class="text">{{ describe(col.formula) }}</span>
      </div>
      <div v-else-if="suggestion" class="suggest">
        <span class="text">{{ $t('formula.suggestion', { what: describe(suggestion) }) }}</span>
        <button class="btn primary" @click="apply(suggestion)">{{ $t('formula.apply') }}</button>
      </div>
      <div class="row">
        <button class="link" @click="startEdit">{{ col.formula ? $t('formula.edit') : $t('formula.own') }}</button>
        <button v-if="col.formula" class="link danger" @click="removeFormula">{{ $t('formula.remove') }}</button>
      </div>
    </template>

    <div v-else class="form">
      <select v-model="draft.op" class="in" :aria-label="$t('formula.op')">
        <option v-for="op in OPS" :key="op" :value="op">{{ $t(`formula.ops.${op}`) }}</option>
      </select>
      <template v-if="draft.op === 'expr'">
        <input v-model="draft.expr" class="in mono" type="text" spellcheck="false" placeholder="=A*2+B" :aria-label="$t('formula.expr.label')" @keydown.enter.prevent="built && apply(built)" />
        <p class="hint">{{ $t('formula.expr.hint', { fns: FUNCTION_NAMES.join(', ') }) }}</p>
        <div class="letters">
          <button v-for="l in letters" :key="l.letter" class="chip" :disabled="l.self" :title="$t('formula.expr.insert', { name: l.name })" @click="insertRef(l.name)"><b>{{ l.letter }}</b> {{ l.name }}</button>
        </div>
      </template>
      <select v-else class="in" :value="draft.of" :aria-label="$t('formula.source')" @change="setSource">
        <option value="" disabled>{{ $t('formula.source') }}</option>
        <option v-for="o in sources" :key="o.value" :value="o.value">{{ o.label }}</option>
      </select>
      <div v-if="draft.op === 'times' || draft.op === 'divide'" class="row">
        <input v-model="draft.factor" class="in num" type="text" inputmode="decimal" :placeholder="$t('formula.factor')" :disabled="!!draft.by" />
        <select v-model="draft.by" class="in grow" :aria-label="$t('formula.byColumn')">
          <option value="">{{ $t('formula.byNumber') }}</option>
          <option v-for="o in options" :key="o.value" :value="o.value">{{ o.label }}</option>
        </select>
      </div>
      <select v-if="draft.op === 'blank'" v-model="draft.blank" class="in" :aria-label="$t('formula.blankSource')">
        <option value="">{{ $t('formula.blankRowsOption', { rows: blankRows(dataset).map((r) => r + 1).join(', ') || '—' }) }}</option>
        <option v-for="o in options" :key="o.value" :value="o.value">{{ o.label }}</option>
      </select>
      <div v-if="draft.op === 'convert'" class="row">
        <input v-model="draft.from" class="in grow" type="text" :placeholder="$t('formula.from')" :aria-label="$t('formula.from')" />
        <span>→</span>
        <input v-model="draft.to" class="in grow" type="text" :placeholder="$t('formula.to')" :aria-label="$t('formula.to')" />
      </div>
      <select v-if="needsX(draft.op)" v-model="draft.x" class="in" :aria-label="$t('formula.xColumn')">
        <option value="" disabled>{{ $t('formula.xColumn') }}</option>
        <option v-for="o in options" :key="o.value" :value="o.value">{{ o.label }}</option>
      </select>
      <select v-if="draft.op === 'normalize'" v-model="draft.mode" class="in" :aria-label="$t('formula.normalizeMode')">
        <option v-for="m in NORMALIZE" :key="m" :value="m">{{ $t(`formula.normalizeOptions.${m}`) }}</option>
      </select>
      <template v-if="draft.op === 'backCalc'">
        <select v-model="draft.x" class="in" :aria-label="$t('formula.curveX')">
          <option value="" disabled>{{ $t('formula.curveX') }}</option>
          <option v-for="o in options" :key="o.value" :value="o.value">{{ o.label }}</option>
        </select>
        <select v-model="draft.y" class="in" :aria-label="$t('formula.curveY')">
          <option value="" disabled>{{ $t('formula.curveY') }}</option>
          <option v-for="o in options" :key="o.value" :value="o.value">{{ o.label }}</option>
        </select>
      </template>
      <label v-if="draft.op === 'convert' && needsMolarMass" class="inline">
        {{ $t('formula.molarMass') }}<input v-model="draft.molarMass" class="in num" type="text" inputmode="decimal" /> g/mol
      </label>
      <p v-if="problem" class="hint" :class="{ err: draft.op === 'expr' && parsed?.error }">{{ problem }}</p>
      <p v-else-if="preview.length" class="hint">{{ $t('formula.preview', { values: preview.join(' · ') }) }}</p>
      <div class="row">
        <button class="btn" @click="editing = false">{{ $t('dataset.cancel') }}</button>
        <button class="btn primary" :disabled="!built" @click="built && apply(built)">{{ $t('formula.apply') }}</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.formula { display: flex; flex-direction: column; gap: 8px; }
.title { font-size: 0.75rem; font-weight: 600; color: var(--text-2); }
.current, .suggest { display: flex; align-items: center; gap: 8px; padding: 8px 10px; border-radius: 8px; background: var(--accent-light); color: var(--accent-dark); font-size: 0.8125rem; }
.suggest { background: var(--warn-bg); color: var(--warn-text); }
.text { flex: 1; }
.fx { font-style: italic; font-weight: 700; }
.row { display: flex; align-items: center; gap: 8px; }
.form { display: flex; flex-direction: column; gap: 8px; }
.in { height: 32px; border: 1px solid var(--border-strong); border-radius: 8px; padding: 0 8px; font-size: 0.8125rem; color: var(--text); background: var(--surface); min-width: 0; }
.in:focus { outline: none; border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-ring); }
.in.num { width: 84px; }
.grow { flex: 1; }
.inline { display: flex; align-items: center; gap: 6px; font-size: 0.8125rem; color: var(--text-2); }
.btn { height: 30px; padding: 0 12px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); font-size: 0.8125rem; flex: none; }
.btn.primary { border: 0; background: var(--accent); color: var(--on-accent); font-weight: 600; }
.btn:disabled { opacity: .45; }
.link { border: 0; background: none; padding: 0; font-size: 0.8125rem; color: var(--accent-dark); text-decoration: underline; text-underline-offset: 2px; }
.link.danger { color: var(--danger-text); }
.hint { margin: 0; font-size: 0.75rem; color: var(--muted); }
.hint.err { color: var(--danger-text); }
.mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
.letters { display: flex; flex-wrap: wrap; gap: 4px; }
.chip { height: 26px; padding: 0 8px; border: 1px solid var(--border); border-radius: 999px; background: var(--surface); font-size: 0.75rem; color: var(--text-2); }
.chip b { color: var(--accent-dark); }
.chip:disabled { opacity: .4; }
</style>
