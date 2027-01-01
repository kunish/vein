// Numbers as text in every way there is, of many sizes, near the places where it matters how they are rounded.
import { createHash } from 'node:crypto'
let s = 11; const rnd = () => (s = s * 48271 % 2147483647) / 2147483647
const list: number[] = [0, -0, 1, -1, 0.5, 1.5, 2.5, 0.05, 0.15, 0.25, 0.35, 1.005, 1.45, 8.345, 1e21, 1e-7, 1.5e-7, 123.456, 999.9995, 0.000001, 99999.5, 9.5, 99.5, 0.95, 4.35, 2 ** 53, 2 ** 53 - 1, 2 ** 64, 5e-324, 1.7976931348623157e308, 1e-300, 1234.5678, 1e15, 999999999999999, -1e15, 1000, -1000, 999, 0.001, 0.0005, -0.0004, 12345.6789, NaN, Infinity, -Infinity]
for (let i = 0; i < 3000; i++) { const e = Math.floor(rnd() * 40) - 20, d = Math.floor(rnd() * 17) + 1; list.push(Number((rnd() * 10).toPrecision(d) + 'e' + e), Math.floor(rnd() * 10 ** (i % 17)) * (i & 1 ? 1 : -1), Math.floor(rnd() * 1e6) / 10 ** (i % 6), (Math.floor(rnd() * 1e5) * 10 + 5) / 10 ** (i % 9), rnd() * 2 ** (i % 300 - 150)) }
const h: Record<string, ReturnType<typeof createHash>> = {}; const say = (k: string, t: string) => (h[k] ??= createHash('sha1')).update(t + ';')
for (const [i, x] of list.entries()) {
    say('precision', x.toPrecision(i % 21 + 1) + x.toPrecision(i % 15 + 1)); say('fixed', x.toFixed(i % 21)); say('exponential', x.toExponential(i % 20) + x.toExponential()); say('locale', x.toLocaleString()); say('text', String(x))
    if (Math.abs(x) < 1e300) say('radix', [2, 3, 7, 8, 16, 32, 36].map(r => x.toString(r)).join())
    if (Number.isInteger(x)) { const b = BigInt(x) ** BigInt(i % 9 + 1); say('big', b.toString() + b.toString(16) + b.toString(7) + b.toString(36) + b.toString(2) + b.toLocaleString()) }
}
for (const k in h) console.log(k, h[k].digest('hex'))
console.log(list.slice(0, 45).map(x => [x.toPrecision(3), x.toLocaleString(), x.toString(16).slice(0, 30), x.toExponential(2)].join(' ')).join('\n'))
console.log((1234.5).toLocaleString('de-DE'), (1234.5).toLocaleString(undefined, { minimumFractionDigits: 2 }), [1234.5, 1e6].toLocaleString(), 10n ** 40n, (10n ** 19n).toString(), (10n ** 19n - 1n).toString(), (-(2n ** 64n)).toString())
