// Loops the second compiler takes over: lists, push and pop, and what makes it give up.
const out = []
const sum = a => { let n = 0; for (const x of a) n += x; return n }
const strs = a => { let n = 0; for (const s of a) n += s.length; return n }
const nest = a => { let n = 0; for (const r of a) for (const x of r) n = (n * 7 + x) | 0; return n }
const brk = (a, m) => { let n = 0; for (const x of a) { if (x > m) break; n += x } return n }
const ret = (a, m) => { for (const x of a) if (x === m) return x * 2; return -1 }
const grow = n => { const a = [1]; let k = 0; for (const x of a) { if (a.length < n) a.push(x + 1); k += x } return k + ':' + a.length }
const shrink = a => { let k = 0; for (const x of a) { a.pop(); k += x } return k + ':' + a.length }
const des = a => { let n = 0; for (const { p, q: [r] } of a) n += p + r; return n }
const last = a => { let x = -1, n = 0; for (x of a) n += x; return n + '/' + x }
const thr = (a, m) => { let n = 0; try { for (const x of a) { if (x === m) throw new Error('at ' + x); n += x } } catch (e) { return n + e.message } finally { n = 0 } return n }
const pushes = n => { const a = []; for (let i = 0; i < n; i++) a.push(i * 1.5); return a.length + ':' + a[n - 1] }
const mixed = n => { const a = []; let r = 0; for (let i = 0; i < n; i++) { r = a.push(i % 3 ? 's' + i : { i }); } return r + ':' + a.length + a[1] + a[3].i }
const stack = n => { const a = []; let t = 0; for (let i = 0; i < n; i++) { a.push(i); a.push(i + 1); t += a.pop() * 2; if (i % 3 === 0) t -= a.pop() } return t + ':' + a.length }
const drain = n => { const a = []; for (let i = 0; i < n; i++) a.push(i); let t = 0; while (a.length) t += a.pop(); return t + ':' + a.length + ':' + a.pop() }
const under = () => { const a = [1, 2]; let u = 0; for (let i = 0; i < 300; i++) { const v = a.pop(); if (v === undefined) u++ } return u }
const holes = a => { let n = 0, u = 0; for (const x of a) if (x === undefined) u++; else n += x; return n + ':' + u }
const args = function () { let n = 0; for (const x of arguments) n += x; return n }
const many = n => { let t = 0; for (let i = 0; i < n; i++) { const b = [i]; b.push(i, 1); b.push(2); for (const y of b) t += y } return t }
const froz = () => { const a = Object.freeze([1]); let e = 0; for (let i = 0; i < 200; i++) try { a.push(i) } catch { e++ } return e + ':' + a.length }
const N = 300, nums = Array.from({ length: N }, (_, i) => i), fl = nums.map(x => x / 3), words = nums.map(x => 'w' + x)
const rows = Array.from({ length: 40 }, (_, i) => nums.slice(0, i)), objs = nums.map(i => ({ p: i, q: [i + 1, 2] }))
const hl = [1, , 3, , 5]; hl.length = 200
for (let r = 0; r < 60; r++) {
  const o = [sum(nums), sum(fl), strs(words), nest(rows), brk(nums, 250), ret(nums, 290), ret(nums, 999), grow(400), shrink(nums.slice()), des(objs), last(nums), thr(nums, 280), thr(nums, -5),
    pushes(1000 + r), mixed(300), stack(500), drain(777), under(), holes(hl), args(...nums), many(200), froz()]
  if (r > 30) { o.push(sum(new Set(nums)), sum(new Int16Array(nums)), sum([1, 'a', 2]), strs(['a', [1, 2, 3], 'bc']), sum((function* () { yield 1; yield 2.5 })())) }
  if (r === 45) { const it = Array.prototype[Symbol.iterator]; Array.prototype[Symbol.iterator] = function* () { yield 42 }; o.push(sum(nums), strs(["a"])); Array.prototype[Symbol.iterator] = it }
  if (r % 15 === 0 || r > 43 && r < 48 || r === 59) out.push(o.join(' '))
}
let h = 0; for (const s of out) for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0
console.log(h, out.join('\n'))
