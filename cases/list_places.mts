// Arrays that get the places, and the room, of others that are gone. Collections are provoked with large buffers, for with
// `--expose-gc` nothing is compiled.
const big = () => new ArrayBuffer(64 << 20)
let bad = 0
const check = (what: string, got: unknown, want: unknown) => { const a = JSON.stringify(got), b = JSON.stringify(want); if (a !== b && bad++ < 10) console.log('WRONG', what, a, b) }
const nums = Array.from({ length: 50 }, (_, i) => i), text = 'a, b, c, d', hundred = Array.from({ length: 100 }, (_, i) => 'x' + i)

// Each kind leaves something in its place that the next must not see.
const makers: [string, (i: number) => any, (v: any, i: number) => boolean][] = [
  ['literal', i => [i, 1, 2], (v, i) => v.length === 3 && v[0] === i && v[2] === 2],
  ['empty', () => [], v => v.length === 0 && v[0] === undefined && !(0 in v)],
  ['holes', i => [i, , 3], (v, i) => v.length === 3 && !(1 in v) && v[0] === i],
  ['nested', i => [[i, 1], [2, [i]]], (v, i) => v[0][0] === i && v[1][1][0] === i && v[1].length === 2],
  ['strings', i => ['a', i, 'b', null, undefined, true], (v, i) => v.length === 6 && v[1] === i && v[3] === null && v[5] === true],
  ['slice', () => nums.slice(), v => v.length === 50 && v[49] === 49],
  ['part', i => nums.slice(i % 40, i % 40 + 9), (v, i) => v.length === 9 && v[8] === i % 40 + 8],
  ['spread', () => [...nums], v => v.length === 50 && v[7] === 7],
  ['spread more', i => [i, ...nums, i], (v, i) => v.length === 52 && v[51] === i && v[50] === 49],
  ['concat', i => nums.concat([i]), (v, i) => v.length === 51 && v[50] === i],
  ['map', i => nums.map(x => x + i), (v, i) => v.length === 50 && v[49] === 49 + i],
  ['filter', () => nums.filter(x => x & 1), v => v.length === 25 && v[24] === 49],
  ['grown', i => { const v: number[] = []; for (let k = 0; k < i % 70; k++) v.push(k); return v }, (v, i) => v.length === i % 70 && (i % 70 === 0 || v[v.length - 1] === i % 70 - 1)],
  ['hundred', () => hundred.slice(), v => v.length === 100 && v[99] === 'x99'],
  ['large', () => hundred.concat(hundred, hundred), v => v.length === 300 && v[299] === 'x99'],
  ['plain', i => ({ a: i, b: [i] }), (v, i) => v.a === i && v.b[0] === i && Object.keys(v).length === 2],
  ['wide', i => ({ a: i, b: 1, c: 2, d: 3, e: 4, f: 5, g: 6, h: 7, i: 8, j: 9 }), (v, i) => v.a === i && v.j === 9],
  ['map object', i => new Map([[i, 1], [i + 1, 2]]), (v, i) => v.size === 2 && v.get(i + 1) === 2],
  ['set', i => new Set([i, i, 3.5]), (v, i) => v.size === 2 && v.has(i)],
  ['function', i => () => i, (v, i) => v() === i && v.length === 0],
  ['date', i => new Date(i), (v, i) => +v === i],
  ['typed', i => new Uint8Array([i & 255, 2]), (v, i) => v.length === 2 && v[0] === (i & 255)],
  ['bound', i => Math.max.bind(null, i), (v, i) => v(-1) === i],
  ['split', () => text.split(', '), v => v.length === 4 && v[3] === 'd'],
  ['arguments', i => (function (..._: number[]) { return arguments })(i, 2), (v, i) => v.length === 2 && v[0] === i],
  ['keys', i => Object.keys({ p: i, q: 1 }), v => v.length === 2 && v[1] === 'q'],
  ['entries', i => Object.entries({ p: i, q: 1 }), (v, i) => v.length === 2 && v[0][1] === i],
  ['regex', i => /(\d+)-(x)?/.exec(i + '-'), (v, i) => v.length === 3 && v[1] === '' + i && v[2] === undefined],
]
const rounds = 400, step = (make: (i: number) => any, i: number) => make(i)
for (let a = 0; a < makers.length; a++) for (const b of [a, (a + 1) % makers.length, (a * 7 + 3) % makers.length, (a * 5 + 11) % makers.length]) {
  const kept: [number, number, any][] = []
  for (let i = 0; i < rounds; i++) {
    const x = step(makers[a][1], i), y = step(makers[b][1], i + 1)
    if (!makers[a][2](x, i)) check(makers[a][0], i, x)
    if (!makers[b][2](y, i + 1)) check(makers[b][0] + ' after ' + makers[a][0], i, y)
    if (i % 37 === 0) kept.push([a, i, x], [b, i + 1, y])
  }
  if (a % 4 === 0) big()
  for (const [m, i, v] of kept) if (!makers[m][2](v, i)) check('kept ' + makers[m][0], i, v)
}

