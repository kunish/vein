// `instanceof` and taking apart in hot loops, for objects of many layouts.
const log = (...a: any[]) => console.log(...a)
class A { a = 1 } class B extends A { b = 2 } class C extends B { } class D { }
function F(this: any) { this.f = 1 } const G: any = function () { }
const nul = Object.create(null), fromA = Object.create(new A), pa = new Proxy(new A, {}), ps = new Proxy({}, { getPrototypeOf: () => A.prototype })
const all: any[] = [new A, new B, new C, new D, {}, [], () => 1, nul, fromA, pa, ps, null, undefined, 1, 'a', Object.create(pa), new (F as any), new G, new Date(0), new Map, /x/, new Error('x'), new TypeError('y')]
const tests: [string, any][] = [['A', A], ['B', B], ['D', D], ['F', F], ['Object', Object], ['Function', Function], ['Error', Error], ['Array', Array], ['bound', A.bind(null)]]
const isA = (x: any) => x instanceof A
for (const set of [all.slice(0, 1), all.slice(0, 5), all]) { let n = 0; for (let i = 0; i < 40000; i++) if (isA(set[i % set.length])) n++; log('A', set.length, n, set.map(x => isA(x) ? 1 : 0).join('')) }
for (const [name, T] of tests) { let n = 0; for (let i = 0; i < 20000; i++) if (all[i % all.length] instanceof T) n++; log(name, n) }
// The prototype of a function, or of an object, becomes another one on the way.
const old = G.prototype, one: any = {}, was = new G; let s = ''
const isG = (x: any) => x instanceof G
for (let i = 0; i < 60000; i++) { if (i === 20000) G.prototype = {}; if (i === 30000) Object.setPrototypeOf(one, G.prototype); if (i === 40000) G.prototype = old; if (i === 50000) Object.defineProperty(G, Symbol.hasInstance, { value: () => true }); const r = (isG(was) ? 1 : 0) + (isG(one) ? 2 : 0) + (isG({}) ? 4 : 0); if (i % 10000 === 5000) s += r } log(s)
const never = (x: any) => { try { return x instanceof (i3 as any) } catch (e: any) { return e.constructor.name } }; let i3: any = A; let t = ''
for (let i = 0; i < 30000; i++) { if (i === 10000) i3 = {}; if (i === 20000) i3 = B; const r = never(all[1]); if (i % 10000 === 5000) t += r + ' ' } log(t)
// Taking apart, with what is given if something is missing.
const f = ({ a, b = 5, c: { d = 7 } = {} as any, ...r }: any) => a + b + d + Object.keys(r).length, g = ({ a, b, c = 3 }: any) => a + b + c, h = ([x, , y = 4]: any, [z] = [1]) => x + y + z
const os: any[] = [{ a: 1 }, { a: 1, b: 2 }, { b: undefined, a: 3 }, { a: 1, c: { d: 9 }, e: 1, f: 2 }, Object.create({ a: 4, b: 1 })], ls: any[] = [[1, 2, 3], [1], [1, 2, undefined], [5, 6, 7, 8]]
let n = 0; for (let i = 0; i < 40000; i++) { const o = os[i % 5]; n += f(o) + h(ls[i % 4]) + h(ls[i % 3], [i % 2]); const q = g(o); if (q === q) n += q } log(n)
for (const bad of [null, undefined, 1, 'ab']) { let r = ''; for (let i = 0; i < 3000; i++) try { r = String(g(i < 2990 ? os[1] : bad)) } catch (e: any) { r = e.constructor.name } log(r) }
