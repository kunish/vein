// Every operator on every kind of value, before and after its function has become machine code, and what changes under it.
const vals: any[] = [0, -0, 1, -1, 1.5, -1.5, 0.1, 2 ** 31, -(2 ** 31), 2 ** 32, 2 ** 32 + 5, 2 ** 53, -(2 ** 53), 1e300, -1e300, 2 ** 63, NaN, Infinity, -Infinity, 5, 31, 33, '', 'a', 'b', '5', 'abcdefghijklmnopqrstuvwxyz', 'abcdefghijklmnopqrstuvwxy' + 'z', 'é', true, false, null, undefined, { valueOf: () => 7 }, [3], 10n, Symbol.iterator]
const same = [vals[33], vals[34]]
const ops: Record<string, (a: any, b: any) => any> = {
  add: (a, b) => a + b, sub: (a, b) => a - b, mul: (a, b) => a * b, div: (a, b) => a / b, mod: (a, b) => a % b,
  and: (a, b) => a & b, or: (a, b) => a | b, xor: (a, b) => a ^ b, shl: (a, b) => a << b, shr: (a, b) => a >> b, ushr: (a, b) => a >>> b,
  lt: (a, b) => a < b, gt: (a, b) => a > b, le: (a, b) => a <= b, ge: (a, b) => a >= b, eq: (a, b) => a == b, ne: (a, b) => a != b, seq: (a, b) => a === b, sne: (a, b) => a !== b,
  jlt: (a, b) => { if (a < b) return 1; return 2 }, jge: (a, b) => { if (!(a < b)) return 1; return 2 }, jle: (a, b) => { while (a <= b) return 1; return 2 }, jgt: (a, b) => a > b ? 1 : 2,
  jseq: (a, b) => { if (a === b) return 1; return 2 }, jsne: (a, b) => { if (a !== b) return 1; return 2 }, jeq: (a, b) => { if (a == b) return 1; return 2 },
  andand: (a, b) => a && b, oror: (a, b) => a || b, nullish: (a, b) => a ?? b, not: (a, b) => !a, neg: (a, b) => -a, plus: (a, b) => +a, bitnot: (a, b) => ~a, inc: (a, b) => ++a, dec: (a, b) => a--,
  isnull: (a, b) => a == null, isundef: (a, b) => a === undefined, and255: (a, b) => a & 255, shr3: (a, b) => a >> 3, addn: (a, b) => a + 1.5, subn: (a, b) => a - 3,
  type: (a, b) => typeof a, twice: (a, b) => { const c = a * 2; return c + c - a }, chain: (a, b) => { let t = a - b; t = t * t; if (t > 3) t -= 1; return t + a },
  floor: (a, b) => Math.floor(a), ceil: (a, b) => Math.ceil(a), abs: (a, b) => Math.abs(a), sqrt: (a, b) => Math.sqrt(a), max: (a, b) => Math.max(a, b), min: (a, b) => Math.min(a, b), imul: (a, b) => Math.imul(a, b),
}
const show = (x: any): string => Object.is(x, -0) ? '-0' : typeof x === 'string' ? JSON.stringify(x) : typeof x === 'bigint' ? x + 'n' : typeof x === 'object' && x ? 'obj' + same.indexOf(x) : String(x)
const attempt = (f: any, a: any, b: any) => { try { return show(f(a, b)) } catch (e: any) { return e.constructor.name } }
for (const [name, f] of Object.entries(ops)) {
  const cold: string[] = [], hot: string[] = []
  for (const a of vals) for (const b of vals) cold.push(attempt(f, a, b))
  for (let i = 0; i < 300; i++) f(i, 3)
  for (const a of vals) for (const b of vals) hot.push(attempt(f, a, b))
  let h = 0; for (const s of hot) for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
  console.log(name, cold.length, cold.every((x, i) => x === hot[i]), h, hot.slice(5, 9).join(' '))
}
// Strings: all lengths around where they are kept elsewhere, wide ones, and ones still in pieces.
const codes = (s: string) => { let h = 7; for (let i = 0; i < s.length + 1; i++) h = (h * 33 + (s.charCodeAt(i) || 1) + (s.codePointAt(i) ?? 2)) % 1000003; return h }
const alike = (a: string, b: string) => { if (a === b) return 'y'; return 'n' }
for (let r = 0; r < 3; r++) {
  const line: any[] = []
  for (let n = 0; n < 50; n++) {
    let s = ''; for (let i = 0; i < n; i++) s += String.fromCharCode(97 + (i * 7) % 26)
    let t = ''; for (let i = n - 1; i >= 0; i--) t = String.fromCharCode(97 + (i * 7) % 26) + t
    line.push(codes(s), alike(s, t), alike(s, t + 'x'), alike(s + 'y', t + 'x'), alike('q' + s, 'p' + t))
  }
  for (const s of ['héllo', '日本語', 'a😀b', '\ud83d', '😀'.repeat(20)]) line.push(codes(s), alike(s, s + ''), alike(s, [...s].join('')))
  console.log(line.join(' '))
}
console.log('abc'.charCodeAt(NaN), 'abc'.charCodeAt(-1), 'abc'.charCodeAt(1.5), (String.prototype.charCodeAt as any).call(5, 0))
// Typed arrays: every kind, what does not fit, and places that are not there.
const kinds: any[] = [Int8Array, Uint8Array, Uint8ClampedArray, Int16Array, Uint16Array, Int32Array, Uint32Array, Float32Array, Float64Array]
const put = (a: any, i: any, x: any) => { a[i] = x }, get = (a: any, i: any) => a[i]
for (const K of kinds) {
  const a = new K(16), v = new K(a.buffer, K.BYTES_PER_ELEMENT * 2, 5), out: any[] = []
  for (let r = 0; r < 60; r++) for (let i = 0; i < 16; i++) put(a, i, i * r - 3)
  for (const x of [1, -1, 1.7, -1.7, 300, 70000, 2 ** 31, 2 ** 32 + 3, 1e20, NaN, Infinity, -0, '9', null, undefined, true]) { put(v, 1, x); out.push(show(get(v, 1)), show(get(a, 3))) }
  for (const i of [-1, 5, 16, 1.5, NaN, '2', -0, 2 ** 32]) { put(v, i, 77); out.push(show(get(v, i))) }
  console.log(K.name, out.join(' '), Object.keys(v).join())
}
// Arrays: holes, growth, length, frozen ones, and ones that stop being simple.
const at = (a: any, i: any) => a[i], set = (a: any, i: any, x: any) => { a[i] = x }, len = (a: any) => a.length, add = (a: any, x: any) => a.push(x)
const sum = (a: any) => { let t = 0; for (const x of a) t += x; return t }
const big: number[] = []
for (let i = 0; i < 500; i++) { set(big, i, i); add(big, i); big.pop(); if (at(big, i) !== i || len(big) !== i + 1) throw i }
console.log(sum(big), at(big, 500), at(big, -1), at(big, '3'), at([1, , 3], 1), at('xyz', 1), len('xyz'), len({ length: 9 }), len([, ,]), sum([1, , 3].filter(() => true)))
const frozen = Object.freeze([1, 2]); for (const f of [() => set(frozen, 0, 9), () => set(frozen, 2, 9), () => add(frozen, 1)]) try { f(); console.log('no error') } catch (e: any) { console.log(e.constructor.name) }
const odd: any = [1, 2, 3]; Object.defineProperty(odd, 1, { get: () => 42 }); console.log(at(odd, 1), sum(odd)); set(odd, 5, 1); console.log(len(odd), sum([, 1].map((x) => x ?? 5)))
Object.defineProperty(Array.prototype, 3, { get: () => 'proto', configurable: true }); console.log(at([1, 2], 3), at([1, 2, 3, , 5], 3)); delete (Array.prototype as any)[3]
// Properties: many layouts at one place, prototypes that change, getters, setters, deletion, freezing.
const x = (o: any) => o.x, setX = (o: any, v: any) => { o.x = v; return o }
class A { x = 1; m() { return 'A' + this.x } } class B extends A { y = 2; m() { return 'B' + super.m() } }
const many = Array.from({ length: 40 }, (_, i) => { const o: any = {}; for (let k = 0; k < i % 9; k++) o['k' + k + (i % 4)] = k; o.x = i; return o })
let t = 0; for (let r = 0; r < 50; r++) for (const o of many) t += x(setX(o, x(o) + 1)); console.log(t)
const m = (o: any) => o.m(); const objs = [new A, new B, new A, new B]; for (let r = 0; r < 60; r++) for (const o of objs) m(o)
console.log(objs.map(m).join()); A.prototype.m = function () { return 'new' + this.x }; console.log(objs.map(m).join()); (objs[0] as any).m = () => 'own'; console.log(objs.map(m).join()); delete (B.prototype as any).m; console.log(objs.map(m).join())
const base: any = { x: 'base' }, kid = Object.create(base); for (let r = 0; r < 60; r++) x(kid); base.x = 'changed'; console.log(x(kid)); Object.defineProperty(base, 'x', { get() { return 'getter' }, set(v) { log.push(v) } }); const log: any[] = []; console.log(x(kid)); setX(kid, 5); console.log(log.join(), Object.keys(kid).length); delete base.x; console.log(x(kid)); setX(kid, 6); console.log(x(kid))
const ice = Object.freeze({ x: 1 }); try { setX(ice, 2); console.log('no error') } catch (e: any) { console.log(e.constructor.name, ice.x) }
const make = (i: number) => ({ a: i, b: [i, i + 1], c: () => i, d: { e: i } }); let u = 0; for (let i = 0; i < 100000; i++) { const o = make(i); u += o.a + o.b[1] + o.c() + o.d.e + o.b.length } console.log(u)
// Calls: missing and extra arguments, defaults, rest, arguments, deep recursion, errors through many frames, generators, async.
const args = (a?: any, b?: any, c = 9, ...d: any[]) => `${a} ${b} ${c} ${d.length}`; function count(this: any) { return arguments.length + (this === undefined ? 0 : 100) }
for (let r = 0; r < 60; r++) { args(); args(1, 2, 3, 4, 5); count() } console.log(args(), args(1), args(1, 2, undefined, 4), (count as any)(1, 2, 3), (count as any).call({}, 1))
const deep = (n: number): number => n === 0 ? 0 : 1 + deep(n - 1); console.log(deep(5000)); const forever = (n: number): number => 1 + forever(n + 1); try { forever(0) } catch (e: any) { console.log(e.constructor.name, e.message) }
const thrower = (n: number): number => { if (n === 0) throw new Error('deep'); try { return thrower(n - 1) + 1 } finally { t++ } }; for (let r = 0; r < 60; r++) try { thrower(10) } catch { u++ } console.log(t, u)
const tdz = (early: boolean) => { const f = () => late; if (early) f(); let late = 1; return f() }; for (let r = 0; r < 60; r++) tdz(false); try { tdz(true) } catch (e: any) { console.log(e.constructor.name) }
function* gen(n: number) { let s = 0; for (let i = 0; i < n; i++) s += (yield i * 2) ?? 1; return s } const g = gen(200); let got = 0, step = g.next(); while (!step.done) { got += step.value; step = g.next(got % 3) } console.log(got, step.value)
const later = async (n: number) => { let s = 0; for (let i = 0; i < n; i++) s += await i; return s }; console.log(await later(300))
const counter = () => { let n = 0; return { up: () => ++n, get: () => n } }; const c1 = counter(), c2 = counter(); for (let i = 0; i < 100; i++) { c1.up(); if (i % 2) c2.up() } console.log(c1.get(), c2.get())
const fns: (() => number)[] = []; for (let i = 0; i < 100; i++) fns.push(() => i * i); console.log(fns.reduce((s, f) => s + f(), 0))
let sw = ''; const pick = (k: any) => { switch (k) { case 1: return 'one'; case 'two': return 2; case null: return 'nil'; case NaN: return 'never'; default: return 'other' } }; for (let r = 0; r < 60; r++) sw = [1, 'two', null, NaN, undefined, 'tw' + 'o'].map(pick).join(); console.log(sw)
