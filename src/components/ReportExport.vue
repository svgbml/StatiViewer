<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { download, fileName } from '../data/download'
import { citation, methodsParagraphs } from '../export/methods'
import { type ReportWords, buildReport } from '../export/report'
import type { Lang } from '../i18n'
import en from '../locales/en.json'
import nl from '../locales/nl.json'
import { store } from '../store'
import { tableWords } from '../tables/words'

/** Het verslag in Word, PDF, PowerPoint of LaTeX, alles tegelijk, als poster of om af te drukken (v0.35.0). */
const emit = defineEmits<{ message: [{ kind: 'ok' | 'warn' | 'error'; text: string }] }>()
const { t, locale } = useI18n()

type Format = 'docx' | 'pdf' | 'pptx' | 'latex' | 'all' | 'poster' | 'print'
const FORMATS: Format[] = ['docx', 'pdf', 'pptx', 'latex', 'all', 'poster', 'print']
const format = ref<Format>('docx')
const withNotes = ref(true)
const withData = ref(false)
const withMethods = ref(true)
const posterSize = ref<'A0' | 'A1' | 'A2'>('A1')
const posterColumns = ref(3)
const busy = ref(false)
const version = __APP_VERSION__

function words(lang: Lang): ReportWords {
  const o = { locale: lang }
  return {
    table: tableWords(t, lang),
    // De zinnen rechtstreeks uit de vertaalbestanden: vue-i18n zou {a}, {p} enzovoort al leeg invullen.
    test: (lang === 'en' ? en : nl).test.words,
    chart: { count: t('chart.count', {}, o), value: t('chart.value', {}, o) },
    tablePrefix: (n) => t('table.prefix', { n }, o),
    figurePrefix: (n) => t('share.figurePrefix', { n }, o),
    results: t('share.results', {}, o),
    notes: t('dataset.notes', {}, o),
    data: t('share.data', {}, o),
    made: (date) => t('share.made', { date }, o),
    methods: t('methods.heading', {}, o),
    appendix: t('share.appendix', {}, o),
    references: t('share.references', {}, o),
  }
}

const MIME = {
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  pdf: 'application/pdf',
  zip: 'application/zip',
}

async function make() {
  const project = store.current.value
  if (!project || busy.value) return
  busy.value = true
  const name = t('share.reportFile', { name: project.name })
  try {
    const { renderAll } = await import('../export/render')
    const poster = format.value === 'poster'
    const report = buildReport(project, { site: locale.value, words, notes: withNotes.value && !poster, data: withData.value && !poster, methods: withMethods.value, version })
    // Op een poster zijn de figuren groter; 200 dpi is daar scherp genoeg en houdt het bestand klein.
    const images = await renderAll(report, poster ? 30 : 15, poster ? 200 : 300)
    const docx = async () => {
      const { Packer } = await import('docx')
      const { reportToDocx } = await import('../export/docx')
      return new Uint8Array(await Packer.toArrayBuffer(reportToDocx(report, images)))
    }
    const pdf = async () => {
      const [{ reportToPdf }, { loadPdfFonts }] = await Promise.all([import('../export/pdf'), import('../export/render')])
      return reportToPdf(report, images, await loadPdfFonts(), poster ? { kind: 'poster', size: posterSize.value, columns: posterColumns.value } : { kind: 'a4' })
    }
    const pptx = async () => (await import('../export/pptx')).reportToPptx(report, images, { continued: t('share.continued') })
    const bib = async () => citation(locale.value === 'en' ? 'en' : 'nl', version, new Date().getFullYear()).bibtex
    if (format.value === 'docx') download(new Blob([(await docx()) as BlobPart], { type: MIME.docx }), fileName(name, 'docx'), MIME.docx)
    else if (format.value === 'pdf') download(new Blob([(await pdf()) as BlobPart], { type: MIME.pdf }), fileName(name, 'pdf'), MIME.pdf)
    else if (format.value === 'poster') download(new Blob([(await pdf()) as BlobPart], { type: MIME.pdf }), fileName(t('share.posterFile', { name: project.name }), 'pdf'), MIME.pdf)
    else if (format.value === 'pptx') download(new Blob([(await pptx()) as BlobPart], { type: MIME.pptx }), fileName(name, 'pptx'), MIME.pptx)
    else if (format.value === 'latex') {
      const { latexZip } = await import('../export/latex')
      download(new Blob([latexZip(report, images, withMethods.value ? await bib() : '') as BlobPart], { type: MIME.zip }), fileName(`${name} LaTeX`, 'zip'), MIME.zip)
    } else if (format.value === 'all') {
      const [{ zipSync }, { latexZip }] = await Promise.all([import('fflate'), import('../export/latex')])
      const base = fileName(name, '').slice(0, -1)
      const zip = zipSync({ [`${base}.docx`]: await docx(), [`${base}.pdf`]: await pdf(), [`${base}.pptx`]: await pptx(), [`${base} LaTeX.zip`]: latexZip(report, images, withMethods.value ? await bib() : '') })
      download(new Blob([zip as BlobPart], { type: MIME.zip }), fileName(name, 'zip'), MIME.zip)
    } else {
      const { reportToHtml } = await import('../export/printHtml')
      const urls = new Map<string, string>()
      for (const [id, png] of images) if (png) urls.set(id, `data:image/png;base64,${toBase64(png)}`)
      printHtml(reportToHtml(report, urls))
    }
    emit('message', { kind: 'ok', text: format.value === 'print' ? t('share.printDone') : t('share.reportDone') })
  } catch (e) {
    console.error(e)
    const overflow = e instanceof Error && e.message === 'poster'
    emit('message', { kind: overflow ? 'warn' : 'error', text: overflow ? t('share.posterTooMuch') : t('share.reportFailed') })
  } finally {
    busy.value = false
  }
}

