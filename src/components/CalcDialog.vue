<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { CONC_UNITS, MIX_PRESETS, type MixComponent, VOLUME_UNITS, masterMix, reactionYield, recovery, relativeError, serialDilution, solutionMass, solveBeerLambert, solveDilution } from '../calc/helpers'
import { type Dataset, newColumn, newId, parseNumber } from '../data/dataset'
import { BENCH_TOOLS, type BenchTool } from '../calc/bench'
import CalcBench from './CalcBench.vue'
import { significant } from '../format'
import { type PowerDesign, effectSize, power, sampleSize } from '../stats/effect'
import { store } from '../store'
import { newTable } from '../tables/table'

const emit = defineEmits<{ close: [] }>()
const { t, locale } = useI18n()

type Tool = 'dilution' | 'serial' | 'solution' | 'beer' | 'yield' | 'error' | 'mix' | 'power' | BenchTool
const TOOLS: Tool[] = ['dilution', 'serial', 'standards', 'solution', 'molar', 'buffer', 'beer', 'activity', 'cells', 'mix', 'primer', 'rf', 'convert', 'yield', 'purification', 'error', 'power']
const isBench = (x: Tool): x is BenchTool => (BENCH_TOOLS as readonly string[]).includes(x)
const tool = ref<Tool>('dilution')

const num = (s: string) => (s.trim() ? parseNumber(s) : null)
const SUP: Record<string, string> = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' }
/** Significante cijfers; heel grote of kleine getallen als macht van tien (1,5 × 10⁸). */
function show(v: number | null | undefined, digits = 4) {
  if (v === null || v === undefined || !Number.isFinite(v)) return '–'
  const a = Math.abs(v)
  if (a !== 0 && (a >= 1e5 || a < 1e-4)) {
    const e = Math.floor(Math.log10(a))
    const m = v / 10 ** e
    return `${significant(m, digits, locale.value)} × 10${String(e).replace(/./g, (c) => SUP[c] ?? c)}`
  }
  return significant(v, digits, locale.value)
}

// C1V1 = C2V2: laat één veld leeg.
const dil = reactive({ c1: '', v1: '', c2: '', v2: '', cUnit: 'mg/mL', vUnit: 'mL' })
const dilOut = computed(() => solveDilution({ c1: num(dil.c1), v1: num(dil.v1), c2: num(dil.c2), v2: num(dil.v2) }))
const dilEmpty = computed(() => (['c1', 'v1', 'c2', 'v2'] as const).filter((k) => !dil[k].trim()))

const ser = reactive({ stock: '', factor: '10', steps: '6', volume: '1', cUnit: 'kve/mL', vUnit: 'mL' })
const serOut = computed(() => serialDilution(num(ser.stock) ?? NaN, num(ser.factor) ?? NaN, num(ser.steps) ?? NaN, num(ser.volume) ?? NaN))

const sol = reactive({ conc: '', unit: 'M', volume: '', vUnit: 'mL', molar: '', purity: '100' })
const solOut = computed(() => solutionMass(num(sol.conc) ?? NaN, sol.unit, num(sol.volume) ?? NaN, sol.vUnit, num(sol.molar), num(sol.purity) ?? 100))
const needsMolar = computed(() => /mol|^[µnm]?M$/.test(sol.unit))

const beer = reactive({ a: '', epsilon: '', l: '1', c: '', cUnit: 'µmol/L', dilution: '1' })
const C_FACTOR: Record<string, number> = { 'mol/L': 1, 'mmol/L': 1e-3, 'µmol/L': 1e-6, 'nmol/L': 1e-9 }
const beerOut = computed(() => {
  const c = num(beer.c)
  const r = solveBeerLambert({ a: num(beer.a), epsilon: num(beer.epsilon), l: num(beer.l), c: c === null ? null : c * C_FACTOR[beer.cUnit]! })
  if (!r) return null
  return { ...r, cShown: r.c! / C_FACTOR[beer.cUnit]!, original: (r.c! / C_FACTOR[beer.cUnit]!) * (num(beer.dilution) ?? 1) }
})

