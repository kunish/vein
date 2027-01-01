// JSON.stringify and split with an expression over and over, while what they remember becomes wrong.
const log = (...a: any[]) => console.log(...a)
const J = JSON.stringify, out: string[] = []
class P { x = 1; y: any = [1, { z: null }] } class Q extends P { q = undefined; toJSON() { return { q: 'Q', n: J(new P) } } }
const list: any[] = [{ a: 1, b: 'x' }, new P, new Q, [new P, [], {}], { d: new Date(0), e: NaN, f: () => 1, g: 'é"\n', h: 1n < 2 }, 'text', 5, null, undefined, () => 1, { toJSON: () => 7 }]
for (let i = 0; i < 3000; i++) { const s = J(list[i % list.length]); if (i < 11 || i > 2988) out.push(String(s)) } log(out.join('\n'))
log(J({ a: [1, { b: 2 }] }, null, 2), J({ a: 1, b: 2, c: { a: 3 } }, ['a', 'c']), J({ a: 1, b: 'q' }, (k, v) => typeof v === 'number' ? v + 1 : v), J({ a: 1 }), J(list[0], null, '--'), J(list[0]))
const self: any = { a: 1 }; self.me = self; for (let i = 0; i < 3; i++) { try { J(self) } catch (e: any) { log(e.constructor.name) } log(J({ a: i })) } try { J({ a: 1, b: 2n }) } catch (e: any) { log(e.constructor.name) } log(J({ b: 1 }))
const in_ = { get a() { return J({ inner: [1, 2] }) }, b: 1 }; log(J(in_), J(in_))
;(Object.prototype as any).toJSON = function (this: any) { return 'proto' }; log(J({ a: 1 }), J([1])); delete (Object.prototype as any).toJSON; log(J({ a: 1 }), J([1]))
const big = Array.from({ length: 2000 }, (_, i) => ({ i, s: 's' + i })); log(J(big).length, J(big[1]), J('ü'.repeat(3000)).length)
let n = 0; for (let i = 0; i < 20000; i++) { const o: any = { ['k' + i % 300]: i, v: [i] }; n += J(o).length } log(n)
const sp = (s: string, l?: any) => s.split(/,\s*|(;)/, l); let m = 0; for (let i = 0; i < 5000; i++) m += sp('a, b;c,' + i).length + sp('a,b', 1).length + sp('').length; log(m, sp('a, b;c'), sp('x', 0))
class R2 extends RegExp { } const r: any = new R2(','); log('a,b'.split(r)); const own: any = /,/; own.constructor = R2; log('a,b'.split(own), sp('a,b'))
const was = Object.getOwnPropertyDescriptor(RegExp, Symbol.species)!; let asked = 0; Object.defineProperty(RegExp, Symbol.species, { get() { asked++; return RegExp }, configurable: true }); sp('a,b'); sp('a,b'); log(asked); Object.defineProperty(RegExp, Symbol.species, was); log(sp('a,b'), asked)
RegExp.prototype.exec = function () { asked += 100; return null }; log(sp('a,b'), asked > 2)
// The same layout with and without a gap, one right after the other.
for (let i = 0; i < 3; i++) { const o = { a: 1, b: [{ a: 2, b: 3 }] }; log(J(o), J(o, null, 1), J(o), J(o, ['a']), J(o, null, '')) }
