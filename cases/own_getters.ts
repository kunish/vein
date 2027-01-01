// Getters that objects have themselves, and the global object, read by code that is long compiled when they become others.
const g = globalThis as any
const warm = (f: () => unknown) => { let v; for (let i = 0; i < 30000; i++) v = f(); return v }
const show = (...a: unknown[]) => console.log(...a)

let one: any = 'first'
Object.defineProperty(g, 'Shown', { get() { return one }, set(v) { one = v }, configurable: true })
declare const Shown: any
const read = () => Shown
show(warm(read)); one = 'second'; show(read())
g.Shown = 'set'; show(read())
Object.defineProperty(g, 'Shown', { get: () => 'other getter', configurable: true }); show(read(), warm(read))
delete g.Shown
try { show(read()) } catch (e) { show((e as Error).name) }
Object.defineProperty(g, 'Shown', { get: () => 'came back', configurable: true }); show(read(), warm(read))
delete g.Shown
Object.defineProperty(g, 'Shown', { get: () => 'back again', configurable: true }); show(read())
Object.defineProperty(g, 'Shown', { value: 'plain', configurable: true, writable: true }); show(read(), warm(read))
g.Shown = 7; show(read())

// One object, as modules have it.
let x = 1
const mod: any = { get x() { return x } }
const readX = () => mod.x
show(warm(readX)); x = 2; show(readX())
Object.defineProperty(mod, 'x', { get: () => 'new', configurable: true }); show(readX())
delete mod.x; show(readX())
Object.defineProperty(mod, 'x', { get: () => 'newer', enumerable: true, configurable: true }); show(readX(), warm(readX))
delete mod.x; mod.x = 5; show(readX())

// Objects that look the same with a getter each.
const make = (n: number) => ({ get v() { return n } })
const readV = (o: any) => o.v
const a = make(1), b = make(2)
show(warm(() => readV(a)), readV(b), warm(() => readV(b)), readV(a))
let sum = 0; for (let i = 0; i < 40000; i++) sum += readV(i & 1 ? a : b); show(sum)
delete (a as any).v; Object.defineProperty(a, 'v', { get: () => 10, enumerable: true, configurable: true }); show(readV(a), readV(b))

// `this`, a getter that throws, one that is taken away.
const t: any = { n: 3, get self() { return this.n }, get bad() { if (t.n > 3) throw new RangeError('too much'); return 'fine' } }
const readT = () => t.self, bad = () => { try { return t.bad } catch (e) { return String(e) } }
show(warm(readT), warm(bad)); t.n = 4; show(readT(), bad(), warm(bad))
Object.defineProperty(t, 'self', { get: undefined }); show(readT())

// A getter that is missing at first, and one only for writing.
const w: any = {}; let put = 0
Object.defineProperty(w, 'p', { set(v) { put = v }, configurable: true })
const readP = () => w.p
show(warm(readP)); w.p = 4; show(put, readP())
Object.defineProperty(w, 'p', { get: () => put }); show(readP()); w.p = 5; show(readP())

// Inherited from an object that has it itself.
const child = Object.create(mod); Object.defineProperty(mod, 'y', { get() { return this === child ? 'child' : 'mod' }, configurable: true })
const readY = (o: any) => o.y
show(warm(() => readY(mod)), readY(child), warm(() => readY(child)), readY(mod))
// Many of them on one object, as large modules have them.
const big: any = {}; for (let i = 0; i < 300; i++) Object.defineProperty(big, 'k' + i, { get: () => i + x, enumerable: true, configurable: true })
const readB = () => big.k7 + big.k299
show(warm(readB)); x = 100; show(readB()); Object.defineProperty(big, 'k7', { get: () => 0 }); show(readB()); delete big.k299; show(readB())
Object.freeze(big); show(readB())
