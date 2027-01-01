// Arrays made in a function and spread into another or into a call at once, and what may go wrong with that.
const add = (a: any, b: any, c?: any) => c === undefined ? a + b : a + b + c
const count = (...a: any[]) => a.length
const forward = (...a: any[]) => add(...(a as [any, any]))
const behind = (...a: any[]) => add(1, ...(a as [any]))
const between = (...a: any[]) => count(0, ...a, 9, ...a)
const cat = (a: any, b: any) => [...a, ...b]
const wrap = (f: any) => (...a: any[]) => f(...a)
const wrapped = wrap(add), twice = wrap(wrap(add))
function told(f: any, n: number, value?: any, message?: any) { if (!value) throw new Error(`${n} ${message}`) }
function ok(...args: any[]) { told(ok, args.length, ...args) }

let sum = 0
for (let i = 0; i < 30000; i++) {
    sum += forward(i, 2) + behind(i) + between(i, i) + wrapped(i, 1) + twice(1, i, 1)
    sum += cat([i, 1], [2, 3])[2] + cat([i], []).length
    ok(true)
    ok(i + 1, 'never')
}
console.log(sum)

// What goes out is an array of its own.
const kept: any[] = []
function keep(i: number) {
    const a = [i, i + 1]
    const b = [...a, 7, ...a]
    a.push(5)
    b[0] = -1
    if (i % 5000 === 0) kept.push(a, b)
    return a.length * 10 + b.length
}
let lengths = 0
for (let i = 0; i < 20000; i++) lengths += keep(i)
console.log(lengths, JSON.stringify(kept))

// Holes become undefined.
function holes(i: number) { const a = [i, , 3]; const b = [0, ...a]; return (1 in b ? 1 : 0) + (2 in b ? 10 : 0) + b.length * 100 }
let h = 0
for (let i = 0; i < 20000; i++) h += holes(i)
console.log(h)

// Doubles, texts and objects together, and one added to itself.
function mixed(i: number) { const a: any[] = [i + 0.5, 's' + i, { i }]; a.push(...a); return [...a, ...a] }
let last: any[] = []
for (let i = 0; i < 20000; i++) last = mixed(i)
console.log(JSON.stringify(last))

// It throws in the midst of it.
function fails(i: number) { try { ok(i % 3, 'third'); return 1 } catch (e: any) { return e.message.length } }
let f = 0
for (let i = 0; i < 20000; i++) f += fails(i)
console.log(f)
try { ok() } catch (e: any) { console.log(e.message) }

// Many at once.
function many(i: number) {
    const a = [i, 1, 2, 3, 4, 5, 6, 7, 8, 9], b = [...a, ...a, ...a, ...a], c = [...b, ...b, ...b]
    return c.length + c[110] + c[119]
}
let m = 0
for (let i = 0; i < 20000; i++) m += many(i)
console.log(m)

// At last arrays are iterated in another way, in the midst of a loop as well.
const was = Array.prototype[Symbol.iterator]
const seen: any[] = []
for (let i = 0; i < 20004; i++) {
    if (i === 20000) Array.prototype[Symbol.iterator] = function* (this: any[]) { for (let k = this.length - 1; k >= 0; k--) yield this[k] } as any
    const r = [forward('a', 'b'), behind(i), cat([1, 2], [3]).join(''), wrapped('x', 'y')]
    if (i > 19997) seen.push(r.join(' '))
}
Array.prototype[Symbol.iterator] = was
console.log(seen.join('\n'))
console.log(forward('a', 'b'), cat([1, 2], [3]).join(''))

// What is left of something: of a list, a text, a map and a generator, in functions small enough to be put in place.
const left = (x: any) => { const [a, ...r] = x; return r.length + (a === undefined ? 100 : 0) }
const inner = (x: any) => { const [, b, ...r] = x; let n = 0; for (const v of r) n += v; return n + b }
function* gen(n: number) { for (let i = 0; i < n; i++) yield i }
const things: any[] = [[1, 2, 3], [4], [], 'text', new Map([[1, 2], [3, 4]]), new Set([1, 2, 3, 4])]
let rest = 0
for (let i = 0; i < 30000; i++) {
    rest += left(things[i % 6]) + inner([i, 1, 2, 3, i])
    if (i % 10 === 0) { const [p, q, ...more] = gen(6); rest += more.length * p + q + more[3] + left(gen(3)) }
}
console.log(rest)
