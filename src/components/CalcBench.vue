<script setup lang="ts">
import { computed, reactive } from 'vue'
import { useI18n } from 'vue-i18n'
import { type BenchTool, BUFFERS, CHAMBERS, type Chamber, SQUARES, type Square, UNITS, type Quantity, buffer, cellCount, convert, molarMass, primerInfo, rfValues, standardSeries } from '../calc/bench'
import { VOLUME_UNITS } from '../calc/helpers'
import { type Dataset, newColumn, newId, parseNumber } from '../data/dataset'
import { significant } from '../format'
import { store } from '../store'
import { newTable } from '../tables/table'

/** De rekenhulpen van v0.42.0 (ADR 0034); het venster zelf staat in CalcDialog. */
defineProps<{ tool: BenchTool }>()
const emit = defineEmits<{ close: [] }>()
const { t, locale } = useI18n()

const num = (s: string) => (s.trim() ? parseNumber(s) : null)
const list = (s: string) => s.split(/[;\s]+/).map((x) => parseNumber(x)).filter((x): x is number => x !== null)
const SUP: Record<string, string> = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' }
function show(v: number | null | undefined, digits = 4) {
  if (v === null || v === undefined || !Number.isFinite(v)) return '–'
  const a = Math.abs(v)
  if (a !== 0 && (a >= 1e5 || a < 1e-4)) {
    const e = Math.floor(Math.log10(a))
    return `${significant(v / 10 ** e, digits, locale.value)} × 10${String(e).replace(/./g, (c) => SUP[c] ?? c)}`
  }
  return significant(v, digits, locale.value).replace(/^-/, '−')
}
const fixed = (v: number | null, d = 1) => (v === null ? '–' : v.toFixed(d).replace('.', locale.value === 'en' ? '.' : ',').replace(/^-/, '−'))

// Standaardreeks uit één stock
const std = reactive({ stock: '2000', targets: '0; 100; 200; 300; 400; 500; 600; 700; 800; 900; 1000', volume: '1000', cUnit: 'µg/mL', vUnit: 'µL' })
const stdOut = computed(() => standardSeries(num(std.stock) ?? NaN, list(std.targets), num(std.volume) ?? NaN))
function stdToProject() {
  const r = stdOut.value
  const p = store.current.value
  if (!r || !p) return
  const dec = (v: number | null) => (v === null ? '' : String(Math.round(v * 1000) / 1000).replace('.', locale.value === 'en' ? '.' : ','))
  const cols = [newColumn(t('calc.standards.conc'), std.cUnit), newColumn(t('calc.standards.stockCol'), std.vUnit), newColumn(t('calc.standards.diluentCol'), std.vUnit)]
  const ds: Dataset = { id: newId(), name: t('calc.standards.datasetName'), columns: cols, groups: [], rows: r.tubes.map((x) => [dec(x.conc), dec(x.stock), dec(x.diluent)]) }
  p.datasets.push(ds)
  const table = { ...newTable(ds, 'data', t('table.defaultName', { n: (p.tables?.length ?? 0) + 1 })), total: true, caption: t('calc.standards.caption', { stock: std.stock, u: std.cUnit }) }
  ;(p.tables ??= []).push(table)
  ds.currentOutput = table.id
  p.currentDatasetId = ds.id
  p.currentFigureId = null
  emit('close')
}

// Telkamer
const cells = reactive({ chamber: 'neubauer' as Chamber, square: 'large' as Square, counts: '', dead: '', dilution: '2', needed: '' })
const cellsOut = computed(() => cellCount({ chamber: cells.chamber, square: cells.square, counts: list(cells.counts), dead: list(cells.dead), dilution: num(cells.dilution) ?? NaN }))
const neededMl = computed(() => {
  const n = num(cells.needed)
  return n && cellsOut.value && cellsOut.value.perMl > 0 ? n / cellsOut.value.perMl : null
})

// Primer
const primer = reactive({ seq: '', sodium: '50', conc: '250' })
const primerOut = computed(() => primerInfo(primer.seq, { sodium: num(primer.sodium) ?? 50, primer: num(primer.conc) ?? 250 }))

