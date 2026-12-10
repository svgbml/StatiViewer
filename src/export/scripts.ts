import { calcView } from '../data/checks'
import { type Dataset, parseNumber } from '../data/dataset'
import type { Lang } from '../i18n'
import type { Project } from '../projects'
import type { TestOut } from '../stats/testOut'

/**
 * Een R- of Python-script dat dezelfde analyse opnieuw uitvoert (v0.53.0, ADR 0045). De gegevens staan
 * in het script zelf, zodat het zonder andere bestanden draait. De toetsen gebruiken dezelfde varianten
 * als de site (die volgt de standaard van SciPy): geen Yates-correctie, exacte rangtoetsen bij kleine groepen.
 */

export type ScriptLanguage = 'python' | 'r'

const WORDS = {
  nl: {
    head: 'Dezelfde analyse als in StatiViewer, voor project',
    needs: 'Nodig',
    data: 'Dataset',
    descriptives: 'Beschrijvende statistiek',
    line: 'Rechte lijn',
    slope: 'helling',
    intercept: 'snijpunt',
    notIn: 'staat nog niet in dit script; de uitkomst staat in de site.',
    excluded: 'Uitgesloten waarden zijn leeg (NA), net als in de berekeningen van de site.',
    wilcoxonTies: 'Bij gelijke verschillen rekent R niet exact en de site wel; p kan dan iets verschillen.',
  },
  en: {
    head: 'The same analysis as in StatiViewer, for project',
    needs: 'Needs',
    data: 'Dataset',
    descriptives: 'Descriptive statistics',
    line: 'Straight line',
    slope: 'slope',
    intercept: 'intercept',
    notIn: 'is not in this script yet; see the site for the result.',
    excluded: 'Excluded values are empty (NA), as in the calculations of the site.',
    wilcoxonTies: 'With tied differences R does not compute exactly and the site does; p may differ slightly.',
  },
}

/** Een tekenreeks die zowel in Python als in R geldig is. */
const str = (s: string) => JSON.stringify(s)

/** Unieke kolomnamen, zodat d["naam"] altijd één kolom is. */
function columnNames(ds: Dataset) {
  const seen = new Map<string, number>()
  return ds.columns.map((c) => {
    const base = c.name.trim() || 'kolom'
    const k = (seen.get(base) ?? 0) + 1
    seen.set(base, k)
    return k === 1 ? base : `${base}_${k}`
  })
}

/** De gegevens als CSV met een punt als decimaalteken; uitgesloten en lege cellen blijven leeg. */
function csv(ds: Dataset, names: string[]) {
  const quote = (s: string) => `"${s.replace(/"/g, '""')}"`
  const rows = ds.rows
    .filter((r) => r.some((c) => c.trim()))
    .map((r) => ds.columns.map((c, i) => {
      const raw = r[i] ?? ''
      if (c.kind !== 'number') return raw.trim() ? quote(raw.trim()) : ''
      const v = raw.startsWith('⊘') ? null : parseNumber(raw)
      return v === null ? '' : String(v)
    }).join(','))
  return [names.map(quote).join(','), ...rows].join('\n')
}

/** De kolommen achter een verwijzing: één kolom, of alle kolommen van een groep herhalingen. */
function columnsOf(ds: Dataset, names: string[], ref: string): string[] {
  const id = ref.slice(2)
  if (ref.startsWith('g:')) return ds.columns.flatMap((c, i) => (c.group === id ? [names[i]!] : []))
  const i = ds.columns.findIndex((c) => c.id === id)
  return i >= 0 ? [names[i]!] : []
}

const list = (cols: string[], lang: ScriptLanguage) => (lang === 'python' ? `[${cols.map(str).join(', ')}]` : `c(${cols.map(str).join(', ')})`)

