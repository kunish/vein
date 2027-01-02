// Object.keys and getOwnPropertyNames give a copy of a list that is kept for objects that look the same: nobody may see that.
const make: (() => any)[] = [() => ({ a: 1, b: 2, c: 3 }), () => ({}), () => ({ 2: 1, 1: 2, x: 3 }), () => Object.defineProperty({ a: 1 }, "h", { value: 1 }), () => ({ get g() { return 1 }, a: 1 }), () => ({ [Symbol("s")]: 1, t: 2 }), () => Object.create({ up: 1 }, { o: { value: 1, enumerable: true } }), () => [1, 2], () => Object.assign([1], { x: 1 }), () => Object.setPrototypeOf({ q: 1 }, Array.prototype), () => Object.assign(Object.create(null), { z: 1 }), () => "ab", () => new Map(), () => function f(a: any) {}, () => Object.freeze({ f: 1 }), () => new (class { x = 1; #y = 2; z = 3 })()]
const big: any = {}; for (let i = 0; i < 100; i++) big["k" + i] = i
const say = (o: any) => [Object.keys(o), Object.getOwnPropertyNames(o)].map(l => l.length + ":" + l.slice(0, 5)).join("|")
const all = () => make.map(f => say(f())).join(" ") + say(big)
const first = all(); for (let i = 0; i < 300; i++) if (all() !== first) throw new Error("at " + i); console.log(first)
// What is given out can be changed.
for (let i = 0; i < 3000; i++) { const k = Object.keys({ a: 1, b: 2, c: 3 }); k.push("more"); k[0] = "other"; k.length = 1; const n: any = Object.getOwnPropertyNames({ a: 1, b: 2, c: 3 }); n.reverse(); n.extra = 1 } console.log(say({ a: 1, b: 2, c: 3 }))
// Something changes in between, lists die, and layouts come and go.
const o: any = { a: 1, b: 2, c: 3 }; for (let i = 0; i < 2000; i++) { Object.keys(o); if (i === 1000) delete o.a; if (i === 1500) o.a = 5; if (i % 100 === 0) (Object.prototype as any)["p" + i % 200] = i; if (i % 777 === 0) globalThis.gc?.() } console.log(say(o), Object.keys(o).concat(Object.keys(big)).length)
for (let i = 0; i < 200; i += 100) delete (Object.prototype as any)["p" + i]
let n = 0; for (let i = 0; i < 20000; i++) { const t: any = { a: i }; t["v" + i % 1500] = 1; n += Object.keys(t).length + Object.getOwnPropertyNames(t)[1]!.length } console.log(n)
