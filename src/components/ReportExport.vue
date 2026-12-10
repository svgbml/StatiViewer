<script setup lang="ts">
import { printHtml } from '../print'
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { download, fileName } from '../data/download'
import { citation, methodsParagraphs } from '../export/methods'
import { type ReportWords, buildReport } from '../export/report'
import { reportChecks, resultsText } from '../export/results'
import type { Lang } from '../i18n'
import en from '../locales/en.json'
import nl from '../locales/nl.json'
import { store } from '../store'
import { tableWords } from '../tables/words'

/** Het verslag in Word, PDF, PowerPoint of LaTeX, alles tegelijk, als poster of om af te drukken (v0.35.0). */
const emit = defineEmits<{ message: [{ kind: 'ok' | 'warn' | 'error'; text: string }] }>()
const { t, locale } = useI18n()

type Format = 'docx' | 'pdf' | 'pptx' | 'latex' | 'markdown' | 'quarto' | 'gdocs' | 'all' | 'poster' | 'print'
const FORMATS: Format[] = ['docx', 'pdf', 'pptx', 'latex', 'markdown', 'quarto', 'gdocs', 'all', 'poster', 'print']
const format = ref<Format>('docx')
const withNotes = ref(true)
const withData = ref(false)
const withMethods = ref(true)
const withOutline = ref(false)
// De controlelijst (v0.52.0) leest het project bij elke wijziging opnieuw.
const checks = computed(() => (store.current.value ? reportChecks(store.current.value) : []))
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
    introduction: t('results.introduction', {}, o),
    introHint: t('results.introHint', {}, o),
    discussion: t('results.discussion', {}, o),
    discussionHint: t('results.discussionHint', {}, o),
  }
}

const MIME = {
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  pdf: 'application/pdf',
  zip: 'application/zip',
}

/** Het verslag als HTML met de figuren erin, voor het klembord (Google Docs, v0.53.0). */
async function reportHtml() {
  const project = store.current.value!
  const report = buildReport(project, { site: locale.value, words, notes: withNotes.value, data: withData.value, methods: withMethods.value, outline: withOutline.value, version })
  const [{ renderAll }, { reportToHtml }] = await Promise.all([import('../export/render'), import('../export/printHtml')])
  const images = await renderAll(report, 15, 150)
  const urls = new Map<string, string>()
  for (const [id, png] of images) if (png) urls.set(id, `data:image/png;base64,${toBase64(png)}`)
  return reportToHtml(report, urls)
}

async function copyForDocs() {
  busy.value = true
  try {
    if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) throw new Error('clipboard')
    // De belofte meteen aan het klembord geven: Safari wil de aanroep direct bij de klik.
    const html = reportHtml()
    const text = html.then((h) => new DOMParser().parseFromString(h, 'text/html').body.innerText)
    await navigator.clipboard.write([new ClipboardItem({ 'text/html': html.then((h) => new Blob([h], { type: 'text/html' })), 'text/plain': text.then((t) => new Blob([t], { type: 'text/plain' })) })])
    emit('message', { kind: 'ok', text: t('share.docsCopied') })
  } catch (e) {
    console.error(e)
    emit('message', { kind: 'error', text: t('share.copyTextFailed') })
  } finally {
    busy.value = false
  }
}

