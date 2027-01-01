// What operators make of big integers, used at once as a condition: also when the code has been compiled in between.
const show = (v) => typeof v === 'bigint' ? v + 'n' : String(v)
const bit = (n) => 1n << BigInt(n), bitc = () => 1n << 27n, A = (1n << 30n) - 1n
const T = {
  'BigInt(n)': (n) => BigInt(n), '1n << BigInt(n)': (n) => 1n << BigInt(n), 'bit(n)': (n) => bit(n), 'bit(27)': () => bit(27), 'A & bit(27)': () => A & bit(27), 'A & bitc()': () => A & bitc(), 'A & 134217728n': () => A & 134217728n,
  '!(A & bit(27))': () => !(A & bit(27)), '!(A & bitc())': () => !(A & bitc()), '!(A & 134217728n)': () => !(A & 134217728n), 'if !(A & c)': () => { if (!(A & 134217728n)) return 'no'; return 'yes' }, 'let r; !r': () => { const r = A & 134217728n; return !r }, '(A&c) ? ': () => (A & 134217728n) ? 'yes' : 'no',
  'if (A & c)': () => { if (A & 134217728n) return 'yes'; return 'no' }, 'A | c': () => A | 1n, '!(A | 1n)': () => !(A | 1n), '!(A + 1n)': () => !(A + 1n), '!(A - 1n)': () => !(A - 1n), '!(A * 3n)': () => !(A * 3n), '!(A ^ 1n)': () => !(A ^ 1n), '!(A << 1n)': () => !(A << 1n), '!(A >> 1n)': () => !(A >> 1n), '!-A': () => !-A, '!~A': () => !~A, '!(A / 2n)': () => !(A / 2n), '!(A % 7n)': () => !(A % 7n), '!(A ** 2n)': () => !(A ** 2n), '!A': () => !A, '!BigInt(5)': () => !BigInt(5),
  'loop': () => { let b = 0; for (let i = 0; i < 2; i++) if (!(A & bit(27))) b++; return b }, 'while': () => { let n = 0, x = 3n; while (x & 7n) { x = x - 1n; n++; if (n > 9) break } return n } }
for (const t in T) { const want = show(T[t](27)); let k = 0, g; for (; k < 20000; k++) if (show(g = T[t](27)) !== want) break; console.log(k < 20000 ? 'WRONG ' : 'ok    ', t, 'want', want, k < 20000 ? `got ${show(g)} at ${k}` : '') }
export {}
