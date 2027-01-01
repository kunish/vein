const log = []; const P = Object.getPrototypeOf; const IP = P(P([][Symbol.iterator]())), MP = P(new Map().entries()), SP = P(new Set().values()), AP = P([].values()), StrP = P(''[Symbol.iterator]())
const first = x => { const [a, b = 'none'] = x; return [a, b] }; const one = x => { const [a] = x; return a }; const brk = x => { for (const v of x) { if (v !== 'never') return v } return 'end' }; const rest = x => { const [a, ...r] = x; return [a, r] }
const srcs = () => [new Map([[1, 2], [3, 4]]), new Set(['a', 'b']), new Map(), new Set(), [7, 8], 'xy', new Map([[5, 6]]).keys(), new Set([9]).entries(), [1, 2].entries(), 'pq'[Symbol.iterator](), new Uint8Array([3, 4]), 'aXbX'.matchAll(/X/g)]
const all = tag => { const r = []; for (let i = 0; i < 3; i++) for (const f of [first, one, brk, rest]) for (const s of srcs()) { try { r.push(f(s)) } catch (e) { r.push(e.constructor.name + e.message) } } console.log(tag, JSON.stringify(r)) }
const warm = () => { for (let i = 0; i < 400; i++) for (const f of [first, one, brk, rest]) for (const s of srcs()) f(s) }
const mono = (f, mk) => { const g = new Function('f', 'mk', 'n', 'let r; for (let i = 0; i < n; i++) r = f(mk(i)); return r'); return g }
warm(); all('plain')
const m1 = (x) => { const [a] = x; return a }, s1 = (x) => { const [a] = x; return a }, mb = (x) => { for (const [k, v] of x) return k + v }; for (let i = 0; i < 3000; i++) { m1(new Map([[i, i]])); s1(new Set([i])); mb(new Map([[i, 1]])) }
const mono1 = t => console.log(t, m1(new Map([[1, 2]])), s1(new Set([3])), mb(new Map([[4, 5]])), m1(new Map()), s1(new Set()), mb(new Map()))
mono1('mono')
let n = 0; IP.return = function () { n++; return {} }; mono1('ret'); all('ret'); console.log(n); delete IP.return; mono1('gone'); all('gone')
Object.defineProperty(IP, 'return', { get() { n += 100; return undefined }, configurable: true }); mono1('getter'); all('getter'); console.log(n); delete IP.return
MP.return = function () { n++; return 5 }; for (const f of [() => mono1('bad'), () => s1(new Set([1]))]) try { f() } catch (e) { console.log(e.name, e.message) } delete MP.return
const own = new Map([[1, 2], [3, 4]]).entries(); own.return = () => { n += 7; return {} }; m1(own); console.log(n, own.next())
const next = MP.next; MP.next = function () { const r = next.call(this); if (!r.done) r.value = ['n', r.value]; return r }; mono1('next'); all('next'); MP.next = next; mono1('back')
const it = Map.prototype[Symbol.iterator]; Map.prototype[Symbol.iterator] = function* () { yield ['mine', this.size] }; mono1('sym'); all('sym'); Map.prototype[Symbol.iterator] = it; mono1('back')
class M2 extends Map { *[Symbol.iterator]() { yield ['m2', 1] } } class M3 extends Map { } class S3 extends Set { }; console.log(m1(new M2([[1, 2]])), m1(new M3([[1, 2]])), s1(new S3([8])), mb(new M3([[1, 1]])))
const om = new Map([[1, 2]]); om[Symbol.iterator] = () => [['own', 0]].values(); console.log(m1(om), mb(om)); const px = new Map([[1, 2]]); px.foo = 1; console.log(m1(px)); for (const bad of [null, undefined, 5, {}, Object.create(new Map())]) try { console.log(m1(bad)) } catch (e) { console.log(e.name, e.message) }
// Changed while under way.
const live = new Map([[1, 1]]); const seen = []; for (const [k] of live) { seen.push(k); if (k < 200) { live.set(k + 1, 1); if (k > 1) live.delete(k - 1) } } console.log(seen.length, live.size); const mm = new Map([[1, 1], [2, 2]]); for (const [k] of mm) { if (k === 1) { mm.clear(); mm.set(9, 9) } else { console.log(k); break } }
const keep = []; for (let i = 0; i < 20000; i++) { const s = new Set([{ i }]); const [o] = s; keep.push(o) } console.log(keep.every((o, i) => o.i === i)); let c = 0; for (let i = 0; i < 20000; i++) { const mp = new Map([[{ i }, { j: i }]]); const [[k, v]] = mp; if (k.i === i && v.j === i) c++ } console.log(c)
import vm from 'node:vm'; const ctx = vm.createContext({ om: new Map([[1, 2]]), m1 }); console.log(vm.runInContext('const g = x => { const [a] = x; return a }; let r; for (let i = 0; i < 3000; i++) r = [g(new Map([[i, 1]])), g(om), m1(new Map([[i, 3]])), m1(new Set([i]))]; JSON.stringify(r)', ctx))
