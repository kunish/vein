// A list that a function makes and returns can be used again once whoever got it only looked at it. Nobody else may have it.
import { inspect } from 'node:util'
const say = (name: string, x: unknown) => console.log(name, inspect(x, { depth: 4, breakLength: 200 }))
const times = (n: number, f: (i: number) => void) => { for (let i = 0; i < n; i++) f(i) }
const pair = (a: any, b: any) => [a, b]
function copy(l: any[]) { switch (l.length) { case 1: return [l[0]]; case 2: return [l[0], l[1]]; case 3: return [l[0], l[1], l[2]] } return l.slice() }
let last: any
const kept: any[] = []
const alike = (l: any[]) => [l.length, new Set(l).size, l[0], l[1], l[l.length - 1]]

let sum = 0
function plain(i: number) { { const p = pair(i, 1); sum += p[0] + p[1] + p.length } { const q = pair(i, 2); for (let k = 0; k < q.length; k++) sum += q[k] } }
times(5000, plain)
function each(l: any[]) { let n = 0; for (let k = 0; k < 3; k++) { const c = copy(l); if (k === 1) continue; n += c.length + c[0]; if (c[0] > 1e9) break } return n }
times(5000, i => { sum += each([i]) + each([i, 1]) + each([i, 1, 2]) + each([i, 1, 2, 3]) })
say('sum', sum)

// Somebody has it already, though it was new when it was returned.
function stores() { last = pair(1, 'stored'); return last }
function storesDeep() { return stores() }
function gives(i: number) { { const x = stores(); kept.push(last); if (x[1] !== 'stored' || x.length !== 2) throw new Error('no') } { const y = pair(i, 'other'); return y[0] } }
times(500, gives); say('stored', alike(kept)); kept.length = 0
times(500, i => { { const x = storesDeep(); kept.push(last); last = null; if (x[0] !== 1) throw new Error('no') } { const y = pair('new', i); sum += y[1] } }); say('stored deep', alike(kept)); kept.length = 0
const held = pair('held', 0)
const getHeld = () => held
times(500, i => { { pair(i, i); const x = getHeld(); sum += x[1] } { const y = pair(i, i); sum += y[0] } }); say('held', held)
function first() { const l = [1, 'kept']; kept.push(l); return l }
times(500, () => { { const x = first(); sum += x.length } { const y = pair(3, 4); sum += y[0] } }); say('kept first', alike(kept)); kept.length = 0
times(300, i => { { const x = [1, 2, 3].reduce((a: any, v) => { if (v === 1) return [i, v]; kept.push(a); return a }, null) as any; sum += x[0] } { const y = pair('y', i); sum += y[1] } }); say('reduce', alike(kept)); kept.length = 0
times(300, i => { { const x = [5, 6].map(v => [v, i]); kept.push(x[0]); sum += x.length } { const y = pair('y', i); sum += y[1] } }); say('map', alike(kept)); kept.length = 0

// Whoever got it gives it away.
const ways: Record<string, (i: number) => any> = {
  returned: i => { { const x = pair(i, 'r'); return x } },
  passed: i => { { const x = pair(i, 'p'); kept.push(x); return x.length } },
  closed: i => { { const x = pair(i, 'c'); kept.push((() => x)()); return x[0] } },
  later: i => { { const x = pair(i, 'l'); setTimeout(() => kept.push(x)); return x[0] } },
  called: i => { { const x = pair(function (this: any) { kept.push(this); return this.length }, i); return x[0]() } },
  method: i => { { const x = pair(i, 'm'); return x.concat(1).length } },
  iterated: i => { { const x = pair(i, 'i'); const it = x[Symbol.iterator](); kept.push([...it]); return x[1] } },
  written: i => { { const x = pair(i, 'w'); x[0] = x; kept.push(x[0]); return x.length } },
  counted: i => { { const x = pair(i, 'n'); x[0]++; kept.push([x[0]]); return x.length } },
  removed: i => { { const x = pair(i, 'd'); delete x[0]; return [x.length, x[0]] } },
  spread: i => { { const x = pair(i, 's'); kept.push([...x]); return x[0] } },
  inTemplate: i => { { const x = pair(i, 't'); return `${x[0]}${x.length}` } },
  chosen: i => { { const x = pair(i, 'q'); return x.length > 1 ? x[1] : x[0] } },
  thrown: i => { try { const x = pair(i, 'e'); if (x[0] % 2) throw x[1]; return x[0] } catch (e) { return e } finally { const z = pair(i, 'f'); sum += z.length } },
  switched: i => { switch (i % 3) { case 0: const x = pair(i, 'z'); return x[1]; case 1: return 'one'; default: return pair(i, 'd')[1] } },
  changedArg: i => { { const x = pair(i, 'a'); const y = copy(x as any); return y[0] === x[0] && y[1] === x[1] } },
  assigned: i => { { let x = pair(i, 'as'); const y = x[0]; x = pair(y, 2); return x[1] } },
}
for (const [name, f] of Object.entries(ways)) {
  const all: any[] = []
  times(600, i => { all.push(f(i)); { const y = pair('fresh', i); if (y[0] !== 'fresh' || y[1] !== i || y.length !== 2) throw new Error(name) } })
  if (name === 'later') await new Promise(r => setTimeout(r, 5))
  say(name, [all[0], all[301], all[599], typeof all[0] === 'object' ? new Set(all).size : 0, ...alike(kept)]); kept.length = 0
}

