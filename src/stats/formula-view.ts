import { significant } from '../format'
import type { Fit } from './fit'

/** Een kleine boom voor een formule, zodat dezelfde formule als tekst, MathML en LaTeX kan worden geschreven. */
type Node =
  | { k: 'num'; v: number }
  | { k: 'id'; v: string }
  | { k: 'ln'; arg: Node }
  | { k: 'pow'; base: Node; exp: Node }
  | { k: 'mul'; items: Node[] }
  | { k: 'sum'; items: { neg: boolean; node: Node }[] }
  | { k: 'frac'; num: Node; den: Node }
  | { k: 'paren'; inner: Node }

const LETTERS = ['a', 'b', 'c', 'd', 'f', 'g', 'h']
const num = (v: number): Node => ({ k: 'num', v })
const id = (v: string): Node => ({ k: 'id', v })
const X = id('x')

/** Een term coëfficiënt × rest; in de ingevulde vorm komt het teken van de coëfficiënt in de som. */
function term(coef: number | string, rest: Node | null): { neg: boolean; node: Node } {
  const c = typeof coef === 'string' ? id(coef) : num(Math.abs(coef))
  const neg = typeof coef === 'number' && coef < 0
  return { neg, node: rest ? { k: 'mul', items: [c, rest] } : c }
}
/** Een exponent als b·x of 0,23x, met het minteken erin. */
const scaled = (b: number | string, v: Node): Node => ({ k: 'sum', items: [term(b, v)] })

/** De rechterkant van de formule: algemeen (met a, b, c) of ingevuld (met de getallen). */
export function trendExpr(fit: Fit, filled: boolean): Node | null {
  const p = (i: number) => (filled ? fit.coef[i]! : LETTERS[i]!)
  const e = id('e')
  switch (fit.type) {
    case 'linear':
      return { k: 'sum', items: fit.origin ? [term(p(0), X)] : [term(p(0), X), term(p(1), null)] }
    case 'exponential':
      return { k: 'sum', items: [term(p(0), { k: 'pow', base: e, exp: scaled(p(1), X) })] }
    case 'expOffset':
      return { k: 'sum', items: [term(p(0), { k: 'pow', base: e, exp: scaled(p(1), X) }), term(p(2), null)] }
    case 'logarithmic':
      return { k: 'sum', items: [term(p(0), { k: 'ln', arg: X }), term(p(1), null)] }
    case 'power':
      return { k: 'sum', items: [term(p(0), { k: 'pow', base: X, exp: filled ? { k: 'sum', items: [term(fit.coef[1]!, null)] } : id('b') })] }
    case 'polynomial': {
      const items: { neg: boolean; node: Node }[] = []
      const powers = fit.coef.length - 1
      fit.coef.forEach((c, i) => {
        const power = powers - i
        if (fit.origin && power === 0) return
        if (filled && c === 0) return
        const rest = power === 0 ? null : power === 1 ? X : { k: 'pow' as const, base: X, exp: num(power) }
        items.push(term(filled ? c : LETTERS[i]!, rest))
      })
      return { k: 'sum', items }
    }
    case 'logistic4': {
      // y = d + (a − d) / (1 + (x/c)^b)
      const diff: { neg: boolean; node: Node } = filled ? { neg: fit.coef[0]! - fit.coef[3]! < 0, node: num(Math.abs(fit.coef[0]! - fit.coef[3]!)) } : { neg: false, node: { k: 'paren', inner: { k: 'sum', items: [term('a', null), { neg: true, node: id('d') }] } } }
      const ratio: Node = { k: 'paren', inner: { k: 'frac', num: X, den: filled ? num(fit.coef[2]!) : id('c') } }
      const den: Node = { k: 'sum', items: [{ neg: false, node: num(1) }, { neg: false, node: { k: 'pow', base: ratio, exp: filled ? { k: 'sum', items: [term(fit.coef[1]!, null)] } : id('b') } }] }
      return { k: 'sum', items: [term(p(3), null), { neg: diff.neg, node: { k: 'frac', num: diff.node, den } }] }
    }
    case 'michaelisMenten':
      return { k: 'sum', items: [{ neg: false, node: { k: 'frac', num: { k: 'mul', items: [filled ? num(fit.coef[0]!) : id('a'), X] }, den: { k: 'sum', items: [term(p(1), null), { neg: false, node: X }] } } }] }
    case 'movingAverage':
      return null
  }
}

/** Haakjes om een samengestelde teller of noemer in platte tekst. */
const compound = (n: Node) => (n.k === 'sum' && n.items.length > 1) || n.k === 'frac'

export interface ViewOptions {
  locale: string
  /** Significante cijfers van de getallen. */
  digits?: number
  /** In platte tekst: e^(…) of exp(…). */
  exp?: 'caret' | 'exp'
}

const SUP: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻', '−': '⁻', x: 'ˣ', b: 'ᵇ' }

const fmt = (v: number, o: ViewOptions) => significant(v, o.digits ?? 4, o.locale)
/** Een 1 als getal voor een factor laat je weg: y = x² in plaats van y = 1x². */
const isOne = (n: Node) => n.k === 'num' && n.v === 1

