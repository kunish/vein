// Hot loops with something in them that only the ordinary code can do: what is known before is known behind it, and nothing is lost.
const T: Record<string, () => any> = {
  slices() { const s = 'hello world foo'; let n = 0; for (let i = 0; i < 9000; i++) { const t = s.slice(i % 5, 9); n = (n * 3 + t.length + i) % 100003 } return n },
  many() { const fs = [(x: number) => x + 1, (x: number) => x * 2, (x: number) => x - 3, (x: number) => x]; let n = 0, m = 1; for (let i = 0; i < 9000; i++) { n = (n * 3 + fs[i & 3](i)) % 100003; m = (m + n * 2) % 77 } return n + ' ' + m },
  kinds() { const fs: any[] = [(x: number) => x + 1, () => 'q', (x: number) => x + .5, () => null, () => undefined, () => true, (x: number) => [x]]; let n = 0, out = ''; for (let i = 0; i < 9000; i++) { const r = fs[i < 6000 ? 0 : i % 7](i); n += typeof r === 'number' ? r : 1; if (i > 8990) out += String(r) } return n + out },
  texts() { let r = ''; for (let i = 0; i < 9000; i++) { const k = i * 7 % 10; r += String(k); if (r.length > 50) r = r.slice(40) } return r },
  changes() { const o = { v: 1, w: 2 }, f = [(x: any) => { x.v++ }, (x: any) => { x.w += x.v }, (x: any) => { x.v -= 1 }]; let n = 0; for (let i = 0; i < 9000; i++) { const a = o.v; f[i % 3](o); n += o.v * 2 + o.w - a } return n + ' ' + o.w },
  lists() { const a: any[] = []; for (let i = 0; i < 9000; i++) { const x = i * 2 + 1; a.push([x, i].join()); if (a.length > 20) a.splice(0, 15) } return a.join('|') },
  shorter() { const a = Array.from({ length: 9000 }, (_, i) => i), cut = [(x: number[]) => x, (x: number[]) => { x.length = 7000; return x }]; let n = 0; for (let i = 0; i < a.length; i++) { n += a[i]; cut[i === 6000 ? 1 : 0](a) } return n },
  nested() { let n = 0; for (let i = 0; i < 400; i++) { for (let j = 0; j < 20; j++) n = (n + i * j + 'abcdefghijklmnop'.indexOf('k', j)) % 9973; n = (n + 'x'.repeat(i % 7).length) % 9973 } return n },
  maps() { let n = 0; const m = new Map<number, number>(); for (let i = 0; i < 9000; i++) { const k = i * 31 % 101; m.set(k, (m.get(k) ?? 0) + i); n += m.size * 2 - k } return n + ' ' + m.get(5) },
  made() { let last: any = null, n = 0; const keep: any[] = [], f = [(o: any) => o.a, (o: any) => o.b, (o: any) => { keep[0] = o; return 1 }]; for (let i = 0; i < 9000; i++) { const o = { a: i, b: last, c: [i, i + 1] }; const r = f[i % 3](o); n += typeof r === 'number' ? r : 2; n += o.c[1] - o.a; last = i & 1 ? o : null } return n + ' ' + keep[0].a + keep[0].c },
  layouts() { const os: any[] = [{ x: 1 }, { y: 2, x: 2 }, { z: 3, y: 1, x: 3 }, { q: 0, x: 4 }, { r: 0, s: 1, x: 5 }, { t: 0, u: 0, v: 0, x: 6 }]; let n = 0; for (let i = 0; i < 9000; i++) { const o = os[i % 6]; n += o.x * 2; o.x = (o.x + i) % 11 } return n + JSON.stringify(os) },
  caught() { let n = 0; const f = [(i: number) => i, (i: number) => { if (i % 1000 === 7) throw new Error('at ' + i); return 1 }]; let said = ''; for (let i = 0; i < 9000; i++) { let k = i * 2; try { k += 1; n += f[i & 1](i); k += 1 } catch (e: any) { said = (e.message + k + said).slice(0, 60); n -= k } } return n + said },
  around() { const walk = (d: number): number => { let n = d; for (let i = 0; i < 4; i++) { const x = i * d + .5; if (d > 0) n += walk(d - 1); n += x } return n }; return walk(6) },
  inner() { const fs = [(x: number) => x, (x: number) => x + 1, (x: number) => x + 2], h: number[] = [], put = (i: number) => { const was = h[i & 7] ?? 0; h[i & 7] = fs[i % 3](was) + i % 5; return h[i & 7] - was }; let n = 0; for (let i = 0; i < 9000; i++) n += put(i) * 2; return n + ' ' + h },
  swaps() { let a = 1, b = 2, c = 'x'; const f = [(x: number) => x, (x: number) => x + 1]; let s = 0; for (let i = 0; i < 9000; i++) { const t = a; a = b; b = t; s = (s * 2 + a * 3 + b) % 10007; if (i % 3 === 0) b = f[i & 1](b); c = a > b ? 'a' : 'b' } return [a, b, c, s].join() },
  floats() { let x = 0; for (let i = 0; i < 9000; i++) { const h = i / 4; x += Math.hypot(h, 3) + h } return x.toFixed(4) },
  named() { const o: any = {}; for (let i = 0; i < 9000; i++) { const k = 'k' + i % 300; o[k] = (o[k] || 0) + i; if (k in o && i % 97 === 0) delete o[k] } return Object.keys(o).length + ' ' + o.k7 },
  walks() { let n = 0; const m = new Map([[1, 'a'], [2, 'b'], [3, 'c']]); for (let i = 0; i < 2000; i++) for (const [k, v] of m) n += k * i + v.charCodeAt(0); return n },
  late() { let g: any; let n = 0; const f = (i: number) => { if (i === 8000) g = { z: i }; return g }; const fs = [f, f, (i: number) => i && f(i)]; for (let i = 0; i < 9000; i++) { const r = fs[i % 3](i); n += r === undefined ? 1 : typeof r === 'object' ? r.z % 7 : 0 } return n },
}
for (const k in T) { let r: any; for (let i = 0; i < 12; i++) { const x = T[k](); if (i && r !== x) console.log(k, 'differs', i, x); r = x } console.log(k, r) }
// What is going on while a loop is at it: new kinds of arguments, and a function that is exchanged.
const go = (f: any, a: any, n: number) => { let s: any = 0; for (let i = 0; i < n; i++) { const x = a[i % a.length]; s = (s + Number(f(x, i))) % 1e6 } return s }
for (const a of [[1, 2, 3], [1.5, 2], ['1', '22'], [true, null], [1, 'x', {}], [[], [4]]]) console.log(go((x: any, i: number) => x * 1 + i, a, 5000), go((x: any) => String(x).length, a, 5000), go(Number, a, 5000), go(Math.max, a, 5000))
// Elements that are there or not, of one kind and then of another, in loops that look whether they are.
const over = (a: any[], f: (x: any, i: number) => any) => { const out: any[] = []; for (let r = 0; r < 300; r++) { const b = a.map(f); out.push(b.filter(x => x).length, b.reduce((p: any, c: any) => p + c, 0)); if (r < 290) out.length = 0 } return out.join().slice(0, 90) }
const gaps: any[] = [1, , 3, undefined, 5]; gaps[9] = 2
for (const a of [[1, 2, 3, 4, 5, 6, 7, 8, 9], gaps, [1.5, undefined, 2], ['a', 'b', undefined], [undefined, undefined], [1, 2, null, 3], [true, 1, 2], [, , 1]]) console.log(over(a, x => x * 2), over(a, x => x), over(a, (x, i) => i), over(a, x => x === undefined ? -1 : 1))
Object.defineProperty(Array.prototype, 1, { value: 'from above', configurable: true, writable: true }); console.log(over([1, , 3], x => x), over(gaps, x => x + '')); delete (Array.prototype as any)[1]
for (let i = 0; i < 3000; i++) { const o: any = i % 2 ? { a: 1 } : [1, 2, 3]; if (i % 2 ? 'a' in o : 2 in o) continue; console.log('lost', i) }
