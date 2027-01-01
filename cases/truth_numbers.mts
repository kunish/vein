// Numbers made of truth values, undefined and null: known beforehand, seen later, and mixed with texts, objects and big integers.
const log = (...a: any[]) => console.log(...a), show = (x: any) => Object.is(x, -0) ? '-0' : typeof x === 'bigint' ? x + 'n' : typeof x === 'string' ? JSON.stringify(x) : String(x)
const ops: Record<string, (a: any, b: any) => any> = {
  add: (a, b) => a + b, sub: (a, b) => a - b, mul: (a, b) => a * b, div: (a, b) => a / b, mod: (a, b) => a % b, and: (a, b) => a & b, or: (a, b) => a | b, xor: (a, b) => a ^ b, shl: (a, b) => a << b, shr: (a, b) => a >> b, ushr: (a, b) => a >>> b, exp: (a, b) => { const r = a ** b; return typeof r === "number" && r % 1 ? +r.toPrecision(12) : r },
  add1: a => a + 1, sub1: a => a - 1, addh: a => a + .5, and3: a => a & 3, shr1: a => a >> 1, neg: a => -a, plus: a => +a, not: a => ~a, inc: a => { a++; return a }, dec: a => { const b = a--; return show(b) + a }, lt: (a, b) => a < b, le: (a, b) => a <= b,
  knownT: (a, b) => (a > 1) + (b > 1), knownS: (a, b) => a - (b === 2), knownM: a => (a == null) * 7, knownU: a => undefined + a, knownN: a => null + a, knownI: (a, b) => +(a === b), knownO: (a, b) => (a === b) | 2, knownX: (a, b) => -(a === b), knownD: (a, b) => 6 / (a === b), knownR: (a, b) => 5 % (a !== b as any), knownA: a => (a === 1) + 'x'
}
const vals: any[] = [0, -0, 1, 2, 7.5, -3, true, false, undefined, null, NaN, Infinity, 2 ** 40, 'q', '12', '', 5n, { valueOf: () => 4 }, []]
const run = (f: any, a: any, b: any) => { try { return show(f(a, b)) } catch (e: any) { return e.constructor.name } }
for (const k in ops) { const f = ops[k]; log(k, vals.map(a => vals.map(b => run(f, a, b)).join(' ')).join(' / ')) }
// The same after each has seen mostly one mixture, and then all others.
for (const k in ops) for (const mix of [[true, 1], [1, false], [undefined, 2], [3, null], [true, true], [1, 2]] as any[]) {
  const f = new Function('return ' + ops[k].toString().replace(/show/g, 'String'))() as any; let h = 0; for (let i = 0; i < 3000; i++) { const r = run(f, mix[i & 1 && mix.length === 2 ? 0 : 0], mix[1]); h = (h * 31 + r.length + (r.charCodeAt(0) | 0)) | 0 }
  log(k, String(mix), h, vals.map(a => run(f, a, mix[1]) + ',' + run(f, mix[0], a)).join(' '))
}
// Counting in loops.
const count = (a: any[]) => { let n = 0, m = 0, z = 0, w = 0; for (let i = 0; i < a.length; i++) { n += (a[i] > 3) as any; m += a[i]; z -= (a[i] === undefined) as any; w = w * 3 + (a[i] !== 2 as any) | 0 } return [n, m, z, w].map(show).join() }
const lists: any[][] = [[1, 2, 3, 4, 5, 6], [true, false, true, true], [1, true, 2, null, 3], [1, undefined, 2], [null, null], ['a', 1, true], [1.5, true, 2.5], []]
for (let i = 0; i < 3000; i++) for (const l of lists) count(l); for (const l of lists) log(count(l))
const long = Array.from({ length: 5000 }, (_, i) => i % 7 === 0 ? i % 2 === 0 : i % 11 === 0 ? null : i); for (let i = 0; i < 50; i++) count(long); log(count(long)); long[4990] = 'text'; log(count(long).length); long[4990] = undefined; log(count(long))
const flags = new Uint8Array(3000); let bits = 0; for (let r = 0; r < 20; r++) for (let i = 0; i < 3000; i++) { flags[i] = (i % 3 === 0) as any; bits += flags[i] + (i % 5 === 0 as any); bits ^= (i > 2990) as any } log(bits)
const big = (n: number) => { let s = 2147483000; for (let i = 0; i < n; i++) s += (i >= 0) as any; return s }; for (let i = 0; i < 300; i++) big(50); log(big(2000)); const o: any = { t: true, n: null }; let q = 0; for (let i = 0; i < 20000; i++) { q += o.t + o.n; if (i === 19000) o.t = 2.5 } log(q)
