// what this batch touched: copying with holes at every length and place, fill, reverse, absent properties of strings, setters of dates
const out: any[] = []
const hole = (n: number, k: number) => { const a: any[] = Array.from({ length: n }, (_, i) => i); if (k >= 0 && k < n) delete a[k]; return a }
const cp = (a: any[]) => [...a], sl = (a: any[], x: number, y: number) => a.slice(x, y)
for (let r = 0; r < 300; r++) for (let n = 0; n < 9; n++) for (let k = -1; k < n; k++) {
  const a = hole(n, k), b = cp(a), c = sl(a, 1, n)
  if (r === 299) out.push(JSON.stringify(b), Object.keys(b).length, Object.keys(c).join(), c.length)
}
for (let n = 0; n < 8; n++) { const a = hole(n, 2); out.push(Object.keys(a.reverse()).join(), a.join()); out.push(new Array(n).fill(7, 1, 5).join(), [1, 2, 3, 4, 5].fill({ x: n }, -3, n).map(String).join()) }
const href = (s: any) => s?.href; for (let i = 0; i < 3000; i++) href('abc' + i)
out.push(href('q')); (String.prototype as any).href = 'H'; out.push(href('q')); delete (String.prototype as any).href; out.push(href('q')); (Object.prototype as any).href = 'O'; out.push(href('q')); delete (Object.prototype as any).href; out.push(href('q'))
for (let i = 0; i < 2000; i++) { const d = new Date(2020, 0, 31); d.setMonth(1); if (i === 1999) out.push(+d) }
const d = new Date(Date.UTC(2020, 5, 15)); out.push(d.setUTCHours(1, 2, 3, 4, 5), (d as any).setUTCMonth("3", "4"), (d as any).setUTCDate(), d.setUTCFullYear(1999, 1, 2), (d as any).setUTCMonth(1, undefined), Date.prototype.setHours.length)
for (const f of [(x: string) => x.toUpperCase(), (x: string) => x.indexOf('ß'), (x: string) => String(x.length / 3), (x: string) => Math.round(x.length + 0.5)]) { let r; for (let i = 0; i < 5000; i++) r = f(i % 7 ? 'straße' + i : 'ünï' + i); out.push(r) }
console.log(out.map(String).join('\n'))
