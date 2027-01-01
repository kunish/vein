// Typed arrays, maps and sets made from ordinary lists in one go, and from those that are not.
const kinds: any[] = [Int8Array, Uint8Array, Uint8ClampedArray, Int16Array, Uint16Array, Int32Array, Uint32Array, Float32Array, Float64Array]
const list = [0, -0, 1, -1, 1.5, 2.5, 255, 256, 300, -129, 65536, 4294967296, NaN, Infinity, -Infinity, 1e300]
for (const C of kinds) for (let i = 0; i < 3; i++) {
    const a = new C(list), b = C.from(list)
    console.log(C.name, a.length, a.byteLength, a.buffer.byteLength, a.byteOffset, [...a].join(), [...b].join() === [...a].join(), Object.is(a[1], -0), a.constructor === C, b instanceof C)
}
const say = (f: () => any) => { try { const v = f(); console.log(ArrayBuffer.isView(v) ? `${v.constructor.name} ${[...(v as any)].join()}` : v) } catch (e: any) { console.log(e.name, e.message) } }
class Mine extends Uint8Array { extra = 5; sum() { let n = 0; for (const x of this) n += x; return n } }
class Plain extends Int16Array { }
for (let i = 0; i < 3; i++) {
    say(() => new Uint8Array([1, , 3] as any))
    say(() => new Uint8Array(['7', true, null, undefined, { valueOf: () => 9 }, [4]] as any))
    say(() => Uint8Array.from(['7', true, { valueOf: () => 9 }] as any))
    say(() => Uint8Array.from([1, 2, 3], x => x * 2))
    say(() => Uint8Array.from({ length: 2, 0: 4, 1: 5 }))
    say(() => Uint8Array.from(null as any))
    say(() => (Uint8Array as any).from.call({}, [1]))
    say(() => (Uint8Array as any).from.call(Array, [1, 2]))
    say(() => new BigInt64Array([1n, 2n]))
    say(() => new BigInt64Array([1] as any))
    say(() => BigInt64Array.from([1] as any))
    say(() => new Uint8Array([1n] as any))
    say(() => (Uint8Array as any)([1]))
    say(() => { const m = new Mine([1, 2, 3]); return [m.sum(), m.extra, m.length, m instanceof Mine].join() })
    say(() => { const m = Mine.from([4, 5]) as Mine; return [m.sum(), m.extra, m.length].join() })
    say(() => new Plain([1, 2, 70000]))
    say(() => Plain.from([1, 2, 70000]))
    say(() => new Uint8Array([]))
    say(() => new DataView([1] as any))
    say(() => Reflect.construct(Uint8Array, [[1, 2]], Int8Array).constructor.name)
}
// Who asks for the prototype may change the list: by the specification that comes first, V8 has read it by then, so only what both agree on.
const given = [1, 2, 3]
const odd = new Proxy(function () { }, { get(t: any, k) { if (k === 'prototype') { given.push(4); given.length = 3; return Mine.prototype } return t[k] } })
console.log([...Reflect.construct(Uint8Array, [given], odd)].join())
// A list with a way of its own, and one of another class.
const own: any = [1, 2, 3]; own[Symbol.iterator] = function* () { yield 8; yield 9 }
class L extends Array { *[Symbol.iterator]() { yield 6 } }
const l = new L(); l.push(1, 2)
for (let i = 0; i < 3; i++) console.log([...new Uint8Array(own)].join(), [...Uint8Array.from(own as any)].join(), [...new Set(own)].join(), [...new Uint8Array(l)].join(), [...new Set(l)].join())
// The buffers are not the same.
const x = new Float64Array([1, 2]), y = new Float64Array([1, 2]); x[0] = 7; console.log(y[0], x.buffer !== y.buffer, new Float64Array(x)[0])

const o = {}, s = Symbol('s')
for (let i = 0; i < 3; i++) {
    const t = new Set([1, 1, '1', -0, 0, NaN, NaN, o, o, {}, s, s, null, undefined, null, 5n, 5n, true, 'a' + i, 'a' + i])
    console.log(t.size, [...t].map(String).join(), Object.is([...t][2], 0), t.has(NaN), t.has(-0), t.has('a' + i), t.has(5n))
    const m = new Map<any, any>([[1, 'a'], [1, 'b'], [-0, 'z'], ['k' + i, 2], [o, 3], [NaN, 4], ['k' + i, 5]])
    console.log(m.size, m.get(1), m.get(0), Object.is([...m.keys()][1], 0), m.get('k' + i), m.get(o), m.get(NaN))
    say(() => new Map([[1, 2], 3] as any).size)
    say(() => new Map([[1]] as any).get(1))
    say(() => new Map([{ 0: 'x', 1: 'y' }] as any).get('x'))
    say(() => new Set([1, , 2] as any).has(undefined))
    say(() => new Map([, [1, 2]] as any).size)
    say(() => new Set([]).size + new Map([]).size)
}
let n = 0
for (let i = 0; i < 20000; i++) {
    const few = new Set([i, i + 1, i]), many = new Set([i, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17]), m = new Map([[i, i], [i + 1, 2]])
    few.add(i + 2); few.delete(i); m.delete(i); m.set(3.5, 1)
    n += few.size + many.size + m.size + (few.has(i) ? 1000 : 0) + m.get(i + 1)! + new Uint8Array([i, 1])[0] + Uint16Array.from([i, 2])[0]
}
console.log(n)
// The way that lists are gone through is another one at last; what is added is looked up.
const add = Set.prototype.add; Set.prototype.add = function (v) { return add.call(this, v * 2) }; console.log([...new Set([1, 2])].join()); Set.prototype.add = add
const was = Array.prototype[Symbol.iterator]
Array.prototype[Symbol.iterator] = function* () { yield 42 } as any
const r = [new Uint8Array([1, 2]).length, new Set([1, 2]).has(42), Uint8Array.from([1, 2])[0]]
Array.prototype[Symbol.iterator] = was
console.log(r.join(), new Uint8Array([1, 2]).length, new Set([1, 2]).has(42))
