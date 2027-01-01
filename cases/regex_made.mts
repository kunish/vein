// Regular expressions written in hot code: a new object each time, with what was done to the one before forgotten.
const log = (...a: any[]) => console.log(...a)
const make = (i: number) => /a(b)?/g, both = (i: number) => i % 2 ? /x/i : /y/my, mail = (s: string) => /^\w+@\w+\.com$/.test(s)
let last: any, same = 0, n = 0, odd = 0
for (let i = 0; i < 20000; i++) { const r: any = make(i); if (r === last) same++; if (r.lastIndex !== 0 || r.extra) odd++; r.test('ab ab'); n += r.lastIndex; r.extra = i; last = r; if (both(i).test(i % 3 ? 'X' : 'y')) n++; if (mail(i % 5 ? 'me@here.com' : 'nobody')) n++ }
log(same, n, odd, String(make(1)), String(both(0)), String(both(1)), Object.getPrototypeOf(last) === RegExp.prototype, Object.keys(last), Object.getOwnPropertyDescriptor(make(1), 'lastIndex'))
const was = RegExp.prototype.test; (RegExp.prototype as any).tag = 'T'
let t = 0; for (let i = 0; i < 5000; i++) if ((make(i) as any).tag === 'T') t++
RegExp.prototype.test = function () { return 'own' as any }; log(t, mail('x')); RegExp.prototype.test = was; log(mail('a@b.com'))
const kept: any[] = []; for (let i = 0; i < 3000; i++) kept.push(make(i)); log(new Set(kept).size, kept.every(r => r.source === 'a(b)?' && r.flags === 'g' && r.lastIndex === 0))
Object.setPrototypeOf(RegExp.prototype, { deep: 5 }); let d = 0; for (let i = 0; i < 3000; i++) d += (make(i) as any).deep; log(d)
const words = (s: string) => { let c = 0; for (const m of s.matchAll(/(\w)(\w*)/g)) c += m[2].length; return c + s.replace(/\s+/g, '').length + s.split(/,\s*/).length }
let w = 0; for (let i = 0; i < 4000; i++) w += words('one, two,three ' + i % 7); log(w)
