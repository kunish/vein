// Lookups in tables, cold and hot, with every sort of key.
const sym = Symbol("s"), ob = {}, keys: any[] = [0, -0, 1, 1.5, -1, NaN, 0 / 0, Infinity, "", "a", "abc", "é", "\u{1f600}", "\ud800", "\udbff", "x".repeat(40), "pre" + "fix".repeat(10), true, false, null, undefined, sym, ob, [], 10n, 2 ** 53, 1e300]
const other: any[] = [2, "b", "abd", "\ud801", {}, Symbol("s"), 11n, "é!", 5e-324]
const m = new Map<any, any>(), s = new Set<any>(), w = new WeakMap<any, any>(), empty = new Map()
keys.forEach((k, i) => { m.set(k, i); s.add(k); if (k && typeof k === "object") w.set(k, i) })
const get = (t: any, k: any) => t.get(k), has = (t: any, k: any) => t.has(k)
const again = (k: any) => typeof k === "string" ? [...k].join("") : k
const show = (x: any) => typeof x === "bigint" ? x + "n" : String(x)
let last = ""
for (let round = 0; round < 60; round++) {
  const out: string[] = []
  for (const k of [...keys, ...other]) for (const q of [k, again(k)]) out.push([get(m, q), has(m, q), has(s, q), get(w, q), get(empty, q), has(empty, q)].map(show).join())
  const line = out.join(" ")
  if (line !== last) console.log(round, last = line)
}
for (let k = 0; k < 200; k++) { m.set("n" + k, k); if (k % 3 === 0) m.delete("n" + k); if (k % 7 === 0) m.set("n" + (k >> 1), -k) }
let sum = 0; for (let r = 0; r < 100; r++) for (let k = 0; k < 220; k++) { const v = get(m, "n" + k); if (v !== undefined) sum += v; if (has(m, "n" + k)) sum++ }
console.log(sum, m.size)
for (const bad of [{}, [], new Map(), new Set(), null, undefined, 1, "s"]) for (const f of [Map.prototype.get, Map.prototype.has, Set.prototype.has, WeakMap.prototype.get]) {
  let r = ""; for (let i = 0; i < 50; i++) try { r = "ok " + f.call(bad as any, 1 as any) } catch (e: any) { r = e.constructor.name } console.log(r) }
// Beginnings and ends.
const texts = ["", "a", "ab", "abc", "bc", "c", "é", "aé", "x".repeat(30), "x".repeat(29) + "y", "y".repeat(23), "y".repeat(24), "\ud83d", "\u{1f600}"]
const starts = (a: string, b: string) => a.startsWith(b), ends = (a: string, b: string) => a.endsWith(b)
for (let r = 0; r < 60; r++) { let bits = ""; for (const a of texts) for (const b of texts) bits += +starts(a, b) + "" + +ends(a, b); if (r === 0 || r === 59) console.log(bits) }
for (let r = 0; r < 60; r++) for (const x of [undefined, null, 1, /a/, {}]) { let q; try { q = [starts("undefined", x as any), ends("null1", x as any)] } catch (e: any) { q = e.message } if (r % 59 === 0) console.log(q) }
// Old things that come to refer to young ones, over many collections.
const old: any = { list: [], map: new Map(), cell: null }; let cell: any = null; const put = (v: any) => { cell = v; old.last = v; old.list[old.list.length % 1000] = v; old.list.push(v); old.map.set(v.i % 500, v) }
let junk: any; for (let i = 0; i < 400000; i++) { junk = { a: i, b: [i] }; if (i % 10 === 0) put({ i, next: { i: [i] } }) }
let ok = cell.next.i[0] === cell.i && old.last.next.i[0] === old.last.i; for (const x of old.list) ok &&= x.next.i[0] === x.i; for (const [k, x] of old.map) ok &&= x.i % 500 === k && x.next.i[0] === x.i
console.log(ok, old.list.length, old.map.size)