const yld = reactive({ mass: '', mr: '', ratio: '1', mp: '', actual: '', found: '', added: '', background: '0' })
const yldOut = computed(() => reactionYield(num(yld.mass) ?? NaN, num(yld.mr) ?? NaN, num(yld.ratio) ?? NaN, num(yld.mp) ?? NaN, num(yld.actual) ?? NaN))
const recOut = computed(() => recovery(num(yld.found) ?? NaN, num(yld.added) ?? NaN, num(yld.background) ?? 0))

const err = reactive({ measured: '', reference: '' })
const errOut = computed(() => relativeError(num(err.measured) ?? NaN, num(err.reference) ?? NaN))

// Reactiemix
const mix = reactive({ total: '25', samples: '8', extra: '10', extraPercent: true, components: [] as (Omit<MixComponent, 'volume'> & { volume: string; separate: boolean })[] })
function preset(id: keyof typeof MIX_PRESETS) {
  const p = MIX_PRESETS[id]
  const dec = (v: number | null) => (v === null ? '' : String(v).replace('.', locale.value === 'en' ? '.' : ','))
  mix.total = dec(p.total)
  mix.components = p.components.map((c) => ({ ...c, volume: dec(c.volume), separate: p.separate.includes(c.name) }))
}
preset('pcr')
const mixOut = computed(() =>
  masterMix({
    total: num(mix.total) ?? NaN,
    samples: num(mix.samples) ?? NaN,
    extra: num(mix.extra) ?? 0,
    extraPercent: mix.extraPercent,
    components: mix.components.map((c) => ({ name: c.name, stock: c.stock, final: c.final, volume: num(c.volume) })),
    separate: mix.components.filter((c) => c.separate).map((c) => c.name),
  }),
)
const fillCount = computed(() => mix.components.filter((c) => !c.volume.trim()).length)
/** Voor de tabel: tot op 0,001 µL, zonder nullen achteraan, zodat de totaalrij klopt. */
const exact = (v: number | null) => (v === null ? '' : String(Math.round(v * 1000) / 1000).replace('.', locale.value === 'en' ? '.' : ','))
const fix = (v: number | null) => (v === null ? '' : v.toFixed(Math.abs(v) < 10 ? 2 : 1).replace('.', locale.value === 'en' ? '.' : ','))

/** De mix als dataset met een tabel in de Practicum-stijl, met totaalrij. */
function mixToProject() {
  const r = mixOut.value
  const p = store.current.value
  if (!r || !p) return
  const cols = [newColumn(t('calc.mix.component'), '', 'text'), newColumn(t('calc.mix.stock'), '', 'text'), newColumn(t('calc.mix.final'), '', 'text'), newColumn(t('calc.mix.perReaction'), 'µL'), newColumn(t('calc.mix.forMix', { n: show(r.reactions, 3) }), 'µL')]
  const ds: Dataset = { id: newId(), name: t('calc.mix.datasetName'), columns: cols, groups: [], rows: r.rows.map((x) => [x.name, x.stock, x.final, exact(x.per), exact(x.mix)]) }
  p.datasets.push(ds)
  const table = { ...newTable(ds, 'data', t('table.defaultName', { n: (p.tables?.length ?? 0) + 1 })), total: true, caption: t('calc.mix.caption', { n: num(mix.samples) ?? 0 }) }
  ;(p.tables ??= []).push(table)
  ds.currentOutput = table.id
  p.currentDatasetId = ds.id
  p.currentFigureId = null
  emit('close')
}

// Power en steekproefgrootte (v0.29.0)
const pw = reactive({ design: 'two' as PowerDesign, es: '0,8', diff: '', sd: '', alpha: '0,05', target: '0,8', n: '' })
/** d uit het verwachte verschil en de SD, als die zijn ingevuld. */
const esValue = computed(() => {
  const d = num(pw.diff)
  const sd = num(pw.sd)
  if (pw.design !== 'correlation' && d !== null && sd !== null && sd > 0) return Math.abs(d) / sd
  return num(pw.es)
})
const pwOut = computed(() => {
  const es = esValue.value
  const alpha = num(pw.alpha) ?? 0.05
  if (es === null || es === 0) return null
  const n = sampleSize(pw.design, es, num(pw.target) ?? 0.8, alpha)
  const given = num(pw.n)
  return { n, size: effectSize(pw.design === 'correlation' ? 'r' : 'd', es), es, power: given !== null ? power(pw.design, es, given, alpha) : null }
})

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') emit('close')
}
const root = ref<HTMLElement>()
onMounted(() => {
  document.addEventListener('keydown', onKey)
  root.value?.querySelector<HTMLElement>('[role=tab][aria-selected=true]')?.focus()
})
onBeforeUnmount(() => document.removeEventListener('keydown', onKey))
</script>

