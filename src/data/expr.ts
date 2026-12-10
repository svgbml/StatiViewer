import type { Dataset } from './dataset'

/**
 * De vrije formulebalk (v0.28.0, ADR 0020): een eigen kleine rekenmachine, zonder eval. Een formule zoals
 * `=A*2+[Massa]` wordt bewaard met verwijzingen als `{c:<kolom-id>}` of `{g:<groep-id>}`, zodat hernoemen
 * of verschuiven van kolommen de formule niet breekt. Tonen gebeurt met namen tussen haken.
 */

export type Node =
  | { t: 'num'; v: number }
  | { t: 'ref'; ref: string }
  | { t: 'neg'; a: Node }
  | { t: 'bin'; op: '+' | '-' | '*' | '/' | '^'; a: Node; b: Node }
  | { t: 'fn'; name: string; args: Node[] }

const FUNCS: Record<string, { min: number; max: number; f: (...x: number[]) => number }> = {
  log: { min: 1, max: 1, f: Math.log10 },
  log10: { min: 1, max: 1, f: Math.log10 },
  ln: { min: 1, max: 1, f: Math.log },
  exp: { min: 1, max: 1, f: Math.exp },
  sqrt: { min: 1, max: 1, f: Math.sqrt },
  wortel: { min: 1, max: 1, f: Math.sqrt },
  abs: { min: 1, max: 1, f: Math.abs },
  sin: { min: 1, max: 1, f: Math.sin },
  cos: { min: 1, max: 1, f: Math.cos },
  tan: { min: 1, max: 1, f: Math.tan },
  round: { min: 1, max: 2, f: (x, n = 0) => Math.round(x * 10 ** n) / 10 ** n },
  afronden: { min: 1, max: 2, f: (x, n = 0) => Math.round(x * 10 ** n) / 10 ** n },
  min: { min: 1, max: 20, f: Math.min },
  max: { min: 1, max: 20, f: Math.max },
  pi: { min: 0, max: 0, f: () => Math.PI },
}
export const FUNCTION_NAMES = ['log', 'ln', 'exp', 'sqrt', 'abs', 'round', 'min', 'max', 'sin', 'cos', 'tan', 'pi']

/** Kolomletter zoals in Excel: A = 0, Z = 25, AA = 26. */
export function columnLetter(i: number): string {
  let s = ''
  i += 1
  while (i > 0) {
    const r = (i - 1) % 26
    s = String.fromCharCode(65 + r) + s
    i = Math.floor((i - 1) / 26)
  }
  return s
}
function letterIndex(s: string) {
  let i = 0
  for (const ch of s) i = i * 26 + (ch.charCodeAt(0) - 64)
  return i - 1
}

export class ExprError extends Error {
  constructor(
    public code: 'syntax' | 'unknownRef' | 'unknownFn' | 'args' | 'self' | 'empty',
    public detail = '',
  ) {
    super(`${code}${detail ? `: ${detail}` : ''}`)
  }
}

type Tok = { k: 'num'; v: number } | { k: 'ref'; ref: string } | { k: 'id'; v: string } | { k: 'op'; v: string }

/** Zoekt een kolom of groep op naam (zonder hoofdlettergevoeligheid), of op een interne verwijzing. */
function lookup(ds: Dataset, name: string): string | null {
  const n = name.trim().toLowerCase()
  const col = ds.columns.find((c) => c.name.trim().toLowerCase() === n && !c.group)
  if (col) return `c:${col.id}`
  const g = ds.groups.find((x) => x.name.trim().toLowerCase() === n)
  if (g) return `g:${g.id}`
  const anyCol = ds.columns.find((c) => c.name.trim().toLowerCase() === n)
  return anyCol ? `c:${anyCol.id}` : null
}

