<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { seriesOptions } from '../charts/builder'
import type { Dataset } from '../data/dataset'
import { outputLocales } from '../output'
import { outputNumber } from '../numbering'
import en from '../locales/en.json'
import nl from '../locales/nl.json'
import { fixed } from '../format'
import { type TestKind, type TestOut, type TestWords, COLUMNS_ONLY, ONE_SERIES, TEST_KINDS, TWO_SERIES, assumptions, blandAltmanSpec, defaultFactors, formatP, runTest, testInput } from '../stats/testOut'
import { parseRatio } from '../stats/moretests'
import ChartView from './ChartView.vue'
import { toHtml, toPlainText } from '../tables/table'
import OutputLanguage from './OutputLanguage.vue'
import { adjustP } from '../stats/effect'
import { store } from '../store'
import { learnRequest, practice } from '../ui'
import { testSteps } from '../learn/steps'
import PracticeCard from './learn/PracticeCard.vue'
import StepsList from './learn/StepsList.vue'

const props = defineProps<{ dataset: Dataset; test: TestOut }>()
const emit = defineEmits<{ remove: [] }>()
const { locale, t } = useI18n()

const KINDS = TEST_KINDS
const confirming = ref(false)
const copied = ref(false)

const loc = computed(() => outputLocales(locale.value, props.test))
const tabPrefix = computed(() => t('table.prefix', { n: outputNumber(props.test.id)?.n ?? 1 }, { locale: loc.value.words }))
// De zinnen rechtstreeks uit de vertaalbestanden: vue-i18n zou {a}, {p} enzovoort al leeg invullen.
const words = computed<TestWords>(() => (loc.value.words === 'en' ? en : nl).test.words)
/** Chi-kwadraat werkt op losse kolommen met tellingen; de andere toetsen ook op groepen herhalingen. */
const options = computed(() => seriesOptions(props.dataset).filter((o) => o.kind === 'number' && (!COLUMNS_ONLY.includes(props.test.kind) || o.value.startsWith('c:'))))
/** Twee-weg ANOVA: kolommen om op in te delen (niet de kolom met de waarden). */
const factorOptions = computed(() => props.dataset.columns.filter((c) => !c.group && `c:${c.id}` !== props.test.series[0]))
function toggleFactor(id: string) {
  const f = props.test.factors ?? []
  props.test.factors = f.includes(id) ? f.filter((x) => x !== id) : f.length >= 2 ? [f[1]!, id] : [...f, id]
}
const plotSpec = computed(() => (report.value?.plot ? blandAltmanSpec(report.value.plot, { bias: 'bias', lower: `−${fixed(1.96, 2, loc.value.numbers)} SD`, upper: `+${fixed(1.96, 2, loc.value.numbers)} SD` }) : null))
const report = computed(() => runTest(props.dataset, props.test, loc.value.numbers, words.value))
const checks = computed(() => assumptions(props.dataset, props.test))