// Molaire massa
const molar = reactive({ formula: 'C6H12O6' })
const molarOut = computed(() => molarMass(molar.formula))
const composition = computed(() => {
  const r = molarOut.value
  if ('error' in r) return []
  return Object.entries(r.atoms).map(([el, n]) => ({ el, n, share: (n * ((molarMass(el) as { mass: number }).mass) * 100) / r.mass }))
})

// Buffer
const buf = reactive({ id: 'phosphate', pka: '', ph: '7,4', total: '0,1', volume: '1', acidStock: '', baseStock: '', acidMass: '', baseMass: '' })
const pka = computed(() => num(buf.pka) ?? BUFFERS.find((b) => b.id === buf.id)?.pka ?? NaN)
const bufOut = computed(() => buffer({ pka: pka.value, ph: num(buf.ph) ?? NaN, total: num(buf.total) ?? NaN, volume: num(buf.volume) ?? NaN, acidStock: num(buf.acidStock), baseStock: num(buf.baseStock), acidMass: num(buf.acidMass), baseMass: num(buf.baseMass) }))

// Rf
const rf = reactive({ front: '', spots: '', refs: '' })
const rfRefs = computed(() =>
  rf.refs
    .split(/[;\n]/)
    .map((x) => x.trim().match(/^(.*?)[\s:=]+([\d.,]+)$/))
    .flatMap((m) => (m && parseNumber(m[2]!) !== null ? [{ name: m[1]!.trim(), rf: parseNumber(m[2]!)! }] : [])),
)
const rfOut = computed(() => rfValues(num(rf.front) ?? NaN, list(rf.spots), rfRefs.value))

// Omrekenen
const conv = reactive({ q: 'temperature' as Quantity, value: '37', from: '°C' })
function setQuantity(q: Quantity) {
  conv.q = q
  conv.from = Object.keys(UNITS[q])[0]!
}
const convOut = computed(() => {
  const v = num(conv.value)
  if (v === null) return []
  return Object.keys(UNITS[conv.q]).filter((u) => u !== conv.from).map((u) => ({ unit: u, value: convert(conv.q, v, conv.from, u) }))
})
</script>