function tokenize(src: string, ds: Dataset, vars = false): Tok[] {
  const out: Tok[] = []
  let i = 0
  const s = src.trim().replace(/^=/, '')
  while (i < s.length) {
    const ch = s[i]!
    if (/\s/.test(ch)) {
      i++
      continue
    }
    // Getal: decimaalteken punt of komma (komma alleen tussen cijfers), met e-notatie.
    const num = /^(\d+(?:[.,]\d+)?|\.\d+)(?:[eE][+-]?\d+)?/.exec(s.slice(i))
    if (num && /\d/.test(ch + (s[i + 1] ?? ''))) {
      out.push({ k: 'num', v: Number(num[0].replace(',', '.')) })
      i += num[0].length
      continue
    }
    if (ch === '[') {
      const end = s.indexOf(']', i)
      if (end < 0) throw new ExprError('syntax', '[')
      const name = s.slice(i + 1, end)
      const ref = lookup(ds, name)
      if (!ref) throw new ExprError('unknownRef', name)
      out.push({ k: 'ref', ref })
      i = end + 1
      continue
    }
    if (ch === '{') {
      const m = /^\{([cg]):([^}]+)\}/.exec(s.slice(i))
      if (!m) throw new ExprError('syntax', '{')
      const ok = m[1] === 'c' ? ds.columns.some((c) => c.id === m[2]) : ds.groups.some((g) => g.id === m[2])
      if (!ok) throw new ExprError('unknownRef', '?')
      out.push({ k: 'ref', ref: `${m[1]}:${m[2]}` })
      i += m[0].length
      continue
    }
    const id = /^[A-Za-z_][A-Za-z0-9_]*/.exec(s.slice(i))
    if (id) {
      const w = id[0]
      // Modelformule: alles wat geen functie is, is een variabele (x) of een parameter (a, b, Vmax).
      if (vars) {
        const next = s.slice(i + w.length).trimStart()[0]
        const fn = w.toLowerCase()
        if (FUNCS[fn] && (next === '(' || fn === 'pi')) out.push({ k: 'id', v: fn })
        else out.push({ k: 'ref', ref: `v:${w}` })
        i += w.length
        continue
      }
      // Hoofdletters zonder cijfers (A, B, AA) zijn kolomletters; al het andere is een functie.
      if (/^[A-Z]{1,2}$/.test(w)) {
        const col = ds.columns[letterIndex(w)]
        if (!col) throw new ExprError('unknownRef', w)
        out.push({ k: 'ref', ref: `c:${col.id}` })
      } else out.push({ k: 'id', v: w.toLowerCase() })
      i += w.length
      continue
    }
    if ('+-*/^();,'.includes(ch) || ch === '×' || ch === '·' || ch === '÷' || ch === '−') {
      const v = ch === '×' || ch === '·' ? '*' : ch === '÷' ? '/' : ch === '−' ? '-' : ch === ',' ? ';' : ch
      out.push({ k: 'op', v })
      i++
      continue
    }
    throw new ExprError('syntax', ch)
  }
  return out
}

/** Leest een formule; gooit een ExprError met een code die de interface in gewone taal uitlegt. */
export function parseExpr(src: string, ds: Dataset, vars = false): Node {
  const toks = tokenize(src, ds, vars)
  if (!toks.length) throw new ExprError('empty')
  let p = 0
  const peek = () => toks[p]
  const isOp = (v: string) => {
    const tk = toks[p]
    return tk?.k === 'op' && tk.v === v
  }
  const expect = (v: string) => {
    if (!isOp(v)) throw new ExprError('syntax', v)
    p++
  }
  function expr(): Node {
    let a = term()
    while (isOp('+') || isOp('-')) {
      const op = (toks[p++] as { v: '+' | '-' }).v
      a = { t: 'bin', op, a, b: term() }
    }
    return a
  }
  function term(): Node {
    let a = unary()
    while (isOp('*') || isOp('/')) {
      const op = (toks[p++] as { v: '*' | '/' }).v
      a = { t: 'bin', op, a, b: unary() }
    }
    return a
  }
  function unary(): Node {
    if (isOp('-')) {
      p++
      return { t: 'neg', a: unary() }
    }
    if (isOp('+')) {
      p++
      return unary()
    }
    return power()
  }
  function power(): Node {
    const a = primary()
    // Machtsverheffen van rechts naar links, en voor het minteken: -2^2 = -4, zoals in de wiskunde.
    if (isOp('^')) {
      p++
      return { t: 'bin', op: '^', a, b: unary() }
    }
    return a
  }
  function primary(): Node {
    const tk = peek()
    if (!tk) throw new ExprError('syntax', 'end')
    p++
    if (tk.k === 'num') return { t: 'num', v: tk.v }
    if (tk.k === 'ref') return { t: 'ref', ref: tk.ref }
    if (tk.k === 'op' && tk.v === '(') {
      const e = expr()
      expect(')')
      return e
    }
    if (tk.k === 'id') {
      const fn = FUNCS[tk.v]
      if (!fn) throw new ExprError('unknownFn', tk.v)
      const args: Node[] = []
      if (isOp('(')) {
        p++
        if (!isOp(')')) {
          args.push(expr())
          while (isOp(';')) {
            p++
            args.push(expr())
          }
        }
        expect(')')
      } else if (fn.min > 0) throw new ExprError('syntax', '(')
      if (args.length < fn.min || args.length > fn.max) throw new ExprError('args', tk.v)
      return { t: 'fn', name: tk.v, args }
    }
    throw new ExprError('syntax', tk.k === 'op' ? tk.v : '')
  }
  const node = expr()
  if (p < toks.length) {
    const tk = toks[p]!
    throw new ExprError('syntax', tk.k === 'op' ? tk.v : '')
  }
  return node
}

