// Math.max and Math.min: zeros, what is no number, whole numbers as places.
{
const N = [0, -0, 1, -1, 5, 2.5, -2.5, NaN, Infinity, -Infinity, 2147483647, -2147483648, 1e300]
const s = x => Object.is(x, -0) ? '-0' : String(x); let out = []
function pair(a, b) { let r = []; for (let i = 0; i < a.length; i++) r.push(Math.max(a[i], b[i]), Math.min(a[i], b[i])); return r }
const A = [], B = []; for (const a of N) for (const b of N) { A.push(a); B.push(b) }
for (let k = 0; k < 40; k++) out = pair(A, B).map(s).join(); console.log(out)
function ints(n) { let m = 0, w = 1e9, t = 0; for (let i = 0; i < n; i++) { const v = (i * 7919) % 1000 - 500; m = Math.max(m, v); w = Math.min(w, v); t += Math.max(0, v) - Math.min(v, 3) } return [m, w, t] }
function idx(l, n) { let t = 0; for (let i = 0; i < n; i++) t += l[Math.min(i, l.length - 1)] + l[Math.max(0, i - 5) % l.length]; return t }
function mix(l) { let m = -Infinity; for (const x of l) m = Math.max(m, x); return m }
for (let k = 0; k < 30; k++) out = [ints(2000), idx([1, 2, 3.5, 4], 500), mix([1, 2.5, 3]), mix([1, NaN]), mix([]), mix([-0]), mix(['4', 2])].join(); console.log(out)
const f3 = (a, b, c) => s(Math.max(a, b, c)) + s(Math.min(a, b, c)), f0 = () => s(Math.max()) + s(Math.min()), f1 = a => s(Math.max(a)) + s(Math.min(a)), f5 = (...l) => s(Math.max(...l))
for (let k = 0; k < 100; k++) { out = []; for (const a of N) { out.push(f1(a), f0()); for (const b of N) out.push(f3(a, b, 0), f3(-0, a, b), f5(a, b, 1, 2, 3)) } } console.log(out.join(' '))
for (const x of [undefined, null, 'x', '3', {}, { valueOf() { return 9 } }, true, 1n, Symbol()]) for (let k = 0; k < 60; k++) try { out = f3(x, 1, 2) + f1(x) } catch (e) { out = e.message } finally { if (k === 59) console.log(out) }
}
export {}
