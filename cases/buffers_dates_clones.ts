// Quick ways of Buffers, dates, reading numbers and structuredClone, against the slow ones.
// @ts-nocheck
let r_ = 11; const R = n => { r_ = r_ * 48271 % 2147483647; return r_ % n }
import { inspect } from 'node:util'
const go = f => { try { const v = f(); return inspect(v, { depth: 9 }) } catch (e) { return e.name + ' ' + (e.code ?? '') + ' ' + e.message } }
const out = []; const P = [undefined, 0, 1, 2, 3, 5, 8, 100, -1, -3, 1.5, NaN, null, '2', 'utf8', 'latin1', 'hex', 1e13, Infinity, {}, true]
const S = ['', 'a', 'b', 'abc', 'bc', 'zz', 'é', '日本', 'hello world, hello', '\ud800', 'x'.repeat(40), 97, 98, 255, 256, -1, 1.5, null, undefined, Buffer.from('bc'), new Uint8Array([99]), Buffer.alloc(0), 'ab' + 'c'.repeat(R(5)), {}]
const mk = () => [Buffer.from('abcabcabc'), Buffer.from('hello world, hello, 日本 é'), Buffer.alloc(0), Buffer.alloc(5), Buffer.from('xxabcabxx').subarray(2, 7), Buffer.from('q'.repeat(100)), new Uint8Array([97, 98, 99, 200]), Buffer.from([255, 254, 97])]
const pick = l => l[R(l.length)], arg = () => R(3) ? pick(P.slice(0, 8)) : pick(P)
const B = Buffer.prototype
for (let k = 0; k < 12000; k++) {
  const bs = mk(), b = pick(bs), c = R(8) ? pick(bs) : pick([[], {}, null, new Uint16Array(4), new DataView(new ArrayBuffer(8)), new Uint8Array(3)]), n = R(4), a = [arg(), arg(), arg()].slice(0, n), s = pick(S)
  let l
  switch (R(6)) {
    case 0: l = go(() => B.copy.call(b, c, ...a)) + go(() => c); break
    case 1: l = go(() => B.indexOf.call(b, s, ...a.slice(0, 2))); break
    case 2: l = go(() => B.includes.call(b, s, ...a.slice(0, 2))); break
    case 3: l = go(() => B.toString.call(b, ...(R(2) ? [pick(['utf8', 'latin1', 'ascii', 'hex', 'UTF8', 'utf-8', 'binary', 'nope', undefined, null]), ...a.slice(0, 2)] : a))); break
    case 4: l = go(() => B.write.call(b, s, ...a)) + b.toString('hex'); break
    case 5: l = go(() => B.toLocaleString.call(b)); break
  }
  out.push(l)
}
for (const f of ['copy', 'indexOf', 'includes', 'toString', 'write', 'toLocaleString']) out.push(B[f].name + B[f].length + Object.keys(B).indexOf(f)); out.push(String(B.toLocaleString === B.toString), Object.keys(B).join())
const F = ['getFullYear', 'getMonth', 'getDate', 'getHours', 'getMinutes', 'getSeconds', 'getMilliseconds', 'getDay', 'getUTCFullYear', 'getUTCMonth', 'getUTCDate', 'getUTCHours', 'getUTCDay', 'getUTCMinutes', 'getUTCMilliseconds', 'getTimezoneOffset']
for (const z of ['UTC', 'America/New_York', 'Asia/Shanghai', 'Australia/Lord_Howe']) { process.env.TZ = z
  const ds = [0, -1, 1e12, 1.7e12 + 123, NaN, -62198755200000, 8.64e15, 1710051200000, 1710053999999].map(x => new Date(x))
  for (let k = 0; k < 1500; k++) { const d = pick(ds); out.push(F.slice(R(8), 8 + R(8)).map(f => d[f]()).join()); if (R(50) === 0) d.setHours(R(48), 1); if (R(90) === 0) d.setTime(R(1e9) * 1000) } }
