// Functions with loops of their own, called from hot loops.
const log = (...a: any[]) => console.log(...a)
const sum = (a: number[]) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]; return s }
const find = (a: any[], f: (x: any, i: number) => boolean) => { for (let i = 0; i < a.length; i++) if (f(a[i], i)) return i; return -1 }
const gcd = (a: number, b: number) => { while (b) { const t = a % b; a = b; b = t } return a }
const grid = (n: number, f: (x: number, y: number) => number) => { let s = 0; outer: for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const v = f(x, y); if (v < 0) continue outer; if (v > 90) break outer; s += v } return s }
const fill = (n: number) => { const out: any[] = []; let k = 0; do { out.push({ k, t: 'n' + k }); k++ } while (k < n); return out }
const makers = (n: number) => { const fs: (() => number)[] = []; for (let i = 0; i < n; i++) fs.push(() => i * 10); return fs }
const thrower = (n: number, at: number) => { let s = 0; for (let i = 0; i < n; i++) { if (i === at) throw new Error('at ' + i + ' with ' + s); s += i } return s }
const deep = (n: number): number => { let s = 1; for (let i = 0; i < n; i++) s += deep(n - 1 - i); return s }
const count = (s: string, c: string) => { let n = 0; for (let i = 0; i < s.length; i++) if (s[i] === c) n++; return n }
class List { head: any = null; size = 0; add(v: any) { const e = { v, next: null as any }; if (!this.head) this.head = e; else { let h = this.head; while (h.next) h = h.next; h.next = e } this.size++; return this } total() { let t = 0; for (let h = this.head; h; h = h.next) t += h.v; return t } }
class Made { items: number[] = []; constructor(n: number) { for (let i = 0; i < n; i++) this.items.push(i * n) } }

for (const rounds of [10, 300, 20000]) {
  let a = 0, b = 0, c = 0, d = 0, e = 0, f = 0, g = 0, h = 0, k = 0, m = 0
  const caught: string[] = []
  for (let i = 0; i < rounds; i++) {
    a += sum([i, 1, 2]) + sum([])
    b += find([1, i, 3], x => x === 3) + find(['a'], x => x === i)
    c += gcd(i, 36)
    d += grid(4, (x, y) => x === i % 5 ? -1 : x * y + (i % 97))
    const l = fill(i % 4); e += l.length + l[l.length - 1].k + l[0].t.length
    for (const q of makers(i % 3)) f += q()
    try { g += thrower(5, i % 7) } catch (x: any) { if (i < 7) caught.push(x.message); g++ }
    h += i % 50 === 0 ? deep(4) : deep(1)
    k += count('banana' + i, 'a')
    m += new List().add(i).add(2).add(3).total() + new Made(i % 5).items.length
  }
  log(rounds, a, b, c, d, e, f, g, h, k, m, caught.join('|'))
}

// Lists that change kind, get holes or inherit, while the loop is in place.
const total = (a: any) => { let s: any = 0; for (let i = 0; i < a.length; i++) s += a[i]; return s }
const kinds: any[] = [[1, 2, 3], [1.5, 2.5], ['x', 'y'], [1, , 3], { length: 2, 0: 5, 1: 6 }, new Uint8Array([7, 8]), 'text', [], [-0], [NaN], [1n as any, 2]]
const seen = new Map<string, number>()
for (let i = 0; i < 30000; i++) { let r: string; try { r = String(total(i < 20000 ? kinds[i % 2] : kinds[i % kinds.length])) } catch (x: any) { r = x.constructor.name } seen.set(r, (seen.get(r) ?? 0) + 1) }
log([...seen].map(x => x.join(':')).join(' '))

// Where it was thrown, from within what was put in place.
function inner(n: number) { let s = 0; for (let i = 0; i < 3; i++) { if (n === 15000 && i === 2) s += (null as any).x; s += i } return s }
function outer(n: number) { let s = 0; for (let i = 0; i < n; i++) s += inner(i); return s }
try { outer(20000) } catch (x: any) { log(x.stack.split('\n').slice(1, 3).map((l: string) => l.trim().split(' ')[1]).join(' ')) }

// A very long loop within, with much to collect.
const long = (n: number) => { let last: any = null; for (let i = 0; i < n; i++) last = { i, was: last && last.i, list: [i, i + 1] }; return last }
let z = 0
for (let i = 0; i < 3000; i++) z += long(i % 10 + (i === 2900 ? 400000 : 1)).was ?? 0
log(z)
const args = function (...x: any[]) { let s = 0; for (let i = 0; i < x.length; i++) s += x[i]; return s }, old = function (this: any) { let s = this?.b ?? 0; for (let i = 0; i < arguments.length; i++) s += arguments[i]; return s }
let y = 0
for (let i = 0; i < 20000; i++) y += args(i, 1) + args() + old.call({ b: 1 }, i, 2) + old(3)
log(y)
