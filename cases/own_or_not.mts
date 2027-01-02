// Asking whether an object has a property itself, in every way there is, with objects of every kind.
const P = { inh: 1 }; class K { x = 1; #p = 2; get g() { return 1 } m() {} }
const objs: any[] = [{ a: 1, b: 2 }, Object.create(P, { own: { value: 1 } }), new K(), [1, 2, 3], function f(a) {}, Object.defineProperty({}, "a", { get() { return 1 } }), Object.defineProperty({}, "b", { value: 1, enumerable: false }), new Uint8Array(3), new String("abc"), new Proxy({ a: 1 }, { has: () => true, getOwnPropertyDescriptor: (t, k) => Reflect.getOwnPropertyDescriptor(t, k) }), Object.create(null), new Map(), new Date(0), Math, globalThis, new Error("x"), (function () { return arguments })()]
const keys = ["a", "b", "inh", "own", "x", "g", "m", "length", "name", "prototype", "0", "1", "3", "toString", "stack", "message", "zz", "constructor", "__proto__", "foo", "callee"]
const A = (o: any, k: any) => Object.hasOwn(o, k), B = (o: any, k: any) => Object.prototype.hasOwnProperty.call(o, k), C = (o: any, k: any) => k in o
const all = () => objs.map(o => keys.map(k => +A(o, k) + "" + +B(o, k) + +C(o, k)).join(" ")).join("\n")
let first = all(); for (let i = 0; i < 400; i++) if (all() !== first) throw new Error("changed at " + i); console.log(first)
// It may change while everything is compiled.
(Object.prototype as any).zz = 1; console.log(all()); delete (Object.prototype as any).zz; (P as any).foo = 1; objs[0].foo = 2; delete objs[0].a; Object.setPrototypeOf(objs[0], null); objs[3].foo = 1; delete objs[2].x; objs[4].zz = 1; console.log(all())
const d: any = {}; for (let i = 0; i < 3000; i++) { d["k" + i] = i; if (i % 3 === 0) delete d["k" + (i - 1)] } let n = 0; for (let i = 0; i < 3000; i++) n += +Object.hasOwn(d, "k" + i) + 2 * +("k" + i in d) + 4 * +d.hasOwnProperty("k" + i); console.log(n)
for (const k of [1, Symbol.iterator, null, undefined, 2.5]) for (const o of objs.slice(0, 9)) console.log(A(o, k), B(o, k), C(o, k))
for (const o of [null, undefined, 5, "abc"]) for (const k of ["length", "0", "a"]) { const r: any[] = []; for (const f of [A, B, C]) try { r.push(f(o, k)) } catch (e: any) { r.push(e.message) } console.log(...r) }