<template>
  <section v-if="tool === 'standards'" class="pane">
    <p class="hint">{{ $t('calc.standards.hint') }}</p>
    <div class="grid4">
      <label class="fl">{{ $t('calc.standards.stock') }}<input v-model="std.stock" class="in" inputmode="decimal" /></label>
      <label class="fl">{{ $t('calc.concUnit') }}<input v-model="std.cUnit" class="in" /></label>
      <label class="fl">{{ $t('calc.standards.volume') }}<input v-model="std.volume" class="in" inputmode="decimal" /></label>
      <label class="fl">{{ $t('calc.volUnit') }}<select v-model="std.vUnit" class="in"><option v-for="u in VOLUME_UNITS" :key="u">{{ u }}</option></select></label>
    </div>
    <label class="fl">{{ $t('calc.standards.targets') }}<input v-model="std.targets" class="in" /></label>
    <div v-if="stdOut" class="out" role="status">
      <table class="t">
        <thead><tr><th>{{ $t('calc.serial.tube') }}</th><th class="n">{{ $t('calc.standards.conc') }} ({{ std.cUnit }})</th><th class="n">{{ $t('calc.standards.stockCol') }} ({{ std.vUnit }})</th><th class="n">{{ $t('calc.standards.diluentCol') }} ({{ std.vUnit }})</th></tr></thead>
        <tbody>
          <tr v-for="(x, i) in stdOut.tubes" :key="i"><td>{{ i + 1 }}</td><td class="n">{{ show(x.conc) }}</td><td class="n">{{ show(x.stock) }}</td><td class="n">{{ show(x.diluent) }}</td></tr>
        </tbody>
      </table>
      <p>{{ $t('calc.standards.total', { s: show(stdOut.stockTotal), d: show(stdOut.diluentTotal), u: std.vUnit }) }}</p>
      <p v-if="stdOut.tubes.some((x) => x.stock === null)" class="warn">{{ $t('calc.standards.tooHigh') }}</p>
      <p v-if="stdOut.tubes.some((x) => x.stock !== null && x.stock > 0 && x.stock < (std.vUnit === 'µL' ? 2 : 0.002))" class="warn">{{ $t('calc.standards.small') }}</p>
    </div>
    <button class="btn-primary" :disabled="!stdOut || !store.current.value" @click="stdToProject">{{ $t('calc.standards.toTable') }}</button>
  </section>

  <section v-else-if="tool === 'cells'" class="pane">
    <p class="hint">{{ $t('calc.cells.hint') }}</p>
    <div class="grid4">
      <label class="fl">{{ $t('calc.cells.chamber') }}<select v-model="cells.chamber" class="in"><option v-for="c in Object.keys(CHAMBERS)" :key="c" :value="c">{{ $t(`calc.cells.chambers.${c}`) }}</option></select></label>
      <label class="fl">{{ $t('calc.cells.square') }}<select v-model="cells.square" class="in"><option v-for="s in Object.keys(SQUARES)" :key="s" :value="s">{{ $t(`calc.cells.squares.${s}`) }}</option></select></label>
      <label class="fl">{{ $t('calc.cells.dilution') }}<input v-model="cells.dilution" class="in" inputmode="decimal" /></label>
      <label class="fl">{{ $t('calc.cells.needed') }}<input v-model="cells.needed" class="in" inputmode="decimal" :placeholder="$t('calc.optional')" /></label>
    </div>
    <label class="fl">{{ $t('calc.cells.counts') }}<input v-model="cells.counts" class="in" placeholder="48; 52; 50; 50" /></label>
    <label class="fl">{{ $t('calc.cells.dead') }}<input v-model="cells.dead" class="in" :placeholder="$t('calc.optional')" /></label>
    <div v-if="cellsOut" class="out" role="status">
      <p><b>{{ $t('calc.cells.result', { c: show(cellsOut.perMl, 3) }) }}</b></p>
      <p>{{ $t('calc.cells.how', { mean: show(cellsOut.mean), f: show(cellsOut.factor), d: cells.dilution }) }}</p>
      <p v-if="cellsOut.viability !== null">{{ $t('calc.cells.viability', { v: fixed(cellsOut.viability) }) }}</p>
      <p v-if="neededMl !== null">{{ $t('calc.cells.take', { ml: show(neededMl, 3), ul: show(neededMl * 1000, 3) }) }}</p>
      <p v-if="cellsOut.fewCounted" class="warn">{{ $t('calc.cells.few', { n: cellsOut.total }) }}</p>
    </div>
  </section>

  <section v-else-if="tool === 'primer'" class="pane">
    <p class="hint">{{ $t('calc.primer.hint') }}</p>
    <label class="fl">{{ $t('calc.primer.seq') }}<input v-model="primer.seq" class="in mono" spellcheck="false" placeholder="5'-AGCGTACGATCGATCGATCG-3'" /></label>
    <div class="grid4">
      <label class="fl">{{ $t('calc.primer.sodium') }}<input v-model="primer.sodium" class="in" inputmode="decimal" /></label>
      <label class="fl">{{ $t('calc.primer.conc') }}<input v-model="primer.conc" class="in" inputmode="decimal" /></label>
    </div>
    <template v-if="primerOut">
      <p v-if="!primerOut.ok" class="warn">{{ $t('calc.primer.bad', { x: primerOut.bad.join(', ') }) }}</p>
      <div v-else class="out" role="status">
        <p><b>{{ $t('calc.primer.nn', { t: fixed(primerOut.nn) }) }}</b></p>
        <p>{{ $t('calc.primer.summary', { n: primerOut.length, gc: fixed(primerOut.gc) }) }}</p>
        <p>{{ $t('calc.primer.wallace', { t: fixed(primerOut.wallace, 0) }) }} · {{ $t('calc.primer.basic', { t: fixed(primerOut.basic) }) }}</p>
        <p>{{ $t('calc.primer.mw', { m: show(primerOut.mw, 5) }) }}</p>
        <p class="mono">{{ $t('calc.primer.reverse') }}: 5'-{{ primerOut.reverse }}-3'</p>
        <p v-if="primerOut.gc < 40 || primerOut.gc > 60" class="warn">{{ $t('calc.primer.gcRange') }}</p>
        <p v-if="!primerOut.gcClamp" class="hint">{{ $t('calc.primer.clamp') }}</p>
      </div>
    </template>
    <p class="hint">{{ $t('calc.primer.explain') }}</p>
  </section>

  <section v-else-if="tool === 'molar'" class="pane">
    <p class="hint">{{ $t('calc.molar.hint') }}</p>
    <label class="fl">{{ $t('calc.molar.formula') }}<input v-model="molar.formula" class="in mono" spellcheck="false" /></label>
    <div v-if="'mass' in molarOut" class="out" role="status">
      <p><b>M = {{ show(molarOut.mass, 6) }} g/mol</b></p>
      <table class="t">
        <thead><tr><th>{{ $t('calc.molar.element') }}</th><th class="n">{{ $t('calc.molar.count') }}</th><th class="n">{{ $t('calc.molar.share') }}</th></tr></thead>
        <tbody><tr v-for="c in composition" :key="c.el"><td>{{ c.el }}</td><td class="n">{{ show(c.n) }}</td><td class="n">{{ fixed(c.share, 2) }} %</td></tr></tbody>
      </table>
    </div>
    <p v-else-if="molarOut.error" class="warn">{{ $t('calc.molar.unknown', { x: molarOut.error }) }}</p>
  </section>

  <section v-else-if="tool === 'buffer'" class="pane">
    <p class="hint">{{ $t('calc.buffer.hint') }}</p>
    <div class="grid4">
      <label class="fl">{{ $t('calc.buffer.kind') }}<select v-model="buf.id" class="in"><option v-for="b in BUFFERS" :key="b.id" :value="b.id">{{ $t(`calc.buffer.names.${b.id}`) }} ({{ fixed(b.pka, 2) }})</option></select></label>
      <label class="fl">{{ $t('calc.buffer.pka') }}<input v-model="buf.pka" class="in" inputmode="decimal" :placeholder="fixed(BUFFERS.find((b) => b.id === buf.id)?.pka ?? null, 2)" /></label>
      <label class="fl">pH<input v-model="buf.ph" class="in" inputmode="decimal" /></label>
      <label class="fl">{{ $t('calc.buffer.total') }}<input v-model="buf.total" class="in" inputmode="decimal" /></label>
      <label class="fl">{{ $t('calc.buffer.volume') }}<input v-model="buf.volume" class="in" inputmode="decimal" /></label>
      <label class="fl">{{ $t('calc.buffer.acidStock') }}<input v-model="buf.acidStock" class="in" inputmode="decimal" :placeholder="$t('calc.optional')" /></label>
      <label class="fl">{{ $t('calc.buffer.baseStock') }}<input v-model="buf.baseStock" class="in" inputmode="decimal" :placeholder="$t('calc.optional')" /></label>
      <label class="fl">{{ $t('calc.buffer.acidMass') }}<input v-model="buf.acidMass" class="in" inputmode="decimal" :placeholder="$t('calc.optional')" /></label>
      <label class="fl">{{ $t('calc.buffer.baseMass') }}<input v-model="buf.baseMass" class="in" inputmode="decimal" :placeholder="$t('calc.optional')" /></label>
    </div>
    <div v-if="bufOut" class="out" role="status">
      <p><b>{{ $t('calc.buffer.ratio', { r: show(bufOut.ratio) }) }}</b></p>
      <p>{{ $t('calc.buffer.conc', { a: show(bufOut.acid), b: show(bufOut.base) }) }}</p>
      <p v-if="bufOut.acidVolume !== null && bufOut.baseVolume !== null">{{ $t('calc.buffer.volumes', { a: show(bufOut.acidVolume * 1000), b: show(bufOut.baseVolume * 1000), w: show((bufOut.water ?? 0) * 1000) }) }}</p>
      <p v-if="bufOut.acidGrams !== null || bufOut.baseGrams !== null">{{ $t('calc.buffer.grams', { a: show(bufOut.acidGrams), b: show(bufOut.baseGrams) }) }}</p>
      <p v-if="bufOut.weak" class="warn">{{ $t('calc.buffer.weak') }}</p>
      <p v-if="bufOut.water !== null && bufOut.water < 0" class="warn">{{ $t('calc.buffer.tooDilute') }}</p>
    </div>
    <p class="hint">{{ $t('calc.buffer.explain') }}</p>
  </section>

  <section v-else-if="tool === 'rf'" class="pane">
    <p class="hint">{{ $t('calc.rf.hint') }}</p>
    <div class="grid4">
      <label class="fl">{{ $t('calc.rf.front') }}<input v-model="rf.front" class="in" inputmode="decimal" /></label>
    </div>
    <label class="fl">{{ $t('calc.rf.spots') }}<input v-model="rf.spots" class="in" placeholder="3,2; 6,0" /></label>
    <label class="fl">{{ $t('calc.rf.refs') }}<input v-model="rf.refs" class="in" :placeholder="$t('calc.rf.refsExample')" /></label>
    <div v-if="rfOut && rfOut.length" class="out" role="status">
      <table class="t">
        <thead><tr><th>{{ $t('calc.rf.spot') }}</th><th class="n">{{ $t('calc.rf.distance') }}</th><th class="n">Rf</th><th>{{ $t('calc.rf.match') }}</th></tr></thead>
        <tbody>
          <tr v-for="(s, i) in rfOut" :key="i"><td>{{ i + 1 }}</td><td class="n">{{ show(s.distance) }}</td><td class="n">{{ fixed(s.rf, 2) }}</td><td>{{ s.ok ? (s.match ?? '–') : $t('calc.rf.beyond') }}</td></tr>
        </tbody>
      </table>
    </div>
    <p class="hint">{{ $t('calc.rf.explain') }}</p>
  </section>

  <section v-else class="pane">
    <div class="row">
      <button v-for="q in Object.keys(UNITS) as Quantity[]" :key="q" class="chip" :class="{ on: conv.q === q }" @click="setQuantity(q)">{{ $t(`calc.convert.${q}`) }}</button>
    </div>
    <div class="grid4">
      <label class="fl">{{ $t('calc.convert.value') }}<input v-model="conv.value" class="in" inputmode="decimal" /></label>
      <label class="fl">{{ $t('calc.convert.from') }}<select v-model="conv.from" class="in"><option v-for="u in Object.keys(UNITS[conv.q])" :key="u">{{ u }}</option></select></label>
    </div>
    <div v-if="convOut.length" class="out" role="status">
      <table class="t">
        <tbody><tr v-for="x in convOut" :key="x.unit"><td class="n">{{ x.value === null ? $t('calc.convert.impossible') : show(x.value, 6) }}</td><td>{{ x.unit }}</td></tr></tbody>
      </table>
    </div>
    <p class="hint">{{ $t('calc.convert.explain') }}</p>
  </section>
