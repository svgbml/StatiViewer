<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { CHART_TYPES } from '../../charts/builder'
import en from '../../learn/content/en.json'
import nl from '../../learn/content/nl.json'
import { EXAMPLES, type ExampleId, exampleInfo, exampleProject } from '../../learn/examples'
import { TEST_KINDS } from '../../stats/testOut'
import { store } from '../../store'
import { type LearnTab, learnRequest } from '../../ui'
import DragPoints from './DragPoints.vue'
import FindMistakes from './FindMistakes.vue'
import PValueSteps from './PValueSteps.vue'

/** Uitleg, woordenlijst en voorbeeldprojecten (v0.37.0, ADR 0029). Wordt pas geladen als je hem opent. */
const { locale } = useI18n()
const TABS: LearnTab[] = ['charts', 'tests', 'play', 'glossary', 'examples']
/** Leren door te doen (v0.54.0): drie oefeningen. */
const PLAYS = ['drag', 'mistakes', 'p'] as const
const play = ref<(typeof PLAYS)[number]>(PLAYS.includes(learnRequest.value?.id as never) ? (learnRequest.value!.id as (typeof PLAYS)[number]) : 'drag')
const tab = ref<LearnTab>(learnRequest.value?.tab ?? 'charts')
const chartId = ref<string>(CHART_TYPES.includes(learnRequest.value?.id as never) ? learnRequest.value!.id! : 'scatter')
const testId = ref<string>(TEST_KINDS.includes(learnRequest.value?.id as never) ? learnRequest.value!.id! : 'ttest')
watch(learnRequest, (r) => {
  if (!r) return
  tab.value = r.tab
  if (r.tab === 'charts' && r.id) chartId.value = r.id
  if (r.tab === 'tests' && r.id) testId.value = r.id
})

const lang = computed(() => (locale.value === 'en' ? 'en' : 'nl'))
const content = computed(() => (lang.value === 'en' ? en : nl))
type Entry = Record<string, string>
const chart = computed(() => (content.value.charts as Record<string, Entry>)[chartId.value]!)
const test = computed(() => (content.value.tests as Record<string, Entry>)[testId.value]!)

/** Een voorbeeldproject dat bij de grafieksoort of toets past. */
const EXAMPLE_FOR: Record<string, ExampleId> = { scatter: 'bradford', line: 'growth', bar: 'crosstab', beeswarm: 'treatments', boxplot: 'treatments', anova: 'treatments', kruskal: 'treatments', chisq: 'crosstab', paired: 'paired', wilcoxon: 'paired', blandaltman: 'methods', pearson: 'methods', spearman: 'methods' }

const query = ref('')
const glossary = computed(() => {
  const q = query.value.trim().toLowerCase()
  return [...content.value.glossary].sort((a, b) => a.term.localeCompare(b.term, lang.value)).filter((g) => !q || g.term.toLowerCase().includes(q) || g.text.toLowerCase().includes(q))
})

function openExample(id: ExampleId) {
  store.add(exampleProject(id, lang.value))
  close()
}

const closeBtn = ref<HTMLButtonElement>()
const before = document.activeElement as HTMLElement | null
function close() {
  learnRequest.value = null
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') close()
}
onMounted(() => {
  document.addEventListener('keydown', onKey)
  void nextTick(() => closeBtn.value?.focus())
})
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKey)
  before?.focus?.()
})
</script>