<template>
  <div class="back" @click.self="emit('close')">
    <div ref="root" class="dlg" role="dialog" aria-modal="true" aria-labelledby="calc-title">
      <div class="top">
        <h2 id="calc-title">{{ $t('calc.title') }}</h2>
        <button class="x" :aria-label="$t('grid.close')" @click="emit('close')">✕</button>
      </div>
      <div class="tabs" role="tablist" :aria-label="$t('calc.title')">
        <button v-for="x in TOOLS" :key="x" role="tab" class="tab" :aria-selected="tool === x" @click="tool = x">{{ $t(`calc.tools.${x}`) }}</button>
      </div>

      <CalcBench v-if="isBench(tool)" :tool="tool" @close="emit('close')" />
      <section v-else-if="tool === 'dilution'" class="pane">
        <p class="hint">{{ $t('calc.dilution.hint') }}</p>
        <div class="grid4">
          <label class="fl">C₁<input v-model="dil.c1" class="in" inputmode="decimal" /></label>
          <label class="fl">V₁<input v-model="dil.v1" class="in" inputmode="decimal" /></label>
          <label class="fl">C₂<input v-model="dil.c2" class="in" inputmode="decimal" /></label>
          <label class="fl">V₂<input v-model="dil.v2" class="in" inputmode="decimal" /></label>
          <label class="fl">{{ $t('calc.concUnit') }}<input v-model="dil.cUnit" class="in" /></label>
          <label class="fl">{{ $t('calc.volUnit') }}<select v-model="dil.vUnit" class="in"><option v-for="u in VOLUME_UNITS" :key="u">{{ u }}</option></select></label>
        </div>
        <p v-if="dilEmpty.length !== 1" class="warn">{{ $t('calc.leaveOne') }}</p>
        <div v-else-if="dilOut" class="out" role="status">
          <p><b>{{ $t('calc.dilution.take', { v1: show(dilOut.v1), u: dil.vUnit, c1: show(dilOut.c1), cu: dil.cUnit }) }}</b></p>
          <p>{{ $t('calc.dilution.add', { s: show(dilOut.solvent), u: dil.vUnit, v2: show(dilOut.v2), c2: show(dilOut.c2), cu: dil.cUnit }) }}</p>
          <p class="hint">{{ $t('calc.dilution.factor', { f: show(dilOut.factor) }) }}</p>
        </div>
        <p v-else class="warn">{{ $t('calc.dilution.impossible') }}</p>
      </section>

      <section v-else-if="tool === 'serial'" class="pane">
        <p class="hint">{{ $t('calc.serial.hint') }}</p>
        <div class="grid4">
          <label class="fl">{{ $t('calc.serial.stock') }}<input v-model="ser.stock" class="in" inputmode="decimal" placeholder="1e8" /></label>
          <label class="fl">{{ $t('calc.concUnit') }}<input v-model="ser.cUnit" class="in" /></label>
          <label class="fl">{{ $t('calc.serial.factor') }}<input v-model="ser.factor" class="in" inputmode="decimal" /></label>
          <label class="fl">{{ $t('calc.serial.steps') }}<input v-model="ser.steps" class="in" inputmode="numeric" /></label>
          <label class="fl">{{ $t('calc.serial.volume') }}<input v-model="ser.volume" class="in" inputmode="decimal" /></label>
          <label class="fl">{{ $t('calc.volUnit') }}<select v-model="ser.vUnit" class="in"><option v-for="u in VOLUME_UNITS" :key="u">{{ u }}</option></select></label>
        </div>
        <div v-if="serOut" class="out" role="status">
          <p><b>{{ $t('calc.serial.each', { t: show(serOut.transfer), d: show(serOut.diluent), u: ser.vUnit }) }}</b></p>
          <table class="t">
            <thead><tr><th>{{ $t('calc.serial.tube') }}</th><th>{{ $t('calc.serial.dilution') }}</th><th>{{ $t('calc.serial.conc') }} ({{ ser.cUnit }})</th></tr></thead>
            <tbody><tr v-for="x in serOut.tubes" :key="x.tube"><td>{{ x.tube === 0 ? $t('calc.serial.stockTube') : x.tube }}</td><td>1 : {{ show(x.dilution, 6) }}</td><td>{{ show(x.conc) }}</td></tr></tbody>
          </table>
        </div>
      </section>

      <section v-else-if="tool === 'solution'" class="pane">
        <p class="hint">{{ $t('calc.solution.hint') }}</p>
        <div class="grid4">
          <label class="fl">{{ $t('calc.solution.conc') }}<input v-model="sol.conc" class="in" inputmode="decimal" /></label>
          <label class="fl">{{ $t('calc.concUnit') }}<select v-model="sol.unit" class="in"><option v-for="u in CONC_UNITS" :key="u" :value="u">{{ u === '%' ? $t('calc.solution.percent') : u }}</option></select></label>
          <label class="fl">{{ $t('calc.solution.volume') }}<input v-model="sol.volume" class="in" inputmode="decimal" /></label>
          <label class="fl">{{ $t('calc.volUnit') }}<select v-model="sol.vUnit" class="in"><option v-for="u in VOLUME_UNITS" :key="u">{{ u }}</option></select></label>
          <label class="fl">{{ $t('calc.solution.molar') }}<input v-model="sol.molar" class="in" inputmode="decimal" :placeholder="needsMolar ? $t('calc.needed') : $t('calc.optional')" /></label>
          <label class="fl">{{ $t('calc.solution.purity') }}<input v-model="sol.purity" class="in" inputmode="decimal" /></label>
        </div>
        <div v-if="solOut" class="out" role="status">
          <p><b>{{ $t('calc.solution.weigh', { g: show(solOut.grams), mg: show(solOut.mg) }) }}</b></p>
          <p class="hint">{{ $t('calc.solution.fill', { v: sol.volume, u: sol.vUnit }) }}<template v-if="solOut.mol !== null">{{ ' ' }}{{ $t('calc.solution.mol', { mol: show(solOut.mol) }) }}</template></p>
        </div>
        <p v-else-if="needsMolar && !sol.molar.trim() && sol.conc.trim()" class="warn">{{ $t('calc.solution.needMolar') }}</p>
      </section>

      <section v-else-if="tool === 'beer'" class="pane">
        <p class="hint">{{ $t('calc.beer.hint') }}</p>
        <div class="grid4">
          <label class="fl">A<input v-model="beer.a" class="in" inputmode="decimal" /></label>
          <label class="fl">ε (L·mol⁻¹·cm⁻¹)<input v-model="beer.epsilon" class="in" inputmode="decimal" /></label>
          <label class="fl">l (cm)<input v-model="beer.l" class="in" inputmode="decimal" /></label>
          <label class="fl">c<input v-model="beer.c" class="in" inputmode="decimal" /></label>
          <label class="fl">{{ $t('calc.concUnit') }}<select v-model="beer.cUnit" class="in"><option v-for="u in Object.keys(C_FACTOR)" :key="u">{{ u }}</option></select></label>
          <label class="fl">{{ $t('calc.beer.dilution') }}<input v-model="beer.dilution" class="in" inputmode="decimal" /></label>
        </div>
        <div v-if="beerOut" class="out" role="status">
          <p><b>A = {{ show(beerOut.a) }} · ε = {{ show(beerOut.epsilon) }} · l = {{ show(beerOut.l) }} cm · c = {{ show(beerOut.cShown) }} {{ beer.cUnit }}</b></p>
          <p v-if="(num(beer.dilution) ?? 1) !== 1">{{ $t('calc.beer.original', { c: show(beerOut.original), u: beer.cUnit }) }}</p>
          <p v-if="(beerOut.a ?? 0) > 1.5" class="warn">{{ $t('calc.beer.high') }}</p>
        </div>
        <p v-else class="warn">{{ $t('calc.leaveOne') }}</p>
      </section>

      <section v-else-if="tool === 'yield'" class="pane">
        <h3>{{ $t('calc.yield.title') }}</h3>
        <p class="hint">{{ $t('calc.yield.hint') }}</p>
        <div class="grid4">
          <label class="fl">{{ $t('calc.yield.mass') }}<input v-model="yld.mass" class="in" inputmode="decimal" /></label>
          <label class="fl">{{ $t('calc.yield.mr') }}<input v-model="yld.mr" class="in" inputmode="decimal" /></label>
          <label class="fl">{{ $t('calc.yield.ratio') }}<input v-model="yld.ratio" class="in" inputmode="decimal" /></label>
          <label class="fl">{{ $t('calc.yield.mp') }}<input v-model="yld.mp" class="in" inputmode="decimal" /></label>
          <label class="fl">{{ $t('calc.yield.actual') }}<input v-model="yld.actual" class="in" inputmode="decimal" /></label>
        </div>
        <div v-if="yldOut" class="out" role="status">
          <p><b>{{ $t('calc.yield.result', { th: show(yldOut.theoretical), p: show(yldOut.percent, 3) }) }}</b></p>
        </div>
        <h3>{{ $t('calc.recovery.title') }}</h3>
        <p class="hint">{{ $t('calc.recovery.hint') }}</p>
        <div class="grid4">
          <label class="fl">{{ $t('calc.recovery.found') }}<input v-model="yld.found" class="in" inputmode="decimal" /></label>
          <label class="fl">{{ $t('calc.recovery.added') }}<input v-model="yld.added" class="in" inputmode="decimal" /></label>
          <label class="fl">{{ $t('calc.recovery.background') }}<input v-model="yld.background" class="in" inputmode="decimal" /></label>
        </div>
        <div v-if="recOut !== null && yld.found.trim()" class="out" role="status"><p><b>{{ $t('calc.recovery.result', { p: show(recOut, 3) }) }}</b></p></div>
      </section>

      <section v-else-if="tool === 'error'" class="pane">
        <p class="hint">{{ $t('calc.error.hint') }}</p>
        <div class="grid4">
          <label class="fl">{{ $t('calc.error.measured') }}<input v-model="err.measured" class="in" inputmode="decimal" /></label>
          <label class="fl">{{ $t('calc.error.reference') }}<input v-model="err.reference" class="in" inputmode="decimal" /></label>
        </div>
        <div v-if="errOut" class="out" role="status">
          <p><b>{{ $t('calc.error.result', { abs: show(errOut.absolute), rel: show(errOut.relative, 3) }) }}</b></p>
          <p class="hint">{{ errOut.absolute > 0 ? $t('calc.error.high') : errOut.absolute < 0 ? $t('calc.error.low') : $t('calc.error.same') }}</p>
        </div>
      </section>

      <section v-else-if="tool === 'power'" class="pane">
        <p class="hint">{{ $t('calc.power.hint') }}</p>
        <div class="grid4">
          <label class="fl">{{ $t('calc.power.design') }}<select v-model="pw.design" class="in"><option v-for="d in ['two', 'paired', 'correlation']" :key="d" :value="d">{{ $t(`calc.power.designs.${d}`) }}</option></select></label>
          <label class="fl">{{ pw.design === 'correlation' ? $t('calc.power.r') : $t('calc.power.d') }}<input v-model="pw.es" class="in" inputmode="decimal" :disabled="pw.design !== 'correlation' && !!pw.diff.trim() && !!pw.sd.trim()" /></label>
          <template v-if="pw.design !== 'correlation'">
            <label class="fl">{{ $t('calc.power.diff') }}<input v-model="pw.diff" class="in" inputmode="decimal" :placeholder="$t('calc.optional')" /></label>
            <label class="fl">{{ $t('calc.power.sd') }}<input v-model="pw.sd" class="in" inputmode="decimal" :placeholder="$t('calc.optional')" /></label>
          </template>
          <label class="fl">α<input v-model="pw.alpha" class="in" inputmode="decimal" /></label>
          <label class="fl">{{ $t('calc.power.target') }}<input v-model="pw.target" class="in" inputmode="decimal" /></label>
          <label class="fl">{{ $t('calc.power.n') }}<input v-model="pw.n" class="in" inputmode="numeric" :placeholder="$t('calc.optional')" /></label>
        </div>
        <div v-if="pwOut" class="out" role="status">
          <p><b>{{ pwOut.n === null ? $t('calc.power.tooMany') : $t(`calc.power.result.${pw.design}`, { n: pwOut.n, p: show((num(pw.target) ?? 0.8) * 100, 3) }) }}</b></p>
          <p>{{ $t('calc.power.effect', { es: show(pwOut.es, 3), size: $t(`calc.power.sizes.${pwOut.size}`) }) }}</p>
          <p v-if="pwOut.power !== null">{{ $t('calc.power.given', { n: pw.n, p: show(pwOut.power * 100, 3) }) }}</p>
        </div>
        <p class="hint">{{ $t('calc.power.explain') }}</p>
      </section>

      <section v-else class="pane">
        <p class="hint">{{ $t('calc.mix.hint') }}</p>
        <div class="row">
          <span class="lbl">{{ $t('calc.mix.example') }}</span>
          <button class="chip" @click="preset('pcr')">PCR</button>
          <button class="chip" @click="preset('sequencing')">{{ $t('calc.mix.sequencing') }}</button>
        </div>
        <div class="grid4">
          <label class="fl">{{ $t('calc.mix.total') }}<input v-model="mix.total" class="in" inputmode="decimal" /></label>
          <label class="fl">{{ $t('calc.mix.samples') }}<input v-model="mix.samples" class="in" inputmode="numeric" /></label>
          <label class="fl">{{ $t('calc.mix.extra') }}<input v-model="mix.extra" class="in" inputmode="decimal" /></label>
          <label class="fl">&nbsp;<select v-model="mix.extraPercent" class="in"><option :value="true">%</option><option :value="false">{{ $t('calc.mix.reactions') }}</option></select></label>
        </div>
        <table class="t edit">
          <thead><tr><th>{{ $t('calc.mix.component') }}</th><th>{{ $t('calc.mix.stock') }}</th><th>{{ $t('calc.mix.final') }}</th><th>{{ $t('calc.mix.perReaction') }} (µL)</th><th>{{ $t('calc.mix.separate') }}</th><th>{{ $t('calc.mix.inMix') }} (µL)</th><th /></tr></thead>
          <tbody>
            <tr v-for="(c, i) in mix.components" :key="i">
              <td><input v-model="c.name" class="in" :aria-label="$t('calc.mix.component')" /></td>
              <td><input v-model="c.stock" class="in s" :aria-label="$t('calc.mix.stock')" /></td>
              <td><input v-model="c.final" class="in s" :aria-label="$t('calc.mix.final')" /></td>
              <td><input v-model="c.volume" class="in s" inputmode="decimal" :placeholder="$t('calc.mix.fill')" :aria-label="$t('calc.mix.perReaction')" /></td>
              <td class="c"><input v-model="c.separate" type="checkbox" :aria-label="$t('calc.mix.separate')" /></td>
              <td class="n">{{ mixOut ? (mixOut.rows[i]?.mix === null ? '–' : fix(mixOut.rows[i]?.mix ?? null)) : '' }}</td>
              <td><button class="x" :aria-label="$t('calc.mix.removeRow')" @click="mix.components.splice(i, 1)">✕</button></td>
            </tr>
          </tbody>
          <tfoot v-if="mixOut">
            <tr><th>{{ $t('table.total') }}</th><th /><th /><th class="n">{{ fix(mixOut.perTotal) }}</th><th /><th class="n">{{ fix(mixOut.mixTotal) }}</th><th /></tr>
          </tfoot>
        </table>
        <button class="btn quiet" @click="mix.components.push({ name: '', stock: '', final: '', volume: '', separate: false })">{{ $t('calc.mix.addRow') }}</button>
        <p v-if="fillCount > 1" class="warn">{{ $t('calc.mix.oneFill') }}</p>
        <div v-if="mixOut" class="out" role="status">
          <p><b>{{ $t('calc.mix.result', { n: show(mixOut.reactions, 3), tube: fix(mixOut.perTube) }) }}</b></p>
          <p class="hint">{{ $t('calc.mix.check') }}</p>
        </div>
        <p v-else class="warn">{{ $t('calc.mix.tooMuch') }}</p>
        <button class="btn-primary" :disabled="!mixOut || !store.current.value" @click="mixToProject">{{ $t('calc.mix.toTable') }}</button>
      </section>
    </div>
  </div>
