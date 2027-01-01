// `super` called where the registers have to grow: it is made again by another way, and must find what it had.
class Base extends Map<unknown, unknown> {}
class Middle extends Base {}
class Leaf extends Middle { constructor(from?: Map<unknown, unknown>) { super(from as any) } }
class Root { tag: string; constructor() { this.tag = new.target.name } }
class Up extends Root { n: number; constructor(n: number) { super(); this.n = n } }
class Over extends Up { constructor(n: number) { super(n + 1) } }
let last: Map<unknown, unknown> | undefined
const make = (n: number) => { last = new Leaf(last?.size === 9 ? undefined : last); last.set(n, n); const o = new Over(n); if (o.tag !== "Over" || o.n !== n + 1 || !(last instanceof Leaf)) throw new Error(`wrong at ${n}: ${o.tag}`) }
const down = (n: number): string => { if (n === 0) return "done"; make(n); return down(n - 1) }
const apply = (n: number): string => { if (n === 0) return "done"; make(n); return Reflect.apply(apply, null, [n - 1]) }
for (const n of [10, 100, 1000, 2000]) console.log(n, down(n), apply(n))
// The same code for many classes: what was made for one is not for the next.
const mixin = (B: any) => class extends B { constructor(...a: any[]) { super(...a) } }
const mixed = (B: any) => class extends B { constructor(a: any) { super(a) } who() { return new.target } }
let wrong = 0
for (let i = 0; i < 40; i++) {
    class A { x: number; t: any; constructor(x: number) { this.x = x; this.t = new.target } }
    const M = mixed(mixin(mixed(A)))
    for (let k = 0; k < 200; k++) { const o = new M(k); if (o.x !== k || o.t !== M || Object.getPrototypeOf(o) !== M.prototype) wrong++ }
}
console.log("wrong", wrong)