export function refsOf(node: Node, out = new Set<string>()): Set<string> {
  if (node.t === 'ref') out.add(node.ref)
  else if (node.t === 'neg') refsOf(node.a, out)
  else if (node.t === 'bin') {
    refsOf(node.a, out)
    refsOf(node.b, out)
  } else if (node.t === 'fn') node.args.forEach((a) => refsOf(a, out))
  return out
}

/** Rekent uit met waarden per verwijzing; null bij een lege cel of iets wat niet kan (delen door 0, log van −1). */
export function evalNode(node: Node, get: (ref: string) => number | null): number | null {
  switch (node.t) {
    case 'num':
      return node.v
    case 'ref':
      return get(node.ref)
    case 'neg': {
      const a = evalNode(node.a, get)
      return a === null ? null : -a
    }
    case 'bin': {
      const a = evalNode(node.a, get)
      const b = evalNode(node.b, get)
      if (a === null || b === null) return null
      const v = node.op === '+' ? a + b : node.op === '-' ? a - b : node.op === '*' ? a * b : node.op === '/' ? (b === 0 ? NaN : a / b) : a ** b
      return Number.isFinite(v) ? v : null
    }
    case 'fn': {
      const args = node.args.map((x) => evalNode(x, get))
      if (args.some((x) => x === null)) return null
      const v = FUNCS[node.name]!.f(...(args as number[]))
      return Number.isFinite(v) ? v : null
    }
  }
}

/** Zet een opgeslagen formule om naar tekst met namen: `{c:id}` → `[Naam]`. */
export function displayExpr(expr: string, ds: Dataset) {
  return expr.replace(/\{([cg]):([^}]+)\}/g, (_, k: string, id: string) => {
    const name = k === 'c' ? ds.columns.find((c) => c.id === id)?.name : ds.groups.find((g) => g.id === id)?.name
    return `[${name ?? '?'}]`
  })
}

/** Zet een geldige formule om naar de opslagvorm, met interne verwijzingen. */
export function storeExpr(node: Node): string {
  const prec = (n: Node) => (n.t === 'bin' ? { '+': 1, '-': 1, '*': 2, '/': 2, '^': 3 }[n.op] : 4)
  const go = (n: Node): string => {
    switch (n.t) {
      case 'num':
        return String(n.v)
      case 'ref':
        return `{${n.ref}}`
      case 'neg':
        return `-${prec(n.a) < 4 ? `(${go(n.a)})` : go(n.a)}`
      case 'bin': {
        const p = prec(n)
        // Rechts haakjes bij gelijke voorrang voor - en /, links bij ^ (rechts-associatief).
        const l = prec(n.a) < p || (n.op === '^' && prec(n.a) === p) ? `(${go(n.a)})` : go(n.a)
        const r = prec(n.b) < p || (prec(n.b) === p && (n.op === '-' || n.op === '/')) ? `(${go(n.b)})` : go(n.b)
        return `${l}${n.op === '*' ? '*' : ` ${n.op} `.replace(/ \^ /, '^')}${r}`
      }
      case 'fn':
        return n.args.length || n.name !== 'pi' ? `${n.name}(${n.args.map(go).join('; ')})` : 'pi'
    }
  }
  return go(node)
}

/**
 * Een modelformule voor niet-lineaire regressie (v0.31.0), bijvoorbeeld `Vmax*x/(Km+x)`: x is de onafhankelijke
 * variabele, elke andere naam een parameter. Geeft de functie en de parameters in volgorde van voorkomen.
 */
export function parseModel(src: string): { node: Node; params: string[]; f: (x: number, p: number[]) => number } {
  const node = parseExpr(src, { columns: [], groups: [] } as unknown as Dataset, true)
  const names = [...refsOf(node)].map((r) => r.slice(2))
  if (!names.includes('x')) throw new ExprError('unknownRef', 'x')
  const params = names.filter((n) => n !== 'x')
  if (!params.length) throw new ExprError('empty')
  const f = (x: number, p: number[]) => evalNode(node, (ref) => (ref === 'v:x' ? x : (p[params.indexOf(ref.slice(2))] ?? null))) ?? NaN
  return { node, params, f }
}
