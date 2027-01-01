// Objects, lists, closures and copies made in loops: whether they are really made may not be seen from anywhere.
const out: string[] = []
const say = (name: string, ...v: unknown[]) => out.push(name + ' ' + v.map(x => JSON.stringify(x)).join(' '))
const sizes = [3, 900, 9001]

function counters(n: number) { const mk = (k: number) => { let c = 0; return { inc: () => c += k, get: () => c } }; const kept: any[] = []; let s = 0
  for (let i = 0; i < n; i++) { const o = mk(i); o.inc(); if (i % 701 === 5) kept.push(o); o.inc(); s += o.get() } for (const k of kept) { k.inc(); s += k.get() * 3 } return [s, kept.length] }
for (const n of sizes) say('counters', counters(n))

function spread(n: number) { let s = 0; for (let i = 0; i < n; i++) { const o = { a: 1, b: i }; const p = { ...o, c: 3 }; const [x, y] = [p.a, p.c]; const f = (...r: number[]) => r.length; s += x + y + p.b + f(...[1, 2, 3]) } return s }
for (const n of sizes) say('spread', spread(n))

// More properties than there is room for in the object itself, and one that gets out half made.
let seen: any = null, count = 0
class Many { a; b; c; d; e; f; constructor(i: number, tell: boolean) { this.a = i; this.b = i + 1; if (tell) { seen = this; count += Object.keys(this).length }; this.c = [i]; this.d = 'd' + (i & 1); this.e = this; if (i === 8000) throw new RangeError('eight'); this.f = i / 2 } }
function many(n: number) { let s = 0; for (let i = 0; i < n; i++) { try { const m = new Many(i, i % 500 === 7); s += m.a + m.b + m.c[0] + m.d.length + (m.e === m ? 1 : 0) + m.f } catch (e: any) { s += e.message.length * 1000 + Object.keys(seen).length } } return s }
for (const n of sizes) say('many', many(n), Object.keys(seen ?? {}), count)

// The number of arguments in a list changes, and a hole comes along.
function calls(n: number) { const f = (a?: any, b?: any, ...r: any[]) => (a ?? 0) + (b ?? 100) + r.length * 7; const lists: any[] = [[1, 2, 3], [4, 5, 6]]; let s = 0
  for (let i = 0; i < n; i++) { if (i === 5000) lists.push([1], []); if (i === 7000) lists.push([, 2, 3]); s += f(...lists[i % lists.length]) + f(...[i, 1]) + f(i) } return s }
for (const n of sizes) say('calls', calls(n))

// Whoever changes how lists are gone through is asked from then on.
function patched(n: number) { let s = 0; const was = Array.prototype[Symbol.iterator]
  try { for (let i = 0; i < n; i++) { if (i === 6000) Array.prototype[Symbol.iterator] = function* (this: any[]) { yield 7; yield this.length } as any; const [a, b] = [i, 2]; const f = (...r: number[]) => r[0] + r.length; s += a * 3 + b + f(...[i, i, i]) } } finally { Array.prototype[Symbol.iterator] = was } return s }
for (const n of sizes) say('patched', patched(n)); say('patched', patched(3))

// A setter for a name that literals and constructors give.
function setters(n: number) { let s = 0, set = 0; class P { constructor(v: number) { (this as any).late = v } }
  try { for (let i = 0; i < n; i++) { if (i === 6500) Object.defineProperty(Object.prototype, 'late', { set(v) { set += v }, get() { return 5 }, configurable: true }); const o: any = { late: i }; const p: any = new P(i); const q: any = {}; q.late = i; s += o.late + p.late + q.late } } finally { delete (Object.prototype as any).late } return [s, set] }
for (const n of sizes) say('setters', setters(n))

// The same variable in several closures, in cells of their own each time round.
function cells(n: number) { const fs: (() => number)[] = []; let s = 0; for (let i = 0, k = 1; i < n; i++, k += 2) { let v = i; const up = () => ++v, look = () => v * k; up(); if (i % 1000 === 9) { fs.push(look, up) } v += 0.5; s += look() } return [s, fs.map(f => f())] }
for (const n of sizes) say('cells', cells(n))
function early(n: number) { let s = 0; for (let i = 0; i < n; i++) { try { const f = () => x; if (i % 1000 === 3) s += f(); const x = i; s += f() } catch (e: any) { s += e.name.length } } return s }
for (const n of sizes) say('early', early(n))

// Objects that refer to each other and are looked at from outside now and then.
function rings(n: number) { let last: any = null, s = 0; for (let i = 0; i < n; i++) { const a: any = { i, o: null }, b: any = { i: i + 1, o: a }; a.o = b; const l = [a, b, a.o.o === a]; if (i % 333 === 0) { last = l; s += l.length } a.i++; s += b.o.i + (l[2] ? 1 : 0) } return [s, last[0].i, last[0].o.i, last[1].o.o.o === last[0]] }
for (const n of sizes) say('rings', rings(n))
function frozen(n: number) { let s = 0; for (let i = 0; i < n; i++) { const o: any = { a: i, b: 2 }; if (i % 100 === 1) Object.freeze(o); try { o.a = 1; o.c = 3 } catch { s += 1000 } const c = { ...o, z: 1 }; if (i % 77 === 0) delete c.a; s += Object.keys(c).length + (c.a ?? 9) } return s }
for (const n of sizes) say('frozen', frozen(n))

// Lists made in one loop and used up in another, with collections in between.
function chain(n: number) { let s = 0; for (let k = 0; k < 40; k++) { let l: any = null; for (let i = 0; i < n; i++) l = { v: i, next: l, more: i % 50 ? undefined : { deep: [l, i] } }; while (l) { s += l.v + (l.more ? l.more.deep[1] : 0); l = l.next } } return s }
for (const n of sizes) say('chain', chain(n))
function copies(n: number) { let s = 0; let from: any = { a: 1, b: 'b' }; for (let i = 0; i < n; i++) { if (i === 4000) from = { a: 1.5, b: 2, c: 3, d: 4 }; if (i === 6000) from = Object.defineProperty({ a: 1 }, 'b', { value: 2, enumerable: false }); if (i === 8000) from = { get a() { return i }, b: 1 }; const c = { ...from }, d = { x: 1, ...from, a: i }; from.a = i & 3; s += c.a + Object.keys(c).length + d.a + Object.keys(d).length } return s }
for (const n of sizes) try { say('copies', copies(n)) } catch (e: any) { say('copies', e.constructor.name) }

// Async functions that never wait, that wait once, and that throw before or after.
async function waits(n: number) { const f = async (x: number) => x + 1, g = async (x: number) => { if (x % 9 === 0) throw x; const y = await f(x); if (y % 11 === 0) throw new Error('y' + y); return y }; let s = 0; for (let i = 0; i < n; i++) { try { s += await f(i); s += await g(i) } catch (e: any) { s += typeof e === 'number' ? 1000 : e.message.length } } return s }
for (const n of sizes) say('waits', await waits(n))
const order: string[] = []; const step = async (name: string, k: number) => { order.push(name + 0); for (let i = 1; i <= k; i++) { await null; order.push(name + i) } return name }
say('order', await Promise.all([step('a', 2), step('b', 0), step('c', 3)]), order)
console.log(out.join('\n'))
