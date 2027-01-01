// What is only asked for its kind: the loop must notice when that is another one than before.
const names = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l']
const make = (n, last) => { const o = {}; for (let i = 0; i < n; i++) o[names[i]] = i; o.next = last; return o }
const last = node => { if (node) { while (node.next !== void 0) { node = node.next } } return node }
const last2 = node => { while (node.next != null) node = node.next; return node }
const last3 = node => { while (node.next !== null) node = node.next; return node }
const count = (l, u) => { let n = 0; for (let i = 0; i < l.length; i++) if (l[i].next !== void 0) n++; return n }
const count2 = l => { let n = 0; for (let i = 0; i < l.length; i++) if (l[i] !== void 0) n++; return n }
const count3 = l => { let n = 0; for (const x of l) if (x.next === null) n++; return n }
const count4 = l => { let n = 0; for (const x of l) { const y = x.next; if (y) n++ } return n }
const count5 = l => { let n = 0; for (const x of l) { const y = x.next; n += y === 1 ? 2 : y === 'x' ? 3 : y === true ? 4 : 5 } return n }
const out = []
const go = (what, f) => { let r; try { r = f() } catch (e) { r = String(e) } out.push(what + ' ' + r) }
for (const size of [0, 1, 5, 9, 12]) for (const [fi, f, end] of [[1, last, undefined], [2, last2, undefined], [3, last3, null]]) {
  for (const n of [1, 2, 300, 2000]) for (let r = 0; r < 40; r++) {
    let c = make(size, end), first = c; for (let i = 0; i < n; i++) c = make(size, c)
    const got = (() => { try { return f(c) === first } catch (e) { return String(e) } })(); if (r === 39 || got !== true) out.push(`${size} ${fi} ${n} ${got}`)
  }
}
for (const size of [0, 5, 9]) for (const [a, b] of [[1, undefined], [{}, undefined], [undefined, 1], ['x', null], [{}, null], [true, 0], [null, {}]]) {
  const l = Array.from({ length: 1000 }, () => make(size, a)), m = Array.from({ length: 1000 }, () => a)
  for (const [i, f] of [count, count3, count4, count5].entries()) { for (let r = 0; r < 30; r++) f(l); for (let r = 0; r < 5; r++) go(`${size} ${typeof a} ${typeof b} ${i}`, () => { l[r * 190 + 3].next = b; return f(l) }); for (const x of l) x.next = a }
  for (let r = 0; r < 30; r++) count2(m); for (let r = 0; r < 5; r++) { m[r * 180 + 7] = b; go(`list ${typeof a} ${typeof b}`, () => count2(m)) }
}
console.log(out.join('\n'))
