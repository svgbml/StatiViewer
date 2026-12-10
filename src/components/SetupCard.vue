<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { Dataset } from '../data/dataset'
import type { Project } from '../projects'
import { applySetup, suggestSetup } from '../workflow'

/** Voorstel na het plakken (v0.55.0, 193): grafiek, statistiek en tabel in één klik. */
const props = defineProps<{ project: Project; dataset: Dataset }>()
const { t } = useI18n()
const names = computed(() => ({
  chart: t('chart.defaultName', { n: (props.project.charts?.length ?? 0) + 1 }),
  table: t('table.defaultName', { n: (props.project.tables?.length ?? 0) + 1 }),
  test: t('test.defaultName', { n: (props.project.tests?.length ?? 0) + 1 }),
}))
const setup = computed(() => suggestSetup(props.dataset, names.value))
function accept() {
  if (setup.value) applySetup(props.project, props.dataset, setup.value)
}
</script>

<template>
  <aside v-if="setup" class="setup" :aria-label="$t('setup.title')">
    <div>
      <strong>{{ $t('setup.title') }}</strong>
      <p>{{ $t(`setup.${setup.kind}`, { test: setup.test ? $t(`test.kinds.${setup.test.kind}`) : '' }) }}</p>
    </div>
    <button class="btn primary" @click="accept">{{ $t('setup.accept') }}</button>
    <button class="btn" @click="dataset.setupSeen = true">{{ $t('setup.dismiss') }}</button>
  </aside>
</template>

<style scoped>
.setup { flex-basis: 100%; display: flex; align-items: center; gap: 12px; flex-wrap: wrap; margin: 12px 20px 0; padding: 10px 14px; border: 1px solid var(--accent); border-radius: 10px; background: var(--accent-light); font-size: 0.8125rem; }
.setup > div { flex: 1; min-width: 220px; }
.setup p { margin: 2px 0 0; color: var(--text-2); }
.btn { height: 32px; padding: 0 12px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); font-size: 0.8125rem; }
.btn:hover { background: var(--subtle); }
.btn.primary { color: var(--accent-dark); font-weight: 600; border-color: var(--accent); }
</style>
