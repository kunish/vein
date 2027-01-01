// Loops outside of any function, compiled while they run, and in functions that wait.
// @ts-nocheck
import P, { n, inc, late, setLate } from './parts/counter.mts'
import * as ns from './parts/counter.mts'
let sum = 0, seen = new Set<any>()
for (let i = 0; i < 60000; i++) { sum += n; if (i % 20000 === 19999) inc(); seen.add(n) }
console.log(sum, n, ns.n, [...seen].join())
let p = new P(0); const one = new P(1); for (let i = 0; i < 50000; i++) p = p.plus(one); console.log(p.x)
let u = 0; for (let i = 0; i < 40000; i++) { if (late === undefined) u++; if (i === 30000) setLate(5) } console.log(u, late)
// Waiting in the middle of loops that are compiled by then.
let t = 0; for (let i = 0; i < 300; i++) { let q = new P(i); for (let k = 0; k < 200; k++) { q = q.plus(one); t += q.x & 3 } if (i % 10 === 0) await null; if (i % 100 === 50) await new Promise((r) => setTimeout(r, 1)) } console.log(t)
let v = 1; const bump = () => { v = v * 3 % 1000 }; for (let i = 0; i < 30000; i++) { bump(); if (i % 5000 === 0) await bump() } console.log(v)
try { for (let i = 0; i < 50000; i++) { if (i === 45000) (null as any).x; v++ } } catch (e) { console.log(e.constructor.name, v) }
for await (const x of (async function* () { for (let i = 0; i < 2000; i++) yield i })()) t += x; console.log(t)

class V { constructor(x) { this.x = x } add(o) { return new V(this.x + o.x) } }
const one = new V(1), out = []
const work = async (n, tag) => { let v = new V(0), s = 0; for (let i = 0; i < n; i++) { v = v.add(one); s = (s + v.x) % 9973; if (i % 997 === 0) { out.length < 40 && out.push(tag + i); await (i & 1 ? s : Promise.resolve(s)) } } return s }
const make = (k) => async (n) => { let r = 0; for (let i = 0; i < n; i++) { r += k; if (i % 1000 === 500) { try { await Promise.reject(new Error('x' + k)) } catch (e) { r += e.message.length } } } return r }
const m = { async *g(n) { let v = new V(0); for (let i = 0; i < n; i++) { v = v.add(one); if (i % 100 === 0) yield v.x } return 'end' }, *h(n) { let v = new V(0); for (let i = 0; i < n; i++) { v = v.add(one); if (i % 100 === 0) yield v.x } } }
async function deep(n) { const a = []; for (let i = 0; i < n; i++) a.push({ i, f: () => i }); let s = 0; for (const { i, f } of a) { s += f() - i + 1; if (i % 500 === 0) await 0 } return s }
async function boom(n) { for (let i = 0; i < n; i++) { if (i === n - 1) throw new RangeError('at ' + i) } }
;(async () => {
  console.log(await Promise.all([work(20000, 'a'), work(20000, 'b'), work(5000, 'c')])); console.log(out.join())
  const a = make(1), b = make(10); console.log(await Promise.all([a(20000), b(20000), a(100), b(30000)]))
  let c = 0; for await (const x of m.g(20000)) c += x; for (const x of m.h(20000)) c += x; console.log(c)
  const its = [m.g(9000), m.g(9000), m.h(9000), m.h(9000)]; for (let i = 0; i < 80; i++) for (const it of its) c += (await it.next()).value; console.log(c)
  console.log(await deep(20000)); for (let i = 0; i < 40; i++) await boom(1000).catch((e) => { c += e.message.length }); console.log(c)
  const args = async function (x, y) { let s = 0; for (let i = 0; i < 20000; i++) { s += arguments.length + x; if (i === 10000) { x = 5; await 1 } } return [s, this === undefined] }; console.log(await args(1, 2), await args.call(3, 4))
})()