/** Chi-kwadraat op één reeks tellingen (v0.46.0): de verwachte verhouding of Hardy-Weinberg. */
const RATIOS = ['1:1', '3:1', '1:2:1', '9:3:3:1', '9:3:4', '9:7']
const gof = computed(() => {
  if (props.test.kind !== 'chisq') return null
  const inp = testInput(props.dataset, props.test)
  if (inp?.type !== 'counts') return null
  const c = inp.counts
  const k = (c[0]?.length ?? 0) === 1 ? c.length : c.length === 1 ? c[0]!.length : 0
  if (k < 2) return null
  const e = props.test.expected?.trim() ?? ''
  const parts = e.toLowerCase() === 'hw' ? 3 : (parseRatio(e)?.length ?? 0)
  return { k, mismatch: e !== '' && parts !== k ? parts : 0 }
})
const num = (v: number) => fixed(v, 3, locale.value)
const pUi = (p: number) => (p < 0.001 ? `p ${formatP(p, locale.value)}` : `p = ${formatP(p, locale.value)}`)
/** Uitleg in gewone taal in de taal van de site (v0.29.0). */
const siteWords = computed<TestWords>(() => (locale.value === 'en' ? en : nl).test.words)
const explain = computed(() => {
  const r = report.value
  // Bij toetsen met meer regels (twee-weg ANOVA, ANCOVA) zegt één p te weinig; de zin hierboven zegt het al.
  if (!r || props.test.kind === 'anova2' || props.test.kind === 'ancova') return null
  const pct = r.p * 100 < 0.1 ? t('test.explain.lessThan') : fixed(r.p * 100, r.p * 100 < 10 ? 1 : 0, locale.value)
  const relate = props.test.kind === 'pearson' || props.test.kind === 'spearman'
  const kindWord = t(relate ? 'test.explain.relation' : props.test.kind === 'chisq' ? 'test.explain.distribution' : 'test.explain.difference')
  const lines = [t(r.p < 0.05 ? 'test.explain.sig' : 'test.explain.ns', { p: pUi(r.p), pct, what: kindWord })]
  if (r.effect) {
    const e = r.effect
    lines.push(t('test.explain.effect', { name: siteWords.value.effectNames[e.kind], value: fixed(e.value, e.kind === 'd' || e.kind === 'dz' ? 2 : 3, locale.value).replace(/^-/, '−'), size: siteWords.value.sizes[e.size] }))
    if (r.p < 0.05 && e.size === 'negligible') lines.push(t('test.explain.sigSmall'))
    if (r.p >= 0.05 && (e.size === 'medium' || e.size === 'large')) lines.push(t('test.explain.nsLarge'))
  }
  return lines
})
/** Te weinig metingen voor een betrouwbare uitkomst (bij chi-kwadraat telt de waarschuwing over verwachte aantallen). */
const tooFew = computed(() => (report.value && props.test.kind !== 'chisq' && report.value.minN < 5 ? report.value.minN : null))
/** Meer toetsen op dezelfde dataset: de kans op een toevallig significante uitkomst stijgt; Holm corrigeert daarvoor. */
const multiple = computed(() => {
  const tests = (store.current.value?.tests ?? []).filter((x) => x.datasetId === props.dataset.id)
  if (tests.length < 2) return null
  const ps = tests.map((x) => (x.id === props.test.id ? report.value : runTest(props.dataset, x, loc.value.numbers, words.value))?.p ?? null)
  const k = ps.filter((p) => p !== null).length
  const me = tests.findIndex((x) => x.id === props.test.id)
  if (k < 2 || ps[me] === null || ps[me] === undefined) return null
  const valid = ps.flatMap((p, i) => (p === null ? [] : [{ p, i }]))
  const adj = adjustP(valid.map((v) => v.p), 'holm')
  const mine = adj[valid.findIndex((v) => v.i === me)]!
  return { k, p: pUi(mine), sig: mine < 0.05 }
})

/** Tussenstappen (v0.37.0): alleen uitrekenen als ze open staan of in de oefenmodus. */
const stepsOpen = ref(false)
const worked = computed(() => (practice.value || stepsOpen.value ? testSteps(props.dataset, props.test, locale.value) : null))
/** Bij een andere toets of andere reeksen begint de oefening opnieuw. */
const practiceKey = computed(() => JSON.stringify([props.test.kind, props.test.series, props.test.welch, props.test.factors]))

/** Kleine groepen: de controle zegt dan weinig. */
const few = computed(() => !!checks.value && checks.value.checks.some((c) => c.kind === 'normal' && c.n < 8))