</template>

<style scoped>
.pane { display: flex; flex-direction: column; gap: 10px; }
.hint { margin: 0; font-size: 0.8125rem; line-height: 1.5; color: var(--muted); }
.warn { margin: 0; font-size: 0.8125rem; color: var(--warn-text); }
.grid4 { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 10px; }
.fl { display: flex; flex-direction: column; gap: 4px; font-size: 0.75rem; font-weight: 600; color: var(--text-2); }
.in { height: 34px; border: 1px solid var(--border-strong); border-radius: 8px; padding: 0 8px; font-size: 0.8125rem; font-weight: 400; color: var(--text); background: var(--surface); min-width: 0; width: 100%; box-sizing: border-box; }
.in:focus { outline: none; border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-ring); }
.mono { font-family: ui-monospace, Consolas, monospace; letter-spacing: .02em; }
.out { padding: 10px 14px; border-radius: 10px; background: var(--accent-light); color: var(--accent-dark); font-size: 0.875rem; display: flex; flex-direction: column; gap: 4px; }
.out p { margin: 0; }
.out .warn { color: var(--warn-text); }
.t { border-collapse: collapse; font-size: 0.8125rem; font-variant-numeric: tabular-nums; }
.t th, .t td { padding: 4px 8px; border-bottom: 1px solid var(--accent-ring); text-align: left; }
.t .n { text-align: right; white-space: nowrap; }
.row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.chip { height: 30px; padding: 0 12px; border-radius: 999px; border: 1px solid var(--border-strong); background: var(--surface); font-size: 0.8125rem; }
.chip.on { border-color: var(--accent); background: var(--accent-light); font-weight: 600; }
.btn-primary { align-self: flex-start; height: 38px; font-size: 0.8125rem; }
.btn-primary:disabled { opacity: .5; }
</style>
