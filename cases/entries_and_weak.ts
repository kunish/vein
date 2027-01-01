// Object.fromEntries, flat and what is held weakly: with everything they may be given.
{
const j = x => console.log(JSON.stringify(x), Array.isArray(x) ? x.length : Object.keys(x))
let r; const F = [[['a', 1], ['b', 2], ['a', 3]], [[1, 'x'], [0, 'y'], ['z', 0], ['__proto__', 5]], new Map([['q', 1]]), [[Symbol.iterator, 1]], [{ 0: 'k', 1: 'v' }], [['toString', 1], [{ toString: () => 'obj' }, 2], [null, 3], [undefined, 4]]]
for (let i = 0; i < 100; i++) r = F.map(x => Object.fromEntries(x)); r.forEach(j); console.log(Object.getPrototypeOf(r[1]) === Object.prototype, r[3][Symbol.iterator], Object.getOwnPropertyDescriptor(r[0], 'a'))
for (const x of [null, undefined, 5, [1], ['ab'], [null]]) try { Object.fromEntries(x) } catch (e) { console.log(e.message) }
const log = []; Object.fromEntries([{ get 0() { log.push('0'); return { toString() { log.push('str'); return 'n' } } }, get 1() { log.push('1') } }]); console.log(log.join())
const L = [[1, 2, [3, [4, [5]]]], [, 1, , undefined], [[], [[]]], [new Proxy([1, [2]], {})], [{ length: 1, 0: 1 }, 'ab', null], Object.assign([[1]], { length: 3 })]
for (let i = 0; i < 100; i++) r = L.flatMap(l => [0, 1, 2, Infinity, -1, undefined].map(d => l.flat(d))); r.forEach(j)
class M extends Array {} const m = M.from([[1], M.from([2])]); console.log(m.flat() instanceof M, m.flat()); console.log(Array.prototype.flat.call({ length: 2, 0: [1], 1: 2 }))
const p = [1, [2, 3]]; Object.defineProperty(Array.prototype, 1, { set() { console.log('set') }, get() { return 'up' }, configurable: true }); delete Array.prototype[1]
const o = {}; let w = new WeakRef(o); console.log(w.deref() === o, w); for (const b of [1, null, Symbol.for('x')]) try { new WeakRef(b) } catch (e) { console.log(e.message) }
}
{
const t = f => { try { f(); console.log('ok') } catch (e) { console.log(e.name, e.message) } }
const r = new FinalizationRegistry(() => {}), o = {}
for (const b of [1, null, 's', Symbol.for('x')]) { t(() => new WeakRef(b)); t(() => r.register(b)); t(() => r.unregister(b)); t(() => r.register(o, 1, b)); t(() => new WeakSet([b])); t(() => new WeakMap([[b, 1]])) }
t(() => r.register(o, o)); t(() => new FinalizationRegistry(1)); t(() => FinalizationRegistry()); t(() => WeakRef()); t(() => r.register(o, 1, undefined)); t(() => new WeakRef(Symbol('u'))); t(() => WeakRef.prototype.deref.call(1)); t(() => Object.fromEntries(null))
}
export {}