// Keuzehulp: drie vragen, daarna een advies. De site kiest nooit zelf.
const goal = ref<'differ' | 'relate' | 'counts' | ''>('')
const many = ref<'' | 'two' | 'more'>('')
const paired = ref<'' | 'yes' | 'no'>('')
const normal = ref<'' | 'yes' | 'no'>('')
const advice = computed<TestKind | 'pairedMore' | null>(() => {
  if (goal.value === 'counts') return 'chisq'
  if (goal.value === 'relate') return normal.value === 'yes' ? 'pearson' : normal.value === 'no' ? 'spearman' : null
  if (goal.value !== 'differ' || !many.value || !paired.value) return null
  if (!normal.value) return null
  if (many.value === 'more' && paired.value === 'yes' && normal.value === 'no') return 'pairedMore'
  const table: Record<string, TestKind> = { 'two-yes-yes': 'paired', 'two-yes-no': 'wilcoxon', 'two-no-yes': 'ttest', 'two-no-no': 'mannwhitney', 'more-no-yes': 'anova', 'more-no-no': 'kruskal', 'more-yes-yes': 'rmanova' }
  return table[`${many.value}-${paired.value}-${normal.value}`] ?? null
})
function useKind(kind: TestKind) {
  props.test.kind = kind
  fitSeries()
}

function fitSeries() {
  const allowed = options.value.map((o) => o.value)
  props.test.series = props.test.series.filter((s) => allowed.includes(s))
  if (TWO_SERIES.includes(props.test.kind)) props.test.series = props.test.series.slice(0, 2)
  if (ONE_SERIES.includes(props.test.kind)) {
    props.test.series = props.test.series.slice(0, 1)
    if (!props.test.factors?.length) props.test.factors = defaultFactors(props.dataset, props.test.series[0])
  }
}
function setKind(e: Event) {
  props.test.kind = (e.target as HTMLSelectElement).value as TestKind
  fitSeries()
}
function toggle(value: string) {
  const s = props.test.series
  if (s.includes(value)) props.test.series = s.filter((v) => v !== value)
  else if (ONE_SERIES.includes(props.test.kind)) props.test.series = [value]
  else if (TWO_SERIES.includes(props.test.kind) && s.length >= 2) props.test.series = [s[1]!, value]
  else props.test.series = [...s, value]
}

/** Toetsuitkomsten staan altijd in de Practicum-stijl, net als nieuwe tabellen. */
const PRACTICUM = { style: 'practicum' as const }

async function copy() {
  const r = report.value
  if (!r) return
  const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;')
  const sentence = [r.sentence, r.effectSentence].filter(Boolean).join(' ')
  let html = toHtml(r.table, tabPrefix.value, props.test.caption, PRACTICUM) + `<p>${esc(sentence)}</p>`
  let text = `${toPlainText(r.table)}\n\n${sentence}`
  if (r.posthoc) {
    html += toHtml(r.posthoc.table, '', '', PRACTICUM) + `<p>${esc(r.posthoc.sentence)}</p>`
    text += `\n\n${toPlainText(r.posthoc.table)}\n\n${r.posthoc.sentence}`
  }
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([text], { type: 'text/plain' }) })])
  } catch {
    await navigator.clipboard.writeText(text)
  }
  copied.value = true
  setTimeout(() => (copied.value = false), 2000)
}
</script>

