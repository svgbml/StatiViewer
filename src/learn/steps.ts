import type { Dataset } from '../data/dataset'
import { decimalsOf, significant } from '../format'
import { jStat } from '../stats/dist'
import { kruskal, mannWhitney, pearson, rank, spearman, wilcoxon } from '../stats/nonparam'
import { type TestOut, formatP, goodnessFor, runTest, testInput, testSeriesNames, DUTCH_TEST } from '../stats/testOut'
import { permutationTest } from '../stats/moretests'
import { anova, chiSquare, tTestIndependent, tTestPaired } from '../stats/tests'
import { blandAltman, compareSlopes, fisherExact, rmAnova, twoWayAnova } from '../stats/tests2'
import { parseNumber } from '../data/dataset'

/**
 * Formules met tussenstappen (v0.37.0, ADR 0029). Elke stap heeft een omschrijving (learn.steps.<key> in
 * de vertaalbestanden), de algemene formule en de ingevulde formule met de uitkomst. De laatste stappen
 * komen uit dezelfde functies als de toets zelf, zodat de uitkomst altijd gelijk is aan wat de site toont.
 */
export interface Step {
  key: string
  params?: Record<string, string>
  formula: string
  filled: string
}

/** Een vraag in de oefenmodus: wat de student zelf uitrekent. */
export interface Question {
  id: string
  symbol: string
  truth: number
}

export interface Worked {
  steps: Step[]
  questions: Question[]
  /** De p-waarde, voor de vraag of de uitkomst significant is. */
  p: number | null
}

const sum = (v: number[]) => v.reduce((s, x) => s + x, 0)
const mean = (v: number[]) => sum(v) / v.length
const sqDev = (v: number[], m = mean(v)) => sum(v.map((x) => (x - m) ** 2))

/** Een getal voor in een stap: vier significante cijfers, maar nooit minder dan de gehele cijfers plus één. */
export function show(v: number, locale: string) {
  if (!Number.isFinite(v)) return v > 0 ? '∞' : '–'
  if (Number.isInteger(v) && Math.abs(v) < 1e7) return String(v).replace('-', '−')
  const whole = v === 0 ? 1 : Math.floor(Math.log10(Math.abs(v))) + 1
  return significant(v, Math.min(10, Math.max(4, whole + 1)), locale).replace('-', '−')
}

/** Hoogstens zes termen; daarna een beletselteken. */
function terms(items: string[], sep = ' + ') {
  return items.length <= 6 ? items.join(sep) : [...items.slice(0, 3), '…', ...items.slice(-2)].join(sep)
}

function pStep(p: number, locale: string, formula: string): Step {
  return { key: 'p', formula, filled: p < 0.001 ? `p ${formatP(p, locale)}` : `p = ${formatP(p, locale)}` }
}

/** Gemiddelde, SD, SEM en mediaan van één reeks. */
export function describeSteps(values: number[], locale: string): Worked | null {
  const n = values.length
  if (n < 2) return null
  const f = (v: number) => show(v, locale)
  const total = sum(values)
  const m = total / n
  const ss = sqDev(values, m)
  const variance = ss / (n - 1)
  const sd = Math.sqrt(variance)
  const sorted = [...values].sort((a, b) => a - b)
  const mid = n >> 1
  const median = n % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2
  return {
    steps: [
      { key: 'sum', formula: 'Σx', filled: `${terms(values.map(f))} = ${f(total)}` },
      { key: 'mean', formula: 'x̄ = Σx / n', filled: `${f(total)} / ${n} = ${f(m)}` },
      { key: 'ss', formula: 'Σ(x − x̄)²', filled: `${terms(values.map((x) => `(${f(x)} − ${f(m)})²`))} = ${f(ss)}` },
      { key: 'var', formula: 's² = Σ(x − x̄)² / (n − 1)', filled: `${f(ss)} / ${n - 1} = ${f(variance)}` },
      { key: 'sd', formula: 's = √s²', filled: `√${f(variance)} = ${f(sd)}` },
      { key: 'sem', formula: 'SE = s / √n', filled: `${f(sd)} / √${n} = ${f(sd / Math.sqrt(n))}` },
      { key: 'sorted', formula: 'x₍₁₎ ≤ x₍₂₎ ≤ … ≤ x₍ₙ₎', filled: terms(sorted.map(f), '; ') },
      {
        key: n % 2 ? 'medianOdd' : 'medianEven',
        formula: n % 2 ? 'x₍₍ₙ₊₁₎/₂₎' : '(x₍ₙ/₂₎ + x₍ₙ/₂₊₁₎) / 2',
        filled: n % 2 ? f(median) : `(${f(sorted[mid - 1]!)} + ${f(sorted[mid]!)}) / 2 = ${f(median)}`,
      },
    ],
    questions: [
      { id: 'mean', symbol: 'x̄', truth: m },
      { id: 'sd', symbol: 's', truth: sd },
      { id: 'sem', symbol: 'SE', truth: sd / Math.sqrt(n) },
      { id: 'median', symbol: 'M', truth: median },
    ],
    p: null,
  }
}

