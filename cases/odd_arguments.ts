// Object.is, Math.max of lists, at, Reflect.get: with everything they may be given.
{
const V = [undefined, null, true, false, 0, -0, 1, NaN, -NaN, 1.5, 'a', 'ab', 'a' + 'b', Symbol.iterator, {}, [], 5n, 10n ** 30n, -5n, Infinity]; const W = [...V.slice(0, 16), 5n, 10n ** 30n, -5n, Infinity, 'ab'.slice(0, 1)]
const is = (a, b) => Object.is(a, b); let out; for (let i = 0; i < 100; i++) out = V.map(a => W.map(b => +is(a, b)).join('')); console.log(out.join('\n'), Object.is(), Object.is(1))
const L = [[1, 2, 3], [3, 1, 2], [0, -0], [-0, 0], [-0], [-0, -0], [NaN, 1], [1, NaN], [], [1, , 2], ['7', 3], [Infinity, -Infinity], [5], [-1, -2.5, 1e300], new Float64Array([4, 9]), { length: 2, 0: 5, 1: 6 }, null, undefined]
const mx = l => Math.max.apply(null, l), mn = l => Math.min.apply(null, l), any = (f, l) => f.apply(null, l), s = x => Object.is(x, -0) ? '-0' : String(x)
for (let i = 0; i < 300; i++) out = L.map(l => s(mx(l)) + '/' + s(mn(l)) + '/' + s(any(Math.max, l)) + '/' + s(any(Math.hypot, l))); console.log(out.join('\n'))
for (let i = 0; i < 300; i++) out = [any(Math.max, [1, 2]), any((...a) => a.length, [1, 2, 3]), any(String, [9])].join(); console.log(out)
for (const b of [5, 'x', { length: 1 }]) for (let i = 0; i < 100; i++) try { out = mx(b) } catch (e) { out = e.message } finally { if (i === 99) console.log(out) }
const at = (a, i) => a.at(i); const A = [[1, 2, 3], [], { length: 2.7, 0: 'a', 1: 'b' }, { length: -1 }, { length: '2', 1: 'z' }]; const I = [0, 1, -1, -3, 5, -9, 1.7, -1.2, NaN, undefined, '1', null, 2 ** 32, -Infinity]
for (let i = 0; i < 100; i++) out = A.map(a => I.map(k => String(Array.prototype.at.call(a, k))).join()); console.log(out.join('\n')); try { Array.prototype.at.call(null, 0) } catch (e) { console.log(e.message) }
const o = { a: 1, get b() { return this }, [Symbol.iterator]: 3 }, r = { z: 1 }; for (let i = 0; i < 100; i++) out = [Reflect.get(o, 'a'), Reflect.get(o, 'b') === o, Reflect.get(o, 'b', r) === r, Reflect.get(o, Symbol.iterator), Reflect.get([7, 8], 1), Reflect.get([7], 'length'), Reflect.get(o, 'q')].join(); console.log(out)
for (const x of [1, null, 's']) try { Reflect.get(x, 'a') } catch (e) { console.log(e.message) }
let n = 0; const p = new Proxy({}, { get(t, k, r) { n++; return [String(k), r === p].join() } }); console.log(Reflect.get(p, 'k'), Reflect.get(p, Symbol.toPrimitive), n)
const order = []; try { Reflect.get({}, { toString() { order.push('k'); return 'x' } }) } catch {} console.log(order.join())
}
{
  // What makes a number of itself is asked once, the length first.
  const said: string[] = [], n = (name: string, v: number) => ({ valueOf() { said.push(name); return v } }) as any
  console.log([1, 2, 3].at(n('place', 1)), new Uint8Array([4, 5]).at(n('typed', -1)), Array.prototype.at.call({ length: n('length', 2), 0: 'a', 1: 'b' }, n('at', -1)), 'xyz'.at(n('text', 1)), said.join())
}
export {}