function testCode(ds: Dataset, names: string[], t: TestOut, lang: ScriptLanguage, w: (typeof WORDS)['nl']): string[] {
  const refs = t.series.map((r) => columnsOf(ds, names, r)).filter((c) => c.length)
  const L = (cols: string[]) => list(cols, lang)
  const head = lang === 'python' ? `print(${str(`\n# ${t.name}`)})` : `cat(${str(`\n# ${t.name}\n`)})`
  const py = lang === 'python'
  const two = refs.length === 2
  const kind = t.kind
  const groups = (fn: string) => (py ? `${fn}(*[values(d, *c) for c in [${refs.map(L).join(', ')}]])` : fn)
  if ((kind === 'ttest' || kind === 'mannwhitney') && two) {
    if (py) {
      const call = kind === 'ttest' ? `stats.ttest_ind(a, b, equal_var=${t.welch ? 'False' : 'True'})` : 'stats.mannwhitneyu(a, b, alternative="two-sided")'
      return [head, `a, b = values(d, *${L(refs[0]!)}), values(d, *${L(refs[1]!)})`, `print(${call})`]
    }
    if (kind === 'ttest') return [head, `a <- values(d, ${L(refs[0]!)}); b <- values(d, ${L(refs[1]!)})`, `print(t.test(a, b, var.equal = ${t.welch ? 'FALSE' : 'TRUE'}))`]
    // Zoals SciPy: exact als een groep hoogstens 8 waarden heeft en er geen gelijke waarden zijn.
    return [head, `a <- values(d, ${L(refs[0]!)}); b <- values(d, ${L(refs[1]!)})`, `exact <- (length(a) <= 8 || length(b) <= 8) && !any(duplicated(c(a, b)))`, `print(wilcox.test(a, b, exact = exact, correct = TRUE))`]
  }
  if ((kind === 'paired' || kind === 'wilcoxon' || kind === 'pearson' || kind === 'spearman') && two) {
    if (py) {
      const call = { paired: 'stats.ttest_rel(a, b)', wilcoxon: 'stats.wilcoxon(a, b)', pearson: 'stats.pearsonr(a, b)', spearman: 'stats.spearmanr(a, b)' }[kind]
      return [head, `a, b = paired_rows(d, ${L(refs[0]!)}, ${L(refs[1]!)})`, `print(${call})`]
    }
    const call = {
      paired: 't.test(p$x, p$y, paired = TRUE)',
      // R rekent bij gelijke verschillen niet exact; SciPy en de site wel. Dan kan p iets verschillen.
      wilcoxon: 'wilcox.test(p$x, p$y, paired = TRUE, exact = length(p$x) <= 50 && !any(duplicated(abs(p$x - p$y))), correct = TRUE)',
      pearson: 'cor.test(p$x, p$y, method = "pearson")',
      spearman: 'cor.test(p$x, p$y, method = "spearman", exact = FALSE)',
    }[kind]
    const note = kind === 'wilcoxon' ? [`# ${w.wilcoxonTies}`] : []
    return [head, ...note, `p <- paired_rows(d, ${L(refs[0]!)}, ${L(refs[1]!)})`, `print(${call})`]
  }
  if ((kind === 'anova' || kind === 'kruskal') && refs.length >= 2) {
    if (py) {
      const out = [head, `print(${groups(kind === 'anova' ? 'stats.f_oneway' : 'stats.kruskal')})`]
      if (kind === 'anova' && t.posthoc !== false && refs.length >= 3) out.push(`print(${groups('stats.tukey_hsd')})`)
      return out
    }
    const out = [head, `g <- stack_groups(d, list(${refs.map((c, i) => `${str(t.series[i]!.startsWith('g:') ? ds.groups.find((g) => g.id === t.series[i]!.slice(2))?.name ?? c[0]! : c[0]!)} = ${L(c)}`).join(', ')}))`]
    if (kind === 'kruskal') return [...out, 'print(kruskal.test(value ~ group, data = g))']
    out.push('fit <- aov(value ~ group, data = g)', 'print(summary(fit))')
    if (t.posthoc !== false && refs.length >= 3) out.push('print(TukeyHSD(fit))')
    return out
  }
  if ((kind === 'chisq' || kind === 'fisher') && refs.length >= 1 && t.series.every((s) => s.startsWith('c:'))) {
    const cols = refs.map((c) => c[0]!)
    const ratio = t.expected?.trim()
    if (kind === 'chisq' && ratio?.toLowerCase() === 'hw') return [head, `# Hardy-Weinberg ${w.notIn}`]
    const nums = ratio ? ratio.split(/[:;]/).map((x) => parseNumber(x.trim())) : []
    if (py) {
      const m = `m = d[${L(cols)}].dropna().to_numpy(float)`
      if (kind === 'fisher') return [head, m, 'print(stats.fisher_exact(m) if m.shape == (2, 2) else "2 x 2")']
      if (cols.length === 1 && nums.length && nums.every((x) => x !== null)) return [head, m, `ratio = np.array([${nums.join(', ')}], float)`, 'print(stats.chisquare(m[:, 0], m[:, 0].sum() * ratio / ratio.sum()))']
      if (cols.length === 1) return [head, m, 'print(stats.chisquare(m[:, 0]))']
      return [head, m, 'print(stats.chi2_contingency(m, correction=False))']
    }
    const m = `m <- as.matrix(na.omit(d[${L(cols)}]))`
    if (kind === 'fisher') return [head, m, 'print(fisher.test(m))']
    if (cols.length === 1 && nums.length && nums.every((x) => x !== null)) return [head, m, `print(chisq.test(m[, 1], p = c(${nums.join(', ')}), rescale.p = TRUE))`]
    if (cols.length === 1) return [head, m, 'print(chisq.test(m[, 1]))']
    return [head, m, 'print(chisq.test(m, correct = FALSE))']
  }
  return [`${py ? '#' : '#'} ${t.name}: ${w.notIn}`]
}