function toBase64(bytes: Uint8Array) {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

/** Drukt af via een verborgen iframe; de HTML is door de site zelf gemaakt en volledig ge-escaped. */
function printHtml(html: string) {
  const frame = document.createElement('iframe')
  frame.setAttribute('sandbox', 'allow-modals allow-same-origin')
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'
  frame.srcdoc = html
  frame.onload = () => {
    frame.contentWindow?.focus()
    frame.contentWindow?.print()
    setTimeout(() => frame.remove(), 60_000)
  }
  document.body.appendChild(frame)
}

async function copyText(kind: 'methods' | 'citation') {
  const project = store.current.value
  if (!project) return
  const lang = locale.value === 'en' ? 'en' : 'nl'
  const year = new Date().getFullYear()
  const text = kind === 'methods' ? methodsParagraphs(project, lang, version, year).join('\n\n') : citation(lang, version, year).apa
  try {
    await navigator.clipboard.writeText(text)
    emit('message', { kind: 'ok', text: kind === 'methods' ? t('share.methodsCopied') : t('share.citationCopied') })
  } catch {
    emit('message', { kind: 'error', text: t('share.copyTextFailed') })
  }
}
</script>

<template>
  <section>
    <h3>{{ $t('share.reportTitle') }}</h3>
    <p class="hint">{{ $t('share.reportHint') }}</p>
    <label class="fl">
      {{ $t('share.format') }}
      <select v-model="format" class="in">
        <option v-for="f in FORMATS" :key="f" :value="f">{{ $t(`share.formats.${f}`) }}</option>
      </select>
    </label>
    <div v-if="format === 'poster'" class="row">
      <select v-model="posterSize" class="in" :aria-label="$t('share.posterSize')">
        <option v-for="s in ['A0', 'A1', 'A2']" :key="s" :value="s">{{ s }}</option>
      </select>
      <select v-model.number="posterColumns" class="in" :aria-label="$t('share.posterColumns')">
        <option v-for="n in [2, 3, 4]" :key="n" :value="n">{{ $t('share.columnsN', { n }) }}</option>
      </select>
    </div>
    <label v-if="format !== 'poster'" class="check"><input v-model="withNotes" type="checkbox" />{{ $t('share.withNotes') }}</label>
    <label v-if="format !== 'poster'" class="check"><input v-model="withData" type="checkbox" />{{ $t('share.withData') }}</label>
    <label class="check"><input v-model="withMethods" type="checkbox" />{{ $t('share.withMethods') }}</label>
    <button class="btn" :disabled="busy" @click="make">{{ busy ? $t('share.wordBusy') : $t('share.make') }}</button>
    <div class="row">
      <button class="link" @click="copyText('methods')">{{ $t('share.copyMethods') }}</button>
      <button class="link" @click="copyText('citation')">{{ $t('share.copyCitation') }}</button>
    </div>
  </section>
</template>

<style scoped>
section { display: flex; flex-direction: column; align-items: flex-start; gap: 6px; padding: 10px 0; border-bottom: 1px solid var(--border-faint); }
h3 { margin: 0; font-size: 0.8125rem; font-weight: 700; }
.hint { margin: 0; font-size: 0.75rem; line-height: 1.45; color: var(--muted); }
.check { display: flex; align-items: center; gap: 6px; font-size: 0.8125rem; }
.check input { accent-color: var(--accent); }
.fl { display: flex; flex-direction: column; gap: 4px; font-size: 0.75rem; font-weight: 600; color: var(--text-2); }
.row { display: flex; gap: 8px; flex-wrap: wrap; }
.in { height: 30px; border: 1px solid var(--border-strong); border-radius: 8px; padding: 0 8px; font-size: 0.8125rem; background: var(--surface); }
.btn { height: 32px; padding: 0 12px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); font-size: 0.8125rem; font-weight: 600; color: var(--accent-dark); }
.btn:hover:not(:disabled) { background: var(--accent-light); }
.btn:disabled { opacity: .6; }
.link { border: 0; background: none; padding: 0; font-size: 0.75rem; color: var(--accent-dark); text-decoration: underline; }
</style>
