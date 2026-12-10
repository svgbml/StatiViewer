import { type CellObject, type WorkSheet, utils, write } from 'xlsx'
import { calcView } from '../data/checks'
import { type Dataset, headerLabel, parseNumber } from '../data/dataset'
import { safeSheetName } from '../data/excel'
import { type Formula, evaluate, formulaDecimals } from '../data/formula'
import type { Lang } from '../i18n'
import type { Project } from '../projects'

/**
 * Excel met werkende formules (v0.53.0, ADR 0045). Per dataset een tabblad met de gegevens, waarin
 * berekende kolommen een Excel-formule krijgen als die er een is, en een tabblad met de statistiek als
 * formules (AANTAL, GEMIDDELDE, STDEV, HELLING …). Uitgesloten waarden staan er als tekst in (⊘5,2):
 * Excel slaat tekst over in deze functies, net zoals de site uitgesloten waarden overslaat.
 */

const WORDS = {
  nl: { stats: 'statistiek', series: 'Reeks', n: 'n', mean: 'Gemiddelde', sd: 'SD', min: 'Minimum', max: 'Maximum', line: 'Rechte lijn', slope: 'Helling', intercept: 'Snijpunt', r2: 'R²' },
  en: { stats: 'statistics', series: 'Series', n: 'n', mean: 'Mean', sd: 'SD', min: 'Minimum', max: 'Maximum', line: 'Straight line', slope: 'Slope', intercept: 'Intercept', r2: 'R²' },
}

const col = (i: number) => utils.encode_col(i)

/** De kolomindexen achter een verwijzing: één kolom, of de kolommen van een groep. */
function indexes(ds: Dataset, ref: string | undefined): number[] {
  if (!ref) return []
  const id = ref.slice(2)
  if (ref.startsWith('g:')) return ds.columns.flatMap((c, i) => (c.group === id ? [i] : []))
  const i = ds.columns.findIndex((c) => c.id === id)
  return i >= 0 ? [i] : []
}

/** De Excel-formule voor één cel van een berekende kolom, of null als die er niet is (dan staat de waarde er). */
export function cellFormula(ds: Dataset, f: Formula, row: number, last: number): string | null {
  const r = row + 2
  const cells = (ref: string | undefined) => indexes(ds, ref).map((i) => `${col(i)}${r}`)
  const one = (ref: string | undefined) => {
    const c = indexes(ds, ref)
    return c.length === 1 ? `${col(c[0]!)}${r}` : null
  }
  const range = (ref: string) => {
    const c = indexes(ds, ref)
    return c.length === 1 ? `$${col(c[0]!)}$2:$${col(c[0]!)}$${last + 2}` : null
  }
  // Te weinig getallen: een lege cel, zoals in de site (en geen #DEEL/0!).
  const guard = (need: string[], min: number, expr: string) => `IF(COUNT(${need.join(',')})<${min},"",${expr})`
  switch (f.op) {
    case 'mean':
    case 'sd':
    case 'cv':
    case 'geomean': {
      const c = cells(f.of)
      if (!c.length) return null
      const list = c.join(',')
      const expr = { mean: `AVERAGE(${list})`, sd: `STDEV(${list})`, cv: `STDEV(${list})/AVERAGE(${list})*100`, geomean: `GEOMEAN(${list})` }[f.op]
      return guard(c, f.op === 'sd' || f.op === 'cv' ? 2 : 1, expr)
    }
    case 'log10':
    case 'ln': {
      const c = one(f.of)
      return c ? guard([c], 1, `${f.op === 'log10' ? 'LOG10' : 'LN'}(${c})`) : null
    }
    case 'times':
    case 'divide': {
      const c = one(f.of)
      const by = f.by ? one(f.by) : f.factor !== undefined ? String(f.factor) : null
      return c && by ? guard(f.by ? [c, by] : [c], f.by ? 2 : 1, `${c}${f.op === 'times' ? '*' : '/'}${by}`) : null
    }
    case 'cumsum': {
      const c = indexes(ds, f.of)
      return c.length === 1 ? guard([`${col(c[0]!)}${r}`], 1, `SUM($${col(c[0]!)}$2:${col(c[0]!)}${r})`) : null
    }
    case 'diff': {
      const c = indexes(ds, f.of)
      return c.length === 1 && row > 0 ? guard([`${col(c[0]!)}${r}`, `${col(c[0]!)}${r - 1}`], 2, `${col(c[0]!)}${r}-${col(c[0]!)}${r - 1}`) : null
    }
    case 'backCalc': {
      // Alleen de gewone lijn over alle standaarden; een bereik of weging rekent de site zelf.
      const y0 = one(f.of)
      const xs = range(f.x)
      const ys = range(f.y)
      if (!y0 || !xs || !ys || f.range || f.weight) return null
      const x = f.origin ? `${y0}/(SUMPRODUCT(${xs},${ys})/SUMSQ(${xs}))` : `(${y0}-INTERCEPT(${ys},${xs}))/SLOPE(${ys},${xs})`
      // Verdunning zoals in de site: een getal onder 1 is een fractie (0,1 = tien keer verdund).
      const by = f.by ? one(f.by) : null
      if (f.by && !by) return null
      const k = f.factor ?? 1
      const dil = by ? `IF(${by}<1,1/${by},${by})` : k > 0 && k !== 1 ? String(k < 1 ? 1 / k : k) : null
      return guard(by ? [y0, by] : [y0], by ? 2 : 1, dil ? `${x}*${dil}` : x)
    }
    default:
      return null
  }
}

