<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { type Verdict, type Worked, checkAnswer, show } from '../../learn/steps'
import { formatP } from '../../stats/testOut'
import StepsList from './StepsList.vue'

const props = defineProps<{ worked: Worked }>()
const { locale } = useI18n()

const answers = reactive<Record<string, string>>({})
const sig = ref<'' | 'yes' | 'no'>('')
const checked = ref(false)
const revealed = ref(false)

const verdicts = computed<Record<string, Verdict>>(() => Object.fromEntries(props.worked.questions.map((q) => [q.id, checkAnswer(answers[q.id] ?? '', q.truth)])))
const sigTruth = computed(() => (props.worked.p === null ? null : props.worked.p < 0.05))
const sigOk = computed(() => sigTruth.value !== null && sig.value !== '' && (sig.value === 'yes') === sigTruth.value)
const score = computed(() => {
  const total = props.worked.questions.length + (sigTruth.value === null ? 0 : 1)
  const right = props.worked.questions.filter((q) => verdicts.value[q.id] === 'right').length + (sigOk.value ? 1 : 0)
  return { right, total }
})
const pText = computed(() => (props.worked.p === null ? '' : props.worked.p < 0.001 ? `p ${formatP(props.worked.p, locale.value)}` : `p = ${formatP(props.worked.p, locale.value)}`))

function again() {
  for (const k of Object.keys(answers)) delete answers[k]
  sig.value = ''
  checked.value = false
  revealed.value = false
}
</script>

<template>
  <div class="practice">
    <p class="hint">{{ $t('learn.practiceHint') }}</p>
    <div class="qs">
      <label v-for="q in worked.questions" :key="q.id" class="q">
        <span class="sym">{{ q.symbol }} =</span>
        <input v-model="answers[q.id]" class="in" type="text" inputmode="decimal" :aria-label="`${$t('learn.answer')}: ${q.symbol}`" :readonly="revealed" @input="checked = false" />
        <span v-if="checked || revealed" class="verdict" :class="revealed ? 'shown' : verdicts[q.id]" role="status">
          <template v-if="revealed">{{ $t('learn.truth', { v: show(q.truth, locale) }) }}</template>
          <template v-else>{{ $t(`learn.verdicts.${verdicts[q.id]}`) }}</template>
        </span>
      </label>
    </div>
    <fieldset v-if="sigTruth !== null" class="sig">
      <legend>{{ $t('learn.sigQuestion') }}</legend>
      <label><input v-model="sig" type="radio" value="yes" :disabled="revealed" @change="checked = false" />{{ $t('learn.yes') }}</label>
      <label><input v-model="sig" type="radio" value="no" :disabled="revealed" @change="checked = false" />{{ $t('learn.no') }}</label>
      <span v-if="(checked && sig) || revealed" class="verdict" :class="revealed ? 'shown' : sigOk ? 'right' : 'wrong'" role="status">
        {{ revealed ? $t('learn.truth', { v: `${sigTruth ? $t('learn.yes') : $t('learn.no')} (${pText})` }) : sigOk ? $t('learn.sigRight', { p: pText }) : $t('learn.sigWrong', { p: pText }) }}
      </span>
    </fieldset>
    <div class="row">
      <button class="btn-primary" :disabled="revealed" @click="checked = true">{{ $t('learn.check') }}</button>
      <button class="btn" :disabled="revealed" @click="revealed = true">{{ $t('learn.reveal') }}</button>
      <button v-if="checked || revealed" class="btn quiet" @click="again">{{ $t('learn.again') }}</button>
      <span v-if="checked && !revealed" class="score" role="status">{{ $t('learn.score', score) }}</span>
    </div>
    <details v-if="checked || revealed" class="how" open>
      <summary>{{ $t('learn.stepsTitle') }}</summary>
      <StepsList :worked="worked" />
    </details>
  </div>
</template>

<style scoped>
.practice { padding: 12px 14px; border: 1px solid var(--accent); border-radius: 10px; background: var(--surface, var(--surface)); display: flex; flex-direction: column; gap: 10px; }
.hint { margin: 0; font-size: 0.8125rem; color: var(--text-2); }
.qs { display: flex; flex-direction: column; gap: 8px; }
.q { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 0.875rem; }
.sym { min-width: 90px; font-family: 'Cambria Math', 'Times New Roman', serif; font-size: 0.9375rem; }
.in { width: 120px; height: 34px; border: 1px solid var(--border-strong); border-radius: 8px; padding: 0 8px; font-size: 0.875rem; }
.in:focus { outline: none; border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-ring); }
.verdict { font-size: 0.8125rem; padding: 3px 8px; border-radius: 6px; }
.verdict.right { background: var(--ok-bg); color: var(--ok-text); }
.verdict.precision, .verdict.close { background: var(--warn-bg); color: var(--warn-text); }
.verdict.wrong, .verdict.invalid { background: var(--danger-light); color: var(--danger-text); }
.verdict.shown { background: var(--accent-light); color: var(--accent-dark); }
.sig { border: 0; padding: 0; margin: 0; display: flex; align-items: center; gap: 12px; flex-wrap: wrap; font-size: 0.8125rem; }
.sig legend { padding: 0; margin-bottom: 4px; font-weight: 600; color: var(--text-2); }
.sig label { display: flex; align-items: center; gap: 4px; }
.row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.btn-primary { height: 34px; font-size: 0.8125rem; }
.btn { height: 34px; padding: 0 12px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); font-size: 0.8125rem; }
.btn.quiet { border-color: transparent; background: none; color: var(--accent-dark); }
.score { font-size: 0.8125rem; font-weight: 600; color: var(--text-2); }
.how summary { cursor: pointer; font-size: 0.8125rem; font-weight: 600; color: var(--accent-dark); margin-bottom: 6px; }
</style>