for (let k = 0; k < 10000; k++) { const s = (R(3) ? '' : pick(['-', '+', ' ', '0x', '.', '\n'])) + (R(1e9) + '').slice(R(9)) + (R(2) ? '.' + (R(1e9) + '').slice(R(9)) : '') + (R(9) ? '' : pick(['e5', ' ', '.', 'x', '\u00a0', 'n', '123456789012'])); out.push(Object.is(Number(s), -0) + ' ' + Number(s) + ' ' + +s + ' ' + parseFloat(s) + ' ' + parseInt(s)) }
const shared = { z: [1] }, cyc = { a: 1 }; cyc.me = cyc; const arr = [1, 2]; arr.x = 5; class K { constructor() { this.q = 1 } get g() { return 1 } }
const vals = [1, 'x', null, undefined, 5n, true, Symbol.iterator, () => 1, {}, [], { a: 1, b: 'x', c: null, d: undefined, e: 5n, f: -0 }, [1, , 3], arr, cyc, { p: shared, q: shared, r: [shared] }, new K, new Map([[1, { a: 2 }], [shared, shared]]), new Set([1, 'a', shared]), new Date(5), new Date(NaN), { get a() { return 7 } }, Object.create({ i: 1 }, { h: { value: 2 }, v: { value: 3, enumerable: true } }), { [Symbol('s')]: 1, t: 2 }, Object.freeze({ a: [1] }), Object.freeze([1, { b: 2 }]), { 1: 'a', 0: 'b', x: 1 }, new Error('boo'), /a/gi, new Uint8Array([1, 2]), [new ArrayBuffer(3)], Object(1), { f() { } }, new Proxy({}, {}), Object.create(null), new WeakMap, { deep: { deep: { deep: [new Map([['k', [new Date(1)]]])] } } }, Array.from({ length: 200 }, (_, i) => ({ i })), Object.assign(new Date(3), { x: 1 }), Object.assign(new Map([[1, 2]]), { y: 1 }), class extends Array { }, new (class A2 extends Array { })(3), new (class M2 extends Map { })([[1, 2]]), Object.fromEntries(Array.from({ length: 40 }, (_, i) => ['k' + i, { i }])), 'constructor', { __proto__: { x: 1 }, y: 2 }]
{ let o = {}; vals.push(o); for (let i = 0; i < 100; i++) o = o.n = { i } }
for (const v of vals) { out.push(go(() => { const c = structuredClone(v); return [c, c !== null && typeof c === 'object' && [c === v, Object.getPrototypeOf(c) === Object.prototype, c.me === c, c.p !== undefined && c.p === c.q && c.r[0] === c.p, Object.isFrozen(c), JSON.stringify(Object.getOwnPropertyDescriptors(c))]] })) }
out.push(go(() => structuredClone()), go(() => structuredClone({ a: 1 }, null)), go(() => structuredClone({ a: 1 }, {})), go(() => structuredClone({ a: 1 }, 5)))
const td = new TextDecoder, tf = new TextDecoder('utf-8', { fatal: true }), tb = new TextDecoder('utf-8', { ignoreBOM: true }), tl = new TextDecoder('latin1')
for (const b of [new Uint8Array([97, 98]), new Uint8Array(0), new Uint8Array([0xef, 0xbb, 0xbf, 65]), new Uint8Array([200, 65]), new Uint8Array([97]).buffer, new DataView(new ArrayBuffer(2)), 5, undefined]) for (const d of [td, tf, tb, tl]) out.push(go(() => d.decode(b)))
for (let k = 0; k < 200; k++) out.push(go(() => [[1, [2]], [3], 4, [, 5], []].flatMap(x => R(2) ? x : [x, x])))
let sum = 0; out.forEach((l, i) => { for (let k = 0; k < l.length; k++) sum = (Math.imul(sum, 31) + l.charCodeAt(k)) | 0; if (i % 1000 === 999) console.log(i, sum, l.slice(0, 60)) }); console.log(out.length, sum)