</template>

<style scoped>
.back { position: fixed; inset: 0; background: var(--backdrop); display: flex; align-items: center; justify-content: center; z-index: 50; }
.dlg { background: var(--surface); border-radius: 14px; padding: 18px 22px; width: min(820px, 96vw); height: min(720px, 92vh); overflow: auto; box-shadow: 0 20px 50px rgba(0, 0, 0, .2); display: flex; flex-direction: column; gap: 12px; }
.top { display: flex; align-items: center; justify-content: space-between; }
h2 { margin: 0; font-size: 1.0625rem; }
h3 { margin: 6px 0 0; font-size: 0.875rem; }
.x { width: 28px; height: 28px; border: 0; border-radius: 8px; background: none; font-size: 0.8125rem; flex: none; }
.x:hover { background: var(--subtle); }
.tabs { display: flex; flex-wrap: wrap; gap: 4px; border-bottom: 1px solid var(--border); padding-bottom: 8px; }
.tab { height: 32px; padding: 0 12px; border: 0; border-radius: 8px; background: none; font-size: 0.8125rem; color: var(--text-2); }
.tab[aria-selected="true"] { background: var(--accent-light); color: var(--accent-dark); font-weight: 600; }
.pane { display: flex; flex-direction: column; gap: 10px; }
.hint { margin: 0; font-size: 0.8125rem; line-height: 1.5; color: var(--muted); }
.warn { margin: 0; font-size: 0.8125rem; color: var(--warn-text); }
.grid4 { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 10px; }
.fl { display: flex; flex-direction: column; gap: 4px; font-size: 0.75rem; font-weight: 600; color: var(--text-2); }
.in { height: 34px; border: 1px solid var(--border-strong); border-radius: 8px; padding: 0 8px; font-size: 0.8125rem; font-weight: 400; color: var(--text); background: var(--surface); min-width: 0; width: 100%; box-sizing: border-box; }
.in:focus { outline: none; border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-ring); }
.out { padding: 10px 14px; border-radius: 10px; background: var(--accent-light); color: var(--accent-dark); font-size: 0.875rem; display: flex; flex-direction: column; gap: 4px; }
.out p { margin: 0; }
.t { border-collapse: collapse; font-size: 0.8125rem; font-variant-numeric: tabular-nums; }
.t th, .t td { padding: 4px 8px; border-bottom: 1px solid var(--border); text-align: left; }
.t .n { text-align: right; white-space: nowrap; }
.t .c { text-align: center; }
.t.edit td { padding: 2px 4px; }
.t.edit .in { height: 30px; }
.t.edit .in.s { width: 90px; }
.out .t th, .out .t td { border-color: var(--accent-ring); }
.row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.lbl { font-size: 0.8125rem; color: var(--text-2); }
.chip { height: 30px; padding: 0 12px; border-radius: 999px; border: 1px solid var(--border-strong); background: var(--surface); font-size: 0.8125rem; }
.btn { height: 34px; padding: 0 12px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); font-size: 0.8125rem; align-self: flex-start; }
.btn.quiet { border-color: transparent; color: var(--accent-dark); }
.btn-primary { align-self: flex-start; height: 38px; font-size: 0.8125rem; }
.btn-primary:disabled { opacity: .5; }
</style>
