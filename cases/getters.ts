// Getters of classes, the size of maps and sets, and what stands around calls that machine code makes itself.
class P {
  x: number
  constructor(x: number) { this.x = x }
  get twice(): any { return this.x * 2 }
  get me(): any { return this }
  get big() { let s = 0; for (let i = 0; i < 3; i++) s += this.x + i; return s }
  get bad() { if (this.x === 777) throw new Error('at ' + this.x); return 1 }
  get args() { return arguments.length }
}
class Q extends P {
  get twice(): any { return super.twice + 1 }
  get deep() { return this.me.me.twice }
}
const own = { get own() { return 5 }, a: 1 }
const three = [new P(1), new Q(2), new P(3.5)]
const all = (o: any) => o.twice + o.big + o.bad + o.args
let s = 0
for (let r = 0; r < 4; r++) {
  for (let i = 0; i < 6000; i++) { s += all(three[i % (r + 1) % 3]); s += own.own; s += (three[1] as Q).deep; s += three[0].twice }
  console.log(r, s)
  // Changed underneath: another getter, then a plain value.
  if (r === 1) Object.defineProperty(P.prototype, 'twice', { get() { return this.x * 3 }, configurable: true })
  if (r === 2) Object.defineProperty(P.prototype, 'twice', { value: 9, configurable: true })
}
// Thrown in, with and without somebody to catch it.
let t = 0
for (let i = 0; i < 9000; i++) { try { t += all(i % 100 === 99 ? new P(777) : three[0]) } catch (e: any) { t += e.message.length } }
console.log(t)
// An own property of the same name, and one that goes away again.
const hidden: any = new P(4)
let u = ''
for (let i = 0; i < 900; i++) {
  if (i === 500) Object.defineProperty(hidden, 'me', { value: 'mine', configurable: true, enumerable: true })
  if (i === 700) delete hidden.me
  const v = hidden.me
  if (i % 100 === 99) u += typeof v + ' '
}
console.log(u)
// What a getter does to others happens once.
let count = 0
class Counts { get next() { return ++count } }
const c = new Counts(), others: any[] = [c, { next: 1 }, c, { a: 1, next: 2 }]
let w = 0
for (let i = 0; i < 20000; i++) w += others[i % (i < 9000 ? 1 : 4)].next
console.log(count, w)

function sizes(m: any, n: number) { let s = 0; for (let i = 0; i < n; i++) { s += m.size; if (i % 10 === 9) m.add ? m.add(i) : m.set(i, i); if (i % 35 === 0) m.delete(i - 6) } return s }
for (let r = 0; r < 5; r++) console.log(sizes(new Set([r]), 900), sizes(new Map([[r, r]]), 900), sizes({ size: 2, add() {}, delete() {} }, 30))
try { for (let i = 0; i < 500; i++) sizes(i === 499 ? Object.create(Map.prototype) : new Map(), 40) } catch (e: any) { console.log(e.name) }

// Built-in functions with their object bound to the first argument, in loops.
const codeAt = Function.prototype.call.bind(String.prototype.charCodeAt) as (s: string, i: number) => number
const cut = Function.prototype.call.bind(String.prototype.slice) as (s: string, a: number, b: number) => string
function base(path: string) {
  let end = -1, slash = true, start = 0
  for (let i = path.length - 1; i >= 0; --i) {
    if (codeAt(path, i) === 47) { if (!slash) { start = i + 1; break } } else if (end === -1) { slash = false; end = i + 1 }
  }
  return end === -1 ? '' : cut(path, start, end)
}
let names = ''
for (let i = 0; i < 6000; i++) { const b = base(['/a/b/c.txt', 'plain', '/x//', '', '/é/中文/漢.js/', '/' + 'long'.repeat(9) + '/' + i][i % 6]); if (i % 499 === 0) names += b + '|' }
console.log(names)
let nan = 0
for (let i = 0; i < 3000; i++) if (Number.isNaN(codeAt('abc', i % 5))) nan++
console.log(nan)

// Search from the end, and lists joined to a text.
const hay = ['a.b.c', 'none', '', '..', 'x中.y', 'abc.' + 'q'.repeat(40)]
let found = 0
for (let i = 0; i < 9000; i++) { const h = hay[i % 6]; found = (found * 3 + h.lastIndexOf('.') + h.lastIndexOf('b', i % 5) + h.lastIndexOf('') + h.lastIndexOf('.', -1)) % 1000003 }
console.log(found)
const parts: any[] = [['a', 'b'], ['é', '中'], [], ['one'], [1, 'x'], [, 'y'], [null, undefined, 'z'], [['p', 'q'], 'r']]
let joined = ''
for (let i = 0; i < 800; i++) { const j = parts[i % 8].join(i % 3 ? '/' : i % 2 ? '' : '中'); if (i > 790) joined += j + ' ' }
console.log(joined, ['a', 'b'].join(), ['a', 'b'].join(undefined as any))

// A function handed on with all it was given, caught where it throws.
const wrap = (fn: any) => function inner(this: any, ...args: any[]) { try { return Reflect.apply(fn, this, args) } catch (e: any) { e.seen = (e.seen | 0) + 1; throw e } }
const checked = wrap((x: any, name: string) => { if (typeof x !== 'string') throw new TypeError(name) })
const added = wrap(function (this: any, ...a: number[]) { return a.reduce((p, q) => p + q, this?.base ?? 0) })
let seen = 0, sum = 0
for (let i = 0; i < 9000; i++) {
  try { checked(i % 50 === 49 ? i : 'text', 'name') } catch (e: any) { seen += e.seen * 10 + e.message.length }
  sum += added(i, 1) + added() + added.call({ base: 2 }, 1, 2, 3)
}
console.log(seen, sum)
