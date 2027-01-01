// Setters in loops: inherited, its own, private, replaced while running, throwing, with more than one layout, and what they give back.
class A { #x = 1; n = 0; get x() { return this.#x } set x(v: number) { this.#x = v; this.n++ } set #p(v: number) { this.#x = v * 2 } hid(v: number) { this.#p = v; return this.#x } }
class B extends A { set y(v: number) { this.x = v + 1; super.x = this.x * 2 } get y() { return this.x } }
class C extends B { extra = 5; set x(v: number) { super.x = -v } get x() { return super.x } }
const out: unknown[] = []
const run = (o: any, k: number) => { let s = 0; for (let i = 0; i < k; i++) { o.x = i; s += o.x; const r = (o.y = i); s += r } return s }
for (const o of [new A, new B, new C]) { let s = 0; for (let i = 0; i < 300; i++) s += run(o, 20); out.push(s, o.n, o.hid(4)) }
const lit: any = { _v: 0, get v() { return this._v }, set v(x) { this._v = x + 1 } }; let t = 0
for (let i = 0; i < 5000; i++) { lit.v = i; t += lit.v } out.push(t)
// Another one in its place: everybody has to hear of it.
const swap: any = Object.create({ set z(v: number) { this.a = v } }); let seen = 0
for (let i = 0; i < 4000; i++) { if (i === 3000) Object.defineProperty(Object.getPrototypeOf(swap), 'z', { set(v) { seen += v }, configurable: true }); swap.z = i } out.push(swap.a, seen)
const thrower: any = { set q(v: number) { if (v === 2500) throw new Error('at ' + v); this.w = v } }; let caught = ''
for (let i = 0; i < 4000; i++) try { thrower.q = i } catch (e: any) { caught += e.message } out.push(thrower.w, caught)
// Only a getter: nothing happens, or it throws; and setters that are called on what is no object.
const ro: any = Object.create({ get g() { return 1 } }); let fails = 0; for (let i = 0; i < 3000; i++) try { ro.g = i } catch (e) { if (e instanceof TypeError) fails++ } out.push(fails)
Object.defineProperty(Number.prototype, 'big', { set(v) { t += typeof this === 'object' || typeof this === 'number' ? v : 0 }, configurable: true }); for (let i = 0; i < 2000; i++) (5 as any).big = 1; out.push(t)
// Before something else of the same name is its own.
const own: any = Object.create({ set m(v: number) { this.k = v } }); const other = Object.create(Object.getPrototypeOf(own), { m: { value: 0, writable: true } }); for (let i = 0; i < 3000; i++) { (i % 2 ? own : other).m = i } out.push(own.k, other.m, other.k)
// The stack inside one.
class S { set s(v: number) { if (v === 2999) out.push(new Error('x').stack!.split('\n').slice(1, 3).map((l) => l.replace(/\(.*[\\/]|at .*[\\/]/, '').replace(/^\s+/, ''))) } } const ss = new S; function put(i: number) { ss.s = i } for (let i = 0; i < 3000; i++) put(i)
console.log(JSON.stringify(out, null, 1))
