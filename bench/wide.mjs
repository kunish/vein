// Small programs of many kinds, for node/bin/node and the real Node: wide.mjs <name> [rounds] prints the first and the best time in milliseconds and the result.
import fs from 'node:fs'; import { createHash } from 'node:crypto'; import { EventEmitter } from 'node:events'; import path from 'node:path'; import zlib from 'node:zlib';
const words = []; { let s = 7; for (let i = 0; i < 5000; i++) { s = (s * 48271) % 2147483647; words.push('w' + (s % 3000).toString(36)) } }
const text = words.join(' '); const rnd = () => { let s = 42; return () => (s = (s * 48271) % 2147483647) / 2147483647 };
const objs = words.slice(0, 2000).map((w, i) => ({ id: i, name: w, tags: [w, 'x' + i], nested: { a: i / 3, b: i % 2 === 0, c: null } })); const json = JSON.stringify(objs);
class V2 { constructor(x, y) { this.x = x; this.y = y } add(o) { return new V2(this.x + o.x, this.y + o.y) } get len() { return Math.hypot(this.x, this.y) } }
class Shape { area() { return 0 } } class Sq extends Shape { constructor(s) { super(); this.s = s } area() { return this.s * this.s } } class Ci extends Shape { #r; constructor(r) { super(); this.#r = r } area() { return 3 * this.#r * this.#r } } class Tr extends Shape { constructor(b, h) { super(); this.b = b; this.h = h } area() { return this.b * this.h / 2 } }
const B = {
  json_parse() { let n = 0; for (let i = 0; i < 30; i++) n += JSON.parse(json).length; return n },
  json_stringify() { let n = 0; for (let i = 0; i < 30; i++) n += JSON.stringify(objs).length; return n },
  regex_match() { let n = 0; for (let i = 0; i < 40; i++) n += text.match(/\bw[0-9a-f]+\b/g).length; return n },
  regex_replace() { let n = 0; for (let i = 0; i < 40; i++) n += text.replace(/w(\w)(\w*)/g, (m, a, b) => b + a).length; return n },
  regex_test() { const r = /^(\w+)@(\w+)\.com$/; let n = 0; for (let i = 0; i < 200000; i++) if (r.test(i % 3 ? 'bob@site.com' : 'nothing here')) n++; return n },
  split_join() { let n = 0; for (let i = 0; i < 100; i++) n += text.split(' ').join('-').length; return n },
  str_concat() { let s = ''; for (let i = 0; i < 1000000; i++) s += i & 7; return s.length },
  str_methods() { let n = 0; for (let i = 0; i < 100000; i++) { const s = words[i % 5000]; n += s.toUpperCase().indexOf('1') + s.padStart(8, '0').length + s.slice(1).length + (s.includes('ab') ? 1 : 0) + s.trim().length } return n },
  template() { let n = 0; for (let i = 0; i < 300000; i++) n += `item ${i}: ${i * 2} (${words[i % 5000]})`.length; return n },
  char_loop() { let h = 0; for (let k = 0; k < 40; k++) for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0; return h },
  map_ops() { const m = new Map(); for (let i = 0; i < 300000; i++) m.set(i, i); let n = 0; for (const [k, v] of m) n += k ^ v; for (let i = 0; i < 300000; i++) n += m.get(i); return n },
  map_words() { let n = 0; for (let k = 0; k < 40; k++) { const m = new Map(); for (const w of words) m.set(w, (m.get(w) ?? 0) + 1); n += m.size } return n },
  obj_words() { let n = 0; for (let k = 0; k < 40; k++) { const m = {}; for (const w of words) m[w] = (m[w] ?? 0) + 1; n += Object.keys(m).length } return n },
  set_ops() { const s = new Set(); for (let i = 0; i < 300000; i++) s.add(i * 7 % 100003); let n = 0; s.forEach(x => { n += x }); return n + s.size },
  sort_nums() { const r = rnd(); const a = Array.from({ length: 100000 }, r); a.sort((x, y) => x - y); return a[500] },
  sort_strs() { let n = 0; for (let i = 0; i < 6; i++) n += [...words].sort()[9].length; return n },
  sort_objs() { let n = 0; for (let i = 0; i < 10; i++) n += [...objs].sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)[3].id; return n },
  array_hof() { const a = Array.from({ length: 100000 }, (_, i) => i); let n = 0; for (let k = 0; k < 10; k++) n += a.map(x => x * 2).filter(x => x % 3 === 0).reduce((p, c) => p + c, 0); return n },
  array_push_pop() { const a = []; for (let k = 0; k < 10; k++) { for (let i = 0; i < 200000; i++) a.push(i); while (a.length) a.pop() } return a.length },
  array_shift() { const q = []; let n = 0; for (let i = 0; i < 300000; i++) { q.push(i); if (i > 1000) n += q.shift() } return n },
  array_splice() { const a = Array.from({ length: 2000 }, (_, i) => i); for (let i = 0; i < 20000; i++) { a.splice(i % 1000, 1); a.splice(500, 0, i) } return a[7] },
  spread() { let n = 0; for (let i = 0; i < 200000; i++) { const o = { a: 1, b: i }; const p = { ...o, c: 3 }; const [x, y] = [p.a, p.c]; const f = (...r) => r.length; n += x + y + p.b + f(...[1, 2, 3]) } return n },
  destructure() { let n = 0; for (let i = 0; i < 200; i++) for (const { id, name, nested: { a, b }, tags: [t0] } of objs) n += id + name.length + a + (b ? 1 : 0) + t0.length; return n },
  for_in() { let n = 0; for (let i = 0; i < 100000; i++) for (const k in objs[i % 2000]) n += k.length; return n },
  entries() { let n = 0; for (let i = 0; i < 60000; i++) for (const [k, v] of Object.entries(objs[i % 2000])) n += k.length + (v ? 1 : 0); return n },
  classes() { let v = new V2(0, 0); const d = new V2(1, 2); for (let i = 0; i < 1000000; i++) v = v.add(d); return v.len },
  poly() { const a = []; for (let i = 0; i < 1000; i++) a.push(i % 3 === 0 ? new Sq(i) : i % 3 === 1 ? new Ci(i) : new Tr(i, 2)); let n = 0; for (let k = 0; k < 1000; k++) for (const s of a) n += s.area(); return n },
  generators() { function* g(n) { for (let i = 0; i < n; i++) yield i } let n = 0; for (const x of g(1000000)) n += x; return n },
  try_catch() { let n = 0; for (let i = 0; i < 100000; i++) { try { if (i % 4 === 0) throw new Error('x'); n++ } catch (e) { n += e.message.length } finally { n++ } } return n },
  async_await() { return (async () => { const f = async x => x + 1; let n = 0; for (let i = 0; i < 200000; i++) n = await f(n); return n })() },
  promises() { return Promise.all(Array.from({ length: 100000 }, (_, i) => new Promise(r => r(i)).then(x => x * 2))).then(a => a.length) },
  timers() { return new Promise(r => { let n = 0; const f = () => { if (++n === 30000) r(n); else setImmediate(f) }; f() }) },
  events() { const e = new EventEmitter(); let n = 0; e.on('a', x => { n += x }); e.on('a', () => { n++ }); for (let i = 0; i < 300000; i++) e.emit('a', i); return n },
  typed() { const a = new Float64Array(100000); for (let k = 0; k < 20; k++) for (let i = 1; i < a.length; i++) a[i] = a[i - 1] * 0.5 + i; return a[999] },
  matrix() { const n = 160, m = () => Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => i + j)); const a = m(), b = m(), c = m(); for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { let s = 0; for (let k = 0; k < n; k++) s += a[i][k] * b[k][j]; c[i][j] = s } return c[5][6] },
  bigint() { let a = 1n; for (let i = 1n; i < 1500n; i++) a *= i; return a.toString().length },
  buffer() { let n = 0; for (let i = 0; i < 60; i++) { const b = Buffer.from(text); n += b.toString('base64').length + b.toString('hex').length + Buffer.concat([b, b]).indexOf('zzz') } return n },
  hash() { let h = ''; for (let i = 0; i < 20000; i++) h = createHash('sha256').update(h + i).digest('hex'); return h },
  gzip() { let n = 0; for (let i = 0; i < 20; i++) n += zlib.gunzipSync(zlib.gzipSync(text)).length; return n },
  files() { let n = 0; for (let i = 0; i < 5000; i++) n += fs.existsSync('/etc/hosts') + fs.readFileSync('/etc/hosts', 'utf8').length; return n },
  paths() { let n = 0; for (let i = 0; i < 100000; i++) n += path.join('/a/b', '../c', words[i % 5000] + '.js').length + path.basename('/x/y/z.txt', '.txt').length; return n },
  date() { let n = 0; for (let i = 0; i < 60000; i++) { const d = new Date(1.6e12 + i * 1e7); n += d.getMonth() + d.toISOString().length } return n },
  num_fmt() { let n = 0; for (let i = 0; i < 200000; i++) n += (i / 7).toFixed(2).length + String(i / 3).length + parseFloat('3.25') + parseInt('42', 10); return n },
  memo_rec() { const f = n => { const memo = {}; const g = k => k < 2 ? k : memo[k] ??= g(k - 1) + g(k - 2); return g(n) }; let s = 0; for (let i = 0; i < 6000; i++) s += f(60) % 7; return s },
  linked() { let n = 0; for (let k = 0; k < 20; k++) { let l = null; for (let i = 0; i < 50000; i++) l = { v: i, next: l }; while (l) { n += l.v; l = l.next } } return n },
  closures2() { const mk = k => { let c = 0; return { inc: () => c += k, get: () => c } }; let n = 0; for (let i = 0; i < 200000; i++) { const o = mk(i); o.inc(); o.inc(); n += o.get() } return n },
};
const [, , name, rounds = '6'] = process.argv;
if (!name) console.log(Object.keys(B).join(' ')); else { let best = Infinity, first, r; for (let i = 0; i < +rounds; i++) { const t = performance.now(); r = await B[name](); const d = performance.now() - t; first ??= d; best = Math.min(best, d) } console.log(first.toFixed(1), best.toFixed(1), String(r).slice(0, 40)) }