<template>
  <div class="editor">
    <div class="row">
      <label class="inline">
        {{ $t('test.kind') }}
        <select class="in" :value="test.kind" @change="setKind">
          <option v-for="k in KINDS" :key="k" :value="k">{{ $t(`test.kinds.${k}`) }}</option>
        </select>
      </label>
      <button class="help" :aria-label="$t('learn.explainTest')" :title="$t('learn.explainTest')" @click="learnRequest = { tab: 'tests', id: test.kind }">?</button>
      <label v-if="test.kind === 'ttest'" class="inline check"><input v-model="test.welch" type="checkbox" />{{ $t('test.welch') }}</label>
      <label v-if="test.kind === 'anova' && test.series.length >= 3" class="inline check"><input :checked="test.posthoc !== false" type="checkbox" @change="test.posthoc = ($event.target as HTMLInputElement).checked" />{{ $t('test.posthoc') }}</label>
      <label v-if="gof" class="inline">
        {{ $t('test.expected') }}
        <input class="in ratio" :value="test.expected ?? ''" :placeholder="$t('test.expectedNone')" list="ratio-presets" @input="test.expected = ($event.target as HTMLInputElement).value" />
        <datalist id="ratio-presets"><option v-for="r in RATIOS" :key="r" :value="r" /><option value="hw">Hardy-Weinberg</option></datalist>
      </label>
      <label class="inline check practice-toggle"><input v-model="practice" type="checkbox" />{{ $t('learn.practice') }}</label>
    </div>
    <p v-if="gof" class="hint">{{ $t('test.expectedHint') }}</p>
    <p v-if="gof?.mismatch" class="hint warnText" role="alert">{{ $t('test.expectedMismatch', { r: gof.mismatch, k: gof.k }) }}</p>
    <details class="chooser">
      <summary>{{ $t('test.chooser.title') }}</summary>
      <div class="qs">
        <label class="fl">{{ $t('test.chooser.goal') }}
          <select v-model="goal" class="in">
            <option value="" disabled>…</option>
            <option v-for="g in ['differ', 'relate', 'counts']" :key="g" :value="g">{{ $t(`test.chooser.goals.${g}`) }}</option>
          </select>
        </label>
        <template v-if="goal === 'differ'">
          <label class="fl">{{ $t('test.chooser.groups') }}
            <select v-model="many" class="in"><option value="" disabled>…</option><option value="two">{{ $t('test.chooser.groupsTwo') }}</option><option value="more">{{ $t('test.chooser.groupsMore') }}</option></select>
          </label>
          <label class="fl">{{ $t('test.chooser.paired') }}
            <select v-model="paired" class="in"><option value="" disabled>…</option><option value="yes">{{ $t('test.chooser.yes') }}</option><option value="no">{{ $t('test.chooser.no') }}</option></select>
          </label>
        </template>
        <label v-if="goal === 'relate' || goal === 'differ'" class="fl">{{ $t('test.chooser.normal') }}
          <select v-model="normal" class="in"><option value="" disabled>…</option><option value="yes">{{ $t('test.chooser.normalYes') }}</option><option value="no">{{ $t('test.chooser.normalNo') }}</option></select>
        </label>
      </div>
      <p v-if="advice === 'pairedMore'" class="hint">{{ $t('test.chooser.pairedMore') }}</p>
      <div v-else-if="advice" class="row">
        <span class="advice">{{ $t('test.chooser.advice', { test: $t(`test.words.${advice}`) }) }}</span>
        <button class="btn" :disabled="test.kind === advice" @click="useKind(advice)">{{ $t('test.chooser.use') }}</button>
      </div>
    </details>
    <p class="hint">{{ $t(`test.hints.${test.kind}`) }}</p>
    <div class="row" role="group" :aria-label="$t('test.series')">
      <span class="label">{{ $t('test.series') }}</span>
      <button v-for="o in options" :key="o.value" class="chip" :class="{ on: test.series.includes(o.value) }" :aria-pressed="test.series.includes(o.value)" @click="toggle(o.value)">
        {{ o.label }}
      </button>
    </div>
    <div v-if="test.kind === 'anova2'" class="row" role="group" :aria-label="$t('test.factors')">
      <span class="label">{{ $t('test.factors') }}</span>
      <button v-for="c in factorOptions" :key="c.id" class="chip" :class="{ on: test.factors?.includes(c.id) }" :aria-pressed="!!test.factors?.includes(c.id)" @click="toggleFactor(c.id)">
        {{ c.name }}
      </button>
      <span class="hint">{{ $t('test.factorsHint') }}</span>
    </div>

    <template v-if="practice && report">
      <p class="hint">{{ $t('learn.hidden') }}</p>
      <PracticeCard v-if="worked" :key="practiceKey" :worked="worked" />
    </template>
    <div v-else-if="report" class="paper on-paper">
      <p class="cap"><b>{{ tabPrefix }}</b> {{ test.caption }}</p>
      <template v-for="(part, k) in [{ table: report.table, sentence: [report.sentence, report.effectSentence].filter(Boolean).join(' ') }, ...(report.posthoc ? [report.posthoc] : [])]" :key="k">
        <!-- Dezelfde HTML als bij kopiëren (ADR 0015); alle tekst is geëscapet. -->
        <!-- eslint-disable-next-line vue/no-v-html -->
        <div class="preview" v-html="toHtml(part.table, '', '', PRACTICUM)" />
        <p class="sentence">{{ part.sentence }}</p>
      </template>
      <p v-if="report.warning" class="warn">{{ report.warning }}</p>
      <ChartView v-if="plotSpec" :spec="plotSpec as never" :locale="loc.numbers" :label="$t('test.baPlot')" />
    </div>
    <details v-if="report && !practice" class="chooser" @toggle="stepsOpen = ($event.target as HTMLDetailsElement).open">
      <summary>{{ $t('learn.stepsTitle') }}</summary>
      <StepsList v-if="worked" :worked="worked" class="stepsbody" />
      <p v-else-if="stepsOpen" class="hint">{{ $t('learn.stepsNone') }}</p>
    </details>
    <p v-if="tooFew !== null" class="warn">{{ $t('test.tooFew', { n: tooFew }) }}</p>
    <div v-if="explain && !practice" class="explain">
      <strong>{{ $t('test.explain.title') }}</strong>
      <p v-for="(line, i) in explain" :key="i">{{ line }}</p>
    </div>
    <p v-if="multiple && !practice" class="warn soft">{{ $t('test.multiple', { k: multiple.k, p: multiple.p, sig: multiple.sig ? $t('test.explain.stillSig') : $t('test.explain.noLongerSig') }) }}</p>
    <div v-if="checks && (checks.checks.length || checks.tooSmall)" class="checks" :class="{ bad: checks.violated }">
      <strong>{{ $t('test.assumptions') }}</strong>
      <ul>
        <li v-for="(c, i) in checks.checks" :key="i">
          {{ c.kind === 'normal' ? $t('test.normalCheck', { name: c.name, W: num(c.stat), p: pUi(c.p), n: c.n }) : $t('test.varianceCheck', { W: num(c.stat), p: pUi(c.p) }) }}:
          <span :class="c.p < 0.05 ? 'no' : 'yes'">{{ c.p < 0.05 ? $t('test.notOk') : $t('test.ok') }}</span>
        </li>
      </ul>
      <p v-if="checks.tooSmall" class="hint">{{ $t('test.tooSmall') }}</p>
      <div v-if="checks.violated && checks.alternative" class="row">
        <span>{{ $t('test.violated', { alt: t(`test.words.${checks.alternative}`) }) }}</span>
        <button class="btn" @click="useKind(checks.alternative)">{{ $t('test.useAlt', { alt: t(`test.words.${checks.alternative}`) }) }}</button>
      </div>
      <p v-else-if="checks.checks.length" class="hint">{{ $t('test.fine') }}</p>
      <p v-if="few" class="hint">{{ $t('test.fewNote') }}</p>
    </div>
    <p v-else-if="!report" class="hint empty">{{ $t('test.cannot') }}</p>

    <label class="fl">{{ $t('chart.caption') }}<input v-model="test.caption" class="in" type="text" /></label>
    <OutputLanguage :target="test" />

    <div class="row">
      <button class="btn-primary" :disabled="!report || practice" @click="copy">{{ copied ? $t('table.copied') : $t('table.copy') }}</button>
      <span class="hint">{{ $t('test.copyHint') }}</span>
    </div>

    <div class="row foot">
      <label class="fl name">{{ $t('chart.name') }}<input v-model="test.name" class="in" type="text" /></label>
      <span class="spacer" />
      <template v-if="confirming">
        <span class="danger-text">{{ $t('chart.confirmRemove', { name: test.name }) }}</span>
        <button class="btn" @click="confirming = false">{{ $t('dataset.cancel') }}</button>
        <button class="btn danger" @click="emit('remove')">{{ $t('dataset.confirm') }}</button>
      </template>
      <button v-else class="btn quiet" @click="confirming = true">{{ $t('test.remove') }}</button>
    </div>
  </div>