async function make() {
  const project = store.current.value
  if (!project || busy.value) return
  if (format.value === 'gdocs') return copyForDocs()
  busy.value = true
  const name = t('share.reportFile', { name: project.name })
  try {
    const { renderAll } = await import('../export/render')
    const poster = format.value === 'poster'
    const report = buildReport(project, { site: locale.value, words, notes: withNotes.value && !poster, data: withData.value && !poster, methods: withMethods.value, outline: withOutline.value && !poster, version })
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
    } else if (format.value === 'markdown' || format.value === 'quarto') {
      const { markdownZip } = await import('../export/markdown')
      const quarto = format.value === 'quarto'
      const base = fileName(name, '').slice(0, -1)
      download(new Blob([markdownZip(report, images, quarto, base) as BlobPart], { type: MIME.zip }), fileName(`${name} ${quarto ? 'Quarto' : 'Markdown'}`, 'zip'), MIME.zip)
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

/** Naar andere programma's (v0.53.0): Excel met formules en een R- of Python-script. */
async function exportOther(kind: 'excel' | 'python' | 'r') {
  const project = store.current.value
  if (!project) return
  const lang = locale.value === 'en' ? 'en' : 'nl'
  try {
    if (kind === 'excel') {
      const { writeFormulaWorkbook } = await import('../export/excelFormulas')
      const type = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      download(new Blob([writeFormulaWorkbook(project, lang)], { type }), fileName(project.name, 'xlsx'), type)
    } else {
      const { analysisScript } = await import('../export/scripts')
      download(new Blob([analysisScript(project, kind, lang, version)], { type: 'text/plain' }), fileName(project.name, kind === 'python' ? 'py' : 'R'), 'text/plain')
    }
    emit('message', { kind: 'ok', text: t('share.otherDone') })
  } catch (e) {
    console.error(e)
    emit('message', { kind: 'error', text: t('share.reportFailed') })
  }
}

function toBase64(bytes: Uint8Array) {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

async function copyText(kind: 'methods' | 'citation' | 'results') {
  const project = store.current.value
  if (!project) return
  const lang = locale.value === 'en' ? 'en' : 'nl'
  const year = new Date().getFullYear()
  const text = kind === 'methods' ? methodsParagraphs(project, lang, version, year).join('\n\n') : kind === 'results' ? resultsText(project, locale.value) : citation(lang, version, year).apa
  if (!text) return emit('message', { kind: 'warn', text: t('share.noResults') })
  try {
    await navigator.clipboard.writeText(text)
    emit('message', { kind: 'ok', text: kind === 'methods' ? t('share.methodsCopied') : kind === 'results' ? t('share.resultsCopied') : t('share.citationCopied') })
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
    <label v-if="format !== 'poster'" class="check"><input v-model="withOutline" type="checkbox" />{{ $t('share.withOutline') }}</label>
    <label v-if="format !== 'poster' && !withOutline" class="check"><input v-model="withData" type="checkbox" />{{ $t('share.withData') }}</label>
    <label class="check"><input v-model="withMethods" type="checkbox" />{{ $t('share.withMethods') }}</label>
    <button class="btn" :disabled="busy" @click="make">{{ busy ? $t('share.wordBusy') : $t('share.make') }}</button>
    <div class="row">
      <button class="link" @click="copyText('methods')">{{ $t('share.copyMethods') }}</button>
      <button class="link" @click="copyText('results')">{{ $t('share.copyResults') }}</button>
      <button class="link" @click="copyText('citation')">{{ $t('share.copyCitation') }}</button>
    </div>
    <h3 class="sub">{{ $t('share.otherTitle') }}</h3>
    <p class="hint">{{ $t('share.otherHint') }}</p>
    <div class="row">
      <button class="btn" @click="exportOther('excel')">{{ $t('share.excelFormulas') }}</button>
      <button class="btn" @click="exportOther('r')">{{ $t('share.rScript') }}</button>
      <button class="btn" @click="exportOther('python')">{{ $t('share.pythonScript') }}</button>
    </div>
    <details class="checklist">
      <summary>{{ $t('results.checklist') }} <span class="n">{{ checks.filter((c) => c.ok).length }}/{{ checks.length }}</span></summary>
      <p class="hint">{{ $t('results.checklistHint') }}</p>
      <ul>
        <li v-for="c in checks" :key="c.key" :class="{ ok: c.ok }">
          <span aria-hidden="true">{{ c.ok ? '✓' : '!' }}</span>
          <span>
            {{ $t(`results.checks.${c.key}`) }}<span class="sr-only">: {{ c.ok ? $t('results.okAll') : '' }}</span>
            <small v-if="!c.ok">{{ c.items.slice(0, 6).join(', ') }}{{ c.items.length > 6 ? ' …' : '' }}</small>
          </span>
        </li>
      </ul>
    </details>
  </section>
</template>

<style scoped>
section { display: flex; flex-direction: column; align-items: flex-start; gap: 6px; padding: 10px 0; border-bottom: 1px solid var(--border-faint); }
h3 { margin: 0; font-size: 0.8125rem; font-weight: 700; }
h3.sub { margin-top: 6px; }
.hint { margin: 0; font-size: 0.75rem; line-height: 1.45; color: var(--muted); }
.check { display: flex; align-items: center; gap: 6px; font-size: 0.8125rem; }
.check input { accent-color: var(--accent); }
.fl { display: flex; flex-direction: column; gap: 4px; font-size: 0.75rem; font-weight: 600; color: var(--text-2); }
.row { display: flex; gap: 8px; flex-wrap: wrap; }
.in { height: 30px; border: 1px solid var(--border-strong); border-radius: 8px; padding: 0 8px; font-size: 0.8125rem; background: var(--surface); }
.btn { height: 32px; padding: 0 12px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); font-size: 0.8125rem; font-weight: 600; color: var(--accent-dark); }
.btn:hover:not(:disabled) { background: var(--accent-light); }
.btn:disabled { opacity: .6; }
.checklist { width: 100%; font-size: 0.8125rem; }
.checklist summary { cursor: pointer; font-weight: 600; }
.checklist .n { font-weight: 400; color: var(--muted); }
.checklist ul { list-style: none; margin: 6px 0 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
.checklist li { display: flex; gap: 6px; align-items: baseline; }
.checklist li > span:first-child { width: 14px; flex: none; font-weight: 700; color: var(--warn-text, #92400E); }
.checklist li.ok > span:first-child { color: var(--accent-dark); }
.checklist small { display: block; color: var(--muted); }
.link { border: 0; background: none; padding: 0; font-size: 0.75rem; color: var(--accent-dark); text-decoration: underline; }
</style>