function text(n: Node, o: ViewOptions): string {
  switch (n.k) {
    case 'num':
      return fmt(n.v, o)
    case 'id':
      return n.v
    case 'ln':
      return `ln(${text(n.arg, o)})`
    case 'pow': {
      const exp = text(n.exp, o)
      if ([...exp].every((ch) => SUP[ch])) return text(n.base, o) + [...exp].map((ch) => SUP[ch]).join('')
      if (n.base.k === 'id' && n.base.v === 'e' && o.exp === 'exp') return `exp(${exp})`
      return `${text(n.base, o)}^(${exp})`
    }
    case 'mul': {
      const [c, rest] = n.items as [Node, Node]
      if (isOne(c)) return text(rest, o)
      // 0,23x en ax, maar 0,047·e^(…) en a·ln(x) zodat het leesbaar blijft.
      const tight = rest.k === 'id' || (rest.k === 'pow' && rest.base.k === 'id' && rest.base.v === 'x')
      return text(c, o) + (tight ? '' : '·') + text(rest, o)
    }
    case 'sum':
      return n.items.map((it, i) => (i === 0 ? (it.neg ? '−' : '') : it.neg ? ' − ' : ' + ') + text(it.node, o)).join('')
    case 'frac': {
      const wrap = (m: Node) => (compound(m) ? `(${text(m, o)})` : text(m, o))
      return `${wrap(n.num)}/${wrap(n.den)}`
    }
    case 'paren':
      return `(${text(n.inner, o)})`
  }
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')

function mathml(n: Node, o: ViewOptions): string {
  switch (n.k) {
    case 'num':
      return `<mn>${esc(fmt(n.v, o))}</mn>`
    case 'id':
      return `<mi>${n.v}</mi>`
    case 'ln':
      return `<mi>ln</mi><mo>&#x2061;</mo><mrow><mo>(</mo>${mathml(n.arg, o)}<mo>)</mo></mrow>`
    case 'pow':
      return `<msup>${mathml(n.base, o)}<mrow>${mathml(n.exp, o)}</mrow></msup>`
    case 'mul': {
      const [c, rest] = n.items as [Node, Node]
      if (isOne(c)) return mathml(rest, o)
      const tight = rest.k === 'id' || (rest.k === 'pow' && rest.base.k === 'id' && rest.base.v === 'x')
      return mathml(c, o) + (tight ? '<mo>&#x2062;</mo>' : '<mo>·</mo>') + mathml(rest, o)
    }
    case 'sum':
      return n.items.map((it, i) => (i === 0 ? (it.neg ? '<mo>−</mo>' : '') : `<mo>${it.neg ? '−' : '+'}</mo>`) + mathml(it.node, o)).join('')
    case 'frac':
      return `<mfrac><mrow>${mathml(n.num, o)}</mrow><mrow>${mathml(n.den, o)}</mrow></mfrac>`
    case 'paren':
      return `<mrow><mo>(</mo>${mathml(n.inner, o)}<mo>)</mo></mrow>`
  }
}

function latex(n: Node, o: ViewOptions): string {
  switch (n.k) {
    case 'num':
      return fmt(n.v, o).replace(',', '{,}')
    case 'id':
      return n.v
    case 'ln':
      return `\\ln(${latex(n.arg, o)})`
    case 'pow':
      return `${latex(n.base, o)}^{${latex(n.exp, o)}}`
    case 'mul': {
      const [c, rest] = n.items as [Node, Node]
      if (isOne(c)) return latex(rest, o)
      const tight = rest.k === 'id' || (rest.k === 'pow' && rest.base.k === 'id' && rest.base.v === 'x')
      return latex(c, o) + (tight ? '' : ' \\cdot ') + latex(rest, o)
    }
    case 'sum':
      return n.items.map((it, i) => (i === 0 ? (it.neg ? '-' : '') : it.neg ? ' - ' : ' + ') + latex(it.node, o)).join('')
    case 'frac':
      return `\\frac{${latex(n.num, o)}}{${latex(n.den, o)}}`
    case 'paren':
      return `\\left(${latex(n.inner, o)}\\right)`
  }
}

export interface FormulaViews {
  text: string
  mathml: string
  latex: string
}

/** De formule y = … in drie vormen. */
export function trendFormula(fit: Fit, filled: boolean, o: ViewOptions): FormulaViews | null {
  const rhs = trendExpr(fit, filled)
  if (!rhs) return null
  return {
    text: `y = ${text(rhs, o)}`,
    mathml: `<math xmlns="http://www.w3.org/1998/Math/MathML" display="block"><mrow><mi>y</mi><mo>=</mo>${mathml(rhs, o)}</mrow></math>`,
    latex: `y = ${latex(rhs, o)}`,
  }
}

/** De letters van de algemene formule met hun waarde, bijvoorbeeld a = 0,04666. */
export function coefficients(fit: Fit) {
  if (fit.type === 'polynomial') {
    return fit.coef.flatMap((c, i) => (fit.origin && i === fit.coef.length - 1 ? [] : [{ name: LETTERS[i]!, value: c }]))
  }
  if (fit.type === 'linear' && fit.origin) return [{ name: 'a', value: fit.coef[0]! }]
  return fit.coef.map((c, i) => ({ name: LETTERS[i]!, value: c }))
}