// Not a list at all, or not one that was made for it.
const other = { get length() { kept.push(this); return 7 }, 0: 'zero' }
const strange = [() => 'text', () => 5, () => other, () => ({ length: 3, 0: 1 }), () => new Uint8Array(2), () => null ?? [1], function* () { yield 1 }]
times(700, i => { { const x = (strange[i % strange.length] as any)(); sum += Number(x.length ?? 0); if (x[0] === 'never') sum++ } { const y = pair(i, 0); sum += y[0] } })
say('strange', [sum, kept.length, new Set(kept).size, inspect(kept[0])]); kept.length = 0
const proto: any = Array.prototype
Object.defineProperty(proto, 5000, { get() { kept.push(this); return 'up' }, configurable: true })
times(300, i => { { const x = pair(i, 'up'); if (x[5000] !== 'up') sum++ } { const y = pair(i, 0); sum += y[0] } })
delete proto[5000]; say('accessor', alike(kept)); kept.length = 0
const viaApply = (i: number) => { { const x = pair.apply(null, [i, 'ap']); sum += x[0] } { const y = pair.call(null, i, 'ca'); sum += y[0] } { const z = Reflect.apply(pair, null, [i, 're']); return z[1] } }
const boundPair = pair.bind(null, 'b'), proxied = new Proxy(pair, { apply(t, s, l) { const r = Reflect.apply(t, s, l); kept.push(r); return r } })
times(400, i => { viaApply(i); { const x = boundPair(i); sum += x[1] } { const x = proxied(i, 'px'); sum += x[0] } { const y = pair(i, 'yy'); sum += y[0] } })
say('other ways', [sum, ...alike(kept)]); kept.length = 0

// Deep, with collections, and values that are new.
const tree = (n: number): any => { if (n === 0) return ['leaf', { n }]; { const a = tree(n - 1); { const b = tree(n - 1); return [a[0] + b.length, { n, a: a[1], b: b[1] }] } } }
let size = 0; const walk = (o: any): number => 1 + (o.a ? walk(o.a) + walk(o.b) : 0)
times(300, () => { const t = tree(7); size += walk(t[1]) }); say('tree', [size, tree(3)[0]])
const boxes: any[] = []
times(60000, i => { { const x = pair({ i }, [i]); if (x[0].i !== i || x[1][0] !== i) throw new Error('lost'); if (i % 6000 === 0) boxes.push(x[0], x[1]) } })
say('boxes', boxes)

// A function that begins in the interpreter and goes on as machine code: many of them, so that it happens at every place.
const odd = { apply(t: any, l: any[]) { kept.push(l); return l } }
let wrong = 0
for (let k = 0; k < 150; k++) {
  const f = new Function('odd', 'pair', `let n = 0; return function f${k}(...rest) { { const c = odd.apply(null, rest); for (const v of c) n += v } { const p = pair(n, rest.length); n += p[1] } ${'n += rest[0]; '.repeat(k % 7)} return [n, 's'] }`)(odd, pair) as any
  const g = new Function(`return function g${k}(...rest) { return rest.length + rest[0] }`)() as any
  kept.length = 0
  for (let i = 0; i < 60 + k; i++) { f(i, k, 1); g(-1, -2, -3) }
  for (let i = 0; i < kept.length; i++) if (kept[i].length !== 3 || kept[i][0] !== i || kept[i][1] !== k) wrong++
}
say('half way', wrong)