/** De tussenstappen van een toets op een dataset, of null als de toets niet kan. */
export function testSteps(ds: Dataset, test: TestOut, locale: string): Worked | null {
  const input = testInput(ds, test)
  if (!input) return null
  const names = testSeriesNames(ds, test)
  const f = (v: number) => show(v, locale)
  const steps: Step[] = []
  const add = (key: string, formula: string, filled: string, params?: Record<string, string>) => steps.push({ key, formula, filled, ...(params ? { params } : {}) })
  const report = runTest(ds, test, locale, DUTCH_TEST)
  const p = report?.p ?? null

  const groupBasics = (v: number[], i: number) => {
    const name = names[i] ?? String(i + 1)
    const sub = i < 9 ? '₁₂₃₄₅₆₇₈₉'[i]! : 'ⱼ'
    add('groupMean', `x̄${sub} = Σx / n${sub}`, `${f(sum(v))} / ${v.length} = ${f(mean(v))}`, { name })
    return name
  }

  switch (test.kind) {
    case 'ttest': {
      if (input.type !== 'two') return null
      const { a, b } = input
      const r = tTestIndependent(a, b, test.welch)
      if (!r) return null
      const [va, vb] = [sqDev(a) / (a.length - 1), sqDev(b) / (b.length - 1)]
      groupBasics(a, 0)
      add('groupVar', 's₁² = Σ(x − x̄₁)² / (n₁ − 1)', `${f(sqDev(a))} / ${a.length - 1} = ${f(va)}`, { name: names[0]! })
      groupBasics(b, 1)
      add('groupVar', 's₂² = Σ(x − x̄₂)² / (n₂ − 1)', `${f(sqDev(b))} / ${b.length - 1} = ${f(vb)}`, { name: names[1]! })
      let se: number
      if (test.welch) {
        const [qa, qb] = [va / a.length, vb / b.length]
        se = Math.sqrt(qa + qb)
        add('seWelch', 'SE = √(s₁²/n₁ + s₂²/n₂)', `√(${f(va)}/${a.length} + ${f(vb)}/${b.length}) = ${f(se)}`)
        add('dfWelch', 'df = (s₁²/n₁ + s₂²/n₂)² / [(s₁²/n₁)²/(n₁ − 1) + (s₂²/n₂)²/(n₂ − 1)]', `(${f(qa)} + ${f(qb)})² / [${f(qa)}²/${a.length - 1} + ${f(qb)}²/${b.length - 1}] = ${f(r.df)}`)
      } else {
        const df = a.length + b.length - 2
        const pooled = ((a.length - 1) * va + (b.length - 1) * vb) / df
        se = Math.sqrt(pooled * (1 / a.length + 1 / b.length))
        add('pooled', 'sₚ² = [(n₁ − 1)s₁² + (n₂ − 1)s₂²] / (n₁ + n₂ − 2)', `(${a.length - 1} · ${f(va)} + ${b.length - 1} · ${f(vb)}) / ${df} = ${f(pooled)}`)
        add('seStudent', 'SE = √(sₚ² · (1/n₁ + 1/n₂))', `√(${f(pooled)} · (1/${a.length} + 1/${b.length})) = ${f(se)}`)
        add('df', 'df = n₁ + n₂ − 2', `${a.length} + ${b.length} − 2 = ${df}`)
      }
      add('t', 't = (x̄₁ − x̄₂) / SE', `(${f(mean(a))} − ${f(mean(b))}) / ${f(se)} = ${f(r.t)}`)
      steps.push(pStep(r.p, locale, 'p = 2 · P(T ≥ |t|)'))
      return { steps, questions: [{ id: 't', symbol: 't', truth: r.t }, { id: 'df', symbol: 'df', truth: r.df }], p }
    }

    case 'paired': {
      if (input.type !== 'pairs') return null
      const { a, b } = input
      const r = tTestPaired(a, b)
      if (!r) return null
      const d = a.map((x, i) => x - b[i]!)
      const sd = Math.sqrt(sqDev(d) / (d.length - 1))
      const se = sd / Math.sqrt(d.length)
      add('diffs', 'dᵢ = xᵢ − yᵢ', terms(d.map(f), '; '), { a: names[0]!, b: names[1]! })
      add('meanDiff', 'd̄ = Σd / n', `${f(sum(d))} / ${d.length} = ${f(r.difference)}`)
      add('sdDiff', 's_d = √[Σ(d − d̄)² / (n − 1)]', `√(${f(sqDev(d))} / ${d.length - 1}) = ${f(sd)}`)
      add('sePaired', 'SE = s_d / √n', `${f(sd)} / √${d.length} = ${f(se)}`)
      add('df', 'df = n − 1', `${d.length} − 1 = ${r.df}`)
      add('t', 't = d̄ / SE', `${f(r.difference)} / ${f(se)} = ${f(r.t)}`)
      steps.push(pStep(r.p, locale, 'p = 2 · P(T ≥ |t|)'))
      return { steps, questions: [{ id: 't', symbol: 't', truth: r.t }, { id: 'df', symbol: 'df', truth: r.df }], p }
    }

    case 'anova': {
      if (input.type !== 'groups') return null
      const groups = input.groups.filter((g) => g.length)
      const r = anova(groups)
      if (!r) return null
      groups.forEach((g, i) => groupBasics(g, i))
      const N = sum(groups.map((g) => g.length))
      const grand = sum(groups.map(sum)) / N
      const ssb = sum(groups.map((g) => g.length * (mean(g) - grand) ** 2))
      const ssw = sum(groups.map((g) => sqDev(g)))
      add('grand', 'x̄ = Σx / N', `${f(sum(groups.map(sum)))} / ${N} = ${f(grand)}`)
      add('ssb', 'SSB = Σ nⱼ(x̄ⱼ − x̄)²', `${terms(groups.map((g) => `${g.length}(${f(mean(g))} − ${f(grand)})²`))} = ${f(ssb)}`)
      add('ssw', 'SSW = Σⱼ Σ(x − x̄ⱼ)²', `${terms(groups.map((g) => f(sqDev(g))))} = ${f(ssw)}`)
      add('dfAnova', 'df₁ = k − 1;  df₂ = N − k', `${groups.length} − 1 = ${r.dfBetween};  ${N} − ${groups.length} = ${r.dfWithin}`)
      add('msb', 'MSB = SSB / df₁', `${f(ssb)} / ${r.dfBetween} = ${f(ssb / r.dfBetween)}`)
      add('msw', 'MSW = SSW / df₂', `${f(ssw)} / ${r.dfWithin} = ${f(ssw / r.dfWithin)}`)
      add('F', 'F = MSB / MSW', `${f(ssb / r.dfBetween)} / ${f(ssw / r.dfWithin)} = ${f(r.F)}`)
      steps.push(pStep(r.p, locale, 'p = P(F(df₁, df₂) ≥ F)'))
      return { steps, questions: [{ id: 'F', symbol: 'F', truth: r.F }, { id: 'df1', symbol: 'df₁', truth: r.dfBetween }, { id: 'df2', symbol: 'df₂', truth: r.dfWithin }], p }
    }

    case 'rmanova': {
      if (input.type !== 'rm') return null
      const { data } = input
      const r = rmAnova(data)
      if (!r) return null
      const k = r.k
      const n = r.n
      const grand = mean(data.flat())
      const colMeans = Array.from({ length: k }, (_, j) => mean(data.map((row) => row[j]!)))
      const rowMeans = data.map(mean)
      colMeans.forEach((m, j) => add('groupMean', 'x̄ⱼ = Σx / n', `${f(m * n)} / ${n} = ${f(m)}`, { name: names[j] ?? String(j + 1) }))
      add('grand', 'x̄ = Σx / N', `${f(grand * n * k)} / ${n * k} = ${f(grand)}`)
      const ssCond = n * sum(colMeans.map((m) => (m - grand) ** 2))
      const ssSubj = k * sum(rowMeans.map((m) => (m - grand) ** 2))
      const ssTot = sqDev(data.flat(), grand)
      const ssErr = ssTot - ssCond - ssSubj
      add('ssCond', 'SS_cond = n · Σ(x̄ⱼ − x̄)²', `${n} · (${terms(colMeans.map((m) => `(${f(m)} − ${f(grand)})²`))}) = ${f(ssCond)}`)
      add('ssSubj', 'SS_subj = k · Σ(x̄ᵢ − x̄)²', `${k} · ${f(ssSubj / k)} = ${f(ssSubj)}`)
      add('ssTot', 'SS_tot = Σ(x − x̄)²', f(ssTot))
      add('ssErr', 'SS_err = SS_tot − SS_cond − SS_subj', `${f(ssTot)} − ${f(ssCond)} − ${f(ssSubj)} = ${f(ssErr)}`)
      add('dfRm', 'df₁ = k − 1;  df₂ = (k − 1)(n − 1)', `${k} − 1 = ${r.df1};  ${k - 1} · ${n - 1} = ${r.df2}`)
      add('F', 'F = (SS_cond / df₁) / (SS_err / df₂)', `(${f(ssCond)} / ${r.df1}) / (${f(ssErr)} / ${r.df2}) = ${f(r.F)}`)
      if (r.epsilon < 0.9995) add('gg', 'df₁ · ε;  df₂ · ε', `ε = ${f(r.epsilon)}: ${f(r.df1 * r.epsilon)};  ${f(r.df2 * r.epsilon)}`)
      steps.push(pStep(r.pGG, locale, 'p = P(F(df₁, df₂) ≥ F)'))
      return { steps, questions: [{ id: 'F', symbol: 'F', truth: r.F }, { id: 'df1', symbol: 'df₁', truth: r.df1 }, { id: 'df2', symbol: 'df₂', truth: r.df2 }], p }
    }

    case 'anova2': {
      if (input.type !== 'factorial') return null
      const r = twoWayAnova(input.y, input.A, input.B)
      if (!r) return null
      const err = r.rows.find((x) => x.source === 'error')!
      const label = (src: string) => (src === 'A' ? input.factorNames[0] : src === 'B' ? input.factorNames[1] : `${input.factorNames[0]} × ${input.factorNames[1]}`)
      add('msErr', 'MS_res = SS_res / df_res', `${f(err.ss)} / ${err.df} = ${f(err.ss / err.df)}`)
      const questions: Question[] = []
      r.rows
        .filter((x) => x.source !== 'error')
        .forEach((x) => {
          const name = label(x.source)
          add('msEffect', 'MS = SS / df', `${f(x.ss)} / ${x.df} = ${f(x.ss / x.df)}`, { name })
          add('fEffect', 'F = MS / MS_res', `${f(x.ss / x.df)} / ${f(err.ss / err.df)} = ${f(x.F!)}`, { name })
          questions.push({ id: `F${x.source}`, symbol: `F (${name})`, truth: x.F! })
        })
      steps.unshift({ key: 'typeII', formula: 'SS_A = SSE(B) − SSE(A + B)', filled: '' })
      steps.push(pStep(r.rows[0]!.p!, locale, 'p = P(F(df, df_res) ≥ F)'))
      return { steps, questions, p }
    }

    case 'ancova': {
      if (input.type !== 'slopes') return null
      const r = compareSlopes(input.groups)
      if (!r) return null
      const parts = input.groups.map((g) => {
        const mx = mean(g.x)
        const my = mean(g.y)
        const sxx = sqDev(g.x, mx)
        const sxy = sum(g.x.map((x, i) => (x - mx) * (g.y[i]! - my)))
        const syy = sqDev(g.y, my)
        return { sxx, sxy, syy, n: g.x.length }
      })
      parts.forEach((q, i) => add('slope', 'bⱼ = Sxy / Sxx', `${f(q.sxy)} / ${f(q.sxx)} = ${f(q.sxy / q.sxx)}`, { name: names[i + 1] ?? String(i + 1) }))
      const N = sum(parts.map((q) => q.n))
      const k = parts.length
      const [Sxx, Sxy, Syy] = [sum(parts.map((q) => q.sxx)), sum(parts.map((q) => q.sxy)), sum(parts.map((q) => q.syy))]
      const sseSep = sum(parts.map((q) => q.syy - q.sxy ** 2 / q.sxx))
      const sseCommon = Syy - Sxy ** 2 / Sxx
      add('commonSlope', 'b = ΣSxy / ΣSxx', `${f(Sxy)} / ${f(Sxx)} = ${f(Sxy / Sxx)}`)
      add('sseSep', 'SSE₁ = Σ(Syy − Sxy² / Sxx)', f(sseSep))
      add('sseCommon', 'SSE₂ = ΣSyy − (ΣSxy)² / ΣSxx', `${f(Syy)} − ${f(Sxy)}² / ${f(Sxx)} = ${f(sseCommon)}`)
      add('fSlopes', 'F = [(SSE₂ − SSE₁) / (k − 1)] / [SSE₁ / (N − 2k)]', `[(${f(sseCommon)} − ${f(sseSep)}) / ${k - 1}] / [${f(sseSep)} / ${N - 2 * k}] = ${f(r.F)}`)
      const all = { x: input.groups.flatMap((g) => g.x), y: input.groups.flatMap((g) => g.y) }
      const mx = mean(all.x)
      const my = mean(all.y)
      const sseLine = sqDev(all.y, my) - sum(all.x.map((x, i) => (x - mx) * (all.y[i]! - my))) ** 2 / sqDev(all.x, mx)
      add('sseLine', 'SSE₃ = Syy − Sxy² / Sxx', f(sseLine))
      add('fLevel', 'F = [(SSE₃ − SSE₂) / (k − 1)] / [SSE₂ / (N − k − 1)]', `[(${f(sseLine)} − ${f(sseCommon)}) / ${k - 1}] / [${f(sseCommon)} / ${N - k - 1}] = ${f(r.Fi)}`)
      steps.push(pStep(r.p, locale, 'p = P(F(k − 1, N − 2k) ≥ F)'))
      return { steps, questions: [{ id: 'Fslopes', symbol: 'F', truth: r.F }], p }
    }

    case 'mannwhitney': {
      if (input.type !== 'two') return null
      const { a, b } = input
      const r = mannWhitney(a, b)
      if (!r) return null
      const { ranks } = rank([...a, ...b])
      const R1 = sum(ranks.slice(0, a.length))
      const R2 = sum(ranks.slice(a.length))
      const [n1, n2] = [a.length, b.length]
      add('ranks', '1, 2, …, N', terms(ranks.map(f), '; '))
      add('rankSum', 'R₁', `${terms(ranks.slice(0, n1).map(f))} = ${f(R1)}`, { name: names[0]! })
      add('rankSum', 'R₂', `${terms(ranks.slice(n1).map(f))} = ${f(R2)}`, { name: names[1]! })
      add('u1', 'U₁ = R₁ − n₁(n₁ + 1) / 2', `${f(R1)} − ${n1} · ${n1 + 1} / 2 = ${f(r.statistic)}`)
      add('u2', 'U₂ = n₁ · n₂ − U₁', `${n1} · ${n2} − ${f(r.statistic)} = ${f(n1 * n2 - r.statistic)}`)
      if (r.exact) add('exact', '', '')
      else add('zU', `z = (max(U₁, U₂) − n₁n₂/2 − ${f(0.5)}) / σ`, `z = ${f(r.z!)}`)
      steps.push(pStep(r.p, locale, r.exact ? 'p = 2 · P(U ≥ max(U₁, U₂))' : 'p = 2 · P(Z ≥ z)'))
      return { steps, questions: [{ id: 'U', symbol: 'U', truth: r.statistic }], p }
    }

    case 'permutation': {
      if (input.type !== 'two') return null
      const { a, b } = input
      const r = permutationTest(a, b)
      if (!r) return null
      const ma = sum(a) / a.length
      const mb = sum(b) / b.length
      add('meanDiff', 'Δ = x̄₁ − x̄₂', `${f(ma)} − ${f(mb)} = ${f(r.diff)}`)
      add(r.exact ? 'permAll' : 'permRandom', '', '', { k: String(r.permutations) })
      steps.push(pStep(r.p, locale, 'p = 2 · min(P(Δ* ≤ Δ), P(Δ* ≥ Δ))'))
      return { steps, questions: [{ id: 'diff', symbol: 'Δ', truth: r.diff }], p }
    }

    case 'wilcoxon': {
      if (input.type !== 'pairs') return null
      const { a, b } = input
      const r = wilcoxon(a, b)
      if (!r) return null
      const d = a.map((x, i) => x - b[i]!).filter((v) => v !== 0)
      const { ranks } = rank(d.map(Math.abs))
      add('diffs', 'dᵢ = xᵢ − yᵢ', terms(a.map((x, i) => f(x - b[i]!)), '; '), { a: names[0]!, b: names[1]! })
      if (r.zeros) add('zeros', 'dᵢ = 0', String(r.zeros))
      add('signedRanks', '|dᵢ| → 1, 2, …, n', terms(ranks.map((x, i) => `${d[i]! < 0 ? '−' : '+'}${f(x)}`), '; '))
      add('tPlus', 'T₊ = Σ rang (d > 0)', f(r.plus))
      add('tMinus', 'T₋ = n(n + 1)/2 − T₊', `${r.n} · ${r.n + 1} / 2 − ${f(r.plus)} = ${f(r.minus)}`)
      add('tMin', 'T = min(T₊, T₋)', f(r.statistic))
      if (!r.exact) add('zT', 'z = (T − n(n + 1)/4) / σ', `z = ${f(r.z!)}`)
      steps.push(pStep(r.p, locale, r.exact ? 'p = 2 · P(T′ ≤ T)' : 'p = 2 · P(Z ≥ |z|)'))
      return { steps, questions: [{ id: 'T', symbol: 'T', truth: r.statistic }], p }
    }

    case 'kruskal': {
      if (input.type !== 'groups') return null
      const groups = input.groups.filter((g) => g.length)
      const r = kruskal(groups)
      if (!r) return null
      const all = groups.flat()
      const N = all.length
      const { ranks, ties } = rank(all)
      add('ranks', '1, 2, …, N', terms(ranks.map(f), '; '))
      let at = 0
      const R = groups.map((g, i) => {
        const v = sum(ranks.slice(at, at + g.length))
        at += g.length
        add('rankSum', 'Rⱼ', f(v), { name: names[i] ?? String(i + 1) })
        return v
      })
      const inner = sum(R.map((x, i) => (x * x) / groups[i]!.length))
      const h0 = (12 / (N * (N + 1))) * inner - 3 * (N + 1)
      add('h0', 'H₀ = 12 / (N(N + 1)) · Σ Rⱼ² / nⱼ − 3(N + 1)', `12 / (${N} · ${N + 1}) · ${f(inner)} − 3 · ${N + 1} = ${f(h0)}`)
      const c = 1 - ties / (N ** 3 - N)
      if (ties) add('tieCorr', 'C = 1 − Σ(t³ − t) / (N³ − N)', `1 − ${f(ties)} / ${f(N ** 3 - N)} = ${f(c)}`)
      add('h', 'H = H₀ / C', `${f(h0)} / ${f(c)} = ${f(r.statistic)}`)
      add('df', 'df = k − 1', `${groups.length} − 1 = ${r.df}`)
      steps.push(pStep(r.p, locale, 'p = P(χ²(df) ≥ H)'))
      return { steps, questions: [{ id: 'H', symbol: 'H', truth: r.statistic }, { id: 'df', symbol: 'df', truth: r.df }], p }
    }

    case 'pearson':
    case 'spearman': {
      if (input.type !== 'pairs') return null
      const rho = test.kind === 'spearman'
      const x = rho ? rank(input.a).ranks : input.a
      const y = rho ? rank(input.b).ranks : input.b
      const r = rho ? spearman(input.a, input.b) : pearson(input.a, input.b)
      if (!r) return null
      if (rho) {
        add('rankX', 'rang(x)', terms(x.map(f), '; '), { name: names[0]! })
        add('rankY', 'rang(y)', terms(y.map(f), '; '), { name: names[1]! })
      }
      const [mx, my] = [mean(x), mean(y)]
      const sxx = sqDev(x, mx)
      const syy = sqDev(y, my)
      const sxy = sum(x.map((v, i) => (v - mx) * (y[i]! - my)))
      add('groupMean', 'x̄ = Σx / n', `${f(sum(x))} / ${x.length} = ${f(mx)}`, { name: names[0]! })
      add('groupMean', 'ȳ = Σy / n', `${f(sum(y))} / ${y.length} = ${f(my)}`, { name: names[1]! })
      add('sxx', 'Sxx = Σ(x − x̄)²', f(sxx))
      add('syy', 'Syy = Σ(y − ȳ)²', f(syy))
      add('sxy', 'Sxy = Σ(x − x̄)(y − ȳ)', f(sxy))
      const sym = rho ? 'ρ' : 'r'
      add(rho ? 'rho' : 'r', `${sym} = Sxy / √(Sxx · Syy)`, `${f(sxy)} / √(${f(sxx)} · ${f(syy)}) = ${f(r.r)}`)
      add('df', 'df = n − 2', `${r.n} − 2 = ${r.n - 2}`)
      if (Math.abs(r.r) < 1) add('tR', `t = ${sym} · √(n − 2) / √(1 − ${sym}²)`, `${f(r.r)} · √${r.n - 2} / √(1 − ${f(r.r)}²) = ${f((r.r * Math.sqrt(r.n - 2)) / Math.sqrt(1 - r.r * r.r))}`)
      steps.push(pStep(r.p, locale, 'p = 2 · P(T ≥ |t|)'))
      return { steps, questions: [{ id: 'r', symbol: sym, truth: r.r }, { id: 'df', symbol: 'df', truth: r.n - 2 }], p }
    }

    case 'chisq': {
      if (input.type !== 'counts') return null
      const t = input.counts
      const r = chiSquare(t)
      if (!r) return null
      const N = r.n
      const gof = goodnessFor(t, test.expected)
      if (gof) {
        const g = gof.r
        const O = gof.observed
        if (gof.hw) {
          const [aa, ab] = O as [number, number, number]
          add('hwP', 'p = (2 · AA + Aa) / (2N)', `(2 · ${f(aa)} + ${f(ab)}) / (2 · ${f(N)}) = ${f(gof.hw.alleleP)}`)
          add('hwExpected', 'E = p²N;  2pqN;  q²N', g.expected.map(f).join(';  '))
        } else add('expectedRatio', 'Eᵢ = N · rᵢ / Σr', g.expected.map(f).join(';  '))
        add('chi', 'χ² = Σ (O − E)² / E', `${terms(O.map((o, i) => `(${f(o)} − ${f(g.expected[i]!)})² / ${f(g.expected[i]!)}`))} = ${f(g.chi2)}`)
        add('df', gof.hw ? 'df = k − 1 − 1' : 'df = k − 1', gof.hw ? `3 − 1 − 1 = 1` : `${O.length} − 1 = ${g.df}`)
        steps.push(pStep(g.p, locale, 'p = P(χ²(df) ≥ χ²)'))
        return { steps, questions: [{ id: 'chi', symbol: 'χ²', truth: g.chi2 }, { id: 'df', symbol: 'df', truth: g.df }], p }
      }
      if ((t[0]?.length ?? 0) === 1) {
        const E = N / t.length
        add('expectedEven', 'E = N / k', `${f(N)} / ${t.length} = ${f(E)}`)
        add('chi', 'χ² = Σ (O − E)² / E', `${terms(t.map((row) => `(${f(row[0]!)} − ${f(E)})² / ${f(E)}`))} = ${f(r.chi2)}`)
        add('df', 'df = k − 1', `${t.length} − 1 = ${r.df}`)
      } else {
        const rows = t.map(sum)
        const cols = t[0]!.map((_, j) => sum(t.map((row) => row[j]!)))
        add('totals', 'Rᵢ;  Cⱼ;  N', `${rows.map(f).join(', ')};  ${cols.map(f).join(', ')};  ${f(N)}`)
        const cells = t.flatMap((row, i) => row.map((o, j) => ({ o, e: (rows[i]! * cols[j]!) / N, i, j })))
        add('expected', 'Eᵢⱼ = Rᵢ · Cⱼ / N', terms(cells.map((c) => `${f(rows[c.i]!)} · ${f(cols[c.j]!)} / ${f(N)} = ${f(c.e)}`), ';  '))
        add('chi', 'χ² = Σ (O − E)² / E', `${terms(cells.map((c) => `(${f(c.o)} − ${f(c.e)})² / ${f(c.e)}`))} = ${f(r.chi2)}`)
        add('df', 'df = (r − 1)(c − 1)', `(${t.length} − 1)(${cols.length} − 1) = ${r.df}`)
      }
      steps.push(pStep(r.p, locale, 'p = P(χ²(df) ≥ χ²)'))
      return { steps, questions: [{ id: 'chi', symbol: 'χ²', truth: r.chi2 }, { id: 'df', symbol: 'df', truth: r.df }], p }
    }

    case 'fisher': {
      if (input.type !== 'counts' || input.counts.length !== 2) return null
      const [[a, b], [c, d]] = input.counts as [[number, number], [number, number]]
      const r = fisherExact([[a, b], [c, d]])
      if (!r) return null
      add('table', '[a b; c d]', `[${f(a)} ${f(b)}; ${f(c)} ${f(d)}]`)
      add('or', 'OR = (a · d) / (b · c)', `(${f(a)} · ${f(d)}) / (${f(b)} · ${f(c)}) = ${f(r.oddsRatio)}`)
      const lnC = (n: number, k: number) => jStat.gammaln(n + 1) - jStat.gammaln(k + 1) - jStat.gammaln(n - k + 1)
      const pObs = Math.exp(lnC(a + b, a) + lnC(c + d, c) - lnC(r.n, a + c))
      add('pTable', 'P = C(a + b, a) · C(c + d, c) / C(N, a + c)', `C(${a + b}, ${a}) · C(${c + d}, ${c}) / C(${r.n}, ${a + c}) = ${f(pObs)}`)
      steps.push(pStep(r.p, locale, 'p = Σ P (tabellen met P ≤ P_obs)'))
      return { steps, questions: Number.isFinite(r.oddsRatio) ? [{ id: 'or', symbol: 'OR', truth: r.oddsRatio }] : [], p }
    }

    case 'blandaltman': {
      if (input.type !== 'pairs') return null
      const r = blandAltman(input.a, input.b)
      if (!r) return null
      const d = input.a.map((x, i) => x - input.b[i]!)
      add('diffs', 'dᵢ = xᵢ − yᵢ', terms(d.map(f), '; '), { a: names[0]!, b: names[1]! })
      add('bias', 'bias = d̄ = Σd / n', `${f(sum(d))} / ${r.n} = ${f(r.bias)}`)
      add('sdDiff', 's_d = √[Σ(d − d̄)² / (n − 1)]', `√(${f(sqDev(d))} / ${r.n - 1}) = ${f(r.sd)}`)
      add('limits', `bias ± ${f(1.96)} · s_d`, `${f(r.bias)} − ${f(1.96)} · ${f(r.sd)} = ${f(r.lower)};  ${f(r.bias)} + ${f(1.96)} · ${f(r.sd)} = ${f(r.upper)}`)
      return {
        steps,
        questions: [
          { id: 'bias', symbol: 'bias', truth: r.bias },
          { id: 'lower', symbol: `bias − ${f(1.96)} · s_d`, truth: r.lower },
          { id: 'upper', symbol: `bias + ${f(1.96)} · s_d`, truth: r.upper },
        ],
        p,
      }
    }
  }
  return null
}

export type Verdict = 'right' | 'precision' | 'close' | 'wrong' | 'invalid'

/**
 * Een eigen antwoord nakijken. Goed als het de uitkomst is, afgerond op het aantal decimalen dat de student
 * gaf, en hoogstens 0,5% ernaast. Goed afgerond maar te grof (bijvoorbeeld 10 voor 10,46): meer decimalen.
 * Tot 2% ernaast: bijna, meestal door tussendoor af te ronden.
 */
export function checkAnswer(text: string, truth: number): Verdict {
  const v = parseNumber(text)
  if (v === null) return 'invalid'
  const err = Math.abs(v - truth)
  const rounded = err <= 0.5 * 10 ** -decimalsOf(text.replace(/−/g, '-')) * (1 + 1e-9) + 1e-12
  const rel = truth === 0 ? err : err / Math.abs(truth)
  if (rounded && rel <= 0.005) return 'right'
  if (rounded) return 'precision'
  if (rel <= 0.02) return 'close'
  return 'wrong'
}
