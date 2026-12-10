<script setup lang="ts">
import type { OutputSettings } from '../output'

defineProps<{ target: OutputSettings }>()
</script>

<template>
  <div class="out">
    <label class="inline">
      {{ $t('output.language') }}
      <select class="in small" :value="target.lang ?? ''" @change="target.lang = (($event.target as HTMLSelectElement).value || null) as OutputSettings['lang']">
        <option value="">{{ $t(`output.languages.${$i18n.locale}`) }} ({{ $t('header.siteLanguage').toLowerCase() }})</option>
        <option value="nl">{{ $t('output.languages.nl') }}</option>
        <option value="en">{{ $t('output.languages.en') }}</option>
      </select>
    </label>
    <label class="inline">
      {{ $t('output.decimal') }}
      <select class="in small" :value="target.decimal ?? ''" @change="target.decimal = (($event.target as HTMLSelectElement).value || null) as OutputSettings['decimal']">
        <option value="">{{ $t('output.decimalAuto') }}</option>
        <option value=",">{{ $t('output.comma') }}</option>
        <option value=".">{{ $t('output.point') }}</option>
      </select>
    </label>
  </div>
</template>

<style scoped>
.out { display: flex; gap: 12px; flex-wrap: wrap; }
.inline { display: flex; align-items: center; gap: 8px; font-size: 0.8125rem; color: var(--text-2); }
.in { height: 30px; border: 1px solid var(--border-strong); border-radius: 8px; padding: 0 8px; font-size: 0.8125rem; color: var(--text); background: var(--surface); }
.in:focus { outline: none; border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-ring); }
</style>
