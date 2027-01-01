// Texts compared and `typeof` in hot loops: constants, made ones, joined ones, wide ones, and what is no text at all.
const log = (...a: any[]) => console.log(...a)
const made = (s: string) => s.split('').join(''), wide = 'grün-漢字', parts = ['in', 'c', '漢', '字']
const things: any[] = ['inc', 'dec', made('inc'), 'in' + parts[1], undefined, null, 1, 1.5, NaN, true, false, {}, [], () => 1, class { }, Symbol.iterator, 10n, new Proxy({}, {}), new Proxy(() => 1, {}), /x/, new Date(0), '', wide, 'grün-' + parts[2] + parts[3], made(wide), Math.max, 'x'.repeat(40), 'x'.repeat(39) + 'y', (() => 1).bind(null), 'é', 'e', new String('inc')]
const kind = (v: any) => { if (typeof v === 'string') return 's'; if (typeof v === 'number') return 'n'; if (typeof v === 'function') return 'f'; if (typeof v === 'undefined') return 'u'; if (typeof v === 'boolean') return 'b'; if (typeof v === 'object') return v === null ? '0' : 'o'; if (typeof v === 'symbol') return 'y'; if (typeof v === 'bigint') return 'B'; return '?' }
const act = (t: any) => { switch (t) { case 'inc': return 1; case 'dec': return 2; case '': return 3; case 'grün-漢字': return 4; case 'x'.repeat(40): return 5; case 'é': return 6; default: return 0 } }
for (const set of [things.slice(0, 2), things.slice(0, 4), things.slice(4, 11), things]) {
  let out = '', n = 0, same = 0, other = 0
  for (let r = 0; r < 30000; r++) {
    const v = set[r % set.length], w = set[(r * 7 + 3) % set.length]
    const k = kind(v), a = act(v)
    if (r < set.length) out += k + a
    n += a + k.charCodeAt(0)
    if (v === w) same++
    if (typeof v !== typeof w) other++
    if (typeof v === 'string' && typeof w === 'string' && v === w) n++
  }
  log(out, n, same, other)
}
// Letters one by one, and past the end.
const words = (s: string) => { let n = 0, i = 0; while (i < s.length) { while (s[i] === ' ') i++; if (i >= s.length) break; n++; while (i < s.length && s[i] !== ' ') i++ } return n }
let w = 0; for (let i = 0; i < 20000; i++) w += words(' ab  cd e' + (i & 1 ? ' ' : 'f')); log(w)
// The same variable holds a text, then something else.
let t: any = 'a', c = 0; for (let i = 0; i < 50000; i++) { if (t === 'a') c++; if (typeof t === 'number') c += 2; if (i === 30000) t = 5; if (i === 40000) t = made('a') } log(c)
const keys = ['alpha', 'beta', 'gamma'], find = (k: string) => { for (let i = 0; i < keys.length; i++) if (keys[i] === k) return i; return -1 }
let f = 0; for (let i = 0; i < 30000; i++) f += find(['alpha', made('gamma'), 'delta', 'be' + (i % 3 ? 'ta' : 'to')][i % 4]); log(f)
