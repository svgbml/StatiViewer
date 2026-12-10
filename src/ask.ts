import { CHART_TYPES, type ChartType, newChart, seriesOptions } from './charts/builder'
import type { Dataset } from './data/dataset'
import type { Project } from './projects'
import { TEST_KINDS, TWO_SERIES, type TestKind, newTest } from './stats/testOut'

/**
 * Vragen in gewone taal (v0.56.0, ADR 0048). Eerst probeert de site de vraag zelf te begrijpen; dat
 * gebeurt helemaal in de browser. Lukt dat niet en heb je zelf een AI-sleutel ingevuld, dan gaan de vraag
 * en de kolomnamen (geen meetwaarden) naar Claude. Beide wegen geven een `Intent`, die hier gecontroleerd
 * wordt voordat er iets in het project komt.
 */

export type Intent =
  | { kind: 'chart'; type: ChartType; x: string | null; y: string[] }
  | { kind: 'test'; test: TestKind; series: string[] }

// ---------- Zelf begrijpen ----------

/** Woorden per grafieksoort, Nederlands en Engels; de eerste die past, wint. */
const CHART_WORDS: [ChartType, RegExp][] = [
  ['histogram', /histogram|frequentieverdeling|frequency/],
  ['boxplot', /box ?plot|boxdiagram|snorrendoos/],
  ['violin', /viool|violin/],
  ['beeswarm', /beeswarm|bijenzwerm|zwermdiagram/],
  ['pie', /taart|cirkeldiagram|\bpie\b/],
  ['qq', /\bq-?q\b/],
  ['volcano', /vulkaan|volcano/],
  ['bar', /staaf|staven|kolomdiagram|\bbar ?(chart|graph|plot)?\b|\bbarchart/],
  ['line', /lijndiagram|lijngrafiek|line ?(chart|graph|plot)|verloop|in de tijd|over time/],
  ['scatter', /spreiding|scatter|puntenwolk|puntgrafiek|xy-?(diagram|grafiek)/],
]

/** Woorden per toets; de bijzondere eerst, zodat ‘gepaarde t-toets’ geen gewone t-toets wordt. */
const TEST_WORDS: [TestKind, RegExp][] = [
  ['paired', /gepaard|paired|voor en na|before and after/],
  ['mannwhitney', /mann.?whitney|wilcoxon rank.?sum/],
  ['wilcoxon', /wilcoxon/],
  ['kruskal', /kruskal/],
  ['spearman', /spearman|rangcorrelatie|rank correlation/],
  ['pearson', /pearson|correlatie|correlation|samenhang|verband/],
  ['fisher', /fisher/],
  ['chisq', /\bchi\b|chi-?kwadraat|chi-?square|χ/],
  ['blandaltman', /bland.?altman/],
  ['anova', /anova|variantieanalyse/],
  ['ttest', /t-?toets|t-?test|student/],
]
/** Een vraag om te vergelijken, zonder naam van een toets. */
const COMPARE = /verschil|vergelijk|significant|compare|differen|verschillen/

/** Woorden die zeggen dat wat erna komt op de x-as hoort. */
const X_AFTER = /\b(per|tegen|tegenover|versus|vs\.?|by|against|over|op de x-as|on the x-axis|als functie van|as a function of)\s+$/

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Waar in de vraag een kolom of groep genoemd wordt; langere namen eerst, zodat ‘Groei 2’ niet ‘Groei’ wordt. */
function mentions(ds: Dataset, q: string) {
  const opts = seriesOptions(ds)
    .map((o) => ({ ref: o.value, kind: o.kind, name: (o.value.startsWith('g:') ? ds.groups.find((g) => `g:${g.id}` === o.value)?.name : ds.columns.find((c) => `c:${c.id}` === o.value)?.name) ?? '' }))
    .filter((o) => o.name.trim())
    .sort((a, b) => b.name.length - a.name.length)
  const taken: [number, number][] = []
  const out: { ref: string; kind: string; at: number }[] = []
  for (const o of opts) {
    const re = new RegExp(`(^|[^\\p{L}\\p{N}])${escape(o.name.trim().toLowerCase())}(?=$|[^\\p{L}\\p{N}])`, 'u')
    const m = re.exec(q)
    if (!m) continue
    const at = m.index + m[1]!.length
    const end = at + o.name.trim().length
    if (taken.some(([a, b]) => at < b && end > a)) continue
    taken.push([at, end])
    out.push({ ref: o.ref, kind: o.kind, at })
  }
  return out.sort((a, b) => a.at - b.at)
}

