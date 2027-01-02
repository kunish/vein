// Lists taken apart by the names of their places, and assignments whose value nobody wants.
const { 0: a, 2: c, 10: none = 'd', length } = [1, 2, 3] as any; console.log(a, c, none, length)
const { 0: x, 1: y } = new Uint32Array([7, 4294967295]); console.log(x, y)
const { 0: first, ...others } = 'abc' as any; console.log(first, others)
const { 1: one, '01': odd, '-1': less } = { 1: 'one', '01': 'odd', '-1': 'less' } as any; console.log(one, odd, less)
let got: any; ({ 0: got } = { get 0() { return 'getter' } } as any); console.log(got)
let s = 0, t: any = { v: null, n: 1 }; const f = (k: number) => k * 2
for (let i = 0; i < 300; s = s + f(i), i += 1) t.v = f(i)
t.v ??= 5; t.w ??= f(4); t.n &&= 0; t.n ||= 9; console.log(s, t, (t.q = 3), t[(t.z = 'k')] = 4, t)
const deep = (n: number): number => { let r = 0; for (let i = 0; i < 2; i++) r = n ? deep(n - 1) + 1 : 0; return r }; console.log(deep(12))
function* g(n: number) { let k = 0; while (k < n) { k = k + 1; yield f(k) } return 'end' }
let sum = 0; for (let i = 0; i < 400; i++) for (const v of g(3)) sum += v; console.log(sum)
const late = async (n: number) => { let r = 0; for (let i = 0; i < n; i++) r = r + (await f(i) as number); return r }; console.log(await late(500))
class P { k: number; constructor(k: number) { this.k = k } } class Q extends P { constructor(k: number) { super(k); this.k = this.k + 1 } }
let q = 0; for (let i = 0; i < 500; i++) q = q + new Q(i).k; console.log(q)
const sorted = Array.from({ length: 300 }, (_, i) => i * 7919 % 301).sort((m, n) => m - n); console.log(sorted[5], sorted[299])
try { const { 0: z } = null as any; console.log(z) } catch (e: any) { console.log(e.message) }