<template>
  <div class="back" @click.self="close">
    <div class="dlg" role="dialog" aria-modal="true" aria-labelledby="learn-title">
      <div class="top">
        <h2 id="learn-title">{{ $t('learn.title') }}</h2>
        <button ref="closeBtn" class="x" :aria-label="$t('learn.close')" @click="close">✕</button>
      </div>
      <div class="tabs" role="tablist">
        <button v-for="k in TABS" :key="k" class="tab" role="tab" :aria-selected="tab === k" @click="tab = k">{{ $t(`learn.tabs.${k}`) }}</button>
      </div>

      <div v-if="tab === 'charts' || tab === 'tests'" class="split" role="tabpanel">
        <nav class="list" :aria-label="$t(`learn.tabs.${tab}`)">
          <template v-if="tab === 'charts'">
            <button v-for="c in CHART_TYPES" :key="c" class="item" :aria-current="chartId === c" @click="chartId = c">{{ $t(`chart.types.${c}`) }}</button>
          </template>
          <template v-else>
            <button v-for="k in TEST_KINDS" :key="k" class="item" :aria-current="testId === k" @click="testId = k">{{ $t(`test.kinds.${k}`) }}</button>
          </template>
        </nav>
        <article class="detail">
          <h3>{{ tab === 'charts' ? $t(`chart.types.${chartId}`) : $t(`test.kinds.${testId}`) }}</h3>
          <template v-for="part in tab === 'charts' ? ['what', 'when', 'example', 'careful'] : ['what', 'when', 'needs', 'h0', 'example']" :key="part">
            <h4>{{ $t(`learn.${part}`) }}</h4>
            <p>{{ (tab === 'charts' ? chart : test)[part] }}</p>
          </template>
          <button v-if="EXAMPLE_FOR[tab === 'charts' ? chartId : testId]" class="btn" @click="openExample(EXAMPLE_FOR[tab === 'charts' ? chartId : testId]!)">
            {{ $t('learn.exampleOpen') }}: {{ exampleInfo(EXAMPLE_FOR[tab === 'charts' ? chartId : testId]!, lang).name }}
          </button>
        </article>
      </div>

      <div v-else-if="tab === 'play'" class="split" role="tabpanel">
        <nav class="list" :aria-label="$t('learn.tabs.play')">
          <button v-for="k in PLAYS" :key="k" class="item" :aria-current="play === k" @click="play = k">{{ $t(`learn.play.${k}.title`) }}</button>
        </nav>
        <article class="detail">
          <h3>{{ $t(`learn.play.${play}.title`) }}</h3>
          <DragPoints v-if="play === 'drag'" />
          <FindMistakes v-else-if="play === 'mistakes'" />
          <PValueSteps v-else />
        </article>
      </div>

      <div v-else-if="tab === 'glossary'" class="pane" role="tabpanel">
        <input v-model="query" class="in" type="search" :placeholder="$t('learn.search')" :aria-label="$t('learn.search')" />
        <dl class="gloss">
          <template v-for="g in glossary" :key="g.term">
            <dt>{{ g.term }}</dt>
            <dd>{{ g.text }}</dd>
          </template>
        </dl>
        <p v-if="!glossary.length" class="hint">{{ $t('learn.noHits') }}</p>
      </div>

      <div v-else class="pane" role="tabpanel">
        <p class="hint">{{ $t('learn.exampleHint') }}</p>
        <ul class="examples">
          <li v-for="id in EXAMPLES" :key="id">
            <div>
              <strong>{{ exampleInfo(id, lang).name }}</strong>
              <p>{{ exampleInfo(id, lang).text }}</p>
            </div>
            <button class="btn" @click="openExample(id)">{{ $t('learn.exampleOpen') }}</button>
          </li>
        </ul>
      </div>
    </div>
  </div>
</template>

<style scoped>
.back { position: fixed; inset: 0; background: var(--backdrop); display: flex; align-items: center; justify-content: center; z-index: 50; }
.dlg { background: var(--surface, var(--surface)); border-radius: 14px; padding: 18px 22px; width: min(860px, 96vw); height: min(680px, 92vh); box-shadow: 0 20px 50px rgba(0, 0, 0, .2); display: flex; flex-direction: column; gap: 12px; }
.top { display: flex; align-items: center; justify-content: space-between; }
h2 { margin: 0; font-size: 1.0625rem; }
.x { width: 32px; height: 32px; border: 0; border-radius: 8px; background: none; font-size: 0.875rem; }
.x:hover { background: var(--subtle); }
.tabs { display: flex; flex-wrap: wrap; gap: 4px; border-bottom: 1px solid var(--border); padding-bottom: 8px; }
.tab { height: 32px; padding: 0 12px; border: 0; border-radius: 8px; background: none; font-size: 0.8125rem; color: var(--text-2); }
.tab[aria-selected="true"] { background: var(--accent-light); color: var(--accent-dark); font-weight: 600; }
.split { display: grid; grid-template-columns: 240px 1fr; gap: 16px; min-height: 0; flex: 1; }
.list { display: flex; flex-direction: column; gap: 2px; overflow: auto; }
.item { text-align: left; padding: 7px 10px; border: 0; border-radius: 8px; background: none; font-size: 0.8125rem; color: var(--text-2); }
.item:hover { background: var(--subtle); }
.item[aria-current="true"] { background: var(--accent-light); color: var(--accent-dark); font-weight: 600; }
.detail { overflow: auto; padding-right: 4px; }
.detail h3 { margin: 0 0 6px; font-size: 1rem; }
.detail h4 { margin: 12px 0 2px; font-size: 0.8125rem; color: var(--text-2); }
.detail p { margin: 0; font-size: 0.875rem; line-height: 1.55; }
.detail .btn { margin-top: 16px; }
.pane { display: flex; flex-direction: column; gap: 10px; overflow: auto; flex: 1; min-height: 0; }
.in { height: 36px; border: 1px solid var(--border-strong); border-radius: 8px; padding: 0 10px; font-size: 0.875rem; max-width: 320px; }
.in:focus { outline: none; border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-ring); }
.gloss { margin: 0; }
.gloss dt { font-weight: 600; font-size: 0.875rem; margin-top: 10px; }
.gloss dd { margin: 2px 0 0; font-size: 0.875rem; line-height: 1.5; color: var(--text-2); }
.hint { margin: 0; font-size: 0.8125rem; color: var(--muted); }
.examples { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.examples li { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 12px; border: 1px solid var(--border); border-radius: 10px; }
.examples p { margin: 2px 0 0; font-size: 0.8125rem; color: var(--text-2); }
.btn { height: 34px; padding: 0 12px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); font-size: 0.8125rem; flex: none; }
.btn:hover { background: var(--subtle); }
@media (max-width: 640px) { .split { grid-template-columns: 1fr; } .list { flex-direction: row; flex-wrap: wrap; max-height: 120px; } }
</style>
