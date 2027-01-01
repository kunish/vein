// Whole numbers that are none: what is rounded may be NaN or infinite, and NaN is not the same as itself.
function same(a: number, b: number) { const x = Math.trunc(a), y = Math.trunc(b); return x === y ? 1 : 0 }
function other(a: number) { const x = Math.floor(a); return x !== x ? 1 : 0 }
function self(a: number) { const x = Math.trunc(a) * 2; return x == x ? 1 : 0 }
function pick(a: any) { return Math.trunc(a) || 7 }
function sum(a: number, b: number) { const x = Math.trunc(a) + Math.trunc(b); return x === x ? x : -1 }
function sw(a: number) { const x = Math.trunc(a); switch (x) { case 1: return 'one'; case x: return 'x'; default: return 'none' } }
const V: any[] = [1, 1.5, NaN, -0, Infinity, -Infinity, 2 ** 40 + 0.5, undefined, -3.7]; const out: any[] = []; let h = 0
for (let r = 0; r < 3000; r++) for (const a of V) { h = h * 31 + other(a) * 4 + self(a) * 2 | 0; const p = pick(a), w = sw(a); h = h * 31 + (p | 0) + w.length | 0; for (const b of V) { h = h * 31 + same(a, b) | 0; const s = sum(a, b); h = h * 31 + (s > 1e9 ? 5 : s | 0) | 0 }; if (r === 2999) out.push(other(a), self(a), p, w, V.map(b => same(a, b)).join(''), V.map(b => sum(a, b)).join()) }
function find(l: number[], n: number) { const k = Math.trunc(n); for (let i = 0; i < l.length; i++) if (l[i] === k) return i; return -1 }
const l = [NaN, 1, 2, Infinity]; for (let r = 0; r < 3000; r++) h = h * 31 + find(l, r % 3 ? NaN : r % 2 ? 2.5 : Infinity) | 0
// A test that is true the first time round only, and one that is not asked of a number.
function rounds(n: number) { let s = 0; for (let k = 0; k < n; k++) { for (let first = true; first || s % 3; first = false) { for (let i = 0; i < 3; i++) s += first ? 1 : 2 } } return s }
function limit(a?: any, b?: any) { const n = 5; if (a <= 0) a = 0; else if (a >= n) return ''; else a = Math.trunc(a) || 0; if (b === undefined || b > n) b = n; else b = Math.trunc(b) || 0; return b <= a ? '-' : a + ':' + b }
for (let r = 0; r < 5000; r++) { h = h * 31 + rounds(r % 7) | 0; for (const x of [limit(), limit(1), limit('2', 4), limit(undefined, null), limit(9), limit(-1, '3')]) h = h * 31 + x.length + x.charCodeAt(0) | 0 }
console.log(out.join(' '), rounds(5), limit(), limit(1), limit('2', 4), limit(undefined, null), limit(-1, '3'), h)
// A product of whole numbers may be infinite, and the difference of two of these is no number.
function grow(n: number) { let x = n | 0; x = x * x; x = x * x; x = x * x; x = x * x; x = x * x; x = x * x; const y = x - x; return y === y ? 'same' : 'other' }
let last = ''; for (let i = 0; i < 20000; i++) last = grow(1 << 20); console.log(last, grow(2), grow(-(1 << 20)))
export {}
