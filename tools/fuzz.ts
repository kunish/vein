// The same random calls in both engines; the first line that differs is a bug.
let seed = Number(process.argv[2] ?? 1)
const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1))
const pick = <T>(l: T[]): T => l[int(0, l.length - 1)]
const chars = ['a', 'b', 'A', 'Z', '0', '9', ' ', '\n', '-', '.', 'é', 'ß', 'Σ', 'ς', '中', '😀', '\ud83d', '\udc00', '$', '\u0301', 'İ', 'ﬁ', '"', '\\', '\0', '\u2028']
const str = (n = 8) => Array.from({ length: int(0, n) }, () => pick(chars)).join('')
const num = (): any => pick([() => int(-12, 12), () => rnd() * 1000 - 500, () => int(-2e9, 2e9) * 2 ** int(-60, 60), () => NaN, () => Infinity, () => -0, () => 0.1 * int(0, 30), () => 1e21, () => 5e-324, () => undefined, () => String(int(-5, 5)), () => 2 ** int(0, 70)])()
const val = (d = 0): any => pick([num, () => str(5), () => null, () => true, () => d > 2 ? 1 : Array.from({ length: int(0, 4) }, () => val(d + 1)), () => d > 2 ? 2 : Object.fromEntries(Array.from({ length: int(0, 3) }, () => [str(3), val(d + 1)])), () => new Date(int(-1e6, 1e6) * 1e6), () => /a+/g, () => new Map([[str(2), 1]]), () => new Set([int(0, 3), str(2)])])()
const show = (v: any) => typeof v === 'string' ? JSON.stringify(v) : Object.is(v, -0) ? '-0' : typeof v === 'number' ? String(v) : typeof v === 'object' && v !== null ? (JSON.stringify(v) ?? 'u') : String(v)
const S: any = { at: 1, charAt: 1, charCodeAt: 1, codePointAt: 1, slice: 2, substring: 2, substr: 2, padStart: 'ns', padEnd: 'ns', indexOf: 'sn', lastIndexOf: 'sn', includes: 'sn', startsWith: 'sn', endsWith: 'sn', trim: 0, trimStart: 0, trimEnd: 0, toUpperCase: 0, toLowerCase: 0, normalize: 0, isWellFormed: 0, toWellFormed: 0, split: 's', replace: 'ss', replaceAll: 'ss', concat: 's', localeCompare: 's' }
const A: any = { at: 1, slice: 2, indexOf: 'vn', lastIndexOf: 'v', includes: 'vn', splice: 'nnv', toSpliced: 'nnv', fill: 'vnn', copyWithin: 'nnn', with: 'nv', flat: 1, join: 's', concat: 'v', reverse: 0, sort: 0, toSorted: 0, push: 'v', unshift: 'v', pop: 0, shift: 0, toString: 0 }
const args = (k: any) => typeof k === 'number' ? Array.from({ length: k }, num) : [...k].slice(0, int(1, k.length)).map((c: string) => c === 'n' ? num() : c === 's' ? str(3) : val(2))
const res = ['a', '(a|b)+', '[a-z]+?', '(?<x>\\w)(\\W)?', '(?=(a))b?', '^.', '.$', '\\b', '(?:a|ab)(?:c|bcd)?', '[^\\w]', '(.)\\1', '\\s+', '\\p{L}+', '\\p{Lu}', '(?<=a).', '(?<!a)b', '[\\s\\S]{2,3}', '', 'ß', 'σ', '[é-中]', '😀', 'b*?$', '(a*)*', '(?:(a)|b)*', '\\d{2,}']
for (let i = 0; i < 6000; i++) {
  let line = ''
  try {
    const k = int(0, 11)
    if (k <= 2) { const s = str(), m = pick(Object.keys(S)), a = args(S[m]); line = `${show(s)}.${m}(${a.map(show)})`; if (m.startsWith('pad') && Number(a[0]) > 500) continue; line += ' = ' + show((s as any)[m](...a)) }
    else if (k <= 4) { const l = Array.from({ length: int(0, 6) }, () => val(1)), m = pick(Object.keys(A)), a = args(A[m]); line = `${show(l)}.${m}(${a.map(show)})`; const r = (l as any)[m](...a); line += ' = ' + show(r) + ' ' + show(l) }
    else if (k === 5) { const x = Number(num()); line = show(x) + ' ' + [x.toFixed(int(0, 8)), x.toPrecision(int(1, 20)), x.toExponential(int(0, 12)), x.toString(int(2, 36)), x | 0, x >>> 0, Math.round(x), Math.fround(x), x % 7, x ** 0.5, Math.trunc(x)].map(show).join(' ') }
    else if (k <= 7) { const s = str(10), r = new RegExp(pick(res), pick(['', 'g', 'i', 'gi', 'u', 'gu', 'giu', 'm', 's', 'y', 'gv'])); line = `${r} ${show(s)}`; line += ' ' + show(s.match(r)) + show(s.replace(r, pick(['$1', '[$&]', '$`', "$'", '$<x>', '$$']))) + show(s.split(r)) + show(s.search(r)) + r.lastIndex + (r.global ? show([...s.matchAll(r)].map((m) => [m.index, m.groups])) : '') }
    else if (k === 8) { const v = val(); line = 'json ' + (JSON.stringify(v, null, int(0, 3)) ?? 'u'); const t = JSON.stringify(v); if (t) line += show(JSON.parse(t)) }
    else if (k === 9) { const d = new Date(int(-1e6, 1e6) * 1e7 + int(0, 1e6)); const m = pick(['setMonth', 'setDate', 'setHours', 'setUTCMonth', 'setFullYear', 'setMinutes', 'setTime']); const x = num(); line = `${d.toISOString()} ${m} ${show(x)}`; (d as any)[m](x); line += ' ' + String(d) + ' ' + d.toUTCString() + ' ' + d.toLocaleDateString() + ' ' + d.toLocaleTimeString() + d.getDay() }
    else if (k === 10) { const t = pick(['2024', 'Jan', '5', 'Mar 3', '10:30', '10:30:05 pm', 'GMT', '+0200', 'Z', '/', '-', '99', '12', 'Tue,', '31']); const s = [t, pick(['5', 'Feb', '2020', '1999', '11:11']), pick(['', '2021', '7', 'UTC'])].join(' ').trim(); line = `date ${s} ${Date.parse(s)}` }
    else { const p = pick([parseInt, parseFloat, Number, BigInt, encodeURIComponent, escape, unescape, encodeURI, Boolean, String] as any[]), v = pick<any>([str(6), num(), ' 12 ', '0x1f', '1e3', '.5', '-.5e-2', '1_0', '0b11', '12px', '-0', '']); line = `${p.name} ${show(v)}`; line += ' ' + show(p(v)) }
  } catch (e: any) { line += ` ! ${e.name}: ${e.message}` }
  console.log(i, line)
}
