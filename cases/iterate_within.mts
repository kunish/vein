// Small functions that iterate, close iterators or catch, put in place where they are called; errors from every part of them.
const log = (...a: any[]) => console.log(...a)
const pair = ([x, , z]: any) => x + z, two = ([a, b = 7]: any) => a * 10 + b, deep = ([[a], { b }]: any) => a + b, rest = ([a, ...r]: any) => a + r.length
const sum = (l: any) => { let s = 0; for (const x of l) s += x; return s }
const upTo = (l: any, n: number) => { for (const x of l) if (x > n) return x; return -1 }
const safe = (f: any, v: any) => { try { return f(v) } catch (e: any) { return 'E' + e.message.length } finally { done++ } }
const each = (l: any, f: any) => { let n = 0; for (const x of l) { n += f(x); if (n > 1e6) break } return n }
const ents = (m: any) => { let s = 0; for (const [k, v] of m) s += k * v; return s }
let done = 0, closed = 0
const own = (n: number, bad = -1): any => ({ [Symbol.iterator]() { let i = 0; return { next: () => { if (i === bad) throw new Error('next ' + i); return i < n ? { value: i++, done: false } : { value: undefined, done: true } }, return() { closed++; return {} } } } })
function* gen(n: number) { try { for (let i = 0; i < n; i++) yield i } finally { closed++ } }
const l = [1, 2, 3, 4, 5], m = new Map([[1, 2], [3, 4]]), st = new Set([4, 5, 6])
const rounds = (name: string, f: (i: number) => any) => { let n = 0, s = ''; for (let i = 0; i < 12000; i++) { const r = f(i); if (typeof r === 'number') n += r; else if (i % 3000 < 2) s += r + ' ' } log(name, n, s, done, closed) }
rounds('pair', i => pair(l) + two(i % 5 ? l : [i]) + rest(l))
rounds('deep', i => deep([[i], { b: 2 }]))
rounds('sum', i => sum(l) + sum([i, 1.5]) + sum([]))
rounds('sum of', i => sum(i % 7 === 6 ? st : i % 11 === 10 ? gen(4) : i % 13 === 12 ? own(5) : l))
rounds('upTo', i => upTo(l, i % 7) + upTo(i % 5 ? l : gen(6), 2) + upTo(i % 9 ? l : own(9), 3))
rounds('ents', i => ents(m) + ents([[i, 2], [1, 1]]))
rounds('safe', i => safe((v: any) => v.x.y, i % 4 ? { x: { y: i } } : { x: null }))
rounds('safe sum', i => safe(sum, i % 6 ? l : i % 4 ? null : own(6, 3)))
rounds('safe pair', i => safe(pair, i % 1000 === 999 ? 5 : l))
rounds('each', i => each(l, (x: number) => x + i))
rounds('each throws', i => safe((v: any) => each(v, (x: number) => { if (x === 3 && i % 2000 === 1999) throw new Error('three'); return x }), i % 3 ? l : i % 2 ? own(5) : gen(5)))
rounds('late', i => { let k = 0, t = 0; try { for (const x of i % 2 ? l : own(4)) { k = x; t += x; if (i % 500 === 77 && x === 2) null!.foo } } catch (e: any) { return k * 1000 + t } return t })
const nest = (a: any) => { let s = 0; for (const r of a) for (const x of r) s += x; return s }
rounds('nest', i => nest([l, [i], i % 50 ? [] : st]))
// A list whose iterator is taken away on the way, and brought back.
const was = Array.prototype[Symbol.iterator]
rounds('changed', i => { if (i === 9000) Array.prototype[Symbol.iterator] = function* (this: any) { for (let k = 0; k < this.length; k++) yield this[k] * 2 } as any; if (i === 9100) Array.prototype[Symbol.iterator] = was; return pair(l) + sum(l) })
