// Loops of functions put into others, left and compiled anew while they run.
const go = (n: number, f: (k: number) => unknown): string => { let last: unknown; let s = 0; for (let k = 0; k < n; k++) { last = f(k); if (typeof last === "number") s += last } return `${s} ${JSON.stringify(last)}` }
const list = Array.from({ length: 70 }, (_, i) => i)
console.log(go(20000, (k) => list.filter((x) => x & 1).reduce((p, c) => p + c, k & 3)))
console.log(go(20000, (k) => list.filter((x) => x > k % 70).map((x) => x * 2).reduce((p, c) => p + c, 0)))
const mixed: any[] = list.map((i) => (i % 9 === 0 ? `s${i}` : i % 7 === 0 ? undefined : i % 5 === 0 ? { v: i } : i / 2))
console.log(go(9000, (k) => mixed.filter((x) => x !== undefined).reduce((p: any, c: any) => (typeof c === "number" ? p + c : typeof c === "string" ? p + c.length : p + c.v), k)))
// Arguments that are not given are undefined each time, whatever stood there before.
const gaps = (a: any, b?: any, c?: any, d?: any) => (b === undefined ? 1 : 100) + (c === undefined ? 2 : 200) + (d === undefined ? 4 : 400) + a
const deep = (k: number) => { let s = 0; for (let i = 0; i < 12; i++) { const t = [i, k, i + k]; s += gaps(t[0]) + gaps(t[1], t) + gaps(t[2], t, i) + gaps(i, 1, 2, 3); const u = `${i}`; s += u.length } return s }
console.log(go(9000, deep))
class P { a; b; c; constructor(a: any, b?: any, c?: any) { this.a = a; this.b = b; this.c = c } }
const made = (k: number) => { let s = 0; for (let i = 0; i < 9; i++) { const o = new P(i), q = new P(i, k), r = new P(...[i, k, 1] as [any, any, any]); s += (o.b === undefined ? 1 : 50) + (q.c === undefined ? 2 : 70) + r.c + q.b } return s }
console.log(go(9000, made))
const spread = (k: number) => { let s = 0; for (let i = 0; i < 9; i++) { const l: any[] = i & 1 ? [i] : [i, k, 7]; s += (gaps as any)(...l) } return s }
console.log(go(9000, spread))
// Values that change their kind while such a loop runs.
const turning = (k: number) => { let last: any = k; for (let i = 0; i < 20; i++) { const g = list.filter((x) => x % 10 === i % 10); last = k > 6000 && i > 15 ? g.join() : g.reduce((p, c) => p + c) ; } return last }
console.log(go(9000, turning))
const back = (k: number) => { let n = 0; try { list.forEach((x) => { if (x === 40 + (k & 7)) throw x; n += x }) } catch (e) { n += e as number } return n }
console.log(go(9000, back))