/** De vraag zelf begrijpen. Null als er geen grafiek of toets in herkend wordt. */
export function understand(ds: Dataset, question: string): Intent | null {
  const q = question.toLowerCase().replace(/\s+/g, ' ').trim()
  if (!q) return null
  const found = mentions(ds, q)
  const isX = (m: { at: number }) => X_AFTER.test(q.slice(0, m.at))
  const xMention = found.find(isX)
  const others = found.filter((m) => m !== xMention)

  const test = TEST_WORDS.find(([, re]) => re.test(q))?.[0]
  const chart = CHART_WORDS.find(([, re]) => re.test(q))?.[0]
  if (test || (!chart && COMPARE.test(q))) {
    const numbers = found.filter((m) => m.kind === 'number').map((m) => m.ref)
    const kind = test ?? (numbers.length > 2 ? 'anova' : 'ttest')
    return { kind: 'test', test: kind, series: numbers }
  }
  if (!chart) return null
  return { kind: 'chart', type: chart, x: xMention?.ref ?? null, y: others.filter((m) => m.kind === 'number').map((m) => m.ref) }
}

// ---------- Controleren en toepassen ----------

/** Alleen bekende soorten en kolommen van deze dataset; anders null. */
export function checkIntent(ds: Dataset, raw: unknown): Intent | null {
  if (!raw || typeof raw !== 'object') return null
  const v = raw as Record<string, unknown>
  const refs = new Set(seriesOptions(ds).map((o) => o.value))
  const numeric = new Set(seriesOptions(ds).filter((o) => o.kind === 'number').map((o) => o.value))
  const list = (x: unknown, ok: Set<string>) => (Array.isArray(x) ? [...new Set(x.filter((r): r is string => typeof r === 'string' && ok.has(r)))] : [])
  if (v.kind === 'chart' && CHART_TYPES.includes(v.type as ChartType) && v.type !== 'photo') {
    const x = typeof v.x === 'string' && refs.has(v.x) ? v.x : null
    return { kind: 'chart', type: v.type as ChartType, x, y: list(v.y, numeric).filter((r) => r !== x) }
  }
  if (v.kind === 'test' && TEST_KINDS.includes(v.test as TestKind)) return { kind: 'test', test: v.test as TestKind, series: list(v.series, numeric) }
  return null
}

export interface Made {
  kind: 'chart' | 'test'
  id: string
  name: string
}

/** Maakt de grafiek of toets en zet hem open. Wat niet genoemd is, kiest de site zelf, net als bij ‘Nieuwe grafiek’. */
export function applyIntent(project: Project, ds: Dataset, intent: Intent, names: { chart: string; test: string }): Made {
  if (intent.kind === 'chart') {
    const chart = newChart(ds, intent.type, names.chart)
    if (intent.x) chart.x = intent.x
    if (intent.y.length) chart.y = intent.y
    ;(project.charts ??= []).push(chart)
    ds.currentOutput = chart.id
    return { kind: 'chart', id: chart.id, name: chart.name }
  }
  const test = newTest(ds, intent.test, names.test)
  const need = TWO_SERIES.includes(intent.test) ? 2 : intent.test === 'anova2' ? 1 : 2
  if (intent.series.length >= need) test.series = TWO_SERIES.includes(intent.test) ? intent.series.slice(0, 2) : intent.series
  ;(project.tests ??= []).push(test)
  ds.currentOutput = test.id
  return { kind: 'test', id: test.id, name: test.name }
}

export type AskResult =
  | { ok: true; made: Made; via: 'local' | 'claude'; answer: string }
  | { ok: false; reason: 'notUnderstood' | 'needKey' | 'failed'; answer: string }

