const fs: (() => number)[] = []; for (let i = 0; i < 3; i++) fs.push(() => i); console.log(fs.map((f) => f()))
var gs: any[] = []; for (var j = 0; j < 3; j++) gs.push(() => j); console.log(gs.map((f) => f()))
function outer() { let n = 0; return { inc: () => ++n, get: () => n } } const a = outer(), b = outer(); a.inc(); a.inc(); b.inc(); console.log(a.get(), b.get())
function def(a = 1, { b = 2, c: { d = 3 } = {} } = {}, [e, , f = 5, ...g] = [4] as any, ...rest: any[]) { return [a, b, d, e, f, g, rest] } console.log(def(), def(9, { b: 8, c: { d: 7 } }, [1, 2, 3, 4, 5], 6, 7), def.length)
try { console.log(tdz); let tdz = 1 } catch (e: any) { console.log(e.name + ": " + e.message) }
console.log(typeof hoisted, hoisted()); function hoisted() { return "h" }
label: for (let i = 0; i < 3; i++) { for (let k = 0; k < 3; k++) { if (k === 1) continue label; if (i === 2) break label; console.log(i, k) } }
function fin() { try { return "try" } finally { console.log("finally") } } console.log(fin())
function fin2() { for (const x of [1, 2, 3]) { try { if (x === 2) return x; continue } finally { console.log("f", x) } } } console.log(fin2())
const { x, ...others } = { x: 1, y: 2, z: 3 }; console.log(x, others); let p = 1, q = 2; [p, q] = [q, p]; console.log(p, q)
switch (3 as number) { case 1: console.log("one"); case 3: console.log("three"); case 4: console.log("four"); break; default: console.log("def") }
function args() { return arguments.length + ":" + [].slice.call(arguments).join() } console.log(args(1, 2, 3))
const tag = (s: TemplateStringsArray, ...v: any[]) => s.raw.join("|") + v.join(); console.log(tag`a${1}\n${2}c`)
console.log(null ?? "d", 0 || "e", 0 ?? "f", (null as any)?.x.y.z, ({ a: { b() { return this.c }, c: 4 } } as any).a?.b?.())
let u: any = null; u ??= 5; u ||= 6; u &&= 7; console.log(u, 2 ** 10, -7 % 3, 7 / 2 | 0, 1 << 31, 1 << 31 >>> 0, ~5, "5" * 2 as any)
function* fib() { let [a, b] = [0, 1]; while (true) { yield a; [a, b] = [b, a + b] } } for (const v of fib()) { if (v > 50) break; process.stdout.write(v + " ") } console.log()
function* two() { const r = yield 1; console.log("got", r); try { yield 2 } finally { console.log("cleanup") } } const g = two(); console.log(g.next(), g.next("hi"), g.return(9), g.next())
function* del() { const r: any = yield* inner(); console.log("inner gave", r); yield* [7, 8] } function* inner() { yield 1; return "done" } console.log([...del()])
console.log([..."héllo😀"].length, "😀".length, Array.from(new Set([1, 1, 2])), Object.entries({ a: 1, b: 2 }), { ...{ a: 1 }, ...[9] })
var self = function me(n: number): number { return n <= 1 ? 1 : n * me(n - 1) }; console.log(self(10))
let i = 0; const seq = (i++, i++, i); console.log(seq, i, void 0, typeof null, typeof undefinedVar); declare const undefinedVar: any
do { i-- } while (i > 0); console.log(i); for (const k in { a: 1, b: 2 }) console.log(k); for (const k in [5, 6]) console.log(k)
console.log((() => { try { throw 1 } catch { return "c" } finally { } })())
