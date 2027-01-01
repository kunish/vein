// A loop in the first call of a longer function is compiled by itself; what is around it has to find everything as it should be.
const log: unknown[] = []
const out = (...a: unknown[]) => { log.push(a.length); console.log(...a) }
let total = 0, seen = 0
const bump = () => { seen += 1; return seen }
for (let i = 0; i < 5000; i++) { total += i % 7; if (i % 1000 === 0) bump() }
out('first', total, seen)
function long(n: number, kind: string, list: number[]) {
    let a = 1, b = 'b', c = [1, 2, 3], d = { x: 1, y: 2 }, e = 0.5, f: (() => number) | undefined
    const before = [a, b, c.length, d.x + d.y, e].join()
    let sum = 0, last: unknown, caught = 0
    f = () => sum + a
    try {
        for (let i = 0; i < n; i++) {
            for (let k = 0; k < 3; k++) { sum += k * e; if (k === 1 && i % 1500 === 7) a += f!() > 10 ? 2 : 1 }
            last = i % 2 ? d : b
            if (kind === 'throw' && i === n - 3) throw new Error('at ' + i)
            if (kind === 'break' && i === n - 5) break
            if (kind === 'return' && i === n - 9) return [before, sum, a, i].join('|')
            if (kind === 'push') list.push(i)
        }
    } catch (x) { caught = (x as Error).message.length; b += (x as Error).message } finally { c.push(caught) }
    let after = 0
    for (const v of c) after += v
    for (let i = list.length - 1; i >= 0; i -= 7) { after += list[i] & 3; if (after > 1e6) after = 0 }
    while (e < 100) { e *= 1.01; d.x ^= 1 }
    const g = () => { a += 1; return a + b.length }
    return [before, sum, a, b, c.join(), typeof last, caught, after, e.toFixed(5), d.x, g(), a, f()].join('|')
}
for (const kind of ['', 'throw', 'break', 'return', 'push']) for (const n of [4000, 10, 0 + 2500]) out(kind, n, long(n, kind, [1, 2, 3]))
for (let i = 0; i < 60; i++) if (i % 20 === 0) out(i, long(300 + i, i % 2 ? 'throw' : 'push', [])); else long(20, 'break', [])
// The loop is where variables of its own are caught, and its kinds change behind it.
function caught(n: number) {
    const all: (() => number)[] = []; let v: any = 0, w = 1, s = ''
    const q = [n, n + 1, n + 2], o: Record<string, number> = { one: 1, two: 2, three: 3 }, z = new Map<string, number>()
    for (let i = 0; i < n; i++) { let m = i * 2; v += m; if (i % 700 === 0) all.push(() => m += w) }
    w = 10; v = String(v); s += v
    for (const k in o) { s += k; z.set(k, o[k] * n) }
    for (let i = 0; i < n; i++) { v = i % 3 === 0 ? 'x' : i; if (typeof v === 'string') s = s.length > 50 ? s.slice(1) + v : s + v }
    return [s, all.map(f => f() + f()).join(), q.join(), [...z].join(';'), v].join('|')
}
out(caught(3000)); out(caught(2999)); out(caught(5)); out(caught(4000)); out(caught(6))
async function waits(n: number) {
    let t = 0; const parts: number[] = [], name = 'w' + n, o = { n, t: 0 }
    for (let i = 0; i < n; i++) { t += i; if (i % 900 === 0) { o.t += await new Promise<number>(r => setTimeout(r, 0, i)); parts.push(t) } }
    const more = await Promise.all(parts.map(async x => x + 1))
    for (let i = 0; i < n; i++) o.t ^= i & t
    return [name, t, parts.join(), more.join(), JSON.stringify(o)].join('|')
}
out(await waits(3000)); out(await waits(2000)); out(await waits(10)); out(await waits(4000))
function* gives(n: number) { let a = 0, b = 1; const s = new Set<number>(), t = [n]; for (let i = 0; i < n; i++) { [a, b] = [b, (a + b) % 1000]; s.add(a); if (i % 800 === 0) { const got: number = yield a; t.push(got) } } yield s.size; return t.join() }
for (const n of [3000, 2000]) { const g = gives(n); const r: unknown[] = []; for (let x = g.next(1); ; x = g.next(7)) { r.push(x.value); if (x.done) break } out(r.join('|')) }
switch (log.length % 3) { case 0: total = 1; break; case 1: total = 2; break; default: total = 3 }
outer: for (let i = 0; i < 100; i++) { for (let k = 0; k < 100; k++) { if (k === 50) continue outer; if (i === 90) break outer; total += k } }
do { total -= 3; seen++ } while (total > 100)
out(total, seen, log.length)
// Recursion: the inner call comes to the same loop while the outer is in it.
function deep(d: number, n: number): number { let s = 0; const a = [d, n], b = { d }; const t = a.length + b.d; for (let i = 0; i < n; i++) { s += i ^ t; if (i === n >> 1 && d > 0) s += deep(d - 1, n) } const u = a.map(x => x * 2); return s + u[0] + b.d }
out(deep(4, 2000), deep(2, 3000), deep(50, 30))
