// Big integers in hot code: every operation with numbers around one and two words, and what becomes of them.
const log = (...a: any[]) => console.log(...a)
const edge: bigint[] = [0n, 1n, -1n, 2n, -2n, 63n, 64n, 65n, 127n, 0xffffffffn, -0x80000000n, 2n ** 53n, 2n ** 63n - 1n, 2n ** 63n, -(2n ** 63n), -(2n ** 63n) - 1n, 2n ** 64n - 1n, 2n ** 64n, -(2n ** 64n), 2n ** 64n + 1n, 0x123456789abcdef0123456789n, -0x123456789abcdef0123456789n, 2n ** 127n, 2n ** 128n - 1n, -(2n ** 128n) + 1n, 2n ** 128n, -(2n ** 130n) + 7n, 3n ** 200n]
const small = edge.filter(x => x > -200n && x < 200n)
const ops: [string, (a: bigint, b: bigint) => any, bigint[]?][] = [
  ['+', (a, b) => a + b], ['-', (a, b) => a - b], ['*', (a, b) => a * b], ['&', (a, b) => a & b], ['|', (a, b) => a | b], ['^', (a, b) => a ^ b],
  ['<<', (a, b) => a << b, small], ['>>', (a, b) => a >> b, small], ['<', (a, b) => a < b], ['>', (a, b) => a > b], ['<=', (a, b) => a <= b], ['>=', (a, b) => a >= b],
  ['===', (a, b) => a === b], ['!==', (a, b) => a !== b], ['if <', (a, b) => { if (a < b) return 1; return 2 }], ['if >=', (a, b) => { if (a >= b) return 1; return 2 }], ['if ===', (a, b) => { if (a === b) return 1; return 2 }],
  ['++', a => { a++; return a }], ['--', a => { let b = a--; return a * 3n + b }], ['neg', a => -a], ['~', a => ~a], ['=== 0n', a => a === 0n], ['/', (a, b) => b ? a / b : 0n], ['%', (a, b) => b ? a % b : 0n]]
for (const [name, f, right = edge] of ops) {
  let h = 7n, last = ''
  for (let r = 0; r < 12; r++) { let s = ''; for (const a of edge) for (const b of right) { const v = f(a, b); s += String(v) + ','; if (typeof v === 'bigint') h = (h * 31n + v) % 1000000007n } if (last && s !== last) log('differs', name, r); last = s }
  log(name, h, last.length, [...last].reduce((p, c) => (p * 33 + c.charCodeAt(0)) >>> 0, 5))
}
const wraps: [string, (a: bigint, n: number) => any][] = [['asUintN', (a, n) => BigInt.asUintN(n, a)], ['asIntN', (a, n) => BigInt.asIntN(n, a)], ['!', a => !a], ['?', a => a ? 1 : 2], ['Number', a => Number(a * 3n)], ['BigInt', (a, n) => BigInt(n - 20) * BigInt(n * 2 ** 55) - BigInt(-n * 2 ** 57)]]
for (const [name, f] of wraps) { let last = ''; for (let r = 0; r < 12; r++) { let s = ''; for (const a of edge) for (const n of [0, 1, 7, 8, 31, 32, 33, 53, 63, 64, 65, 127, 128, 200]) s += String(f(a, n)) + ','; if (last && s !== last) log('differs', name, r); last = s } log(name, last.length, [...last].reduce((p, c) => (p * 33 + c.charCodeAt(0)) >>> 0, 5)) }
const tries = (v: any) => { try { return String(BigInt(v)) } catch (e: any) { return e.constructor.name } }
for (let i = 0; i < 9000; i++) { const r = tries(i < 8990 ? i : [1.5, NaN, Infinity, -0, 2 ** 63, -(2 ** 63), 2 ** 64, '12', true, null][i - 8990]); if (i > 8989) log(r) }
// One after the other, and with many of them kept.
const M = 0xffffffffffffffffn
let x = 0x9E3779B97F4A7C15n, fnv = 0xcbf29ce484222325n; const kept: bigint[] = []
for (let i = 0; i < 60000; i++) { x ^= x >> 12n; x ^= (x << 25n) & M; x ^= x >> 27n; fnv = ((fnv ^ (x & 0xffn)) * 0x100000001b3n) & M; if (i % 100 === 0) kept.push(x, -fnv, x * fnv) }
log(x, fnv, kept.length, kept.reduce((p, c) => (p + c) & M, 0n))
let fa = 0n, fb = 1n; for (let i = 0; i < 1000; i++) { const t = fa + fb; fa = fb; fb = t } log(fa)
let sum = 0n; for (let i = 0n; i < 30000n; i++) sum += i * i; log(sum)
// The same code for numbers, texts and both kinds at once.
const add = (a: any, b: any) => a + b, mul = (a: any, b: any) => a * b, lt = (a: any, b: any) => a < b
let n = 0, t = '', e = ''
for (let i = 0; i < 9000; i++) { const big = i % 4000 < 2000; n += Number(add(big ? BigInt(i) : i, big ? 2n : 2)) + Number(mul(big ? BigInt(i) : i, big ? 3n : 3)) + (lt(big ? BigInt(i) : i, big ? 1000n : 1000) ? 1 : 0) + (lt(i, 1000n) ? 1 : 0) }
log(n)
for (let i = 0; i < 3000; i++) { try { if (i % 999 === 998) mul(1n, 1); else mul(2n, 3n) } catch (x: any) { e += x.constructor.name } if (i % 999 === 997) t += add(1n, 'a') + add('b', 2n) } log(t, e)
