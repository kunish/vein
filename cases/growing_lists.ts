// Lists that grow by an index, one at a time, in several sizes; and what is in them after garbage was collected.
const fill = (n: number, f: (i: number) => any) => { const a: any[] = []; for (let i = 0; i < n; i++) a[i] = f(i); return a }
const tail = (n: number, f: (i: number) => any) => { const a: any[] = []; for (let i = 0; i < n; i++) a[a.length] = f(i); return a }
const kinds = [(i: number) => i, (i: number) => ({ i }), (i: number) => 's' + i, (i: number) => [i, i + 1]]
let sum = 0
for (let k = 0; k < 400; k++) for (const n of [0, 1, 3, 4, 5, 15, 16, 17, 33, 65, 200]) for (const f of kinds) {
  const a = fill(n, f), b = tail(n, f)
  if (a.length !== n || b.length !== n || JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${n} ${k}`)
  sum += a.length + (typeof a[n - 1] === 'number' ? a[n - 1] : 1)
}
console.log(sum)
// Another list in the same place.
const kept: any[][] = []; for (let r = 0; r < 300; r++) { const rows = Array.from({ length: 30 }, (_, i) => fill(i, j => r * 1000 + i * 40 + j)); if (r % 7 === 0) kept.push(rows) }
console.log(kept.length, kept.every((rows, r) => rows.every((row, i) => row.every((v: number, j: number) => v === r * 7000 + i * 40 + j))))
// Holes, setters above, and a list that may not grow.
const h: any[] = []; for (let i = 0; i < 100; i++) h[i * 2] = i; console.log(h.length, 1 in h, h.filter(() => true).length)
const fixed = Object.freeze([1, 2]) as any; let no = 0; for (let i = 2; i < 200; i++) try { fixed[i] = i } catch { no++ } console.log(no, fixed.length)
const q: number[] = []; for (let i = 0; i < 5000; i++) { q[q.length] = i; if (q.length > 40) q.length = 3 } console.log(q.join())
export {}
