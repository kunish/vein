// node tools/fuzz_kinds.js <seed>: writes a program to standard output; see fuzz_kinds.sh.
// Random programs whose operators see values of several kinds, with the results used at once: as conditions, in loops, compared, kept.
let s = +process.argv[2] >>> 0; const R = (n) => { s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0; let t = s ^ (s >>> 12); t = Math.imul(t, 0x297a2d39) >>> 0; return ((t ^ (t >>> 15)) >>> 0) % n }, P = (l) => l[R(l.length)]
const BIG = ['0n', '1n', '-1n', '5n', '255n', '1n << 27n', '1n << 64n', '-(1n << 70n)', '6n'], NUM = ['0', '-0', '1', '-1', '5', '255', '1.5', 'NaN', '2 ** 31', '2 ** 32', '4294967295', '-2147483648', '1e300', '0.25'], ODD = ["''", "'0'", "'7'", "'ab'", 'null', 'undefined', 'true', 'false', '{ valueOf() { return 6 } }', '{ valueOf() { return 0 } }', '[]', '[3]']
const both = ['+', '-', '*', '&', '|', '^', '<<', '>>', '%', '/'], kinds = [BIG, NUM, ODD]
// Big and usual numbers do not mix, so each function takes its operands from one of them at a time.
const op = (a, b) => { const o = P(both); return o === '<<' || o === '>>' ? `(${a} ${o} (${b} & three(${b})))` : o === '/' || o === '%' ? `(${a} ${o} (${b} | one(${b})))` : `(${a} ${o} ${b})` }
const un = (a) => P([`(-${a})`, `(~${a})`, a, a, a]), ex = (d) => d === 0 ? P(['a', 'b', 'o.v', 'l[i & 1]', 'a', 'b']) : un(op(ex(d - 1), ex(R(d))))
const use = (n) => P([
  () => `if (${ex(1 + R(2))}) r += ${1 + R(9)}; else r -= ${1 + R(9)}`, () => `if (!${ex(1 + R(2))}) r ^= ${1 + R(99)}`, () => `r += ${ex(1)} ? 3 : 7`, () => `{ let n = 0; do { n++ } while (${ex(1)} && n < 3); r += n }`,
  () => `{ let n = 0; while (${ex(1)}) { if (++n > 2) break } r += n }`, () => `{ const x = ${ex(1)}; if (x) r++; t = x }`, () => `if (${ex(1)} && ${ex(1)}) r += 2`, () => `if (${ex(1)} || ${ex(1)}) r += 5`, () => `{ const x = ${ex(1)}; r += x == ${ex(0)} ? 1 : 2; if (x ${P(['<', '>', '<=', '>=', '===', '!=='])} ${ex(0)}) r++ }`,
  () => `t = ${ex(1)} || ${ex(0)}`, () => `t = ${ex(1)} && ${ex(0)}`, () => `{ let x = ${ex(0)}; x${P(['++', '--'])}; if (x) r += 4; if (x & ${ex(0)}) r += 6 }`, () => `for (let k = 0, x = ${ex(0)}; k < 3 && ${op('x', ex(0))}; k++) r += k`, () => `if (${ex(1)} & ${ex(0)}) { r += 11; t = ${ex(0)} }`])()
const out = [`const three = (x) => typeof x === 'bigint' ? 3n : 3, one = (x) => typeof x === 'bigint' ? 1n : 1, show = (v) => typeof v === 'bigint' ? v + 'n' : Object.is(v, -0) ? '-0' : typeof v === 'object' && v ? 'obj' : typeof v + String(v)`]
for (let f = 0; f < 6; f++) {
  out.push(`function f${f}(a, b, i) { let r = 0, t; const o = { v: ${P(['a', 'b'])} }, l = [b, a]\n${Array.from({ length: 2 + R(4) }, () => '  ' + use()).join('\n')}\n  return [r, t] }`)
  const pairs = Array.from({ length: 5 }, () => { const k = P(kinds), m = k === BIG ? BIG : P([NUM, NUM, ODD]); return `[${P(k)}, ${P(m)}]` })
  out.push(`{ const v = [${pairs.join(', ')}], first = ${R(5)}, c = {}; let h = 0
  for (let i = 0; i < ${P([300, 2500, 6000])}; i++) { const [a, b] = v[i < ${P([20, 60, 500, 1500])} ? first : i % 5]; let q; try { const [r, t] = f${f}(a, b, i); q = r + ' ' + show(t) } catch (e) { q = e.name + ' ' + e.message } for (let k = 0; k < q.length; k++) h = (h * 31 + q.charCodeAt(k)) | 0; if (i < 5 || i % 397 === 0) c[i] = q }
  console.log(${f}, h, JSON.stringify(c)) }`)
}
console.log(out.join('\n'))
