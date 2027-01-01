// Objects with four to twelve properties, and places in a program that see objects of several layouts.

// A constructor in a loop whose sums may be too large, and which makes five and more properties.
class Five { a: number; b: number; c: number; d: number; e: number; constructor(i: number) { this.a = i; this.b = i + 1; this.c = i + 2; this.d = i + 3; this.e = 0 } }
class Nine extends Five { f = 6; g: any; h: number; j = 'j'; constructor(i: number) { super(i); this.g = i & 1 ? i : undefined; this.h = i * 0.5 } }
function sums(n: number) { let s = 0; for (let i = 0; i < n; i++) { const p = new Five(i), q = new Nine(i); s += p.d + q.e + q.h + (q.g ?? 1) + q.j.length } return s }
for (let k = 0; k < 20; k++) if (sums(20000) !== sums(20000)) console.log('odd')
console.log(sums(20000), sums(7))

// Every number of properties: made, copied, changed, removed, read in any order.
const makers: ((i: number) => any)[] = [
  i => ({ p0: i }),
  i => ({ p0: i, p1: i + 1 }),
  i => ({ p0: i, p1: i + 1, p2: i + 2 }),
  i => ({ p0: i, p1: i + 1, p2: i + 2, p3: i + 3 }),
  i => ({ p0: i, p1: i + 1, p2: i + 2, p3: i + 3, p4: i + 4 }),
  i => ({ p0: i, p1: i + 1, p2: i + 2, p3: i + 3, p4: i + 4, p5: i + 5 }),
  i => ({ p0: i, p1: i + 1, p2: i + 2, p3: i + 3, p4: i + 4, p5: i + 5, p6: i + 6 }),
  i => ({ p0: i, p1: i + 1, p2: i + 2, p3: i + 3, p4: i + 4, p5: i + 5, p6: i + 6, p7: i + 7 }),
  i => ({ p0: i, p1: i + 1, p2: i + 2, p3: i + 3, p4: i + 4, p5: i + 5, p6: i + 6, p7: i + 7, p8: i + 8 }),
  i => ({ p0: i, p1: i + 1, p2: i + 2, p3: i + 3, p4: i + 4, p5: i + 5, p6: i + 6, p7: i + 7, p8: i + 8, p9: i + 9 }),
  i => ({ p0: i, p1: i + 1, p2: i + 2, p3: i + 3, p4: i + 4, p5: i + 5, p6: i + 6, p7: i + 7, p8: i + 8, p9: i + 9, p10: i + 10 }),
  i => ({ p0: i, p1: i + 1, p2: i + 2, p3: i + 3, p4: i + 4, p5: i + 5, p6: i + 6, p7: i + 7, p8: i + 8, p9: i + 9, p10: i + 10, p11: i + 11 }),
]
for (const make of makers) {
  const n = Object.keys(make(0)).length
  let s = 0
  for (let i = 0; i < 3000; i++) { const o = make(i), c = { ...o, [`p${i % 12}`]: 1 }; c.more = i; delete c[`p${i % n}`]; for (const k in c) s += c[k]; s += Object.keys(o).length }
  console.log(n, s, JSON.stringify({ ...make(n), last: true }))
}

// Methods, getters and plain properties, found in different places.
class Sq { constructor(public s: number) {} area() { return this.s * this.s } get name() { return 'sq' } }
class Ci { constructor(public r: number) {} area() { return 3 * this.r * this.r } get name() { return 'ci' } }
class Tr { constructor(public b: number, public h: number) {} area() { return this.b * this.h / 2 } get name() { return 'tr' } }
const own = (i: number) => ({ name: 'own', s: i, area: () => i })
function areas(k: number, n: number, late: (a: any[], k: number) => void) {
  const a: any[] = []
  for (let i = 0; i < 100; i++) a.push(i % k === 0 ? new Sq(i) : i % k === 1 ? new Ci(i) : i % k === 2 ? new Tr(i, 3) : own(i))
  let s = 0, names = ''
  for (let r = 0; r < n; r++) { late(a, r); for (const o of a) { s += o.area(); if (r === n - 1) names += o.name[0] } }
  return `${s} ${names}`
}
for (const k of [1, 2, 3, 4]) console.log(areas(k, 400, () => {}))
console.log(areas(3, 400, (a, r) => { if (r === 300) a[5] = { area() { return 0.25 }, name: 'x' } }))
console.log(areas(3, 400, (a, r) => { if (r === 300) a[7].area = () => 1e9 }))
console.log(areas(3, 400, (a, r) => { if (r === 300) (Ci.prototype as any).area = function (this: Ci) { return -this.r } }))

// What a method put in used for itself holds something else when another one is called there.
function counts() {
  class A { m(y: number) { return 1 } } class B extends A {}
  const a: any[] = []
  for (let i = 0; i < 56; i++) a.push(i % 2 === 0 ? new A() : new B())
  let out = ''
  for (let k = 0; k < 263; k++) {
    if (k === 131) a[3] = { a: 2, m() { return 1000 }, g: 7 }
    let q = 0, i = 0
    for (; i < a.length; i++) { const o = a[i]; q += o.m(i) }
    if (k === 130 || k === 131 || k === 262) out += `${q} ${i} `
  }
  return out
}
for (let r = 0; r < 4; r++) console.log(counts())

// Built-in methods of things of several kinds, and `apply` of functions of several kinds: each call happens once.
function kinds(n: number) {
  const things: any[] = [[1, 2, 3, 7], new Uint8Array([1, 2, 3, 7]), 'abc7', { indexOf(x: any) { return x + 1 } }]
  const fns: any[] = [(...r: number[]) => r.length, Math.max, String.fromCharCode, (x: number) => x, Object.assign((x: number) => x * 2, { own: 1 })]
  let s = 0
  for (let i = 0; i < n; i++) {
    s += things[i % 4].indexOf(i % 9)
    const v = fns[i % 5].apply(undefined, [i % 60 + 40, 41]); s += typeof v === 'string' ? v.length : v
  }
  return s
}
for (let r = 0; r < 4; r++) console.log(kinds(5000))

// The same through a function that hands on what it was given.
function handed(n: number) {
  const fns: any[] = [Math.abs, (x: number) => x, String.fromCharCode]
  let s = 0
  for (let k = 0; k < n; k++) { const f = fns[k % 3], w = function (this: any, ...r: any[]) { return f.apply(this, r) }; const v = w(k & 63, 2); s += typeof v === 'string' ? v.length : v }
  return s
}
for (let r = 0; r < 4; r++) console.log(handed(1500))