// Long stretches of free places and small gaps between what stays, over many collections.
const stay: any[] = []
for (let r = 0; r < 60; r++) {
  for (let i = 0; i < 3000; i++) { const v = [r, i, [i]]; if (i % 7 === 0) stay.push(v); const o = { r, v }; if (i % 11 === 0) stay.push(o) }
  if (r % 6 === 0) big()
  if (r % 20 === 19) for (let i = 0; i < stay.length; i += 3) stay[i] = [r, i, [i]]
}
let sum = 0
for (const v of stay) sum += Array.isArray(v) ? v[1] + v[2][0] : v.v[1] + v.v[2][0] + v.r
console.log('stayed', stay.length, sum)

// An old array that something new is put into before every collection.
const old: any[] = Array.from({ length: 5000 }, (_, i) => [i]), holder = { at: null as any, list: old }
big(); big()
for (let r = 0; r < 200; r++) { old[r * 17 % 5000] = [-r]; holder.at = [r, [r]]; for (let i = 0; i < 400; i++) [i, r]; if (r % 40 === 0) big(); if (holder.at[1][0] !== r) check('holder', holder.at, r) }
console.log('old', old.reduce((s, v) => s + v[0], 0), holder.at)

// Whoever gets the parts of a string may change them.
const cut = () => 'one two three'.split(' ')
for (let i = 0; i < 2000; i++) { const v = cut(); check('parts', v, ['one', 'two', 'three']); v[1] = 'x' + i; v.push('more'); v.length = i % 5; if (i % 500 === 0) big() }
console.log('one,two'.split(','), 'one,two'.split(',', 1), 'one,two'.split(''), 'one,two'.split('one'), ''.split(','), ''.split(''), 'one,two'.split(',', 0))
const same = [cut(), cut()]; console.log(same[0] !== same[1], Object.isFrozen(same[0]))

// Filling a literal may be left half way, and what is in it so far is there.
const fails = (i: number) => { if (i === 1999) throw new Error('left'); return i }
let made: any; try { for (let i = 0; i < 2000; i++) made = [i, 1, fails(i), 3, 'x', fails(i), { i }, [1, 2, fails(i)]] } catch (e: any) { console.log(e.message, made.length, made[7]) }
const deep = (n: number): any => n === 0 ? [] : [n, deep(n - 1), n, [deep(n - 1)]]
for (let i = 0; i < 300; i++) check('deep', JSON.stringify(deep(5)).length, 343)

// Sources that are not plain lists.
const holes = [1, , 3, , 5]; class Mine extends Array<number> {}
const mine = Mine.from([1, 2, 3]) as Mine, seen: string[] = []
const watched: any = [1, 2, 3]; Object.defineProperty(watched, 1, { get() { seen.push('get'); return 20 } })
for (let i = 0; i < 300; i++) {
  const a = holes.slice(), b = holes.map(x => x * 2), c = holes.concat(holes), d = [...holes]
  if (1 in a || 1 in b || 6 in c || !(1 in d) || a.length !== 5 || b.length !== 5 || c.length !== 10 || d[1] !== undefined) check('holes', i, [a, b, c, d])
  if (!(mine.slice() instanceof Mine) || !(mine.map(x => x) instanceof Mine) || !(mine.concat(1) instanceof Mine) || [...mine] instanceof Mine) check('mine', i, 0)
  if (watched.slice()[1] !== 20 || watched.map((x: number) => x)[1] !== 20 || [...watched][1] !== 20) check('watched', i, 0)
}
console.log(seen.length, bad)