</template>

<style scoped>
.preview { font-family: 'Times New Roman', Times, serif; font-size: 0.9375rem; font-variant-numeric: tabular-nums; overflow-x: auto; }
.preview :deep(td), .preview :deep(th) { white-space: nowrap; }
.editor { display: flex; flex-direction: column; gap: 14px; }
.row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.label, .inline { font-size: 0.8125rem; color: var(--text-2); }
.inline { display: flex; align-items: center; gap: 8px; }
.check input { width: 16px; height: 16px; accent-color: var(--accent); }
.fl { display: flex; flex-direction: column; gap: 4px; font-size: 0.75rem; font-weight: 600; color: var(--text-2); }
.fl.name { width: 220px; }
.in { height: 34px; border: 1px solid var(--border-strong); border-radius: 8px; padding: 0 8px; font-size: 0.8125rem; font-weight: 400; color: var(--text); background: var(--surface); }
.in:focus { outline: none; border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-ring); }
.in.ratio { width: 110px; }
.warnText { color: var(--danger-text); }
.chip { display: inline-flex; align-items: center; height: 30px; padding: 0 12px; border-radius: 999px; border: 1px solid var(--border-strong); background: var(--surface); font-size: 0.75rem; }
.chip.on { background: var(--accent-light); border-color: var(--accent); color: var(--accent-dark); font-weight: 600; }
.paper { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 24px 28px; display: flex; flex-direction: column; gap: 12px; }
.cap { margin: 0; font-family: 'Times New Roman', Times, serif; font-size: 0.9375rem; }
.sentence { margin: 0; font-family: 'Times New Roman', Times, serif; font-size: 0.9375rem; line-height: 1.5; }
.checks { padding: 10px 14px; border: 1px solid var(--border); border-radius: 10px; background: var(--surface); font-size: 0.8125rem; display: flex; flex-direction: column; gap: 6px; }
.checks.bad { border-color: var(--warn-border); background: var(--warn-bg); }
.checks ul { margin: 0; padding-left: 18px; }
.checks .yes { color: var(--ok-text); font-weight: 600; }
.checks .no { color: var(--warn-text); font-weight: 600; }
.chooser { border: 1px solid var(--border); border-radius: 10px; padding: 8px 12px; background: var(--surface); font-size: 0.8125rem; }
.chooser summary { cursor: pointer; font-weight: 600; color: var(--accent-dark); }
.qs { display: flex; flex-wrap: wrap; gap: 10px; margin: 10px 0; }
.advice { font-weight: 600; }
.explain { padding: 10px 14px; border-radius: 10px; background: var(--accent-light); color: var(--accent-dark); font-size: 0.8125rem; line-height: 1.5; display: flex; flex-direction: column; gap: 4px; }
.explain p { margin: 0; }
.warn.soft { background: var(--surface-2); color: var(--text-2); border: 1px solid var(--border); }
.warn { margin: 0; padding: 8px 12px; border-radius: 8px; background: var(--warn-bg); color: var(--warn-text); font-size: 0.8125rem; }
.hint { margin: 0; font-size: 0.75rem; line-height: 1.5; color: var(--muted); }
.empty { padding: 16px; border: 1px dashed var(--border-strong); border-radius: 12px; }
.btn-primary { height: 40px; font-size: 0.875rem; }
.btn { height: 32px; padding: 0 12px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); font-size: 0.8125rem; }
.btn.quiet { border-color: transparent; background: none; color: var(--text-2); }
.btn.danger { border: 0; background: var(--danger); color: var(--on-danger); font-weight: 600; }
.foot { align-items: flex-end; }
.practice-toggle { margin-left: auto; }
.stepsbody { margin-top: 10px; }
.spacer { flex: 1; }
.danger-text { font-size: 0.8125rem; color: var(--danger-text); }
</style>