function dataSheet(raw: Dataset): WorkSheet {
  const ds = calcView(raw)
  const last = ds.rows.length - 1
  const aoa: (CellObject | null)[][] = [ds.columns.map((c) => ({ t: 's', v: headerLabel(c) }))]
  // De onafgeronde uitkomst van elke berekende kolom; Excel rekent bij het openen zelf opnieuw.
  const evaluated = ds.columns.map((c) => (c.formula ? evaluate(ds, c) : null))
  const results = evaluated.map((e) => e?.v ?? null)
  // Dezelfde decimalen als in de site; Excel rekent met de onafgeronde waarde.
  const formats = ds.columns.map((c, i) => {
    const e = evaluated[i]
    if (!e) return undefined
    const d = formulaDecimals(c, e)
    return d > 0 ? `0.${'0'.repeat(d)}` : '0'
  })
  ds.rows.forEach((row, r) => {
    aoa.push(
      ds.columns.map((c, i) => {
        const text = (raw.rows[r]?.[i] ?? '').trim()
        const value = results[i] ? (results[i]![r] ?? null) : c.kind === 'number' ? parseNumber(row[i] ?? '') : null
        if (c.formula) {
          const f = cellFormula(ds, c.formula, r, last)
          if (f) return value === null ? { t: 'n', f, z: formats[i] } : { t: 'n', v: value, f, z: formats[i] }
        }
        if (c.formula && value !== null) return { t: 'n', v: value, z: formats[i] }
        if (!text) return null
        // Uitgesloten: als tekst, zodat GEMIDDELDE en de rest hem overslaan.
        if (text.startsWith('⊘') || c.kind !== 'number') return { t: 's', v: text }
        return value === null ? { t: 's', v: text } : { t: 'n', v: value }
      }),
    )
  })
  return utils.aoa_to_sheet(aoa as unknown as unknown[][])
}

function statsSheet(raw: Dataset, sheet: string, w: (typeof WORDS)['nl']): WorkSheet {
  const ds = calcView(raw)
  const last = ds.rows.length + 1
  const ref = `'${sheet.replace(/'/g, "''")}'!`
  const ranges = (idx: number[]) => idx.map((i) => `${ref}$${col(i)}$2:$${col(i)}$${last}`).join(',')
  const sets: [string, number[]][] = [
    ...ds.groups.map((g): [string, number[]] => [g.name, indexes(ds, `g:${g.id}`)]),
    ...ds.columns.flatMap((c, i): [string, number[]][] => (c.kind === 'number' && !c.group ? [[headerLabel(c), [i]]] : [])),
  ].filter(([, idx]) => idx.length)
  const rows: (CellObject | null)[][] = [[w.series, w.n, w.mean, w.sd, w.min, w.max].map((v) => ({ t: 's', v }))]
  for (const [name, idx] of sets) {
    const r = ranges(idx)
    rows.push([{ t: 's', v: name }, ...['COUNT', 'AVERAGE', 'STDEV', 'MIN', 'MAX'].map((fn): CellObject => ({ t: 'n', f: `${fn}(${r})` }))])
  }
  const reg = raw.regression
  const x = indexes(ds, reg?.x ?? undefined)
  const y = indexes(ds, reg?.y ?? undefined)
  if (reg && (!reg.type || reg.type === 'linear') && !reg.range && x.length === 1 && y.length === 1) {
    const xs = ranges(x)
    const ys = ranges(y)
    rows.push([], [{ t: 's', v: w.line }])
    if (reg.origin) rows.push([{ t: 's', v: w.slope }, { t: 'n', f: `SUMPRODUCT(${xs},${ys})/SUMSQ(${xs})` }])
    else
      rows.push(
        [{ t: 's', v: w.slope }, { t: 'n', f: `SLOPE(${ys},${xs})` }],
        [{ t: 's', v: w.intercept }, { t: 'n', f: `INTERCEPT(${ys},${xs})` }],
        [{ t: 's', v: w.r2 }, { t: 'n', f: `RSQ(${ys},${xs})` }],
      )
  }
  return utils.aoa_to_sheet(rows as unknown as unknown[][])
}

/** Het hele project als Excelbestand met formules. */
export function writeFormulaWorkbook(project: Project, lang: Lang): ArrayBuffer {
  const w = WORDS[lang]
  const wb = utils.book_new()
  const unique = (name: string) => {
    let n = safeSheetName(name)
    for (let i = 2; wb.SheetNames.some((s) => s.toLowerCase() === n.toLowerCase()); i++) n = `${safeSheetName(name).slice(0, 27)} ${i}`
    return n
  }
  for (const ds of project.datasets) {
    const data = unique(ds.name)
    utils.book_append_sheet(wb, dataSheet(ds), data)
    utils.book_append_sheet(wb, statsSheet(ds, data, w), unique(`${ds.name.slice(0, 31 - w.stats.length - 1)} ${w.stats}`))
  }
  return write(wb, { type: 'array', bookType: 'xlsx' })
}
