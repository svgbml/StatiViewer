<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { Chart } from '../charts/builder'
import { gelFit, newPhoto, readPhoto } from '../charts/photo'
import { newId, parseNumber } from '../data/dataset'

/** Foto in een grafiek (v0.49.0): inlezen, klikken voor labels en gelbanden, schaalbalk. */
const props = defineProps<{ chart: Chart }>()
const { t, locale } = useI18n()

const input = ref<HTMLInputElement>()
const error = ref('')
const mode = ref<'label' | 'ladder' | 'band'>('label')
const photo = computed(() => props.chart.photo ?? null)
const fit = computed(() => (photo.value ? gelFit(photo.value.bands) : null))
const num = (v: number) => (locale.value === 'en' ? String(v) : String(v).replace('.', ','))

async function onFile(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  ;(e.target as HTMLInputElement).value = ''
  if (!file) return
  error.value = ''
  try {
    const { src, width, height } = await readPhoto(file)
    props.chart.photo = newPhoto(src, width, height)
    props.chart.annotations = []
  } catch {
    error.value = t('photo.readError')
  }
}

/** Een klik op de foto: pixelcoördinaten van de foto, los van hoe groot hij op het scherm staat. */
function onClick(e: MouseEvent) {
  const p = photo.value
  if (!p) return
  const img = e.currentTarget as HTMLImageElement
  const x = Math.round((e.offsetX / img.clientWidth) * p.width)
  const y = Math.round((e.offsetY / img.clientHeight) * p.height)
  if (mode.value === 'label') (props.chart.annotations ??= []).push({ id: newId(), x, y, text: t('photo.newLabel'), arrow: true, dx: 40, dy: -30 })
  else {
    // Ladderbanden krijgen een voorstel: de vorige grootte gedeeld door 2 (veel ladders halveren ongeveer).
    const prev = [...p.bands].reverse().find((b) => b.size !== null)?.size ?? null
    p.bands.push({ x, y, size: mode.value === 'ladder' ? (prev ? Math.round(prev / 2) : 1000) : null })
  }
}
function setSize(i: number, e: Event) {
  const v = parseNumber((e.target as HTMLInputElement).value)
  photo.value!.bands[i]!.size = v !== null && v > 0 ? v : null
}
function setNumber(key: 'realWidth' | 'bar', e: Event) {
  const v = parseNumber((e.target as HTMLInputElement).value)
  photo.value![key] = v !== null && v > 0 ? v : null
}
const estimate = (y: number) => (fit.value ? Math.round(fit.value.size(y)) : null)
</script>

<template>
  <div class="photo-tool">
    <div class="row">
      <button class="btn" @click="input?.click()">{{ photo ? $t('photo.replace') : $t('photo.choose') }}</button>
      <input ref="input" type="file" accept="image/png,image/jpeg,image/webp" hidden @change="onFile" />
      <span class="hint">{{ $t('photo.privacy') }}</span>
    </div>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <template v-if="photo">
      <div role="group" :aria-label="$t('photo.clickMode')" class="seg">
        <button v-for="m in (['label', 'ladder', 'band'] as const)" :key="m" :aria-pressed="mode === m" @click="mode = m">{{ $t(`photo.modes.${m}`) }}</button>
      </div>
      <p class="hint">{{ $t(`photo.modeHints.${mode}`) }}</p>
      <img class="pick" :src="photo.src" :alt="$t('photo.alt')" @click="onClick" />

      <div class="row">
        <span class="label">{{ $t('photo.scaleBar') }}</span>
        <label class="inline">{{ $t('photo.realWidth') }}<input class="in small num" type="text" inputmode="decimal" :value="photo.realWidth ?? ''" @change="setNumber('realWidth', $event)" /></label>
        <input v-model="photo.unit" class="in tiny" type="text" :aria-label="$t('photo.unit')" />
        <label class="inline">{{ $t('photo.bar') }}<input class="in small num" type="text" inputmode="decimal" :placeholder="$t('chart.auto')" :value="photo.bar ?? ''" @change="setNumber('bar', $event)" /></label>
      </div>
      <p class="hint">{{ $t('photo.scaleHint') }}</p>

      <table v-if="photo.bands.length" class="bands">
        <thead><tr><th>{{ $t('photo.band') }}</th><th>{{ $t('photo.distance') }}</th><th>{{ $t('photo.size') }}</th><th /></tr></thead>
        <tbody>
          <tr v-for="(b, i) in photo.bands" :key="i">
            <td>{{ b.size !== null ? $t('photo.modes.ladder') : $t('photo.modes.band') }}</td>
            <td>{{ b.y }} px</td>
            <td>
              <input v-if="b.size !== null" class="in small num" type="text" inputmode="decimal" :aria-label="$t('photo.size')" :value="b.size" @change="setSize(i, $event)" />
              <span v-else-if="estimate(b.y) !== null">≈ {{ num(estimate(b.y)!) }} bp<span v-if="fit && !fit.inRange(b.y)" class="warn"> · {{ $t('photo.outside') }}</span></span>
              <span v-else class="hint">{{ $t('photo.needLadder') }}</span>
            </td>
            <td><button class="btn quiet" :aria-label="$t('photo.removeBand')" @click="photo.bands.splice(i, 1)">✕</button></td>
          </tr>
        </tbody>
      </table>
      <p v-if="fit" class="hint">{{ $t('photo.fit', { r2: num(Number(fit.r2.toFixed(4))) }) }}</p>
    </template>
  </div>
</template>

<style scoped>
.photo-tool { display: flex; flex-direction: column; gap: 8px; }
.row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.label, .inline { font-size: 0.8125rem; color: var(--text-2); }
.inline { display: flex; align-items: center; gap: 6px; }
.in { height: 30px; border: 1px solid var(--border-strong); border-radius: 8px; padding: 0 8px; font-size: 0.8125rem; color: var(--text); background: var(--surface); }
.in.small { width: 80px; }
.in.tiny { width: 56px; }
.pick { max-width: 100%; max-height: 420px; align-self: flex-start; border-radius: 6px; cursor: crosshair; }
.seg { display: flex; gap: 2px; padding: 3px; background: var(--subtle-2); border-radius: 9px; align-self: flex-start; }
.seg button { height: 28px; padding: 0 12px; border: 0; border-radius: 7px; background: none; font-size: 0.8125rem; color: var(--text-2); }
.seg button[aria-pressed="true"] { background: var(--surface); color: var(--text); font-weight: 600; }
.btn { height: 30px; padding: 0 12px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); font-size: 0.8125rem; }
.btn.quiet { border-color: transparent; background: none; }
.bands { border-collapse: collapse; font-size: 0.8125rem; }
.bands th, .bands td { padding: 4px 8px; text-align: left; border-bottom: 1px solid var(--border-faint); }
.hint { margin: 0; font-size: 0.75rem; color: var(--muted); }
.warn { color: var(--danger-text); }
.error { margin: 0; color: var(--danger-text); font-size: 0.8125rem; }
</style>
