// Long lists used as queues, from both ends and in the middle, against a plain model; kept, copied, emptied, filled and given up on the way.
let seed = 12345; const rnd = (n: number) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n }
class Model { a: unknown[] = []; splice(f: number, n: number, ...x: unknown[]) { const o: unknown[] = []; for (let i = 0; i < f; i++) o[i] = this.a[i]; for (const v of x) o[o.length] = v; for (let i = f + n; i < this.a.length; i++) o[o.length] = this.a[i]; const cut: unknown[] = []; for (let i = f; i < f + n && i < this.a.length; i++) cut[cut.length] = this.a[i]; this.a = o; return cut } }
const same = (a: unknown[], b: unknown[]) => { if (a.length !== b.length) return false; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true }
let bad = 0, steps = 0
for (let round = 0; round < 24; round++) {
  const size = [10, 300, 330, 700, 1500, 5000][round % 6], m = new Model; let a: unknown[] = []
  for (let i = 0; i < size; i++) { const v = i % 7 ? i : { i }; a.push(v); m.a.push(v) }
  for (let k = 0; k < 90; k++, steps++) {
    const n = a.length, what = rnd(12)
    if (what < 3) { const c = Math.min(n, rnd(200)); for (let i = 0; i < c; i++) { const x = a.shift(); if (x !== m.a[i]) bad++ } m.splice(0, c) }
    else if (what < 5) { const c = rnd(200); for (let i = 0; i < c; i++) { const v = i % 5 ? k * 1000 + i : 's' + i; a.push(v); m.a[m.a.length] = v } }
    else if (what === 5) { const x = [rnd(9), { k }, 'u']; a.unshift(...x); m.splice(0, 0, ...x) }
    else if (what === 6) { const c = rnd(40); for (let i = 0; i < c; i++) a.unshift(i); m.splice(0, 0, ...Array.from({ length: c }, (_, i) => c - 1 - i)) }
    else if (what < 9) { const f = rnd(n + 1), c = Math.min(n - f, rnd(n > 400 ? 300 : 20)), x = Array.from({ length: rnd(30) }, (_, i) => i + k); if (!same(a.splice(f, c, ...x), m.splice(f, c, ...x))) bad++ }
    else if (what === 9) { const c = Math.min(n, rnd(60)); for (let i = 0; i < c; i++) if (a.pop() !== m.a[n - 1 - i]) bad++; m.splice(n - c, c) }
    else if (what === 10) { a = rnd(2) ? a.slice() : [...a]; if (rnd(4) === 0) a.length = a.length }
    else { const b = a.concat(a); if (b.length !== 2 * n || b[n] !== a[0]) bad++; const r = a.slice().reverse(); if (r[0] !== a[n - 1]) bad++; if (rnd(6) === 0 && n > 400) { a.length = 300; m.a.length = 300 } }
    if (!same(a, m.a)) { bad++; a = m.a.slice() }
  }
}
console.log(steps, 'bad', bad)
// Steady queues of several sizes, many at once, given up while half empty; typed by what they hold.
let sum = 0; for (let r = 0; r < 60; r++) { const q: any[] = []; for (let i = 0; i < 100 * (r % 9) + 290; i++) q.push({ i }); for (let i = 0; i < 3000; i++) { q.push(q.shift()); if (i % 3 === 0) q.push({ i }); if (i % 3 === 1) sum += q.shift().i } sum += q.length } console.log(sum)
// Holes, a frozen one, one with a property of its own, sort and JSON behind the new beginning.
const h: any[] = Array(1000).fill(1); delete h[3]; h.shift(); h.shift(); console.log(h.length, 1 in h, h[1], 0 in h); const z = Array.from({ length: 900 }, (_, i) => (i * 7919) % 900); for (let i = 0; i < 400; i++) z.shift(); z.sort((x, y) => x - y); console.log(z.length, z[0], z[499], JSON.stringify(z).length, z.indexOf(z[250]), structuredClone(z).length)
Object.freeze(z); try { z.shift() } catch (e: any) { console.log(e.name, z.length) }
