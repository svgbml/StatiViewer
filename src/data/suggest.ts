import type { Dataset } from './dataset'
import { type Formula, blankRows, concentrationUnit, controlRows } from './formula'
import { isIndependent, quantityOf, xPriority } from './quantity'

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Een kolom of groep die in de naam genoemd wordt, de langste naam eerst. */
function mentioned(ds: Dataset, index: number, name: string): string | null {
  const own = ds.columns[index]!
  const candidates = [
    ...ds.groups.map((g) => ({ ref: `g:${g.id}`, name: g.name })),
    ...ds.columns.filter((c, i) => i !== index && c.kind === 'number' && (!c.group || c.formula) && c.id !== own.id).map((c) => ({ ref: `c:${c.id}`, name: c.name })),
  ].filter((c) => c.name.trim().length > 0)
  candidates.sort((a, b) => b.name.length - a.name.length)
  for (const c of candidates) if (new RegExp(`(^|[^\\p{L}\\p{N}])${escape(c.name.trim())}($|[^\\p{L}\\p{N}])`, 'iu').test(name)) return c.ref
  return null
}

/** De dichtstbijzijnde meting links van de kolom: een berekende kolom, een groep of een gemeten kolom. */
function nearestLeft(ds: Dataset, index: number, accept: (ref: string, i: number) => boolean): string | null {
  for (let i = index - 1; i >= 0; i--) {
    const c = ds.columns[i]!
    if (c.kind !== 'number') continue
    const ref = c.group && !c.formula ? `g:${c.group}` : `c:${c.id}`
    if (accept(ref, i)) return ref
  }
  return null
}

const measured = (ds: Dataset) => (ref: string, i: number) => ref.startsWith('g:') || !!ds.columns[i]!.formula || !isIndependent(quantityOf(ds.columns[i]!))

const RULES: { test: RegExp; make: (ds: Dataset, i: number, name: string) => Formula | null }[] = [
  {
    // `Concentratie berekend`, `c teruggerekend`: terugrekenen met de standaardreeks.
    test: /teruggerekend|berekend|back.?calc|calculated|gevonden|found|^c\s*monster|sample conc/i,
    make: (ds, i, name) => {
      const xs = ds.columns
        .filter((c, j) => j !== i && c.kind === 'number' && !c.formula && isIndependent(quantityOf(c)))
        .map((c) => `c:${c.id}`)
        .sort((a, b) => xPriority(ds, a) - xPriority(ds, b))
      const x = xs[0]
      if (!x) return null
      // `BSA berekend` noemt de concentratie zelf; dan is het signaal de dichtstbijzijnde meting links.
      const named = mentioned(ds, i, name)
      const y = (named !== x ? named : null) ?? nearestLeft(ds, i, (r, j) => measured(ds)(r, j) && r !== x)
      return y ? { op: 'backCalc', of: y, x, y } : null
    },
  },
  {
    test: /^(gem\.?|gemiddeld[e]?|mean|average|avg)(\s|$|[^\p{L}])/iu,
    make: (ds, i, name) => {
      const of = mentioned(ds, i, name) ?? nearestLeft(ds, i, (r) => r.startsWith('g:')) ?? (ds.groups.length === 1 ? `g:${ds.groups[0]!.id}` : null)
      return of?.startsWith('g:') ? { op: 'mean', of } : null
    },
  },
  {
    test: /^(sd|s\.d\.|stdev|standaard\s*(afwijking|deviatie)|standard deviation)(\s|$|[^\p{L}])/iu,
    make: (ds, i, name) => {
      const of = mentioned(ds, i, name) ?? nearestLeft(ds, i, (r) => r.startsWith('g:')) ?? (ds.groups.length === 1 ? `g:${ds.groups[0]!.id}` : null)
      return of?.startsWith('g:') ? { op: 'sd', of } : null
    },
  },
  {
    test: /^(u\s*\(|±|onzekerheid|uncertainty|fout in|error in)/i,
    make: (ds, i, name) => {
      const of = mentioned(ds, i, name) ?? nearestLeft(ds, i, (r, j) => !!ds.columns[j]!.formula || r.startsWith('g:'))
      return of ? { op: 'u', of } : null
    },
  },
  {
    test: /blan[ck]o?|gecorrigeerd|corrected|netto|\bnet\b/i,
    make: (ds, i, name) => {
      const blankCol = ds.columns.find((c, j) => j !== i && c.kind === 'number' && /^blan[ck]/i.test(c.name.trim()))
      const notBlank = (r: string, j: number) => measured(ds)(r, j) && ds.columns[j] !== blankCol
      const of = mentioned(ds, i, name.replace(/blan[ck]o?/gi, '')) ?? nearestLeft(ds, i, notBlank)
      if (!of || (blankCol && of === `c:${blankCol.id}`)) return null
      if (blankCol) return { op: 'blank', of, blank: `c:${blankCol.id}` }
      return blankRows(ds).length ? { op: 'blank', of } : null
    },
  },
  {
    test: /^(log|lg|log10|ln)(\s|\(|$)/i,
    make: (ds, i, name) => {
      const of = mentioned(ds, i, name) ?? nearestLeft(ds, i, () => true)
      return of ? { op: /^ln/i.test(name.trim()) ? 'ln' : 'log10', of } : null
    },
  },
  {
    test: /onverdund|undiluted|verdunningsfactor|dilution factor|×|maal|(\s|^)[x*]\s*\d/i,
    make: (ds, i, name) => {
      const of = mentioned(ds, i, name) ?? nearestLeft(ds, i, measured(ds))
      if (!of) return null
      const n = name.match(/[×x*]\s*(\d+(?:[.,]\d+)?)/i)?.[1]
      if (n) return { op: 'times', of, factor: Number(n.replace(',', '.')) }
      const dil = ds.columns.find((c, j) => j !== i && quantityOf(c) === 'dilution')
      return dil ? { op: 'times', of, by: `c:${dil.id}` } : null
    },
  },
  {
    test: /%|procent|percent|relatief|relative/i,
    make: (ds, i, name) => {
      const of = mentioned(ds, i, name) ?? nearestLeft(ds, i, measured(ds))
      return of && controlRows(ds).length ? { op: 'percent', of } : null
    },
  },
]

/** Een berekening die past bij de naam en eenheid van de kolom, of null. Wordt pas toegepast als jij dat kiest. */
export function suggestFormula(ds: Dataset, index: number): Formula | null {
  const col = ds.columns[index]
  if (!col || col.kind !== 'number') return null
  const name = col.name.trim()
  for (const rule of RULES) if (rule.test.test(name)) return rule.make(ds, index, name)
  // Dezelfde naam als een andere kolom, maar een andere concentratie-eenheid: omrekenen.
  if (concentrationUnit(col.unit)) {
    const other = ds.columns.find((c, j) => j !== index && c.kind === 'number' && c.name.trim().toLowerCase() === name.toLowerCase() && c.unit !== col.unit && concentrationUnit(c.unit))
    if (other) return { op: 'convert', of: `c:${other.id}`, from: other.unit, to: col.unit }
  }
  return null
}
