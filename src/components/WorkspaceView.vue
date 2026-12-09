<template>
  <nav :aria-label="$t('workspace.datasets')" class="tabs" />
  <main class="empty">
    <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#0F766E" stroke-width="1.6" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 10h18M9 4v16" /></svg>
    <h2>{{ $t('workspace.empty') }}</h2>
    <p>{{ $t('workspace.emptyHint') }}</p>
  </main>
</template>

<style scoped>
.tabs { height: 44px; border-bottom: 1px solid var(--border); background: var(--subtle); flex: none; }
.empty { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; padding: 48px; text-align: center; }
h2 { margin: 8px 0 0; font-size: 18px; }
p { margin: 0; max-width: 420px; font-size: 14px; line-height: 1.5; color: var(--muted); }
</style>
