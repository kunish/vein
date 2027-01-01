// Parts of arrays and arrays joined: short and long ones, with holes, of other kinds, and with everything changed on the way.
const log = (...a: any[]) => console.log(...a), ends: any[] = [undefined, 0, 1, -1, 3, -3, 2.7, -0, NaN, Infinity, -Infinity, '2', null, true, { valueOf: () => 1 }, 100], mk = (n: number) => Array.from({ length: n }, (_, i) => i)
const sl = (a: any, x?: any, y?: any) => a.slice(x, y), all = (a: any[]) => ends.map(x => ends.map(y => sl(a, x, y).join()).join('|')).join('/')
let h = ''; for (let r = 0; r < 60; r++) h = [0, 1, 4, 19, 20, 21, 50].map(n => all(mk(n))).join('\n'); log(h)
const holes = [1, , 3, undefined, , 6]; for (let r = 0; r < 500; r++) h = [sl(holes), sl(holes, 2), sl(holes, 0, 2), sl(holes, 1, 2)].map(a => [a.length, Object.keys(a)].join()).join(' '); log(h)
;(Array.prototype as any)[1] = 'P'; log(sl(holes), Object.keys(sl(holes))); delete (Array.prototype as any)[1]
class Sub extends Array { } const s = Sub.from([1, 2, 3]); log(s.slice(1) instanceof Sub, s.slice(1), s.concat([4]) instanceof Sub, [0].concat(s).length, [0].concat(s) instanceof Sub)
log(Array.prototype.slice.call('abc', 1), Array.prototype.slice.call({ 0: 'x', 2: 'z', length: 3 }), (function (..._: any[]) { return Array.prototype.slice.call(arguments, 1) })(1, 2, 3), Array.prototype.slice.length, Array.prototype.slice.name, String(Array.prototype.slice), 'prototype' in Array.prototype.slice); try { Array.prototype.slice.call(null) } catch (e: any) { log(e.constructor.name) } try { new (Array.prototype.slice as any)() } catch (e: any) { log(e.constructor.name) }
const shrink: any[] = [1, 2, 3, 4, 5]; log(shrink.slice({ valueOf() { shrink.length = 2; return 0 } } as any), shrink); const orig = [[1], { a: 1 }], copy = orig.slice(); log(copy[0] === orig[0], copy !== orig)
const cc = (a: any, ...b: any[]) => a.concat(...b), A = [1, 2], B = [3, , 5]; for (let r = 0; r < 500; r++) h = [cc(A, B), cc(A), cc(A, 7, B, 'q', [[8]]), cc([], [], []), cc(A, null, undefined), cc(mk(30), mk(40)).length].map(x => JSON.stringify(x)).join(' '); log(h, 1 in cc(B, A))
const like: any = { length: 2, 0: 'a', 1: 'b' }; log(cc(A, like).length); like[Symbol.isConcatSpreadable] = true; log(cc(A, like)); const no: any = [9, 9]; no[Symbol.isConcatSpreadable] = false; log(cc(A, no).length, cc(no, A).length)
;(Array.prototype as any)[Symbol.isConcatSpreadable] = false; log(cc(A, B).length); delete (Array.prototype as any)[Symbol.isConcatSpreadable]; log(cc(A, B).length); (Object.prototype as any)[Symbol.isConcatSpreadable] = false; log(cc(A, B).length); delete (Object.prototype as any)[Symbol.isConcatSpreadable]; log(cc(A, B).length)
const frozen = Object.freeze([1, 2, 3]); log(Object.isFrozen(frozen.slice()), frozen.slice(1), frozen.concat([4])); const ctor: any = [1, 2, 3]; ctor.constructor = { [Symbol.species]: function (n: number) { return { made: n } } }; log(ctor.slice(1), ctor.concat([1])); const pr = new Proxy([1, 2, 3], {}); log(pr.slice(1), Array.isArray(pr.slice()), A.concat(pr))
{
  // Pieces of lists with holes, of sealed ones, of other kinds; long after the code for it was made.
  const holes: any[] = [1, , 3, , 5, 6, 7, 8, 9, 10, 11, 12, 13, 14], ice = Object.freeze([1, 2, 3, 4, 5, 6]), named: any = Object.assign([1, 2, 3], { x: 1 })
  class Mine extends Array {}
  const mine = Mine.from([1, 2, 3, 4]), cut = (a: any, i?: any, j?: any) => a.slice(i, j); let n = 0
  for (let k = 0; k < 30000; k++) { const r = cut(holes, k % 9, 14 - k % 5); n += r.length + (1 in r ? 1 : 0); r.push(k); n += r.length }
  console.log(n, cut(holes, 0, 5), 1 in cut(holes), cut(ice, 1, -1), Object.isFrozen(cut(ice)), cut(named), cut(mine, 1) instanceof Mine, cut(holes, 9, 3), cut(holes, -3), cut(holes, NaN, 2.7), cut("text", 1, 3), cut({ __proto__: Array.prototype, length: 3, 1: "b" }))
  const kept: any[] = []; for (let k = 0; k < 20000; k++) { const r = cut([{ k }, { k: k + 1 }, { k: k + 2 }], 1); if (k % 1000 === 0) kept.push(r) }
  console.log(kept.every((r, i) => r.length === 2 && r[0].k === i * 1000 + 1 && r[1].k === i * 1000 + 2))
  const big = Array.from({ length: 5000 }, (_, i) => ({ i })); let sum = 0; for (let k = 0; k < 300; k++) sum += cut(big, k, -k || undefined).reduce((a: number, x: any) => a + x.i, 0); console.log(sum)
}
{
  const f = new Float64Array([1.5, -0, NaN, 1 / 3, 1e21]), told: string[] = []
  console.log(f.join(), f.join(""), f.join(undefined), f.join(null as any), f.join(7 as any), f.join({ toString() { told.push("asked"); return "|" } } as any), told, new BigInt64Array(3).join("-"), new Uint8Array(0).join("x"), new Uint8Array(1).join("x"))
  try { f.join(Symbol("s") as any) } catch (e: any) { console.log(e.name) }
  const buf = new ArrayBuffer(8, { maxByteLength: 16 } as any), u = new Uint8Array(buf); console.log(u.join({ toString() { (buf as any).resize(3); return "." } } as any))
}
{
  // What is thrown takes the place of nothing that is read there.
  const go = (a: any[], bad: number) => { let last: any = "none", n = 0; try { for (const x of a) { last = x; if (x === bad) throw new Error("at " + x); n += x } } catch (e: any) { return [last, n, e.message].join() } finally { n++ } return [last, n].join() }
  let t = ""; for (let k = 0; k < 20000; k++) { const s = go([1, 2, 3, 4, 5], k % 7); if (k > 19990) t += s + ";" } console.log(t)
}
