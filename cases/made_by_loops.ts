// What `new` gives back is the object the function was called with, though nothing in the function reads it again.
class Table { a = 1; list: any[] = []; sum = 0
  constructor(n: number, f?: any) { this.a = n; let s = 0; for (let i = 0; i < n; i++) s += i; for (const x of [1, 2, 3]) { if (f) s += f(x, n) } }
  size() { return this.a } }
function Old(this: any, n: number, f: any) { this.n = n; for (let i = 0; i < n; i++) { const k = f(i, n); if (k > 1e9) return } } Old.prototype.get = function () { return this.n }
class Below extends Table { b: number; constructor(n: number, f?: any) { super(n, f); this.b = n; for (let i = 0; i < n; i++) if (f && f(i, n) === 'never') break } }
class Early { v: any; constructor(n: number, xs: any[]) { this.v = n; for (const x of xs) { if (x === n) return; if (x === 'other') return { v: 'other' } as any } } }
class Lines { on = 0; constructor(xs: any[], m: Map<any, any>) { this.on = xs.length; for (const x of xs) { m.set(x, x); const y = x?.p ?? x; m.delete(y) } } }
const adds = (x: any, n: any) => typeof n === 'number' ? x + n : NaN, kinds = [adds, (x: any) => x, undefined, (x: any) => ({ valueOf: () => 1 }), () => 'text', () => { }]
let h = 0; const bad: string[] = []
for (let r = 0; r < 4000; r++) {
  const f = kinds[r % 97 === 0 ? r % 6 : r > 3000 ? r % 3 : 0], n = r % 5 === 0 ? 120 : r % 7
  const t = new Table(n, f), o = new (Old as any)(n, f ?? adds), b = new Below(n, f), e = new Early(n, r % 3 ? [9, 'q', n, 1.5] : r % 2 ? ['other'] : [undefined, null, {}, 7.5]), l = new Lines(r % 11 ? [1, 2, 'a'] : [{ p: 1 }, null, 1.5, 'z'], new Map())
  if (!(t instanceof Table) || t.size() !== n) bad.push('table ' + r); if (!(o instanceof (Old as any)) || o.get() !== n) bad.push('old ' + r); if (!(b instanceof Below) || b.size() !== n || b.b !== n) bad.push('below ' + r)
  if (e.v !== n && e.v !== 'other') bad.push('early ' + r); if (!(l instanceof Lines)) bad.push('lines ' + r); h = h * 31 + t.a + o.n + b.b + (e.v === 'other' ? 1 : e.v) + l.on | 0
}
console.log(h, bad.length, bad.slice(0, 5).join())
export {}
