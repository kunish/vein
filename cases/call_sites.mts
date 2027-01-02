// Places that call remember what they called the last time. What they must notice: another function, one that is gone and whose place another
// has taken, another realm, new code for the same function, and things that are no functions of a program.
import vm from 'node:vm'
declare const gc: undefined | (() => void)
const call = (f: any, a?: any, b?: any) => f(a, b), many = (f: any, n: number) => { let s = 0; for (let i = 0; i < n; i++) s += f(i, 1); return s }
const say = (...x: unknown[]) => console.log(...x)

// Taking turns, with few and many parameters, and those that want more than they get.
const all: any[] = [(a: number) => a + 1, (a: number, b: number) => a + b, () => 3, (a: number, b: number, c: any) => c === undefined ? a : -1e9, function (this: any, a: number) { return this === undefined ? a : -1e9 },
  function () { return arguments.length }, (...r: number[]) => r.length, (a: number, b = 5, c = 7) => a + b + c, Math.max, Math.abs, Number, ((k: number) => (a: number) => a + k).call(null, 9), ((a: number) => a * 2).bind(null), new Proxy((a: number) => a + 4, {})]
let t = 0; for (let r = 0; r < 300; r++) for (const f of all) { t += many(f, 20); t += call(f, r, 2) } say(t)

// Each time another closure of the same function, and those of before gone.
let sum = 0; for (let r = 0; r < 400; r++) { let f: any = ((k: number) => (x: number) => x + k)(r); sum += many(f, 50); f = null; if (r % 40 === 39) gc?.() } say(sum)
// The places of closures taken by closures of other functions.
const makers: any[] = Array.from({ length: 12 }, (_, k) => new Function('k', `return (x) => x * ${k} + k`))
let seen = ''; for (let r = 0; r < 60; r++) { const list = makers.map((m, k) => m(r + k)); seen = list.map(f => many(f, 200)).join(); list.length = 0; gc?.(); for (let i = 0; i < 200; i++) makers[i % 12](i) } say(seen)

// From another realm: what it makes has the prototypes from there.
const box = vm.createContext({ out: [] }), make = vm.runInContext('(x) => [x]', box), run = vm.runInContext('(f, n) => { let k = 0; for (let i = 0; i < n; i++) if (f(i) instanceof Array) k++; return k }', box), here = (x: number) => [x]
const mine = (f: any, n: number) => { let k = 0; for (let i = 0; i < n; i++) if (f(i) instanceof Array) k++; return k }
const counts = [0, 0, 0, 0]; for (let r = 0; r < 200; r++) { counts[0] += mine(here, 30); counts[1] += mine(make, 30); counts[2] += run(here, 30); counts[3] += run(make, 30) } say(counts)
// The same text in both realms, which calls the same function from either.
const text = new vm.Script('(f, n) => { let r; for (let i = 0; i < n; i++) r = f(i); return r }'), ways = [text.runInThisContext(), text.runInContext(box)], from = [0, 0]
for (let r = 0; r < 2000; r++) for (const k of [0, 1]) if (ways[k](here, 20) instanceof Array) from[k]++; say(from)

// The library's own functions are there once for each realm, from the same text.
const maps = [[1, 2, 3], vm.runInContext('[1, 2, 3]', box)], kinds = [0, 0, 0]
for (let r = 0; r < 3000; r++) for (const list of maps) for (const f of [here, make]) { const got = list.map(f); if (got instanceof Array) kinds[0]++; if (got[0] instanceof Array) kinds[1]++; if (got[2][0] === 3) kinds[2]++ } say(kinds)

// Functions that stop and go on, throw, call themselves, or end a loop early.
function* gen(a: number) { yield a; yield a + 1 } const later = async (a: number) => a; let g = 0
for (let r = 0; r < 500; r++) for (const f of [gen, later, (a: number) => [a]] as any[]) { const x = call(f, r); g += Symbol.iterator in x ? [...x].length : 0 } say(g)
const fails = (a: number) => { if (a % 7 === 3) throw new Error('no ' + a); return a }; let caught = 0, fine = 0
for (let r = 0; r < 3000; r++) try { fine += call(r % 2 ? fails : all[0], r) } catch (e: any) { if (e.message === 'no ' + r) caught++ } say(caught, fine)
const down = (f: any, n: number): number => n === 0 ? 0 : 1 + f(f, n - 1); say(call(down, down, 3000)); let deep = 0; const on = (f: any): any => { deep++; return f(f) + 1 }; try { call(on, on) } catch (e: any) { say(e.constructor.name, deep > 1000) }
for (const no of [undefined, null, 3, 'x', {}, class A {}] as any[]) for (let r = 0; r < 60; r++) try { call(no) } catch (e: any) { if (r === 59) say(e.constructor.name) }

// Whole numbers that a loop keeps while others are called, on the way to what does not fit any more, and minus zero.
const keep = (f: any, from: number, by: number, n: number) => { let a = from, b = -from, c = 0, d = 1; for (let i = 0; i < n; i++) { f(i); a += by; b -= by; c ^= i; d = d * 3 & 0xffff; if (i % 50 === 49) f(c) } return [a, b, c, d, Object.is(b, -0)].join() }
for (let r = 0; r < 40; r++) { keep(all[0], 0, 1, 100); keep(all[2], 5, 2, 100) } say(keep(all[0], 0, 1, 200), keep(all[2], 2147483000, 7, 200), keep(all[1], -2147483000, -7, 200), keep(here, 0.5, 1, 99), keep(all[0], 0, 0, 5))
const nest = (f: any, n: number): number => { let s = 0; for (let i = 0; i < 6; i++) { const was = i; if (n > 0) s += f(f, n - 1); if (was !== i) return NaN; s += i } return s }; say(nest(nest, 6))