export function analysisScript(project: Project, language: ScriptLanguage, lang: Lang, version = ''): string {
  const w = WORDS[lang]
  const py = language === 'python'
  const out: string[] = []
  out.push(`# ${w.head} "${project.name}" (StatiViewer ${version}).`)
  out.push(`# ${w.excluded}`)
  if (py) {
    out.push(`# ${w.needs}: pip install numpy pandas scipy`, '', 'import io', '', 'import numpy as np', 'import pandas as pd', 'from scipy import stats', '')
    out.push(
      'def values(d, *cols):',
      '    """Alle getallen uit deze kolommen; een groep herhalingen telt als één reeks."""',
      '    return pd.concat([d[c] for c in cols]).dropna().to_numpy(float)',
      '',
      '',
      'def series(d, cols):',
      '    """Per rij: de waarde, of het gemiddelde van de herhalingen."""',
      '    return d[cols].mean(axis=1)',
      '',
      '',
      'def paired_rows(d, a, b):',
      '    x, y = series(d, a), series(d, b)',
      '    keep = x.notna() & y.notna()',
      '    return x[keep].to_numpy(float), y[keep].to_numpy(float)',
      '',
    )
  } else {
    out.push(
      '',
      'values <- function(d, cols) { v <- unlist(d[cols], use.names = FALSE); v[!is.na(v)] }',
      'series <- function(d, cols) rowMeans(d[cols], na.rm = TRUE)',
      'paired_rows <- function(d, a, b) { x <- series(d, a); y <- series(d, b); k <- !is.na(x) & !is.na(y); list(x = x[k], y = y[k]) }',
      'stack_groups <- function(d, groups) do.call(rbind, lapply(names(groups), function(g) data.frame(group = g, value = values(d, groups[[g]]))))',
      '',
    )
  }

  for (const raw of project.datasets) {
    const ds = calcView(raw)
    const names = columnNames(ds)
    out.push('', `# ---------- ${w.data}: ${ds.name} ----------`)
    const data = csv(ds, names)
    // Python: een raw string, zodat een backslash in een tekstcel blijft staan; de lege eerste regel slaat read_csv over.
    out.push(py ? `d = pd.read_csv(io.StringIO(r"""\n${data}\n"""))` : `d <- read.csv(text = ${str(data)}, check.names = FALSE)`)

    // Beschrijvend: elke groep herhalingen en elke losse getalkolom.
    const sets: [string, string[]][] = [
      ...ds.groups.map((g): [string, string[]] => [g.name, columnsOf(ds, names, `g:${g.id}`)]),
      ...ds.columns.flatMap((c, i): [string, string[]][] => (c.kind === 'number' && !c.group ? [[names[i]!, [names[i]!]]] : [])),
    ].filter(([, cols]) => cols.length)
    if (sets.length) {
      out.push('', `# ${w.descriptives}`)
      for (const [name, cols] of sets)
        out.push(py ? `v = values(d, *${list(cols, 'python')}); print(${str(name)}, "n =", len(v), "mean =", v.mean(), "SD =", v.std(ddof=1) if len(v) > 1 else None)` : `v <- values(d, ${list(cols, 'r')}); cat(${str(name)}, "n =", length(v), "mean =", mean(v), "SD =", sd(v), "\\n")`)
    }

    // De rechte lijn uit de statistiek van de dataset.
    const r = raw.regression
    if (r?.x && r.y && (!r.type || r.type === 'linear')) {
      const x = columnsOf(ds, names, r.x)
      const y = columnsOf(ds, names, r.y)
      if (x.length && y.length) {
        out.push('', `# ${w.line}`)
        const lo = r.range?.[0]
        const hi = r.range?.[1]
        if (py) {
          out.push(`x, y = paired_rows(d, ${list(x, 'python')}, ${list(y, 'python')})`)
          if (r.range) out.push(`keep = (x >= ${lo}) & (x <= ${hi}); x, y = x[keep], y[keep]`)
          if (r.origin) out.push('slope = (x * y).sum() / (x * x).sum()', `print("${w.slope} =", slope, "R2 =", 1 - ((y - slope * x) ** 2).sum() / (y * y).sum(), "n =", len(x))`)
          else out.push('fit = stats.linregress(x, y)', `print("${w.slope} =", fit.slope, "${w.intercept} =", fit.intercept, "R2 =", fit.rvalue ** 2, "n =", len(x))`)
        } else {
          out.push(`p <- paired_rows(d, ${list(x, 'r')}, ${list(y, 'r')})`)
          if (r.range) out.push(`k <- p$x >= ${lo} & p$x <= ${hi}; p <- list(x = p$x[k], y = p$y[k])`)
          out.push(`fit <- lm(y ~ ${r.origin ? '0 + ' : ''}x, data = data.frame(x = p$x, y = p$y))`, 'print(summary(fit))')
        }
      }
    }

    for (const t of (project.tests ?? []).filter((x) => x.datasetId === raw.id)) out.push('', ...testCode(ds, names, t, language, w))
  }
  return out.join('\n') + '\n'
}
