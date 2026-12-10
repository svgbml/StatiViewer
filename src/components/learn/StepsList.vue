<script setup lang="ts">
import type { Worked } from '../../learn/steps'

defineProps<{ worked: Worked }>()
</script>

<template>
  <div class="steps">
    <ol>
      <li v-for="(s, i) in worked.steps" :key="i">
        <span class="what">{{ $t(`learn.steps.${s.key}`, s.params ?? {}) }}</span>
        <span v-if="s.formula" class="formula">{{ s.formula }}</span>
        <span v-if="s.filled" class="filled">{{ s.filled }}</span>
      </li>
    </ol>
    <p class="hint">{{ $t('learn.stepsHint') }}</p>
  </div>
</template>

<style scoped>
.steps { display: flex; flex-direction: column; gap: 6px; }
ol { margin: 0; padding-left: 22px; display: flex; flex-direction: column; gap: 8px; font-size: 0.8125rem; }
li { line-height: 1.45; }
.what { display: block; color: var(--text-2); }
.formula { display: block; font-family: 'Cambria Math', 'STIX Two Math', 'Times New Roman', serif; font-size: 0.9375rem; color: var(--text); }
.filled { display: block; font-family: 'Cambria Math', 'STIX Two Math', 'Times New Roman', serif; font-size: 0.9375rem; color: var(--accent-dark); overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
.hint { margin: 0; font-size: 0.75rem; color: var(--muted); }
</style>