/**
 * De hele vraag: eerst zelf begrijpen, dan (alleen met een sleutel) Claude. Zonder sleutel gaat er
 * niets naar buiten.
 */
export async function ask(project: Project, ds: Dataset, question: string, names: { chart: string; test: string }, key = getKey()): Promise<AskResult> {
  const local = understand(ds, question)
  if (local) return { ok: true, made: applyIntent(project, ds, local, names), via: 'local', answer: '' }
  if (!key) return { ok: false, reason: 'needKey', answer: '' }
  try {
    const { intent, answer } = await askClaude(ds, question, key)
    if (!intent) return { ok: false, reason: 'notUnderstood', answer }
    return { ok: true, made: applyIntent(project, ds, intent, names), via: 'claude', answer }
  } catch (e) {
    console.error(e)
    return { ok: false, reason: 'failed', answer: '' }
  }
}

// ---------- Met een eigen sleutel: Claude ----------

const KEY = 'stativiewer-ai-key'
export const getKey = () => {
  try {
    return localStorage.getItem(KEY) ?? ''
  } catch {
    return ''
  }
}
export const setKey = (key: string) => {
  try {
    if (key.trim()) localStorage.setItem(KEY, key.trim())
    else localStorage.removeItem(KEY)
  } catch {
    // Geen opslag: dan geldt de sleutel alleen niet na herladen.
  }
}

export const MODEL = 'claude-opus-5-5'

/** Wat er naar Claude gaat: de namen, eenheden en soorten van de kolommen, nooit de waarden. */
export function describeDataset(ds: Dataset) {
  return seriesOptions(ds).map((o) => ({ ref: o.value, label: o.label, kind: o.kind }))
}

const SCHEMA = {
  type: 'object',
  properties: {
    kind: { type: 'string', enum: ['chart', 'test', 'none'] },
    type: { type: 'string', enum: [...CHART_TYPES.filter((t) => t !== 'photo'), ''] },
    x: { type: 'string', description: 'ref of the x column, or empty' },
    y: { type: 'array', items: { type: 'string' } },
    test: { type: 'string', enum: [...TEST_KINDS, ''] },
    series: { type: 'array', items: { type: 'string' } },
    answer: { type: 'string', description: 'One short sentence for the user, in their language: what you made, or why nothing fits.' },
  },
  required: ['kind', 'type', 'x', 'y', 'test', 'series', 'answer'],
  additionalProperties: false,
}

const SYSTEM = `You turn a student's question about their lab data into one chart or one statistical test in a data tool.
You only see the column names, units and kinds, never the values. Use only the refs listed.
For a chart: set kind "chart", type, x (a ref, or "" to let the tool choose) and y (refs of measured values; [] to let the tool choose).
For a test: set kind "test", test and series (refs of the measured series to compare or correlate).
If the question asks for something else, set kind "none" and explain briefly in "answer".
Write "answer" in the language of the question.`

/**
 * Stelt de vraag aan Claude met de sleutel van de gebruiker. De SDK wordt pas hier geladen, zodat er
 * zonder sleutel niets van in de pagina komt.
 */
export async function askClaude(ds: Dataset, question: string, key: string): Promise<{ intent: Intent | null; answer: string }> {
  const { default: Anthropic } = await import('@anthropic-ai/sdk')
  // De sleutel is van de gebruiker zelf en blijft in deze browser; er is geen server van StatiViewer.
  const client = new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true })
  const response = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 4096,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
    system: SYSTEM,
    messages: [{ role: 'user', content: `Columns: ${JSON.stringify(describeDataset(ds))}\n\nQuestion: ${question}` }],
  })
  if (response.stop_reason === 'refusal') return { intent: null, answer: '' }
  const text = response.content.find((b) => b.type === 'text')
  if (!text || text.type !== 'text') return { intent: null, answer: '' }
  let parsed: Record<string, unknown>
  try {
    parsed = JSON.parse(text.text) as Record<string, unknown>
  } catch {
    return { intent: null, answer: '' }
  }
  return { intent: checkIntent(ds, parsed), answer: typeof parsed.answer === 'string' ? parsed.answer.slice(0, 300) : '' }
}
