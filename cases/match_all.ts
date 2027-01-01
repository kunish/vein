// Everything `matchAll` can be asked, and what stands in its way.
// @ts-nocheck
const s = 'a1b22c333', p = (x) => console.log(x); p([...s.matchAll(/\d+/g)].map((m) => m[0] + m.index)); p([...s.matchAll('\\d')].length); p([...s.matchAll(/x*/gu)].length); p([...'😀a'.matchAll(/(?:)/gu)].map((m) => m.index)); p([...'😀a'.matchAll(/(?:)/g)].map((m) => m.index))
const r = /\d/g; r.lastIndex = 3; p([...s.matchAll(r)].map((m) => m.index)); p(r.lastIndex); r.lastIndex = -2; p([...s.matchAll(r)].length); r.lastIndex = 2.7; p([...s.matchAll(r)][0].index); r.lastIndex = '4'; p([...s.matchAll(r)][0].index)
try { s.matchAll(/a/) } catch (e) { p(e.message) } const it = s.matchAll(/\d/g); p(Object.prototype.toString.call(it)); p(it[Symbol.iterator]() === it); const P = Object.getPrototypeOf(it); p(Reflect.ownKeys(P)); p(Object.getOwnPropertyDescriptor(P, 'next')); p(Object.getPrototypeOf(P) === Object.getPrototypeOf(Object.getPrototypeOf([][Symbol.iterator]())))
for (const x of [{}, null, 1, P]) try { P.next.call(x) } catch (e) { p(e.constructor.name) } p(it); p(it.next()); p(P.next.length + P.next.name)
class R extends RegExp { exec(x) { const m = super.exec(x); if (m) m[0] = '<' + m[0] + '>'; return m } } p([...s.matchAll(new R('\\d', 'g'))].map((m) => m[0])); class Q extends RegExp { static get [Symbol.species]() { return R } } p([...s.matchAll(new Q('\\d', 'g'))].map((m) => m[0]))
const y = /\d/gy; y.lastIndex = 1; p([...s.matchAll(y)].map((m) => m.index)); p([...RegExp.prototype[Symbol.matchAll].call(/\d/, s)].length); p([...s.matchAll(/(?<n>\d)/g)][0].groups.n); p(Reflect.ownKeys(it), Object.keys(it))
const old = RegExp.prototype.exec; let c = 0; RegExp.prototype.exec = function (x) { c++; return old.call(this, x) }; p([...s.matchAll(/\d/g)].length + ' ' + c)
